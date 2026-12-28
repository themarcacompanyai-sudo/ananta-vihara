import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/server/db";
import { addDays, todayIST } from "@/lib/dates";
import { SYSTEM_ACTOR } from "@/server/services/audit";
import { createWebsiteBooking } from "@/server/services/bookings";
import { listActivity } from "@/server/services/activity";
import {
  cancelDeskBooking, checkIn, checkOut, collectBalance, createDeskBooking, createShareLink, markAdvanceReceived, newBookingSchema, runDueActivity, sendAdvanceLink, setAdvance, shareLinkSchema,
} from "@/server/services/desk";
import { parseCsv, SHEET_COLUMNS, sheetDate, sheetRows } from "@/lib/domain/booking-sheet";
import { checkImport, importSchema, runImport, undoImport } from "@/server/services/booking-import";
import { BOOKING_FILTERS, bookingDetail, bookingsBoard, FILTER_SQL } from "@/server/console/bookings";
import { bookingInput, freshDb, inDays, setSetting } from "./helpers";

let db: Db;
let staff: { id: string; email: string };
beforeEach(async () => {
  db = await freshDb();
  const [u] = await db.query<{ id: string }>(`insert into auth.users (id) values (gen_random_uuid()) returning id`);
  const [p] = await db.query<{ id: string }>(`insert into profiles (id, email, full_name) values ($1, 'desk@example.test', 'Desk') returning id`, [u.id]);
  staff = { ...SYSTEM_ACTOR, id: p.id, email: "desk@example.test" };
});

const input = (over: Record<string, unknown> = {}) =>
  newBookingSchema.parse({ name: "Meena R", phone: "98765 43210", roomSlug: "villa", checkIn: inDays(5), checkOut: inDays(7), adults: 2, purpose: "Family trip", advance: { mode: "pct", value: 50 }, source: "phone", advanceReceived: false, ...over });
const row = async (id: string) => (await db.query<Record<string, never>>(`select * from bookings where id = $1`, [id]))[0] as Record<string, unknown>;
const held = async (id: string) => (await db.query<{ kind: string }>(`select kind from room_inventory where booking_id = $1 and active`, [id])).map((r) => r.kind);

describe("enquiries and advances", () => {
  it("an enquiry doesn't block the dates, and the advance confirms it", async () => {
    const a = await createDeskBooking(input(), staff);
    expect(await held(a.id)).toEqual([]);
    const b = await createDeskBooking(input({ name: "Other Guest", phone: "9000011111" }), staff);
    const amount = await markAdvanceReceived(a.id, "cash", staff);
    const r = await row(a.id);
    expect(r.status).toBe("confirmed");
    expect(amount).toBe(r.amount_paid_paise);
    expect(amount).toBe(Math.ceil(Number(r.total_paise) / 200) * 100);
    expect(await held(a.id)).toEqual(["booking"]);
    // The villa is one unit, so the second enquiry can no longer be paid or linked, and nothing is recorded for it.
    await expect(markAdvanceReceived(b.id, "cash", staff)).rejects.toThrow(/already held/);
    await expect(sendAdvanceLink(b.id, staff)).rejects.toThrow(/already held/);
    expect((await row(b.id)).amount_paid_paise).toBe(0);
    expect((await db.query(`select 1 from payments where booking_id = $1`, [b.id])).length).toBe(0);
  });

  it("taking the advance at once confirms, and a clash is refused", async () => {
    const a = await createDeskBooking(input({ advanceReceived: true }), staff);
    expect((await row(a.id)).status).toBe("confirmed");
    await expect(createDeskBooking(input({ advanceReceived: true, phone: "9000011111" }), staff)).rejects.toThrow(/no longer available/);
  });

  it("recognises a returning guest by mobile number", async () => {
    const a = await createDeskBooking(input(), staff);
    const b = await createDeskBooking(input({ phone: "+91 98765-43210", checkIn: inDays(20), checkOut: inDays(21) }), staff);
    expect((await row(a.id)).guest_id).toBe((await row(b.id)).guest_id);
    expect(b.repeat).toBe(true);
  });

  it("a shared link holds the dates, then releases them if unpaid, and can be sent again", async () => {
    const l = await createShareLink(shareLinkSchema.parse({ ...input(), name: "", phone: "", holdHours: 6 }), staff);
    expect(l.url).toContain(`/pay/${l.reference}?k=s1.`);
    expect(await held(l.id)).toEqual(["hold"]);
    expect(Math.round((l.until.getTime() - Date.now()) / 3_600_000)).toBe(6);
    await db.query(`update bookings set hold_expires_at = now() - interval '1 minute' where id = $1`, [l.id]);
    await db.query(`update room_inventory set hold_expires_at = now() - interval '1 minute' where booking_id = $1`, [l.id]);
    await createWebsiteBooking(bookingInput({ roomSlug: "single-ac-room" }));
    expect((await row(l.id)).status).toBe("expired");
    expect((await db.query<{ status: string }>(`select status from payment_links where booking_id = $1`, [l.id]))[0].status).toBe("expired");
    await sendAdvanceLink(l.id, staff);
    expect((await row(l.id)).status).toBe("pending_payment");
    expect(await held(l.id)).toEqual(["hold"]);
  });

  it("changes the advance for one booking and reads over 100% as rupees", async () => {
    const a = await createDeskBooking(input(), staff);
    expect(await setAdvance(a.id, "pct", 1500, staff)).toBe(150_000);
    expect(await row(a.id)).toMatchObject({ advance_mode: "amt", advance_value: 1500 });
    await sendAdvanceLink(a.id, staff);
    await setAdvance(a.id, "amt", 2000, staff);
    expect((await db.query<{ amount_paise: number }>(`select amount_paise from payment_links where booking_id = $1 and status = 'open'`, [a.id]))[0].amount_paise).toBe(200_000);
  });
});

describe("check-in to check-out", () => {
  async function arrived(over: Record<string, unknown> = {}) {
    const a = await createDeskBooking(input({ checkIn: todayIST(), checkOut: inDays(3), advanceReceived: true, ...over }), staff);
    return a.id;
  }
  const kinds = async (id: string) => (await listActivity(id)).map((a) => `${a.kind}:${a.status}`);

  it("sends the welcome and balance link, schedules reminders, and paying the balance stops them", async () => {
    const id = await arrived();
    const { due } = await checkIn(id, staff);
    expect(due).toBeGreaterThan(0);
    const k = await kinds(id);
    // WhatsApp isn't connected here, so messages wait for staff to send rather than claiming to be sent.
    expect(k).toContain("welcome:ready");
    expect(k).toContain("balance:ready");
    expect(k).not.toContain("wifi:ready");
    expect(k.filter((x) => x === "reminder:scheduled")).toHaveLength(2);
    expect(k).toContain("staff_alert:scheduled");
    const welcome = (await listActivity(id)).find((a) => a.kind === "welcome")!;
    expect(welcome.message).toContain("Meena");
    expect(welcome.message).not.toMatch(/[{}]/);
    expect(await collectBalance(id, "upi_manual", staff)).toBe(due);
    const after = await kinds(id);
    expect(after.some((x) => x.endsWith(":scheduled"))).toBe(false);
    expect(after).toContain("thanks:ready");
    expect((await db.query<{ status: string }>(`select status from payment_links where booking_id = $1`, [id]))[0].status).toBe("paid");
  });

  it("runs reminders once when due, and skips them when nothing is owed", async () => {
    const id = await arrived();
    await checkIn(id, staff);
    const evening = new Date(`${addDays(inDays(3), -1)}T18:05:00+05:30`);
    expect(await runDueActivity(evening)).toBe(1);
    expect(await runDueActivity(evening)).toBe(0);
    expect(await kinds(id)).toContain("reminder:ready");
    await db.query(`update bookings set amount_paid_paise = total_paise where id = $1`, [id]);
    await runDueActivity(new Date(`${inDays(4)}T12:00:00+05:30`));
    expect((await kinds(id)).filter((x) => x === "reminder:ready")).toHaveLength(1);
    expect(await kinds(id)).not.toContain("unpaid:alert");
  });

  it("a daily reminder repeats until the balance is paid", async () => {
    await setSetting(db, "automations", { reminders: { on: true, evening_before: false, morning: false, after: "daily", text: "Balance {balance}" } });
    const id = await arrived();
    await checkIn(id, staff);
    await runDueActivity(new Date(`${inDays(4)}T10:01:00+05:30`));
    expect((await kinds(id)).filter((x) => x === "daily_reminder:scheduled")).toHaveLength(1);
  });

  it("check-out warns about an unpaid balance and creates the cleaning task", async () => {
    const id = await arrived();
    await checkIn(id, staff);
    const { due } = await checkOut(id, staff);
    expect(due).toBeGreaterThan(0);
    expect(await kinds(id)).toContain("unpaid:alert");
    expect((await kinds(id)).some((k) => k.endsWith(":scheduled"))).toBe(false);
    expect((await db.query(`select 1 from housekeeping_tasks where booking_id = $1`, [id])).length).toBe(1);
  });

  it("cancelling frees the room and closes the link", async () => {
    const a = await createDeskBooking(input(), staff);
    await sendAdvanceLink(a.id, staff);
    await cancelDeskBooking(a.id, "Changed plans", staff);
    expect(await held(a.id)).toEqual([]);
    expect((await db.query<{ status: string }>(`select status from payment_links where booking_id = $1`, [a.id]))[0].status).toBe("cancelled");
  });
});

describe("importing a sheet", () => {
  const head = SHEET_COLUMNS.join(",");
  const sheet = (...rows: string[]) => importSchema.parse({ file: "old.csv", rows: sheetRows(parseCsv([head, ...rows].join("\n"))) });

  it("checks every row without saving, imports the good ones, and can be undone", async () => {
    const existing = await createDeskBooking(input({ checkIn: inDays(30), checkOut: inDays(32), advanceReceived: true }), staff);
    const s = sheet(
      "OLD-1,Ravi K,9876500011,,Chennai,Villa,2026-01-10,2026-01-12,5,1,5500,5,,5775,5775,UPI,Completed,Phone,Family trip,Elderly parents,,",
      "OLD-2,Meena R,9876543210,,,Villa,11-01-2026,13-01-2026,2,0,5500,,,0,0,,Completed,,,,,",
      `OLD-3,Meena R,9876543210,,,Villa,${inDays(31)},${inDays(33)},2,0,5500,,,0,0,,Confirmed,,,,,`,
      "OLD-4,No Phone,,,,Deluxe,2026-02-10,2026-02-09,2,0,,,,0,0,,Completed,,,,,",
    );
    const before = (await db.query(`select 1 from bookings`)).length;
    const { rows } = await checkImport(s, staff);
    expect(rows[0].errors).toEqual([]);
    expect(rows.slice(1).every((r) => r.errors.length > 0)).toBe(true);
    expect(rows[0]).toMatchObject({ total: 1_155_000, paid: 1_155_000 });
    expect(rows[2].errors[0]).toContain(existing.reference);
    expect(rows[3].errors).toHaveLength(4);
    expect((await db.query(`select 1 from bookings`)).length).toBe(before);

    const done = await runImport(s, staff);
    expect(done.saved).toHaveLength(1);
    expect(await row(done.saved[0].id)).toMatchObject({ status: "checked_out", payment_status: "paid", source: "import", external_ref: "OLD-1" });
    expect((await checkImport(s, staff)).rows[0].errors[0]).toMatch(/Already imported/);
    expect(await undoImport(done.batchId, staff)).toEqual({ removed: 1 });
    expect((await db.query(`select 1 from bookings`)).length).toBe(before);
    expect((await db.query(`select 1 from guests where phone_key = '9876500011'`)).length).toBe(0);
  });

  it("reads dates the ways people type them", () => {
    expect(["2026-7-2", "02-07-2026", "2/7/2026", "46205", "31-02-2026", "soon"].map(sheetDate)).toEqual(["2026-07-02", "2026-07-02", "2026-07-02", "2026-07-02", null, null]);
  });
});

describe("pricing and the bookings list", () => {
  it("uses the weekend rate and GST slabs", async () => {
    await db.query(`update rooms set base_price_paise = 90000, weekend_price_paise = 800000 where slug = 'villa'`);
    await setSetting(db, "tax", { enabled: true, slabs: true, gstin: "33ABCDE1234F1Z5" });
    // Thursday night is below ₹1,000 (no GST); Friday night is the weekend rate (18%).
    let thu = inDays(5);
    while (new Date(`${thu}T00:00:00Z`).getUTCDay() !== 4) thu = addDays(thu, 1);
    const a = await createDeskBooking(input({ checkIn: thu, checkOut: addDays(thu, 2) }), staff);
    expect(await row(a.id)).toMatchObject({ subtotal_paise: 890_000, tax_paise: 144_000 });
  });

  it("filters, counts and searches", async () => {
    const a = await createDeskBooking(input(), staff);
    await createDeskBooking(input({ name: "Kumar S", phone: "9000011111", checkIn: inDays(9), checkOut: inDays(10), advanceReceived: true }), staff);
    const board = (filter: "Upcoming" | "Enquiries" | "All", search = "") => bookingsBoard({ filter, sort: "cin", dir: 1, search });
    const up = await board("Upcoming");
    expect(up.lines.map((l) => l.guest)).toEqual(["Kumar S"]);
    expect(up.counts).toMatchObject({ Upcoming: 1, Enquiries: 1, All: 2 });
    expect((await board("All", "98765 43210")).lines.map((l) => l.id)).toEqual([a.id]);
    expect((await board("All", "kumar")).lines).toHaveLength(1);
    expect((await board("All", "100%")).lines).toHaveLength(0);
    // Hosted Postgres refuses a query with a parameter it never sees; the test database doesn't.
    for (const f of BOOKING_FILTERS) expect(FILTER_SQL[f], f).toContain("$1");
    const d = await bookingDetail(a.id, false);
    expect(d).toMatchObject({ status: "Enquiry", holdsDates: false, id_proof: null, source: "Phone" });
  });
});
