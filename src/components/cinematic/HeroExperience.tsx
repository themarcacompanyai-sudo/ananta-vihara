"use client";

import Link from "next/link";
import { useEffect, useRef, type CSSProperties } from "react";
import { ArrowRight, BedDouble } from "lucide-react";
import { BackgroundSection } from "./BackgroundSection";
import { loadScrollKit } from "./gsap";
import { useCinema } from "./store";

export interface HeroCopy {
  kicker: string;
  headline: string;
  sub: string;
  primary: { label: string; href: string };
  secondary: { label: string; href: string };
  scroll: string;
}

/**
 * The homepage's opening: full-viewport, over the living background's hero
 * scene. Text rises in with CSS (so it works before hydration and waits for
 * the first-visit brand intro); on desktop it drifts up and fades as the
 * visitor scrolls on.
 */
export function HeroExperience({ copy, nextId, lang }: { copy: HeroCopy; nextId: string; lang: string }) {
  const content = useRef<HTMLDivElement>(null);
  const tier = useCinema((s) => s.tier);
  const paused = useCinema((s) => s.paused);

  useEffect(() => {
    const el = content.current;
    const section = el?.closest("section");
    if (tier !== "full" || paused || !el || !section) return;
    let dead = false;
    let revert = () => {};
    loadScrollKit().then(({ gsap }) => {
      if (dead) return;
      const tween = gsap.to(el, {
        yPercent: -14,
        opacity: 0.2,
        ease: "none",
        scrollTrigger: { trigger: section, start: "top top", end: "bottom top", scrub: 0.5 },
      });
      revert = () => {
        tween.scrollTrigger?.kill();
        tween.revert();
      };
    });
    return () => {
      dead = true;
      revert();
    };
  }, [tier, paused]);

  const words = copy.headline.split(/\s+/).filter(Boolean);
  return (
    <BackgroundSection scene="hero" id="welcome" className="cine-hero" lang={lang}>
      <p className="cine-hero-ghost" aria-hidden="true">
        Ananta Vihara
      </p>
      <div ref={content} className="cine-hero-content">
        <h1 className="cine-hero-title">
          <span className="cine-hero-kicker cine-in" style={{ "--d": "0s" } as CSSProperties}>
            <span className="cine-hero-kicker-line" aria-hidden="true" />
            {copy.kicker}
          </span>
          <span className="cine-hero-headline">
            {words.map((w, i) => (
              <span key={i} className="cine-word">
                <span className="cine-word-in" style={{ "--d": `${0.12 + i * 0.09}s` } as CSSProperties}>
                  {w}
                </span>
                {i < words.length - 1 ? " " : null}
              </span>
            ))}
          </span>
        </h1>
        <p className="cine-hero-sub cine-in" style={{ "--d": `${0.25 + words.length * 0.09}s` } as CSSProperties}>
          {copy.sub}
        </p>
        <div className="cine-hero-actions cine-in" style={{ "--d": `${0.4 + words.length * 0.09}s` } as CSSProperties}>
          <Link href={copy.primary.href} className="btn btn-gold btn-lg">
            {copy.primary.label}
            <ArrowRight size={17} aria-hidden />
          </Link>
          <Link href={copy.secondary.href} className="btn btn-glass btn-lg">
            <BedDouble size={17} aria-hidden />
            {copy.secondary.label}
          </Link>
        </div>
      </div>
      <a href={`#${nextId}`} className="cine-scroll-cue">
        <span className="cine-scroll-track" aria-hidden="true">
          <span className="cine-scroll-dot" />
        </span>
        <span className="cine-scroll-label">{copy.scroll}</span>
      </a>
    </BackgroundSection>
  );
}
