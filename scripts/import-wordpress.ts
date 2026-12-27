/**
 * Loads db/import/wordpress-posts.json into the configured database.
 *   npx tsx --env-file=.env.local scripts/import-wordpress.ts                              (as drafts)
 *   npx tsx --env-file=.env.local scripts/import-wordpress.ts --publish-as owner@site.com  (live, approved by that super admin)
 * Existing articles are never changed. Stop the dev server first when using local PGlite (it allows one process at a time).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { db } from "@/server/db";
import { HELD_BACK, importLegacyArticles, type LegacyArticle } from "@/server/services/legacy-import";

async function main() {
  const file = JSON.parse(readFileSync(join(process.cwd(), "db/import/wordpress-posts.json"), "utf8")) as { articles: LegacyArticle[] };
  const d = await db();
  const at = process.argv.indexOf("--publish-as");
  let owner: string | undefined;
  if (at > 0) {
    const [row] = await d.query<{ id: string }>(
      `select p.id from profiles p join user_roles ur on ur.user_id = p.id
        where lower(p.email) = lower($1) and p.is_staff and p.is_active and ur.role_key = 'super_admin'`,
      [process.argv[at + 1] ?? ""],
    );
    if (!row) throw new Error("--publish-as needs the email of an active super admin.");
    owner = row.id;
  }
  const result = await importLegacyArticles(d, file.articles, owner);
  console.log(`Imported ${result.imported.length} ${owner ? "article(s), published" : "draft(s)"}; skipped ${result.skipped.length} existing.`);
  if (owner) console.log("Held back as drafts:", result.imported.filter((s) => HELD_BACK.has(s)).join(", ") || "none");
  if (result.skipped.length) console.log("Skipped:", result.skipped.join(", "));
}

main().then(() => process.exit(0), (e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
