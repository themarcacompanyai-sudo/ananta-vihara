import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { Db } from "@/server/db";
import { findPlace, placeNames, townNear } from "@/server/services/places";
import { roads } from "@/server/services/roads";
import { makeTrip, tripSchema } from "@/server/services/trip";
import { getJourney, saveJourney, savedJourneys } from "@/server/services/journey";
import { decodePolyline } from "@/lib/polyline";
import { DEFAULT_QUESTIONS, defaultAnswers, withStart, type Answers } from "@/lib/domain/trip";
import { freshDb, inDays } from "./helpers";

let db: Db;
beforeAll(async () => {
  db = await freshDb();
  await db.query(`update planner_kb set status = 'approved' where kind = 'temple'`);
}, 60_000);
afterEach(() => vi.unstubAllGlobals());

const ask = (answers: Answers, extra: object = {}) =>
  tripSchema.parse({ answers: { ...defaultAnswers(DEFAULT_QUESTIONS, inDays(0)), arrdate: inDays(20), ...answers }, journey: { ai: false, ...extra } });
const guest = { staff: false };
const noNetwork = () => vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));

describe("finding a town", () => {
  it("understands everyday spellings", () => {
    for (const [said, name] of [["Chennai", "Chennai"], ["from Trichy", "Tiruchirappalli"], ["T. Nagar, Chennai", "Chennai"], ["bangalore", "Bengaluru"], ["சென்னை", "Chennai"], ["Kanyakumari", "Kanniyakumari"]]) expect(findPlace(said)?.name).toBe(name);
    expect(findPlace("Qwzxy")).toBeNull();
    expect(findPlace("")).toBeNull();
  });
  it("offers names in both languages and knows the nearest town", () => {
    expect(placeNames("en")).toContain("Madurai");
    expect(placeNames("ta")).toContain("மதுரை");
    expect(townNear([10.8, 78.7])?.name).toBe("Tiruchirappalli");
    expect(townNear([5, 70])).toBeNull();
  });
});

describe("roads", () => {
  it("come from the measured set without asking anyone, in either direction", async () => {
    noNetwork();
    const stay: [number, number] = [8.5966, 77.9588];
    const temple: [number, number] = [8.63116, 77.9096];
    const [there, back] = await roads([[stay, temple], [temple, stay]]);
    expect(there!.metres).toBeGreaterThan(7000);
    expect(back!.metres).toBe(there!.metres);
    expect(decodePolyline(back!.line)).toEqual(decodePolyline(there!.line).reverse());
    expect(fetch).not.toHaveBeenCalled();
  });
  it("are asked for once and then remembered", async () => {
    const reply = vi.fn(async () => new Response(JSON.stringify({ code: "Ok", routes: [{ distance: 2500, duration: 300, geometry: "_p~iF~ps|U_ulLnnqC_mqNvxq`@" }] })));
    vi.stubGlobal("fetch", reply);
    const a: [number, number] = [38.5, -120.2];
    const b: [number, number] = [43.252, -126.453];
    expect((await roads([[a, b]]))[0]?.metres).toBe(2500);
    expect((await roads([[b, a]]))[0]?.metres).toBe(2500);
    expect(reply).toHaveBeenCalledTimes(1);
  });
  it("are reported as missing, not invented, when the server can't help", async () => {
    noNetwork();
    expect(await roads([[[20.1, 73.1], [20.2, 73.2]]])).toEqual([null]);
  });
});

describe("a journey from start to finish", () => {
  it("follows real roads from the airport and adds up", async () => {
    noNetwork();
    const t = await makeTrip(ask(withStart({ days: "2" }, "airport", "Madurai Airport"), { budget: 20_000 }), guest);
    const j = t.journey!;
    expect(j.stops[0].name).toBe("Madurai Airport");
    expect(j.legs.length).toBeGreaterThan(4);
    for (const l of j.legs) {
      expect(l.road).toBe(true);
      expect(decodePolyline(l.line).length).toBeGreaterThan(1);
    }
    // The first drive is far longer than a straight line would be.
    expect(j.days).toHaveLength(2);
    expect(j.days.reduce((n, d) => n + d.km, 0)).toBeGreaterThan(300);
    expect(j.cost.total).toBe(j.cost.lines.reduce((n, l) => n + l.amount, 0));
    expect(j.cost.budget).toBe(20_000);
    expect(Object.values(j.temples).every((c) => c.points.length > 0)).toBe(true);
    expect(j.aiState).toBe("off");
  });
  it("drives in from a guest's own town with places to rest", async () => {
    noNetwork();
    const j = (await makeTrip(ask(withStart({ from: "Chennai", days: "2" }, "home")), guest)).journey!;
    expect(j.legs[0].km).toBeGreaterThan(550);
    expect(j.legs[0].rests.length).toBeGreaterThan(2);
    expect(j.cost.lines.some((l) => l.key === "fuel")).toBe(true);
    const lost = (await makeTrip(ask(withStart({ from: "Qwzxy" }, "home")), guest)).journey!;
    expect(lost.unknownStart).toBe("Qwzxy");
    expect(lost.stops[0].kind).toBe("stay");
  });
  it("visits only the temples a guest picked", async () => {
    noNetwork();
    const j = (await makeTrip(ask(withStart({ want: "Nava Tirupati" }, "stay"), { temples: ["murappanadu-kailasanathar"] }), guest)).journey!;
    expect(Object.keys(j.temples)).toEqual(["murappanadu-kailasanathar"]);
  });
  it("leaves the plan as it was when no journey is asked for", async () => {
    const t = await makeTrip(tripSchema.parse({ answers: ask({ from: "Chennai" }).answers }), guest);
    expect([t.journey, t.token]).toEqual([null, null]);
  });
});

describe("sharing and saving", () => {
  it("opens by its private link, and belongs to one guest", async () => {
    noNetwork();
    const t = await makeTrip(ask(withStart({}, "stay")), guest);
    expect((await getJourney(t.token!))?.journey.stops.length).toBe(t.journey!.stops.length);
    expect(await getJourney("not-a-real-token-at-all")).toBeNull();
    const user = async (email: string) => {
      const [u] = await db.query<{ id: string }>(`insert into auth.users (id) values (gen_random_uuid()) returning id`);
      await db.query(`insert into profiles (id, email) values ($1, $2) on conflict (id) do update set email = excluded.email`, [u.id, email]);
      return { id: u.id, email } as Parameters<typeof saveJourney>[0];
    };
    const [one, two] = [await user("one@example.test"), await user("two@example.test")];
    await saveJourney(one, t.token!);
    await saveJourney(one, t.token!);
    await expect(saveJourney(two, t.token!)).rejects.toThrow(/can't be saved/);
    expect((await savedJourneys(one)).map((x) => x.share_token)).toEqual([t.token]);
    expect(await savedJourneys(two)).toEqual([]);
  });
  it("keeps the same link when the guest changes the plan", async () => {
    noNetwork();
    const input = ask(withStart({}, "stay"));
    const t = await makeTrip(input, guest);
    const again = await makeTrip({ ...input, planId: t.id, late: true }, guest);
    expect(again.token).toBe(t.token);
    expect(again.id).toBe(t.id);
  });
});

describe("the printed itinerary", () => {
  it("is a PDF in both languages, with letters the font can draw", async () => {
    noNetwork();
    const { renderJourneyPdf } = await import("@/server/services/journey-pdf");
    for (const locale of ["en", "ta"] as const) {
      const t = await makeTrip({ ...ask(withStart({ days: "1" }, "station", "Tirunelveli Junction")), locale }, guest);
      const pdf = await renderJourneyPdf((await getJourney(t.token!))!);
      expect(Buffer.from(pdf.slice(0, 5)).toString()).toBe("%PDF-");
      expect(pdf.length).toBeGreaterThan(10_000);
    }
  });
});
