import { beforeAll, describe, expect, it } from "vitest";
import { q, q1 } from "@/server/db";
import { freshDb } from "./helpers";

describe("admin console tables", () => {
  beforeAll(async () => {
    await freshDb();
  });

  it("locks every new table behind row level security", async () => {
    const open = await q<{ relname: string }>(
      `select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity and c.relname <> 'schema_migrations'`,
    );
    expect(open.map((r) => r.relname)).toEqual([]);
  });

  it("starts the planner's knowledge base unapproved, one row per circuit temple", async () => {
    const row = await q1<{ n: number; approved: number }>(
      `select count(*)::int as n, count(*) filter (where status = 'approved')::int as approved from planner_kb`,
    );
    expect(row?.n).toBeGreaterThanOrEqual(18);
    expect(row?.approved).toBe(0);
  });

  it("ships no Wi-Fi password, review link, leads or ad figures", async () => {
    const a = await q1<{ value: { wifi: { ssid: string; pass: string }; checkout: { review_link: string } } }>(`select value from site_settings where key = 'automations'`);
    expect([a?.value.wifi.ssid, a?.value.wifi.pass, a?.value.checkout.review_link]).toEqual(["", "", ""]);
    const n = await q1<{ n: number }>(`select ((select count(*) from leads) + (select count(*) from ad_daily) + (select count(*) from content_items))::int as n`);
    expect(n?.n).toBe(0);
  });

  it("finds one guest whatever way the mobile number is written", async () => {
    await q(`insert into guests (full_name, phone) values ('Test Guest', '+91 90000 00001')`);
    const g = await q1<{ phone_key: string }>(`select phone_key from guests where full_name = 'Test Guest'`);
    expect(g?.phone_key).toBe("9000000001");
  });
});
