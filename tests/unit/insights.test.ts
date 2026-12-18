import { describe, expect, it } from "vitest";
import { computeInsights, type InsightInput } from "@/lib/domain/insights";

const base: InsightInput = {
  months: [], roomViews: 0, availabilitySearches: 0, websiteBookings: 0, abandonedHolds: 0, periodBookings: 0, periodCancelled: 0, upcomingFestivals: [],
};

describe("computeInsights", () => {
  it("says nothing when there is no data (no invented insights)", () => {
    expect(computeInsights(base)).toEqual([]);
  });
  it("names the top article only when it has views", () => {
    expect(computeInsights({ ...base, topArticle: { key: "Nava Tirupati guide", views: 0 } })).toEqual([]);
    const [i] = computeInsights({ ...base, topArticle: { key: "Nava Tirupati guide", views: 42 } });
    expect(i).toMatchObject({ kind: "fact", basis: "42 article views" });
    expect(i.text).toContain("Nava Tirupati guide");
  });
  it("flags room views with no bookings as a suggestion with its basis", () => {
    const [i] = computeInsights({ ...base, roomViews: 30, availabilitySearches: 12 });
    expect(i.kind).toBe("suggestion");
    expect(i.basis).toBe("30 room views, 12 availability searches, 0 website bookings");
  });
  it("only reports cancellation rate on a meaningful sample", () => {
    expect(computeInsights({ ...base, periodBookings: 2, periodCancelled: 2 })).toEqual([]);
    expect(computeInsights({ ...base, periodBookings: 10, periodCancelled: 3 })[0].text).toContain("30%");
  });
  it("compares occupancy month over month", () => {
    const months = [
      { month: "2026-11", bookings: 3, cancelled: 0, sold_nights: 15, capacity_nights: 60 },
      { month: "2026-12", bookings: 5, cancelled: 0, sold_nights: 31, capacity_nights: 62 },
    ];
    expect(computeInsights({ ...base, months })[0].text).toBe("Occupancy for 2026-12 is 50%, up from 25% in 2026-11.");
  });
  it("suggests promoting a festival only when rooms are actually free", () => {
    expect(computeInsights({ ...base, upcomingFestivals: [{ name: "Garuda Sevai", starts_on: "2027-05-20", free_units: 0 }] })).toEqual([]);
    expect(computeInsights({ ...base, upcomingFestivals: [{ name: "Garuda Sevai", starts_on: "2027-05-20", free_units: 2 }] })[0].kind).toBe("suggestion");
  });
});
