import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { freshDb } from "./helpers";
import { HELD_BACK, importLegacyArticles, openingLines, tidyBody, type LegacyArticle } from "@/server/services/legacy-import";
import { getPublishedArticle, listPublishedArticles } from "@/server/services/content";

const data = JSON.parse(readFileSync("db/import/wordpress-posts.json", "utf8")) as { articles: LegacyArticle[] };

it("imports every old article as an unpublished, unverified draft, idempotently", async () => {
  const db = await freshDb();
  const first = await importLegacyArticles(db, data.articles);
  expect(first.imported).toHaveLength(data.articles.length);
  const rows = await db.query<{ status: string; review_notes: string; n: number }>(
    `select a.status, a.review_notes, (select count(*)::int from article_sources s where s.article_id = a.id and not s.verified) as n
       from articles a where a.slug = any($1)`,
    [data.articles.map((a) => a.slug)],
  );
  expect(rows).toHaveLength(data.articles.length);
  expect(rows.every((r) => r.status === "draft" && r.n === 1 && r.review_notes.includes("UNVERIFIED"))).toBe(true);
  expect(await listPublishedArticles()).toHaveLength(0);
  const again = await importLegacyArticles(db, data.articles);
  expect(again.imported).toHaveLength(0);
  expect(again.skipped).toHaveLength(data.articles.length);
});

it("publishes them only with the owner's approval, and never claims they were checked", async () => {
  const db = await freshDb();
  const owner = "00000000-0000-4000-8000-0000000000aa";
  await db.query("insert into auth.users (id, email) values ($1, 'owner@example.com')", [owner]);
  await db.query("insert into profiles (id, email, is_staff) values ($1, 'owner@example.com', true) on conflict (id) do nothing", [owner]);
  await importLegacyArticles(db, data.articles, owner);
  expect(await listPublishedArticles({ limit: 100 })).toHaveLength(data.articles.length - HELD_BACK.size);
  for (const slug of HELD_BACK) expect(await getPublishedArticle(slug)).toBeNull();
  const a = (await getPublishedArticle("adhinatha-perumal-temple-alwarthirunagari-guide"))!;
  expect(a.from_old_site).toBe(true);
  expect(a.sources).toEqual([]);
  expect(new Date(a.published_at).getFullYear()).toBe(2026);
  expect(new Date(a.published_at).getTime()).toBeLessThan(Date.now());
});

it("tidies what the export broke and keeps the wording", () => {
  expect(tidyBody("## X Temple,\n\n-   ·   From    ·   Distance    ·   Route\n-   ·     Tirunelveli      ·     ~26 km      ·     Bus / Taxi  \n\n###\n\nEnd here.    Next Post\n- All Posts")).toBe("## X Temple\n\n- **Tirunelveli:** ~26 km, Bus / Taxi\n\nEnd here.");
  expect(tidyBody("## Temple Open Hours: 6:00 AM – 8:00 PM 📞 Temple Contact: +91 1")).toBe("## Temple open hours\n\n6:00 AM – 8:00 PM\n\n**Temple contact:** +91 1");
  for (const a of data.articles) {
    const body = tidyBody(a.body_en);
    expect(body, a.slug).not.toMatch(/·\s{2,}|📞|All Posts|\u200b|^#+\s*$/m);
    expect(openingLines(body).length, a.slug).toBeGreaterThan(60);
    expect(openingLines(body), a.slug).not.toMatch(/^BLOGS|\*\*/);
    // Nothing but table furniture, contact labels and page leftovers may go missing.
    expect(body.length, a.slug).toBeGreaterThan(a.body_en.replace(/\s+/g, " ").replace(/ Next Post.*$/, "").length * 0.9);
  }
});

it("contains no links to staging, theme-vendor or old internal URLs", () => {
  for (const a of data.articles) {
    expect(a.body_en).not.toMatch(/hostingersite\.com|royal-elementor-addons|\]\(https?:\/\/anantavihara\.com/);
    expect(a.title_en).not.toMatch(/^Stay (Near|Close)/i);
  }
});

it("redirects every imported article to the section that serves its category", async () => {
  const { LEGACY_REDIRECTS } = await import("@/lib/legacy-redirects");
  const { sectionFor } = await import("@/lib/collections");
  const bySlug = new Map(data.articles.map((a) => [a.slug, a]));
  const articleRedirects = LEGACY_REDIRECTS.filter((r) => r.kind === "article");
  expect(articleRedirects.length).toBe(data.articles.length + 1); // + the unimported duplicate
  for (const r of articleRedirects) {
    const [, section, slug] = r.destination.split("/");
    if (!slug) {
      expect(HELD_BACK.has(r.source.slice(1)), r.source).toBe(true);
      continue;
    }
    const a = bySlug.get(slug);
    expect(a, r.destination).toBeDefined();
    expect(section).toBe(sectionFor(a!.category));
  }
  expect(new Set(LEGACY_REDIRECTS.map((r) => r.source)).size).toBe(LEGACY_REDIRECTS.length);
  expect(LEGACY_REDIRECTS.some((r) => r.source === r.destination)).toBe(false);
});
