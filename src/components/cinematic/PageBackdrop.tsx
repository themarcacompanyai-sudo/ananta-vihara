"use client";

import Image from "next/image";
import { useEffect, useRef, type CSSProperties } from "react";
import { isAllowedImageSrc } from "@/lib/cinematic/schema";
import type { Tone } from "@/lib/cinematic/scenes";
import { Reveal } from "@/components/site/Reveal";
import { loadScrollKit } from "./gsap";
import { useCinema } from "./store";

/**
 * A page's own photograph (a temple's cover, an article's lead image),
 * framed under the light masthead. It opens with a mask reveal and drifts a
 * little slower than the page on desktop. Images from outside the site's own
 * storage are ignored (no hotlinks).
 */
export function PageBackdrop({
  src,
  focalX = 50,
  focalY = 45,
  alt = "",
  caption,
  credit,
}: {
  src: string | null | undefined;
  id?: string;
  focalX?: number;
  focalY?: number;
  /** Kept for older call sites; the light identity has no tinted atmospheres. */
  tone?: Tone;
  overlay?: number;
  alt?: string;
  caption?: string;
  /** Who took the photograph, as its licence asks. */
  credit?: { text: string; url: string | null };
}) {
  const inner = useRef<HTMLDivElement>(null);
  const tier = useCinema((s) => s.tier);
  const allowed = Boolean(src && isAllowedImageSrc(src));

  useEffect(() => {
    if (tier !== "full" || !inner.current) return;
    const el = inner.current;
    const trigger = el.parentElement;
    let dead = false;
    let revert = () => {};
    loadScrollKit().then(({ gsap }) => {
      if (dead) return;
      const tween = gsap.fromTo(el, { yPercent: -5 }, { yPercent: 5, ease: "none", scrollTrigger: { trigger, start: "top bottom", end: "bottom top", scrub: 0.6 } });
      revert = () => {
        tween.scrollTrigger?.kill();
        tween.revert();
      };
    });
    return () => {
      dead = true;
      revert();
    };
  }, [tier]);

  if (!allowed || !src) return null;
  return (
    <figure className="cover-figure">
      <div className="mx-auto max-w-[1400px] px-5 md:px-10">
        <Reveal variant="mask" className="cover-figure-frame">
          <div ref={inner} className="cover-figure-inner" style={{ "--fx": `${focalX}%`, "--fy": `${focalY}%` } as CSSProperties}>
            <Image src={src} alt={alt} fill priority sizes="(min-width: 1400px) 1320px, 100vw" className="photo-grade" />
          </div>
        </Reveal>
        {(caption || credit?.text) && (
          <figcaption>
            {caption}
            {caption && credit?.text && " · "}
            {credit?.text && (credit.url ? <a href={credit.url} target="_blank" rel="noopener" style={{ textDecoration: "underline" }}>{credit.text}</a> : credit.text)}
          </figcaption>
        )}
      </div>
    </figure>
  );
}
