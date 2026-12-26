import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { jsonType, type Db } from "@/server/db";
import { freshDb } from "./helpers";

let db: Db;
beforeAll(async () => { db = await freshDb(); }, 60_000);

describe("JSON columns", () => {
  it("send text that is already JSON as it is, and encode everything else once", () => {
    expect(jsonType.serialize(JSON.stringify({ a: 1 }))).toBe('{"a":1}');
    expect(jsonType.serialize({ a: 1 })).toBe('{"a":1}');
    expect(jsonType.parse(jsonType.serialize([1, "x"]))).toEqual([1, "x"]);
  });
  it("are unwrapped by the repair when they were encoded twice, and otherwise left alone", async () => {
    const twice = JSON.stringify(JSON.stringify({ days: 2, name: "திருக்கோளூர்" }));
    const once = JSON.stringify({ days: 3 });
    await db.query(`insert into planner_plans (request, free_text, answers, result, voice, locale, staff) values ($1,'',$2,$1,false,'en',false)`, [twice, once]);
    const repair = readFileSync("db/migrations/0012_json_repair.sql", "utf8");
    await db.exec(repair);
    await db.exec(repair);
    const [row] = await db.query<{ request: unknown; answers: unknown; result: unknown }>(`select request, answers, result from planner_plans`);
    expect(row).toEqual({ request: { days: 2, name: "திருக்கோளூர்" }, answers: { days: 3 }, result: { days: 2, name: "திருக்கோளூர்" } });
  });
});
