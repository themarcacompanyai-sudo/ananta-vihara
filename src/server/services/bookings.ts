import { z } from "zod";
import { adSource, type AdClick } from "@/lib/domain/ads";
import { db, isExclusionViolation, isUniqueViolation, q, q1, type Queryable } from "../db";
import { AppError, conflict, notFound } from "../errors";
import { bookingReference, hmacSha256Hex, randomToken, safeEqual, sha256 } from "../crypto";
import { sessionSecret } from "../env";
import { istInstant, isIsoDate, todayIST } from "@/lib/dates";
import { PricingError, cancellationRefund, quote, type PaymentMode, type Quote } from "@/lib/domain/pricing";
import { canTransition, derivePaymentStatus, releasesInventory, type BookingStatus } from "@/lib/domain/booking-status";
import { MANUAL_METHODS, phoneKey, type AdvanceMode, type BookingSource, type ManualMethod } from "@/lib/domain/desk";
import { cancellationTerms, getSettings, pricingSettings, type Settings } from "./settings";
import { ratesFor } from "./rooms";
import { assertStayWindow, expireStaleHolds } from "./availability";
import { audit, SYSTEM_ACTOR, type AuditActor } from "./audit";
import { cancelScheduled, logActivity } from "./activity";
import { formatINR } from "@/lib/money";

export const guestSchema = z.object({
  fullName: z.string().trim().min(2, "Please enter your full name").max(120),
  email: z.string().trim().toLowerCase().email("Please enter a valid email").max(200),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9 ()-]{8,20}$/, "Please enter a valid phone number"),
  city: z.string().trim().max(80).optional().default(""),
  preferredLanguage: z.enum(["en", "ta"]).default("en"),
});

export const createBookingSchema = z
  .object({
    roomSlug: z.string().min(1).max(80),
    checkIn: z.string().refine(isIsoDate, "Invalid check-in date"),
    checkOut: z.string().refine(isIsoDate, "Invalid check-out date"),
    adults: z.number().int().min(1).max(20),
    children: z.number().int().min(0).max(20).default(0),
    guest: guestSchema,
    additionalGuests: z.array(z.object({ fullName: z.string().trim().min(1).max(120), ageGroup: z.enum(["adult", "child"]) })).max(10).default([]),
    specialRequests: z.string().trim().max(1000).default(""),
    couponCode: z.string().trim().toUpperCase().max(40).optional(),
    acceptPolicies: z.literal(true, { message: "Please accept the booking and cancellation policies" }),
  })
  .refine((v) => v.checkOut > v.checkIn, { message: "Check-out must be after check-in", path: ["checkOut"] });

export type CreateBookingInput = z.infer<typeof createBookingSchema>;

export interface BookingRow {
  id: string;
  reference: string;
  guest_id: string;
  room_id: string;
  unit_id: string | null;
  check_in: string;
  check_out: string;
  nights: number;
  adults: number;
  children: number;
  status: BookingStatus;
  payment_status: string;
  payment_mode: PaymentMode;
  subtotal_paise: number;
  discount_paise: number;
  tax_paise: number;
  total_paise: number;
  amount_due_now_paise: number;
  amount_paid_paise: number;
  amount_refunded_paise: number;
  price_breakdown: Quote;
  special_requests: string;
  source: string;
  hold_expires_at: Date | null;
  access_token_hash: string | null;
  created_at: Date;
  is_demo: boolean;
  purpose: string;
  advance_mode: AdvanceMode;
  advance_value: number;
  internal_note: string;
}

export interface CreatedBooking {
  booking: BookingRow;
  accessToken: string;
}

interface AllocateArgs {
  roomSlug: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  guest: { fullName: string; email: string | null; phone: string | null; city?: string; preferredLanguage: "en" | "ta" };
  additionalGuests: { fullName: string; ageGroup: "adult" | "child" }[];
  specialRequests: string;
  couponCode?: string;
  source: BookingSource;
  paymentMode: PaymentMode;
  initialStatus: "pending_payment" | "requested" | "confirmed";
  holdMinutes: number | null;
  policiesAccepted: boolean;
  actor: AuditActor;
  allowUnpublished?: boolean;
  /** False for a staff enquiry: the dates stay open until the guest pays. */
  holdInventory?: boolean;
  guestId?: string;
  adClick?: AdClick;
  purpose?: string;
  advance?: { mode: AdvanceMode; value: number };
  now: Date;
}

const MAX_ALLOCATION_ATTEMPTS = 3;

export async function allocate(args: AllocateArgs): Promise<CreatedBooking> {
  const settings = await getSettings();
  assertStayWindow(settings, args.checkIn, args.checkOut, args.now);
  const database = await db();

  for (let attempt = 1; ; attempt++) {
    try {
      return await database.transaction(async (tx) => {
        await expireStaleHolds(tx);

        const room = (
          await tx.query<{
            id: string; status: string; base_price_paise: number; extra_guest_price_paise: number;
            base_occupancy: number; max_adults: number; max_children: number; max_occupancy: number;
            weekend_price_paise: number | null; min_nights: number;
          }>(`select * from rooms where slug = $1 and deleted_at is null`, [args.roomSlug])
        )[0];
        if (!room || (room.status !== "published" && !args.allowUnpublished)) throw notFound("Room");

        let coupon = null;
        if (args.couponCode) {
          coupon = (await tx.query<never>(`select * from coupons where code = $1 for update`, [args.couponCode]))[0] ?? null;
          if (!coupon) throw new AppError("coupon_invalid", "This code is not valid.");
        }

        const rates = await ratesFor(room.id, args.checkIn, args.checkOut, tx);
        let qt: Quote;
        try {
          qt = quote({
            room, rates, checkIn: args.checkIn, checkOut: args.checkOut, adults: args.adults, children: args.children,
            settings: { ...pricingSettings(settings), paymentMode: args.paymentMode }, coupon, today: todayIST(args.now), ignoreMinNights: args.allowUnpublished,
          });
        } catch (e) {
          if (e instanceof PricingError) throw new AppError(e.detail.code, e.message);
          throw e;
        }

        // Lock a free unit. The exclusion constraint on room_inventory is the
        // final guarantee; the row lock just keeps concurrent attempts orderly.
        const holds = args.holdInventory !== false;
        const unit = !holds ? { id: null } : (
          await tx.query<{ id: string }>(
            `select u.id from physical_room_units u
              where u.room_id = $1 and u.status = 'active'
                and not exists (select 1 from room_inventory i where i.unit_id = u.id and i.active
                                  and i.stay && daterange($2::date, $3::date, '[)'))
              order by u.code
              limit 1
              for update of u`,
            [room.id, args.checkIn, args.checkOut],
          )
        )[0];
        if (!unit) throw conflict("not_available", "Sorry — this room is no longer available for these dates.");

        const guestId = await upsertGuest(tx, args.guest, args.guestId);
        const token = randomToken();
        const reference = await uniqueReference(tx);
        const dueNow = qt.due_now_paise;
        const status: BookingStatus = args.initialStatus === "pending_payment" && dueNow === 0 ? "confirmed" : args.initialStatus;
        const holdUntil = status === "pending_payment" && args.holdMinutes ? new Date(args.now.getTime() + args.holdMinutes * 60_000) : null;

        const booking = (
          await tx.query<BookingRow>(
            `insert into bookings (reference, guest_id, room_id, unit_id, check_in, check_out, nights, adults, children,
                status, payment_status, payment_mode, subtotal_paise, discount_paise, tax_paise, total_paise,
                amount_due_now_paise, price_breakdown, coupon_id, special_requests, source, access_token_hash,
                hold_expires_at, policies_accepted_at, created_by, purpose, advance_mode, advance_value, ad_click)
             values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'unpaid',$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28)
             returning *`,
            [
              reference, guestId, room.id, unit.id, args.checkIn, args.checkOut, qt.nights, args.adults, args.children,
              status, args.paymentMode, qt.subtotal_paise, qt.discount_paise, qt.tax_paise, qt.total_paise, dueNow,
              JSON.stringify(qt), coupon ? (coupon as { id: string }).id : null, args.specialRequests, args.source,
              sha256(token), holdUntil, args.policiesAccepted ? args.now : null, args.actor.id,
              args.purpose ?? "", args.advance?.mode ?? "pct", args.advance?.value ?? settings.payment.advance_percent,
              args.adClick ? JSON.stringify(args.adClick) : null,
            ],
          )
        )[0];

        if (holds) await tx.query(
          `insert into room_inventory (unit_id, room_id, stay, kind, booking_id, hold_expires_at)
           values ($1, $2, daterange($3::date, $4::date, '[)'), $5, $6, $7)`,
          [unit.id, room.id, args.checkIn, args.checkOut, holdUntil ? "hold" : "booking", booking.id, holdUntil],
        );

        const names = [{ fullName: args.guest.fullName, ageGroup: "adult" as const }, ...args.additionalGuests];
        for (const n of names) {
          await tx.query(`insert into booking_guests (booking_id, full_name, age_group) values ($1,$2,$3)`, [booking.id, n.fullName, n.ageGroup]);
        }
        if (coupon && qt.discount_paise > 0) {
          await tx.query(`update coupons set used_count = used_count + 1 where id = $1`, [(coupon as { id: string }).id]);
        }
        await tx.query(
          `insert into booking_status_history (booking_id, from_status, to_status, changed_by, note) values ($1, null, $2, $3, $4)`,
          [booking.id, status, args.actor.id, `Created via ${args.source}`],
        );
        await audit(args.actor, "booking.create", "booking", booking.id, { after: { reference, status, total: qt.total_paise } }, tx);
        return { booking, accessToken: token };
      });
    } catch (e) {
      if ((isExclusionViolation(e) || isUniqueViolation(e)) && attempt < MAX_ALLOCATION_ATTEMPTS) continue;
      if (isExclusionViolation(e)) throw conflict("not_available", "Sorry — this room was just booked by someone else for these dates.");
      throw e;
    }
  }
}

/** Finds the guest by the chosen record, then email, then mobile number; otherwise adds them. */
export async function upsertGuest(tx: Queryable, g: AllocateArgs["guest"], guestId?: string): Promise<string> {
  const key = phoneKey(g.phone);
  const [known] = await tx.query<{ id: string; by_email: boolean }>(
    `select id, (email is not null and lower(email) = lower($2::text)) as by_email from guests
      where id = $1::uuid
         or ($2::text is not null and lower(email) = lower($2::text))
         -- A shared number is not proof of identity: only match it when the emails don't disagree.
         or ($3::text <> '' and phone_key = $3::text and (email is null or $2::text is null))
      order by (id = $1::uuid) desc nulls last, by_email desc, created_at limit 1`,
    [guestId ?? null, g.email, key.length === 10 ? key : ""],
  );
  if (known) {
    await tx.query(
      `update guests set full_name = $2, phone = coalesce(nullif($3, ''), phone), city = coalesce(nullif($4, ''), city), preferred_language = $5,
              email = case when $6::text is null or exists (select 1 from guests o where o.id <> $1 and lower(o.email) = lower($6::text)) then email else $6 end
        where id = $1`,
      [known.id, g.fullName, g.phone ?? "", g.city ?? "", g.preferredLanguage, g.email],
    );
    return known.id;
  }
  if (g.email) {
    const [row] = await tx.query<{ id: string }>(
      `insert into guests (full_name, email, phone, city, preferred_language)
       values ($1, $2, $3, $4, $5)
       on conflict (lower(email)) where email is not null
       do update set full_name = excluded.full_name, phone = coalesce(excluded.phone, guests.phone),
                     city = coalesce(nullif(excluded.city, ''), guests.city), preferred_language = excluded.preferred_language
       returning id`,
      [g.fullName, g.email, g.phone, g.city ?? null, g.preferredLanguage],
    );
    return row.id;
  }
  const [row] = await tx.query<{ id: string }>(
    `insert into guests (full_name, phone, city, preferred_language) values ($1,$2,$3,$4) returning id`,
    [g.fullName, g.phone, g.city ?? null, g.preferredLanguage],
  );
  return row.id;
}

async function uniqueReference(tx: Queryable): Promise<string> {
  for (let i = 0; i < 5; i++) {
    const ref = bookingReference();
    const [exists] = await tx.query(`select 1 from bookings where reference = $1`, [ref]);
    if (!exists) return ref;
  }
  throw new Error("Could not generate a unique booking reference");
}

/** Guest-facing booking creation from the website. Prices and payment rules come from the server only. */
/** `request` sends it as an enquiry with nothing to pay yet: the room is held until the team replies. */
export async function createWebsiteBooking(input: CreateBookingInput, now = new Date(), opts: { request?: boolean; ad?: AdClick } = {}): Promise<CreatedBooking> {
  const settings = await getSettings();
  const mode = opts.request ? "pay_at_property" : settings.payment.mode;
  return allocate({
    roomSlug: input.roomSlug,
    checkIn: input.checkIn,
    checkOut: input.checkOut,
    adults: input.adults,
    children: input.children,
    guest: { ...input.guest, email: input.guest.email, phone: input.guest.phone },
    additionalGuests: input.additionalGuests,
    specialRequests: input.specialRequests,
    couponCode: input.couponCode || undefined,
    source: opts.ad ? adSource(opts.ad) ?? (opts.request ? "website_enquiry" : "website") : opts.request ? "website_enquiry" : "website",
    adClick: opts.ad,
    paymentMode: mode,
    initialStatus: mode === "pay_at_property" ? "requested" : "pending_payment",
    holdMinutes: settings.booking.hold_minutes,
    policiesAccepted: true,
    actor: { ...SYSTEM_ACTOR, email: `guest:${input.guest.email}` },
    now,
  });
}

export const adminBookingSchema = z
  .object({
    roomSlug: z.string().min(1),
    checkIn: z.string().refine(isIsoDate),
    checkOut: z.string().refine(isIsoDate),
    adults: z.coerce.number().int().min(1).max(20),
    children: z.coerce.number().int().min(0).max(20).default(0),
    fullName: z.string().trim().min(2).max(120),
    email: z.string().trim().toLowerCase().email().optional().or(z.literal("").transform(() => undefined)),
    phone: z.string().trim().max(20).optional().or(z.literal("").transform(() => undefined)),
    source: z.enum(["admin", "walk_in", "phone", "whatsapp"]).default("admin"),
    specialRequests: z.string().max(1000).default(""),
    status: z.enum(["requested", "confirmed"]).default("confirmed"),
  })
  .refine((v) => v.checkOut > v.checkIn, { message: "Check-out must be after check-in", path: ["checkOut"] });

/** Manual / walk-in reservation by staff. Same allocation guarantees as the website. */
export async function createAdminBooking(input: z.infer<typeof adminBookingSchema>, actor: AuditActor, now = new Date()) {
  return allocate({
    roomSlug: input.roomSlug,
    checkIn: input.checkIn,
    checkOut: input.checkOut,
    adults: input.adults,
    children: input.children,
    guest: { fullName: input.fullName, email: input.email ?? null, phone: input.phone ?? null, preferredLanguage: "en" },
    additionalGuests: [],
    specialRequests: input.specialRequests,
    source: input.source,
    paymentMode: "manual",
    initialStatus: input.status,
    holdMinutes: null,
    policiesAccepted: false,
    actor,
    allowUnpublished: true,
    now,
  });
}

// ---------------------------------------------------------------------------
// Access control for guests
// ---------------------------------------------------------------------------

export async function getBookingByReference(reference: string): Promise<BookingRow | null> {
  return q1<BookingRow>(`select * from bookings where reference = $1`, [reference.toUpperCase()]);
}

/**
 * Stateless manage-booking token used in emails and messages: an HMAC of the
 * booking id under SESSION_SECRET. Unguessable; revoked by rotating the secret.
 */
export function signedBookingToken(bookingId: string): string {
  return "s1." + hmacSha256Hex(sessionSecret(), `booking:${bookingId}`).slice(0, 40);
}

export function tokenMatches(b: BookingRow, token: string): boolean {
  if (!token) return false;
  if (token.startsWith("s1.")) return safeEqual(signedBookingToken(b.id), token);
  return Boolean(b.access_token_hash) && safeEqual(b.access_token_hash!, sha256(token));
}

/** Returns the booking only if the access token matches. Same error for wrong ref or wrong token. */
export async function getBookingForGuest(reference: string, token: string): Promise<BookingRow> {
  const b = await getBookingByReference(reference);
  if (!b || !tokenMatches(b, token)) {
    throw new AppError("not_found", "Booking not found or link is invalid.", 404);
  }
  return b;
}

export interface BookingDetails extends BookingRow {
  guest_name: string;
  guest_email: string | null;
  guest_phone: string | null;
  guest_language: string;
  room_name_en: string;
  room_name_ta: string;
  room_slug: string;
  unit_code: string | null;
}

export async function getBookingDetails(id: string): Promise<BookingDetails | null> {
  return q1<BookingDetails>(
    `select b.*, g.full_name as guest_name, g.email as guest_email, g.phone as guest_phone, g.preferred_language as guest_language,
            r.name_en as room_name_en, r.name_ta as room_name_ta, r.slug as room_slug, u.code as unit_code
       from bookings b
       join guests g on g.id = b.guest_id
       join rooms r on r.id = b.room_id
       left join physical_room_units u on u.id = b.unit_id
      where b.id = $1`,
    [id],
  );
}

/** Rotates the guest access token (e.g. after OTP lookup) and returns the new token. */
export async function issueAccessToken(bookingId: string): Promise<string> {
  const token = randomToken();
  await q(`update bookings set access_token_hash = $2 where id = $1`, [bookingId, sha256(token)]);
  return token;
}

// ---------------------------------------------------------------------------
// Payment application
// ---------------------------------------------------------------------------

export type ApplyPaymentResult =
  | { outcome: "confirmed" | "already_applied" | "recorded"; bookingId: string }
  | { outcome: "needs_refund"; bookingId: string; reason: string };

/**
 * Applies a captured payment to its booking, exactly once. Safe to call from
 * both the client verify endpoint and the webhook, in any order.
 */
export async function applyCapturedPayment(
  tx: Queryable,
  paymentId: string,
  providerPaymentId: string | null,
  method: string | null,
  actor: AuditActor,
): Promise<ApplyPaymentResult> {
  const [p] = await tx.query<{ id: string; booking_id: string; amount_paise: number; status: string }>(
    `select id, booking_id, amount_paise, status from payments where id = $1 for update`,
    [paymentId],
  );
  if (!p) throw notFound("Payment");
  if (p.status === "captured" || p.status === "refunded" || p.status === "partially_refunded") {
    return { outcome: "already_applied", bookingId: p.booking_id };
  }
  const [b] = await tx.query<BookingRow>(`select * from bookings where id = $1 for update`, [p.booking_id]);

  await tx.query(
    `update payments set status = 'captured', provider_payment_id = coalesce($2, provider_payment_id), method = coalesce($3, method), captured_at = now()
      where id = $1`,
    [p.id, providerPaymentId, method],
  );
  await tx.query(
    `update payment_links set status = 'paid', paid_at = now(), payment_id = $2 where booking_id = $1 and status = 'open' and amount_paise <= $3`,
    [b.id, p.id, p.amount_paise],
  );
  const paid = b.amount_paid_paise + p.amount_paise;
  const how = providerPaymentId ? "Razorpay" : (MANUAL_METHODS[method as ManualMethod] ?? method ?? "recorded by staff");
  await logActivity(tx, b.id, { channel: "payment", kind: "received", body: `${formatINR(p.amount_paise)} received · ${how}`, status: "done", by: actor.id });
  if (paid - b.amount_refunded_paise >= b.total_paise) await cancelScheduled(tx, b.id);
  await tx.query(`update bookings set amount_paid_paise = $2, payment_status = $3 where id = $1`, [
    b.id, paid, derivePaymentStatus(b.total_paise, paid, b.amount_refunded_paise),
  ]);

  if (b.status === "pending_payment") {
    // Convert the hold into a firm booking.
    const converted = await tx.query(
      `update room_inventory set kind = 'booking', hold_expires_at = null
        where booking_id = $1 and active and kind = 'hold' returning id`,
      [b.id],
    );
    if (converted.length === 0) throw new Error(`Booking ${b.reference} has no active hold`);
    await setStatus(tx, b, "confirmed", actor, "Payment received");
    return { outcome: "confirmed", bookingId: b.id };
  }

  if (b.status === "requested") {
    // An enquiry becomes firm the moment money arrives, if the nights are still free.
    try {
      await holdNights(tx, b, "booking", null);
      await setStatus(tx, b, "confirmed", actor, "Payment received");
      return { outcome: "confirmed", bookingId: b.id };
    } catch (e) {
      // Staff see the clash and nothing is recorded; an online payment has already been taken and must be refunded.
      if (!(e instanceof AppError) || e.code !== "not_available" || actor.id) throw e;
      await audit(actor, "payment.needs_refund", "booking", b.id, { after: { reason: "paid enquiry, room taken", payment: p.id } }, tx);
      return { outcome: "needs_refund", bookingId: b.id, reason: "Payment arrived but the room was taken in the meantime." };
    }
  }

  if (b.status === "expired") {
    // Hold ran out before payment arrived. Re-acquire the same nights if still free.
    try {
      await holdNights(tx, b, "booking", null);
      await tx.query(`update bookings set status = 'confirmed' where id = $1`, [b.id]);
      await tx.query(
        `insert into booking_status_history (booking_id, from_status, to_status, changed_by, note) values ($1,'expired','confirmed',$2,'Late payment; room still free')`,
        [b.id, actor.id],
      );
      return { outcome: "confirmed", bookingId: b.id };
    } catch (e) {
      if (!(e instanceof AppError) || e.code !== "not_available") throw e;
      await audit(actor, "payment.needs_refund", "booking", b.id, { after: { reason: "late payment, room taken", payment: p.id } }, tx);
      return { outcome: "needs_refund", bookingId: b.id, reason: "Payment arrived after the hold expired and the room was taken." };
    }
  }

  if (b.status === "cancelled" || b.status === "no_show") {
    await audit(actor, "payment.needs_refund", "booking", b.id, { after: { reason: `payment on ${b.status} booking`, payment: p.id } }, tx);
    return { outcome: "needs_refund", bookingId: b.id, reason: `Payment received for a ${b.status} booking.` };
  }
  return { outcome: "recorded", bookingId: b.id };
}

/**
 * Makes sure a booking occupies its nights: changes the row it already has, or takes a free unit.
 * Throws "not_available", naming the booking in the way, when there is none.
 */
export async function holdNights(tx: Queryable, b: BookingRow, kind: "hold" | "booking", until: Date | null): Promise<void> {
  const [held] = await tx.query<{ id: string }>(
    `update room_inventory set kind = $2, hold_expires_at = $3 where booking_id = $1 and active returning id`,
    [b.id, kind, until],
  );
  if (held) return;
  await expireStaleHolds(tx);
  const [unit] = await tx.query<{ id: string }>(
    `select u.id from physical_room_units u
      where u.room_id = $1 and u.status = 'active'
        and not exists (select 1 from room_inventory i where i.unit_id = u.id and i.active and i.stay && daterange($2::date, $3::date, '[)'))
      order by (u.id = $4) desc nulls last, u.code limit 1 for update of u`,
    [b.room_id, b.check_in, b.check_out, b.unit_id],
  );
  if (unit) {
    await tx.query("savepoint hold_nights");
    try {
      await tx.query(
        `insert into room_inventory (unit_id, room_id, stay, kind, booking_id, hold_expires_at)
         values ($1, $2, daterange($3::date, $4::date, '[)'), $5, $6, $7)`,
        [unit.id, b.room_id, b.check_in, b.check_out, kind, b.id, until],
      );
      await tx.query("release savepoint hold_nights");
      await tx.query("update bookings set unit_id = $2 where id = $1", [b.id, unit.id]);
      return;
    } catch (e) {
      if (!isExclusionViolation(e)) throw e;
      await tx.query("rollback to savepoint hold_nights");
    }
  }
  const [other] = await tx.query<{ reference: string }>(
    `select o.reference from room_inventory i join bookings o on o.id = i.booking_id
      where i.room_id = $1 and i.active and i.stay && daterange($2::date, $3::date, '[)') limit 1`,
    [b.room_id, b.check_in, b.check_out],
  );
  throw conflict("not_available", other ? `These dates are already held by ${other.reference}.` : "These dates are blocked on the calendar.");
}

export async function setStatus(tx: Queryable, b: Pick<BookingRow, "id" | "status">, to: BookingStatus, actor: AuditActor, note = "") {
  if (to === "confirmed" && b.status === "requested") await holdNights(tx, b as BookingRow, "booking", null);
  if (!canTransition(b.status, to)) throw new AppError("invalid_transition", `Cannot change a ${b.status} booking to ${to}.`, 409);
  const extra =
    to === "checked_in" ? ", checked_in_at = now()" : to === "checked_out" ? ", checked_out_at = now()" : to === "cancelled" ? ", cancelled_at = now()" : "";
  await tx.query(`update bookings set status = $2, hold_expires_at = case when $2 = 'pending_payment' then hold_expires_at else null end ${extra} where id = $1`, [b.id, to]);
  if (releasesInventory(to)) {
    await tx.query(`update room_inventory set active = false, released_at = now() where booking_id = $1 and active`, [b.id]);
  }
  await tx.query(
    `insert into booking_status_history (booking_id, from_status, to_status, changed_by, note) values ($1,$2,$3,$4,$5)`,
    [b.id, b.status, to, actor.id, note],
  );
  await audit(actor, `booking.${to}`, "booking", b.id, { before: { status: b.status }, after: { status: to, note } }, tx);
}

/** Staff status change (check-in, check-out, no-show, confirm a request). */
/**
 * Date rules for front-desk transitions (IST): a guest can be checked in only from the
 * check-in date until the day before check-out, and marked a no-show only once the
 * check-in date has arrived. Returns an error message, or null when allowed.
 */
export function frontDeskDateError(b: { check_in: string; check_out: string }, to: BookingStatus, today: string): string | null {
  if (to === "checked_in" && (today < b.check_in || today >= b.check_out)) return `Check-in is possible from ${b.check_in} until the day before check-out.`;
  if (to === "no_show" && today < b.check_in) return "A no-show can only be recorded once the check-in date has arrived.";
  return null;
}

export async function changeBookingStatus(bookingId: string, to: BookingStatus, actor: AuditActor, note = ""): Promise<void> {
  if (to === "cancelled") throw new AppError("use_cancel", "Use the cancellation action to cancel bookings.");
  await (await db()).transaction(async (tx) => {
    const [b] = await tx.query<BookingRow>(`select * from bookings where id = $1 for update`, [bookingId]);
    if (!b) throw notFound("Booking");
    const dateError = frontDeskDateError(b, to, todayIST());
    if (dateError) throw new AppError("outside_stay_dates", dateError, 409);
    await setStatus(tx, b, to, actor, note);
    if (to === "checked_out" && b.unit_id) {
      await tx.query(
        `insert into housekeeping_tasks (unit_id, booking_id, kind, due_on, notes) values ($1, $2, 'turnover', $3, 'Auto-created at check-out')`,
        [b.unit_id, b.id, todayIST()],
      );
    }
  });
}

/** Cancels a booking, releases inventory and reports the refund owed under the policy. */
export async function cancelBooking(
  bookingId: string,
  reason: string,
  actor: AuditActor,
  now = new Date(),
): Promise<{ refundable_paise: number; within_free_window: boolean }> {
  const settings = await getSettings();
  return (await db()).transaction(async (tx) => {
    const [b] = await tx.query<BookingRow>(`select * from bookings where id = $1 for update`, [bookingId]);
    if (!b) throw notFound("Booking");
    const terms = cancellationRefund(b, cancellationTerms(settings), now);
    await setStatus(tx, b, "cancelled", actor, reason);
    await tx.query(`update bookings set cancellation_reason = $2 where id = $1`, [b.id, reason]);
    return { refundable_paise: terms.refundable_paise, within_free_window: terms.within_free_window };
  });
}

/** A guest may cancel online until the check-in time, while the booking is still upcoming. */
export function guestCanCancel(b: Pick<BookingRow, "status" | "check_in">, settings: Settings, now = new Date()): boolean {
  if (!["pending_payment", "requested", "confirmed"].includes(b.status)) return false;
  return now < istInstant(b.check_in, settings.booking.check_in_time);
}

export async function expireHoldsNow(): Promise<number> {
  return (await db()).transaction((tx) => expireStaleHolds(tx));
}
