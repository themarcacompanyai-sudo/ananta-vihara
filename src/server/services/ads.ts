import "server-only";
import { createHash } from "node:crypto";
import { q, q1 } from "../db";
import { env, integrations } from "../env";
import { AppError } from "../errors";
import { googleToken } from "./google-api";
import { getSettings } from "./settings";
import { addDays, todayIST } from "@/lib/dates";
import type { AdClick } from "@/lib/domain/ads";

const GRAPH = "https://graph.facebook.com/v27.0";
const GOOGLE = "https://googleads.googleapis.com/v26";

const bad = (who: string, why: unknown) => new AppError("ads_api", `${who} answered: ${String(why).slice(0, 300)}`, 502);

/** Calls Meta with the token in a header, so it never appears in an address or a log. */
export async function graph<T>(path: string, init: { params?: Record<string, string>; json?: unknown } = {}): Promise<T> {
  const url = path.startsWith("https://") ? new URL(path) : new URL(`${GRAPH}/${path}`);
  if (url.hostname !== "graph.facebook.com") throw bad("Meta", "an unexpected address");
  url.searchParams.delete("access_token");
  for (const [k, v] of Object.entries(init.params ?? {})) url.searchParams.set(k, v);
  const r = await fetch(url, {
    method: init.json ? "POST" : "GET", cache: "no-store", signal: AbortSignal.timeout(20_000),
    headers: { authorization: `Bearer ${env().META_ACCESS_TOKEN}`, ...(init.json ? { "content-type": "application/json" } : {}) }, body: init.json ? JSON.stringify(init.json) : undefined,
  });
  const j = (await r.json().catch(() => ({}))) as T & { error?: { message?: string } };
  if (!r.ok || j.error) throw bad("Meta", j.error?.message ?? r.status);
  return j;
}

const customer = () => env().GOOGLE_ADS_CUSTOMER_ID!.replace(/\D/g, "");
async function googleAds<T>(path: string, json: unknown): Promise<T> {
  const login = env().GOOGLE_ADS_LOGIN_CUSTOMER_ID?.replace(/\D/g, "");
  const r = await fetch(`${GOOGLE}/customers/${customer()}/${path}`, {
    method: "POST", cache: "no-store", signal: AbortSignal.timeout(25_000), body: JSON.stringify(json),
    headers: { authorization: `Bearer ${await googleToken()}`, "developer-token": env().GOOGLE_ADS_DEVELOPER_TOKEN!, "content-type": "application/json", ...(login ? { "login-customer-id": login } : {}) },
  });
  const j: unknown = await r.json().catch(() => ({}));
  // Streaming calls wrap the error in a list.
  if (!r.ok) throw bad("Google Ads", ((Array.isArray(j) ? j[0] : j) as { error?: { message?: string } } | undefined)?.error?.message ?? r.status);
  return j as T;
}

type Platform = "meta" | "google";
interface Day { campaign: string; day: string; spend: number; impressions: number; reach: number; clicks: number; leads: number }

async function store(platform: Platform, campaigns: { id: string; name: string; objective: string; status: string }[], days: Day[]) {
  const refs = new Map<string, string>();
  for (const c of campaigns) {
    const row = await q1<{ id: string }>(
      `insert into ad_campaigns (platform, external_id, name, objective, status, synced_at) values ($1,$2,$3,$4,$5,now())
       on conflict (platform, external_id) do update set name = excluded.name, objective = excluded.objective, status = excluded.status, synced_at = now() returning id`,
      [platform, c.id, c.name, c.objective, c.status]);
    refs.set(c.id, row!.id);
  }
  const rows = days.filter((d) => refs.has(d.campaign));
  for (let i = 0; i < rows.length; i += 200) {
    const part = rows.slice(i, i + 200);
    await q(
      `insert into ad_daily (campaign_id, day, spend_paise, impressions, reach, clicks, leads)
       select * from unnest($1::uuid[], $2::date[], $3::bigint[], $4::int[], $5::int[], $6::int[], $7::int[])
       on conflict (campaign_id, day) do update set spend_paise = excluded.spend_paise, impressions = excluded.impressions, reach = excluded.reach, clicks = excluded.clicks, leads = excluded.leads`,
      [part.map((d) => refs.get(d.campaign)!), part.map((d) => d.day), part.map((d) => d.spend), part.map((d) => d.impressions), part.map((d) => d.reach), part.map((d) => d.clicks), part.map((d) => d.leads)]);
  }
}

const words = (s: string) => { const t = s.toLowerCase().replace(/^outcome_/, "").replace(/_/g, " "); return t.charAt(0).toUpperCase() + t.slice(1); };

async function syncMeta(from: string, to: string) {
  const act = `act_${env().META_AD_ACCOUNT_ID!.replace(/\D/g, "")}`;
  type Page<T> = { data: T[]; paging?: { next?: string } };
  const all = async <T,>(path: string, params: Record<string, string>) => {
    const out: T[] = [];
    let page = await graph<Page<T>>(path, { params });
    for (let i = 0; ; i++) {
      out.push(...page.data);
      if (!page.paging?.next || i >= 40) return out;
      page = await graph<Page<T>>(page.paging.next);
    }
  };
  const campaigns = await all<{ id: string; name: string; objective?: string; effective_status?: string }>(`${act}/campaigns`, { fields: "id,name,objective,effective_status", limit: "200" });
  const days = await all<{ campaign_id: string; date_start: string; spend?: string; impressions?: string; reach?: string; clicks?: string; actions?: { action_type: string; value: string }[] }>(
    `${act}/insights`, { level: "campaign", time_increment: "1", time_range: JSON.stringify({ since: from, until: to }), fields: "campaign_id,spend,impressions,reach,clicks,actions", limit: "500" });
  await store("meta", campaigns.map((c) => ({ id: c.id, name: c.name, objective: words(c.objective ?? ""), status: c.effective_status === "ACTIVE" ? "active" : "paused" })),
    days.map((d) => ({ campaign: d.campaign_id, day: d.date_start, spend: Math.round(Number(d.spend ?? 0) * 100), impressions: Number(d.impressions ?? 0), reach: Number(d.reach ?? 0), clicks: Number(d.clicks ?? 0), leads: Math.round(Number(d.actions?.find((a) => a.action_type === "lead")?.value ?? 0)) })));
}

async function search<T>(query: string): Promise<T[]> {
  const parts = await googleAds<{ results?: T[] }[]>("googleAds:searchStream", { query });
  return parts.flatMap((p) => p.results ?? []);
}
interface Metrics { costMicros?: string; impressions?: string; clicks?: string; conversions?: number }

async function syncGoogle(from: string, to: string) {
  const range = `segments.date BETWEEN '${from}' AND '${to}'`;
  const campaigns = await search<{ campaign: { id: string; name: string; status: string; advertisingChannelType?: string } }>(`SELECT campaign.id, campaign.name, campaign.status, campaign.advertising_channel_type FROM campaign WHERE campaign.status != 'REMOVED'`);
  const days = await search<{ campaign: { id: string }; segments: { date: string }; metrics: Metrics }>(`SELECT campaign.id, segments.date, metrics.cost_micros, metrics.impressions, metrics.clicks, metrics.conversions FROM campaign WHERE ${range}`);
  await store("google", campaigns.map(({ campaign: c }) => ({ id: c.id, name: c.name, objective: words(c.advertisingChannelType ?? ""), status: c.status === "ENABLED" ? "active" : "paused" })),
    days.map((d) => ({ campaign: d.campaign.id, day: d.segments.date, spend: Math.round(Number(d.metrics.costMicros ?? 0) / 1e4), impressions: Number(d.metrics.impressions ?? 0), reach: 0, clicks: Number(d.metrics.clicks ?? 0), leads: Math.round(Number(d.metrics.conversions ?? 0)) })));

  const terms = await search<{ campaign: { id: string }; searchTermView: { searchTerm: string; status?: string }; segments: { date: string }; metrics: Metrics }>(
    `SELECT campaign.id, search_term_view.search_term, search_term_view.status, segments.date, metrics.impressions, metrics.clicks, metrics.conversions, metrics.cost_micros FROM search_term_view WHERE ${range} AND metrics.clicks > 0 ORDER BY metrics.clicks DESC LIMIT 2000`);
  // The same search in two ad groups of a campaign comes as two rows.
  const sum = new Map<string, { term: string; ref: string; day: string; im: number; cl: number; cv: number; sp: number; neg: boolean }>();
  for (const t of terms) {
    const key = `${t.campaign.id}|${t.segments.date}|${t.searchTermView.searchTerm}`;
    const s = sum.get(key) ?? { term: t.searchTermView.searchTerm.slice(0, 300), ref: t.campaign.id, day: t.segments.date, im: 0, cl: 0, cv: 0, sp: 0, neg: false };
    s.im += Number(t.metrics.impressions ?? 0); s.cl += Number(t.metrics.clicks ?? 0); s.cv += Math.round(Number(t.metrics.conversions ?? 0)); s.sp += Math.round(Number(t.metrics.costMicros ?? 0) / 1e4);
    s.neg ||= /EXCLUDED/.test(t.searchTermView.status ?? "");
    sum.set(key, s);
  }
  const rows = [...sum.values()];
  for (let i = 0; i < rows.length; i += 200) {
    const p = rows.slice(i, i + 200);
    await q(
      `insert into ad_search_terms (term, campaign_ref, day, impressions, clicks, conversions, spend_paise, negative) select * from unnest($1::text[], $2::text[], $3::date[], $4::int[], $5::int[], $6::int[], $7::bigint[], $8::boolean[])
       on conflict (term, campaign_ref, day) do update set impressions = excluded.impressions, clicks = excluded.clicks, conversions = excluded.conversions, spend_paise = excluded.spend_paise, negative = ad_search_terms.negative or excluded.negative`,
      [p.map((x) => x.term), p.map((x) => x.ref), p.map((x) => x.day), p.map((x) => x.im), p.map((x) => x.cl), p.map((x) => x.cv), p.map((x) => x.sp), p.map((x) => x.neg)]);
  }
}

/** Pulls spend, clicks and leads for these days from the connected platforms. */
export async function syncAds(platforms: Platform[], from: string, to: string): Promise<Platform[]> {
  const done: Platform[] = [];
  if (platforms.includes("meta") && integrations.metaAds()) { await syncMeta(from, to); done.push("meta"); }
  if (platforms.includes("google") && integrations.googleAds()) { await syncGoogle(from, to); done.push("google"); }
  return done;
}

/** Stops ads showing for a search, in every campaign where people clicked after typing it. */
export async function addNegative(term: string): Promise<number> {
  const refs = await q<{ ref: string }>(`select distinct campaign_ref as ref from ad_search_terms where term = $1 and campaign_ref <> ''`, [term]);
  if (!refs.length) throw new AppError("not_found", "That search term isn't in the synced data any more", 404);
  await googleAds("campaignCriteria:mutate", { operations: refs.map((r) => ({ create: { campaign: `customers/${customer()}/campaigns/${r.ref}`, negative: true, keyword: { text: term.slice(0, 80), matchType: "EXACT" } } })) });
  await q(`update ad_search_terms set negative = true where term = $1`, [term]);
  return refs.length;
}

/* ------------------------------ Bookings sent back ------------------------------ */

const hash = (s: string) => createHash("sha256").update(s).digest("hex");
interface Reportable { id: string; reference: string; total_paise: number; ad_click: AdClick; confirmed_at: Date; email: string | null; phone: string | null }

/** Reports confirmed bookings that came from an ad, each once. A failure is kept for the next run. */
export async function reportAdBookings(): Promise<{ sent: number; failed: number }> {
  const s = (await getSettings()).ads;
  const meta = s.capi && integrations.metaReports();
  const google = s.offline && integrations.googleReports();
  if (!meta && !google) return { sent: 0, failed: 0 };
  const rows = await q<Reportable>(
    `select b.id, b.reference, b.total_paise, b.ad_click, h.at as confirmed_at, g.email, g.phone
       from bookings b join guests g on g.id = b.guest_id
       join lateral (select min(created_at) as at from booking_status_history where booking_id = b.id and to_status = 'confirmed') h on h.at is not null
      where b.ad_click is not null and b.ad_reported_at is null and b.status in ('confirmed','checked_in','checked_out') and h.at > now() - interval '6 days'
      order by h.at limit 50`);
  let sent = 0;
  let failed = 0;
  for (const b of rows) {
    const c = b.ad_click;
    const value = b.total_paise / 100;
    const toGoogle = google && (c.gclid || c.gbraid || c.wbraid);
    const toMeta = meta && c.fbc && c.ua;
    if (!toGoogle && !toMeta) continue;
    try {
      if (toGoogle) {
        const login = env().GOOGLE_ADS_LOGIN_CUSTOMER_ID?.replace(/\D/g, "");
        const r = await fetch("https://datamanager.googleapis.com/v1/events:ingest", {
          method: "POST", signal: AbortSignal.timeout(15_000), headers: { authorization: `Bearer ${await googleToken()}`, "content-type": "application/json" },
          body: JSON.stringify({
            destinations: [{ operatingAccount: { accountType: "GOOGLE_ADS", accountId: customer() }, ...(login && { loginAccount: { accountType: "GOOGLE_ADS", accountId: login } }), productDestinationId: env().GOOGLE_ADS_CONVERSION_ACTION_ID }],
            events: [{ adIdentifiers: c.gclid ? { gclid: c.gclid } : c.gbraid ? { gbraid: c.gbraid } : { wbraid: c.wbraid }, conversionValue: value, currency: "INR", eventTimestamp: new Date(b.confirmed_at).toISOString(), transactionId: b.reference, eventSource: "WEB" }],
          }),
        });
        if (!r.ok) throw bad("Google", ((await r.json().catch(() => ({}))) as { error?: { message?: string } }).error?.message ?? r.status);
      }
      if (toMeta) {
        const phone = (b.phone ?? "").replace(/\D/g, "").replace(/^0+/, "");
        await graph(`${env().META_PIXEL_ID}/events`, { json: { data: [{
          event_name: "Purchase", event_time: Math.floor(new Date(b.confirmed_at).getTime() / 1000), event_id: b.reference, action_source: "website", event_source_url: env().APP_URL,
          user_data: { fbc: c.fbc, client_user_agent: c.ua, ...(b.email && { em: [hash(b.email.trim().toLowerCase())] }), ...(phone && { ph: [hash(phone.length === 10 ? `91${phone}` : phone)] }) },
          custom_data: { currency: "INR", value },
        }] } });
      }
      await q(`update bookings set ad_reported_at = now() where id = $1`, [b.id]);
      sent++;
    } catch (e) {
      failed++;
      console.error("[ads] could not report a booking:", e instanceof Error ? e.message : e);
    }
  }
  return { sent, failed };
}

/** The daily job: refreshes the last 30 days (platforms correct their numbers for a while) and sends waiting bookings. */
export async function runAdsJob() {
  const today = todayIST();
  let synced: Platform[] = [];
  for (const p of ["meta", "google"] as const) {
    try { synced = [...synced, ...(await syncAds([p], addDays(today, -30), today))]; } catch (e) { console.error(`[ads] ${p} sync failed:`, e instanceof Error ? e.message : e); }
  }
  return { synced, reported: await reportAdBookings() };
}

/* ------------------------------ Leads ------------------------------ */

export interface IncomingLead { externalId: string; source: "meta_form" | "google_form"; name: string; phone: string; email: string; campaign: string; answers: Record<string, string>; at?: Date }

/** Adds a lead from an ad form once, however many times the platform sends it. */
export async function addAdLead(l: IncomingLead): Promise<boolean> {
  const guests = Number(Object.entries(l.answers).find(([k]) => /guest|people|person/i.test(k))?.[1]?.match(/\d+/)?.[0] ?? 0);
  const dates = Object.entries(l.answers).filter(([k]) => /date|check.?in|when|arriv/i.test(k)).map(([, v]) => v).join(" – ");
  const r = await q1(
    `insert into leads (full_name, phone, email, source, campaign, guests_count, answers, external_id, created_at) values ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,coalesce($9, now())) on conflict (external_id) do nothing returning id`,
    [(l.name || "Unnamed lead").slice(0, 120), l.phone.slice(0, 40), l.email.slice(0, 200), l.source, l.campaign.slice(0, 200), guests >= 1 && guests <= 60 ? guests : null, JSON.stringify({ ...l.answers, ...(dates && { dates }) }), l.externalId, l.at ?? null]);
  return Boolean(r);
}
