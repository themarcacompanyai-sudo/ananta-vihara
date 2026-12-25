import "server-only";
import { z } from "zod";
import { db, isUniqueViolation, q, q1 } from "../db";
import { AppError, conflict, notFound } from "../errors";
import { integrations } from "../env";
import { DESK_STATUS, advanceAmount, type AdvanceMode } from "@/lib/domain/desk";
import type { BookingStatus } from "@/lib/domain/booking-status";
import { addDays, daysBetween, isIsoDate, todayIST } from "@/lib/dates";
import { action } from "./action";
import { audit } from "../services/audit";
import { cancelBlock, createBlock, createRate, rateSchema, setRateActive, setRoomStatus } from "../services/inventory";
import { AMENITY_LABELS, listAllRooms } from "../services/rooms";
import { ensureInvoice } from "../services/invoices";
import { getSettings } from "../services/settings";
import { issueRefund, refundSchema } from "../services/payments";

const day = z.string().refine(isIsoDate, "Choose a date");
const uuid = z.string().uuid();
const id = z.object({ id: uuid });

// ---------------------------------------------------------------------------
// Calendar
// ---------------------------------------------------------------------------
export interface CalendarBar {
  unit: string;
  from: string;
  to: string;
  blockId: string | null;
  reason: string;
  bookingId: string | null;
  reference: string;
  guest: string;
  guests: number;
  status: string;
}
export interface CalendarUnitLine {
  id: string;
  name: string;
  room: string;
  slug: string;
  rate: number;
  max: number;
}

export async function calendarMonth(month: string) {
  const [y, m] = month.split("-").map(Number);
  const from = `${month}-01`;
  const to = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
  // The month view also shows the days either side, to fill whole weeks.
  const [lo, hi] = [addDays(from, -7), addDays(to, 7)];
  const units = await q<CalendarUnitLine & { units: number; code: string }>(
    `select u.id, r.name_en as room, r.slug, r.base_price_paise as rate, r.max_occupancy as max, u.code, count(*) over (partition by r.id)::int as units
       from physical_room_units u join rooms r on r.id = u.room_id
      where u.status = 'active' and r.deleted_at is null and r.status <> 'archived' order by r.sort_order, r.name_en, u.code`,
  );
  const rows = await q<{ unit_id: string; kind: string; f: string; t: string; block_id: string | null; reason: string | null; booking_id: string | null; reference: string | null; full_name: string | null; guests: number | null; status: BookingStatus | null }>(
    `select i.unit_id, i.kind, lower(i.stay)::text as f, upper(i.stay)::text as t, i.block_id, rb.reason, i.booking_id, b.reference, g.full_name, b.adults + b.children as guests, b.status
       from room_inventory i left join bookings b on b.id = i.booking_id left join guests g on g.id = b.guest_id left join room_blocks rb on rb.id = i.block_id
      where i.active and i.stay && daterange($1::date, $2::date) and (i.kind <> 'hold' or i.hold_expires_at > now())`,
    [lo, hi],
  );
  const bars: CalendarBar[] = rows.map((r) => ({
    unit: r.unit_id, from: r.f, to: r.t, blockId: r.block_id, reason: r.reason ?? "", bookingId: r.booking_id, reference: r.reference ?? "", guest: r.full_name ?? "", guests: r.guests ?? 0, status: r.status ? DESK_STATUS[r.status] : "Blocked",
  }));
  return { month, days: daysBetween(from, to), units: units.map((u): CalendarUnitLine => ({ id: u.id, room: u.room, slug: u.slug, rate: u.rate, max: u.max, name: u.units > 1 ? `${u.room} · ${u.code}` : u.room })), bars };
}

const calendarActions = {
  "calendar.block": action("inventory.block", z.object({ unitId: uuid, from: day, nights: z.number().int().min(1).max(180).default(1), reason: z.string().trim().max(300).default("") }), (i, { actor }) =>
    createBlock({ unit_id: i.unitId, starts_on: i.from, ends_on: addDays(i.from, i.nights), kind: "other", reason: i.reason || "Blocked from the calendar" }, actor)),
  /** Frees one night. A longer block keeps its other nights. */
  "calendar.unblock": action("inventory.block", z.object({ blockId: uuid, day }), async (i, { actor }) => {
    const b = await q1<{ unit_id: string; starts_on: string; ends_on: string; kind: "maintenance" | "owner_use" | "other"; reason: string }>(
      `select unit_id, starts_on::text, ends_on::text, kind, reason from room_blocks where id = $1 and cancelled_at is null`, [i.blockId]);
    if (!b || i.day < b.starts_on || i.day >= b.ends_on) throw notFound("Block");
    await cancelBlock(i.blockId, actor);
    const keep = { unit_id: b.unit_id, kind: b.kind, reason: b.reason || "Blocked from the calendar" };
    if (i.day > b.starts_on) await createBlock({ ...keep, starts_on: b.starts_on, ends_on: i.day }, actor);
    if (addDays(i.day, 1) < b.ends_on) await createBlock({ ...keep, starts_on: addDays(i.day, 1), ends_on: b.ends_on }, actor);
  }),
};

// ---------------------------------------------------------------------------
// Rooms & pricing
// ---------------------------------------------------------------------------
export interface RoomCard {
  id: string; slug: string; name: string; label: string; rate: number; weekend: number; max: number; minNights: number; beds: string; desc: string; amenities: string[]; live: boolean; archived: boolean; bookings: number; units: number;
  photos: { id: string; url: string; alt: string }[];
  rules: { id: string; name: string; from: string; to: string; rate: number }[];
}

export async function roomCards(): Promise<{ rooms: RoomCard[]; amenities: { key: string; label: string }[]; storage: boolean }> {
  const rooms = await listAllRooms();
  const rates = await q<{ id: string; room_id: string; name: string; starts_on: string; ends_on: string; price_paise: number }>(
    `select id, room_id, name, starts_on::text, ends_on::text, price_paise from room_rates where active and ends_on > $1::date order by starts_on`, [todayIST()]);
  const counts = await q<{ room_id: string; n: number }>(`select room_id, count(*)::int as n from bookings where status not in ('cancelled','expired') group by 1`);
  return {
    storage: integrations.storage(),
    amenities: Object.entries(AMENITY_LABELS).map(([key, l]) => ({ key, label: l.en })),
    rooms: rooms.map((r) => ({
      id: r.id, slug: r.slug, name: r.name_en, label: r.label_en, rate: r.base_price_paise / 100, weekend: (r.weekend_price_paise ?? r.base_price_paise) / 100, max: r.max_occupancy, minNights: r.min_nights ?? 1,
      beds: r.bed_configuration_en, desc: r.description_en, amenities: r.amenities, live: r.status === "published", archived: r.status === "archived", units: r.unit_count,
      bookings: counts.find((c) => c.room_id === r.id)?.n ?? 0,
      photos: [...r.images].map((i) => ({ id: i.id, url: i.url, alt: i.alt_en })),
      rules: rates.filter((x) => x.room_id === r.id).map((x) => ({ id: x.id, name: x.name, from: x.starts_on, to: addDays(x.ends_on, -1), rate: x.price_paise / 100 })),
    })),
  };
}

const price = z.number().min(1, "Enter a rate").max(1_000_000);
const roomFields = z.object({
  id: uuid, name: z.string().trim().min(2, "Every room needs a name").max(120), label: z.string().trim().max(60), rate: price, weekend: price, max: z.number().int().min(1).max(20),
  minNights: z.number().int().min(1).max(30), beds: z.string().trim().max(200), desc: z.string().trim().max(5000), amenities: z.array(z.string().refine((k) => k in AMENITY_LABELS)).max(40), live: z.boolean(),
});
const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "room";

const roomActions = {
  "rooms.save": action("rooms.manage", z.object({ rooms: z.array(roomFields).min(1).max(60) }), async (i, { actor }) => {
    await (await db()).transaction(async (tx) => {
      for (const r of i.rooms) {
        const [before] = await tx.query<Record<string, unknown>>(`select * from rooms where id = $1 and deleted_at is null for update`, [r.id]);
        if (!before) throw notFound("Room");
        await tx.query(
          `update rooms set name_en=$2, label_en=$3, base_price_paise=$4, weekend_price_paise=$5, min_nights=$6, bed_configuration_en=$7, description_en=$8, amenities=$9::jsonb,
                  max_adults = case when max_occupancy = $10 then max_adults else $10 end, max_children = least(max_children, $10 - 1), base_occupancy = least(base_occupancy, $10), max_occupancy = $10
            where id = $1`,
          [r.id, r.name, r.label, Math.round(r.rate * 100), r.weekend === r.rate ? null : Math.round(r.weekend * 100), r.minNights, r.beds, r.desc, JSON.stringify(r.amenities), r.max],
        );
        const [after] = await tx.query<Record<string, unknown>>(`select * from rooms where id = $1`, [r.id]);
        const changed = Object.keys(after).filter((k) => k !== "updated_at" && JSON.stringify(after[k]) !== JSON.stringify(before[k]));
        if (changed.length) await audit(actor, "room.updated", "room", r.id, { before: Object.fromEntries(changed.map((k) => [k, before[k]])), after: Object.fromEntries(changed.map((k) => [k, after[k]])) }, tx);
      }
    });
    for (const r of i.rooms) {
      const now = await q1<{ status: string }>(`select status from rooms where id = $1`, [r.id]);
      if (now && now.status !== "archived" && (now.status === "published") !== r.live) await setRoomStatus(r.id, r.live ? "published" : "draft", actor);
    }
  }),
  "rooms.add": action("rooms.manage", z.object({ name: z.string().trim().min(2).max(120), label: z.string().trim().max(60).default(""), rate: price, weekend: price.optional(), max: z.number().int().min(1).max(20), beds: z.string().trim().max(200).default(""), copyOf: uuid.optional() }), async (i, { actor }) => {
    try {
      return await (await db()).transaction(async (tx) => {
        const [src] = i.copyOf ? await tx.query<Record<string, never>>(`select * from rooms where id = $1 and deleted_at is null`, [i.copyOf]) : [];
        const base = slugify(i.name);
        const taken = new Set((await tx.query<{ slug: string }>(`select slug from rooms where slug like $1 || '%'`, [base])).map((r) => r.slug));
        let slug = base;
        for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
        const [room] = await tx.query<{ id: string }>(
          `insert into rooms (slug, name_en, label_en, summary_en, description_en, bed_configuration_en, max_adults, max_children, max_occupancy, base_occupancy, base_price_paise, weekend_price_paise, extra_guest_price_paise, amenities, size_sqft, sort_order, status, data_source)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$7,$9,$10,$11,$12,$13::jsonb,$14,(select coalesce(max(sort_order), 0) + 1 from rooms),'draft','admin') returning id`,
          [slug, i.name, i.label, src?.summary_en ?? "", src?.description_en ?? "", i.beds, i.max, Math.min(src?.max_children ?? 0, i.max - 1), Math.min(src?.base_occupancy ?? i.max, i.max), Math.round(i.rate * 100),
            i.weekend && i.weekend !== i.rate ? Math.round(i.weekend * 100) : null, src?.extra_guest_price_paise ?? 0, JSON.stringify(src?.amenities ?? ["air_conditioning", "attached_bathroom", "wifi"]), src?.size_sqft ?? null],
        );
        // One bookable unit, so the room can be sold as soon as it is switched on.
        await tx.query(`insert into physical_room_units (room_id, code) values ($1, $2)`, [room.id, `${slug.toUpperCase().slice(0, 17)}-1`]);
        if (i.copyOf) await tx.query(`insert into room_images (room_id, url, alt_en, alt_ta, sort_order, is_cover) select $1, url, alt_en, alt_ta, sort_order, is_cover from room_images where room_id = $2`, [room.id, i.copyOf]);
        await audit(actor, "room.created", "room", room.id, { after: { name: i.name, slug } }, tx);
        return room;
      });
    } catch (e) {
      if (isUniqueViolation(e)) throw conflict("taken", "A room with a very similar name exists. Choose another name.");
      throw e;
    }
  }),
  "rooms.archive": action("rooms.manage", id, async (i, { actor }) => {
    const r = await q1<{ n: number; busy: number }>(
      `select (select count(*)::int from rooms where deleted_at is null and status <> 'archived' and id <> $1) as n,
              (select count(*)::int from bookings where room_id = $1 and check_out > $2 and status in ('pending_payment','confirmed','checked_in')) as busy`, [i.id, todayIST()]);
    if (!r?.n) throw new AppError("last_room", "Keep at least one room.", 409);
    if (r.busy) throw new AppError("has_bookings", `This room has ${r.busy} current or upcoming booking${r.busy === 1 ? "" : "s"}. Move or finish them first.`, 409);
    await setRoomStatus(i.id, "archived", actor);
  }),
  "rooms.restore": action("rooms.manage", id, (i, { actor }) => setRoomStatus(i.id, "draft", actor)),
  "rooms.photos": action("rooms.manage", id.extend({ order: z.array(uuid).min(1).max(60) }), async (i, { actor }) => {
    await (await db()).transaction(async (tx) => {
      await tx.query(`update room_images p set sort_order = o.n - 1, is_cover = (o.n = 1) from unnest($2::uuid[]) with ordinality as o(id, n) where p.id = o.id and p.room_id = $1`, [i.id, i.order]);
      await audit(actor, "room.photos_ordered", "room", i.id, {}, tx);
    });
  }),
  "rooms.photo-alt": action("rooms.manage", id.extend({ photo: uuid, alt: z.string().trim().min(3, "Describe the photo in a few words").max(200) }), async (i) => {
    if (!(await q1(`update room_images set alt_en = $3 where id = $2 and room_id = $1 returning id`, [i.id, i.photo, i.alt]))) throw notFound("Photo");
  }),
  "rooms.photo-delete": action("rooms.manage", id.extend({ photo: uuid }), async (i, { actor }) => {
    await (await db()).transaction(async (tx) => {
      const [gone] = await tx.query<{ url: string }>(`delete from room_images where id = $2 and room_id = $1 returning url`, [i.id, i.photo]);
      if (!gone) throw notFound("Photo");
      await tx.query(`update room_images set is_cover = (id = (select id from room_images where room_id = $1 order by sort_order, created_at limit 1)) where room_id = $1`, [i.id]);
      await audit(actor, "room.photo_deleted", "room", i.id, { before: { url: gone.url } }, tx);
    });
  }),
  "rooms.rate-add": action("rooms.manage", z.object({ id: uuid, name: z.string().trim().min(2).max(80), from: day, to: day, rate: price }).refine((v) => v.to >= v.from, { message: "The last night must be on or after the first", path: ["to"] }), (i, { actor }) =>
    createRate(rateSchema.parse({ room_id: i.id, name: i.name, starts_on: i.from, ends_on: addDays(i.to, 1), price_rupees: i.rate, priority: 10 }), actor)),
  "rooms.rate-remove": action("rooms.manage", id, (i, { actor }) => setRateActive(i.id, false, actor)),
};

// ---------------------------------------------------------------------------
// Guests
// ---------------------------------------------------------------------------
export interface GuestLine { id: string; name: string; phone: string; city: string; email: string; stays: number; spent: number; last: string | null; largest: number }

export async function guestLines(search: string, limit = 300) {
  const digits = search.replace(/\D/g, "");
  const rows = await q<GuestLine & { total: number; repeats: number }>(
    `with s as (
       select g.id, g.full_name as name, coalesce(g.phone,'') as phone, coalesce(g.city,'') as city, coalesce(g.email,'') as email, count(*)::int as stays,
              sum(b.amount_paid_paise - b.amount_refunded_paise)::bigint as spent, max(b.check_in)::text as last, max(b.adults + b.children)::int as largest
         from guests g join bookings b on b.guest_id = g.id and b.status not in ('cancelled','expired','requested','pending_payment')
        where $1 = '' or strpos(lower(concat_ws(' ', g.full_name, g.city, g.email)), lower($1)) > 0 or ($2 <> '' and strpos(coalesce(g.phone_key,''), $2) > 0)
        group by g.id)
     select *, count(*) over ()::int as total, (count(*) filter (where stays > 1) over ())::int as repeats from s order by last desc, name limit $3`,
    [search, digits.length >= 4 ? digits.slice(-10) : "", limit],
  );
  return { rows, total: rows[0]?.total ?? 0, repeats: rows[0]?.repeats ?? 0 };
}

const guestActions = {
  "guests.detail": action("guests.view", id, async (i) => {
    const g = await q1<{ id: string; name: string; phone: string; city: string; email: string; notes: string }>(`select id, full_name as name, coalesce(phone,'') as phone, coalesce(city,'') as city, coalesce(email,'') as email, notes from guests where id = $1`, [i.id]);
    if (!g) throw notFound("Guest");
    const bookings = await q<{ id: string; reference: string; status: BookingStatus; check_in: string; check_out: string; purpose: string; room: string; paid: number }>(
      `select b.id, b.reference, b.status, b.check_in, b.check_out, b.purpose, r.name_en as room, b.amount_paid_paise - b.amount_refunded_paise as paid from bookings b join rooms r on r.id = b.room_id where b.guest_id = $1 order by b.check_in desc limit 100`, [i.id]);
    return { ...g, bookings: bookings.map((b) => ({ ...b, status: DESK_STATUS[b.status] })) };
  }),
  "guests.note": action("guests.manage", id.extend({ note: z.string().max(2000) }), async (i, { actor }) => {
    if (!(await q1(`update guests set notes = $2 where id = $1 returning id`, [i.id, i.note]))) throw notFound("Guest");
    await audit(actor, "guest.note", "guest", i.id);
  }),
};

// ---------------------------------------------------------------------------
// Payments
// ---------------------------------------------------------------------------
export const PAYMENT_FILTERS = ["All", "Captured", "Link sent", "Refunded", "Failed"] as const;
export type PaymentFilterName = (typeof PAYMENT_FILTERS)[number];
export interface PaymentLine { key: string; paymentId: string | null; shown: string; bookingId: string; reference: string; guest: string; kind: string; method: string; at: string; amount: number; refundable: number; status: PaymentFilterName; invoice: boolean }

const LEDGER = `
  select p.id::text as key, p.id::text as "paymentId", coalesce(p.provider_payment_id, upper(left(p.id::text, 8))) as shown, p.booking_id, p.purpose, coalesce(nullif(p.method,''), p.provider) as method,
         coalesce(p.captured_at, p.created_at) as at, p.amount_paise as amount, case when p.status in ('captured','partially_refunded') then p.amount_paise - p.amount_refunded_paise else 0 end as refundable,
         case when p.status = 'failed' then 'Failed' else 'Captured' end as status
    from payments p where p.status in ('captured','refunded','partially_refunded','failed')
  union all
  select 'l' || l.id, null, 'LINK-' || upper(left(l.id::text, 6)), l.booking_id, l.purpose, 'Payment link', l.created_at, l.amount_paise, 0, 'Link sent' from payment_links l where l.status = 'open' and (l.expires_at is null or l.expires_at > now())
  union all
  select 'r' || r.id, null, coalesce(r.provider_refund_id, 'RF-' || upper(left(r.id::text, 6))), r.booking_id, 'refund', case r.status when 'manual' then 'Returned by staff' else 'Razorpay' end, r.created_at, -r.amount_paise, 0, case r.status when 'failed' then 'Failed' else 'Refunded' end from refunds r`;
const METHOD: Record<string, string> = { upi_manual: "UPI (marked by staff)", cash: "Cash", bank_transfer: "Bank transfer", card_terminal: "Card machine", razorpay: "Razorpay", upi: "UPI · Razorpay", card: "Card · Razorpay", netbanking: "Netbanking · Razorpay", wallet: "Wallet · Razorpay" };

export async function paymentsBoard(filter: PaymentFilterName) {
  const lines = await q<{ key: string; paymentId: string | null; shown: string; booking_id: string; purpose: string; method: string; at: Date; amount: number; refundable: number; status: PaymentFilterName; reference: string; full_name: string; advance_mode: AdvanceMode; advance_value: number; bstatus: string }>(
    `select l.*, b.reference, g.full_name, b.advance_mode, b.advance_value, b.status as bstatus from (${LEDGER}) l join bookings b on b.id = l.booking_id join guests g on g.id = b.guest_id
      where $1 = 'All' or l.status = $1 order by l.at desc limit 200`, [filter]);
  const month = todayIST().slice(0, 7);
  const k = await q1<{ collected: number; due: number; links: number; refunded: number }>(
    `select (select coalesce(sum(amount_paise),0)::bigint from payments where captured_at is not null and status <> 'failed' and to_char(captured_at at time zone 'Asia/Kolkata','YYYY-MM') = $1) as collected,
            (select coalesce(sum(greatest(total_paise - amount_paid_paise + amount_refunded_paise, 0)),0)::bigint from bookings where status in ('confirmed','checked_in','pending_payment')) as due,
            (select coalesce(sum(amount_paise),0)::bigint from payment_links where status = 'open' and (expires_at is null or expires_at > now())) as links,
            (select coalesce(sum(amount_paise),0)::bigint from refunds where status <> 'failed' and created_at > now() - interval '12 months') as refunded`, [month]);
  const kind = (p: (typeof lines)[number]) => (p.purpose === "advance" ? `Advance (${p.advance_mode === "pct" ? `${p.advance_value}%` : "fixed amount"})` : ({ balance: "Balance", full: "Full payment", other: "Custom", refund: "Refund" }[p.purpose] ?? p.purpose));
  return {
    kpis: k!, connected: integrations.razorpay(),
    lines: lines.map((p): PaymentLine => ({ key: p.key, paymentId: p.paymentId, shown: p.shown, bookingId: p.booking_id, reference: p.reference, guest: p.full_name, kind: kind(p), method: METHOD[p.method] ?? p.method, at: new Date(p.at).toISOString(), amount: p.amount, refundable: p.refundable, status: p.status, invoice: p.status === "Captured" && ["confirmed", "checked_in", "checked_out"].includes(p.bstatus) })),
  };
}

const paymentActions = {
  "payments.open-bookings": action("payments.view", z.object({}), async () => {
    const rows = await q<{ id: string; reference: string; guest: string; phone: string; status: BookingStatus; total: number; paid: number; advance_mode: AdvanceMode; advance_value: number }>(
      `select b.id, b.reference, g.full_name as guest, coalesce(g.phone,'') as phone, b.status, b.total_paise as total, b.amount_paid_paise - b.amount_refunded_paise as paid, b.advance_mode, b.advance_value from bookings b join guests g on g.id = b.guest_id
        where b.status in ('requested','pending_payment','confirmed','checked_in') and b.total_paise > b.amount_paid_paise - b.amount_refunded_paise order by b.check_in limit 200`);
    return rows.map((b) => ({ id: b.id, reference: b.reference, guest: b.guest, phone: b.phone, confirmed: ["confirmed", "checked_in"].includes(b.status), due: b.total - b.paid, advance: Math.max(0, advanceAmount(b.total, b.advance_mode, b.advance_value) - b.paid) }));
  }),
  "payments.invoice": action("payments.view", id, async (i) => {
    const { number, snapshot } = await ensureInvoice(i.id);
    return { number, snapshot, gst: (await getSettings()).tax.enabled };
  }),
  "payments.refund": action("refunds.manage", refundSchema, (i, { actor }) => issueRefund(i, actor)),
};

// ---------------------------------------------------------------------------
// Housekeeping
// ---------------------------------------------------------------------------
export const TASK_COLUMNS = { open: "Dirty", in_progress: "In progress", done: "Clean", inspected: "Inspected" } as const;
export type TaskStatus = keyof typeof TASK_COLUMNS;
export interface TaskCard { id: string; room: string; task: string; status: TaskStatus; who: string | null }

export async function housekeepingTasks() {
  const tasks = await q<TaskCard & { title: string; kind: string; reference: string | null }>(
    `select t.id, r.name_en || case when (select count(*) from physical_room_units x where x.room_id = r.id and x.status = 'active') > 1 then ' · ' || u.code else '' end as room,
            t.title, t.notes as task, t.kind, t.status, t.assigned_to as who, b.reference
       from housekeeping_tasks t join physical_room_units u on u.id = t.unit_id join rooms r on r.id = u.room_id left join bookings b on b.id = t.booking_id
      where t.status in ('open','in_progress') or (t.status in ('done','inspected') and t.updated_at > now() - interval '3 days') order by t.due_on desc, t.created_at desc limit 200`);
  const KIND: Record<string, string> = { turnover: "Clean after check-out", daily: "Daily clean", deep_clean: "Deep clean", inspection: "Inspection", other: "Task" };
  const units = await q<{ id: string; name: string }>(`select u.id, r.name_en || ' · ' || u.code as name from physical_room_units u join rooms r on r.id = u.room_id where u.status <> 'retired' and r.deleted_at is null and r.status <> 'archived' order by r.sort_order, u.code`);
  const team = await q<{ id: string; name: string }>(
    `select p.id, coalesce(nullif(p.full_name,''), p.email) as name from profiles p where p.is_staff and p.is_active and exists (select 1 from user_roles ur where ur.user_id = p.id and ur.role_key in ('housekeeping','manager','receptionist','administrator','super_admin')) order by 2`);
  return { tasks: tasks.map((t): TaskCard => ({ id: t.id, room: t.room, status: t.status, who: t.who, task: t.title || `${KIND[t.kind] ?? "Task"}${t.reference ? ` (${t.reference})` : ""}` })), units, team };
}

const housekeepingActions = {
  "housekeeping.move": action("housekeeping.manage", id.extend({ status: z.enum(["open", "in_progress", "done", "inspected"]) }), async (i, { actor }) => {
    const r = await q1(`update housekeeping_tasks set status = $2, completed_at = case when $2 in ('done','inspected') then coalesce(completed_at, now()) end where id = $1 and status <> 'cancelled' returning id`, [i.id, i.status]);
    if (!r) throw notFound("Task");
    await audit(actor, "housekeeping.updated", "housekeeping_task", i.id, { after: { status: i.status } });
  }),
  "housekeeping.assign": action("housekeeping.manage", id.extend({ who: uuid.nullable() }), async (i, { actor }) => {
    if (!(await q1(`update housekeeping_tasks set assigned_to = $2 where id = $1 returning id`, [i.id, i.who]))) throw notFound("Task");
    await audit(actor, "housekeeping.updated", "housekeeping_task", i.id, { after: { assigned_to: i.who } });
  }),
  "housekeeping.add": action("housekeeping.manage", z.object({ unitId: uuid, title: z.string().trim().min(3, "Say what needs doing").max(160), who: uuid.nullable().default(null) }), async (i, { actor }) => {
    const row = await q1<{ id: string }>(`insert into housekeeping_tasks (unit_id, kind, due_on, title, assigned_to) values ($1,'other',$2,$3,$4) returning id`, [i.unitId, todayIST(), i.title, i.who]);
    await audit(actor, "housekeeping.created", "housekeeping_task", row!.id, { after: { title: i.title } });
  }),
};

export const operationActions = { ...calendarActions, ...roomActions, ...guestActions, ...paymentActions, ...housekeepingActions };
