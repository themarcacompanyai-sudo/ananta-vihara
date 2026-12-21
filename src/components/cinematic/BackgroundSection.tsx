"use client";

import { useEffect, useRef, type HTMLAttributes } from "react";
import { usePathname } from "next/navigation";
import type { SceneKey } from "@/lib/cinematic/scenes";
import { useCinemaPlan } from "./BackgroundTransitionProvider";
import { loadScrollKit } from "./gsap";
import { preloadSlide } from "./media";
import { cinema, useCinema } from "./store";

/**
 * A chapter of a page that brings its own scene. While it holds the middle
 * of the viewport the living background shows that scene; as it approaches
 * (two screens ahead) its photographs start downloading.
 *
 * Scroll positions come from GSAP ScrollTrigger (loaded on demand). On
 * frugal devices nothing is registered and the page keeps one static scene.
 */
export function BackgroundSection({
  scene,
  children,
  ...rest
}: { scene: SceneKey } & HTMLAttributes<HTMLElement>) {
  const ref = useRef<HTMLElement>(null);
  const pathname = usePathname() ?? "/";
  const tier = useCinema((s) => s.tier);
  const { plan } = useCinemaPlan();
  const slides = plan[scene].slides;

  useEffect(() => {
    const el = ref.current;
    if (!el || tier === "frugal") return;
    let dead = false;
    const cleanups: Array<() => void> = [];
    const activate = () => cinema.setSection(pathname, scene);
    const preload = () => slides.forEach(preloadSlide);
    const drift = document.getElementById("cine-drift");

    loadScrollKit()
      .then(({ ScrollTrigger }) => {
        if (dead) return;
        const main = ScrollTrigger.create({
          trigger: el,
          start: "top 55%",
          end: "bottom 55%",
          onToggle: (self) => {
            if (self.isActive) activate();
          },
          // Depth: the background drifts a little against the scroll, desktop only.
          onUpdate:
            tier === "full" && drift
              ? (self) => {
                  if (!self.isActive || cinema.get().paused) return;
                  drift.style.transform = `translate3d(0, ${((0.5 - self.progress) * 3).toFixed(3)}%, 0)`;
                }
              : undefined,
        });
        const near = ScrollTrigger.create({ trigger: el, start: "top bottom+=200%", once: true, onEnter: preload });
        cleanups.push(() => {
          main.kill();
          near.kill();
        });
        if (main.isActive) activate();
      })
      .catch(() => {
        // GSAP could not load: a plain observer still switches scenes.
        if (dead) return;
        const io = new IntersectionObserver((entries) => entries.forEach((e) => e.isIntersecting && activate()), { rootMargin: "-45% 0px -45% 0px" });
        io.observe(el);
        cleanups.push(() => io.disconnect());
      });

    return () => {
      dead = true;
      cleanups.forEach((c) => c());
    };
  }, [pathname, scene, tier, slides]);

  return (
    <section ref={ref} data-scene={scene} {...rest}>
      {children}
    </section>
  );
}
