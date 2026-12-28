import { costRatesSchema, DEFAULT_RATES } from "@/lib/domain/journey";
import "server-only";
import { z } from "zod";
import { db, q, q1, type Queryable } from "../db";
import { AppError, notFound } from "../errors";
import { integrations } from "../env";
import { audit } from "../services/audit";
import { rateLimit } from "../services/rate-limit";
import { getSettings } from "../services/settings";
import { circuitName, kbHours, kbItems, makeTrip, tripSchema, tripSetup } from "../services/trip";
import { generate, parseJson } from "../ai/gemini";
import { action } from "./action";
import { addQuestion } from "./seo";
import { saveAll } from "./settings";
import { CIRCUITS, KB_KINDS, PLAN_STYLES, questionSchema, readHours, wantedCircuits, type KbKind, type PlanStyle, type Question } from "@/lib/domain/trip";

interface PlanRow { guest_name: string; guest_phone: string; guest_email: string; number: number; created_at: Date; staff: boolean; voice: boolean; answers: Record<string, unknown>; result: { count?: number; people?: number; vehicle?: string; elders?: boolean; point?: string; from?: string; extra?: [string, string][] }; outcome: "Booked" | "Enquiry" | "Planned only" }

const tally = (values: string[]) => {
  const m = new Map<string, number>();
  for (const v of values) m.set(v, (m.get(v) ?? 0) + 1);
  return [...m].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n);
};

function insights(plans: ReturnType<typeof readPlan>[]) {
  const n = plans.length;
  const count = (f: (p: (typeof plans)[number]) => boolean) => plans.filter(f).length;
  const pct = (x: number) => Math.round((x / n) * 100);
  const from = tally(plans.map((p) => p.from).filter(Boolean));
  const want = tally(plans.flatMap((p) => p.want));
  const booked = count((p) => p.outcome === "Booked");
  const oneDay = count((p) => p.days === 1 && p.want.includes(CIRCUITS.nava_tirupati));
  const elders = count((p) => p.elders);
  const trains = count((p) => p.vehicle === "Train");
  const sea = count((p) => p.want.includes(CIRCUITS.tiruchendur) && p.want.length > 1);
  const ideas: { kind: "blog" | "package"; why: string; text: string }[] = [];
  if (oneDay) ideas.push({ kind: "blog", why: `${pct(oneDay)}% want all of Nava Tirupati in one day`, text: "Nava Tirupati in one day from Thirukolur: exact route and timings" });
  if (elders) ideas.push({ kind: "package", why: `${pct(elders)}% travel with elders`, text: "Elders-friendly 2-day Nava Tirupati (car + driver, slow pace, ground-floor stay)" });
  if (trains) ideas.push({ kind: "blog", why: `${pct(trains)}% come by train`, text: "How to reach Thirukolur from Tirunelveli and Srivaikuntam railway stations" });
  if (sea) ideas.push({ kind: "package", why: `${sea} plan${sea > 1 ? "s" : ""} add${sea > 1 ? "" : "s"} Tiruchendur`, text: "Nava Tirupati + Tiruchendur, 2 days, 1 night" });
  if (from[0]) ideas.push({ kind: "blog", why: `Top origin: ${from[0].name} (${from[0].n} plan${from[0].n > 1 ? "s" : ""})`, text: `${from[0].name} to Nava Tirupati: overnight route, stops and stay` });
  return { n, booked, voice: count((p) => p.voice), from: from.slice(0, 7), want, vehicles: tally(plans.map((p) => p.vehicle)), days: tally(plans.map((p) => `${p.days} day${p.days > 1 ? "s" : ""}`)), ideas };
}

function readPlan(p: PlanRow, contacts = false) {
  const wants = wantedCircuits(String(p.answers.want ?? ""));
  return {
    guest: contacts && p.guest_name ? { name: p.guest_name, phone: p.guest_phone, email: p.guest_email } : null,
    code: `J${p.number}`, at: p.created_at.toISOString(), staff: p.staff, voice: p.voice, outcome: p.outcome, from: p.result.from ?? "", people: p.result.people ?? 0, elders: Boolean(p.result.elders),
    vehicle: p.result.vehicle ?? "Car", point: p.result.point ?? "", days: p.result.count ?? 1, want: wants.length === Object.keys(CIRCUITS).length ? ["Suggest for me"] : wants.map((c) => CIRCUITS[c]), extra: p.result.extra ?? [],
  };
}

/** `contacts`: whether this person may see guests' names and numbers. */
export async function plannerBoard({ contacts = false } = {}) {
  const setup = await tripSetup();
  const rows = await q<PlanRow>(
    `select p.guest_name, p.guest_phone, p.guest_email, p.number, p.created_at, p.staff, p.voice, p.answers, p.result,
            case when b.status in ('confirmed','checked_in','checked_out') then 'Booked' when p.outcome <> 'planned' or b.id is not null then 'Enquiry' else 'Planned only' end as outcome
       from planner_plans p left join bookings b on b.id = p.booking_id order by p.created_at desc limit 3000`);
  const plans = rows.map((p) => readPlan(p, contacts));
  const kb = (await kbItems()).map((k) => ({
    id: k.id, title: k.title, kind: k.kind, details: k.details, group: k.circuit ? circuitName(k.circuit) : "", circuit: k.circuit, hours: kbHours(k), opening: k.opening, ownHours: Boolean(k.opening), checked: Boolean(k.opening) || Boolean(k.timings_verified),
    km: k.distance_km, minutes: k.drive_minutes, visit: k.visit_minutes, phone: k.phone, consent: k.contact_consent, source: k.source, approved: k.status === "approved", linked: Boolean(k.temple_id),
  }));
  const packages = await q<{ id: string; name: string }>(`select id, name from planner_packages order by sort_order, created_at`);
  const asked = await q<{ question: string }>(`select question from seo_questions where source = 'Journey planner data'`);
  const rooms = await q<{ url: string }>(`select i.url from room_images i join rooms r on r.id = i.room_id where r.status = 'published' order by r.sort_order, i.is_cover desc, i.sort_order limit 5`);
  return {
    insights: insights(plans.filter((p) => !p.staff)), plans: plans.slice(0, 200), total: plans.length, seeGuests: contacts, kb, packages, asked: asked.map((a) => a.question.replace(/\?$/, "")),
    questions: setup.questions, style: setup.style, sources: setup.sources, contacts: setup.contacts, today: setup.today, photos: rooms.map((r) => r.url), gemini: integrations.gemini(), costs: { ...DEFAULT_RATES, ...(await getSettings()).planner_setup.costs },
  };
}
export type PlannerBoard = Awaited<ReturnType<typeof plannerBoard>>;

const id = z.object({ id: z.string().uuid() });
const KINDS = Object.keys(KB_KINDS) as [KbKind, ...KbKind[]];
const item = z.object({
  kind: z.enum(KINDS), title: z.string().trim().min(2, "Write the name").max(160), details: z.string().trim().max(300).default(""), opening: z.string().trim().max(200).default(""), circuit: z.enum(["", ...Object.keys(CIRCUITS)] as [string, ...string[]]).default(""),
  distance: z.number().min(0).max(999).nullable().default(null), minutes: z.number().int().min(0).max(600).nullable().default(null), visit: z.number().int().min(5).max(480).default(35), phone: z.string().trim().max(20).default(""), consent: z.boolean().default(false),
});

/** What an item needs before guests can be sent there. */
function ready(k: { kind: string; opening: string; hours: string; minutes: number | null; phone: string; consent: boolean }) {
  if (k.kind === "temple" && k.minutes === null) throw new AppError("needs_distance", "Add the distance from the stay first, so the planner can time the drive", 422);
  if (k.kind === "temple" && k.opening && !readHours(k.opening).length) throw new AppError("needs_hours", "Write the timings like “6 AM – 12 PM, 5 – 8:30 PM” so the planner can read them", 422);
  if (["driver", "priest", "vendor"].includes(k.kind) && (!k.phone || !k.consent)) throw new AppError("needs_consent", "Add the contact number, and tick that this person agreed to share it", 422);
}
function checkPhone(phone: string) {
  if (phone && phone.replace(/\D/g, "").length < 8) throw new AppError("validation_error", "Check the contact number", 422);
}
const drive = (km: number | null, minutes: number | null) => minutes ?? (km === null ? null : Math.min(600, Math.max(2, Math.round(km * 2))));

async function saveQuestions(list: Question[], actor: Parameters<typeof saveAll>[1]) {
  const s = await getSettings();
  return saveAll({ planner_setup: { ...s.planner_setup, questions: list } }, actor);
}

const found = z.object({ items: z.array(z.object({ name: z.string().trim().min(3).max(160), kind: z.enum(["temple", "place", "restaurant"]).catch("place"), details: z.string().trim().max(300).catch(""), opening: z.string().trim().max(200).catch(""), distance_km: z.number().min(0).max(300).nullable().catch(null) })).max(12) });

export const plannerActions = {
  "planner.approve": action("planner.manage", id, async (i, { actor }) => {
    const k = (await kbItems()).find((x) => x.id === i.id);
    if (!k) throw notFound("Item");
    ready({ kind: k.kind, opening: k.opening, hours: kbHours(k), minutes: k.drive_minutes, phone: k.phone, consent: k.contact_consent });
    await q(`update planner_kb set status = 'approved', approved_by = $2, approved_at = now() where id = $1`, [i.id, actor.id]);
    await audit(actor, "planner.approved", "planner_item", i.id, { after: { title: k.title } });
  }),
  "planner.unapprove": action("planner.manage", id, async (i, { actor }) => {
    const k = await q1<{ title: string }>(`update planner_kb set status = 'needs_approval', approved_by = null, approved_at = null where id = $1 returning title`, [i.id]);
    if (!k) throw notFound("Item");
    await audit(actor, "planner.unapproved", "planner_item", i.id, { after: { title: k.title } });
  }),
  "planner.add": action("planner.manage", item, async (i, { actor }) => {
    checkPhone(i.phone);
    const minutes = drive(i.distance, i.minutes);
    ready({ ...i, hours: i.opening, minutes });
    const row = await q1<{ id: string }>(
      `insert into planner_kb (title, kind, details, opening, circuit, distance_km, drive_minutes, visit_minutes, phone, contact_consent, source, status, approved_by, approved_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'Added by you','approved',$11,now()) returning id`,
      [i.title, i.kind, i.details, i.opening, i.kind === "temple" ? i.circuit || "other" : "", i.distance, minutes, i.visit, i.phone, i.consent, actor.id]);
    await audit(actor, "planner.added", "planner_item", row!.id, { after: { title: i.title, kind: i.kind } });
  }),
  /** Changing the facts of an approved item sends it back for approval only when it no longer has what it needs. */
  "planner.edit": action("planner.manage", item.extend({ id: z.string().uuid() }), async (i, { actor }) => {
    checkPhone(i.phone);
    const k = (await kbItems()).find((x) => x.id === i.id);
    if (!k) throw notFound("Item");
    const minutes = drive(i.distance, i.minutes);
    if (k.status === "approved") ready({ ...i, kind: k.kind, hours: i.opening, minutes });
    // Items from the temple circuits keep the temple's name and type.
    await q(`update planner_kb set title = $2, kind = $3, details = $4, opening = $5, circuit = $6, distance_km = $7, drive_minutes = $8, visit_minutes = $9, phone = $10, contact_consent = $11 where id = $1`,
      [i.id, k.temple_id ? k.title : i.title, k.temple_id ? k.kind : i.kind, i.details, i.opening, k.temple_id ? k.circuit : i.kind === "temple" ? i.circuit || "other" : "", i.distance, minutes, i.visit, i.phone, i.consent]);
    await audit(actor, "planner.edited", "planner_item", i.id, { before: { title: k.title, opening: k.opening, km: k.distance_km, minutes: k.drive_minutes }, after: { title: k.temple_id ? k.title : i.title, opening: i.opening, km: i.distance, minutes } });
  }),
  "planner.remove": action("planner.manage", id, async (i, { actor }) => {
    const k = await q1<{ title: string }>(`delete from planner_kb where id = $1 and temple_id is null returning title`, [i.id]);
    if (!k) throw new AppError("linked", "Temples of the circuits can't be deleted. Press Unapprove to keep one out of plans.", 409);
    await audit(actor, "planner.removed", "planner_item", i.id, { before: { title: k.title } });
  }),
  "planner.research": action("planner.manage", z.object({}), async (_, { staff, actor }) => {
    if (!integrations.gemini()) throw new AppError("unconfigured", "Add the Gemini key first (Settings → Integrations). You can still add places by hand.", 503);
    await rateLimit(`planner-research:${staff.id}`, 10, 3600);
    const have = (await kbItems()).map((k) => k.title);
    const s = await getSettings();
    const ask = (web: boolean) => `You help a small heritage stay (${s.property.name}, ${s.property.locality}, Thoothukudi district, Tamil Nadu, India) suggest places to visiting pilgrims.
Suggest up to 5 real, well-known places within about 60 km that pilgrims to the Nava Tirupati temples would like: temples, natural or historic places, or long-running vegetarian restaurants.
${web ? "Use Google Search. Give opening hours and road distance from Thirukolur only when a page you found states them; otherwise use an empty string or null." : "You cannot search the web, so set \"opening\" to an empty string and \"distance_km\" to null for every item, and only name places you are certain exist."}
Do not repeat any of these: ${have.join("; ")}.
Never invent a place, timing, phone number or history. Fewer is better than wrong.
Reply with only this JSON: {"items":[{"name":"","kind":"temple|place|restaurant","details":"one short factual line with the town","opening":"","distance_km":null}]}`;
    let web = true;
    let text: string;
    try {
      ({ text } = await generate(ask(true), { tools: [{ googleSearch: {} }], temperature: 0.2 }, 60_000));
    } catch (e) {
      // Google Search isn't included with every Gemini key. Plain suggestions carry no timings or distance.
      if (!(e instanceof AppError) || e.code !== "ai_search_quota") throw e;
      web = false;
      ({ text } = await generate(ask(false), { responseMimeType: "application/json", temperature: 0.2 }, 45_000));
    }
    const r = found.safeParse(parseJson(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)));
    if (!r.success) throw new AppError("ai_format", "Gemini's reply was not in the expected format. Try again.", 502);
    const known = new Set(have.map((h) => h.toLowerCase()));
    const fresh = r.data.items.filter((x) => !known.has(x.name.toLowerCase()));
    for (const x of fresh)
      await q(`insert into planner_kb (title, kind, details, opening, circuit, distance_km, drive_minutes, source, status) values ($1,$2,$3,$4,$5,$6,$7,$8,'needs_approval')`,
        [x.name, x.kind, x.details, web ? x.opening : "", x.kind === "temple" ? (/chendur/i.test(x.name) ? "tiruchendur" : "other") : "", web ? x.distance_km : null, web ? drive(x.distance_km, null) : null, web ? "AI research" : "AI suggestion, not checked on the web"]);
    await audit(actor, "planner.research_run", "planner_item", null, { after: { found: fresh.length, web } });
    return { found: fresh.length, web };
  }),

  "planner.contacts": action("planner.manage", z.object({ contacts: z.enum(["after", "always"]) }), async (i, { actor }) => {
    const s = await getSettings();
    return saveAll({ planner_setup: { ...s.planner_setup, contacts: i.contacts } }, actor);
  }),
  "planner.source": action("planner.manage", z.object({ key: z.enum(["inputs", "db", "web"]), on: z.boolean() }), async (i, { actor }) => {
    const s = await getSettings();
    return saveAll({ planner_setup: { ...s.planner_setup, sources: { ...s.planner_setup.sources, [i.key]: i.on } } }, actor);
  }),
  "planner.costs": action("planner.manage", costRatesSchema, async (i, { actor }) => {
    const s = await getSettings();
    return saveAll({ planner_setup: { ...s.planner_setup, costs: i } }, actor);
  }),
  "planner.style": action("planner.manage", z.object({ style: z.enum(Object.keys(PLAN_STYLES) as [PlanStyle, ...PlanStyle[]]) }), async (i, { actor }) => {
    const s = await getSettings();
    return saveAll({ planner_setup: { ...s.planner_setup, style: i.style } }, actor);
  }),
  "planner.question": action("planner.manage", questionSchema.omit({ key: true, system: true }).extend({ key: z.string().max(40).optional() }), async (i, { actor }) => {
    const { questions } = await tripSetup();
    const old = i.key ? questions.find((x) => x.key === i.key) : undefined;
    if (i.key && !old) throw new AppError("changed", "That question was removed. The list has been refreshed.", 409);
    const next: Question = { ...i, key: old?.key ?? `q${Date.now()}`, system: old?.system ?? false, type: old?.system ? old.type : i.type, ph: old?.ph ?? "" };
    if (next.type !== "select") next.options = [];
    else if (!next.options.length) {
      if (!old?.system) throw new AppError("validation_error", "Add at least one option", 422);
      next.options = old.options;
    }
    if (next.showIf) {
      const parent = questions.find((x) => x.key === next.showIf!.q && x.key !== next.key);
      if (!parent) next.showIf = null;
      else if (parent.type === "toggle") next.showIf = { ...next.showIf, v: next.showIf.v === "false" ? "false" : "true" };
      else if (!parent.options.includes(next.showIf.v)) throw new AppError("validation_error", `“${next.showIf.v}” is not an answer to “${parent.label}”. Use one of: ${parent.options.join(", ")}`, 422);
    }
    return saveQuestions(old ? questions.map((x) => (x.key === old.key ? next : x)) : [...questions, next], actor);
  }),
  "planner.question-move": action("planner.manage", z.object({ key: z.string().max(40), by: z.union([z.literal(-1), z.literal(1)]) }), async (i, { actor }) => {
    const { questions } = await tripSetup();
    const at = questions.findIndex((x) => x.key === i.key);
    const to = at + i.by;
    if (at < 0 || to < 0 || to >= questions.length) return;
    const list = [...questions];
    [list[at], list[to]] = [list[to], list[at]];
    return saveQuestions(list, actor);
  }),
  "planner.question-delete": action("planner.manage", z.object({ key: z.string().max(40) }), async (i, { actor }) => {
    const { questions } = await tripSetup();
    const old = questions.find((x) => x.key === i.key);
    if (!old) return;
    if (old.system) throw new AppError("system", "This question drives the itinerary, so it can be renamed or moved but not deleted", 409);
    return saveQuestions(questions.filter((x) => x.key !== i.key).map((x) => (x.showIf?.q === i.key ? { ...x, showIf: null } : x)), actor);
  }),

  "planner.idea": action("planner.manage", z.object({ kind: z.enum(["blog", "package"]), text: z.string().trim().min(5).max(200), seen: z.number().int().min(0).max(100000).default(0) }), async (i, { actor }) => {
    if (i.kind === "blog") {
      const r = await addQuestion(i.text, "Journey planner data", i.seen, actor.id);
      if (!r.fresh) throw new AppError("exists", "That idea is already in the SEO queue", 409);
      return;
    }
    await (await db()).transaction(async (tx: Queryable) => {
      const [dup] = await tx.query(`select 1 from planner_packages where lower(name) = lower($1)`, [i.text]);
      if (dup) throw new AppError("exists", "That package idea is already saved", 409);
      const [p] = await tx.query<{ id: string }>(`insert into planner_packages (name) values ($1) returning id`, [i.text]);
      await audit(actor, "planner.package_saved", "planner_package", p.id, { after: { name: i.text } }, tx);
    });
  }),
  "planner.package-remove": action("planner.manage", id, async (i, { actor }) => {
    const p = await q1<{ name: string }>(`delete from planner_packages where id = $1 returning name`, [i.id]);
    if (p) await audit(actor, "planner.package_removed", "planner_package", i.id, { before: { name: p.name } });
  }),
  /** The "Try the planner" tab: the same planner as the website, logged as a staff test. */
  "planner.try": action("planner.manage", tripSchema, (i, { staff }) => makeTrip(i, { staff: true, session: staff.id })),
};
