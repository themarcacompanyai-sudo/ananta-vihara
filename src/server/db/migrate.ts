import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { Db } from "./index";

const root = () => process.env.AV_ROOT ?? process.cwd();

async function sqlFiles(dir: string): Promise<{ name: string; sql: string }[]> {
  const full = path.join(root(), dir);
  const names = (await readdir(full)).filter((n) => n.endsWith(".sql")).sort();
  return Promise.all(names.map(async (name) => ({ name, sql: await readFile(path.join(full, name), "utf8") })));
}

/**
 * Applies pending migrations in order, each in its own transaction.
 * local: also applies db/local (Supabase compatibility shim for PGlite).
 * seedDemo: applies db/seed/dev_demo.sql once (development only).
 */
export async function runMigrations(db: Db, opts: { local: boolean; seedDemo: boolean }): Promise<string[]> {
  await db.exec(`create table if not exists schema_migrations (
    name text primary key, applied_at timestamptz not null default now())`);
  const applied = new Set(
    (await db.query<{ name: string }>("select name from schema_migrations")).map((r) => r.name),
  );
  const files = [
    ...(opts.local ? (await sqlFiles("db/local")).map((f) => ({ ...f, name: `local/${f.name}` })) : []),
    ...(await sqlFiles("db/migrations")),
    ...(opts.seedDemo ? [{ name: "seed/dev_demo.sql", sql: await readFile(path.join(root(), "db/seed/dev_demo.sql"), "utf8") }] : []),
  ];
  const ran: string[] = [];
  for (const f of files) {
    if (applied.has(f.name)) continue;
    if (f.name.startsWith("seed/") && process.env.NODE_ENV === "production" && process.env.APP_ENV !== "development") {
      throw new Error("Refusing to apply demo seed in production.");
    }
    await db.exec(`begin;\n${f.sql}\n;insert into schema_migrations (name) values ('${f.name.replace(/'/g, "''")}');\ncommit;`);
    ran.push(f.name);
  }
  return ran;
}
