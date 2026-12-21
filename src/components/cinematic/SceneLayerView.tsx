"use client";

import { useEffect, useEffectEvent, useRef, type CSSProperties, type ReactNode } from "react";
import type { PlanSlide } from "@/lib/cinematic/resolve";
import type { Tone } from "@/lib/cinematic/scenes";
import { cn } from "@/lib/cn";
import { driftFor, MOBILE_QUERY, slideSources } from "./media";

export interface LayerLook {
  slide: PlanSlide | null;
  tone: Tone;
  overlay: number;
  kenBurns: boolean;
}

/**
 * One painted scene: the atmosphere for its tone, the photograph (art
 * directed for mobile, positioned on its focal point), and the scrim that
 * keeps text readable. Used by the live background, page backdrops and the
 * studio preview. A photograph that fails to load leaves the atmosphere.
 */
export function SceneLayerView({
  slide,
  tone,
  overlay,
  kenBurns,
  priority = false,
  force,
  onReady,
  className,
  children,
}: LayerLook & {
  priority?: boolean;
  /** Preview one form factor regardless of the real viewport (studio). */
  force?: "desktop" | "mobile";
  onReady?: () => void;
  className?: string;
  children?: ReactNode;
}) {
  const settle = useEffectEvent(() => onReady?.());
  useEffect(() => {
    if (!slide) settle();
  }, [slide]);

  return (
    <div className={cn("cine-layer", className)} data-tone={tone} style={{ "--overlay": overlay } as CSSProperties}>
      {slide && (
        <ScenePhoto
          key={`${slide.src}|${slide.mobileSrc ?? ""}|${force ?? ""}`}
          slide={slide}
          kenBurns={kenBurns}
          priority={priority}
          force={force}
          onReady={onReady}
        />
      )}
      <div className="cine-scrim" />
      {children}
    </div>
  );
}

function ScenePhoto({
  slide,
  kenBurns,
  priority,
  force,
  onReady,
}: {
  slide: PlanSlide;
  kenBurns: boolean;
  priority: boolean;
  force?: "desktop" | "mobile";
  onReady?: () => void;
}) {
  const img = useRef<HTMLImageElement>(null);
  const settle = useEffectEvent(() => onReady?.());

  useEffect(() => {
    // An image that finished before hydration fires no load event: check it directly.
    const el = img.current;
    if (!el?.complete) return;
    if (el.naturalWidth === 0) el.dataset.failed = "1";
    settle();
  }, []);

  const { sizes, desktop, mobile } = slideSources(slide);
  const useMobile = force === "mobile";
  const main = useMobile && mobile ? mobile : desktop;
  const focal = useMobile ? (slide.mobileFocal ?? slide.focal) : slide.focal;
  const mFocal = slide.mobileFocal ?? slide.focal;
  const drift = driftFor(slide.id);
  const style = {
    "--fx": `${focal.x}%`,
    "--fy": `${focal.y}%`,
    "--mfx": `${mFocal.x}%`,
    "--mfy": `${mFocal.y}%`,
    "--zoom": slide.zoom,
    "--blur": `${slide.blur}px`,
    "--kbx": drift.x,
    "--kby": drift.y,
  } as CSSProperties;

  return (
    <picture>
      {!force && mobile && <source media={MOBILE_QUERY} srcSet={mobile.srcSet} sizes={sizes} />}
      {/* Art-directed <picture> built from getImageProps (desktop and mobile crops). */}
      <img
        ref={img}
        src={main.src}
        srcSet={main.srcSet}
        sizes={sizes}
        alt=""
        decoding="async"
        loading="eager"
        fetchPriority={priority ? "high" : "auto"}
        draggable={false}
        // Drift only sharp photographs: animating a blurred one re-blurs the whole screen every frame.
        className={cn("cine-img", kenBurns && slide.blur === 0 && "is-kb", slide.blur > 0 && "is-blur", force && "is-forced")}
        style={style}
        onLoad={() => onReady?.()}
        onError={(e) => {
          e.currentTarget.dataset.failed = "1";
          onReady?.();
        }}
      />
    </picture>
  );
}
