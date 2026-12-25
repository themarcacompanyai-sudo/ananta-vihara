import "server-only";
import { z } from "zod";
import { db, q, q1 } from "../db";
import { AppError, conflict, notFound } from "../errors";
import { BOOKING_SOURCES, advanceAmount, advanceLabel, normalizeAdvance, type ManualMethod } from "@/lib/domain/desk";
import { addDays, isIsoDate, istInstant, todayIST } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { audit, type AuditActor } from "./audit";
import { cancelScheduled, logActivity } from "./activity";
import { allocate, cancelBooking, changeBookingStatus, getBookingDetails, holdNights, setStatus, type BookingDetails, type BookingRow } from "./bookings";
import { balanceOf, deliver, payUrl, templateVars } from "./guest-messages";
import { recordManualPayment } from "./payments";
import { getSettings } from "./settings";

/** The front desk's work on a booking: links, advances, check-in messages, balance and check-out. */

const phone = z.string().trim().refine((v) => v.replace(/\D/g, "").length >= 10, "Enter a 10-digit mobile number").max(24);
const advance = z.object({ mode: z.enum(["pct", "amt"]), value: z.number().int().min(0).max(10_000_000) });

export const deskBookingSchema = z
  .object({
    guestId: z.string().uuid().optional(),
    name: z.string().trim().max(120).default(""),
    phone: phone.or(z.literal("")),
    email: z.string().trim().toLowerCase().email("Enter a valid email").max(200).or(z.literal("")).default(""),
    city: z.string().trim().max(80).default(""),
    roomSlug: z.string().min(1).max(80),
    checkIn: z.string().refine(isIsoDate, "Choose the check-in date"),
    checkOut: z.string().refine(isIsoDate, "Choose the check-out date"),
    adults: z.number().int().min(1).max(20),
    children: z.number().int().min(0).max(20).default(0),
    purpose: z.string().trim().max(80).default(""),
    advance,
    leadId: z.string().uuid().optional(),
  })
  .refine((v) => v.checkOut > v.checkIn, { message: "Check-out must be after check-in", path: ["checkOut"] });

export const newBookingSchema = deskBookingSchema
  .and(z.object({ source: z.enum(BOOKING_SOURCES), advanceReceived: z.boolean(), method: z.enum(["upi_manual", "cash", "card_terminal", "bank_transfer"]).default("upi_manual") }))
  .refine((v) => v.name.length >= 2, { message: "Enter the guest's name", path: ["name"] })
  .refine((v) => v.phone, { message: "Enter a 10-digit mobile number", path: ["phone"] });
export const shareLinkSchema = deskBookingSchema.and(z.object({ holdHours: z.number().int().min(1).max(48) }));

async function details(id: string): Promise<BookingDetails> {
  const b = await getBookingDetails(id);
  if (!b) throw notFound("Booking");
  return b;
}

const advanceOf = (b: BookingRow) => advanceAmount(b.total_paise, b.advance_mode, b.advance_value);
const advanceDue = (b: BookingRow) => Math.max(0, advanceOf(b) - (b.amount_paid_paise - b.amount_refunded_paise));

async function place(input: z.output<typeof deskBookingSchema>, source: z.output<typeof newBookingSchema>["source"], hold: boolean, actor: AuditActor) {
  const { booking } = await allocate({
    roomSlug: input.roomSlug, checkIn: input.checkIn, checkOut: input.checkOut, adults: input.adults, children: input.children,
    guest: { fullName: input.name || "Guest (details pending)", email: input.email || null, phone: input.phone || null, city: input.city, preferredLanguage: "en" },
    guestId: input.guestId, additionalGuests: [], specialRequests: "", source, paymentMode: "manual", initialStatus: "requested", holdMinutes: null,
    policiesAccepted: false, actor, allowUnpublished: true, holdInventory: hold, purpose: input.purpose,
    advance: normalizeAdvance(input.advance.mode, input.advance.value), now: new Date(),
  });
  if (input.leadId) {
    await q(`update leads set stage = 'converted', booking_id = $2, first_contact_at = coalesce(first_contact_at, now()) where id = $1`, [input.leadId, booking.id]);
    await audit(actor, "lead.converted", "lead", input.leadId, { after: { booking: booking.reference } });
  }
  return booking;
}

/** With the advance in hand the booking is confirmed; without it, it is an enquiry and the dates stay open. */
export async function createDeskBooking(input: z.output<typeof newBookingSchema>, actor: AuditActor): Promise<{ id: string; reference: string; repeat: boolean }> {
  const b = await place(input, input.source, input.advanceReceived, actor);
  if (input.advanceReceived) {
    const due = advanceDue(b);
    if (due > 0) await recordManualPayment(b.id, { amountRupees: due / 100, provider: input.method, purpose: "advance", note: "" }, actor);
    else await changeBookingStatus(b.id, "confirmed", actor, "Confirmed without an advance");
  }
  const past = await q1<{ n: number }>(`select count(*)::int as n from bookings where guest_id = $1`, [b.guest_id]);
  return { id: b.id, reference: b.reference, repeat: (past?.n ?? 0) > 1 };
}

/** Holds the dates and opens a payment link for the advance. Sending the message is separate. */
async function openAdvanceLink(id: string, holdHours: number, actor: AuditActor): Promise<{ amount: number; until: Date }> {
  return (await db()).transaction(async (tx) => {
    const [b] = await tx.query<BookingRow>(`select * from bookings where id = $1 for update`, [id]);
    if (!b) throw notFound("Booking");
    if (!["requested", "pending_payment", "expired"].includes(b.status)) throw new AppError("invalid_transition", "An advance link is only for enquiries and unpaid bookings.", 409);
    if (b.check_in < todayIST()) throw new AppError("past_dates", "The check-in date has passed.", 409);
    const amount = advanceDue(b);
    if (amount <= 0) throw new AppError("nothing_due", "Set an advance above zero first.", 409);
    const until = new Date(Date.now() + holdHours * 3_600_000);
    await holdNights(tx, b, "hold", until);
    if (b.status !== "pending_payment") await setStatus(tx, b, "pending_payment", actor, "Advance link created");
    await tx.query(`update bookings set hold_expires_at = $2, amount_due_now_paise = $3 where id = $1`, [id, until, amount]);
    await tx.query(`update payment_links set status = 'cancelled' where booking_id = $1 and status = 'open'`, [id]);
    await tx.query(`insert into payment_links (booking_id, purpose, amount_paise, expires_at, created_by) values ($1, 'advance', $2, $3, $4)`, [id, amount, until, actor.id]);
    await audit(actor, "payment_link.created", "booking", id, { after: { purpose: "advance", amount } }, tx);
    return { amount, until };
  });
}

const LINK_TEXT = "Vanakkam {name}! Your {room} at Ananta Vihara is held for {stay}. Pay the {amount} advance and upload your ID here to confirm: {link}";

function linkVars(b: BookingDetails, s: Awaited<ReturnType<typeof getSettings>>, amount: number) {
  return templateVars(b, s, { amount: formatINR(amount), stay: `${b.check_in.split("-").reverse().join("-")} to ${b.check_out.split("-").reverse().join("-")}` });
}

export async function sendAdvanceLink(id: string, actor: AuditActor) {
  const s = await getSettings();
  const { amount, until } = await openAdvanceLink(id, s.desk.hold_hours, actor);
  const b = await details(id);
  await deliver(b, "advance_link", `Booking link · pay ${formatINR(amount)} advance`, LINK_TEXT, linkVars(b, s, amount), { whatsapp: true, email: true, subject: `Confirm your stay — ${b.reference}` });
  return { amount, until, url: payUrl(b) };
}

export async function createShareLink(input: z.output<typeof shareLinkSchema>, actor: AuditActor) {
  const placed = await place(input, "link", true, actor);
  const { amount, until } = await openAdvanceLink(placed.id, input.holdHours, actor);
  await logActivity(null, placed.id, { channel: "system", body: `Booking link created · ${formatINR(amount)} advance · dates held ${input.holdHours} h`, status: "done", by: actor.id });
  const b = await details(placed.id);
  const url = payUrl(b);
  const hello = input.name ? ` ${input.name.split(" ")[0]}` : "";
  const v = linkVars(b, await getSettings(), amount);
  return {
    id: b.id, reference: b.reference, url, amount, balance: b.total_paise - amount, until, purpose: b.purpose, phone: b.guest_phone,
    message: `Vanakkam${hello}! Your ${v.room} at Ananta Vihara is held for ${v.stay}. Pay the ${v.amount} advance and upload your ID here to confirm: ${url}`,
  };
}

export async function markAdvanceReceived(id: string, method: ManualMethod, actor: AuditActor): Promise<number> {
  const b = await details(id);
  const due = advanceDue(b);
  if (due <= 0) throw conflict("nothing_due", "The advance is already paid.");
  await recordManualPayment(id, { amountRupees: due / 100, provider: method, purpose: "advance", note: "" }, actor);
  return due;
}

export async function setAdvance(id: string, mode: "pct" | "amt", value: number, actor: AuditActor): Promise<number> {
  const a = normalizeAdvance(mode, value);
  return (await db()).transaction(async (tx) => {
    const [b] = await tx.query<BookingRow>(`select * from bookings where id = $1 for update`, [id]);
    if (!b) throw notFound("Booking");
    if (!["requested", "pending_payment", "confirmed"].includes(b.status)) throw new AppError("locked", "The advance can't be changed any more.", 409);
    await tx.query(`update bookings set advance_mode = $2, advance_value = $3 where id = $1`, [id, a.mode, a.value]);
    const due = advanceDue({ ...b, advance_mode: a.mode, advance_value: a.value });
    if (b.status === "pending_payment" && due > 0) {
      // Keep the link the guest already has, at the new amount.
      await tx.query(`update bookings set amount_due_now_paise = $2 where id = $1`, [id, due]);
      await tx.query(`update payment_links set amount_paise = $2 where booking_id = $1 and status = 'open' and purpose = 'advance'`, [id, due]);
    }
    await audit(actor, "booking.advance", "booking", id, { before: { mode: b.advance_mode, value: b.advance_value }, after: { ...a, label: advanceLabel(a.mode, a.value) } }, tx);
    return advanceAmount(b.total_paise, a.mode, a.value);
  });
}

export async function saveNote(id: string, note: string, actor: AuditActor): Promise<void> {
  const row = await q1(`update bookings set internal_note = $2 where id = $1 returning id`, [id, note]);
  if (!row) throw notFound("Booking");
  await audit(actor, "booking.note", "booking", id);
}

/** A link for the balance or another amount. Replaces any link still open on the booking. */
export async function createPaymentLink(id: string, purpose: "advance" | "balance" | "other", amountPaise: number | null, actor: AuditActor) {
  const b = await details(id);
  if (purpose === "advance" && ["requested", "pending_payment", "expired"].includes(b.status)) return sendAdvanceLink(id, actor);
  if (!["confirmed", "checked_in", "checked_out"].includes(b.status)) throw new AppError("not_confirmed", "Send the advance link first; this booking isn't confirmed yet.", 409);
  const amount = purpose === "advance" ? advanceDue(b) : purpose === "balance" ? balanceOf(b) : (amountPaise ?? 0);
  if (amount <= 0) throw conflict("nothing_due", "Nothing is due on this booking.");
  if (amount > balanceOf(b)) throw new AppError("too_much", `Only ${formatINR(balanceOf(b))} is due on this booking.`, 422);
  await (await db()).transaction(async (tx) => {
    await tx.query(`update payment_links set status = 'cancelled' where booking_id = $1 and status = 'open'`, [id]);
    await tx.query(`insert into payment_links (booking_id, purpose, amount_paise, created_by) values ($1, $2, $3, $4)`, [id, purpose, amount, actor.id]);
    await audit(actor, "payment_link.created", "booking", id, { after: { purpose, amount } }, tx);
  });
  const s = await getSettings();
  await deliver(b, "balance", `Payment link for ${formatINR(amount)}`, s.automations.balance.text, templateVars(b, s, { balance: formatINR(amount) }), { whatsapp: true, email: true, subject: `Payment for your stay — ${b.reference}` });
  return { amount, until: null, url: payUrl(b) };
}

/** Checks the guest in, then sends whatever is switched on under Automations. */
export async function checkIn(id: string, actor: AuditActor): Promise<{ due: number }> {
  await changeBookingStatus(id, "checked_in", actor);
  const [b, s] = [await details(id), await getSettings()];
  const a = s.automations;
  const v = templateVars(b, s);
  if (a.welcome.on) await deliver(b, "welcome", "Welcome message", a.welcome.text, v, { whatsapp: a.welcome.whatsapp, email: a.welcome.email, subject: "Welcome to Ananta Vihara" });
  if (a.wifi.on && a.wifi.ssid) await deliver(b, "wifi", `Wi-Fi details · ${a.wifi.ssid}`, a.wifi.text, v, { whatsapp: true });
  const due = balanceOf(b);
  if (due <= 0) {
    await logActivity(null, id, { channel: "system", body: "No balance due · payment step skipped", status: "done" });
    return { due };
  }
  if (a.balance.on) {
    await createPaymentLink(id, "balance", null, actor);
    if (a.reminders.on) await scheduleReminders(b, a.reminders);
  }
  return { due };
}

async function scheduleReminders(b: BookingDetails, r: Awaited<ReturnType<typeof getSettings>>["automations"]["reminders"]) {
  const plan: { kind: string; body: string; at: Date }[] = [];
  if (r.evening_before) plan.push({ kind: "reminder", body: "Reminder · evening before check-out (6 PM)", at: istInstant(addDays(b.check_out, -1), "18:00") });
  if (r.morning) plan.push({ kind: "reminder", body: "Reminder · check-out morning (8 AM)", at: istInstant(b.check_out, "08:00") });
  plan.push(
    r.after === "staff"
      ? { kind: "staff_alert", body: "If still unpaid at check-out: alert front desk to collect in person", at: istInstant(b.check_out, "11:00") }
      : { kind: "daily_reminder", body: "If unpaid after check-out: daily reminder until paid", at: istInstant(addDays(b.check_out, 1), "10:00") },
  );
  for (const p of plan) if (p.at.getTime() > Date.now()) await logActivity(null, b.id, { channel: "schedule", kind: p.kind, body: p.body, status: "scheduled", runAt: p.at });
}

export async function collectBalance(id: string, method: ManualMethod, actor: AuditActor): Promise<number> {
  const due = balanceOf(await details(id));
  if (due <= 0) throw conflict("nothing_due", "Nothing is due on this booking.");
  await recordManualPayment(id, { amountRupees: due / 100, provider: method, purpose: "balance", note: "" }, actor);
  return due;
}

export async function checkOut(id: string, actor: AuditActor): Promise<{ due: number }> {
  await changeBookingStatus(id, "checked_out", actor);
  const [b, s] = [await details(id), await getSettings()];
  const due = balanceOf(b);
  if (due > 0) {
    const staff = s.automations.reminders.after === "staff";
    await logActivity(null, id, { channel: "alert", kind: "unpaid", body: `Balance ${formatINR(due)} unpaid at check-out · ${staff ? "collect it in person" : "daily reminders continue"}`, status: "alert" });
    // Nothing left to remind about on arrival day; only a daily reminder keeps going.
    await q(`update booking_activity set status = 'cancelled' where booking_id = $1 and status = 'scheduled' and kind <> 'daily_reminder'`, [id]);
  }
  if (s.automations.checkout.on && s.automations.checkout.review_link) {
    await deliver(b, "checkout", "Thank-you + Google review request", s.automations.checkout.text, templateVars(b, s), { whatsapp: true, email: true, subject: "Thank you for staying with us" });
  }
  return { due };
}

export async function cancelDeskBooking(id: string, reason: string, actor: AuditActor) {
  const r = await cancelBooking(id, reason, actor);
  await (await db()).transaction(async (tx) => {
    await cancelScheduled(tx, id);
    await tx.query(`update payment_links set status = 'cancelled' where booking_id = $1 and status = 'open'`, [id]);
    await logActivity(tx, id, { channel: "system", body: `Booking cancelled${reason ? ` · ${reason}` : ""}`, status: "done", by: actor.id });
  });
  return r;
}

/**
 * Sends the reminders whose time has come. Each row is claimed before it runs, so two
 * servers never send the same one. Called by the daily job and quietly while staff use the console.
 */
export async function runDueActivity(now = new Date(), limit = 25): Promise<number> {
  const due = await q<{ id: string; booking_id: string; kind: string; run_at: Date }>(
    `update booking_activity set status = 'done', ran_at = $1
      where id in (select id from booking_activity where status = 'scheduled' and run_at <= $1 order by run_at limit $2 for update skip locked)
      returning id, booking_id, kind, run_at`,
    [now, limit],
  );
  if (!due.length) return 0;
  const s = await getSettings();
  for (const row of due.sort((x, y) => +new Date(x.run_at) - +new Date(y.run_at))) {
    try {
      const b = await getBookingDetails(row.booking_id);
      const owed = b ? balanceOf(b) : 0;
      if (!b || owed <= 0 || !["checked_in", "checked_out"].includes(b.status)) {
        await q(`update booking_activity set status = 'cancelled' where id = $1`, [row.id]);
        continue;
      }
      if (row.kind === "staff_alert") {
        await logActivity(null, b.id, { channel: "alert", kind: "unpaid", body: `Balance ${formatINR(owed)} still unpaid · collect it in person`, status: "alert" });
        continue;
      }
      await deliver(b, "reminder", `Balance reminder · ${formatINR(owed)}`, s.automations.reminders.text, templateVars(b, s), { whatsapp: true, email: true, subject: `Balance for your stay — ${b.reference}` });
      if (row.kind === "daily_reminder") {
        await logActivity(null, b.id, { channel: "schedule", kind: "daily_reminder", body: "Daily reminder until paid", status: "scheduled", runAt: istInstant(addDays(todayIST(now), 1), "10:00") });
      }
    } catch (e) {
      console.error("[desk] scheduled message failed", row.id, e);
      await q(`update booking_activity set status = 'failed' where id = $1`, [row.id]);
    }
  }
  return due.length;
}

