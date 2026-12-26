import "server-only";
import { z } from "zod";
import { db, q, q1 } from "../db";
import { randomToken } from "../crypto";
import { STAY_POINT, haversineMeters, type LatLng } from "@/lib/geo";
import { ARRIVALS } from "@/lib/domain/trip";
import { isIsoDate } from "@/lib/dates";
import { listPublicTemples, type Temple } from "./content";
import { getSettings } from "./settings";
import { routeBetween, type Leg, type TravelMode } from "./routing";

export const plannerInputSchema = z.object({
  start: z.string().max(120).default("property"), // "property", a temple slug, or the name of an airport, station or bus stand
  travelDate: z.string().refine(isIsoDate).optional().or(z.literal("").transform(() => undefined)),
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).default("07:00"),
  travellers: z.coerce.number().int().min(1).max(30).default(2),
  hours: z.coerce.number().min(1).max(16).default(8),
  mode: z.enum(["driving", "two_wheeler", "walking"]).default("driving"),
  temples: z.array(z.string().max(120)).min(1, "Choose at least one temple").max(12),
  order: z.enum(["optimised", "as_selected"]).default("optimised"),
  lunch: z.boolean().default(true),
  returnToStart: z.boolean().default(true),
});
export type PlannerInput = z.infer<typeof plannerInputSchema>;

export interface PlanStop {
  kind: "start" | "temple" | "lunch" | "end";
  label: string;
  label_ta?: string;
  slug?: string;
  temple_id?: string;
  lat: number | null;
  lng: number | null;
  /** Leg arriving at this stop. */
  leg: Leg | null;
  visit_minutes: number;
  arrive?: string | null;
  depart?: string | null;
}

export interface Plan {
  input: PlanInputEcho;
  stops: PlanStop[];
  geometry: [number, number][];
  provider: "google" | "mapbox" | "none";
  total_distance_m: number | null;
  distance_kind: "routed" | "straight_line";
  total_minutes: number | null;
  visit_minutes: number;
  exceeds_hours: boolean;
  skipped: string[];
}
type PlanInputEcho = PlannerInput & { startLabel: string };

const LUNCH_AFTER = 12 * 60 + 15;
const LUNCH_MINUTES = 60;

function hhmm(min: number): string {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** Nearest-neighbour ordering — only decides the order of visits, never shown as a distance. */
function nearestOrder<T extends LatLng>(start: LatLng, pts: T[]): T[] {
  const left = [...pts];
  const out: T[] = [];
  let cur: LatLng = start;
  while (left.length) {
    let best = 0;
    for (let i = 1; i < left.length; i++) if (haversineMeters(cur, left[i]) < haversineMeters(cur, left[best])) best = i;
    const next = left.splice(best, 1)[0];
    out.push(next);
    cur = next;
  }
  return out;
}

async function suggestedMinutes(): Promise<Map<string, number>> {
  const rows = await q<{ temple_id: string; suggested_minutes: number }>(
    `select s.temple_id, max(s.suggested_minutes)::int as suggested_minutes from pilgrimage_stops s join pilgrimage_routes r on r.id = s.route_id where r.status = 'published' group by s.temple_id`,
  );
  return new Map(rows.map((r) => [r.temple_id, r.suggested_minutes]));
}

export async function buildPlan(input: PlannerInput): Promise<Plan> {
  const [settings, temples, minutes] = await Promise.all([getSettings(), listPublicTemples(), suggestedMinutes()]);
  const bySlug = new Map(temples.map((t) => [t.slug, t]));
  const p = settings.property;
  let start: { label: string; label_ta?: string; lat: number | null; lng: number | null; slug?: string };
  if (input.start !== "property" && bySlug.has(input.start)) {
    const t = bySlug.get(input.start)!;
    start = { label: t.name_en, label_ta: t.name_ta, lat: t.latitude, lng: t.longitude, slug: t.slug };
  } else if (Object.hasOwn(ARRIVALS, input.start)) {
    const a = ARRIVALS[input.start];
    start = { label: input.start, label_ta: a.ta, lat: a.at[0], lng: a.at[1] };
  } else {
    start = { label: p.name, lat: p.latitude ?? STAY_POINT.lat, lng: p.longitude ?? STAY_POINT.lng };
  }

  const chosen = [...new Set(input.temples)].map((s) => bySlug.get(s)).filter((t): t is Temple => Boolean(t) && t!.slug !== start.slug);
  const located = chosen.filter((t) => t.latitude !== null && t.longitude !== null);
  const skipped = chosen.filter((t) => !located.includes(t)).map((t) => t.name_en);
  const startPt = start.lat !== null && start.lng !== null ? { lat: start.lat, lng: start.lng } : null;

  const withPts = located.map((t) => ({ t, lat: t.latitude!, lng: t.longitude! }));
  const ordered = input.order === "optimised" && startPt ? nearestOrder(startPt, withPts) : withPts;

  const pts: LatLng[] = [...(startPt ? [startPt] : []), ...ordered.map((o) => ({ lat: o.lat, lng: o.lng })), ...(input.returnToStart && startPt && ordered.length ? [startPt] : [])];
  const route = await routeBetween(pts, input.mode as TravelMode);
  const legAt = (i: number): Leg | null => (startPt ? (route.legs[i] ?? null) : i > 0 ? (route.legs[i - 1] ?? null) : null);

  const stops: PlanStop[] = [{ kind: "start", label: start.label, label_ta: start.label_ta, slug: start.slug, lat: start.lat, lng: start.lng, leg: null, visit_minutes: 0 }];
  ordered.forEach((o, i) => {
    stops.push({ kind: "temple", label: o.t.name_en, label_ta: o.t.name_ta, slug: o.t.slug, temple_id: o.t.id, lat: o.lat, lng: o.lng, leg: legAt(i), visit_minutes: minutes.get(o.t.id) ?? 45 });
  });
  if (input.returnToStart && startPt && ordered.length) {
    stops.push({ kind: "end", label: start.label, label_ta: start.label_ta, lat: start.lat, lng: start.lng, leg: legAt(ordered.length), visit_minutes: 0 });
  }

  // Timeline only when every leg has a routed duration.
  const timed = stops.slice(1).every((s) => s.leg?.duration_s != null);
  let clock = Number(input.startTime.slice(0, 2)) * 60 + Number(input.startTime.slice(3));
  const startClock = clock;
  const out: PlanStop[] = [];
  let lunchDone = !input.lunch;
  for (const s of stops) {
    if (s.kind === "start") {
      out.push({ ...s, arrive: null, depart: timed ? hhmm(clock) : null });
      continue;
    }
    if (timed) clock += (s.leg!.duration_s ?? 0) / 60;
    out.push({ ...s, arrive: timed ? hhmm(clock) : null, depart: timed && s.visit_minutes ? hhmm(clock + s.visit_minutes) : null });
    clock += s.visit_minutes;
    if (!lunchDone && s.kind === "temple" && (timed ? clock >= LUNCH_AFTER : out.filter((x) => x.kind === "temple").length === Math.ceil(ordered.length / 2))) {
      out.push({ kind: "lunch", label: "Lunch break", lat: null, lng: null, leg: null, visit_minutes: LUNCH_MINUTES, arrive: timed ? hhmm(clock) : null, depart: timed ? hhmm(clock + LUNCH_MINUTES) : null });
      clock += LUNCH_MINUTES;
      lunchDone = true;
    }
  }

  const visitMinutes = out.reduce((n, s) => n + s.visit_minutes, 0);
  const legs = route.legs;
  const total_distance_m = legs.length && legs.every((l) => l.distance_m != null) ? legs.reduce((n, l) => n + l.distance_m!, 0) : null;
  const total_minutes = timed ? Math.round(clock - startClock) : null;

  return {
    input: { ...input, startLabel: start.label },
    stops: out,
    geometry: route.geometry,
    provider: route.provider,
    total_distance_m,
    distance_kind: route.provider === "none" ? "straight_line" : "routed",
    total_minutes,
    visit_minutes: visitMinutes,
    exceeds_hours: (total_minutes ?? visitMinutes) > input.hours * 60,
    skipped,
  };
}

/** Stores a freshly computed plan (never one sent by the client) and returns its share token. */
export async function savePlan(input: PlannerInput, profileId: string | null): Promise<{ token: string; plan: Plan }> {
  const plan = await buildPlan(input);
  const token = randomToken(18);
  const start = plan.stops[0];
  await (await db()).transaction(async (tx) => {
    const [it] = await tx.query<{ id: string }>(
      `insert into itineraries (profile_id, share_token, title, travel_date, travellers, start_label, start_lat, start_lng, transport_mode, available_hours, preferences, summary, routing_provider)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) returning id`,
      [
        profileId,
        token,
        `${plan.stops.filter((s) => s.kind === "temple").length} temples from ${start.label}`,
        input.travelDate ?? null,
        input.travellers,
        start.label,
        start.lat,
        start.lng,
        input.mode,
        input.hours,
        JSON.stringify({ order: input.order, lunch: input.lunch, returnToStart: input.returnToStart, startTime: input.startTime, start: input.start }),
        JSON.stringify(plan),
        plan.provider,
      ],
    );
    let pos = 0;
    for (const s of plan.stops) {
      await tx.query(
        `insert into itinerary_stops (itinerary_id, temple_id, position, label, leg_distance_m, leg_duration_s, distance_kind, visit_minutes, notes)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [it.id, s.temple_id ?? null, pos++, s.label, s.leg?.distance_m ?? null, s.leg?.duration_s ?? null, s.leg ? s.leg.kind : "unknown", s.visit_minutes, s.kind],
      );
    }
  });
  return { token, plan };
}

export async function getSavedPlan(token: string): Promise<{ id: string; plan: Plan; created_at: Date } | null> {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return null;
  const row = await q1<{ id: string; summary: Plan; created_at: Date }>(`select id, summary, created_at from itineraries where share_token = $1`, [token]);
  return row ? { id: row.id, plan: row.summary, created_at: row.created_at } : null;
}

export async function listCircuits(): Promise<{ slug: string; name_en: string; name_ta: string; temples: string[] }[]> {
  const visible = new Set((await listPublicTemples()).map((t) => t.slug));
  const rows = await q<{ slug: string; name_en: string; name_ta: string; temples: string[] }>(
    `select r.slug, r.name_en, r.name_ta, coalesce(array_agg(t.slug order by s.position) filter (where t.slug is not null), '{}') as temples
       from pilgrimage_routes r
       join pilgrimage_stops s on s.route_id = r.id
       left join temples t on t.id = s.temple_id and t.status = 'published' and t.verification_status = 'verified'
      where r.status = 'published'
      group by r.id order by r.name_en`,
  );
  return rows.map((r) => ({ ...r, temples: r.temples.filter((s) => visible.has(s)) })).filter((r) => r.temples.length > 0);
}
