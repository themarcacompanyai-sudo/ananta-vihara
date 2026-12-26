import { z } from "zod";
import { haversineMeters } from "@/lib/geo";
import type { LatLngPair } from "@/lib/polyline";
import type { PlanItem, StartKind, TripLocale, TripPlan } from "./trip";

/**
 * A trip plan on the ground: where each stop is, the road between them, and what it costs.
 * Times and order come from the trip planner, roads from a routing engine. The AI only ranks
 * temples and writes notes; it never supplies a position, a distance or a time.
 */

/* ------------------------------ What the guest can ask for ------------------------------ */

export const LIKES = {
  unhurried: { en: "Unhurried", ta: "நிதானமாக" },
  architecture: { en: "Architecture and sculpture", ta: "கட்டிடக்கலை, சிற்பங்கள்" },
  legends: { en: "Stories and legends", ta: "தல வரலாறு" },
  alwars: { en: "Alwars and hymns", ta: "ஆழ்வார்கள், பாசுரங்கள்" },
  river: { en: "River and nature", ta: "ஆறு, இயற்கை" },
  children: { en: "With children", ta: "குழந்தைகளுடன்" },
  photos: { en: "Photography", ta: "புகைப்படம்" },
} as const satisfies Record<string, Record<TripLocale, string>>;
export type Like = keyof typeof LIKES;
export const likeText = (l: Like, locale: TripLocale) => LIKES[l][locale];

export const journeyAskSchema = z.object({
  /** Temples the guest wants for certain, by slug. None means the planner chooses. */
  temples: z.array(z.string().max(120)).max(20).default([]),
  /** Rupees for the whole group. */
  budget: z.number().int().min(500).max(5_000_000).nullable().default(null),
  likes: z.array(z.enum(Object.keys(LIKES) as [Like, ...Like[]])).max(7).default([]),
  ai: z.boolean().default(true),
});
export type JourneyAsk = z.infer<typeof journeyAskSchema>;

/* ------------------------------ The journey ------------------------------ */

export type StopKind = "start" | "stay" | "temple" | "end";
export interface JourneyStop {
  kind: StopKind;
  name: string;
  at: LatLngPair;
  day: number;
  /** Minutes after midnight on arrival; null for the town a guest sets out from. */
  m: number | null;
  slug?: string;
  /** Minutes spent at a temple. */
  visit?: number;
}
export interface RestStop { name: string; at: LatLngPair; /** Minutes of driving since the leg began. */ after: number }
export interface JourneyLeg {
  from: number;
  to: number;
  day: number;
  /** Kilometres by road, or null when no road could be found. */
  km: number | null;
  mins: number | null;
  /** Encoded polyline of the road; only the two ends when `road` is false. */
  line: string;
  road: boolean;
  rests: RestStop[];
}
export interface JourneyMeal { m: number | null; txt: string; sub?: string }
export interface JourneyDay {
  date: string;
  from: string;
  temples: string[];
  km: number;
  mins: number;
  /** Some road of the day could not be measured, so km and mins fall short. */
  partial: boolean;
  sleep: string | null;
  meals: JourneyMeal[];
}
export interface JourneyTemple {
  slug: string;
  name: string;
  town: string;
  deity: string;
  photo: string | null;
  about: string;
  points: string[];
  hours: string;
  hoursVerified: boolean;
  at: LatLngPair;
  /** Why the AI thinks this temple suits the guest. */
  why?: string;
}
export type CostKey = "room" | "cab" | "fuel" | "food";
export interface CostLine { key: CostKey; amount: number; /** What was multiplied, in words. */ how: string }
export interface JourneyCost {
  lines: CostLine[];
  total: number;
  people: number;
  budget: number | null;
  /** The room this counts, and whether it is free on those dates. */
  room: { name: string; slug: string; units: number; nights: number; free: boolean } | null;
}
export interface JourneyAi { title: string; summary: string; tips: string[]; why: Record<string, string>; order: string[]; drop: string[] }
export interface Journey {
  v: 1;
  locale: TripLocale;
  start: StartKind;
  people: number;
  stops: JourneyStop[];
  legs: JourneyLeg[];
  days: JourneyDay[];
  temples: Record<string, JourneyTemple>;
  cost: JourneyCost;
  ai: JourneyAi | null;
  /** used: the AI's advice is in the plan; busy: it did not answer in time; off: not asked for or not set up. */
  aiState: "used" | "busy" | "off";
  /** The town typed in "Coming from" that isn't on our map. */
  unknownStart: string | null;
}

const near = (a: LatLngPair, b: LatLngPair) => haversineMeters({ lat: a[0], lng: a[1] }, { lat: b[0], lng: b[1] }) < 40;

export interface RoutePlaces {
  stay: { name: string; at: LatLngPair };
  /** The airport, station, bus stand or town the trip starts and ends at; null when it starts at the stay or is unknown. */
  gate: { name: string; at: LatLngPair } | null;
  temple: (item: PlanItem) => { at: LatLngPair; visit: number } | null;
}
export interface Move { from: number; to: number; day: number; /** Driving minutes the plan allowed. */ mins?: number }

/** Puts a plan on the map: the stops in order, and which stop leads to which. */
export function routeStops(plan: TripPlan, places: RoutePlaces): { stops: JourneyStop[]; moves: Move[] } {
  const stops: JourneyStop[] = [];
  const moves: Move[] = [];
  const go = (stop: JourneyStop, mins?: number) => {
    const last = stops.at(-1);
    if (last && near(last.at, stop.at)) return;
    stops.push(stop);
    if (last) moves.push({ from: stops.length - 2, to: stops.length - 1, day: stop.day, mins });
  };
  const { stay, gate } = places;
  const fromGate = plan.start !== "stay" && gate;
  const byCar = plan.start === "home";
  if (fromGate) go({ kind: "start", name: gate.name, at: gate.at, day: 0, m: byCar ? null : (plan.days[0]?.[0]?.m ?? null) });
  else go({ kind: "stay", name: stay.name, at: stay.at, day: 0, m: plan.days[0]?.[0]?.m ?? null });

  let arrived = !fromGate;
  plan.days.forEach((items, day) => {
    items.forEach((x, k) => {
      if (x.kind === "temple") {
        const t = places.temple(x);
        if (t) go({ kind: "temple", name: x.txt, at: t.at, day, m: x.m, slug: x.slug, visit: t.visit }, x.mins);
        arrived = true;
      } else if (x.kind === "stay") {
        go({ kind: "stay", name: stay.name, at: stay.at, day, m: x.m }, x.mins);
        arrived = true;
      } else if (x.kind === "travel") {
        const leaving = arrived && day === plan.days.length - 1 && k === items.length - 1;
        if (leaving && gate && plan.start !== "stay") go({ kind: "end", name: gate.name, at: gate.at, day, m: byCar ? null : x.m }, x.mins);
        // Driving from home, the first line of the plan is reaching the stay.
        else if (!arrived && byCar) {
          go({ kind: "stay", name: stay.name, at: stay.at, day, m: x.m });
          arrived = true;
        }
      }
    });
  });
  return { stops, moves };
}

/** Where to rest on a long drive: every `every` minutes, but not in the last hour. */
export function restTimes(mins: number, every = 150): number[] {
  const out: number[] = [];
  for (let t = every; t <= mins - 60; t += every) out.push(t);
  return out;
}

/** The point a share of the way along a line, by distance. */
export function pointAlong(line: LatLngPair[], share: number): LatLngPair {
  const steps = line.slice(1).map((p, i) => haversineMeters({ lat: line[i][0], lng: line[i][1] }, { lat: p[0], lng: p[1] }));
  let left = steps.reduce((n, d) => n + d, 0) * Math.max(0, Math.min(1, share));
  for (let i = 0; i < steps.length; i++) {
    if (left <= steps[i] && steps[i] > 0) {
      const f = left / steps[i];
      return [line[i][0] + (line[i + 1][0] - line[i][0]) * f, line[i][1] + (line[i + 1][1] - line[i][1]) * f];
    }
    left -= steps[i];
  }
  return line[line.length - 1];
}

/* ------------------------------ Money ------------------------------ */

/** Everyday costs used in the estimate. General assumptions until the owner sets their own in Journey planner → Planner setup. */
export const costRatesSchema = z.object({
  cab_km: z.number().min(1).max(500),
  van_km: z.number().min(1).max(500),
  driver_day: z.number().min(0).max(10_000),
  fuel_km: z.number().min(1).max(100),
  food_day: z.number().min(0).max(10_000),
});
export type CostRates = z.infer<typeof costRatesSchema>;
export const DEFAULT_RATES: CostRates = { cab_km: 14, van_km: 20, driver_day: 400, fuel_km: 8, food_day: 500 };

export interface RoomOffer { name: string; slug: string; sleeps: number; free: number; /** Rupees for one unit for the whole stay, tax included. */ price: (guests: number) => number | null }

/** The cheapest way to house the group, from rooms that are free if there are any. */
export function pickRoom(rooms: RoomOffer[], people: number): { room: RoomOffer; units: number; amount: number; free: boolean } | null {
  const options = rooms.flatMap((room) => {
    const units = Math.ceil(people / room.sleeps);
    let amount = 0;
    for (let u = 0; u < units; u++) {
      const guests = Math.floor(people / units) + (u < people % units ? 1 : 0);
      const p = room.price(guests);
      if (p === null) return [];
      amount += p;
    }
    return [{ room, units, amount, free: room.free >= units }];
  });
  return options.sort((a, b) => Number(b.free) - Number(a.free) || a.amount - b.amount)[0] ?? null;
}

const rs = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const WORDS = {
  en: { room: (n: string, u: number, g: number) => `${n}${u > 1 ? ` × ${u}` : ""}, ${g} night${g > 1 ? "s" : ""}, with tax`, cab: (km: number, r: string, v: number, d: number, dr: string) => `${km} km × ${r}${v > 1 ? ` × ${v} vehicles` : ""} + driver ${dr} × ${d} day${d > 1 ? "s" : ""}`, fuel: (km: number, r: string, v: number) => `${km} km × ${r}${v > 1 ? ` × ${v} cars` : ""}`, food: (p: number, d: number, r: string) => `${p} ${p > 1 ? "people" : "person"} × ${d} day${d > 1 ? "s" : ""} × ${r}` },
  ta: { room: (n: string, u: number, g: number) => `${n}${u > 1 ? ` × ${u}` : ""}, ${g} இரவு, வரி உட்பட`, cab: (km: number, r: string, v: number, d: number, dr: string) => `${km} கி.மீ × ${r}${v > 1 ? ` × ${v} வாகனங்கள்` : ""} + ஓட்டுநர் ${dr} × ${d} நாள்`, fuel: (km: number, r: string, v: number) => `${km} கி.மீ × ${r}${v > 1 ? ` × ${v} கார்கள்` : ""}`, food: (p: number, d: number, r: string) => `${p} பேர் × ${d} நாள் × ${r}` },
};

export interface CostInput { people: number; days: number; nights: number; km: number; ownCar: boolean; rates: CostRates; rooms: RoomOffer[]; /** Already staying: the room is booked. */ housed: boolean; budget: number | null; locale: TripLocale }

export function estimateCost(i: CostInput): JourneyCost {
  const w = WORDS[i.locale];
  const lines: CostLine[] = [];
  const room = i.housed ? null : pickRoom(i.rooms, i.people);
  if (room) lines.push({ key: "room", amount: room.amount, how: w.room(room.room.name, room.units, i.nights) });
  const km = Math.round(i.km);
  if (i.ownCar) {
    const cars = Math.ceil(i.people / 5);
    lines.push({ key: "fuel", amount: km * i.rates.fuel_km * cars, how: w.fuel(km, rs(i.rates.fuel_km), cars) });
  } else {
    const big = i.people > 4;
    const cabs = big ? Math.ceil(i.people / 12) : 1;
    const rate = big ? i.rates.van_km : i.rates.cab_km;
    lines.push({ key: "cab", amount: (km * rate + i.days * i.rates.driver_day) * cabs, how: w.cab(km, rs(rate), cabs, i.days, rs(i.rates.driver_day)) });
  }
  lines.push({ key: "food", amount: i.people * i.days * i.rates.food_day, how: w.food(i.people, i.days, rs(i.rates.food_day)) });
  const rounded = lines.map((l) => ({ ...l, amount: Math.round(l.amount) }));
  return {
    lines: rounded, total: rounded.reduce((n, l) => n + l.amount, 0), people: i.people, budget: i.budget,
    room: room && { name: room.room.name, slug: room.room.slug, units: room.units, nights: i.nights, free: room.free },
  };
}

/* ------------------------------ The AI's advice ------------------------------ */

const line = (max: number) => z.string().trim().max(max).catch("");
export const adviceSchema = z.object({
  title: line(120),
  summary: line(600),
  order: z.array(z.string()).max(60).catch([]),
  drop: z.array(z.string()).max(60).catch([]),
  why: z.array(z.object({ temple: z.string(), text: z.string() })).max(60).catch([]),
  tips: z.array(z.string()).max(8).catch([]),
});

/** Sentences with a number in them would be a time, distance, price or date the AI made up; so would a century in words. */
const CLAIM = /\d|https?:|centur|நூற்றாண்டு/i;
/** A Latin letter inside a Tamil word is a slip of the model. */
const SLIP = /[\u0B80-\u0BFF][A-Za-z]|[A-Za-z][\u0B80-\u0BFF]/;
const plain = (s: string, max: number) => {
  const text = s.replace(/[*_#`<>]/g, "").replace(/\s+/g, " ").trim();
  return text && text.length <= max && !CLAIM.test(text) && !SLIP.test(text) ? text : "";
};

/** Keeps only what the AI may decide: known temples, and notes without figures. */
export function cleanAdvice(raw: unknown, known: Map<string, string>, may: { drop: boolean; keep: string[] }): JourneyAi | null {
  const r = adviceSchema.safeParse(raw);
  if (!r.success) return null;
  const a = r.data;
  const real = (list: string[]) => [...new Set(list)].filter((s) => known.has(s));
  const order = real(a.order);
  const drop = may.drop ? real(a.drop).filter((s) => !may.keep.includes(s)).slice(0, Math.floor(known.size / 2)) : [];
  const why = Object.fromEntries(a.why.filter((w) => known.has(w.temple)).map((w) => [w.temple, plain(w.text, 260)]).filter(([, t]) => t));
  const sentences = a.summary.split(/(?<=[.!?])\s+/).map((s) => plain(s, 400)).filter(Boolean).join(" ");
  const ai = { title: plain(a.title, 90), summary: sentences, tips: a.tips.map((t) => plain(t, 220)).filter(Boolean).slice(0, 4), why, order, drop };
  return ai.order.length || ai.summary || Object.keys(ai.why).length ? ai : null;
}

const visits = (p: TripPlan) => p.days.reduce((n, d) => n + d.filter((x) => x.kind === "temple").length, 0);
const driving = (p: TripPlan) => p.days.reduce((n, d) => n + d.reduce((m, x) => m + (x.mins ?? 0), 0), 0);
/** The AI's order is used only when it sees as many temples without noticeably more driving. */
export const orderHolds = (mine: TripPlan, theirs: TripPlan, dropped: number) => visits(theirs) >= visits(mine) - dropped && visits(theirs) > 0 && driving(theirs) <= driving(mine) * 1.15 + 10;
