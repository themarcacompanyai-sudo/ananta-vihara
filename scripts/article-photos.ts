/**
 * Gives each article in db/import/article-photos.json its cover photo, with the photographer's credit.
 *   npx tsx --env-file=.env.local scripts/article-photos.ts --dry-run
 *   npx tsx --env-file=.env.local scripts/article-photos.ts
 * Articles that already have a cover picture are never changed. Publish the site first: the photos ship in public/images/articles.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { db } from "@/server/db";

type Photo = { image: string; alt: string; credit: string; creditUrl: string };

async function main() {
  const dry = process.argv.includes("--dry-run");
  const photos = JSON.parse(readFileSync(join(process.cwd(), "db/import/article-photos.json"), "utf8")) as Record<string, Photo>;
  const missing = Object.values(photos).filter((p) => !existsSync(join(process.cwd(), "public", p.image)));
  if (missing.length) throw new Error(`Missing files: ${missing.map((p) => p.image).join(", ")}`);
  const d = await db();
  const waiting = await d.query<{ slug: string }>(
    `select slug from articles where slug = any($1::text[]) and coalesce(cover_image_url, '') = '' order by slug`, [Object.keys(photos)]);
  if (!dry) await d.transaction(async (tx) => {
    for (const { slug } of waiting) {
      const p = photos[slug];
      await tx.query(
        `update articles set cover_image_url = $2, cover_alt_en = $3, cover_credit = $4, cover_credit_url = $5
          where slug = $1 and coalesce(cover_image_url, '') = ''`, [slug, p.image, p.alt, p.credit, p.creditUrl]);
    }
  });
  console.log(`${dry ? "Would set" : "Set"} ${waiting.length} of ${Object.keys(photos).length}: ${waiting.map((w) => w.slug).join(", ")}`);
}

main().then(() => process.exit(0), (e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
