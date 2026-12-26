import { env } from "../env";
import { runMigrations } from "./migrate";

export type Row = Record<string, unknown>;

export interface Queryable {
  query<T = Row>(text: string, params?: unknown[]): Promise<T[]>;
}

export interface Db extends Queryable {
  exec(text: string): Promise<void>;
  transaction<T>(fn: (tx: Queryable) => Promise<T>): Promise<T>;
  close(): Promise<void>;
  readonly driver: "postgres" | "pglite";
}

const DATE_OID = 1082;
const INT8_OID = 20;
const NUMERIC_OID = 1700;

/**
 * On Vercel, use Supabase's transaction pooler (6543) even if the session
 * pooler (5432) was configured. Paused serverless instances keep their
 * connections open, and in session mode each one holds one of the project's
 * few pooled connections, so a deploy (old and new instances together) runs
 * out of them and pages fail with "max clients reached in session mode".
 */
export function serverlessDatabaseUrl(url: string, onVercel = Boolean(process.env.VERCEL)): string {
  if (!onVercel || !/\.pooler\.supabase\.com:5432\//.test(url)) return url;
  console.warn("[db] DATABASE_URL uses the Supabase session pooler (5432); using the transaction pooler (6543) on Vercel.");
  return url.replace(/\.pooler\.supabase\.com:5432\//, ".pooler.supabase.com:6543/");
}

/**
 * Callers hand JSON columns text that is already JSON, which is what PGlite expects. postgres.js would encode
 * that text a second time and store one long string, so text goes through as it is.
 */
export const jsonType = {
  to: 3802,
  from: [114, 3802],
  serialize: (x: unknown) => (typeof x === "string" ? x : JSON.stringify(x)),
  parse: (x: string): unknown => JSON.parse(x),
};

async function createPostgres(configured: string): Promise<Db> {
  const { default: postgres } = await import("postgres");
  const url = serverlessDatabaseUrl(configured);
  const sql = postgres(url, {
    // One connection per serverless instance unless configured otherwise.
    max: Number(process.env.DATABASE_POOL_MAX ?? (process.env.VERCEL ? 1 : 5)),
    idle_timeout: 20,
    // Supabase transaction pooler (port 6543): no prepared statements, and no pipelining.
    // Pipelined queries on one pooled connection hang or return another query's rows.
    prepare: !/:6543\//.test(url),
    ...(/:6543\//.test(url) ? { max_pipeline: 1 } : {}),
    ssl: /localhost|127\.0\.0\.1/.test(url) ? false : "require",
    types: {
      json: jsonType,
      date: { to: DATE_OID, from: [DATE_OID], serialize: (x: string) => x, parse: (x: string) => x },
      int8: { to: INT8_OID, from: [INT8_OID], serialize: (x: number) => String(x), parse: (x: string) => Number(x) },
      numeric: { to: NUMERIC_OID, from: [NUMERIC_OID], serialize: (x: number) => String(x), parse: (x: string) => Number(x) },
    },
  });
  const wrap = (s: typeof sql): Queryable => ({
    query: async <T,>(text: string, params: unknown[] = []) =>
      (await s.unsafe(text, params as never[])) as unknown as T[],
  });
  return {
    driver: "postgres",
    ...wrap(sql),
    exec: async (text) => {
      await sql.unsafe(text);
    },
    transaction: async (fn) =>
      (await sql.begin(async (tx) => fn(wrap(tx as unknown as typeof sql)))) as never,
    close: () => sql.end(),
  };
}

async function createPglite(dataDir: string | undefined): Promise<Db> {
  const { PGlite, types } = await import("@electric-sql/pglite");
  if (dataDir) await (await import("node:fs/promises")).mkdir(dataDir, { recursive: true });
  const { btree_gist } = await import("@electric-sql/pglite/contrib/btree_gist");
  const pg = await PGlite.create({
    dataDir,
    extensions: { btree_gist },
    parsers: {
      [types.DATE]: (v: string) => v,
      [INT8_OID]: (v: string) => Number(v),
      [NUMERIC_OID]: (v: string) => Number(v),
    },
  });
  // PGlite is single-connection: serialise transactions so concurrent requests
  // queue instead of interleaving statements.
  let chain: Promise<unknown> = Promise.resolve();
  const serial = <T,>(fn: () => Promise<T>): Promise<T> => {
    const next = chain.then(fn, fn);
    chain = next.catch(() => undefined);
    return next;
  };
  return {
    driver: "pglite",
    query: <T,>(text: string, params: unknown[] = []) =>
      serial(async () => (await pg.query<T>(text, params)).rows),
    exec: (text) => serial(async () => void (await pg.exec(text))),
    transaction: (fn) =>
      serial(() =>
        pg.transaction(async (tx) =>
          fn({ query: async <T,>(text: string, params: unknown[] = []) => (await tx.query<T>(text, params)).rows }),
        ),
      ),
    close: () => pg.close(),
  };
}

const g = globalThis as unknown as { __avDb?: Promise<Db> };

/** Shared database handle. Uses Postgres when DATABASE_URL is set, otherwise embedded PGlite. */
export function db(): Promise<Db> {
  if (!g.__avDb) {
    g.__avDb = (async () => {
      const e = env();
      if (e.DATABASE_URL) return createPostgres(e.DATABASE_URL);
      const instance = await createPglite(e.PGLITE_DIR === ":memory:" ? undefined : e.PGLITE_DIR);
      await runMigrations(instance, { local: true, seedDemo: e.APP_ENV === "development" && (e.NODE_ENV !== "test" || process.env.SEED_DEMO === "1") });
      return instance;
    })();
    g.__avDb.catch(() => {
      g.__avDb = undefined;
    });
  }
  return g.__avDb;
}

/** For tests: create an isolated in-memory database. */
export async function createTestDb(opts: { seedDemo?: boolean } = {}): Promise<Db> {
  const instance = await createPglite(undefined);
  await runMigrations(instance, { local: true, seedDemo: opts.seedDemo ?? false });
  return instance;
}

export async function q<T = Row>(text: string, params?: unknown[]): Promise<T[]> {
  return (await db()).query<T>(text, params);
}

export async function q1<T = Row>(text: string, params?: unknown[]): Promise<T | null> {
  const rows = await q<T>(text, params);
  return rows[0] ?? null;
}

export function isExclusionViolation(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { code?: string }).code === "23P01";
}

export function isUniqueViolation(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { code?: string }).code === "23505";
}

/** For tests: route every service call to the given database. */
export function setDb(instance: Db): void {
  g.__avDb = Promise.resolve(instance);
}
