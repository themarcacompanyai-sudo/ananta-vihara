import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/server/db";
import { CONSOLE_ACTIONS } from "@/server/console/registry";
import { analyticsBoard } from "@/server/console/analytics";
import { consoleBadges } from "@/server/console/badges";
import { leadCards } from "@/server/console/leads";
import { calendarMonth, guestLines, housekeepingTasks, paymentsBoard, roomCards } from "@/server/console/operations";
import { plannerBoard } from "@/server/console/planner";
import { seoBoard } from "@/server/console/seo";
import { settingsBoard } from "@/server/console/settings";
import { socialBoard } from "@/server/console/social";
import { visitsByDay } from "@/server/console/visits";
import { websiteBoard } from "@/server/console/website";
import { createWebsiteBooking } from "@/server/services/bookings";
import { newBookingSchema } from "@/server/services/desk";
import { getSettings } from "@/server/services/settings";
import { readRange } from "@/lib/domain/range";
import { addDays, todayIST } from "@/lib/dates";
import { bookingInput, consoleStaff, freshDb, inDays } from "./helpers";

let db: Db;
let me: Awaited<ReturnType<typeof consoleStaff>>;
beforeEach(async () => {
  db = await freshDb();
  me = await consoleStaff(db);
});
const one = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await db.query<T & Record<string, unknown>>(sql, p))[0] as T;

describe("every console action", () => {
  it("is tied to a permission the super admin has", () => {
    for (const [name, a] of Object.entries(CONSOLE_ACTIONS)) expect(me.staff.permissions.has(a.permission), name).toBe(true);
  });
});

describe("leads", () => {
  it("moves through the pipeline and keeps notes; losing one needs a reason", async () => {
    const { id } = await me.run<{ id: string }>("leads.add", { name: "Test Lead", phone: "+91 90000 00001", source: "phone", guests: 4, dates: "12 – 14 Jan" });
    await me.run("leads.note", { id, text: "Asked about the villa" });
    expect((await me.run<{ body: string }[]>("leads.open", { id })).map((n) => n.body)).toEqual(["Asked about the villa"]);
    await expect(me.run("leads.move", { id, stage: "lost" })).rejects.toThrow(/why/);
    await me.run("leads.move", { id, stage: "lost", reason: (await import("@/lib/domain/leads")).LOST_REASONS[0] });
    const [card] = await leadCards();
    expect(JSON.stringify(card)).toContain("lost");
  });
});

describe("calendar, rooms and housekeeping", () => {
  it("frees one night in the middle of a block and keeps the others", async () => {
    const month = addDays(todayIST(), 40).slice(0, 7);
    const unit = (await calendarMonth(month)).units[0].id;
    await me.run("calendar.block", { unitId: unit, from: `${month}-10`, nights: 3, reason: "Painting" });
    const blockId = (await calendarMonth(month)).bars[0].blockId;
    await me.run("calendar.unblock", { blockId, day: `${month}-11` });
    const nights = (await calendarMonth(month)).bars.map((b) => [b.from, b.to]);
    expect(nights.sort()).toEqual([[`${month}-10`, `${month}-11`], [`${month}-12`, `${month}-13`]]);
  });

  it("changes a rate, adds a dated price and archives a room without losing it", async () => {
    const r = (await roomCards()).rooms[0];
    await me.run("rooms.save", { rooms: [{ id: r.id, name: r.name, label: r.label, rate: 4321, weekend: 4500, max: r.max, minNights: 1, beds: r.beds, desc: r.desc, amenities: r.amenities, live: r.live }] });
    await me.run("rooms.rate-add", { id: r.id, name: "Festival", from: inDays(20), to: inDays(22), rate: 6000 });
    const after = (await roomCards()).rooms.find((x) => x.id === r.id)!;
    expect([after.rate, after.weekend, after.rules[0].rate, after.rules[0].to]).toEqual([4321, 4500, 6000, inDays(22)]);
    await me.run("rooms.archive", { id: r.id });
    expect((await roomCards()).rooms.find((x) => x.id === r.id)?.archived).toBe(true);
    await me.run("rooms.restore", { id: r.id });
    expect((await roomCards()).rooms.find((x) => x.id === r.id)?.archived).toBe(false);
  });

  it("adds, assigns and finishes a cleaning task", async () => {
    const { units, team } = await housekeepingTasks();
    await me.run("housekeeping.add", { unitId: units[0].id, title: "Change the lamp" });
    const t = (await housekeepingTasks()).tasks[0];
    await me.run("housekeeping.assign", { id: t.id, who: team[0].id });
    await me.run("housekeeping.move", { id: t.id, status: "done" });
    expect((await housekeepingTasks()).tasks[0]).toMatchObject({ status: "done", who: team[0].id, task: "Change the lamp" });
  });
});

describe("bookings, payments and guests", () => {
  it("a paid desk booking shows in payments, guests and the analytics", async () => {
    await me.run("booking.create", newBookingSchema.parse({ name: "Meena Test", phone: "98765 43210", roomSlug: "villa", checkIn: inDays(5), checkOut: inDays(7), adults: 2, purpose: "Family trip", advance: { mode: "pct", value: 50 }, source: "phone", advanceReceived: true }));
    const pay = await paymentsBoard("All");
    expect(pay.lines).toHaveLength(1);
    expect(pay.kpis.collected).toBe(pay.lines[0].amount);
    expect(JSON.stringify(await guestLines("Meena"))).toContain("Meena Test");
    const board = await analyticsBoard(readRange({}, todayIST()));
    expect(JSON.stringify(board)).toContain(String(pay.kpis.collected));
    expect(Object.values(await consoleBadges(me.staff.permissions)).every((n) => typeof n === "number")).toBe(true);
  });

  it("without online payments a website booking waits as a request instead of expiring", async () => {
    const { booking } = await createWebsiteBooking(bookingInput(), new Date(), { request: true });
    expect([booking.status, booking.source, booking.hold_expires_at]).toEqual(["requested", "website_enquiry", null]);
  });

  it("gives reception no way to refund or change staff", async () => {
    const desk = await consoleStaff(db, "receptionist");
    await expect(desk.run("payments.refund", {})).rejects.toThrow("forbidden");
    await expect(desk.run("staff.invite", {})).rejects.toThrow("forbidden");
  });
});

describe("visitors by date", () => {
  it("counts each day's visitors, how they came and the pages in both languages, without booking references", async () => {
    const at = (day: string) => day + "T06:00:00Z"; // 11:30 in India
    const see = (day: string, who: string, path: string, host: string | null) =>
      db.query("insert into analytics_events (event_type, session_id, path, referrer_host, created_at) values ('page_view', $1, $2, $3, $4)", [who, path, host, at(day)]);
    await see("2026-03-10", "a", "/", "www.google.com");
    await see("2026-03-10", "a", "/ta/temples", null);
    await see("2026-03-10", "b", "/temples", "blog.example.org");
    await see("2026-03-11", "c", "/booking/AV-SECRET1", null);
    const { days, pages } = await visitsByDay({ from: "2026-03-10", to: "2026-03-11" });
    expect(days.map((d) => [d.day, d.visitors, d.views])).toEqual([["2026-03-11", 1, 1], ["2026-03-10", 2, 3]]);
    expect(days[1].channels.map((c) => c.name)).toContain("blog.example.org");
    expect(days[1].pages[0]).toMatchObject({ path: "/temples", name: "Temple guide", n: 2, tamil: 1 });
    expect(JSON.stringify({ days, pages })).not.toContain("SECRET1");
  });
});

describe("settings and website content", () => {
  it("saves nothing when one field is wrong, and everything when all are right", async () => {
    const { form } = await settingsBoard();
    await expect(me.run("settings.save", { ...form, advance: 60, checkIn: "late" })).rejects.toThrow();
    expect((await getSettings()).payment.advance_percent).toBe(form.advance);
    await me.run("settings.save", { ...form, advance: 60, phone: "+91 90000 00009" });
    const s = await getSettings();
    expect([s.payment.advance_percent, s.contact.phones[0]]).toEqual([60, "+91 90000 00009"]);
  });

  it("publishes new wording, keeps the earlier version and restores the original", async () => {
    const { avCopy } = await import("@/components/av/copy");
    const { copyLeaves } = await import("@/lib/site-copy");
    const [path, text] = copyLeaves(avCopy("en")).find(([, t]) => t.length > 20 && !/[{<]/.test(t))!;
    await me.run("website.publish", { en: { [path]: `${text} today` }, sections: ["Hero"] });
    expect((await getSettings()).site_copy.en?.[path]).toBe(`${text} today`);
    expect(await websiteBoard()).toBeTruthy();
    await me.run("website.restore", { id: "original" });
    expect((await getSettings()).site_copy.en?.[path]).toBeUndefined();
  });

  it("marks the home temple's timings unverified when they are edited", async () => {
    await me.run("website.publish", { timings: [{ opens: "06:35", closes: "11:30" }, { opens: "17:00", closes: "20:00" }] });
    expect((await one<{ n: number }>(`select count(*)::int as n from temples where timings->0->>'opens' = '06:35' and not timings_verified`)).n).toBe(1);
    await expect(me.run("website.publish", { timings: [{ opens: "11:30", closes: "06:30" }, { opens: "17:00", closes: "20:00" }] })).rejects.toThrow(/after opening/);
  });
});

describe("SEO and the content calendar", () => {
  it("queues a question once and watches a keyword once", async () => {
    await me.run("seo.ask", { question: "How far is the river from the temple?" });
    await me.run("seo.keyword", { keyword: "Thirukolur stay" });
    await expect(me.run("seo.keyword", { keyword: "thirukolur stay" })).rejects.toThrow(/already/);
    const b = JSON.stringify(await seoBoard());
    expect(b).toContain("How far is the river from the temple?");
    expect(b).toContain("thirukolur stay");
  });

  it("lets nothing be scheduled before an approver approves it", async () => {
    const item = { title: "Test post", on: todayIST(), time: "18:00", platform: "Instagram", type: "Poster" };
    await me.run("social.add", item);
    const { id } = await one<{ id: string }>(`select id from content_items`);
    await expect(me.run("social.move", { id, status: "Scheduled" })).rejects.toThrow(/Approve it first/);
    const editor = await consoleStaff(db, "content_editor");
    if (editor.staff.permissions.has("social.manage")) await expect(editor.run("social.move", { id, status: "Approved" })).rejects.toThrow(/Only/);
    await me.run("social.approve", { id });
    await me.run("social.move", { id, status: "Scheduled" });
    expect((await one<{ status: string }>(`select status from content_items`)).status).toBe("Scheduled");
    expect(JSON.stringify(await socialBoard(todayIST(), todayIST()))).toContain("Test post");
  });
});

describe("journey planner", () => {
  it("only plans with approved temples, and never shares a contact without consent", async () => {
    const answers = { circuits: "Nava Tirupati" };
    await expect(me.run("planner.try", { answers })).rejects.toThrow();
    const board = await plannerBoard();
    expect(board).toBeTruthy();
    const temples = await db.query<{ id: string }>(`select id from planner_kb where kind = 'temple' order by title limit 4`);
    for (const t of temples) await me.run("planner.approve", { id: t.id });
    expect((await one<{ n: number }>(`select count(*)::int as n from planner_kb where status = 'approved'`)).n).toBe(4);
    const driver = { kind: "driver", title: "Test Driver", phone: "9000000002" };
    await expect(me.run("planner.add", driver)).rejects.toThrow(/agreed/);
    await me.run("planner.add", { ...driver, consent: true });
    expect((await one<{ n: number }>(`select count(*)::int as n from planner_kb where title = 'Test Driver'`)).n).toBe(1);
  });
});

describe("staff", () => {
  it("stops a role from seeing a module the super admin switched off", async () => {
    await me.run("staff.permission", { role: "manager", module: (await import("@/lib/domain/rbac")).MODULES[0].key, allowed: false });
    expect((await one<{ n: number }>(`select count(*)::int as n from role_permissions where role_key = 'manager' and not allowed`)).n).toBeGreaterThan(0);
    const manager = await consoleStaff(db, "manager");
    await expect(manager.run("staff.permission", { role: "manager", module: "bookings", allowed: true })).rejects.toThrow();
  });
});
