import { useSyncExternalStore } from "react";
import type { SceneKey } from "@/lib/cinematic/scenes";

/**
 * Motion tiers, chosen before first paint by the inline script in
 * MotionTierScript and refined after hydration:
 * - full:   fine pointer, capable device: crossfades, Ken Burns, parallax.
 * - lite:   touch devices: crossfades, no continuous zoom or parallax.
 * - calm:   prefers-reduced-motion: short crossfades only.
 * - frugal: Save-Data, slow network or a low-memory device: one static
 *           background per page, no scroll-driven changes.
 */
export type MotionTier = "full" | "lite" | "calm" | "frugal";
const TIERS: readonly MotionTier[] = ["full", "lite", "calm", "frugal"];

export interface CinemaState {
  tier: MotionTier;
  /** Visitor paused background motion (WCAG 2.2.2). Persisted in localStorage. */
  paused: boolean;
  /** The chapter currently on screen, tied to the page it belongs to. */
  section: { path: string; scene: SceneKey } | null;
}

const SERVER_STATE: CinemaState = { tier: "lite", paused: false, section: null };
let state: CinemaState | null = null;
const listeners = new Set<() => void>();

function readInitial(): CinemaState {
  const d = document.documentElement.dataset;
  const tier = TIERS.includes(d.motion as MotionTier) ? (d.motion as MotionTier) : "lite";
  return { tier, paused: d.motionPaused === "1", section: null };
}

function current(): CinemaState {
  if (!state) state = readInitial();
  return state;
}

function set(patch: Partial<CinemaState>) {
  state = { ...current(), ...patch };
  listeners.forEach((l) => l());
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export const cinema = {
  get: current,
  setSection(path: string, scene: SceneKey) {
    const s = current().section;
    if (s && s.path === path && s.scene === scene) return;
    set({ section: { path, scene } });
  },
  setPaused(paused: boolean) {
    try {
      localStorage.setItem("av-motion", paused ? "paused" : "play");
    } catch {
      /* private mode: the choice lasts for this page only */
    }
    if (paused) document.documentElement.dataset.motionPaused = "1";
    else delete document.documentElement.dataset.motionPaused;
    set({ paused });
  },
  setTier(tier: MotionTier) {
    document.documentElement.dataset.motion = tier;
    if (tier === "calm" || tier === "frugal") document.documentElement.classList.remove("rv");
    set({ tier });
  },
};

/** Read a slice of the cinema state. Selectors must return primitives or existing references. */
export function useCinema<T>(selector: (s: CinemaState) => T): T {
  return useSyncExternalStore(
    subscribe,
    () => selector(current()),
    () => selector(SERVER_STATE),
  );
}
