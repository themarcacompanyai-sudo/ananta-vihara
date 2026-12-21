"use client";

import { Pause, Play } from "lucide-react";
import { SCENE_KEYS } from "@/lib/cinematic/scenes";
import { useCinemaPlan } from "./BackgroundTransitionProvider";
import { cinema, useCinema } from "./store";

/**
 * Pause or resume the background's slow movement (WCAG 2.2.2). Shown only
 * when something moves on its own: Ken Burns on desktop, or photographs that
 * rotate. Reduced-motion and frugal visitors are already still.
 */
export function MotionToggle({ pauseLabel, playLabel }: { pauseLabel: string; playLabel: string }) {
  const tier = useCinema((s) => s.tier);
  const paused = useCinema((s) => s.paused);
  const { plan } = useCinemaPlan();
  const rotates = SCENE_KEYS.some((k) => plan[k].slides.length > 1 && plan[k].rotateSeconds > 0);
  if (tier === "calm" || tier === "frugal" || (tier === "lite" && !rotates)) return null;
  return (
    <button
      type="button"
      className="cine-motion-toggle"
      aria-pressed={paused}
      aria-label={paused ? playLabel : pauseLabel}
      title={paused ? playLabel : pauseLabel}
      onClick={() => cinema.setPaused(!paused)}
    >
      {paused ? <Play size={14} aria-hidden /> : <Pause size={14} aria-hidden />}
    </button>
  );
}
