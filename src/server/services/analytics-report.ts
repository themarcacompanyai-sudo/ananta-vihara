/** Business analytics: monthly series, breakdowns, funnel and computed insights. */
import "server-only";
import { q } from "../db";
import { addDays, todayIST } from "@/lib/dates";
import { computeInsights } from "@/lib/domain/insights";
import { breakdowns, conversionFunnel, monthlySeries, type Range } from "./metrics";
import { freeUnitCount } from "./availability";

export async function businessReport(range: Range, opts: { finance: boolean }) {
  const [months, b, funnel, festivals, rooms] = await Promise.all([
    monthlySeries(12),
    breakdowns(range),
    conversionFunnel(range),
    q<{ name_en: string; starts_on: string }>(
      `select name_en, starts_on::text from festivals where status = 'published' and verification_status = 'verified'
          and starts_on between $1::date and $2::date order by starts_on limit 3`,
      [todayIST(), addDays(todayIST(), 60)],
    ),
    q<{ id: string }>(`select id from rooms where status = 'published' and deleted_at is null`),
  ]);
  const upcoming = await Promise.all(
    festivals.map(async (f) => ({
      name: f.name_en,
      starts_on: f.starts_on,
      free_units: (await Promise.all(rooms.map((r) => freeUnitCount(r.id, f.starts_on, addDays(f.starts_on, 1))))).reduce((a, n) => a + n, 0),
    })),
  );
  const step = (s: string) => funnel.find((f) => f.step === s)?.n ?? 0;
  const periodBookings = b.status.filter((s) => s.key !== "expired").reduce((a, s) => a + s.n, 0);
  const insights = computeInsights({
    months,
    topArticle: b.articles[0] ?? null,
    topTemple: b.temples[0] ?? null,
    topFestival: b.festivalTraffic[0] ?? null,
    roomViews: step("Room views"),
    availabilitySearches: step("Availability searches"),
    websiteBookings: step("Confirmed website bookings"),
    abandonedHolds: b.abandoned,
    periodBookings,
    periodCancelled: b.status.find((s) => s.key === "cancelled")?.n ?? 0,
    upcomingFestivals: upcoming,
  });
  return {
    range,
    months: months.map((m) => ({
      month: m.month,
      bookings: m.bookings,
      cancelled: m.cancelled,
      occupancy_pct: m.capacity_nights ? Math.round((m.sold_nights / m.capacity_nights) * 1000) / 10 : null,
      sold_nights: m.sold_nights,
      capacity_nights: m.capacity_nights,
      ...(opts.finance ? { revenue_paise: Number(m.revenue_paise) } : {}),
    })),
    status: b.status,
    source: b.source,
    rooms: b.rooms.map((r) => ({ key: r.key, bookings: r.bookings, views: r.views, ...(opts.finance ? { revenue_paise: Number(r.revenue_paise) } : {}) })),
    traffic: { channels: b.channels, articles: b.articles, temples: b.temples, festivals: b.festivalTraffic, daily: b.traffic },
    funnel,
    abandoned_holds: b.abandoned,
    insights: opts.finance ? insights : insights.filter((i) => !/revenue/i.test(i.text)),
  };
}
