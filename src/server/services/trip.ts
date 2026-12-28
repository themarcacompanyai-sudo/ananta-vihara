import "server-only";
import { z } from "zod";
import { q, q1 } from "../db";
import { randomToken } from "../crypto";
import { integrations } from "../env";
import { advise } from "../ai/journey";
import { buildJourney } from "./journey";
import { rateLimit } from "./rate-limit";
import { AppError } from "../errors";
import { freeUnitCount } from "./availability";
import { listPublishedRooms } from "./rooms";
import { getSettings } from "./settings";
import { todayIST } from "@/lib/dates";
import { TEMPLE_POINTS } from "@/components/av/temple-points";
import { journeyAskSchema, likeText, orderHolds, type Journey, type JourneyAi } from "@/lib/domain/journey";
import { planGuestSchema, type PlanGuest } from "@/lib/domain/plan-guest";
import { CIRCUITS, KB_KINDS, TripError, clock, planTrip, readQuestions, type Answers, type Circuit, type KbKind, type TripItem, type TripLocale, type TripPlan } from "@/lib/domain/trip";

export interface KbRow {
  id: string; temple_id: string | null; title: string; title_ta: string | null; kind: KbKind; details: string; opening: string; timings: { opens: string; closes: string }[] | null; timings_verified: boolean | null;
  slug: string | null; latitude: number | null; longitude: number | null;
  distance_km: number | null; phone: string; contact_consent: boolean; circuit: string; position: number; drive_minutes: number | null; visit_minutes: number; source: string; status: "needs_approval" | "approved";
}
export const kbItems = () =>
  q<KbRow>(
    `select k.id, k.temple_id, k.title, t.name_ta as title_ta, k.kind, k.details, k.opening, t.timings, t.timings_verified, t.slug, t.latitude, t.longitude, k.distance_km::float8 as distance_km, k.phone, k.contact_consent,
            k.circuit, k.position, k.drive_minutes, k.visit_minutes, k.source, k.status
       from planner_kb k left join temples t on t.id = k.temple_id
      order by array_position(array['temple','place','restaurant','driver','priest','vendor'], k.kind), array_position(array['nava_tirupati','nava_kailayam','tiruchendur'], k.circuit) nulls last, k.position, k.created_at`,
  );

const min = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
/** An item's own timings, or the ones on its temple page. */
export const kbHours = (k: KbRow) => k.opening || (k.timings ?? []).filter((w) => /^\d\d:\d\d/.test(w.opens) && /^\d\d:\d\d/.test(w.closes)).map((w) => `${clock(min(w.opens))} – ${clock(min(w.closes))}`).join(", ");
export const isAi = (source: string) => source.startsWith("AI");
export const circuitName = (c: string) => CIRCUITS[c as Circuit] ?? c;

const toItem = (k: KbRow, locale: TripLocale): TripItem => ({
  id: k.id, kind: k.kind, title: (locale === "ta" && k.title_ta) || k.title,
  details: k.kind === "temple" && k.circuit && k.circuit !== "other" ? (locale === "en" ? circuitName(k.circuit) + (k.position && k.circuit !== "tiruchendur" ? ` ${k.position}` : "") : "") : k.details,
  hours: kbHours(k), circuit: k.circuit, mins: k.drive_minutes, visit: k.visit_minutes, km: k.distance_km, approved: k.status === "approved", ai: isAi(k.source),
  slug: k.slug ?? undefined, at: k.latitude !== null && k.longitude !== null ? [k.latitude, k.longitude] : null,
});

export interface TripContact { kind: string; name: string; details: string; phone: string }
/** Drivers, priests and vendors who agreed to share their number. */
export async function tripContacts(): Promise<TripContact[]> {
  const rows = await q<{ kind: KbKind; title: string; details: string; opening: string; phone: string }>(
    `select kind, title, details, opening, phone from planner_kb where kind in ('driver','priest','vendor') and status = 'approved' and contact_consent and phone <> '' order by kind, created_at`,
  );
  return rows.map((r) => ({ kind: KB_KINDS[r.kind], name: r.title, details: [r.details, r.opening].filter(Boolean).join(" · "), phone: r.phone }));
}

export async function tripSetup() {
  const s = await getSettings();
  const p = s.planner_setup;
  return { questions: readQuestions(p.questions), style: p.style, sources: p.sources, contacts: p.contacts, today: todayIST() };
}
/** Whether the website's trip planner has approved temples to plan with. */
export async function tripReady(): Promise<boolean> {
  const { sources } = await tripSetup();
  const row = await q1<{ n: number }>(`select count(*)::int as n from planner_kb where kind = 'temple' and status = 'approved' and drive_minutes is not null and case when source like 'AI%' then $1::boolean else $2::boolean end`, [sources.web, sources.inputs]);
  return (row?.n ?? 0) > 0;
}

/** The approved temples a guest can ask for by name. */
export async function tripTemples(locale: TripLocale): Promise<{ slug: string; name: string }[]> {
  const { sources } = await tripSetup();
  return (await kbItems())
    .filter((k) => k.kind === "temple" && k.status === "approved" && k.slug && k.drive_minutes !== null && (isAi(k.source) ? sources.web : sources.inputs))
    .map((k) => ({ slug: k.slug!, name: (locale === "ta" && k.title_ta) || k.title }));
}

export const tripSchema = z.object({
  answers: z.record(z.string().max(40), z.union([z.string().max(1200), z.boolean()])).refine((a) => Object.keys(a).length <= 60, "Too many answers"),
  locale: z.enum(["en", "ta"]).default("en"),
  excluded: z.array(z.string().uuid()).max(60).default([]),
  late: z.boolean().default(false),
  voice: z.boolean().default(false),
  /** Set when the guest changes a plan they already have, so it isn't logged twice. */
  planId: z.string().uuid().optional(),
  /** Set on the website: also put the plan on the map, with costs and the AI's advice. */
  journey: journeyAskSchema.optional(),
  /** Who the plan is for. The website always sends it; staff tests don't. */
  guest: planGuestSchema.optional(),
});
/** What the website must send: nobody gets a plan there without giving their details. */
export const guestTripSchema = tripSchema.required({ guest: true });

export interface TripView {
  id: string; code: string; plan: TripPlan; rooms: { name: string; free: boolean; max: number }[] | null; contacts: TripContact[]; contactsLater: boolean;
  /** The animated journey and its private link, when one was asked for. */
  journey: Journey | null; token: string | null;
}

/** Words in a guest's note that ask for a slower trip, so the AI may leave a temple out. */
const SLOW = /slow|relax|unhurried|easy|peaceful|not too many|few temples|நிதான|மெதுவ|ஓய்வ/i;

export async function makeTrip(input: z.output<typeof tripSchema>, by: { staff: boolean; session?: string; ip?: string }): Promise<TripView> {
  const s = await getSettings();
  const setup = await tripSetup();
  const items = (await kbItems()).map((k) => toItem(k, input.locale));
  const ask = input.journey;
  const idOf = new Map(items.filter((k) => k.kind === "temple" && k.slug).map((k) => [k.slug!, k.id]));
  const ids = (slugs: string[]) => slugs.flatMap((x) => idOf.get(x) ?? []);
  const run = (o: { only?: string[]; order?: string[] }) =>
    planTrip({
      answers: input.answers as Answers, questions: setup.questions, items, sources: setup.sources, today: setup.today, locale: input.locale, excluded: input.excluded, late: input.late,
      checkInTime: s.booking.check_in_time, checkOutTime: s.booking.check_out_time, ...o,
    });
  const picked = ids(ask?.temples ?? []);
  let plan: TripPlan;
  try {
    plan = run({ only: picked });
  } catch (e) {
    if (e instanceof TripError) throw new AppError("validation_error", e.message, 422, { field: e.field });
    throw e;
  }

  let ai: JourneyAi | null = null;
  let aiState: Journey["aiState"] = "off";
  if (ask) {
    // Every temple this trip could visit: the ones in the plan, and the ones there was no time for.
    const reachable = [...plan.days.flat().filter((x) => x.kind === "temple").map((x) => x.id!), ...items.filter((k) => plan.left.includes(k.title)).map((k) => k.id)];
    if (input.planId) {
      // Changing a plan keeps the advice already given, so it stays quick and asks Gemini nothing.
      const old = await q1<{ ai: JourneyAi | null; state: Journey["aiState"] | null }>(`select journey->'ai' as ai, journey->>'aiState' as state from planner_plans where id = $1 and not staff`, [input.planId]);
      ai = old?.ai ?? null;
      aiState = old?.state ?? "off";
    } else if (ask.ai && integrations.gemini()) {
      const could = reachable.map((id) => items.find((k) => k.id === id)!).filter((k) => k.slug);
      const allowed = could.length > 0 && (await rateLimit(`trip-ai:${by.ip ?? "unknown"}`, 10, 3600).then(() => true, () => false));
      const note = String(plan.answers.free ?? "");
      const slow = ask.likes.includes("unhurried") || plan.elders || SLOW.test(note);
      if (allowed)
        ai = await advise({
          locale: input.locale, keep: ask.temples, mayDrop: slow, days: plan.count, people: plan.people, elders: plan.elders, budget: ask.budget, note, likes: ask.likes.map((l) => likeText(l, "en")),
          start: plan.start === "stay" ? "already at the guesthouse" : plan.point || plan.from, vehicle: plan.vehicle, order: could.map((k) => k.slug!),
          temples: could.map((k) => ({ slug: k.slug!, name: k.title, group: circuitName(k.circuit), km: k.km, visit: k.visit, hours: k.hours, facts: [...(TEMPLE_POINTS[k.slug!]?.en ?? [])].slice(0, 4) })),
        });
      aiState = ai ? "used" : "busy";
    }
    if (ai?.order.length) {
      const drop = new Set(ids(ai.drop));
      const only = reachable.filter((id) => !drop.has(id));
      const theirs = only.length ? run({ only, order: ids(ai.order) }) : plan;
      if (orderHolds(plan, theirs, reachable.length - only.length)) plan = theirs;
      else ai = { ...ai, drop: [] };
    }
  }
  const journey = ask ? await buildJourney(plan, { ask, ai, aiState, items, settings: s, locale: input.locale }) : null;

  let rooms: TripView["rooms"] = null;
  if (setup.sources.db) {
    rooms = [];
    for (const r of await listPublishedRooms()) rooms.push({ name: input.locale === "ta" && r.name_ta ? r.name_ta : r.name_en, free: (await freeUnitCount(r.id, plan.checkIn, plan.checkOut)) > 0, max: r.max_occupancy });
  }

  const { answers, ...result } = plan;
  const free = String(answers.free ?? "").slice(0, 1200);
  const args = [JSON.stringify(input.answers), free, JSON.stringify(answers), JSON.stringify(result), input.voice, journey && JSON.stringify(journey), ...guestArgs(input.guest)];
  const saved =
    (input.planId ? await q1<{ id: string; number: number; share_token: string | null }>(`update planner_plans set request = $2, free_text = $3, answers = $4, result = $5, voice = $6, journey = $7, guest_name = $8, guest_phone = $9, guest_email = $10 where id = $1 and staff = $11 and created_at > now() - interval '1 day' returning id, number, share_token`, [input.planId, ...args, by.staff]) : null) ??
    (await q1<{ id: string; number: number; share_token: string | null }>(`insert into planner_plans (request, free_text, answers, result, voice, journey, guest_name, guest_phone, guest_email, locale, staff, session_id, share_token) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) returning id, number, share_token`, [...args, input.locale, by.staff, by.session ?? "", journey && randomToken(18)]));
  const contacts = setup.contacts === "always" ? await tripContacts() : [];
  return { id: saved!.id, code: `J${saved!.number}`, plan, rooms, contacts, contactsLater: setup.contacts === "after" && (await tripContacts()).length > 0, journey, token: journey && saved!.share_token };
}

const guestArgs = (g?: PlanGuest) => [g?.name ?? "", g?.phone ?? "", g?.email ?? ""];

/** Keeps a one-day plan a guest put together temple by temple, so it is in the Plans log with the others. */
export async function logOwnPlan(o: { request: object; guest: PlanGuest; locale: TripLocale; planId?: string; people: number; from: string; vehicle: string; date: string | null; temples: { slug?: string; name: string }[] }): Promise<{ id: string; code: string }> {
  const groups = await q<{ circuit: string }>(`select distinct k.circuit from planner_kb k join temples t on t.id = k.temple_id where t.slug = any($1)`, [o.temples.flatMap((t) => t.slug ?? [])]);
  const args = [
    JSON.stringify(o.request), JSON.stringify({ want: groups.map((g) => CIRCUITS[g.circuit as Circuit]).filter(Boolean).join(", ") }),
    JSON.stringify({ count: 1, people: o.people, from: o.from, vehicle: o.vehicle, ...(o.date && { arrival: o.date }), extra: [["Chosen temples", o.temples.map((t) => t.name).join(", ")]] }), ...guestArgs(o.guest),
  ];
  const row =
    (o.planId ? await q1<{ id: string; number: number }>(`update planner_plans set request = $2, answers = $3, result = $4, guest_name = $5, guest_phone = $6, guest_email = $7 where id = $1 and not staff and journey is null and created_at > now() - interval '1 day' returning id, number`, [o.planId, ...args]) : null) ??
    (await q1<{ id: string; number: number }>(`insert into planner_plans (request, answers, result, guest_name, guest_phone, guest_email, locale) values ($1,$2,$3,$4,$5,$6,$7) returning id, number`, [...args, o.locale]));
  return { id: row!.id, code: `J${row!.number}` };
}

/** The guest went on to the booking pop-up, or sent a booking from this plan. */
export async function planOutcome(planId: string, bookingId?: string): Promise<void> {
  await q(`update planner_plans set outcome = 'enquiry', booking_id = coalesce($2::uuid, booking_id) where id = $1 and not staff and created_at > now() - interval '30 days'`, [planId, bookingId ?? null]);
}
