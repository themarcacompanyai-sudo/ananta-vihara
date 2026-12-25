import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/server/db";
import { POST as googleLead } from "@/app/api/v1/webhooks/google-leads/route";
import { GET as metaVerify, POST as metaLead } from "@/app/api/v1/webhooks/meta/route";
import { adsBoard, allAdsBoard } from "@/server/console/ads";
import { createWebsiteBooking } from "@/server/services/bookings";
import { reportAdBookings, runAdsJob } from "@/server/services/ads";
import { clickFrom, adSource } from "@/lib/domain/ads";
import { readRange } from "@/lib/domain/range";
import { todayIST } from "@/lib/dates";
import { bookingInput, consoleStaff, freshDb, setSetting } from "./helpers";

Object.assign(process.env, {
  META_AD_ACCOUNT_ID: "act_1", META_ACCESS_TOKEN: "test-token", META_APP_SECRET: "test-secret", META_WEBHOOK_VERIFY_TOKEN: "verify-me", META_PIXEL_ID: "55",
  GOOGLE_ADS_DEVELOPER_TOKEN: "dev", GOOGLE_ADS_CUSTOMER_ID: "123-456-7890", GOOGLE_OAUTH_CLIENT_ID: "c", GOOGLE_OAUTH_CLIENT_SECRET: "s", GOOGLE_OAUTH_REFRESH_TOKEN: "r", GOOGLE_LEADS_WEBHOOK_KEY: "form-key", GOOGLE_ADS_CONVERSION_ACTION_ID: "777",
});

let db: Db;
const today = todayIST();
const range = readRange({}, today);
const sent: { url: string; body: string; auth: string }[] = [];

/** Stands in for Meta and Google, answering in the shapes their documentation gives. */
function platforms(over: (url: string) => unknown = () => undefined) {
  sent.length = 0;
  vi.stubGlobal("fetch", async (input: string | URL, init?: RequestInit) => {
    const url = String(input);
    const body = String(init?.body ?? "");
    sent.push({ url, body, auth: new Headers(init?.headers).get("authorization") ?? "" });
    const special = over(url);
    if (special) return special as Response;
    if (url.includes("oauth2.googleapis.com")) return Response.json({ access_token: "g-token", expires_in: 3600 });
    if (url.includes("/campaigns?")) return Response.json({ data: [{ id: "11", name: "Temple stays", objective: "OUTCOME_LEADS", effective_status: "ACTIVE" }] });
    if (url.includes("/insights?")) return Response.json({ data: [{ campaign_id: "11", date_start: today, spend: "250.50", impressions: "1000", reach: "800", clicks: "40", actions: [{ action_type: "lead", value: "3" }] }] });
    if (url.includes("searchStream")) {
      if (body.includes("search_term_view")) return Response.json([{ results: [
        { campaign: { id: "22" }, searchTermView: { searchTerm: "free temple stay" }, segments: { date: today }, metrics: { impressions: "90", clicks: "8", conversions: 0, costMicros: "9000000" } },
        { campaign: { id: "22" }, searchTermView: { searchTerm: "free temple stay" }, segments: { date: today }, metrics: { impressions: "40", clicks: "6", conversions: 0, costMicros: "4000000" } },
      ] }]);
      if (body.includes("cost_micros")) return Response.json([{ results: [{ campaign: { id: "22" }, segments: { date: today }, metrics: { costMicros: "120000000", impressions: "500", clicks: "25", conversions: 2 } }] }]);
      return Response.json([{ results: [{ campaign: { id: "22", name: "Search stays", status: "ENABLED", advertisingChannelType: "SEARCH" } }] }]);
    }
    if (url.includes("graph.facebook.com") && /\/\d+\?/.test(url)) return Response.json({ id: "900", campaign_name: "Temple stays", created_time: `${today}T04:00:00+0000`, field_data: [{ name: "full_name", values: ["Form Person"] }, { name: "phone_number", values: ["+919000000003"] }, { name: "how_many_guests", values: ["4 people"] }] });
    return Response.json({});
  });
}

beforeEach(async () => { db = await freshDb(); platforms(); });
afterEach(() => vi.unstubAllGlobals());

describe("ad numbers", () => {
  it("pulls spend from both platforms, however often it runs, and adds our own bookings", async () => {
    await runAdsJob();
    const job = await runAdsJob();
    expect(job.synced).toEqual(["meta", "google"]);
    const ad = clickFrom(new URLSearchParams("gclid=abc&gad_campaignid=22"), Date.now())!;
    const { booking } = await createWebsiteBooking(bookingInput(), new Date(), { request: true, ad });
    await db.query(`update bookings set status = 'confirmed' where id = $1`, [booking.id]);
    const g = await adsBoard("google", range);
    expect(g.total).toMatchObject({ spend: 12000, impressions: 500, clicks: 25, leads: 2, bookings: 1, revenue: booking.total_paise });
    expect(g.campaigns).toEqual([expect.objectContaining({ name: "Search stays", objective: "Search", active: true, t: expect.objectContaining({ bookings: 1 }) })]);
    expect(g.terms).toEqual([expect.objectContaining({ term: "free temple stay", impressions: 130, clicks: 14, bookings: 0, negative: false })]);
    const all = await allAdsBoard(range);
    expect(all.meta).toMatchObject({ spend: 25050, reach: 800, clicks: 40, leads: 3 });
    expect(all.all.spend).toBe(37050);
    expect(sent.some((s) => s.url.includes("test-token"))).toBe(false);
  });

  it("keeps one platform's numbers when the other is down", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    platforms((u) => (u.includes("graph.facebook.com") ? Response.json({ error: { message: "down" } }, { status: 500 }) : undefined));
    expect((await runAdsJob()).synced).toEqual(["google"]);
  });

  it("blocks a search in the campaigns it came from, and adds one to the SEO list once", async () => {
    await runAdsJob();
    const me = await consoleStaff(db);
    await me.run("ads.negative", { term: "free temple stay" });
    expect(sent.at(-1)!.url).toContain("campaignCriteria:mutate");
    expect(JSON.parse(sent.at(-1)!.body).operations[0].create).toMatchObject({ campaign: "customers/1234567890/campaigns/22", negative: true });
    await runAdsJob();
    expect((await adsBoard("google", range)).terms[0].negative).toBe(true);
    await me.run("ads.watch", { term: "free temple stay" });
    await expect(me.run("ads.watch", { term: "Free temple stay" })).rejects.toThrow(/already/);
  });
});

describe("bookings sent back", () => {
  const confirm = async (n: number, query: string) => {
    const ad = { ...clickFrom(new URLSearchParams(query), Date.now())!, ua: "Test browser" };
    const { booking } = await createWebsiteBooking(bookingInput({ n, roomSlug: n === 1 ? "single-ac-room" : "villa" }), new Date(), { request: true, ad });
    await db.query(`update bookings set status = 'confirmed' where id = $1`, [booking.id]);
    await db.query(`insert into booking_status_history (booking_id, from_status, to_status) select $1, 'requested', 'confirmed' where not exists (select 1 from booking_status_history where booking_id = $1 and to_status = 'confirmed')`, [booking.id]);
    return booking;
  };

  it("sends nothing until the owner switches it on, then each booking once", async () => {
    const g = await confirm(1, "gclid=abc123");
    const m = await confirm(2, "fbclid=xyz789&utm_campaign=11");
    expect(await reportAdBookings()).toEqual({ sent: 0, failed: 0 });
    expect(sent).toHaveLength(0);
    await setSetting(db, "ads", { capi: true, offline: true });
    const { clearSettingsCache } = (await import("@/server/services/settings")) as { clearSettingsCache?: () => void };
    clearSettingsCache?.();
    expect(await reportAdBookings()).toEqual({ sent: 2, failed: 0 });
    const google = JSON.parse(sent.find((s) => s.url.includes("events:ingest"))!.body);
    expect(google.events[0]).toMatchObject({ adIdentifiers: { gclid: "abc123" }, transactionId: g.reference, conversionValue: g.total_paise / 100, currency: "INR" });
    const meta = sent.find((s) => s.url.includes("/55/events"))!;
    expect(JSON.parse(meta.body).data[0]).toMatchObject({ event_name: "Purchase", event_id: m.reference });
    expect(meta.body).not.toContain("guest2@example.test");
    expect(await reportAdBookings()).toEqual({ sent: 0, failed: 0 });
  });

  it("does not call an ordinary Facebook post an ad", () => {
    expect(adSource(clickFrom(new URLSearchParams("fbclid=xyz789"), 1700000000000)!)).toBeUndefined();
    expect(clickFrom(new URLSearchParams("utm_source=newsletter"), 1)).toBeNull();
  });
});

describe("lead forms", () => {
  const post = (body: unknown, sig?: string) => {
    const raw = JSON.stringify(body);
    return new Request("https://x.test/hook", { method: "POST", body: raw, headers: { "x-hub-signature-256": sig ?? `sha256=${createHmac("sha256", "test-secret").update(raw).digest("hex")}` } });
  };
  const leads = () => db.query<{ full_name: string; source: string; guests_count: number }>(`select full_name, source, guests_count from leads`);

  it("saves a signed Meta lead once and refuses a forged one", async () => {
    const body = { object: "page", entry: [{ changes: [{ field: "leadgen", value: { leadgen_id: "900" } }] }] };
    expect((await metaLead(post(body, "sha256=bad"))).status).toBe(401);
    expect(await leads()).toEqual([]);
    expect((await metaLead(post(body))).status).toBe(200);
    expect((await metaLead(post(body))).status).toBe(200);
    expect(await leads()).toEqual([{ full_name: "Form Person", source: "meta_form", guests_count: 4 }]);
  });

  it("answers Meta's address check only with the right token", async () => {
    const u = (t: string) => new Request(`https://x.test/hook?hub.mode=subscribe&hub.verify_token=${t}&hub.challenge=42`);
    expect(await (await metaVerify(u("verify-me"))).text()).toBe("42");
    expect((await metaVerify(u("wrong"))).status).toBe(403);
  });

  it("saves a Google lead once, ignores its test entry and refuses a wrong key", async () => {
    const send = (over: object) => googleLead(new Request("https://x.test/g", { method: "POST", body: JSON.stringify({ lead_id: "L1", google_key: "form-key", user_column_data: [{ column_id: "FULL_NAME", string_value: "Search Person" }], ...over }) }));
    expect((await send({ google_key: "nope" })).status).toBe(401);
    expect((await send({ is_test: true })).status).toBe(200);
    expect(await leads()).toEqual([]);
    await send({}); await send({});
    expect(await leads()).toHaveLength(1);
  });
});
