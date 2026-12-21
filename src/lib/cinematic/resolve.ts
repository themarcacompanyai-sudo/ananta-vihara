import { SCENE_KEYS, type SceneKey, type Tone } from "./scenes";
import type { CinematicConfig, CinematicSlide, FocalPoint } from "./schema";

/** What the public site needs to paint one photograph: no admin-only fields. */
export interface PlanSlide {
  id: string;
  src: string;
  mobileSrc: string | null;
  focal: FocalPoint;
  mobileFocal: FocalPoint | null;
  zoom: number;
  blur: number;
  caption_en: string;
  caption_ta: string;
  credit: string;
}

export interface PlanScene {
  crossfadeMs: number;
  rotateSeconds: number;
  overlay: number;
  tone: Tone;
  kenBurns: boolean;
  slides: PlanSlide[];
}

export type CinematicPlan = Record<SceneKey, PlanScene>;

/** A slide is on air when it is switched on and today falls inside its dates (IST calendar days). */
export function isSlideLive(slide: Pick<CinematicSlide, "active" | "startsOn" | "endsOn">, today: string): boolean {
  if (!slide.active) return false;
  if (slide.startsOn && today < slide.startsOn) return false;
  if (slide.endsOn && today > slide.endsOn) return false;
  return true;
}

export const isScheduled = (slide: Pick<CinematicSlide, "startsOn" | "endsOn">) => Boolean(slide.startsOn || slide.endsOn);

/**
 * Resolve the stored configuration into today's plan. A scheduled campaign
 * that is running takes over its scene; otherwise the scene shows its
 * evergreen (undated) photographs. A scene with nothing live shows its
 * painted atmosphere alone.
 */
export function resolvePlan(config: CinematicConfig, today: string): CinematicPlan {
  const plan = {} as CinematicPlan;
  for (const key of SCENE_KEYS) {
    const scene = config.scenes[key];
    const live = scene.slides.filter((s) => isSlideLive(s, today));
    const campaign = live.filter(isScheduled);
    const chosen = campaign.length ? campaign : live;
    plan[key] = {
      crossfadeMs: scene.crossfadeMs,
      rotateSeconds: scene.rotateSeconds,
      overlay: scene.overlay,
      tone: scene.tone,
      kenBurns: scene.kenBurns,
      slides: chosen.map((s) => ({
        id: s.id,
        src: s.src,
        mobileSrc: s.mobileSrc,
        focal: s.focal,
        mobileFocal: s.mobileFocal,
        zoom: s.zoom,
        blur: s.blur,
        caption_en: s.caption_en,
        caption_ta: s.caption_ta,
        credit: s.credit,
      })),
    };
  }
  return plan;
}
