"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { loadScrollKit } from "./gsap";
import { useCinema } from "./store";

type LenisLike = { raf: (t: number) => void; destroy: () => void; stop: () => void; start: () => void; scrollTo: (to: number | string | HTMLElement, o?: object) => void; on: (e: "scroll", fn: () => void) => void };

declare global {
  interface Window {
    __avMotion?: boolean;
    __avLenis?: LenisLike | null;
  }
}

/** Pause or resume smooth scrolling (e.g. while a full-screen menu is open). */
export function setSmoothScroll(on: boolean) {
  const l = typeof window !== "undefined" ? window.__avLenis : null;
  if (!l) return;
  if (on) l.start();
  else l.stop();
}

/**
 * One motion system for the public site:
 * - Lenis smooth scrolling on capable desktops (tier "full"), driven by the
 *   GSAP ticker so ScrollTrigger and Lenis share one frame loop;
 * - scroll reveals: every [data-reveal] element gets .is-in when
 *   ScrollTrigger.batch sees it enter, and CSS runs the entrance (rise, fade,
 *   mask, curtain, wipe, words, draw), so each costs only transform, opacity
 *   or clip-path. Re-scanned after every navigation and when content arrives.
 * Reduced motion and frugal devices get neither (html.rv is never set).
 */
export function MotionDirector() {
  const pathname = usePathname();
  const tier = useCinema((s) => s.tier);

  // Smooth scrolling: desktop only.
  useEffect(() => {
    if (tier !== "full") return;
    let dead = false;
    let cleanup = () => {};
    Promise.all([import("lenis"), loadScrollKit()])
      .then(([{ default: Lenis }, { gsap, ScrollTrigger }]) => {
        if (dead) return;
        const lenis = new Lenis({
          lerp: 0.11,
          smoothWheel: true,
          wheelMultiplier: 1,
          autoRaf: false,
          anchors: { offset: -96 },
          stopInertiaOnNavigate: true,
          // Scrollable panels (concierge, menus, maps) keep their own scrolling.
          prevent: (node: HTMLElement) => node.closest("[data-lenis-prevent], .leaflet-container, dialog") !== null,
        }) as unknown as LenisLike;
        window.__avLenis = lenis;
        lenis.on("scroll", ScrollTrigger.update);
        const tick = (time: number) => lenis.raf(time * 1000);
        gsap.ticker.add(tick);
        gsap.ticker.lagSmoothing(0);
        cleanup = () => {
          gsap.ticker.remove(tick);
          lenis.destroy();
          window.__avLenis = null;
        };
      })
      .catch(() => {
        /* native scrolling remains */
      });
    return () => {
      dead = true;
      cleanup();
    };
  }, [tier]);

  // A new page starts at the top without a smooth glide from the old position.
  useEffect(() => {
    window.__avLenis?.scrollTo(0, { immediate: true, force: true });
  }, [pathname]);

  // Scroll reveals.
  useEffect(() => {
    const root = document.documentElement;
    if (!root.classList.contains("rv")) return;
    window.__avMotion = true;
    let dead = false;
    let observer: MutationObserver | null = null;
    const kills: Array<() => void> = [];

    const reveal = (els: Element[]) => els.forEach((el, i) => {
      (el as HTMLElement).style.setProperty("--ri", String(Math.min(i, 6)));
      el.classList.add("is-in");
    });
    const pending = () => Array.from(document.querySelectorAll("[data-reveal]:not(.is-in):not([data-rv-bound])"));

    loadScrollKit()
      .then(({ ScrollTrigger }) => {
        if (dead) return;
        const bind = () => {
          const els = pending();
          if (!els.length) return;
          els.forEach((el) => el.setAttribute("data-rv-bound", ""));
          const triggers = ScrollTrigger.batch(els, { start: "top 88%", once: true, interval: 0.12, batchMax: 6, onEnter: reveal });
          kills.push(() => triggers.forEach((t) => t.kill()));
          // Anything already above the fold or scrolled past is shown at once.
          requestAnimationFrame(() => {
            els.forEach((el) => {
              if (el.getBoundingClientRect().top < window.innerHeight * 0.88) el.classList.add("is-in");
            });
          });
        };
        bind();
        let t = 0;
        observer = new MutationObserver(() => {
          window.clearTimeout(t);
          t = window.setTimeout(bind, 120);
        });
        observer.observe(document.getElementById("main") ?? document.body, { childList: true, subtree: true });
      })
      .catch(() => {
        // Without GSAP: an IntersectionObserver does the same job.
        if (dead) return;
        const io = new IntersectionObserver((entries) => entries.forEach((e) => e.isIntersecting && (e.target.classList.add("is-in"), io.unobserve(e.target))), { rootMargin: "0px 0px -10% 0px" });
        pending().forEach((el) => io.observe(el));
        kills.push(() => io.disconnect());
      });

    return () => {
      dead = true;
      observer?.disconnect();
      kills.forEach((k) => k());
      // Elements of the page being left must not stay hidden if they are reused.
      document.querySelectorAll("[data-rv-bound]").forEach((el) => el.removeAttribute("data-rv-bound"));
    };
  }, [pathname, tier]);

  return null;
}
