"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/cn";
import { loadScrollKit } from "./gsap";
import { useCinema } from "./store";

/**
 * A framed photograph that moves slightly slower than the page, for depth.
 * Desktop only: on touch, reduced-motion, frugal or paused it simply sits still.
 */
export function ParallaxImage({
  src,
  alt,
  sizes,
  className,
  imageClassName,
  strength = 12,
}: {
  src: string;
  alt: string;
  sizes: string;
  className?: string;
  imageClassName?: string;
  /** Total travel in percent of the frame height. */
  strength?: number;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const tier = useCinema((s) => s.tier);
  const paused = useCinema((s) => s.paused);

  useEffect(() => {
    if (tier !== "full" || paused || !frame.current || !inner.current) return;
    let dead = false;
    let revert = () => {};
    const target = inner.current;
    const trigger = frame.current;
    loadScrollKit().then(({ gsap }) => {
      if (dead) return;
      const tween = gsap.fromTo(
        target,
        { yPercent: -strength / 2 },
        { yPercent: strength / 2, ease: "none", scrollTrigger: { trigger, start: "top bottom", end: "bottom top", scrub: 0.6 } },
      );
      revert = () => {
        tween.scrollTrigger?.kill();
        tween.revert();
      };
    });
    return () => {
      dead = true;
      revert();
    };
  }, [tier, paused, strength]);

  return (
    <div ref={frame} className={cn("relative overflow-hidden", className)}>
      <div ref={inner} className="absolute inset-x-0 -inset-y-[8%] will-change-transform">
        <Image src={src} alt={alt} fill sizes={sizes} className={cn("object-cover photo-grade", imageClassName)} />
      </div>
    </div>
  );
}
