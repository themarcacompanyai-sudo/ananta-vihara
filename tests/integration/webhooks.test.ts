import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/server/db";
import { createWebsiteBooking } from "@/server/services/bookings";
import { handleRazorpayWebhook } from "@/server/services/payments";
import { hmacSha256Hex } from "@/server/crypto";
import { bookingInput, freshDb } from "./helpers";

const SECRET = "whsec_test_123";
let db: Db;
beforeEach(async () => {
  vi.stubEnv("RAZORPAY_WEBHOOK_SECRET", SECRET);
  db = await freshDb();
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await db.close();
});

async function pendingBookingWithOrder() {
  const { booking } = await createWebsiteBooking(bookingInput());
  await db.query(`insert into payments (booking_id, provider, purpose, status, amount_paise, provider_order_id) values ($1,'razorpay','advance','created',$2,'order_T1')`, [booking.id, booking.amount_due_now_paise]);
  return booking;
}

function event(name: string, amount: number, status = "captured") {
  return JSON.stringify({ event: name, payload: { payment: { entity: { id: "pay_T1", order_id: "order_T1", amount, status, method: "upi", error_description: status === "failed" ? "Bank declined" : null } } } });
}

describe("Razorpay webhook", () => {
  it("rejects invalid signatures and does not confirm", async () => {
    const b = await pendingBookingWithOrder();
    const body = event("payment.captured", b.amount_due_now_paise);
    const res = await handleRazorpayWebhook(body, "bad", "evt_1");
    expect(res.status).toBe(401);
    const [row] = await db.query<{ status: string }>(`select status from bookings where id = $1`, [b.id]);
    expect(row.status).toBe("pending_payment");
  });

  it("confirms on payment.captured and is idempotent on redelivery", async () => {
    const b = await pendingBookingWithOrder();
    const body = event("payment.captured", b.amount_due_now_paise);
    const sig = hmacSha256Hex(SECRET, body);
    expect((await handleRazorpayWebhook(body, sig, "evt_2")).status).toBe(200);
    expect((await handleRazorpayWebhook(body, sig, "evt_2")).body).toBe("duplicate");
    // A different event id for the same payment (order.paid) must not double count.
    const body2 = event("order.paid", b.amount_due_now_paise);
    expect((await handleRazorpayWebhook(body2, hmacSha256Hex(SECRET, body2), "evt_3")).status).toBe(200);
    const [row] = await db.query<{ status: string; amount_paid_paise: number }>(`select status, amount_paid_paise from bookings where id = $1`, [b.id]);
    expect(row).toEqual(expect.objectContaining({ status: "confirmed", amount_paid_paise: b.amount_due_now_paise }));
    const inv = await db.query(`select * from invoices where booking_id = $1`, [b.id]);
    expect(inv).toHaveLength(1);
    const notes = await db.query<{ status: string }>(`select status from notifications where booking_id = $1`, [b.id]);
    expect(notes.map((n) => n.status)).toEqual(["not_configured"]);
  });

  it("records failed payments without confirming", async () => {
    const b = await pendingBookingWithOrder();
    const body = event("payment.failed", b.amount_due_now_paise, "failed");
    await handleRazorpayWebhook(body, hmacSha256Hex(SECRET, body), "evt_4");
    const [p] = await db.query<{ status: string; failure_reason: string }>(`select status, failure_reason from payments where provider_order_id='order_T1'`);
    expect(p).toEqual({ status: "failed", failure_reason: "Bank declined" });
    const [row] = await db.query<{ status: string }>(`select status from bookings where id = $1`, [b.id]);
    expect(row.status).toBe("pending_payment");
  });

  it("refuses to confirm when the amount does not match", async () => {
    const b = await pendingBookingWithOrder();
    const body = event("payment.captured", 100);
    const res = await handleRazorpayWebhook(body, hmacSha256Hex(SECRET, body), "evt_5");
    expect(res.status).toBe(200);
    expect(res.body).toMatch(/amount_mismatch/);
    const [row] = await db.query<{ status: string }>(`select status from bookings where id = $1`, [b.id]);
    expect(row.status).toBe("pending_payment");
  });
});
