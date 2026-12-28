import "server-only";
import { z } from "zod";
import { avCopy } from "@/components/av/copy";
import { pictureSlots, type SitePictures } from "@/components/av/media";
import { templePhoto } from "@/components/av/temple-photos";
import { isAllowedImageSrc } from "@/lib/cinematic/schema";
import { db, q, type Queryable } from "../db";
import { AppError, notFound } from "../errors";
import { audit } from "../services/audit";
import { getSettings } from "../services/settings";
import { action } from "./action";

const slots = () => {
  const c = avCopy("en");
  return pictureSlots({ places: c.nearby.places.map((p) => p.name), mates: c.mates.map((m) => m.title) });
};

const KINDS = { article: "articles", temple: "temples", festival: "festivals" } as const;
export type CoverKind = keyof typeof KINDS;
export interface CoverRow { kind: CoverKind; id: string; name: string; status: string; url: string | null; built: string | null; alt: string; altTa: string; credit: string; creditUrl: string }

/** An address the site may show: one of its own files, or an upload in its own storage. */
export const pictureUrl = z.string().trim().refine((u) => isAllowedImageSrc(u), "Upload the picture here, or choose one from the library");

export async function picturesBoard() {
  const [settings, articles, temples, festivals, library] = await Promise.all([
    getSettings(),
    q<Omit<CoverRow, "kind" | "built">>(`select id, title_en as name, status, cover_image_url as url, cover_alt_en as alt, cover_alt_ta as "altTa", cover_credit as credit, coalesce(cover_credit_url, '') as "creditUrl" from articles where status not in ('archived', 'rejected') and not is_demo order by (status = 'published') desc, coalesce(published_at, updated_at) desc`),
    q<Omit<CoverRow, "kind" | "built" | "altTa"> & { slug: string }>(`select id, slug, name_en as name, status, cover_image_url as url, cover_image_alt as alt, cover_credit as credit, coalesce(cover_credit_url, '') as "creditUrl" from temples where status <> 'archived' and not is_demo order by name_en`),
    q<Omit<CoverRow, "kind" | "built" | "altTa">>(`select id, name_en as name, status, cover_image_url as url, cover_image_alt as alt, cover_credit as credit, coalesce(cover_credit_url, '') as "creditUrl" from festivals where status <> 'archived' and not is_demo order by name_en`),
    q<{ url: string; alt: string }>(`select public_url as url, alt_en as alt from media_assets where public_url is not null order by created_at desc limit 200`),
  ]);
  const list = slots();
  const seen = new Set<string>();
  const covers: CoverRow[] = [
    ...articles.map((a) => ({ ...a, kind: "article" as const, built: null })),
    ...temples.map(({ slug, ...t }) => ({ ...t, altTa: "", kind: "temple" as const, built: templePhoto(slug) })),
    ...festivals.map((f) => ({ ...f, altTa: "", kind: "festival" as const, built: null })),
  ];
  return {
    slots: list.map((s) => ({ ...s, url: settings.site_pictures?.[s.slot]?.url ?? null })),
    covers,
    library: [...library, ...list.map((s) => ({ url: s.built, alt: s.label }))].filter((m) => isAllowedImageSrc(m.url) && !seen.has(m.url) && seen.add(m.url)),
  };
}
export type PicturesBoard = Awaited<ReturnType<typeof picturesBoard>>;

/** Where a picture is in use, so it isn't deleted from under a page. */
export async function pictureUse(url: string | null, tx?: Queryable): Promise<string | null> {
  if (!url) return null;
  const run = tx ? tx.query.bind(tx) : q;
  const [hit] = await run<{ place: string }>(
    `select 'the ' || r.name_en || ' gallery' as place from room_images i join rooms r on r.id = i.room_id where i.url = $1
     union all select 'the article “' || title_en || '”' from articles where cover_image_url = $1
     union all select name_en from temples where cover_image_url = $1
     union all select name_en from festivals where cover_image_url = $1
     union all select 'a homepage ad' from home_ads where image_url = $1
     union all select 'the homepage' from site_settings s, jsonb_each(s.value) p where s.key = 'site_pictures' and p.value->>'url' = $1
     limit 1`, [url]);
  return hit?.place ?? null;
}

export const pictureActions = {
  "pictures.slot": action("website.manage", z.object({ slot: z.string().max(40), url: pictureUrl.nullable() }), async (i, { actor }) => {
    const slot = slots().find((s) => s.slot === i.slot);
    if (!slot) throw notFound("Picture");
    await (await db()).transaction(async (tx) => {
      const [row] = await tx.query<{ value: SitePictures }>(`select value from site_settings where key = 'site_pictures' for update`);
      const next = { ...row?.value };
      const before = next[i.slot]?.url ?? slot.built;
      if (i.url && i.url !== slot.built) next[i.slot] = { url: i.url };
      else delete next[i.slot];
      await tx.query(`insert into site_settings (key, value, updated_by) values ('site_pictures', $1::jsonb, $2) on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = now()`, [JSON.stringify(next), actor.id]);
      await audit(actor, "website.picture_changed", "website", null, { before: { url: before }, after: { picture: `${slot.group}: ${slot.label}`, url: i.url ?? slot.built } }, tx);
    });
  }),
  "pictures.cover": action("website.manage", z.object({
    kind: z.enum(["article", "temple", "festival"]), id: z.uuid(), url: pictureUrl.nullable(),
    alt: z.string().trim().max(200).default(""), altTa: z.string().trim().max(300).default(""),
    credit: z.string().trim().max(160).default(""),
    creditUrl: z.union([z.literal(""), z.url({ protocol: /^https$/, error: "The credit link must start with https://" })]).default(""),
  }), async (i, { actor }) => {
    if (i.url && i.alt.length < 3) throw new AppError("validation_error", "Describe the picture in a few words", 422);
    const table = KINDS[i.kind];
    const article = i.kind === "article";
    const values = i.url ? [i.id, i.url, i.credit, i.creditUrl, i.alt] : [i.id, null, "", "", ""];
    await (await db()).transaction(async (tx) => {
      const [old] = await tx.query<{ url: string | null }>(`select cover_image_url as url from ${table} where id = $1 for update`, [i.id]);
      if (!old) throw notFound("Record");
      await tx.query(`update ${table} set cover_image_url = $2, cover_credit = $3, cover_credit_url = nullif($4, ''), ${article ? "cover_alt_en = $5, cover_alt_ta = $6" : "cover_image_alt = $5"} where id = $1`, article ? [...values, i.url ? i.altTa : ""] : values);
      await audit(actor, `${i.kind}.cover_changed`, i.kind, i.id, { before: old, after: { url: i.url } }, tx);
    });
  }),
};

