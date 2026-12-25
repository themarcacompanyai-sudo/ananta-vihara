import "server-only";
import { z } from "zod";
import { q, q1 } from "../db";
import { AppError } from "../errors";
import { integrations } from "../env";
import { audit } from "../services/audit";
import { addNegative, reportAdBookings, syncAds } from "../services/ads";
import { rateLimit } from "../services/rate-limit";
import { getSettings } from "../services/settings";
import { NO_ADS, addTotals, type AdTotals } from "@/lib/domain/ads";
import { LEAD_SOURCES, type LeadSource } from "@/lib/domain/leads";
import { buckets, type DateRange } from "@/lib/domain/range";
import { addDays, daysBetween, isIsoDate } from "@/lib/dates";
import { action } from "./action";
import { saveAll } from "./settings";

export type AdPlatform = "meta" | "google";
const LEADS: Record<AdPlatform, LeadSource[]> = { meta: ["meta_form", "whatsapp_ad"], google: ["google_form", "google_call"] };
const REAL = `b.status in ('confirmed','checked_in','checked_out') and not b.is_demo`;
const DAY = (c: string) => `(${c} at time zone 'Asia/Kolkata')::date`;

/** One platform's numbers: spend and clicks from the platform, bookings and revenue from our own records. */
async function platform(p: AdPlatform, r: { from: string; to: string }) {
  const daily = await q<{ id: string; day: string; spend: number; impressions: number; reach: number; clicks: number; leads: number }>(
    `select d.campaign_id as id, d.day::text as day, d.spend_paise::float8 as spend, d.impressions, d.reach, d.clicks, d.leads from ad_daily d join ad_campaigns c on c.id = d.campaign_id where c.platform = $1 and d.day between $2 and $3`, [p, r.from, r.to]);
  const campaigns = await q<{ id: string; external_id: string; name: string; objective: string; status: string }>(`select id, external_id, name, objective, status from ad_campaigns where platform = $1 order by status, name`, [p]);
  const bookings = await q<{ total: number; campaign: string }>(
    `select b.total_paise as total, coalesce(b.ad_click->>'campaign', l.campaign, '') as campaign from bookings b left join lateral (select campaign from leads where booking_id = b.id limit 1) l on true
      where b.source = $1 and ${REAL} and ${DAY("b.created_at")} between $2 and $3`, [p === "meta" ? "meta_ads" : "google_ads", r.from, r.to]);
  const leads = await q<{ day: string; n: number }>(`select ${DAY("created_at")}::text as day, count(*)::int as n from leads where source = any($1::text[]) and ${DAY("created_at")} between $2 and $3 group by 1`, [LEADS[p], r.from, r.to]);

  const by = new Map<string, AdTotals>();
  let total = NO_ADS;
  for (const d of daily) {
    const t = { ...NO_ADS, spend: d.spend, impressions: d.impressions, reach: d.reach, clicks: d.clicks, leads: d.leads };
    total = addTotals(total, t);
    by.set(d.id, addTotals(by.get(d.id) ?? NO_ADS, t));
  }
  for (const b of bookings) {
    const t = { ...NO_ADS, bookings: 1, revenue: b.total };
    total = addTotals(total, t);
    const key = b.campaign.toLowerCase().replace(/^campaign (?=\d+$)/, "");
    const c = key && campaigns.find((x) => x.external_id === key || x.name.toLowerCase() === key);
    if (c) by.set(c.id, addTotals(by.get(c.id) ?? NO_ADS, t));
  }
  // Until the platform reports leads itself, the Leads pipeline is the only count there is.
  const own = leads.reduce((a, l) => a + l.n, 0);
  const fromPipeline = total.leads === 0 && own > 0;
  if (fromPipeline) total = { ...total, leads: own };
  const series = buckets(r).map((k) => {
    const on = (d: { day: string }) => d.day >= k.from && d.day <= k.to;
    return { label: k.label, spend: daily.filter(on).reduce((a, d) => a + d.spend, 0), leads: fromPipeline ? leads.filter(on).reduce((a, l) => a + l.n, 0) : daily.filter(on).reduce((a, d) => a + d.leads, 0) };
  });
  const synced = await q1<{ at: Date | null }>(`select max(synced_at) as at from ad_campaigns where platform = $1`, [p]);
  return { total, series, synced: synced?.at?.toISOString() ?? null, campaigns: campaigns.map((c) => ({ id: c.id, name: c.name, objective: c.objective, active: c.status === "active", t: by.get(c.id) ?? NO_ADS })).filter((c) => c.active || c.t.spend || c.t.bookings) };
}

export async function allAdsBoard(r: DateRange) {
  const meta = await platform("meta", r);
  const google = await platform("google", r);
  const rows = await q<{ source: LeadSource; n: number }>(`select source, count(*)::int as n from leads group by source order by n desc`);
  return { meta: meta.total, google: google.total, all: addTotals(meta.total, google.total), leads: rows.map((x) => ({ name: LEAD_SOURCES[x.source], n: x.n })), connected: { meta: integrations.metaAds(), google: integrations.googleAds() } };
}
export type AllAdsBoard = Awaited<ReturnType<typeof allAdsBoard>>;

export async function adsBoard(p: AdPlatform, r: DateRange) {
  const s = (await getSettings()).ads;
  const terms = p === "google" ? await q<{ term: string; impressions: number; clicks: number; bookings: number; negative: boolean; watched: boolean }>(
    `select t.term, sum(t.impressions)::int as impressions, sum(t.clicks)::int as clicks, sum(t.conversions)::int as bookings, bool_or(t.negative) as negative, exists (select 1 from seo_keywords k where lower(k.keyword) = lower(t.term)) as watched
       from ad_search_terms t where t.day between $1 and $2 group by t.term order by clicks desc, impressions desc limit 60`, [r.from, r.to]) : [];
  const waiting = await q1<{ n: number }>(`select count(*)::int as n from bookings b where b.source = $1 and ${REAL} and b.ad_click is not null and b.ad_reported_at is not null`, [p === "meta" ? "meta_ads" : "google_ads"]);
  return {
    ...(await platform(p, r)), terms, connected: p === "meta" ? integrations.metaAds() : integrations.googleAds(), leadsReady: p === "meta" ? integrations.metaLeads() : integrations.googleLeads(),
    report: { on: p === "meta" ? s.capi : s.offline, ready: p === "meta" ? integrations.metaReports() : integrations.googleReports(), sent: waiting?.n ?? 0 },
  };
}
export type AdsBoard = Awaited<ReturnType<typeof adsBoard>>;

const day = z.string().refine(isIsoDate, "Choose a date");
const sync = (p: AdPlatform) => action(p === "meta" ? "ads.meta" : "ads.google", z.object({ from: day, to: day }), async (i, { staff }) => {
  if (!(p === "meta" ? integrations.metaAds() : integrations.googleAds())) throw new AppError("unconfigured", `${p === "meta" ? "Meta" : "Google"} Ads isn't connected yet. The steps are in Settings → Integrations.`, 503);
  await rateLimit(`ads-sync:${staff.id}`, 20, 3600);
  await syncAds([p], daysBetween(i.from, i.to) > 90 ? addDays(i.to, -90) : i.from, i.to);
});
const report = (p: AdPlatform) => action(p === "meta" ? "ads.meta" : "ads.google", z.object({ on: z.boolean() }), async (i, { actor }) => {
  const meta = p === "meta";
  if (i.on && !(meta ? integrations.metaReports() : integrations.googleReports()))
    throw new AppError("unconfigured", meta ? "Connect Meta Ads and add META_PIXEL_ID first (Settings → Integrations)" : "Connect Google Ads and add GOOGLE_ADS_CONVERSION_ACTION_ID first (Settings → Integrations)", 503);
  const s = await getSettings();
  await saveAll({ ads: { ...s.ads, [meta ? "capi" : "offline"]: i.on } }, actor);
  if (i.on) await reportAdBookings();
});
const term = z.object({ term: z.string().trim().min(1).max(300) });

export const adActions = {
  "ads.sync-meta": sync("meta"),
  "ads.sync-google": sync("google"),
  "ads.report-meta": report("meta"),
  "ads.report-google": report("google"),
  "ads.negative": action("ads.google", term, async (i, { actor }) => {
    if (!integrations.googleAds()) throw new AppError("unconfigured", "Google Ads isn't connected yet", 503);
    const campaigns = await addNegative(i.term);
    await audit(actor, "ads.negative_added", "ad_search_term", null, { after: { term: i.term, campaigns } });
    return { campaigns };
  }),
  "ads.watch": action("ads.google", term, async (i, { actor }) => {
    const r = await q1(`insert into seo_keywords (keyword, intent) select $1, 'From Google Ads' where not exists (select 1 from seo_keywords where lower(keyword) = lower($1)) returning id`, [i.term]);
    if (!r) throw new AppError("exists", "That search is already on the SEO keyword watchlist", 409);
    await audit(actor, "seo.keyword_added", "seo_keyword", null, { after: { keyword: i.term, from: "Google Ads" } });
  }),
};
