import type { gsap as Gsap } from "gsap";
import type { ScrollTrigger as ScrollTriggerType } from "gsap/ScrollTrigger";

export interface ScrollKit {
  gsap: typeof Gsap;
  ScrollTrigger: typeof ScrollTriggerType;
}

let loader: Promise<ScrollKit> | null = null;

/**
 * GSAP and ScrollTrigger, loaded on demand so they never sit in the
 * critical path of the first paint. Shared by every scroll-driven part of
 * the cinematic system.
 */
export function loadScrollKit(): Promise<ScrollKit> {
  if (!loader) {
    loader = Promise.all([import("gsap"), import("gsap/ScrollTrigger")]).then(([g, st]) => {
      const gsap = g.gsap;
      const ScrollTrigger = st.ScrollTrigger;
      gsap.registerPlugin(ScrollTrigger);
      // Mobile toolbars resize the viewport while scrolling: do not recalculate for that.
      ScrollTrigger.config({ ignoreMobileResize: true });
      // Late content (maps, images, fonts) moves sections: recalculate positions, debounced.
      let timer = 0;
      const observer = new ResizeObserver(() => {
        window.clearTimeout(timer);
        timer = window.setTimeout(() => ScrollTrigger.refresh(), 250);
      });
      observer.observe(document.body);
      return { gsap, ScrollTrigger };
    });
    loader.catch(() => {
      loader = null;
    });
  }
  return loader;
}
