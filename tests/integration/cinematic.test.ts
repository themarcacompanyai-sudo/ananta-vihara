import { afterEach, expect, it } from "vitest";
import { freshDb } from "./helpers";
import type { Db } from "@/server/db";
import { DEFAULT_CINEMATIC_CONFIG } from "@/lib/cinematic/defaults";
import { SCENE_KEYS } from "@/lib/cinematic/scenes";
import { cinematicSaveSchema, type CinematicConfig } from "@/lib/cinematic/schema";
import {
  getCinematicPlan,
  getCinematicVersion,
  getLiveCinematic,
  listCinematicVersions,
  resetCinematicCache,
  restoreCinematic,
  saveCinematic,
} from "@/server/services/cinematic";

const actor = { id: null, email: "editor@test" };
let db: Db | undefined;

afterEach(async () => {
  resetCinematicCache();
  await db?.close();
  db = undefined;
});

/** The built-in configuration with every live image confirmed, as an editor would publish it. */
function confirmed(): CinematicConfig {
  const config = structuredClone(DEFAULT_CINEMATIC_CONFIG);
  for (const k of SCENE_KEYS) config.scenes[k].slides = config.scenes[k].slides.map((s) => ({ ...s, rightsConfirmed: true }));
  return config;
}

const save = (baseVersion: number | null, config: CinematicConfig, note = "") =>
  saveCinematic(cinematicSaveSchema.parse({ baseVersion, note, config }), actor);

it("serves the built-in configuration until a version is published", async () => {
  db = await freshDb();
  const live = await getLiveCinematic({ fresh: true });
  expect(live.version).toBeNull();
  expect(live.config).toEqual(DEFAULT_CINEMATIC_CONFIG);
  const plan = await getCinematicPlan("2027-01-01");
  expect(plan.hero.slides[0]?.src).toBe("/images/property/courtyard-2.jpeg");
  expect(plan.festivals.slides).toEqual([]);
});

it("publishes versions, refuses stale editors and restores history as a new version", async () => {
  db = await freshDb();
  const first = await save(null, confirmed(), "First cut");
  expect(first.version).toBeGreaterThan(0);
  expect((await getLiveCinematic()).version).toBe(first.version);

  // A second editor who started from the built-in configuration is told to reload.
  await expect(save(null, confirmed())).rejects.toMatchObject({ status: 409, code: "stale_version" });

  const darker = confirmed();
  darker.scenes.hero.overlay = 0.8;
  darker.scenes.festivals.tone = "night";
  const second = await save(first.version, darker, "Darker hero");
  const live = await getLiveCinematic();
  expect(live.version).toBe(second.version);
  expect(live.config.scenes.hero.overlay).toBe(0.8);
  expect(typeof live.publishedAt).toBe("string");

  const restored = await restoreCinematic({ version: first.version, baseVersion: second.version }, actor);
  expect(restored.version).toBeGreaterThan(second.version);
  const after = await getLiveCinematic();
  expect(after.version).toBe(restored.version);
  expect(after.config.scenes.hero.overlay).toBe(DEFAULT_CINEMATIC_CONFIG.scenes.hero.overlay);

  const history = await listCinematicVersions();
  expect(history.map((v) => v.version)).toEqual([restored.version, second.version, first.version]);
  expect(history[0].restored_from).toBe(first.version);
  expect(history[2].note).toBe("First cut");
  expect(Number.isNaN(Date.parse(history[0].created_at))).toBe(false);

  expect((await getCinematicVersion(second.version)).config.scenes.festivals.tone).toBe("night");
  await expect(getCinematicVersion(9999)).rejects.toMatchObject({ status: 404 });
  await expect(restoreCinematic({ version: first.version, baseVersion: first.version }, actor)).rejects.toMatchObject({ status: 409 });

  const actions = await db.query<{ action: string }>(`select action from audit_logs where entity_type = 'cinematic_version' order by entity_id::int`);
  expect(actions.map((a) => a.action)).toEqual(["cinematic.published", "cinematic.published", "cinematic.restored"]);
});

it("rejects a publish with unconfirmed live images before it reaches the database", () => {
  expect(cinematicSaveSchema.safeParse({ baseVersion: null, note: "", config: DEFAULT_CINEMATIC_CONFIG }).success).toBe(false);
});
