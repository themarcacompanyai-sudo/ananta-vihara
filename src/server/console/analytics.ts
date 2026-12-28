import "server-only";
import { q, q1 } from "../db";
import { env, integrations } from "../env";
import { getSettings, type Settings } from "../services/settings";
import { SOURCE_LABEL, type BookingSource } from "@/lib/domain/desk";
import { channelOf, pageGroup } from "@/lib/domain/crawlers";
import { visitsByDay } from "./visits";
import { buckets, previousRange, rangeDays } from "@/lib/domain/range";

type R = { from: string; to: string };
const ACTIVE = `('confirmed','checked_in','checked_out')`;
const DAY = `(created_at at time zone 'Asia/Kolkata')::date`;

interface Night { day: string; room_id: string; nights: number; rev: number }
/** Room revenue without GST, spread evenly over the nights of each stay. */
const nightsSold = (r: R) => q<Night>(
  `select d::date::text as day, b.room_id, count(*)::int as nights, coalesce(sum((b.total_paise - b.tax_paise)::numeric / b.nights), 0)::float8 as rev
     from generate_series($1::date, $2::date, interval '1 day') d join bookings b on b.check_in <= d::date and b.check_out > d::date and b.status in ${ACTIVE} group by 1, 2`, [r.from, r.to]);
interface Stay { room_id: string; source: BookingSource; total: number; paid_online: boolean }
/** Confirmed bookings whose check-in is in the range. */
const staysIn = (r: R) => q<Stay>(
  `select b.room_id, b.source, b.total_paise as total, exists (select 1 from payments p where p.booking_id = b.id and p.provider = 'razorpay' and p.captured_at is not null) as paid_online
     from bookings b where b.check_in between $1 and $2 and b.status in ${ACTIVE}`, [r.from, r.to]);

const sum = <T,>(l: T[], f: (x: T) => number) => l.reduce((a, x) => a + f(x), 0);

export type CheckState = "ok" | "mid" | "no";
export interface AiCheck { text: string; state: CheckState; key: "gbp" | "sitemap" | "cwv" | "reviews" | "bing" | null; note: string }

/** How easily search and AI assistants can read the site. Items with a key can't be measured from here, so staff mark them. */
export async function aiReadiness(s: Settings): Promise<{ score: number; checks: AiCheck[] }> {
  const t = await q1<{ guides: number; answered: number; rooms: number }>(
    `select (select count(*)::int from temples where status = 'published' and not is_demo) as guides, (select count(*)::int from temples where status = 'published' and not is_demo and length(intro_en) >= 80) as answered,
            (select count(*)::int from rooms where status = 'published' and deleted_at is null) as rooms`);
  const mark = (key: NonNullable<AiCheck["key"]>): CheckState => s.seo_engine.checks?.[key] ?? "no";
  const live = env().APP_ENV === "production";
  const checks: AiCheck[] = [
    { text: "LodgingBusiness schema (address, geo, price range)", key: null, state: t!.rooms && s.property.coordinates_verified ? "ok" : "mid", note: s.property.coordinates_verified ? "" : "Add and verify the map coordinates in Advanced settings" },
    { text: "FAQPage schema on FAQ section", key: null, state: "ok", note: "" },
    { text: "robots.txt allows GPTBot, PerplexityBot, ClaudeBot", key: null, state: live ? "ok" : "no", note: live ? "" : "Closed until launch: set APP_ENV to production" },
    { text: "Google Business Profile matches website NAP", key: "gbp", state: mark("gbp"), note: "Same name, address and phone in both places" },
    { text: "llms.txt summary file", key: null, state: live ? "ok" : "mid", note: live ? "" : "Built; opens at launch" },
    integrations.searchConsole() ? { text: "XML sitemap submitted to Search Console", key: null, state: "ok", note: "" } : { text: "XML sitemap submitted to Search Console", key: "sitemap", state: mark("sitemap"), note: "" },
    { text: "Answer-first headings on temple guides", key: null, state: !t!.guides || !t!.answered ? "no" : t!.answered === t!.guides ? "ok" : "mid", note: `${t!.answered} of ${t!.guides} published guides open with a summary` },
    { text: "Core Web Vitals pass on mobile", key: "cwv", state: mark("cwv"), note: "Test at pagespeed.web.dev" },
    { text: "50+ Google reviews", key: "reviews", state: mark("reviews"), note: "" },
    { text: "Bing Webmaster Tools verified", key: "bing", state: mark("bing"), note: "" },
  ];
  return { checks, score: Math.round((sum(checks, (c) => (c.state === "ok" ? 2 : c.state === "mid" ? 1 : 0)) / (checks.length * 2)) * 100) };
}

export async function analyticsBoard(range: R) {
  const prev = previousRange(range);
  const days = rangeDays(range);
  const rooms = await q<{ id: string; name: string; rate: number; units: number }>(
    `select r.id, r.name_en as name, r.base_price_paise as rate, count(u.id)::int as units from rooms r join physical_room_units u on u.room_id = r.id and u.status = 'active'
      where r.deleted_at is null and r.status <> 'archived' group by r.id order by r.sort_order, r.name_en`);
  const units = Math.max(1, sum(rooms, (r) => r.units));
  const [now, before] = [await nightsSold(range), await nightsSold(prev)];
  const [stays, staysBefore] = [await staysIn(range), await staysIn(prev)];
  const kpi = (n: Night[], s: Stay[]) => ({ rev: sum(n, (x) => x.rev), nights: sum(n, (x) => x.nights), occ: (sum(n, (x) => x.nights) / (days * units)) * 100, count: s.length, abv: s.length ? sum(s, (x) => x.total) / s.length : 0 });

  const series = buckets(range).map((b) => {
    const l = now.filter((x) => x.day >= b.from && x.day <= b.to);
    return { label: b.label, bar: Math.round(sum(l, (x) => x.rev)), line: (sum(l, (x) => x.nights) / (rangeDays(b) * units)) * 100 };
  });

  // Website visits. Each visit is one browser tab's session; its first page is where the person landed.
  const sessions = await q<{ path: string | null; host: string | null; src: string | null; medium: string | null; n: number; started: number }>(
    `with e as (select * from analytics_events where ${DAY} between $1 and $2 and session_id is not null and session_id <> 'anon'),
          first as (select distinct on (session_id) session_id, path, referrer_host, utm_source, utm_medium from e where event_type = 'page_view' order by session_id, created_at),
          s as (select distinct session_id from e where event_type = 'booking_started')
     select f.path, f.referrer_host as host, f.utm_source as src, f.utm_medium as medium, count(*)::int as n, count(s.session_id)::int as started from first f left join s using (session_id) group by 1,2,3,4`, [range.from, range.to]);
  const land = new Map<string, { n: number; started: number }>();
  const channels = new Map<string, number>();
  for (const s of sessions) {
    const g = land.get(pageGroup(s.path ?? "/")) ?? { n: 0, started: 0 };
    g.n += s.n;
    g.started += s.started;
    land.set(pageGroup(s.path ?? "/"), g);
    const c = channelOf(s.host, s.src, s.medium);
    channels.set(c, (channels.get(c) ?? 0) + s.n);
  }
  const f = (await q1<{ views: number; started: number; sent: number; confirmed: number; paid: number; enquiries: number; live: number }>(
    `select (select count(*)::int from analytics_events where event_type = 'page_view' and ${DAY} between $1 and $2) as views,
            (select count(distinct coalesce(nullif(session_id,'anon'), id::text))::int from analytics_events where event_type = 'booking_started' and ${DAY} between $1 and $2) as started,
            (select count(*)::int from bookings where (source in ('website','website_enquiry') or ad_click is not null) and ${DAY} between $1 and $2) as sent,
            (select count(*)::int from bookings where (source in ('website','website_enquiry') or ad_click is not null) and status in ${ACTIVE} and ${DAY} between $1 and $2) as confirmed,
            (select count(*)::int from bookings b where (source in ('website','website_enquiry') or ad_click is not null) and status in ${ACTIVE} and ${DAY} between $1 and $2 and exists (select 1 from payments p where p.booking_id = b.id and p.provider = 'razorpay' and p.captured_at is not null)) as paid,
            (select count(*)::int from bookings where source in ('website','website_enquiry','whatsapp') and status = 'requested' and ${DAY} between $1 and $2) as enquiries,
            (select count(distinct session_id)::int from analytics_events where created_at > now() - interval '5 minutes' and session_id is not null) as live`, [range.from, range.to]))!;

  const views = await q<{ room_id: string; views: number; starts: number }>(
    `select room_id, (count(*) filter (where event_type = 'room_view'))::int as views, (count(*) filter (where event_type = 'booking_started'))::int as starts from analytics_events where room_id is not null and ${DAY} between $1 and $2 group by 1`, [range.from, range.to]);
  const bySource = new Map<string, number>();
  for (const s of stays) {
    const name = s.source === "website" && s.paid_online ? "Website (paid)" : s.source === "website" ? "Website enquiry" : SOURCE_LABEL[s.source];
    bySource.set(name, (bySource.get(name) ?? 0) + 1);
  }
  const crawl = await q<{ bot: string; hits: number; before: number }>(
    `select bot, (coalesce(sum(hits) filter (where day between $1 and $2), 0))::int as hits, (coalesce(sum(hits) filter (where day between $3 and $4), 0))::int as before from crawler_visits where day between $3 and $2 group by bot order by 2 desc, bot limit 10`,
    [range.from, range.to, prev.from, prev.to]);
  const articles = await q<{ id: string; title: string; slug: string; at: Date; views: number; ai: number }>(
    `select a.id, a.title_en as title, a.slug, a.published_at as at, count(e.id)::int as views,
            (count(e.id) filter (where e.referrer_host ~ '(chatgpt|openai|perplexity|claude|gemini|copilot)'))::int as ai
       from articles a left join analytics_events e on e.article_id = a.id and e.event_type = 'article_view' where a.status = 'published' and not a.is_demo group by a.id order by a.published_at desc limit 5`);

  return {
    days, now: kpi(now, stays), before: kpi(before, staysBefore), series, daily: days <= 62,
    landing: [...land].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.n - a.n).slice(0, 5),
    channels: [...channels].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n),
    funnel: f, sources: [...bySource].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n),
    crawlers: crawl.filter((c) => c.hits > 0), crawlersBefore: sum(crawl, (c) => c.before),
    rooms: rooms.map((r) => {
      const n = now.filter((x) => x.room_id === r.id);
      const s = stays.filter((x) => x.room_id === r.id);
      const v = views.find((x) => x.room_id === r.id);
      const sold = sum(n, (x) => x.nights);
      return { id: r.id, name: r.name, rate: r.rate, views: v?.views ?? 0, starts: v?.starts ?? 0, confirmed: s.length, value: sum(s, (x) => x.total), adr: sold ? sum(n, (x) => x.rev) / sold : 0, occ: (sold / (days * r.units)) * 100 };
    }),
    articles: articles.map((a) => ({ ...a, at: new Date(a.at).toISOString() })),
    ai: await aiReadiness(await getSettings()),
    visits: await visitsByDay(range),
  };
}
export type AnalyticsBoard = Awaited<ReturnType<typeof analyticsBoard>>;
