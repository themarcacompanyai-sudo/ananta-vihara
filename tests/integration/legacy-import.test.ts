import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { freshDb } from "./helpers";
import { importLegacyArticles, type LegacyArticle } from "@/server/services/legacy-import";
import { listPublishedArticles } from "@/server/services/content";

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
    const a = bySlug.get(slug);
    expect(a, r.destination).toBeDefined();
    expect(section).toBe(sectionFor(a!.category));
  }
  expect(new Set(LEGACY_REDIRECTS.map((r) => r.source)).size).toBe(LEGACY_REDIRECTS.length);
  expect(LEGACY_REDIRECTS.some((r) => r.source === r.destination)).toBe(false);
});
