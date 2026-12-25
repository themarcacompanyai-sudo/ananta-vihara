import { z } from "zod";
import { db, q, q1 } from "../db";
import { env, integrations } from "../env";
import { AppError, notFound } from "../errors";
import { razorpay, verifyCheckoutSignature, verifyWebhookSignature } from "../payments/razorpay";
import { derivePaymentStatus } from "@/lib/domain/booking-status";
import { applyCapturedPayment, getBookingForGuest, type ApplyPaymentResult, type BookingRow } from "./bookings";
import { audit, SYSTEM_ACTOR, type AuditActor } from "./audit";
import { onBookingConfirmed, onPaymentRecorded } from "./post-booking";

export interface CheckoutOrder {
  keyId: string;
  orderId: string;
  amountPaise: number;
  currency: "INR";
  reference: string;
  prefill: { name: string; email: string | null; contact: string | null };
}

/** Creates (or reuses) the Razorpay order for a booking's amount due now. */
export async function createCheckoutOrder(reference: string, token: string): Promise<CheckoutOrder> {
  const booking = await getBookingForGuest(reference, token);
  // A link staff sent (advance, balance or another amount) decides what is payable; otherwise it is the checkout's amount.
  const link = await q1<{ purpose: string; amount_paise: number }>(
    `select purpose, amount_paise from payment_links where booking_id = $1 and status = 'open' and (expires_at is null or expires_at > now())`,
    [booking.id],
  );
  if (booking.status !== "pending_payment" && !(link && ["confirmed", "checked_in", "checked_out"].includes(booking.status))) {
    throw new AppError("not_payable", "This booking does not need an online payment.", 409);
  }
  const amountPaise = link?.amount_paise ?? booking.amount_due_now_paise;
  if (booking.hold_expires_at && new Date(booking.hold_expires_at) < new Date()) {
    throw new AppError("hold_expired", "Your reservation hold has expired. Please search again.", 409);
  }
  if (!integrations.razorpay()) {
    throw new AppError("payments_not_configured", "Online payment is not available yet. Your room is held — please contact us to complete the booking.", 503);
  }
  const guest = await q1<{ full_name: string; email: string | null; phone: string | null }>(
    `select full_name, email, phone from guests where id = $1`,
    [booking.guest_id],
  );

  const existing = await q1<{ provider_order_id: string; amount_paise: number }>(
    `select provider_order_id, amount_paise from payments
      where booking_id = $1 and provider = 'razorpay' and status = 'created' and amount_paise = $2
        and created_at > now() - interval '1 hour'
      order by created_at desc limit 1`,
    [booking.id, amountPaise],
  );
  let orderId = existing?.provider_order_id;
  if (!orderId) {
    const order = await razorpay.createOrder(amountPaise, booking.reference, {
      booking_reference: booking.reference,
      booking_id: booking.id,
    });
    orderId = order.id;
    await q(
      `insert into payments (booking_id, provider, purpose, status, amount_paise, provider_order_id, raw)
       values ($1, 'razorpay', $2, 'created', $3, $4, $5)`,
      [booking.id, link?.purpose ?? (booking.payment_mode === "online_full" ? "full" : "advance"), amountPaise, order.id, JSON.stringify(order)],
    );
  }
  return {
    keyId: env().RAZORPAY_KEY_ID!,
    orderId,
    amountPaise,
    currency: "INR",
    reference: booking.reference,
    prefill: { name: guest?.full_name ?? "", email: guest?.email ?? null, contact: guest?.phone ?? null },
  };
}

export const verifyPaymentSchema = z.object({
  razorpay_order_id: z.string().min(1).max(64),
  razorpay_payment_id: z.string().min(1).max(64),
  razorpay_signature: z.string().min(1).max(256),
});

/**
 * Client-side callback after checkout. Signature is verified, then the payment
 * is re-fetched from Razorpay so the amount and status come from the provider,
 * never from the browser.
 */
export async function verifyCheckoutPayment(input: z.infer<typeof verifyPaymentSchema>): Promise<ApplyPaymentResult & { reference: string }> {
  if (!verifyCheckoutSignature(input.razorpay_order_id, input.razorpay_payment_id, input.razorpay_signature)) {
    await audit(SYSTEM_ACTOR, "payment.signature_invalid", "payment", input.razorpay_order_id);
    throw new AppError("invalid_signature", "Payment could not be verified.", 400);
  }
  const remote = await razorpay.fetchPayment(input.razorpay_payment_id);
  return settleProviderPayment(input.razorpay_order_id, remote.id, remote.amount, remote.status, remote.method, remote.error_description ?? null);
}

/** Shared by verify + webhook. Idempotent. */
export async function settleProviderPayment(
  orderId: string,
  providerPaymentId: string,
  amountPaise: number,
  status: string,
  method: string | null,
  errorDescription: string | null,
): Promise<ApplyPaymentResult & { reference: string }> {
  const payment = await q1<{ id: string; booking_id: string; amount_paise: number; reference: string }>(
    `select p.id, p.booking_id, p.amount_paise, b.reference from payments p join bookings b on b.id = p.booking_id
      where p.provider = 'razorpay' and p.provider_order_id = $1`,
    [orderId],
  );
  if (!payment) throw notFound("Payment order");

  if (status === "failed") {
    await q(
      `update payments set status = 'failed', provider_payment_id = coalesce(provider_payment_id, $2), failure_reason = $3, method = $4
        where id = $1 and status in ('created','authorized','failed')`,
      [payment.id, providerPaymentId, errorDescription, method],
    );
    await q(`insert into analytics_events (event_type, booking_id) values ('payment_failed', $1)`, [payment.booking_id]);
    return { outcome: "recorded", bookingId: payment.booking_id, reference: payment.reference };
  }
  if (status !== "captured" && status !== "authorized") {
    return { outcome: "recorded", bookingId: payment.booking_id, reference: payment.reference };
  }
  if (amountPaise !== payment.amount_paise) {
    await audit(SYSTEM_ACTOR, "payment.amount_mismatch", "payment", payment.id, { after: { expected: payment.amount_paise, got: amountPaise } });
    throw new AppError("amount_mismatch", "Payment amount does not match the booking. Our team has been alerted.", 409);
  }
  if (status === "authorized") {
    // Orders are created with auto-capture; capture explicitly if the account is set to manual capture.
    await razorpay.capture(providerPaymentId, amountPaise);
  }

  const result = await (await db()).transaction((tx) => applyCapturedPayment(tx, payment.id, providerPaymentId, method, SYSTEM_ACTOR));
  if (result.outcome === "confirmed") {
    await q(`insert into analytics_events (event_type, booking_id) values ('payment_succeeded', $1)`, [payment.booking_id]);
    await onBookingConfirmed(payment.booking_id);
  } else if (result.outcome === "recorded") {
    await onPaymentRecorded(payment.booking_id);
  }
  return { ...result, reference: payment.reference };
}

// ---------------------------------------------------------------------------
// Webhooks
// ---------------------------------------------------------------------------

interface RazorpayWebhook {
  event: string;
  payload: {
    payment?: { entity: { id: string; order_id: string; amount: number; status: string; method: string; error_description?: string | null } };
    refund?: { entity: { id: string; payment_id: string; amount: number; status: string } };
  };
}

export async function handleRazorpayWebhook(rawBody: string, signature: string | null, eventId: string | null): Promise<{ status: number; body: string }> {
  if (!integrations.razorpayWebhook()) return { status: 503, body: "webhooks not configured" };
  const valid = Boolean(signature) && verifyWebhookSignature(rawBody, signature!);
  let parsed: RazorpayWebhook;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return { status: 400, body: "invalid json" };
  }
  const id = eventId ?? `${parsed.event}:${parsed.payload.payment?.entity.id ?? parsed.payload.refund?.entity.id ?? "unknown"}`;

  const inserted = await q<{ id: string }>(
    `insert into webhook_events (provider, event_id, event_type, payload, signature_valid)
     values ('razorpay', $1, $2, $3, $4)
     on conflict (provider, event_id) do nothing returning id`,
    [id, parsed.event ?? "unknown", rawBody, valid],
  );
  if (!valid) return { status: 401, body: "invalid signature" };
  if (inserted.length === 0) {
    const prior = await q1<{ processed_at: Date | null }>(`select processed_at from webhook_events where provider='razorpay' and event_id=$1`, [id]);
    if (prior?.processed_at) return { status: 200, body: "duplicate" };
  }

  try {
    const p = parsed.payload.payment?.entity;
    if ((parsed.event === "payment.captured" || parsed.event === "order.paid" || parsed.event === "payment.authorized") && p) {
      await settleProviderPayment(p.order_id, p.id, p.amount, parsed.event === "payment.authorized" ? "authorized" : "captured", p.method, null);
    } else if (parsed.event === "payment.failed" && p) {
      await settleProviderPayment(p.order_id, p.id, p.amount, "failed", p.method, p.error_description ?? null);
    } else if (parsed.event.startsWith("refund.") && parsed.payload.refund) {
      const r = parsed.payload.refund.entity;
      await q(
        `update refunds set status = $2, processed_at = case when $2 = 'processed' then now() else processed_at end where provider_refund_id = $1`,
        [r.id, r.status === "processed" ? "processed" : r.status === "failed" ? "failed" : "pending"],
      );
    }
    await q(`update webhook_events set processed_at = now(), processing_error = null where provider='razorpay' and event_id=$1`, [id]);
    return { status: 200, body: "ok" };
  } catch (e) {
    await q(`update webhook_events set processing_error = $2 where provider='razorpay' and event_id=$1`, [id, String((e as Error).message).slice(0, 500)]);
    // Unknown orders are not retryable; other failures return 500 so Razorpay retries.
    return e instanceof AppError && e.status < 500 ? { status: 200, body: `ignored: ${e.code}` } : { status: 500, body: "processing failed" };
  }
}

// ---------------------------------------------------------------------------
// Staff-recorded payments and refunds
// ---------------------------------------------------------------------------

export const recordPaymentSchema = z.object({
  amountRupees: z.coerce.number().positive().max(10_000_000),
  provider: z.enum(["cash", "upi_manual", "bank_transfer", "card_terminal"]),
  purpose: z.enum(["advance", "balance", "full", "other"]).default("balance"),
  note: z.string().max(300).default(""),
});

export async function recordManualPayment(bookingId: string, input: z.infer<typeof recordPaymentSchema>, actor: AuditActor) {
  const amount = Math.round(input.amountRupees * 100);
  const result = await (await db()).transaction(async (tx) => {
    const [b] = await tx.query<BookingRow>(`select * from bookings where id = $1`, [bookingId]);
    if (!b) throw notFound("Booking");
    const [p] = await tx.query<{ id: string }>(
      `insert into payments (booking_id, provider, purpose, status, amount_paise, method, recorded_by, raw)
       values ($1, $2, $3, 'created', $4, $2, $5, $6) returning id`,
      [bookingId, input.provider, input.purpose, amount, actor.id, JSON.stringify({ note: input.note })],
    );
    const r = await applyCapturedPayment(tx, p.id, null, input.provider, actor);
    await audit(actor, "payment.record", "booking", bookingId, { after: { amount, provider: input.provider } }, tx);
    return r;
  });
  if (result.outcome === "confirmed") await onBookingConfirmed(bookingId);
  else if (result.outcome === "recorded") await onPaymentRecorded(bookingId);
  return result;
}

export const refundSchema = z.object({
  paymentId: z.string().uuid(),
  amountRupees: z.coerce.number().positive(),
  reason: z.string().trim().min(3).max(300),
});

export async function issueRefund(input: z.infer<typeof refundSchema>, actor: AuditActor) {
  const amount = Math.round(input.amountRupees * 100);
  const p = await q1<{ id: string; booking_id: string; provider: string; provider_payment_id: string | null; amount_paise: number; amount_refunded_paise: number; status: string }>(
    `select * from payments where id = $1`,
    [input.paymentId],
  );
  if (!p) throw notFound("Payment");
  if (!["captured", "partially_refunded"].includes(p.status)) throw new AppError("not_refundable", "Only captured payments can be refunded.");
  if (amount > p.amount_paise - p.amount_refunded_paise) throw new AppError("refund_too_large", "Refund exceeds the refundable amount.");

  let providerRefundId: string | null = null;
  let status: "pending" | "processed" | "manual" = "manual";
  if (p.provider === "razorpay") {
    if (!p.provider_payment_id) throw new AppError("missing_provider_id", "Payment has no Razorpay payment id.");
    const r = await razorpay.refund(p.provider_payment_id, amount, { payment: p.id, reason: input.reason });
    providerRefundId = r.id;
    status = r.status === "processed" ? "processed" : "pending";
  }

  await (await db()).transaction(async (tx) => {
    await tx.query(
      `insert into refunds (payment_id, booking_id, amount_paise, status, provider_refund_id, reason, created_by, processed_at)
       values ($1,$2,$3,$4,$5,$6,$7, case when $4 in ('processed','manual') then now() end)`,
      [p.id, p.booking_id, amount, status, providerRefundId, input.reason, actor.id],
    );
    const refunded = p.amount_refunded_paise + amount;
    await tx.query(`update payments set amount_refunded_paise = $2, status = $3 where id = $1`, [
      p.id, refunded, refunded >= p.amount_paise ? "refunded" : "partially_refunded",
    ]);
    const [b] = await tx.query<BookingRow>(`select * from bookings where id = $1 for update`, [p.booking_id]);
    const totalRefunded = b.amount_refunded_paise + amount;
    await tx.query(`update bookings set amount_refunded_paise = $2, payment_status = $3 where id = $1`, [
      b.id, totalRefunded, derivePaymentStatus(b.total_paise, b.amount_paid_paise, totalRefunded),
    ]);
    await audit(actor, "refund.issue", "payment", p.id, { after: { amount, status, providerRefundId } }, tx);
  });
  return { status, providerRefundId };
}
