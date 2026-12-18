import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/server/db";
import { applyCapturedPayment, cancelBooking, createWebsiteBooking, getBookingForGuest, createAdminBooking, changeBookingStatus } from "@/server/services/bookings";
import { searchAvailability, expireStaleHolds } from "@/server/services/availability";
import { SYSTEM_ACTOR } from "@/server/services/audit";
import { AppError } from "@/server/errors";
import { bookingInput, freshDb, inDays, setSetting } from "./helpers";

let db: Db;
beforeEach(async () => {
  db = await freshDb();
});
afterEach(async () => {
  await db.close();
});

async function addPayment(bookingId: string, amount: number, orderId = `order_${Math.random().toString(36).slice(2)}`) {
  const [p] = await db.query<{ id: string }>(
    `insert into payments (booking_id, provider, purpose, status, amount_paise, provider_order_id) values ($1,'razorpay','advance','created',$2,$3) returning id`,
    [bookingId, amount, orderId],
  );
  return { paymentId: p.id, orderId };
}

describe("availability search", () => {
  it("returns server-priced quotes from the database", async () => {
    const res = await searchAvailability({ checkIn: inDays(5), checkOut: inDays(7), adults: 2, children: 0 });
    const sac = res.results.find((r) => r.room.slug === "single-ac-room")!;
    expect(sac.available).toBe(true);
    expect(sac.quote!.total_paise).toBe(2 * 350000);
    expect(sac.quote!.due_now_paise).toBe(210000); // 30% advance setting
  });

  it("marks rooms over capacity as unavailable with a reason", async () => {
    const res = await searchAvailability({ checkIn: inDays(5), checkOut: inDays(6), adults: 4, children: 0 });
    const sac = res.results.find((r) => r.room.slug === "single-ac-room")!;
    expect(sac.available).toBe(false);
    expect(sac.reason).toMatch(/at most 2 adults/);
    expect(res.results.find((r) => r.room.slug === "villa")!.available).toBe(true);
  });

  it("rejects past dates", async () => {
    await expect(searchAvailability({ checkIn: inDays(-1), checkOut: inDays(1), adults: 1, children: 0 })).rejects.toThrow(/past/);
  });
});

describe("booking allocation", () => {
  it("creates a pending booking with a payment hold", async () => {
    const { booking, accessToken } = await createWebsiteBooking(bookingInput());
    expect(booking.status).toBe("pending_payment");
    expect(booking.reference).toMatch(/^AV-[A-Z2-9]{6}$/);
    expect(booking.total_paise).toBe(700000);
    expect(booking.amount_due_now_paise).toBe(210000);
    const inv = await db.query<{ kind: string; active: boolean }>(`select kind, active from room_inventory where booking_id = $1`, [booking.id]);
    expect(inv).toEqual([{ kind: "hold", active: true }]);
    await expect(getBookingForGuest(booking.reference, accessToken)).resolves.toMatchObject({ id: booking.id });
  });

  it("never exposes a booking without the right token", async () => {
    const { booking } = await createWebsiteBooking(bookingInput());
    await expect(getBookingForGuest(booking.reference, "wrong")).rejects.toMatchObject({ code: "not_found" });
    await expect(getBookingForGuest(booking.reference, "")).rejects.toMatchObject({ code: "not_found" });
  });

  it("prevents a second booking of the same unit for overlapping dates", async () => {
    await createWebsiteBooking(bookingInput({ checkIn: inDays(10), checkOut: inDays(13) }));
    await expect(createWebsiteBooking(bookingInput({ checkIn: inDays(12), checkOut: inDays(14), n: 2 }))).rejects.toMatchObject({ code: "not_available" });
  });

  it("allows back-to-back stays", async () => {
    await createWebsiteBooking(bookingInput({ checkIn: inDays(10), checkOut: inDays(12) }));
    await expect(createWebsiteBooking(bookingInput({ checkIn: inDays(12), checkOut: inDays(14), n: 2 }))).resolves.toBeTruthy();
  });

  it("allows only one of many concurrent attempts for the last unit", async () => {
    const attempts = await Promise.allSettled(
      Array.from({ length: 6 }, (_, i) => createWebsiteBooking(bookingInput({ n: i + 1 }))),
    );
    const ok = attempts.filter((a) => a.status === "fulfilled");
    const failed = attempts.filter((a) => a.status === "rejected") as PromiseRejectedResult[];
    expect(ok).toHaveLength(1);
    expect(failed.every((f) => (f.reason as AppError).code === "not_available")).toBe(true);
    const [{ n }] = await db.query<{ n: number }>(`select count(*)::int n from room_inventory where active`);
    expect(n).toBe(1);
  });

  it("enforces the overlap rule in the database itself", async () => {
    const { booking } = await createWebsiteBooking(bookingInput());
    await expect(
      db.query(
        `insert into room_inventory (unit_id, room_id, stay, kind, booking_id) values ($1, $2, daterange($3::date, $4::date), 'booking', $5)`,
        [booking.unit_id, booking.room_id, inDays(11), inDays(15), booking.id],
      ),
    ).rejects.toMatchObject({ code: "23P01" });
  });

  it("releases expired holds so the room can be booked again", async () => {
    const { booking } = await createWebsiteBooking(bookingInput());
    await db.query(`update bookings set hold_expires_at = now() - interval '1 minute' where id = $1`, [booking.id]);
    await db.query(`update room_inventory set hold_expires_at = now() - interval '1 minute' where booking_id = $1`, [booking.id]);
    const second = await createWebsiteBooking(bookingInput({ n: 2 }));
    expect(second.booking.status).toBe("pending_payment");
    const [old] = await db.query<{ status: string }>(`select status from bookings where id = $1`, [booking.id]);
    expect(old.status).toBe("expired");
  });

  it("creates a request without payment when the property collects payment on arrival", async () => {
    await setSetting(db, "payment", { mode: "pay_at_property" });
    const { booking } = await createWebsiteBooking(bookingInput());
    expect(booking.status).toBe("requested");
    expect(booking.amount_due_now_paise).toBe(0);
    const [inv] = await db.query<{ kind: string }>(`select kind from room_inventory where booking_id = $1`, [booking.id]);
    expect(inv.kind).toBe("booking");
  });

  it("charges the full amount in online_full mode", async () => {
    await setSetting(db, "payment", { mode: "online_full" });
    const { booking } = await createWebsiteBooking(bookingInput());
    expect(booking.amount_due_now_paise).toBe(booking.total_paise);
  });

  it("applies seasonal rates from the database", async () => {
    const [room] = await db.query<{ id: string }>(`select id from rooms where slug = 'single-ac-room'`);
    await db.query(`insert into room_rates (room_id, name, starts_on, ends_on, price_paise, priority) values ($1, 'Festival', $2, $3, 500000, 10)`, [room.id, inDays(10), inDays(11)]);
    const { booking } = await createWebsiteBooking(bookingInput());
    expect(booking.subtotal_paise).toBe(500000 + 350000);
  });
});

describe("payments", () => {
  it("confirms on captured payment exactly once", async () => {
    const { booking } = await createWebsiteBooking(bookingInput());
    const { paymentId } = await addPayment(booking.id, booking.amount_due_now_paise);
    const first = await db.transaction((tx) => applyCapturedPayment(tx, paymentId, "pay_1", "upi", SYSTEM_ACTOR));
    const second = await db.transaction((tx) => applyCapturedPayment(tx, paymentId, "pay_1", "upi", SYSTEM_ACTOR));
    expect(first.outcome).toBe("confirmed");
    expect(second.outcome).toBe("already_applied");
    const [b] = await db.query<{ status: string; amount_paid_paise: number; payment_status: string }>(`select * from bookings where id = $1`, [booking.id]);
    expect(b).toMatchObject({ status: "confirmed", amount_paid_paise: 210000, payment_status: "partially_paid" });
    const [inv] = await db.query<{ kind: string }>(`select kind from room_inventory where booking_id = $1 and active`, [booking.id]);
    expect(inv.kind).toBe("booking");
  });

  it("confirms a late payment if the room is still free", async () => {
    const { booking } = await createWebsiteBooking(bookingInput());
    const { paymentId } = await addPayment(booking.id, booking.amount_due_now_paise);
    await db.query(`update bookings set hold_expires_at = now() - interval '1 minute' where id = $1`, [booking.id]);
    await db.transaction((tx) => expireStaleHolds(tx));
    const r = await db.transaction((tx) => applyCapturedPayment(tx, paymentId, "pay_late", null, SYSTEM_ACTOR));
    expect(r.outcome).toBe("confirmed");
  });

  it("flags a late payment for refund if the room was taken meanwhile", async () => {
    const { booking } = await createWebsiteBooking(bookingInput());
    const { paymentId } = await addPayment(booking.id, booking.amount_due_now_paise);
    await db.query(`update bookings set hold_expires_at = now() - interval '1 minute' where id = $1`, [booking.id]);
    await db.query(`update room_inventory set hold_expires_at = now() - interval '1 minute' where booking_id = $1`, [booking.id]);
    await createWebsiteBooking(bookingInput({ n: 2 })); // takes the room, expiring the first hold
    const r = await db.transaction((tx) => applyCapturedPayment(tx, paymentId, "pay_late", null, SYSTEM_ACTOR));
    expect(r.outcome).toBe("needs_refund");
    const [b] = await db.query<{ status: string; amount_paid_paise: number }>(`select * from bookings where id = $1`, [booking.id]);
    expect(b.status).toBe("expired");
    expect(b.amount_paid_paise).toBe(210000);
  });
});

describe("staff operations", () => {
  it("creates walk-in bookings with the same overlap protection", async () => {
    const actor = { id: null, email: "staff@test" };
    await createAdminBooking({ roomSlug: "villa", checkIn: inDays(3), checkOut: inDays(5), adults: 4, children: 0, fullName: "Walk In", source: "walk_in", specialRequests: "", status: "confirmed" }, actor);
    await expect(createWebsiteBooking(bookingInput({ roomSlug: "villa", checkIn: inDays(4), checkOut: inDays(6), adults: 4 }))).rejects.toMatchObject({ code: "not_available" });
  });

  it("enforces the status state machine and creates turnover tasks at check-out", async () => {
    const actor = { id: null, email: "staff@test" };
    const { booking } = await createAdminBooking({ roomSlug: "villa", checkIn: inDays(0), checkOut: inDays(2), adults: 2, children: 0, fullName: "Guest", source: "admin", specialRequests: "", status: "confirmed" }, actor);
    await expect(changeBookingStatus(booking.id, "checked_out", actor)).rejects.toMatchObject({ code: "invalid_transition" });
    await changeBookingStatus(booking.id, "checked_in", actor);
    await changeBookingStatus(booking.id, "checked_out", actor);
    const tasks = await db.query(`select * from housekeeping_tasks where booking_id = $1`, [booking.id]);
    expect(tasks).toHaveLength(1);
    const history = await db.query<{ to_status: string }>(`select to_status from booking_status_history where booking_id = $1 order by created_at`, [booking.id]);
    expect(history.map((h) => h.to_status)).toEqual(["confirmed", "checked_in", "checked_out"]);
  });

  it("cancellation releases inventory and applies the 24h policy", async () => {
    const { booking } = await createWebsiteBooking(bookingInput());
    const { paymentId } = await addPayment(booking.id, booking.amount_due_now_paise);
    await db.transaction((tx) => applyCapturedPayment(tx, paymentId, "p", null, SYSTEM_ACTOR));
    const r = await cancelBooking(booking.id, "Change of plans", { id: null, email: "staff@test" });
    expect(r).toEqual({ refundable_paise: 210000, within_free_window: true });
    const [{ n }] = await db.query<{ n: number }>(`select count(*)::int n from room_inventory where booking_id = $1 and active`, [booking.id]);
    expect(n).toBe(0);
    await expect(createWebsiteBooking(bookingInput({ n: 3 }))).resolves.toBeTruthy();
  });
});
