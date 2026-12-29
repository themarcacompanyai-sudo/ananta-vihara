import "server-only";
import { z } from "zod";
import { q, q1 } from "../db";
import { AppError, notFound } from "../errors";
import { integrations } from "../env";
import { DESK_STATUS, SOURCE_LABEL, advanceAmount, advanceLabel, phoneKey, whatsappLink, type AdvanceMode, type BookingSource } from "@/lib/domain/desk";
import type { BookingStatus } from "@/lib/domain/booking-status";
import { PricingError, quote } from "@/lib/domain/pricing";
import { isIsoDate, todayIST } from "@/lib/dates";
import { action } from "./action";
import { checkImport, importSchema, runImport, undoImport } from "../services/booking-import";
import { listActivity } from "../services/activity";
import { changeBookingStatus, frontDeskDateError, getBookingDetails } from "../services/bookings";
import {
  cancelDeskBooking, checkIn, checkOut, collectBalance, createDeskBooking, createPaymentLink, createShareLink, markAdvanceReceived, newBookingSchema,
  saveNote, sendAdvanceLink, setAdvance, shareLinkSchema,
} from "../services/desk";
import { balanceOf, payUrl } from "../services/guest-messages";
import { idProofUrl } from "../services/id-proofs";
import { ratesFor } from "../services/rooms";
import { getSettings, pricingSettings } from "../services/settings";

export const BOOKING_FILTERS = ["Upcoming", "Enquiries", "Pending payment", "Today", "Past", "Cancelled", "All"] as const;
export type BookingFilterName = (typeof BOOKING_FILTERS)[number];

// "$1" is today's date (IST). Every filter must use it: Postgres refuses a query with a parameter it never sees.
export const FILTER_SQL: Record<BookingFilterName, string> = {
  Upcoming: "b.check_out > $1 and b.status in ('pending_payment','confirmed','checked_in')",
  Enquiries: "$1::date is not null and b.status = 'requested'",
  "Pending payment": "$1::date is not null and b.status = 'pending_payment'",
  Today: "(b.check_in = $1 or b.check_out = $1) and b.status not in ('cancelled','expired')",
  Past: "b.check_out <= $1 and b.status not in ('cancelled','expired')",
  Cancelled: "$1::date is not null and b.status in ('cancelled','expired')",
  All: "$1::date is not null",
};
export const BOOKING_SORTS = {
  cin: "b.check_in", created: "b.created_at", total: "b.total_paise", balance: "(b.total_paise - b.amount_paid_paise + b.amount_refunded_paise)",
  guest: "lower(g.full_name)", room: "r.name_en", status: "b.status",
} as const;
export type BookingSort = keyof typeof BOOKING_SORTS;

export interface BookingLine {
  id: string; reference: string; status: string; source: string; purpose: string; created_at: string; check_in: string; check_out: string; nights: number;
  guests: number; total: number; paid: number; guest: string; city: string; room: string; repeat: boolean; is_demo: boolean;
}

export async function bookingsBoard(f: { filter: BookingFilterName; sort: BookingSort; dir: 1 | -1; search: string }) {
  const today = todayIST();
  const counts = await q1<Record<string, number>>(
    `select ${BOOKING_FILTERS.map((k, i) => `count(*) filter (where ${FILTER_SQL[k]})::int as f${i}`).join(", ")},
            count(*) filter (where b.check_in = $1 and b.status in ('pending_payment','confirmed','checked_in'))::int as ins,
            count(*) filter (where b.check_out = $1 and b.status in ('confirmed','checked_in','checked_out'))::int as outs
       from bookings b`,
    [today],
  );
  const digits = f.search.replace(/\D/g, "");
  const rows = await q<{
    id: string; reference: string; status: BookingStatus; source: BookingSource; purpose: string; created_at: Date; check_in: string; check_out: string; nights: number;
    adults: number; children: number; total_paise: number; amount_paid_paise: number; amount_refunded_paise: number; full_name: string; city: string | null; room: string; stays: number; is_demo: boolean;
  }>(
    `select b.id, b.reference, b.status, b.source, b.purpose, b.created_at, b.check_in, b.check_out, b.nights, b.adults, b.children, b.total_paise, b.amount_paid_paise,
            b.amount_refunded_paise, b.is_demo, g.full_name, g.city, r.name_en as room,
            (select count(*)::int from bookings o where o.guest_id = b.guest_id and o.status not in ('cancelled','expired')) as stays
       from bookings b join guests g on g.id = b.guest_id join rooms r on r.id = b.room_id
      where ${FILTER_SQL[f.filter]}
        and ($2 = '' or strpos(lower(concat_ws(' ', b.reference, b.external_ref, g.full_name, g.email, r.name_en, replace(b.source, '_', ' '))), lower($2)) > 0
             or ($3 <> '' and strpos(coalesce(g.phone_key, ''), $3) > 0))
      order by ${BOOKING_SORTS[f.sort]} ${f.dir > 0 ? "asc" : "desc"}, b.reference limit 200`,
    [today, f.search, digits.length >= 4 ? digits.slice(-10) : ""],
  );
  const lines: BookingLine[] = rows.map((b) => ({
    id: b.id, reference: b.reference, status: DESK_STATUS[b.status], source: SOURCE_LABEL[b.source] ?? b.source, purpose: b.purpose, created_at: new Date(b.created_at).toISOString(),
    check_in: b.check_in, check_out: b.check_out, nights: b.nights, guests: b.adults + b.children, total: b.total_paise, paid: b.amount_paid_paise - b.amount_refunded_paise,
    guest: b.full_name, city: b.city ?? "", room: b.room, repeat: b.stays > 1, is_demo: b.is_demo,
  }));
  const batch = await q1<{ id: string; file_name: string; rows_imported: number }>(
    `select id, file_name, rows_imported from import_batches where undone_at is null and rows_imported > 0 and created_at > now() - interval '7 days' order by created_at desc limit 1`,
  );
  return { lines, counts: Object.fromEntries(BOOKING_FILTERS.map((k, i) => [k, counts![`f${i}`]])) as Record<BookingFilterName, number>, ins: counts!.ins, outs: counts!.outs, batch };
}

const id = z.object({ id: z.string().uuid() });
const method = z.enum(["upi_manual", "cash", "card_terminal", "bank_transfer"]).default("upi_manual");
const day = z.string().refine(isIsoDate, "Choose a date");

export interface BookingDetail {
  id: string; reference: string; status: string; statusKey: BookingStatus; guestId: string; guest: string; city: string; phone: string; email: string; repeat: boolean; room: string; unit: string | null;
  check_in: string; check_out: string; inTime: string; outTime: string; nights: number; adults: number; children: number; purpose: string; source: string; created: string;
  subtotal: number; discount: number; tax: number; taxPercent: number; total: number; paid: number; balance: number; advance: number; advanceMode: AdvanceMode; advanceValue: number; advanceLabel: string; defaultAdvance: number;
  holdUntil: string | null; holdsDates: boolean; note: string; requests: string; whatsapp: string | null; payUrl: string; canCheckIn: string | null; canNoShow: boolean; hasInvoice: boolean; storage: boolean;
  id_proof: { id: string; type: string; masked: string; file: string; deleteAfter: string } | "hidden" | null;
  activity: { id: string; channel: string; body: string; status: string; note: string; at: string; runAt: string | null; send: string | null }[];
}

export async function bookingDetail(bookingId: string, canSeeId: boolean): Promise<BookingDetail> {
  const b = await getBookingDetails(bookingId);
  if (!b) throw notFound("Booking");
  const s = await getSettings();
  const g = await q1<{ city: string | null; stays: number }>(
    `select city, (select count(*)::int from bookings where guest_id = g.id and status not in ('cancelled','expired')) as stays from guests g where id = $1`,
    [b.guest_id],
  );
  const held = await q1<{ n: number }>(`select count(*)::int as n from room_inventory where booking_id = $1 and active`, [b.id]);
  const doc = await q1<{ id: string; doc_type: string; last4: string; file_name: string; delete_after: string }>(
    `select id, doc_type, last4, file_name, delete_after from id_documents where booking_id = $1 and deleted_at is null order by created_at desc limit 1`,
    [b.id],
  );
  const LABEL: Record<string, string> = { sent: "Sent", failed: "Failed", not_connected: "Not connected", ready: "Ready", scheduled: "Scheduled", cancelled: "Cancelled", done: "Done", alert: "Alert", delivered: "Delivered", read: "Read" };
  return {
    id: b.id, reference: b.reference, status: DESK_STATUS[b.status], statusKey: b.status, guestId: b.guest_id, guest: b.guest_name, city: g?.city ?? "", phone: b.guest_phone ?? "", email: b.guest_email ?? "", repeat: (g?.stays ?? 0) > 1,
    room: b.room_name_en, unit: b.unit_code, check_in: b.check_in, check_out: b.check_out, inTime: s.booking.check_in_time, outTime: s.booking.check_out_time, nights: b.nights, adults: b.adults, children: b.children,
    purpose: b.purpose, source: SOURCE_LABEL[b.source as BookingSource] ?? b.source, created: new Date(b.created_at).toISOString(),
    subtotal: b.subtotal_paise, discount: b.discount_paise, tax: b.tax_paise, taxPercent: b.price_breakdown?.tax_percent ?? 0, total: b.total_paise, paid: b.amount_paid_paise - b.amount_refunded_paise, balance: balanceOf(b),
    advance: advanceAmount(b.total_paise, b.advance_mode, b.advance_value), advanceMode: b.advance_mode, advanceValue: b.advance_value, advanceLabel: advanceLabel(b.advance_mode, b.advance_value), defaultAdvance: s.payment.advance_percent,
    holdUntil: b.hold_expires_at ? new Date(b.hold_expires_at).toISOString() : null, holdsDates: (held?.n ?? 0) > 0, note: b.internal_note, requests: b.special_requests, whatsapp: whatsappLink(b.guest_phone), payUrl: payUrl(b),
    canCheckIn: frontDeskDateError(b, "checked_in", todayIST()), canNoShow: b.status === "confirmed" && !frontDeskDateError(b, "no_show", todayIST()), hasInvoice: ["confirmed", "checked_in", "checked_out"].includes(b.status), storage: integrations.storage(),
    id_proof: !doc ? null : !canSeeId ? "hidden" : { id: doc.id, type: doc.doc_type, masked: doc.last4 ? `XXXX ${doc.last4}` : "Uploaded", file: doc.file_name, deleteAfter: doc.delete_after },
    activity: (await listActivity(b.id)).map((a) => ({
      id: a.id, channel: a.channel, body: a.body, status: a.status === "sent" && a.delivery ? LABEL[a.delivery] : LABEL[a.status], note: a.status === "failed" ? (a.delivery_error ?? "") : "", at: new Date(a.created_at).toISOString(), runAt: a.run_at ? new Date(a.run_at).toISOString() : null,
      send: a.channel === "whatsapp" && ["ready", "failed", "not_connected"].includes(a.status) ? whatsappLink(b.guest_phone, a.message) : null,
    })),
  };
}

export interface DeskSetup {
  rooms: { slug: string; name: string; rate: number; max: number; live: boolean }[];
  advance: number;
  holdHours: number;
}

export interface GuestMatch {
  id: string; name: string; phone: string; email: string; city: string; notes: string; stays: number;
  last: { roomSlug: string; room: string; check_in: string; check_out: string; total: number; purpose: string; adults: number } | null;
}

const MATCH_SQL = `select g.id, g.full_name as name, coalesce(g.phone,'') as phone, coalesce(g.email,'') as email, coalesce(g.city,'') as city, g.notes,
    (select count(*)::int from bookings b where b.guest_id = g.id and b.status not in ('cancelled','expired')) as stays,
    (select jsonb_build_object('roomSlug', r.slug, 'room', r.name_en, 'check_in', b.check_in, 'check_out', b.check_out, 'total', b.total_paise, 'purpose', b.purpose, 'adults', b.adults)
       from bookings b join rooms r on r.id = b.room_id where b.guest_id = g.id and b.status not in ('cancelled','expired') order by b.check_in desc limit 1) as last
  from guests g`;

export const bookingActions = {
  "desk.setup": action("bookings.view", z.object({}), async (): Promise<DeskSetup> => {
    const [s, rooms] = [await getSettings(), await q<{ slug: string; name: string; rate: number; max: number; status: string }>(
      `select slug, name_en as name, base_price_paise as rate, max_occupancy as max, status from rooms where deleted_at is null and status <> 'archived' order by sort_order, name_en`,
    )];
    return { rooms: rooms.map((r) => ({ slug: r.slug, name: r.name, rate: r.rate, max: r.max, live: r.status === "published" })), advance: s.payment.advance_percent, holdHours: s.desk.hold_hours };
  }),

  "desk.quote": action("bookings.view", z.object({ roomSlug: z.string(), checkIn: day, checkOut: day, adults: z.number().int().min(1).max(20), children: z.number().int().min(0).max(20).default(0) }), async (i) => {
    const room = await q1<never>(`select * from rooms where slug = $1 and deleted_at is null`, [i.roomSlug]);
    if (!room) throw notFound("Room");
    const roomId = (room as { id: string }).id;
    const s = await getSettings();
    try {
      const qt = quote({ room, rates: await ratesFor(roomId, i.checkIn, i.checkOut), checkIn: i.checkIn, checkOut: i.checkOut, adults: i.adults, children: i.children, settings: { ...pricingSettings(s), paymentMode: "manual" }, today: todayIST(), ignoreMinNights: true });
      const free = await q1<{ n: number }>(
        `select count(*)::int as n from physical_room_units u where u.room_id = $1 and u.status = 'active'
            and not exists (select 1 from room_inventory v where v.unit_id = u.id and v.active and (v.hold_expires_at is null or v.hold_expires_at > now()) and v.stay && daterange($2::date, $3::date, '[)'))`,
        [roomId, i.checkIn, i.checkOut],
      );
      const by = (free?.n ?? 0) > 0 ? null : await q1<{ reference: string }>(
        `select b.reference from room_inventory v join bookings b on b.id = v.booking_id where v.room_id = $1 and v.active and v.stay && daterange($2::date, $3::date, '[)') limit 1`,
        [roomId, i.checkIn, i.checkOut],
      );
      return { nights: qt.nights, subtotal: qt.subtotal_paise, tax: qt.tax_paise, taxPercent: qt.tax_percent, total: qt.total_paise, free: (free?.n ?? 0) > 0, heldBy: by?.reference ?? null };
    } catch (e) {
      if (e instanceof PricingError) throw new AppError(e.detail.code, e.message);
      throw e;
    }
  }),

  "guests.lookup": action("bookings.manage", z.object({ q: z.string().max(24) }), async ({ q: text }): Promise<GuestMatch[]> => {
    const digits = phoneKey(text);
    if (digits.length < 4) return [];
    return q<GuestMatch>(`${MATCH_SQL} where strpos(g.phone_key, $1) > 0 and exists (select 1 from bookings b where b.guest_id = g.id) order by stays desc, g.full_name limit 5`, [digits]);
  }),
  "guests.pick": action("bookings.manage", id, async (i): Promise<GuestMatch> => {
    const g = await q1<GuestMatch>(`${MATCH_SQL} where g.id = $1`, [i.id]);
    if (!g) throw notFound("Guest");
    return g;
  }),

  "booking.detail": action("bookings.view", id, (i, { staff }) => bookingDetail(i.id, staff.permissions.has("id_proofs.view"))),
  "booking.find": action("bookings.view", z.object({ reference: z.string().trim().max(40) }), async (i) => {
    const b = await q1<{ id: string }>(`select id from bookings where reference = upper($1)`, [i.reference]);
    if (!b) throw notFound("Booking");
    return b;
  }),
  "booking.create": action("bookings.manage", newBookingSchema, (i, { staff, actor }) => {
    if (i.advanceReceived && !staff.permissions.has("bookings.collect")) throw new AppError("forbidden", "Your role can't record payments. Switch off “Advance received”.", 403);
    return createDeskBooking(i, actor);
  }),
  "booking.share": action("bookings.manage", shareLinkSchema, (i, { actor }) => createShareLink(i, actor)),
  "booking.link": action("bookings.manage", id, (i, { actor }) => sendAdvanceLink(i.id, actor)),
  "booking.advance": action("bookings.manage", id.extend({ mode: z.enum(["pct", "amt"]), value: z.number().int().min(0).max(10_000_000) }), async (i, { actor }) => ({ amount: await setAdvance(i.id, i.mode, i.value, actor) })),
  "booking.advance-received": action("bookings.collect", id.extend({ method }), async (i, { actor }) => ({ amount: await markAdvanceReceived(i.id, i.method, actor) })),
  "booking.balance-received": action("bookings.collect", id.extend({ method }), async (i, { actor }) => ({ amount: await collectBalance(i.id, i.method, actor) })),
  "booking.checkin": action("bookings.manage", id, (i, { actor }) => checkIn(i.id, actor)),
  "booking.checkout": action("bookings.manage", id, (i, { actor }) => checkOut(i.id, actor)),
  "booking.no-show": action("bookings.manage", id, (i, { actor }) => changeBookingStatus(i.id, "no_show", actor)),
  "booking.cancel": action("bookings.cancel", id.extend({ reason: z.string().trim().max(300).default("") }), (i, { actor }) => cancelDeskBooking(i.id, i.reason, actor)),
  "booking.note": action("bookings.manage", id.extend({ note: z.string().max(2000) }), (i, { actor }) => saveNote(i.id, i.note, actor)),
  "booking.sent": action("bookings.manage", id, async (i) => {
    await q(`update booking_activity set status = 'sent', body = replace(body, ' · send it with the button', ' · sent by hand') where id = $1 and channel = 'whatsapp'`, [i.id]);
  }),
  "booking.id-proof": action("id_proofs.view", id, async (i, { actor }) => ({ url: await idProofUrl(i.id, actor) })),
  "payment.link": action("bookings.manage", id.extend({ purpose: z.enum(["advance", "balance", "other"]), amountRupees: z.number().positive().max(10_000_000).optional() }), (i, { actor }) =>
    createPaymentLink(i.id, i.purpose, i.amountRupees ? Math.round(i.amountRupees * 100) : null, actor)),
  "import.check": action("bookings.manage", importSchema, (i, { actor }) => checkImport(i, actor)),
  "import.run": action("bookings.manage", importSchema, (i, { actor }) => runImport(i, actor)),
  "import.undo": action("bookings.manage", id, (i, { actor }) => undoImport(i.id, actor)),
};
