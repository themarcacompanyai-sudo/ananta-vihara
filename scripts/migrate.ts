/**
 * Applies pending db/migrations to the PostgreSQL database in DATABASE_URL
 * (for example a new staging Supabase project). Applied files are recorded
 * in schema_migrations, so running it again only applies new ones.
 *
 *   npx tsx --env-file=.env.local scripts/migrate.ts --dry-run   (list what would run)
 *   npx tsx --env-file=.env.local scripts/migrate.ts             (apply)
 *
 * Never applies db/local or the demo seed. Back up a database before running
 * this against anything that holds real data.
 */
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { db } from "@/server/db";
import { runMigrations } from "@/server/db/migrate";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set. This script only targets a hosted PostgreSQL database.");
  const host = new URL(url).hostname;
  const d = await db();
  if (d.driver !== "postgres") throw new Error("Refusing to run: not connected to PostgreSQL.");

  const files = (await readdir(join(process.cwd(), "db/migrations"))).filter((n) => n.endsWith(".sql")).sort();
  const hasTable = (await d.query<{ t: string | null }>(`select to_regclass('public.schema_migrations')::text as t`))[0]?.t;
  const applied = new Set(hasTable ? (await d.query<{ name: string }>(`select name from schema_migrations`)).map((r) => r.name) : []);
  const pending = files.filter((f) => !applied.has(f));

  console.log(`Database host: ${host}`);
  console.log(`Already applied: ${applied.size ? [...applied].sort().join(", ") : "none"}`);
  console.log(`Pending: ${pending.length ? pending.join(", ") : "none"}`);
  if (process.argv.includes("--dry-run") || pending.length === 0) return;

  const ran = await runMigrations(d, { local: false, seedDemo: false });
  console.log(`Applied: ${ran.join(", ")}`);
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  },
);
