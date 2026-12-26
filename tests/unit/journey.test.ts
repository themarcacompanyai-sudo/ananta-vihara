import { describe, expect, it } from "vitest";
import { cleanAdvice, estimateCost, orderHolds, pickRoom, pointAlong, restTimes, routeStops, DEFAULT_RATES, type RoomOffer } from "@/lib/domain/journey";
import { DEFAULT_QUESTIONS, defaultAnswers, planTrip, withStart, type Answers, type TripInput, type TripItem } from "@/lib/domain/trip";
import { decodePolyline, encodePolyline, simplifyLine } from "@/lib/polyline";

const today = "2026-12-20";
const temple = (id: string, lng: number, extra: Partial<TripItem> = {}): TripItem => ({ id, slug: `s-${id}`, kind: "temple", title: `Temple ${id}`, details: "", hours: "6:00 AM – 12:00 PM, 5:00 PM – 8:30 PM", circuit: "nava_tirupati", mins: 15, visit: 35, km: 5, approved: true, ai: false, at: [8.6, lng], ...extra });
const items = [temple("a", 77.97), temple("b", 77.99), temple("c", 78.01)];
const plan = (answers: Answers, over: Partial<TripInput> = {}) =>
  planTrip({ answers: { ...defaultAnswers(DEFAULT_QUESTIONS, today), from: "Chennai", ...answers }, questions: DEFAULT_QUESTIONS, items, sources: { inputs: true, web: false }, today, checkInTime: "12:00", checkOutTime: "11:00", ...over });
const seen = (p: ReturnType<typeof plan>) => p.days.flatMap((d) => d.filter((x) => x.kind === "temple").map((x) => x.id));
const stay = { name: "Ananta Vihara", at: [8.5966, 77.9588] as [number, number] };
const at = (x: { id?: string }) => { const k = items.find((t) => t.id === x.id); return k ? { at: [k.at![0], k.at![1]] as [number, number], visit: k.visit } : null; };

describe("road lines", () => {
  it("survive being packed and unpacked", () => {
    const line: [number, number][] = [[8.5966, 77.9588], [8.61202, 77.97222], [-1.5, -0.25]];
    expect(decodePolyline(encodePolyline(line))).toEqual(line);
  });
  it("lose only points that make no visible difference", () => {
    expect(simplifyLine([[8, 77], [8.5, 77.000001], [9, 77]], 10)).toEqual([[8, 77], [9, 77]]);
    expect(simplifyLine([[8, 77], [8.5, 77.1], [9, 77]], 10)).toHaveLength(3);
  });
  it("can be followed part of the way", () => {
    expect(pointAlong([[8, 77], [9, 77], [10, 77]], 0.75)[0]).toBeCloseTo(9.5, 5);
    expect(pointAlong([[8, 77], [9, 77]], 1)).toEqual([9, 77]);
  });
});

describe("choosing the temples and their order", () => {
  it("visits only the chosen temples, whatever group they are in", () => {
    expect(seen(plan({ want: "Nava Kailasam" }, { only: ["b"] }))).toEqual(["b"]);
  });
  it("follows an order where the doors are open", () => {
    expect(seen(plan(withStart({ eta: "07:00" }, "stay"), { order: ["c", "a", "b"] })).slice(0, 2)).toEqual(["c", "a"]);
  });
  it("refuses an order that drives much further or sees less", () => {
    const mine = plan({});
    expect(orderHolds(mine, mine, 0)).toBe(true);
    expect(orderHolds(mine, { ...mine, days: mine.days.map((d) => d.map((x) => ({ ...x, mins: (x.mins ?? 0) * 2 }))) }, 0)).toBe(false);
    expect(orderHolds(mine, { ...mine, days: [[]] }, 0)).toBe(false);
  });
});

describe("a plan on the map", () => {
  it("runs from the airport to the stay, the temples and back to the airport", () => {
    const p = plan(withStart({}, "airport", "Madurai Airport"));
    const { stops, moves } = routeStops(p, { stay, gate: { name: "Madurai Airport", at: [9.83631, 78.08967] }, temple: at });
    expect(stops[0].kind).toBe("start");
    expect(stops.at(-1)!.kind).toBe("end");
    expect(stops.filter((s) => s.kind === "temple")).toHaveLength(seen(p).length);
    expect(moves).toHaveLength(stops.length - 1);
    // Each move starts where the last one ended.
    moves.forEach((m, i) => expect([m.from, m.to]).toEqual([i, i + 1]));
  });
  it("drives in from the guest's town, and starts at the stay when the town isn't known", () => {
    const p = plan(withStart({ from: "Chennai" }, "home"));
    expect(routeStops(p, { stay, gate: { name: "Chennai", at: [13.0878, 80.2785] }, temple: at }).stops.slice(0, 2).map((s) => s.kind)).toEqual(["start", "stay"]);
    const lost = routeStops(p, { stay, gate: null, temple: at }).stops;
    expect(lost[0].kind).toBe("stay");
    expect(lost.some((s) => s.kind === "end")).toBe(false);
  });
  it("begins and ends at the villa for guests already there", () => {
    const { stops } = routeStops(plan(withStart({}, "stay")), { stay, gate: null, temple: at });
    expect([stops[0].kind, stops.at(-1)!.kind]).toEqual(["stay", "stay"]);
  });
  it("suggests rests only on long drives", () => {
    expect(restTimes(120)).toEqual([]);
    expect(restTimes(600)).toEqual([150, 300, 450]);
  });
});

describe("what it may cost", () => {
  const room = (name: string, sleeps: number, free: number, price: number | null): RoomOffer => ({ name, slug: name, sleeps, free, price: () => price });
  it("takes the cheapest room that is free", () => {
    expect(pickRoom([room("small", 2, 0, 1000), room("big", 5, 1, 3000)], 2)).toMatchObject({ amount: 3000, free: true });
    expect(pickRoom([room("small", 2, 2, 1000), room("big", 5, 1, 3000)], 4)).toMatchObject({ units: 2, amount: 2000 });
    expect(pickRoom([room("small", 2, 0, 1000)], 2)).toMatchObject({ free: false });
    expect(pickRoom([], 2)).toBeNull();
  });
  it("adds up the lines it shows", () => {
    const c = estimateCost({ people: 6, days: 2, nights: 1, km: 100.4, ownCar: false, rates: DEFAULT_RATES, rooms: [room("villa", 6, 1, 5000)], housed: false, budget: 10_000, locale: "en" });
    expect(c.lines.map((l) => l.key)).toEqual(["room", "cab", "food"]);
    expect(c.lines[1].amount).toBe(100 * 20 + 2 * 400);
    expect(c.total).toBe(c.lines.reduce((n, l) => n + l.amount, 0));
  });
  it("leaves the room out for guests already staying, and counts fuel for their own car", () => {
    const c = estimateCost({ people: 2, days: 1, nights: 1, km: 50, ownCar: true, rates: DEFAULT_RATES, rooms: [room("villa", 6, 1, 5000)], housed: true, budget: null, locale: "ta" });
    expect(c.lines.map((l) => l.key)).toEqual(["fuel", "food"]);
    expect(c.room).toBeNull();
  });
});

describe("the AI's advice", () => {
  const known = new Map([["x", "X"], ["y", "Y"], ["z", "Z"], ["w", "W"]]);
  const raw = { title: "A calm journey", summary: "A gentle trip by the river. It takes 45 minutes.", order: ["y", "made-up", "x", "y"], drop: ["x", "z"], why: [{ temple: "x", text: "Its carvings reward a slow look." }, { temple: "y", text: "Built in 1560." }, { temple: "nowhere", text: "Lovely." }], tips: ["Carry a cotton shawl.", "Opens at 6 AM."] };
  it("keeps known temples and drops every figure", () => {
    const a = cleanAdvice(raw, known, { drop: true, keep: ["x"] })!;
    expect(a.order).toEqual(["y", "x"]);
    expect(a.drop).toEqual(["z"]);
    expect(a.summary).toBe("A gentle trip by the river.");
    expect(a.why).toEqual({ x: "Its carvings reward a slow look." });
    expect(a.tips).toEqual(["Carry a cotton shawl."]);
  });
  it("drops centuries it was never told about, and garbled Tamil", () => {
    const a = cleanAdvice({ ...raw, why: [{ temple: "x", text: "A thirteenth-century hall." }, { temple: "y", text: "நாற்பtட தூண்கள்." }, { temple: "z", text: "அழகிய தூண்கள்." }] }, known, { drop: false, keep: [] })!;
    expect(a.why).toEqual({ z: "அழகிய தூண்கள்." });
  });
  it("may not leave temples out unless the guest wants a slow trip", () => {
    expect(cleanAdvice(raw, known, { drop: false, keep: [] })!.drop).toEqual([]);
  });
  it("is ignored when it isn't usable", () => {
    expect(cleanAdvice("nonsense", known, { drop: true, keep: [] })).toBeNull();
    expect(cleanAdvice({}, known, { drop: true, keep: [] })).toBeNull();
  });
});
