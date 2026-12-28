import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/server/db";
import { HERO_MEDIA, PLACES_MEDIA, siteMedia } from "@/components/av/media";
import { adState } from "@/lib/domain/home-ad";
import { addDays, todayIST } from "@/lib/dates";
import { homeAdsBoard } from "@/server/console/home-ads";
import { picturesBoard, pictureUse } from "@/server/console/pictures";
import { getSettings } from "@/server/services/settings";
import { liveHomeAds } from "@/server/services/home-ads";
import { consoleStaff, freshDb } from "./helpers";

let db: Db;
let me: Awaited<ReturnType<typeof consoleStaff>>;
beforeEach(async () => {
  db = await freshDb();
  me = await consoleStaff(db);
});
const OWN = "/images/banners/devotees.webp"; // not used by any seeded record
const ad = (more: object = {}) => ({ image_url: OWN, image_width: 1200, image_height: 600, image_alt: "The terrace", is_on: true, ...more });

describe("homepage pictures", () => {
  it("changes one picture, keeps the others, and goes back to the original", async () => {
    await me.run("pictures.slot", { slot: "places.1", url: OWN });
    const m = siteMedia((await getSettings()).site_pictures);
    expect([m.places[1], m.places[0], m.hero[0][0]]).toEqual([OWN, PLACES_MEDIA[0], HERO_MEDIA[0][0]]);
    expect(await pictureUse(OWN)).toBe("the homepage");
    await me.run("pictures.slot", { slot: "places.1", url: null });
    expect((await getSettings()).site_pictures).toEqual({});
  });
  it("refuses pictures from other websites and slots that don't exist", async () => {
    await expect(me.run("pictures.slot", { slot: "places.1", url: "https://example.org/a.jpg" })).rejects.toThrow();
    await expect(me.run("pictures.slot", { slot: "nope", url: OWN })).rejects.toThrow();
  });
});

describe("article, temple and festival pictures", () => {
  it("sets and removes a cover with its credit, without changing the status", async () => {
    const [a] = await db.query<{ id: string }>(`insert into articles (slug, title_en) values ('a-walk', 'A walk') returning id`);
    const [t] = await db.query<{ id: string }>(`select id from temples where not is_demo limit 1`);
    const credit = { credit: "Photo: A. Person, CC BY 4.0", creditUrl: "https://commons.wikimedia.org/wiki/File:X.jpg" };
    await me.run("pictures.cover", { kind: "article", id: a.id, url: OWN, alt: "The terrace", altTa: "மாடி", ...credit });
    await me.run("pictures.cover", { kind: "temple", id: t.id, url: OWN, alt: "The tower", ...credit });
    const covers = (await picturesBoard()).covers;
    expect(covers.find((c) => c.id === a.id)).toMatchObject({ url: OWN, alt: "The terrace", altTa: "மாடி", status: "draft", ...credit });
    expect(covers.find((c) => c.id === t.id)).toMatchObject({ url: OWN, alt: "The tower", ...credit });
    await expect(me.run("pictures.cover", { kind: "article", id: a.id, url: OWN, alt: "" })).rejects.toThrow("Describe");
    await me.run("pictures.cover", { kind: "article", id: a.id, url: null });
    expect((await picturesBoard()).covers.find((c) => c.id === a.id)).toMatchObject({ url: null, alt: "", credit: "", creditUrl: "" });
  });
});

describe("homepage ad", () => {
  it("shows only ads that are on and in date", async () => {
    const today = todayIST();
    expect(await liveHomeAds()).toEqual([]);
    const { id } = await me.run<{ id: string }>("homead.save", ad({ title_en: "Now", ends_on: today }));
    await me.run("homead.save", ad({ title_en: "Later", starts_on: addDays(today, 1) }));
    await me.run("homead.save", ad({ title_en: "Off", is_on: false }));
    expect((await liveHomeAds()).map((a) => a.title_en)).toEqual(["Now"]);
    expect(await liveHomeAds(addDays(today, 1)).then((l) => l.map((a) => a.title_en))).toEqual(["Later"]);
    expect((await homeAdsBoard()).ads.map((a) => a.state).sort()).toEqual(["off", "scheduled", "showing"]);
    await me.run("homead.toggle", { id, on: false });
    expect(await liveHomeAds()).toEqual([]);
    await me.run("homead.delete", { id });
    expect((await homeAdsBoard()).ads).toHaveLength(2);
  });
  it("refuses unsafe links, wrong dates and staff without access", async () => {
    await expect(me.run("homead.save", ad({ link_url: "javascript:alert(1)" }))).rejects.toThrow();
    await expect(me.run("homead.save", ad({ link_url: "//evil.example" }))).rejects.toThrow();
    await expect(me.run("homead.save", ad({ starts_on: "2026-05-02", ends_on: "2026-05-01" }))).rejects.toThrow();
    await expect((await consoleStaff(db, "receptionist")).run("homead.save", ad())).rejects.toThrow("forbidden");
  });
  it("knows its state on each day", () => {
    const a = { is_on: true, starts_on: "2026-05-01", ends_on: "2026-05-03" };
    expect(["2026-04-30", "2026-05-01", "2026-05-03", "2026-05-04"].map((d) => adState(a, d))).toEqual(["scheduled", "showing", "showing", "ended"]);
  });
});
