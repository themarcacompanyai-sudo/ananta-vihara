"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { sceneForPath } from "@/lib/cinematic/scenes";
import { stripLocale } from "@/lib/i18n";
import { useCinemaPlan } from "./BackgroundTransitionProvider";
import { SceneLayerView, type LayerLook } from "./SceneLayerView";
import { preloadSlide } from "./media";
import { useCinema, type MotionTier } from "./store";

interface Target extends LayerLook {
  key: string;
  crossfadeMs: number;
  caption: string;
}
interface Layer extends Target {
  id: number;
  initial: boolean;
}

const MAX_LAYERS = 3;

/**
 * The living wallpaper: one fixed, full-viewport stack of scene layers
 * behind every public page. When the scene changes (new page, or a homepage
 * chapter scrolls into view) a new layer is mounted on top, waits for its
 * photograph, and crossfades in over the old one, which is then removed.
 * Nothing is ever swapped abruptly.
 */
export function CinematicBackground() {
  const { plan, locale } = useCinemaPlan();
  const pathname = usePathname() ?? "/";
  const tier = useCinema((s) => s.tier);
  const paused = useCinema((s) => s.paused);
  const section = useCinema((s) => s.section);

  const routeScene = sceneForPath(stripLocale(pathname));
  const sceneKey = tier !== "frugal" && section && section.path === pathname ? section.scene : routeScene;
  const scene = plan[sceneKey];

  // Optional rotation between several photographs of the same scene.
  const rotate = scene.slides.length > 1 && scene.rotateSeconds > 0 && !paused && (tier === "full" || tier === "lite");
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!rotate) return;
    const id = window.setInterval(() => {
      if (!document.hidden) setTick((t) => t + 1);
    }, scene.rotateSeconds * 1000);
    return () => window.clearInterval(id);
  }, [rotate, scene.rotateSeconds, sceneKey]);
  const slide = scene.slides.length ? scene.slides[tick % scene.slides.length] : null;
  const upcoming = scene.slides.length > 1 ? scene.slides[(tick + 1) % scene.slides.length] : null;

  useEffect(() => {
    if (upcoming && rotate) preloadSlide(upcoming);
  }, [upcoming, rotate]);

  const target = useMemo<Target>(
    () => ({
      key: `${sceneKey}:${slide?.id ?? "atmosphere"}`,
      slide,
      tone: scene.tone,
      overlay: scene.overlay,
      kenBurns: scene.kenBurns,
      crossfadeMs: scene.crossfadeMs,
      caption: slide ? (locale === "ta" && slide.caption_ta ? slide.caption_ta : slide.caption_en) : "",
    }),
    [sceneKey, slide, scene, locale],
  );

  const seq = useRef(0);
  const [layers, setLayers] = useState<Layer[]>(() => [{ ...target, id: 0, initial: true }]);

  useEffect(() => {
    // A short settle so a fast scroll through several chapters does not queue every scene.
    const timer = window.setTimeout(() => {
      const id = ++seq.current;
      setLayers((ls) => (ls[ls.length - 1].key === target.key ? ls : [...ls.slice(-(MAX_LAYERS - 1)), { ...target, id, initial: false }]));
    }, 90);
    return () => window.clearTimeout(timer);
  }, [target]);

  const settled = useCallback((id: number) => {
    setLayers((ls) => {
      const i = ls.findIndex((l) => l.id === id);
      return i > 0 ? ls.slice(i) : ls;
    });
  }, []);


  const top = layers[layers.length - 1];
  return (
    <div id="cine-bg" className="cine-root" aria-hidden="true" data-scene={sceneKey} data-layer={top.key}>
      <div id="cine-drift" className="cine-drift">
        {layers.map((layer) => (
          <BackgroundLayer key={layer.id} layer={layer} tier={tier} onSettled={settled} />
        ))}
      </div>
      <div className="cine-grain" />
      {top.caption && (
        <p key={top.id} className="cine-caption">
          {top.caption}
        </p>
      )}
    </div>
  );
}

function BackgroundLayer({ layer, tier, onSettled }: { layer: Layer; tier: MotionTier; onSettled: (id: number) => void }) {
  const [ready, setReady] = useState(layer.initial);
  useEffect(() => {
    if (ready) return;
    // Never wait on a slow photograph for long: fade to the atmosphere, the photo follows.
    const t = window.setTimeout(() => setReady(true), 900);
    return () => window.clearTimeout(t);
  }, [ready]);

  const quick = tier === "calm" || tier === "frugal";
  const blur = tier === "full";
  return (
    <motion.div
      className="cine-stack"
      initial={layer.initial ? false : { opacity: 0, ...(blur ? { filter: "blur(8px)" } : {}) }}
      animate={ready ? { opacity: 1, ...(blur ? { filter: "blur(0px)" } : {}) } : undefined}
      transition={{ duration: quick ? 0.45 : layer.crossfadeMs / 1000, ease: [0.45, 0, 0.2, 1] }}
      onAnimationComplete={() => onSettled(layer.id)}
    >
      <SceneLayerView
        slide={layer.slide}
        tone={layer.tone}
        overlay={layer.overlay}
        kenBurns={layer.kenBurns}
        priority={layer.initial}
        onReady={() => setReady(true)}
      />
    </motion.div>
  );
}
