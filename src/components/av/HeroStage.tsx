"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "./Icons";

export interface HeroSlide {
  tab: string;
  eyebrow: string;
  title: string;
  text: string;
  cap: string;
  tag: string;
  scene: string;
  sticker: string;
  cta: { label: string; href?: string; open?: string };
}

const EASE = { playful: "cubic-bezier(.34,1.56,.64,1)", connective: "cubic-bezier(0,.93,.69,1)", exit: "cubic-bezier(.4,0,1,1)" };
const INTERVAL = 7000;

/** The hero stage from the approved design: scenes, sticker photos, glass copy cards and tabs. */
export function HeroStage({
  slides,
  h1,
  ring,
  label,
  prev,
  next,
  whatsappHref,
}: {
  slides: HeroSlide[];
  h1: string;
  ring: string;
  label: string;
  prev: string;
  next: string;
  whatsappHref: string;
}) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const from = useRef<{ i: number; dir: number } | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const tabs = useRef<HTMLDivElement>(null);
  const hover = useRef(false);
  const reduced = useRef(false);

  const go = useCallback(
    (target: number, hint?: number) => {
      const n = slides.length;
      setIndex((cur) => {
        const t = ((target % n) + n) % n;
        if (t === cur) return cur;
        from.current = { i: cur, dir: hint ?? (t > cur ? 1 : -1) };
        return t;
      });
    },
    [slides.length],
  );

  // Autoplay, paused on hover, focus and hidden tabs.
  useEffect(() => {
    reduced.current = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced.current) return;
    let timer: ReturnType<typeof setInterval> | null = null;
    const start = () => {
      if (timer || hover.current || document.hidden) return;
      setPlaying(true);
      timer = setInterval(() => setIndex((i) => {
        from.current = { i, dir: 1 };
        return (i + 1) % slides.length;
      }), INTERVAL);
    };
    const stop = () => {
      if (timer) clearInterval(timer);
      timer = null;
      setPlaying(false);
    };
    const el = stage.current!;
    const enter = () => {
      hover.current = true;
      stop();
    };
    const leave = () => {
      hover.current = false;
      start();
    };
    const vis = () => (document.hidden ? stop() : start());
    el.addEventListener("mouseenter", enter);
    el.addEventListener("mouseleave", leave);
    el.addEventListener("focusin", enter);
    el.addEventListener("focusout", leave);
    document.addEventListener("visibilitychange", vis);
    const restart = () => {
      stop();
      start();
    };
    el.addEventListener("av:restart", restart);
    start();
    return () => {
      stop();
      el.removeEventListener("mouseenter", enter);
      el.removeEventListener("mouseleave", leave);
      el.removeEventListener("focusin", enter);
      el.removeEventListener("focusout", leave);
      el.removeEventListener("av:restart", restart);
      document.removeEventListener("visibilitychange", vis);
    };
  }, [slides.length]);

  // Scene turn and sticker pop, as in the design.
  useEffect(() => {
    const root = stage.current;
    if (!root) return;
    const scenes = root.querySelectorAll<HTMLElement>(".stage__scene");
    const stickers = root.querySelectorAll<HTMLElement>(".sticker-photo");
    const f = from.current;
    const to = stickers[index];
    const pop = (el: HTMLElement, dir: number, first: boolean) => {
      if (reduced.current || !el.animate) return;
      const d = first ? 300 : 420;
      el.animate(
        [
          { transform: `translate(${dir * 16}%,6%) scale(.55) rotate(${dir * 10}deg)`, opacity: 0 },
          { transform: `translate(0,-2%) scale(1.07) rotate(${dir * -3}deg)`, opacity: 1, offset: 0.62 },
          { transform: "none", opacity: 1 },
        ],
        { duration: 720, delay: d, easing: EASE.playful, fill: "backwards" },
      );
      setTimeout(() => {
        el.classList.remove("is-popping");
        void el.offsetWidth;
        el.classList.add("is-popping");
      }, d + 260);
    };
    if (!f) {
      if (to) pop(to, 1, true);
      return;
    }
    from.current = null;
    const { i: p, dir } = f;
    const fromScene = scenes[p];
    const toScene = scenes[index];
    const fromSticker = stickers[p];
    fromSticker?.classList.remove("is-popping");
    if (!reduced.current && toScene?.animate && fromScene) {
      toScene.style.zIndex = "2";
      fromScene.style.zIndex = "1";
      fromScene.classList.add("is-leaving");
      fromScene.animate([{ transform: "none", filter: "blur(0)" }, { transform: `translateX(${dir * -14}%) scale(1.06)`, filter: "blur(3px)" }], { duration: 900, easing: EASE.connective, fill: "forwards" });
      const a = toScene.animate([{ transform: `translateX(${dir * 18}%) scale(1.08)`, opacity: 0, filter: "blur(4px)" }, { transform: "none", opacity: 1, filter: "blur(0)" }], { duration: 900, easing: EASE.connective });
      a.onfinish = () => {
        fromScene.classList.remove("is-leaving");
        fromScene.getAnimations().forEach((x) => x.cancel());
        fromScene.style.zIndex = toScene.style.zIndex = "";
      };
      if (fromSticker) {
        fromSticker.classList.add("is-leaving");
        const b = fromSticker.animate([{ transform: "none", opacity: 1 }, { transform: `translate(${dir * -10}%,-4%) scale(.78) rotate(${dir * -8}deg)`, opacity: 0 }], { duration: 220, easing: EASE.exit, fill: "forwards" });
        b.onfinish = () => {
          fromSticker.classList.remove("is-leaving");
          b.cancel();
        };
      }
    }
    if (to) pop(to, dir, false);
    const tabEls = tabs.current;
    const tab = tabEls?.children[index] as HTMLElement | undefined;
    if (tabEls && tab && tabEls.scrollWidth > tabEls.clientWidth) tabEls.scrollTo({ left: tab.offsetLeft - tabEls.clientWidth / 2 + tab.clientWidth / 2, behavior: "smooth" });
  }, [index]);

  const restart = () => stage.current?.dispatchEvent(new Event("av:restart"));

  return (
    <section className="hero" aria-label={label}>
      <div className="wrap">
        <div className="stage" ref={stage} data-playing={playing} style={{ ["--interval" as string]: `${INTERVAL}ms` }}>
          <div className="stage__scenes">
            {slides.map((s, i) => (
              <div key={s.scene + i} className={`stage__scene${i === index ? " is-active" : ""}`}>
                <Image src={s.scene} alt="" fill sizes="(min-width: 1360px) 1360px, 100vw" priority={i === 0} loading={i === 0 ? undefined : "lazy"} />
              </div>
            ))}
          </div>
          <div className="stage__rays" aria-hidden="true" />
          <div className="stage__glows" aria-hidden="true">
            {Array.from({ length: 14 }, (_, k) => (
              <i key={k} style={{ ["--s" as string]: k + 1 }} />
            ))}
          </div>
          <div className="stage__petals" aria-hidden="true">
            {Array.from({ length: 9 }, (_, k) => (
              <i key={k} style={{ ["--p" as string]: k + 1 }} />
            ))}
          </div>
          <div className="stage__stickers" aria-hidden="true">
            {slides.map((s, i) => (
              <div key={s.sticker + i} className={`sticker-photo${i === index ? " is-active" : ""}`}>
                <div className="sticker-photo__card">
                  <span className="sticker-photo__tape" />
                  <span className="sticker-photo__tag">{s.tag}</span>
                  <Image src={s.sticker} alt="" width={420} height={346} sizes="(min-width: 990px) 32vw, 50vw" />
                  <span className="sticker-photo__cap">{s.cap}</span>
                </div>
                <span className="splash">
                  {Array.from({ length: 7 }, (_, k) => (
                    <i key={k} style={{ ["--i" as string]: k }} />
                  ))}
                </span>
              </div>
            ))}
          </div>
          <div className="stage__glare" aria-hidden="true" />
          <div className="stage__badge" aria-hidden="true">
            <svg viewBox="0 0 120 120">
              <defs>
                <path id="av-ring" d="M60,60 m-46,0 a46,46 0 1,1 92,0 a46,46 0 1,1 -92,0" />
              </defs>
              <text>
                <textPath href="#av-ring" textLength="286" lengthAdjust="spacing">
                  {ring}
                </textPath>
              </text>
            </svg>
            <Image src="/images/brand/monogram-av.webp" alt="" width={52} height={52} />
          </div>
          <h1 className="visually-hidden">{h1}</h1>
          <div className="stage__copies">
            {slides.map((s, i) => (
              <div key={s.title} className={`copy${i === index ? " is-active" : ""}`} aria-hidden={i !== index}>
                <span className="copy__eyebrow">✦ {s.eyebrow}</span>
                <h2 className="copy__title">{s.title}</h2>
                <p className="copy__text">{s.text}</p>
                <div className="copy__ctas">
                  {s.cta.open ? (
                    <button className="btn" type="button" data-open={s.cta.open} tabIndex={i === index ? 0 : -1}>
                      {s.cta.label}
                    </button>
                  ) : (
                    <Link className="btn" href={s.cta.href ?? "#"} tabIndex={i === index ? 0 : -1}>
                      {s.cta.label}
                    </Link>
                  )}
                  <a className="btn btn--glass" href={whatsappHref} target="_blank" rel="noopener" tabIndex={i === index ? 0 : -1}>
                    <Icon id="i-wa" />
                    WhatsApp
                  </a>
                </div>
              </div>
            ))}
          </div>
          <div className="stage__nav">
            <div
              className="tabs"
              role="tablist"
              aria-label={label}
              ref={tabs}
              onKeyDown={(e) => {
                if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
                e.preventDefault();
                const step = e.key === "ArrowRight" ? 1 : -1;
                const t = (index + step + slides.length) % slides.length;
                go(t, step);
                (tabs.current?.children[t] as HTMLElement | undefined)?.focus();
                restart();
              }}
            >
              {slides.map((s, i) => (
                <button
                  key={s.tab}
                  className={`tab${i === index ? " is-active" : ""}`}
                  type="button"
                  role="tab"
                  aria-selected={i === index}
                  tabIndex={i === index ? 0 : -1}
                  onClick={() => {
                    go(i);
                    restart();
                  }}
                >
                  <Image src={s.sticker} alt="" width={34} height={34} sizes="34px" />
                  {s.tab}
                  <span className="tab__progress" />
                </button>
              ))}
            </div>
            <div className="arrows">
              <button className="arrow" type="button" aria-label={prev} onClick={() => (go(index - 1, -1), restart())}>
                <Icon id="i-left" />
              </button>
              <button className="arrow" type="button" aria-label={next} onClick={() => (go(index + 1, 1), restart())}>
                <Icon id="i-right" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
