import "server-only";
import { q, q1 } from "../db";
import { AppError } from "../errors";
import { findPlace, townNear } from "./places";
import { roads } from "./roads";
import { freeUnitCount } from "./availability";
import { listPublishedRooms, ratesFor } from "./rooms";
import { pricingSettings, type Settings } from "./settings";
import type { SessionUser } from "../auth/session";
import { TEMPLE_POINTS } from "@/components/av/temple-points";
import { largeTemplePhoto } from "@/components/av/temple-photos";
import { STAY_POINT } from "@/lib/geo";
import { addDays, daysBetween, todayIST } from "@/lib/dates";
import { decodePolyline, encodePolyline } from "@/lib/polyline";
import { PricingError, quote } from "@/lib/domain/pricing";
import { DEFAULT_RATES, estimateCost, pointAlong, restTimes, routeStops, type Journey, type JourneyAi, type JourneyAsk, type JourneyDay, type JourneyLeg, type JourneyTemple, type RoomOffer } from "@/lib/domain/journey";
import { ARRIVALS, say, type TripItem, type TripLocale, type TripPlan } from "@/lib/domain/trip";

const STAY_NAME = { en: "Ananta Vihara", ta: "அனந்த விஹாரா" };

interface TempleRow {
  slug: string; name_en: string; name_ta: string; town: string; deity_en: string; deity_ta: string; cover_image_url: string | null; timings_verified: boolean;
  intro_en: string; intro_ta: string; history_en: string; history_ta: string; significance_en: string; significance_ta: string;
}

async function templeCards(slugs: string[], items: Map<string, TripItem>, ai: JourneyAi | null, locale: TripLocale): Promise<Record<string, JourneyTemple>> {
  const rows = slugs.length
    ? await q<TempleRow>(`select slug, name_en, name_ta, town, deity_en, deity_ta, cover_image_url, timings_verified, intro_en, intro_ta, history_en, history_ta, significance_en, significance_ta from temples where slug = any($1)`, [slugs])
    : [];
  return Object.fromEntries(rows.map((t) => {
    const own = (en: string, ta: string) => (locale === "ta" ? ta : en).trim();
    const item = items.get(t.slug);
    const about = own(t.significance_en, t.significance_ta) || own(t.history_en, t.history_ta) || own(t.intro_en, t.intro_ta);
    return [t.slug, {
      slug: t.slug, name: (locale === "ta" && t.name_ta) || t.name_en, town: t.town, deity: own(t.deity_en, t.deity_ta),
      photo: t.cover_image_url ?? largeTemplePhoto(t.slug), about: about.length > 420 ? `${about.slice(0, 417).replace(/\s+\S*$/, "")}…` : about,
      points: [...(TEMPLE_POINTS[t.slug]?.[locale] ?? [])].slice(0, 5), hours: item?.hours ?? "", hoursVerified: t.timings_verified,
      at: item?.at ? [item.at[0], item.at[1]] : [STAY_POINT.lat, STAY_POINT.lng], why: ai?.why[t.slug],
    } satisfies JourneyTemple];
  }));
}

async function roomOffers(plan: TripPlan, s: Settings, locale: TripLocale): Promise<RoomOffer[]> {
  const rooms = await listPublishedRooms();
  return Promise.all(rooms.map(async (room) => {
    const [free, rates] = await Promise.all([freeUnitCount(room.id, plan.checkIn, plan.checkOut), ratesFor(room.id, plan.checkIn, plan.checkOut)]);
    const price = (guests: number) => {
      try {
        const r = quote({ room, rates, checkIn: plan.checkIn, checkOut: plan.checkOut, adults: Math.min(guests, room.max_adults), children: Math.max(0, guests - room.max_adults), settings: pricingSettings(s), today: todayIST() });
        return r.total_paise / 100;
      } catch (e) {
        if (e instanceof PricingError) return null;
        throw e;
      }
    };
    return { name: locale === "ta" && room.name_ta ? room.name_ta : room.name_en, slug: room.slug, sleeps: room.max_occupancy, free, price };
  }));
}

/** Draws a finished plan on the map: real roads, temple cards, rests on long drives, and what the trip may cost. */
export async function buildJourney(plan: TripPlan, o: { ask: JourneyAsk; ai: JourneyAi | null; aiState: Journey["aiState"]; items: TripItem[]; settings: Settings; locale: TripLocale }): Promise<Journey> {
  const { locale, settings: s } = o;
  const bySlug = new Map(o.items.filter((k) => k.slug).map((k) => [k.slug!, k]));
  const byId = new Map(o.items.map((k) => [k.id, k]));
  const stay = { name: STAY_NAME[locale], at: [s.property.latitude ?? STAY_POINT.lat, s.property.longitude ?? STAY_POINT.lng] as [number, number] };
  const arrival = ARRIVALS[plan.point];
  const town = plan.start === "home" ? findPlace(plan.from) : null;
  const gate = arrival ? { name: say(plan.point, locale), at: [arrival.at[0], arrival.at[1]] as [number, number] } : town ? { name: (locale === "ta" && town.name_ta) || town.name, at: town.at } : null;
  const { stops, moves } = routeStops(plan, {
    stay, gate,
    temple: (x) => {
      const k = byId.get(x.id ?? "");
      return k?.at ? { at: [k.at[0], k.at[1]], visit: k.visit } : null;
    },
  });

  const found = await roads(moves.map((m) => [stops[m.from].at, stops[m.to].at] as const));
  const legs: JourneyLeg[] = moves.map((m, i) => {
    const r = found[i];
    // The routing engine assumes empty roads; allow a fifth more, to the next five minutes.
    const mins = m.mins ?? (r ? Math.max(5, Math.ceil((r.seconds * 1.2) / 300) * 5) : null);
    const path = r ? decodePolyline(r.line) : [];
    const rests = !r || !mins ? [] : restTimes(mins).flatMap((after) => {
      const t = townNear(pointAlong(path, after / mins));
      return t ? [{ name: (locale === "ta" && t.name_ta) || t.name, at: t.at, after }] : [];
    });
    return { from: m.from, to: m.to, day: m.day, km: r ? Math.round(r.metres / 100) / 10 : null, mins, line: r?.line ?? encodePolyline([stops[m.from].at, stops[m.to].at]), road: Boolean(r), rests };
  });

  let at = stops[0].name;
  const days: JourneyDay[] = plan.days.map((items, d) => {
    const mine = legs.filter((l) => l.day === d);
    const from = at;
    if (mine.length) at = stops[mine[mine.length - 1].to].name;
    const rests = mine.flatMap((l) => l.rests.map((r) => ({ m: null, txt: locale === "ta" ? `${r.name} அருகே ஓய்வு` : `Rest stop near ${r.name}` })));
    return {
      date: addDays(plan.arrival, d), from, temples: items.filter((x) => x.kind === "temple").map((x) => x.txt),
      km: Math.round(mine.reduce((n, l) => n + (l.km ?? 0), 0) * 10) / 10, mins: mine.reduce((n, l) => n + (l.mins ?? 0), 0), partial: mine.some((l) => !l.road),
      sleep: d < plan.count - 1 ? stay.name : null, meals: [...rests, ...items.filter((x) => x.kind === "food" || x.kind === "break").map((x) => ({ m: x.m, txt: x.txt, sub: x.sub }))],
    };
  });

  const slugs = [...new Set(stops.flatMap((x) => (x.slug ? [x.slug] : [])))];
  const housed = plan.start === "stay";
  const [temples, rooms] = await Promise.all([templeCards(slugs, bySlug, o.ai, locale), housed ? [] : roomOffers(plan, s, locale)]);
  const cost = estimateCost({
    people: plan.people, days: plan.count, nights: daysBetween(plan.checkIn, plan.checkOut), km: legs.reduce((n, l) => n + (l.km ?? 0), 0), ownCar: plan.start === "home",
    rates: { ...DEFAULT_RATES, ...s.planner_setup.costs }, rooms, housed, budget: o.ask.budget, locale,
  });
  return { v: 1, locale, start: plan.start, people: plan.people, stops, legs, days, temples, cost, ai: o.ai, aiState: o.aiState, unknownStart: plan.start === "home" && plan.from && !town ? plan.from : null };
}

/* ------------------------------ Shared and saved journeys ------------------------------ */

export interface SavedJourney { id: string; code: string; plan: TripPlan; journey: Journey; saved: boolean;
  /** Only the name: whoever holds the link can see it, so the phone and email stay out. */
  name: string }

export async function getJourney(token: string): Promise<SavedJourney | null> {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return null;
  const row = await q1<{ id: string; number: number; result: Omit<TripPlan, "answers">; journey: Journey; saved: boolean; name: string }>(
    `select id, number, result, journey, profile_id is not null as saved, guest_name as name from planner_plans where share_token = $1 and journey is not null and not staff`, [token]);
  return row && { id: row.id, code: `J${row.number}`, plan: { ...row.result, answers: {} }, journey: row.journey, saved: row.saved, name: row.name };
}

/** Keeps a journey in the guest's account. Whoever holds the private link may save it, unless another guest already has. */
export async function saveJourney(user: SessionUser, token: string): Promise<void> {
  const row = await q1<{ id: string }>(`update planner_plans set profile_id = $2 where share_token = $1 and not staff and (profile_id is null or profile_id = $2) returning id`, [token, user.id]);
  if (!row) throw new AppError("not_found", "This journey can't be saved to your account.", 404);
}

export async function savedJourneys(user: SessionUser): Promise<{ share_token: string; title: string; date: string }[]> {
  const rows = await q<{ share_token: string; title: string | null; count: number; temples: number; arrival: string }>(
    `select share_token, journey->'ai'->>'title' as title, (result->>'count')::int as count, (select count(*)::int from jsonb_object_keys(journey->'temples')) as temples, result->>'arrival' as arrival
       from planner_plans where profile_id = $1 and share_token is not null and journey is not null order by created_at desc limit 50`, [user.id]);
  return rows.map((r) => ({ share_token: r.share_token, title: r.title || `${r.count}-day journey, ${r.temples} temple${r.temples === 1 ? "" : "s"}`, date: r.arrival }));
}
