/**
 * Business insights derived only from measured numbers. Each insight is either a
 * "fact" (restates a metric) or a "suggestion" (an action prompted by one), and
 * carries the figures it is based on. Nothing here is generated or estimated.
 */
export interface InsightInput {
  months: { month: string; bookings: number; cancelled: number; sold_nights: number; capacity_nights: number }[];
  topArticle?: { key: string; views: number } | null;
  topTemple?: { key: string; views: number } | null;
  topFestival?: { key: string; views: number } | null;
  roomViews: number;
  availabilitySearches: number;
  websiteBookings: number;
  abandonedHolds: number;
  periodBookings: number;
  periodCancelled: number;
  upcomingFestivals: { name: string; starts_on: string; free_units?: number }[];
}

export interface Insight {
  kind: "fact" | "suggestion";
  text: string;
  basis: string;
}

const pct = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 100) : 0);

export function computeInsights(i: InsightInput): Insight[] {
  const out: Insight[] = [];
  if (i.topArticle && i.topArticle.views > 0) {
    out.push({ kind: "fact", text: `Your most-read travel guide this period is “${i.topArticle.key}”.`, basis: `${i.topArticle.views} article views` });
  }
  if (i.topTemple && i.topTemple.views > 0) {
    out.push({ kind: "fact", text: `The most-visited temple page is ${i.topTemple.key}.`, basis: `${i.topTemple.views} page views` });
  }
  if (i.roomViews >= 10 && i.websiteBookings === 0) {
    out.push({
      kind: "suggestion",
      text: "Visitors are viewing rooms but none completed a website booking. Check room photos, prices and the checkout step.",
      basis: `${i.roomViews} room views, ${i.availabilitySearches} availability searches, 0 website bookings`,
    });
  } else if (i.availabilitySearches >= 10 && i.websiteBookings > 0) {
    out.push({ kind: "fact", text: `${pct(i.websiteBookings, i.availabilitySearches)}% of availability searches became a website booking.`, basis: `${i.websiteBookings} bookings from ${i.availabilitySearches} searches` });
  }
  if (i.abandonedHolds > 0) {
    out.push({
      kind: "suggestion",
      text: `${i.abandonedHolds} reservation hold${i.abandonedHolds > 1 ? "s" : ""} expired before payment. Consider following up where the guest left contact details.`,
      basis: `${i.abandonedHolds} expired hold${i.abandonedHolds > 1 ? "s" : ""}`,
    });
  }
  if (i.periodBookings >= 5) {
    const rate = pct(i.periodCancelled, i.periodBookings);
    if (rate >= 20) out.push({ kind: "suggestion", text: `Cancellations are high at ${rate}% of reservations. Review the reasons recorded on cancelled stays.`, basis: `${i.periodCancelled} of ${i.periodBookings} reservations` });
  }
  const [prev, cur] = i.months.slice(-2);
  if (prev && cur && prev.capacity_nights > 0 && cur.capacity_nights > 0) {
    const a = pct(prev.sold_nights, prev.capacity_nights);
    const b = pct(cur.sold_nights, cur.capacity_nights);
    if (a !== b) out.push({ kind: "fact", text: `Occupancy for ${cur.month} is ${b}%, ${b > a ? "up" : "down"} from ${a}% in ${prev.month}.`, basis: `${cur.sold_nights}/${cur.capacity_nights} vs ${prev.sold_nights}/${prev.capacity_nights} nights` });
  }
  for (const f of i.upcomingFestivals.slice(0, 2)) {
    if (f.free_units !== undefined && f.free_units > 0) {
      out.push({ kind: "suggestion", text: `${f.name} begins ${f.starts_on} and rooms are still free for those dates. Consider featuring the festival guide and stay on the homepage.`, basis: `${f.free_units} unit(s) free on the opening night` });
    }
  }
  if (i.topFestival && i.topFestival.views > 0) {
    out.push({ kind: "fact", text: `Festival interest is led by ${i.topFestival.key}.`, basis: `${i.topFestival.views} festival page views` });
  }
  return out;
}
