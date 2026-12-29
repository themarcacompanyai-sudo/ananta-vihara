import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import type { Db } from "@/server/db";
import { GET, POST } from "@/app/api/v1/webhooks/whatsapp/route";
import { hmacSha256Hex } from "@/server/crypto";
import { env } from "@/server/env";
import { bookingDetail } from "@/server/console/bookings";
import { consoleBadges } from "@/server/console/badges";
import { whatsappBoard } from "@/server/console/whatsapp";
import { createWebsiteBooking } from "@/server/services/bookings";
import { onBookingConfirmed } from "@/server/services/post-booking";
import { alertStaff, guestFile } from "@/server/services/whatsapp";
import { bookingInput, consoleStaff, freshDb, setSetting } from "./helpers";

const PHONE = "106540352242922", ACCOUNT = "102290129340398", SECRET = "app-secret";
interface Call { method: string; path: string; json: Record<string, never> | null; auth: string | null }
let db: Db;
let me: Awaited<ReturnType<typeof consoleStaff>>;
let calls: Call[];
let atMeta: { id: string; name: string; language: string; status: string; category: string; components: unknown[] }[];
let sendError: object | null;
let file: string;

/** Stands in for Meta, answering the way its documentation describes. */
const meta = async (input: URL | string, init: RequestInit = {}) => {
  const url = new URL(String(input));
  const method = init.method ?? "GET";
  const path = url.pathname.replace("/v27.0/", "");
  const json = init.body ? JSON.parse(String(init.body)) : null;
  calls.push({ method, path, json, auth: new Headers(init.headers).get("authorization") });
  if (url.hostname !== "graph.facebook.com") return new Response("JPEG", { headers: { "content-type": "image/jpeg" } });
  if (path === `${ACCOUNT}/message_templates` && method === "GET") return Response.json({ data: atMeta });
  if (path === `${ACCOUNT}/message_templates`) {
    if (json.name.startsWith("av_wifi")) return Response.json({ error: { code: 100, message: "Invalid parameter", error_user_msg: "Wi-Fi refused" } }, { status: 400 });
    atMeta.push({ id: String(atMeta.length + 1), name: json.name, language: json.language, status: "PENDING", category: "UTILITY", components: json.components });
    return Response.json({ id: "1", status: "PENDING", category: "UTILITY" });
  }
  if (path === `${PHONE}/messages`) return sendError ? Response.json({ error: sendError }, { status: 400 }) : Response.json({ messages: [{ id: `wamid.${calls.length}` }] });
  if (path === `${ACCOUNT}/phone_numbers`) return Response.json({ data: [{ id: PHONE }] });
  if (path === PHONE) return Response.json({ display_phone_number: "+1 555 000", verified_name: "Test Number", quality_rating: "GREEN", status: "CONNECTED" });
  if (path === ACCOUNT) return Response.json({ id: ACCOUNT, name: "Ananta Vihara" });
  if (path === "777") return Response.json({ url: file });
  return Response.json({ success: true });
};
const sends = () => calls.filter((c) => c.path === `${PHONE}/messages`).map((c) => c.json as never as { to: string; type: string; text?: { body: string }; template: { name: string; components: { parameters: { parameter_name: string; text: string }[] }[] } });

beforeEach(async () => {
  Object.entries({ WHATSAPP_PHONE_NUMBER_ID: PHONE, WHATSAPP_BUSINESS_ACCOUNT_ID: ACCOUNT, WHATSAPP_ACCESS_TOKEN: "tok", WHATSAPP_APP_SECRET: SECRET, WHATSAPP_WEBHOOK_VERIFY_TOKEN: "my-word" }).forEach(([k, v]) => vi.stubEnv(k, v));
  [calls, atMeta, sendError, file] = [[], [], null, "https://lookaside.fbsbx.com/x"];
  vi.stubGlobal("fetch", meta);
  db = await freshDb();
  me = await consoleStaff(db);
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

const post = (body: object, sig?: string) => {
  const raw = JSON.stringify(body);
  return POST(new Request("http://x/api", { method: "POST", body: raw, headers: { "x-hub-signature-256": sig ?? `sha256=${hmacSha256Hex(SECRET, raw)}` } }));
};
const change = (field: string, value: object) => ({ object: "whatsapp_business_account", entry: [{ id: ACCOUNT, changes: [{ field, value }] }] });
const report = (value: object, phone = PHONE) => post(change("messages", { messaging_product: "whatsapp", metadata: { phone_number_id: phone }, ...value }));
const says = (id: string, body: string, more: object = {}) => report({
  contacts: [{ wa_id: "919000000001", profile: { name: "Anu" } }],
  messages: [{ from: "919000000001", id, timestamp: String(Math.floor(Date.now() / 1000)), type: "text", text: { body }, ...more }],
});
const delivery = (id: string, status: string, errors?: object[]) => report({ statuses: [{ id, status, timestamp: "1749416383", recipient_id: "919000000001", errors }] });

async function approveAll() {
  await me.run("whatsapp.submit");
  for (const t of atMeta) t.status = "APPROVED";
  await me.run("whatsapp.sync");
}
async function confirmed() {
  const { booking } = await createWebsiteBooking(bookingInput(), new Date(), { request: true });
  await db.query(`update bookings set status = 'confirmed' where id = $1`, [booking.id]);
  await onBookingConfirmed(booking.id);
  return booking.id;
}
const line = async (id: string) => (await bookingDetail(id, false)).activity.find((a) => a.channel === "whatsapp")!;

describe("templates", () => {
  it("sends each wording once, in Meta's format, and reports refusals", async () => {
    const r = await me.run<{ sent: number; failed: { label: string; reason: string }[] }>("whatsapp.submit");
    expect(r.sent).toBe(8);
    expect(r.failed).toEqual([{ label: "Wi-Fi details", reason: expect.stringContaining("Wi-Fi refused") }]);
    const made = calls.find((c) => c.method === "POST" && String(c.json!.name).startsWith("av_balance"))!;
    expect(made.auth).toBe("Bearer tok");
    expect(made.json).toMatchObject({ language: "en", category: "UTILITY", parameter_format: "NAMED", components: [{ type: "BODY", example: { body_text_named_params: expect.arrayContaining([{ param_name: "name", example: "Kumar" }]) } }] });
    calls.length = 0;
    await me.run("whatsapp.submit");
    expect(calls.filter((c) => c.method === "POST" && c.path.endsWith("message_templates")).map((c) => String(c.json!.name).slice(0, 7))).toEqual(["av_wifi"]);
  });
  it("follows Meta's decision, and a changed wording needs approval again", async () => {
    await me.run("whatsapp.submit");
    const t = atMeta.find((x) => x.name.startsWith("av_thanks"))!;
    const row = async (k: string) => (await whatsappBoard()).templates.find((x) => x.kind === k)!;
    expect((await row("thanks")).state).toBe("waiting");
    await post(change("message_template_status_update", { event: "APPROVED", message_template_name: t.name, message_template_language: "en", reason: "NONE" }));
    expect((await row("thanks")).state).toBe("approved");
    const w = atMeta.find((x) => x.name.startsWith("av_welcome"))!;
    await post(change("message_template_status_update", { event: "REJECTED", message_template_name: w.name, message_template_language: "en", reason: "INVALID_FORMAT" }));
    expect(await row("welcome")).toMatchObject({ state: "rejected", note: "invalid format" });
    await db.query(`update site_settings set value = jsonb_set(value, '{thanks,text}', '"Thanks {name}, all paid now."') where key = 'automations'`);
    expect((await row("thanks")).state).toBe("new");
  });
});

describe("messages to guests", () => {
  it("sends the confirmation by itself only when switched on and approved", async () => {
    await approveAll();
    expect(await line(await confirmed())).toMatchObject({ status: "Ready", send: expect.stringContaining("wa.me/919000000001") });
    expect(sends()).toEqual([]);
    await me.run("whatsapp.save", { confirmations: true, alertsOn: false, phones: [] });
    const { booking } = await createWebsiteBooking(bookingInput({ roomSlug: "villa", n: 2 }), new Date(), { request: true });
    await onBookingConfirmed(booking.id);
    const [m] = sends();
    expect(m).toMatchObject({ to: "919000000002", type: "template", template: { name: expect.stringMatching(/^av_confirmation_/) } });
    expect(m.template.components[0].parameters.find((p) => p.parameter_name === "reference")?.text).toBe(booking.reference);
    const a = await line(booking.id);
    expect(a).toMatchObject({ status: "Sent", send: null });
  });
  it("shows delivery on the booking, and hands a failed message back to staff", async () => {
    await approveAll();
    await me.run("whatsapp.save", { confirmations: true, alertsOn: false, phones: [] });
    const id = await confirmed();
    const [{ wa_id }] = await db.query<{ wa_id: string }>(`select wa_id from whatsapp_messages`);
    await delivery(wa_id, "read");
    await delivery(wa_id, "delivered"); // late and out of order
    expect((await line(id)).status).toBe("Read");
    await db.query(`update whatsapp_messages set status = 'sent'`);
    await delivery(wa_id, "failed", [{ code: 131026, title: "Message undeliverable" }]);
    expect(await line(id)).toMatchObject({ status: "Failed", note: expect.stringContaining("may not be on WhatsApp"), send: expect.stringContaining("wa.me") });
  });
  it("copes when the failure report arrives before the message is saved", async () => {
    await approveAll();
    await me.run("whatsapp.save", { confirmations: true, alertsOn: false, phones: [] });
    await delivery(`wamid.${calls.length + 1}`, "failed", [{ code: 131026 }]);
    expect((await line(await confirmed())).status).toBe("Failed");
  });
  it("keeps the button when Meta refuses the message", async () => {
    await approveAll();
    await me.run("whatsapp.save", { confirmations: true, alertsOn: false, phones: [] });
    sendError = { code: 131030, message: "(#131030) Recipient phone number not in allowed list" };
    expect(await line(await confirmed())).toMatchObject({ status: "Failed", body: expect.stringContaining("API Setup"), send: expect.stringContaining("wa.me") });
  });
  it("alerts the team about a new request", async () => {
    await approveAll();
    await expect(me.run("whatsapp.save", { confirmations: false, alertsOn: true, phones: [] })).rejects.toThrow("Add a mobile number");
    await me.run("whatsapp.save", { confirmations: false, alertsOn: true, phones: ["98765 43210", "+91 98765 43211"] });
    const { booking } = await createWebsiteBooking(bookingInput(), new Date(), { request: true });
    await alertStaff(booking.id);
    expect(sends().map((s) => s.to).sort()).toEqual(["919876543210", "919876543211"]);
    expect((await whatsappBoard()).chats).toEqual([]);
  });
});

describe("messages from guests", () => {
  it("answers Meta's address check and refuses unsigned reports", async () => {
    const ask = (t: string) => GET(new Request(`http://x/api?hub.mode=subscribe&hub.verify_token=${t}&hub.challenge=42`));
    expect(await (await ask("my-word")).text()).toBe("42");
    expect((await ask("guess")).status).toBe(403);
    expect((await post(change("messages", {}), "sha256=bad")).status).toBe(401);
  });
  it("shows a guest's message once, with their booking, and lets staff reply", async () => {
    const { booking } = await createWebsiteBooking(bookingInput(), new Date(), { request: true });
    await says("wamid.in1", "Is breakfast included?");
    await says("wamid.in1", "Is breakfast included?");
    await report({ messages: [{ from: "919000000009", id: "wamid.other", type: "text", text: { body: "wrong number" } }] }, "999");
    const [c, ...rest] = (await whatsappBoard()).chats;
    expect(rest).toEqual([]);
    expect(c).toMatchObject({ contact: "919000000001", name: "Test Guest 1", reference: booking.reference, unread: 1, open: true, messages: [{ body: "Is breakfast included?", mine: false }] });
    expect((await consoleBadges(me.staff.permissions)).whatsapp).toBe(1);
    await me.run("whatsapp.reply", { contact: c.contact, text: "Yes, it is." });
    expect(sends()).toEqual([expect.objectContaining({ to: "919000000001", type: "text", text: { body: "Yes, it is.", preview_url: true } })]);
    const after = (await whatsappBoard()).chats[0];
    expect([after.unread, after.messages.length, after.messages[1]]).toEqual([0, 2, expect.objectContaining({ mine: true, status: "sent" })]);
  });
  it("refuses a reply after 24 hours, without calling Meta", async () => {
    await says("wamid.in2", "Hello", { timestamp: String(Math.floor(Date.now() / 1000) - 90_000) });
    await expect(me.run("whatsapp.reply", { contact: "919000000001", text: "Hi" })).rejects.toThrow("24 hours");
    expect(sends()).toEqual([]);
  });
  it("opens a guest's photo, and sends the token only to Meta", async () => {
    await says("wamid.pic", "", { type: "image", text: undefined, image: { id: "777", caption: "Payment" } });
    const m = (await whatsappBoard()).chats[0].messages[0];
    expect(m).toMatchObject({ body: "Photo · Payment", file: true });
    const r = await guestFile(m.id);
    expect([r.headers.get("content-type"), await r.text()]).toEqual(["image/jpeg", "JPEG"]);
    calls.length = 0;
    file = "https://fbsbx.com.example.org/x";
    await expect(guestFile(m.id)).rejects.toThrow("unexpected");
    expect(calls.map((c) => c.path)).toEqual(["777"]);
  });
});

describe("connection", () => {
  it("checks the number, switches reports on, registers and sends a test", async () => {
    expect(await me.run("whatsapp.check")).toMatchObject({ number: "+1 555 000", status: "CONNECTED", webhook: true });
    expect(calls.some((c) => c.method === "POST" && c.path === `${ACCOUNT}/subscribed_apps`)).toBe(true);
    await me.run("whatsapp.register", { pin: "123456" });
    expect(calls.at(-1)).toMatchObject({ path: `${PHONE}/register`, json: { messaging_product: "whatsapp", pin: "123456" } });
    const log = await db.query(`select * from audit_logs where action = 'whatsapp.number_registered'`);
    expect(JSON.stringify(log)).not.toContain("123456");
    await me.run("whatsapp.test", { phone: "98765 43210" });
    expect(sends()[0]).toMatchObject({ to: "919876543210", template: { name: "hello_world" } });
  });
  it("says so when nothing is connected, and still prepares messages for staff", async () => {
    const token = env().WHATSAPP_ACCESS_TOKEN;
    onTestFinished(() => { env().WHATSAPP_ACCESS_TOKEN = token; });
    env().WHATSAPP_ACCESS_TOKEN = "";
    await setSetting(db, "features", { whatsapp_notifications: true });
    await expect(me.run("whatsapp.check")).rejects.toThrow("isn't connected");
    await expect(me.run("whatsapp.submit")).rejects.toThrow("isn't connected");
    expect(await line(await confirmed())).toMatchObject({ status: "Ready", send: expect.stringContaining("wa.me") });
    expect((await whatsappBoard()).values.filter((v) => !v.set).map((v) => v.name)).toEqual(["WHATSAPP_ACCESS_TOKEN"]);
    expect(calls).toEqual([]);
  });
});
