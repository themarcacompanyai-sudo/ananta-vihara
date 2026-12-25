import "server-only";
import { z } from "zod";
import { db, isUniqueViolation, q, q1, type Queryable } from "../db";
import { AppError, notFound } from "../errors";
import { integrations } from "../env";
import { audit } from "../services/audit";
import { rateLimit } from "../services/rate-limit";
import { getSettings } from "../services/settings";
import { searchQueries } from "../services/google-api";
import { generate, parseJson } from "../ai/gemini";
import { aiReadiness } from "./analytics";
import { saveAll } from "./settings";
import { action, type ConsoleContext } from "./action";
import { addDays, istInstant, todayIST } from "@/lib/dates";
import { asQuestion, guessArticle, isQuestion, nextSlot } from "@/lib/domain/seo";
import type { Brief, Source } from "@/lib/blog-studio";
import type { QualityReport } from "@/lib/blog-quality";

type DraftStatus = "Needs review" | "Approved" | "Scheduled";
const LABEL: Record<string, DraftStatus> = { generated: "Needs review", pending_review: "Needs review", approved: "Approved", scheduled: "Scheduled" };

export async function seoBoard() {
  const s = await getSettings();
  const drafts = await q<{ id: string; title: string; slug: string; status: string; score: number | null; words: number; question: string | null; unchecked: number; sources: number; on: string | null }>(
    `select a.id, a.title_en as title, a.slug, a.status, (a.ai_meta->'quality'->>'score')::int as score, coalesce(array_length(regexp_split_to_array(trim(a.body_en), '\\s+'), 1), 0) as words,
            (select question from seo_questions x where x.article_id = a.id limit 1) as question,
            (select count(*)::int from article_sources x where x.article_id = a.id and not x.verified) as unchecked, (select count(*)::int from article_sources x where x.article_id = a.id) as sources,
            to_char(a.scheduled_for at time zone 'Asia/Kolkata', 'YYYY-MM-DD') as on
       from articles a where a.status in ('generated','pending_review','approved','scheduled') and not a.is_demo
      order by case a.status when 'scheduled' then 3 when 'approved' then 2 else 1 end, a.scheduled_for, a.created_at desc limit 100`);
  const questions = await q<{ id: string; question: string; source: string; seen: number }>(`select id, question, source, seen from seo_questions where status = 'open' order by seen desc, created_at desc limit 40`);
  const count = await q1<{ questions: number; published: number }>(
    `select (select count(*)::int from seo_questions where status = 'open') as questions, (select count(*)::int from articles where status = 'published' and not is_demo) as published`);
  const keywords = await q<{ id: string; keyword: string; intent: string; searches: number | null; rank: number | null; previous: number | null }>(
    `select id, keyword, intent, monthly_searches as searches, rank, previous_rank as previous from seo_keywords order by monthly_searches desc nulls last, keyword limit 200`);
  return {
    drafts: drafts.map((d) => ({ ...d, status: LABEL[d.status] })), questions, keywords, count: count!,
    cadence: s.seo_engine.cadence, factCheck: s.seo_engine.fact_check, readiness: await aiReadiness(s),
    gemini: integrations.gemini(), searchConsole: integrations.searchConsole(),
  };
}
export type SeoBoard = Awaited<ReturnType<typeof seoBoard>>;

const id = z.object({ id: z.string().uuid() });
interface ArticleRow { status: string; title_en: string; title_ta: string; body_ta: string }

/** Locks an article for a workflow step, so two people can't move it at once. */
async function step(articleId: string, from: string[], fn: (tx: Queryable, a: ArticleRow) => Promise<string>, { actor }: ConsoleContext, done: string) {
  return (await db()).transaction(async (tx) => {
    const [a] = await tx.query<ArticleRow>(`select status, title_en, title_ta, body_ta from articles where id = $1 and not is_demo for update`, [articleId]);
    if (!a) throw notFound("Article");
    if (!from.includes(a.status)) throw new AppError("changed", "This draft has moved on since you opened it. The list has been refreshed.", 409);
    const to = await fn(tx, a);
    await audit(actor, done, "article", articleId, { before: { title: a.title_en, status: a.status }, after: { title: a.title_en, status: to } }, tx);
    return { status: to, title: a.title_en };
  });
}

/** Facts about the circuit temples from our own published records, for drafting without Google Search. */
async function ownFacts(): Promise<{ notes: string; sources: Source[] }> {
  const rows = await q<{ name_en: string; deity_en: string; town: string; category: string; intro_en: string; timings: { label_en: string; opens: string; closes: string }[] | null; timings_verified: boolean; km: string | null; graha_en: string }>(
    `select name_en, deity_en, town, category, intro_en, timings, timings_verified, stated_distance_km::text as km, coalesce(graha_en, '') as graha_en from temples where status = 'published' and not is_demo order by category, circuit_order nulls last limit 30`);
  const src = await q<{ url: string; title: string }>(`select distinct on (s.url) s.url, coalesce(nullif(s.title,''), t.name_en) as title from temple_sources s join temples t on t.id = s.temple_id where t.status = 'published' and not t.is_demo and s.url like 'https://%' limit 10`);
  const notes = rows.map((t) => {
    const hours = t.timings?.length && t.timings_verified ? `; opening hours ${t.timings.map((x) => `${x.opens}–${x.closes}`).join(" and ")}` : "";
    return `- ${t.name_en}${t.town ? `, ${t.town}` : ""}${t.category === "nava_tirupati" ? " (Nava Tirupati)" : t.category === "nava_kailayam" ? " (Nava Kailayam)" : ""}${t.graha_en ? `, associated with ${t.graha_en}` : ""}${t.deity_en ? `; deity ${t.deity_en}` : ""}${hours}. ${t.intro_en.slice(0, 260)}`;
  }).join("\n");
  return { notes: notes.slice(0, 5000), sources: src };
}

async function suggestQuestions(have: string[]): Promise<string[]> {
  const temples = await q<{ name_en: string }>(`select name_en from temples where not is_demo and category in ('nava_tirupati','nava_kailayam') order by category, circuit_order limit 20`);
  const r = await generate(
    `A small guesthouse in Thirukolur, Thoothukudi district, Tamil Nadu, writes guides for pilgrims visiting the Nava Tirupati and Nava Kailayam temples (${temples.map((t) => t.name_en).join("; ")}).
List 6 different practical questions such visitors are likely to type into Google. One sentence each, at most 90 characters, in plain English. Do not answer them and do not claim search volumes. Skip anything close to these:
${have.slice(0, 80).map((x) => `- ${x}`).join("\n") || "- none"}`,
    { responseMimeType: "application/json", responseJsonSchema: { type: "object", properties: { questions: { type: "array", items: { type: "string" } } }, required: ["questions"] }, temperature: 0.8, maxOutputTokens: 1500 }, 60_000);
  const list = parseJson<{ questions?: unknown }>(r.text).questions;
  return Array.isArray(list) ? list.filter((x): x is string => typeof x === "string" && x.trim().length > 8 && x.length <= 160).slice(0, 6) : [];
}

/** Updates the rank of watched keywords from Search Console. */
async function refreshRanks(rows: { query: string; position: number }[], today: string) {
  const by = new Map(rows.map((r) => [r.query.toLowerCase(), Math.max(1, Math.round(r.position))]));
  for (const k of await q<{ id: string; keyword: string }>(`select id, keyword from seo_keywords`)) {
    const rank = by.get(k.keyword.toLowerCase());
    if (rank) await q(`update seo_keywords set previous_rank = case when checked_on = $3::date then previous_rank else rank end, rank = $2, checked_on = $3 where id = $1`, [k.id, rank, today]);
  }
}

export const addQuestion = async (text: string, source: string, seen: number, by: string | null) =>
  (await q(`insert into seo_questions (question, source, seen, created_by) values ($1,$2,$3,$4) on conflict (lower(question)) do update set seen = greatest(seo_questions.seen, excluded.seen) returning (xmax = 0) as fresh`, [text, source, seen, by]))[0] as { fresh: boolean };

export const seoActions = {
  "seo.engine": action("seo.manage", z.object({ cadence: z.enum(["daily", "3_per_week", "2_per_week", "weekly"]).optional(), fact_check: z.boolean().optional() }), async (i, { actor }) => {
    const s = await getSettings();
    return saveAll({ seo_engine: { ...s.seo_engine, ...i } }, actor);
  }),
  "seo.mark": action("seo.manage", z.object({ key: z.enum(["gbp", "sitemap", "cwv", "reviews", "bing"]), state: z.enum(["ok", "mid", "no"]) }), async (i, { actor }) => {
    const s = await getSettings();
    return saveAll({ seo_engine: { ...s.seo_engine, checks: { ...s.seo_engine.checks, [i.key]: i.state } } }, actor);
  }),
  "seo.discover": action("seo.manage", z.object({}), async (_, { staff, actor }) => {
    if (!integrations.searchConsole() && !integrations.gemini()) throw new AppError("unconfigured", "Connect Search Console or add the Gemini key first (Settings → Integrations). You can still add questions by hand.", 503);
    await rateLimit(`seo-discover:${staff.id}`, 10, 3600);
    const today = todayIST();
    let added = 0;
    if (integrations.searchConsole()) {
      const rows = await searchQueries(addDays(today, -30), addDays(today, -1));
      await refreshRanks(rows, today);
      for (const r of rows.filter((x) => isQuestion(x.query)).sort((a, b) => b.impressions - a.impressions).slice(0, 15))
        if ((await addQuestion(asQuestion(r.query), "Search Console query", r.impressions, actor.id)).fresh) added++;
    }
    if (integrations.gemini()) {
      const have = await q<{ t: string }>(`select question as t from seo_questions union all select title_en from articles where not is_demo and title_en <> ''`);
      for (const x of await suggestQuestions(have.map((h) => h.t))) if ((await addQuestion(asQuestion(x), "Suggested by Gemini", 0, actor.id)).fresh) added++;
    }
    await audit(actor, "seo.discovery_run", "seo", null, { after: { new_questions: added } });
    return { added };
  }),
  "seo.ask": action("seo.manage", z.object({ question: z.string().trim().min(8, "Write the full question").max(200) }), async (i, { actor }) => {
    const r = await addQuestion(asQuestion(i.question), "Added by staff", 0, actor.id);
    if (!r.fresh) throw new AppError("exists", "That question is already on the list", 409);
  }),
  "seo.dismiss": action("seo.manage", id, async (i) => {
    await q(`update seo_questions set status = 'dismissed' where id = $1`, [i.id]);
  }),
  /** Everything the browser needs to run the drafting steps for one question. */
  "seo.brief": action("ai.generate", id, async (i): Promise<{ brief: Brief; sources: Source[] }> => {
    const row = await q1<{ question: string }>(`select question from seo_questions where id = $1 and status = 'open'`, [i.id]);
    if (!row) throw notFound("Question");
    const facts = await ownFacts();
    const g = guessArticle(row.question);
    return {
      brief: { ...g, primaryKeyword: row.question.replace(/\?$/, "").slice(0, 80), secondaryKeywords: [], language: "en", destination: "", grounding: true, notes: `The article must answer this question in its first two sentences: ${row.question}\n\nFrom the website's own temple records:\n${facts.notes || "- none published yet"}`.slice(0, 6000) },
      sources: facts.sources,
    };
  }),
  "seo.drafted": action("ai.generate", id.extend({ articleId: z.string().uuid() }), async (i) => {
    await q(`update seo_questions set status = 'drafted', article_id = $2 where id = $1 and exists (select 1 from articles where id = $2)`, [i.id, i.articleId]);
  }),
  "seo.keyword": action("seo.manage", z.object({ keyword: z.string().trim().min(3, "Enter a keyword").max(100), intent: z.string().trim().max(40).default("Temple info"), searches: z.number().int().min(0).max(10_000_000).nullable().default(null) }), async (i, { actor }) => {
    try {
      await q(`insert into seo_keywords (keyword, intent, monthly_searches, created_by) values ($1,$2,$3,$4)`, [i.keyword.toLowerCase(), i.intent || "Temple info", i.searches, actor.id]);
    } catch (e) {
      if (isUniqueViolation(e)) throw new AppError("exists", "That keyword is already on the watchlist", 409);
      throw e;
    }
  }),
  "seo.keyword-remove": action("seo.manage", id, async (i) => {
    await q(`delete from seo_keywords where id = $1`, [i.id]);
  }),
  "seo.preview": action("seo.manage", id, async (i) => {
    const a = await q1<{ title: string; slug: string; status: string; excerpt: string; body: string; title_ta: string; body_ta: string; faqs: { q_en: string; a_en: string }[] | null; quality: QualityReport | null; question: string | null }>(
      `select title_en as title, slug, status, excerpt_en as excerpt, body_en as body, title_ta, body_ta, faqs, ai_meta->'quality' as quality, (select question from seo_questions x where x.article_id = a.id limit 1) as question from articles a where id = $1 and not is_demo`, [i.id]);
    if (!a) throw notFound("Article");
    const sources = await q<{ id: string; url: string | null; title: string; verified: boolean }>(`select id, url, title, verified from article_sources where article_id = $1 order by created_at, title`, [i.id]);
    return { id: i.id, ...a, status: LABEL[a.status] ?? "Needs review", faqs: a.faqs ?? [], tamil: Boolean(a.title_ta.trim() && a.body_ta.trim()), sources };
  }),
  "seo.source": action("articles.approve", id.extend({ verified: z.boolean() }), async (i, { actor }) => {
    const s = await q1<{ url: string }>(`update article_sources set verified = $2 where id = $1 and article_id in (select id from articles where status in ('generated','pending_review')) returning url`, [i.id, i.verified]);
    if (!s) throw new AppError("changed", "Sources can only be changed before approval", 409);
    await audit(actor, i.verified ? "article.source_checked" : "article.source_unchecked", "article", i.id, { after: { source: s.url } });
  }),
  "seo.source-add": action("articles.manage", id.extend({ url: z.url({ protocol: /^https$/, error: "Enter a full https:// address" }).max(2000) }), async (i) => {
    const r = await q(`insert into article_sources (article_id, title, url) select id, $2, $3 from articles where id = $1 and status in ('generated','pending_review') returning id`, [i.id, new URL(i.url).hostname, i.url]);
    if (!r.length) throw new AppError("changed", "Sources can only be changed before approval", 409);
  }),
  "seo.source-remove": action("articles.approve", id, async (i) => {
    await q(`delete from article_sources where id = $1 and article_id in (select id from articles where status in ('generated','pending_review'))`, [i.id]);
  }),
  "seo.approve": action("articles.approve", id.extend({ tamil: z.boolean().default(false) }), async (i, ctx) => {
    const strict = (await getSettings()).seo_engine.fact_check;
    return step(i.id, ["generated", "pending_review"], async (tx, a) => {
      const src = await tx.query<{ verified: boolean }>(`select verified from article_sources where article_id = $1 and url like 'https://%'`, [i.id]);
      if (!src.length) throw new AppError("facts", "Add at least one source first: open Preview and paste the page the facts come from.", 422);
      const open = src.filter((x) => !x.verified).length;
      if (strict && open) throw new AppError("facts", `Check ${open} source${open > 1 ? "s" : ""} first (fact-check is on). Open Preview to tick them.`, 422);
      if (!strict) await tx.query(`update article_sources set verified = true where article_id = $1 and url like 'https://%'`, [i.id]);
      await tx.query(`update articles set status = 'approved', approved_by = $2, approved_at = now(), tamil_reviewed = $3 where id = $1`, [i.id, ctx.staff.id, i.tamil && Boolean(a.title_ta.trim() && a.body_ta.trim())]);
      return "approved";
    }, ctx, "article.approved");
  }),
  "seo.reject": action("articles.approve", id, async (i, ctx) =>
    step(i.id, ["generated", "pending_review", "approved", "scheduled"], async (tx) => {
      await tx.query(`update articles set status = 'rejected', approved_by = null, approved_at = null, scheduled_for = null, tamil_reviewed = false where id = $1`, [i.id]);
      await tx.query(`update article_sources set verified = false where article_id = $1`, [i.id]);
      await tx.query(`update seo_questions set status = 'open', article_id = null where article_id = $1`, [i.id]);
      return "rejected";
    }, ctx, "article.rejected")),
  "seo.schedule": action("articles.publish", id, async (i, ctx) => {
    const { cadence } = (await getSettings()).seo_engine;
    let on = "";
    await step(i.id, ["approved"], async (tx) => {
      const taken = await tx.query<{ d: string }>(`select to_char(scheduled_for at time zone 'Asia/Kolkata', 'YYYY-MM-DD') as d from articles where status = 'scheduled'`);
      on = nextSlot(cadence, todayIST(), taken.map((t) => t.d));
      // The daily job runs at 6:00 AM, so a 5:30 slot is live the same morning.
      const r = await tx.query(`update articles set status = 'scheduled', scheduled_for = $2 where id = $1 and approved_by is not null and exists (select 1 from article_sources where article_id = $1 and verified) returning id`, [i.id, istInstant(on, "05:30").toISOString()]);
      if (!r.length) throw new AppError("facts", "This article has no checked source", 422);
      return "scheduled";
    }, ctx, "article.scheduled");
    return { on };
  }),
  "seo.publish": action("articles.publish", id, async (i, ctx) =>
    step(i.id, ["approved", "scheduled"], async (tx) => {
      const r = await tx.query(`update articles set status = 'published', published_at = now(), scheduled_for = null where id = $1 and approved_by is not null and exists (select 1 from article_sources where article_id = $1 and verified) returning id`, [i.id]);
      if (!r.length) throw new AppError("facts", "This article has no checked source", 422);
      return "published";
    }, ctx, "article.published")),
};
