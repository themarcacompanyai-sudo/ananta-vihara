/**
 * Loads db/import/wordpress-posts.json into the configured database as drafts.
 *   npx tsx scripts/import-wordpress.ts            (uses DATABASE_URL, or local PGlite)
 * Stop the dev server first when using local PGlite (it allows one process at a time).
 */
import { readFileSync } from "node:fs";
import { db } from "@/server/db";
import { importLegacyArticles, type LegacyArticle } from "@/server/services/legacy-import";

import { join } from "node:path";

async function main() {
  const file = JSON.parse(readFileSync(join(process.cwd(), "db/import/wordpress-posts.json"), "utf8")) as { articles: LegacyArticle[] };
  const result = await importLegacyArticles(await db(), file.articles);
  console.log(`Imported ${result.imported.length} draft(s); skipped ${result.skipped.length} existing.`);
  if (result.skipped.length) console.log("Skipped:", result.skipped.join(", "));
}

main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
