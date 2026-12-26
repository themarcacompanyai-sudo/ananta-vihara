import { describe, expect, it } from "vitest";
import { ARRIVALS, STARTS, DEFAULT_QUESTIONS, TripError, applyNote, clock, defaultAnswers, isShown, planText, planTrip, readHours, readNote, readQuestions, startOf, startPoints, wantedCircuits, withStart, type StartKind, type TripInput, type TripItem } from "@/lib/domain/trip";

const today = "2026-12-20";
const temple = (id: string, title: string, km: number, extra: Partial<TripItem> = {}): TripItem => ({ id, kind: "temple", title, details: "", hours: "6:00 AM – 12:00 PM, 5:00 PM – 8:30 PM", circuit: "nava_tirupati", mins: km * 2, visit: 35, km, approved: true, ai: false, ...extra });
const nine = Array.from({ length: 9 }, (_, i) => temple(`t${i + 1}`, i === 8 ? "Srivaikuntam Kallapiran" : `Temple ${i + 1}`, i + 1));
const plan = (answers: Record<string, string | boolean>, over: Partial<TripInput> = {}) =>
  planTrip({ answers: { ...defaultAnswers(DEFAULT_QUESTIONS, today), from: "Chennai", ...answers }, questions: DEFAULT_QUESTIONS, items: nine, sources: { inputs: true, web: false }, today, checkInTime: "12:00", checkOutTime: "11:00", ...over });
const visits = (p: ReturnType<typeof plan>) => p.days.flatMap((d) => d.filter((x) => x.kind === "temple"));

describe("reading opening hours", () => {
  it("reads the ways people write them", () => {
    expect(readHours("6 AM – 12 PM, 5 – 8:30 PM")).toEqual([[360, 720], [1020, 1230]]);
    expect(readHours("06:00-12:00 / 17:00 to 20:30")).toEqual([[360, 720], [1020, 1230]]);
    expect(readHours("10 - 1 PM")).toEqual([[600, 780]]);
    expect(readHours("Call before 8 PM")).toEqual([]);
  });
});

describe("reading a guest's note", () => {
  it("picks out the trip", () => {
    expect(readNote("We are 4 people coming from Chennai by train, reaching Tirunelveli at 6 AM on 3 Jan, staying until 5 January with my parents", today)).toEqual({
      people: 4, from: "Chennai", vehicle: "Train", arrival: "Tirunelveli Junction", eta: "06:00", arr: "2027-01-03", until: "2027-01-05", elders: true,
    });
  });
  it("doesn't take a date for a time, or accept a date that doesn't exist", () => {
    expect(readNote("we arrive by 3 jan", today)).toEqual({ arr: "2027-01-03" });
    expect(readNote("31 feb", today).arr).toBeUndefined();
  });
  it("fills the form and says what it understood", () => {
    const r = applyNote(DEFAULT_QUESTIONS, { ...defaultAnswers(DEFAULT_QUESTIONS, today), free: "6 people by flight to Madurai airport on 22 dec for 8 days" }, today);
    expect(r.answers).toMatchObject({ vehicle: "Flight", airport: "Madurai Airport", people: "6", arrdate: "2026-12-22", days: "5" });
    expect(r.got.join(" ")).toContain("up to 5");
  });
});

describe("planning", () => {
  it("only visits temples while they are open, one after another", () => {
    for (const eta of ["04:00", "06:30", "10:30", "13:00", "15:30", "18:00", "22:30"])
      for (const elders of [false, true])
        for (const vehicle of ["Car", "Train"]) {
          const p = plan({ eta, elders, vehicle, days: "3" });
          const stay = elders ? 50 : 35;
          expect(p.days).toHaveLength(3);
          expect(new Set(visits(p).map((v) => v.id)).size).toBe(visits(p).length);
          for (const d of p.days) {
            const t = d.filter((x) => x.kind === "temple");
            for (const v of t) expect((v.m >= 360 && v.m + stay <= 720) || (v.m >= 1020 && v.m + stay <= 1230), `${eta} ${vehicle} ${clock(v.m)}`).toBe(true);
            for (let i = 1; i < t.length; i++) expect(t[i].m).toBeGreaterThanOrEqual(t[i - 1].m + stay);
            expect(d.map((x) => x.m)).toEqual([...d.map((x) => x.m)].sort((a, b) => a - b));
          }
        }
  });
  it("covers all nine over three days and says what didn't fit in one", () => {
    expect(visits(plan({ days: "3" }))).toHaveLength(9);
    const one = plan({ days: "1" });
    expect(one.left.length).toBe(9 - visits(one).length);
    expect(one.left.length).toBeGreaterThan(0);
  });
  it("uses a temple's own hours", () => {
    const p = plan({ days: "2" }, { items: [temple("a", "Evening only", 2, { hours: "6 – 8 PM" })] });
    expect(visits(p)[0].m).toBeGreaterThanOrEqual(1080);
  });
  it("leaves out temples that aren't approved, are removed, or come from a source that is off", () => {
    const items = [nine[0], temple("p", "Pending", 2, { approved: false }), temple("w", "From the web", 3, { ai: true }), nine[3]];
    const p = plan({ days: "3" }, { items, excluded: ["t4"] });
    expect(visits(p).map((v) => v.id)).toEqual(["t1"]);
    expect(p.skipped).toBe(1);
    expect(visits(plan({ days: "3" }, { items, sources: { inputs: true, web: true } })).map((v) => v.id)).toEqual(["t1", "w", "t4"]);
  });
  it("stops at Srivaikuntam on the way when it is open", () => {
    const p = plan({ vehicle: "Train", station: "Tirunelveli Junction", eta: "07:00" });
    expect(visits(p)[0]).toMatchObject({ id: "t9", sub: "on the way" });
  });
  it("adds the breaks, starts later and moves the lunch to the approved restaurant", () => {
    const items: TripItem[] = [...nine, { ...temple("r", "Annapoorna", 3), kind: "restaurant", hours: "" }];
    const p = plan({ days: "2", breaks: true }, { items, late: true });
    expect(p.days[1][0].m).toBe(450);
    expect(p.days.flat().some((x) => x.txt.startsWith("Refreshment break"))).toBe(true);
    expect(p.days.flat().find((x) => x.kind === "food")?.sub).toContain("Annapoorna");
  });
  it("asks for what is missing and refuses past dates", () => {
    expect(() => plan({ from: " " })).toThrow(TripError);
    expect(() => plan({ arrdate: "2026-12-01" })).toThrow(/already passed/);
  });
  it("starts from any airport, station, bus stand, their own place or the villa", () => {
    const base = { ...defaultAnswers(DEFAULT_QUESTIONS, today), from: "" };
    for (const kind of Object.keys(STARTS) as StartKind[]) {
      const points = startPoints(kind);
      expect(points.length > 0).toBe(["airport", "station", "busto"].includes(kind));
      for (const point of points.length ? points : [undefined]) {
        const a = withStart(base, kind, point);
        expect(startOf(a)).toBe(kind);
        const p = plan({ ...a, from: kind === "home" ? "Madurai" : "" });
        expect(p.start).toBe(kind);
        expect(p.point).toBe(point ?? "");
        if (point) {
          expect(p.days[0][0].txt).toContain(point);
          expect(p.days.at(-1)!.at(-1)).toMatchObject({ kind: "travel", mins: ARRIVALS[point].mins });
        }
      }
    }
    expect(() => plan({ ...withStart(base, "home"), from: "" })).toThrow(TripError);
  });
  it("plans around a stay they already have, without check-in or check-out", () => {
    const p = plan({ ...withStart(defaultAnswers(DEFAULT_QUESTIONS, today), "stay"), from: "", eta: "07:00", days: "2" });
    const said = p.days.flat().map((x) => x.txt).join(" | ");
    expect(said).not.toMatch(/check|home/i);
    expect(p.days[0][0].txt).toBe("Start from Ananta Vihara");
    expect(p.days[1].at(-1)!.txt).toContain("trip complete");
    expect(visits(p).length).toBeGreaterThan(5);
  });
  it("allows for the real road between temples, and the drive back", () => {
    const papanasam = temple("a", "Papanasam", 78.8, { slug: "papanasam-papanasanathar", mins: 120 });
    const cheran = temple("b", "Cheranmahadevi", 56.1, { slug: "cheranmahadevi-kailasanathar", mins: 85 });
    const p = plan({ ...withStart(defaultAnswers(DEFAULT_QUESTIONS, today), "stay"), from: "", eta: "06:30", days: "1" }, { items: [papanasam, cheran] });
    const [first, second] = visits(p);
    expect(first).toMatchObject({ id: "b", mins: 85 });
    expect(second).toMatchObject({ id: "a", mins: 50 });
    expect(p.days[0].at(-1)).toMatchObject({ kind: "stay", mins: 120, m: second.m + 35 + 120 });
  });
  it("speaks Tamil", () => {
    const p = plan({ vehicle: "Flight" }, { locale: "ta" });
    expect(p.days[0][0].txt).toContain("தூத்துக்குடி");
    expect(planText(p, "x", (i) => `நாள் ${i + 1}`, "ta")).not.toMatch(/\bAM\b|\bPM\b/);
  });
});

describe("questions", () => {
  it("hides follow-ups of hidden questions", () => {
    const station = DEFAULT_QUESTIONS.find((q) => q.key === "station")!;
    expect(isShown(station, { vehicle: "Car" }, DEFAULT_QUESTIONS)).toBe(false);
    expect(isShown(station, { vehicle: "Train" }, DEFAULT_QUESTIONS)).toBe(true);
  });
  it("always keeps the ones the planner needs", () => {
    const q = readQuestions([{ key: "pooja", label: "Any special pooja?", type: "text" }, { broken: true }]);
    expect(q[0].key).toBe("pooja");
    expect(q.filter((x) => x.system)).toHaveLength(DEFAULT_QUESTIONS.filter((x) => x.system).length);
  });
  it("matches answers to temple groups", () => {
    expect(wantedCircuits("Nava Tirupati + Tiruchendur")).toEqual(["nava_tirupati", "tiruchendur"]);
    expect(wantedCircuits("Suggest for me")).toHaveLength(4);
  });
});
