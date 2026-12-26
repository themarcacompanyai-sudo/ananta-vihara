import "server-only";
import { z } from "zod";
import { q, q1 } from "../db";
import { AppError } from "../errors";
import { freeUnitCount } from "./availability";
import { listPublishedRooms } from "./rooms";
import { getSettings } from "./settings";
import { todayIST } from "@/lib/dates";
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

export const tripSchema = z.object({
  answers: z.record(z.string().max(40), z.union([z.string().max(1200), z.boolean()])).refine((a) => Object.keys(a).length <= 60, "Too many answers"),
  locale: z.enum(["en", "ta"]).default("en"),
  excluded: z.array(z.string().uuid()).max(60).default([]),
  late: z.boolean().default(false),
  voice: z.boolean().default(false),
  /** Set when the guest changes a plan they already have, so it isn't logged twice. */
  planId: z.string().uuid().optional(),
});

export interface TripView {
  id: string; code: string; plan: TripPlan; rooms: { name: string; free: boolean; max: number }[] | null; contacts: TripContact[]; contactsLater: boolean;
}

export async function makeTrip(input: z.output<typeof tripSchema>, by: { staff: boolean; session?: string }): Promise<TripView> {
  const s = await getSettings();
  const setup = await tripSetup();
  const items = (await kbItems()).map((k) => toItem(k, input.locale));
  let plan: TripPlan;
  try {
    plan = planTrip({
      answers: input.answers as Answers, questions: setup.questions, items, sources: setup.sources, today: setup.today, locale: input.locale, excluded: input.excluded, late: input.late,
      checkInTime: s.booking.check_in_time, checkOutTime: s.booking.check_out_time,
    });
  } catch (e) {
    if (e instanceof TripError) throw new AppError("validation_error", e.message, 422, { field: e.field });
    throw e;
  }

  let rooms: TripView["rooms"] = null;
  if (setup.sources.db) {
    rooms = [];
    for (const r of await listPublishedRooms()) rooms.push({ name: input.locale === "ta" && r.name_ta ? r.name_ta : r.name_en, free: (await freeUnitCount(r.id, plan.checkIn, plan.checkOut)) > 0, max: r.max_occupancy });
  }

  const { answers, ...result } = plan;
  const free = String(answers.free ?? "").slice(0, 1200);
  const args = [JSON.stringify(input.answers), free, JSON.stringify(answers), JSON.stringify(result), input.voice];
  const saved =
    (input.planId ? await q1<{ id: string; number: number }>(`update planner_plans set request = $2, free_text = $3, answers = $4, result = $5, voice = $6 where id = $1 and staff = $7 and created_at > now() - interval '1 day' returning id, number`, [input.planId, ...args, by.staff]) : null) ??
    (await q1<{ id: string; number: number }>(`insert into planner_plans (request, free_text, answers, result, voice, locale, staff, session_id) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id, number`, [...args, input.locale, by.staff, by.session ?? ""]));
  const contacts = setup.contacts === "always" ? await tripContacts() : [];
  return { id: saved!.id, code: `J${saved!.number}`, plan, rooms, contacts, contactsLater: setup.contacts === "after" && (await tripContacts()).length > 0 };
}

/** The guest went on to the booking pop-up, or sent a booking from this plan. */
export async function planOutcome(planId: string, bookingId?: string): Promise<void> {
  await q(`update planner_plans set outcome = 'enquiry', booking_id = coalesce($2::uuid, booking_id) where id = $1 and not staff and created_at > now() - interval '30 days'`, [planId, bookingId ?? null]);
}
