/**
 * Cinematic Media Studio storage: versioned background configurations.
 * Publishing and restoring both append a version; the newest is live.
 */
import "server-only";
import type { z } from "zod";
import { db, q, q1 } from "../db";
import { conflict, notFound, AppError } from "../errors";
import { audit, type AuditActor } from "./audit";
import { todayIST } from "@/lib/dates";
import { DEFAULT_CINEMATIC_CONFIG } from "@/lib/cinematic/defaults";
import { resolvePlan, type CinematicPlan } from "@/lib/cinematic/resolve";
import { cinematicConfigSchema, type CinematicConfig, type cinematicRestoreSchema, type cinematicSaveSchema } from "@/lib/cinematic/schema";
import { SCENE_KEYS } from "@/lib/cinematic/scenes";

export interface LiveCinematic {
  /** null while the built-in configuration is in use. */
  version: number | null;
  config: CinematicConfig;
  publishedAt: string | null;
}

export interface CinematicVersionRow {
  version: number;
  note: string;
  restored_from: number | null;
  /** ISO timestamp. */
  created_at: string;
  author: string | null;
}

/** Drivers return timestamptz as Date; callers (and client components) get ISO strings. */
const iso = (v: unknown): string => (v instanceof Date ? v.toISOString() : new Date(String(v)).toISOString());

const TTL_MS = 30_000;
const cache = globalThis as unknown as { __avCinematic?: { at: number; value: Promise<LiveCinematic> } };

export function resetCinematicCache(): void {
  cache.__avCinematic = undefined;
}

function parseStored(version: number, raw: unknown): CinematicConfig {
  const parsed = cinematicConfigSchema.safeParse(raw);
  if (parsed.success) return parsed.data;
  throw new AppError("invalid_config", `Version ${version} no longer passes validation: ${parsed.error.issues[0]?.message ?? "unknown problem"}.`, 422);
}

async function readLive(): Promise<LiveCinematic> {
  const row = await q1<{ version: number; config: unknown; created_at: unknown }>(
    `select version, config, created_at from cinematic_versions order by version desc limit 1`,
  );
  if (!row) return { version: null, config: DEFAULT_CINEMATIC_CONFIG, publishedAt: null };
  try {
    return { version: row.version, config: parseStored(row.version, row.config), publishedAt: iso(row.created_at) };
  } catch (e) {
    console.error("[cinematic] live configuration is invalid; showing the built-in one", e);
    return { version: row.version, config: DEFAULT_CINEMATIC_CONFIG, publishedAt: iso(row.created_at) };
  }
}

/** The live configuration. Cached briefly per server instance; publishing clears it. */
export function getLiveCinematic(opts: { fresh?: boolean } = {}): Promise<LiveCinematic> {
  const now = Date.now();
  const hit = cache.__avCinematic;
  if (!opts.fresh && hit && now - hit.at < TTL_MS) return hit.value;
  const value = readLive();
  cache.__avCinematic = { at: now, value };
  value.catch(() => {
    if (cache.__avCinematic?.value === value) cache.__avCinematic = undefined;
  });
  return value;
}

/**
 * Today's background plan for the public site. The background is
 * decoration: if the database cannot be read, the site falls back to the
 * built-in plan rather than failing the page.
 */
export async function getCinematicPlan(today: string = todayIST()): Promise<CinematicPlan> {
  try {
    return resolvePlan((await getLiveCinematic()).config, today);
  } catch (e) {
    console.error("[cinematic] could not load the configuration; using the built-in plan", e);
    return resolvePlan(DEFAULT_CINEMATIC_CONFIG, today);
  }
}

export async function listCinematicVersions(limit = 25): Promise<CinematicVersionRow[]> {
  const rows = await q<Omit<CinematicVersionRow, "created_at"> & { created_at: unknown }>(
    `select v.version, v.note, v.restored_from, v.created_at, coalesce(nullif(p.full_name, ''), p.email) as author
       from cinematic_versions v left join profiles p on p.id = v.created_by
      order by v.version desc limit $1`,
    [limit],
  );
  return rows.map((r) => ({ ...r, created_at: iso(r.created_at) }));
}

export async function getCinematicVersion(version: number): Promise<{ version: number; config: CinematicConfig }> {
  const row = await q1<{ version: number; config: unknown }>(`select version, config from cinematic_versions where version = $1`, [version]);
  if (!row) throw notFound("Version");
  return { version: row.version, config: parseStored(row.version, row.config) };
}

function summary(config: CinematicConfig) {
  return Object.fromEntries(
    SCENE_KEYS.map((k) => [k, { slides: config.scenes[k].slides.length, live: config.scenes[k].slides.filter((s) => s.active).length }]),
  );
}

const staleMessage = (live: number | null) =>
  live === null
    ? "The published configuration changed while you were editing. Reload the studio, then reapply your changes."
    : `Version ${live} was published while you were editing. Reload the studio to see it, then reapply your changes.`;

type Tx = { query<T>(text: string, params?: unknown[]): Promise<T[]> };

async function lockAndCheck(tx: Tx, baseVersion: number | null): Promise<void> {
  // Serialise publishers; readers are not blocked.
  await tx.query(`lock table cinematic_versions in exclusive mode`);
  const live = (await tx.query<{ version: number }>(`select version from cinematic_versions order by version desc limit 1`))[0]?.version ?? null;
  if (live !== baseVersion) throw conflict("stale_version", staleMessage(live));
}

/** Publish a new configuration. baseVersion must be the version the editor started from. */
export async function saveCinematic(input: z.infer<typeof cinematicSaveSchema>, actor: AuditActor): Promise<{ version: number }> {
  const d = await db();
  const version = await d.transaction(async (tx) => {
    await lockAndCheck(tx, input.baseVersion);
    const row = (
      await tx.query<{ version: number }>(
        `insert into cinematic_versions (config, note, created_by) values ($1::jsonb, $2, $3) returning version`,
        [JSON.stringify(input.config), input.note, actor.id],
      )
    )[0];
    await audit(actor, "cinematic.published", "cinematic_version", String(row.version), { after: { note: input.note, base: input.baseVersion, scenes: summary(input.config) } }, tx);
    return row.version;
  });
  resetCinematicCache();
  return { version };
}

/** Make an earlier version live again, as a new version (history is never rewritten). */
export async function restoreCinematic(input: z.infer<typeof cinematicRestoreSchema>, actor: AuditActor): Promise<{ version: number }> {
  const d = await db();
  const version = await d.transaction(async (tx) => {
    await lockAndCheck(tx, input.baseVersion);
    const source = (await tx.query<{ config: unknown }>(`select config from cinematic_versions where version = $1`, [input.version]))[0];
    if (!source) throw notFound("Version");
    const config = parseStored(input.version, source.config);
    const row = (
      await tx.query<{ version: number }>(
        `insert into cinematic_versions (config, note, restored_from, created_by) values ($1::jsonb, $2, $3, $4) returning version`,
        [JSON.stringify(config), `Restored version ${input.version}`, input.version, actor.id],
      )
    )[0];
    await audit(actor, "cinematic.restored", "cinematic_version", String(row.version), { before: { version: input.baseVersion }, after: { restored_from: input.version } }, tx);
    return row.version;
  });
  resetCinematicCache();
  return { version };
}
