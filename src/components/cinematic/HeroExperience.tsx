"use client";

import Image from "next/image";
import Link from "next/link";
import { Fragment, useEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowRight, BedDouble } from "lucide-react";
import type { PlanSlide } from "@/lib/cinematic/resolve";
import { useCinemaPlan } from "./BackgroundTransitionProvider";
import { loadScrollKit } from "./gsap";
import { useCinema } from "./store";

export interface HeroCopy {
  kicker: string;
  headline: string;
  /** Words of the headline (from the end) set in the italic brass accent. */
  accentWords?: number;
  sub: string;
  primary: { label: string; href: string };
  secondary: { label: string; href: string };
  scroll: string;
  facts?: Array<{ value: string; label: string }>;
}

/**
 * The homepage opening, in the original white identity: the title on white,
 * genuine photography in a frame that opens slowly (clip reveal), settles from
 * a gentle zoom, crossfades between the hero photographs chosen in the
 * Cinematic Media Studio and drifts with the scroll (desktop only). A second,
 * smaller photograph and a brass frame line give it depth.
 */
export function HeroExperience({ copy, nextId, lang }: { copy: HeroCopy; nextId: string; lang: string }) {
  const { plan } = useCinemaPlan();
  const slides = plan.hero.slides;
  const inset = plan.accommodation.slides[0] ?? null;
  const tier = useCinema((s) => s.tier);
  const frameInner = useRef<HTMLDivElement>(null);
  const insetRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);

  // Crossfade between hero photographs (never for reduced motion or frugal devices).
  const rotate = slides.length > 1 && (tier === "full" || tier === "lite");
  const seconds = Math.max(5, plan.hero.rotateSeconds || 7);
  useEffect(() => {
    if (!rotate) return;
    const id = window.setInterval(() => {
      if (!document.hidden) setIndex((i) => (i + 1) % slides.length);
    }, seconds * 1000);
    return () => window.clearInterval(id);
  }, [rotate, seconds, slides.length]);

  // Parallax: the photograph moves slower than the page; the inset a little faster.
  useEffect(() => {
    if (tier !== "full" || !frameInner.current) return;
    const el = frameInner.current;
    const small = insetRef.current;
    const section = el.closest("section");
    let dead = false;
    let revert = () => {};
    loadScrollKit().then(({ gsap }) => {
      if (dead || !section) return;
      const a = gsap.to(el, { yPercent: 7, ease: "none", scrollTrigger: { trigger: section, start: "top top", end: "bottom top", scrub: 0.6 } });
      const b = small ? gsap.to(small, { yPercent: -16, ease: "none", scrollTrigger: { trigger: section, start: "top top", end: "bottom top", scrub: 0.6 } }) : null;
      revert = () => {
        [a, b].forEach((t) => {
          t?.scrollTrigger?.kill();
          t?.revert();
        });
      };
    });
    return () => {
      dead = true;
      revert();
    };
  }, [tier]);

  const words = copy.headline.split(/\s+/).filter(Boolean);
  const accentFrom = copy.accentWords ? words.length - copy.accentWords : words.length;
  const caption = (s: PlanSlide | null | undefined) => (s ? (lang === "ta" && s.caption_ta ? s.caption_ta : s.caption_en) : "");
  const current = slides[index] ?? null;

  return (
    <section id="welcome" className="hero" lang={lang}>
      <p className="hero-ghost" aria-hidden="true">
        Ananta Vihara
      </p>
      <div className="relative mx-auto w-full max-w-[1400px] px-5 md:px-10">
        <div className="hero-grid">
          <div>
            <p className="hero-kicker cine-in" style={{ "--d": "0s" } as CSSProperties}>
              <span className="hero-kicker-line" aria-hidden="true" />
              {copy.kicker}
            </p>
            <h1 className="hero-title">
              <span className="sr-only">{copy.headline}</span>
              <span aria-hidden="true">
                {words.map((w, i) => (
                  <Fragment key={i}>
                    <span className="hero-word">
                      <span className={i >= accentFrom ? "accent-italic" : undefined} style={{ "--d": `${0.12 + i * 0.08}s` } as CSSProperties}>
                        {w}
                      </span>
                    </span>
                    {i < words.length - 1 ? " " : null}
                  </Fragment>
                ))}
              </span>
            </h1>
            <p className="hero-sub cine-in" style={{ "--d": `${0.3 + words.length * 0.08}s` } as CSSProperties}>
              {copy.sub}
            </p>
            <div className="hero-actions cine-in" style={{ "--d": `${0.45 + words.length * 0.08}s` } as CSSProperties}>
              <Link href={copy.primary.href} className="btn btn-gold btn-lg">
                {copy.primary.label}
                <ArrowRight size={17} aria-hidden />
              </Link>
              <Link href={copy.secondary.href} className="btn btn-glass btn-lg">
                <BedDouble size={17} aria-hidden />
                {copy.secondary.label}
              </Link>
            </div>
            {copy.facts && copy.facts.length > 0 && (
              <dl className="hero-meta cine-in" style={{ "--d": `${0.6 + words.length * 0.08}s` } as CSSProperties}>
                {copy.facts.map((f) => (
                  <div key={f.label}>
                    <dt className="sr-only">{f.label}</dt>
                    <dd>
                      <strong>{f.value}</strong>
                      {f.label}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </div>

          <div className="hero-media">
            <span className="frame-line" aria-hidden="true" />
            <div className="hero-frame">
              <div ref={frameInner} className="hero-frame-inner hero-frame-img-in">
                {slides.length === 0 ? (
                  <div className="absolute inset-0 motif-lattice" />
                ) : (
                  slides.map((s, i) => (
                    <div key={s.id} className={i === index ? "hero-slide is-on" : "hero-slide"} style={{ "--fx": `${s.focal.x}%`, "--fy": `${s.focal.y}%` } as CSSProperties}>
                      <Image
                        src={s.src}
                        alt={caption(s)}
                        fill
                        priority={i === 0}
                        fetchPriority={i === 0 ? "high" : "low"}
                        sizes="(min-width: 1024px) 55vw, 100vw"
                        className="photo-grade"
                      />
                    </div>
                  ))
                )}
              </div>
            </div>
            {inset && (
              <div ref={insetRef} className="hero-inset" aria-hidden="true">
                <Image src={inset.src} alt="" fill sizes="(min-width: 1024px) 18vw, 30vw" className="object-cover photo-grade" style={{ objectPosition: `${inset.focal.x}% ${inset.focal.y}%` }} />
              </div>
            )}
            {caption(current) && <p className="hero-caption">{caption(current)}</p>}
          </div>
        </div>
      </div>
      <a href={`#${nextId}`} className="hero-scroll">
        <span className="hero-scroll-track" aria-hidden="true">
          <span className="hero-scroll-dot" />
        </span>
        <span>{copy.scroll}</span>
      </a>
    </section>
  );
}
