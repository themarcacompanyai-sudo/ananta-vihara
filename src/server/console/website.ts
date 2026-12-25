import "server-only";
import { z } from "zod";
import { avCopy } from "@/components/av/copy";
import { copyLeaves, copyProblem, type CopyOverrides } from "@/lib/site-copy";
import { db, q, q1, type Queryable } from "../db";
import { AppError, notFound } from "../errors";
import { audit, type AuditActor } from "../services/audit";
import { getSettings } from "../services/settings";
import { action } from "./action";

interface Timing { label_en?: string; label_ta?: string; opens?: string; closes?: string }
/** The temple guests walk to, whose hours show in the About section. */
const homeTemple = (tx?: Queryable) => {
  const sql = `select id, name_en, timings, timings_verified from temples where status = 'published' and not is_demo and (stated_distance_km <= 0.5 or town ilike '%thirukolur%') order by stated_distance_km nulls last limit 1`;
  return (tx ? tx.query<HomeTemple>(sql) : q<HomeTemple>(sql)).then((r) => r[0]);
};
interface HomeTemple { id: string; name_en: string; timings: Timing[] | null; timings_verified: boolean }

export async function websiteBoard() {
  const s = await getSettings();
  const t = await homeTemple();
  const versions = await q<{ id: string; summary: string; who: string; at: Date }>(
    `select v.id, v.summary, coalesce(nullif(p.full_name,''), p.email, 'Staff') as who, v.published_at as at from site_content_versions v left join profiles p on p.id = v.published_by order by v.published_at desc limit 30`);
  const list = Array.isArray(t?.timings) ? t.timings : [];
  return {
    changes: s.site_copy,
    timings: t ? { temple: t.name_en, verified: t.timings_verified, hours: [0, 1].map((i) => ({ opens: list[i]?.opens ?? "", closes: list[i]?.closes ?? "" })) } : null,
    versions: versions.map((v) => ({ ...v, at: new Date(v.at).toISOString() })),
  };
}
export type WebsiteBoard = Awaited<ReturnType<typeof websiteBoard>>;

async function store(tx: Queryable, next: CopyOverrides, summary: string, actor: AuditActor, before: CopyOverrides) {
  // Keep what was live before the very first change, so it can be brought back too.
  const [any] = await tx.query(`select 1 from site_content_versions limit 1`);
  if (!any && Object.values(before).some((x) => Object.keys(x ?? {}).length)) await tx.query(`insert into site_content_versions (content, summary, published_at) values ($1::jsonb, 'Before version history', now() - interval '1 second')`, [JSON.stringify(before)]);
  await tx.query(`update site_settings set value = $1::jsonb, updated_by = $2, updated_at = now() where key = 'site_copy'`, [JSON.stringify(next), actor.id]);
  await tx.query(`insert into site_content_versions (content, summary, published_by) values ($1::jsonb, $2, $3)`, [JSON.stringify(next), summary, actor.id]);
}

const words = z.record(z.string().max(80), z.string());
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter a time");

export const websiteActions = {
  "website.publish": action("website.manage", z.object({
    en: words.default({}), ta: words.default({}), sections: z.array(z.string().max(200)).max(80).default([]),
    timings: z.array(z.object({ opens: hhmm, closes: hhmm })).length(2).optional(),
  }), async (i, { actor }) => {
    const { site_copy: live } = await getSettings();
    const next: CopyOverrides = {};
    let count = 0;
    for (const lang of ["en", "ta"] as const) {
      const base = new Map(copyLeaves(avCopy(lang)));
      const merged = { ...live[lang] };
      for (const [path, text] of Object.entries(i[lang])) {
        const original = base.get(path);
        if (original === undefined) throw new AppError("validation_error", "Part of the page has changed since you opened this screen. Reload and try again.", 409);
        const problem = copyProblem(original, text);
        if (problem) throw new AppError("validation_error", `“${text.slice(0, 40)}”: ${problem}`, 422);
        if (text === original) delete merged[path];
        else merged[path] = text.trim();
        count++;
      }
      next[lang] = merged;
    }
    if (i.timings?.some((t) => t.closes <= t.opens)) throw new AppError("validation_error", "Temple closing time must be after opening time", 422);
    const summary = i.sections.join(", ").slice(0, 300) || "Temple timings";
    await (await db()).transaction(async (tx) => {
      if (count) await store(tx, next, summary, actor, live);
      if (i.timings) {
        const t = await homeTemple(tx);
        if (!t) throw notFound("Temple");
        const old = Array.isArray(t.timings) ? t.timings : [];
        const names = [["Morning", "காலை"], ["Evening", "மாலை"]];
        const list = [...i.timings.map((x, n) => ({ label_en: names[n][0], label_ta: names[n][1], ...old[n], ...x })), ...old.slice(2)];
        await tx.query(`update temples set timings = $2::jsonb, timings_verified = false, timings_verified_at = null where id = $1`, [t.id, JSON.stringify(list)]);
        await audit(actor, "temple.timings_changed", "temple", t.id, { before: { timings: old }, after: { timings: list } }, tx);
      }
      await audit(actor, "website.published", "website", null, { after: { sections: summary } }, tx);
    });
    return { count };
  }),
  "website.restore": action("website.manage", z.object({ id: z.union([z.string().uuid(), z.literal("original")]) }), async (i, { actor }) => {
    const { site_copy: live } = await getSettings();
    const v = i.id === "original" ? { content: {} as CopyOverrides, at: null } : await q1<{ content: CopyOverrides; at: Date }>(`select content, published_at as at from site_content_versions where id = $1`, [i.id]);
    if (!v) throw notFound("Version");
    const from = v.at ? new Date(v.at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }) : "";
    const summary = v.at ? `Restored the version from ${from}` : "Restored the original text";
    await (await db()).transaction(async (tx) => {
      await store(tx, v.content, summary, actor, live);
      await audit(actor, "website.restored", "website", null, { after: { summary } }, tx);
    });
  }),
};
