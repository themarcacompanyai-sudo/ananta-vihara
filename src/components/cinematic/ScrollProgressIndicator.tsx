"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import type { SceneKey } from "@/lib/cinematic/scenes";
import { cn } from "@/lib/cn";
import { useCinema } from "./store";

/** A hairline of gold across the top of the window that fills as the page is read. */
export function ScrollProgressIndicator() {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      if (bar.current) bar.current.style.transform = `scaleX(${p.toFixed(4)})`;
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, []);
  return (
    <div className="cine-progress" aria-hidden="true">
      <div ref={bar} className="cine-progress-bar" />
    </div>
  );
}

/**
 * The homepage's chapter rail: one mark per chapter, the current one lit.
 * Plain in-page links, so it works without JavaScript and for keyboards.
 */
export function ChapterRail({ chapters, label }: { chapters: Array<{ id: string; scene: SceneKey; label: string }>; label: string }) {
  const pathname = usePathname() ?? "/";
  const section = useCinema((s) => s.section);
  const active = section && section.path === pathname ? section.scene : chapters[0]?.scene;
  return (
    <nav className="cine-rail" aria-label={label}>
      <ol>
        {chapters.map((c, i) => (
          <li key={c.id}>
            <a href={`#${c.id}`} className={cn(active === c.scene && "is-active")} aria-current={active === c.scene ? "true" : undefined}>
              <span className="cine-rail-index">{String(i + 1).padStart(2, "0")}</span>
              <span className="cine-rail-label">{c.label}</span>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
