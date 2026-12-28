import "server-only";
import { q } from "../db";
import { channelOf } from "@/lib/domain/crawlers";

type R = { from: string; to: string };
const DAY = `(e.created_at at time zone 'Asia/Kolkata')::date`;
const PAGES_A_DAY = 12;

export interface VisitCount { name: string; n: number }
export interface VisitPage extends VisitCount { path: string; tamil: number }
export interface VisitDay { day: string; visitors: number; views: number; channels: VisitCount[]; pages: VisitPage[]; otherPages: number }

const FIXED: Record<string, string> = {
  "/": "Home page",
  "/accommodation": "Rooms",
  "/temples": "Temple guide",
  "/journey-planner": "Journey planner",
  "/festivals": "Festivals",
  "/journal": "Travel journal",
  "/destinations": "Nearby places",
  "/pilgrimage-guides": "Pilgrimage guides",
  "/travel-guides": "Travel guides",
  "/contact": "Contact",
  "/book": "Booking page",
  "/account": "My bookings",
  "/booking/…": "A guest's booking",
  "/pay/…": "A payment page",
};

/** One key for a page in both languages. Booking references never reach the statistics. */
export function pageKey(path: string | null): string {
  const p = (path ?? "/").split(/[?#]/)[0].replace(/^\/ta(?=\/|$)/, "").replace(/\/+$/, "") || "/";
  const priv = /^\/(booking|pay)\//.exec(p);
  return priv ? `/${priv[1]}/…` : p.startsWith("/account") ? "/account" : p;
}

const add = (m: Map<string, number>, k: string, n: number) => m.set(k, (m.get(k) ?? 0) + n);
const ranked = (m: Map<string, number>): VisitCount[] => [...m].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));

/** Day by day: how many people came, how they found the site and which pages they opened. Newest day first. */
export async function visitsByDay(range: R): Promise<{ days: VisitDay[]; pages: VisitPage[] }> {
  // How a visit began is taken from its first page of the day.
  const came = await q<{ day: string; host: string | null; src: string | null; medium: string | null; n: number }>(
    `with first as (select distinct on (${DAY}, e.session_id) ${DAY} as day, e.referrer_host, e.utm_source, e.utm_medium from analytics_events e
                     where e.event_type = 'page_view' and e.session_id is not null and e.session_id <> 'anon' and ${DAY} between $1 and $2 order by ${DAY}, e.session_id, e.created_at, e.id)
     select day::text as day, referrer_host as host, utm_source as src, utm_medium as medium, count(*)::int as n from first group by 1, 2, 3, 4`, [range.from, range.to]);
  const opened = await q<{ day: string; path: string | null; n: number }>(
    `select ${DAY}::text as day, e.path, count(*)::int as n from analytics_events e where e.event_type = 'page_view' and ${DAY} between $1 and $2 group by 1, 2`, [range.from, range.to]);
  const titles = await q<{ slug: string; name: string }>(
    `select slug, name_en as name from temples union all select slug, name_en from rooms union all select slug, name_en from festivals union all select slug, title_en from articles`);
  const bySlug = new Map(titles.map((x) => [x.slug, x.name]));
  const nameOf = (key: string) => FIXED[key] ?? bySlug.get(key.split("/").pop()!) ?? key;

  const days = new Map<string, { channels: Map<string, number>; pages: Map<string, number>; tamil: Map<string, number> }>();
  const all = { pages: new Map<string, number>(), tamil: new Map<string, number>() };
  const at = (day: string) => {
    let d = days.get(day);
    if (!d) days.set(day, (d = { channels: new Map(), pages: new Map(), tamil: new Map() }));
    return d;
  };
  for (const c of came) {
    const channel = channelOf(c.host, c.src, c.medium);
    // "Other sites" says little, so the site itself is named.
    add(at(c.day).channels, channel === "Other sites" ? (c.host ?? c.src ?? channel).replace(/^www\./, "") : channel, c.n);
  }
  for (const o of opened) {
    const key = pageKey(o.path);
    const tamil = /^\/ta(\/|$)/.test(o.path ?? "");
    for (const d of [at(o.day), all]) {
      add(d.pages, key, o.n);
      if (tamil) add(d.tamil, key, o.n);
    }
  }
  const pageList = (d: { pages: Map<string, number>; tamil: Map<string, number> }): VisitPage[] => ranked(d.pages).map((p) => ({ path: p.name, name: nameOf(p.name), n: p.n, tamil: d.tamil.get(p.name) ?? 0 }));

  return {
    days: [...days]
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([day, d]) => {
        const pages = pageList(d);
        const channels = ranked(d.channels);
        return { day, visitors: channels.reduce((a, c) => a + c.n, 0), views: pages.reduce((a, p) => a + p.n, 0), channels, pages: pages.slice(0, PAGES_A_DAY), otherPages: Math.max(0, pages.length - PAGES_A_DAY) };
      }),
    pages: pageList(all).slice(0, PAGES_A_DAY),
  };
}
