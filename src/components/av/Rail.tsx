"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Icon } from "./Icons";

/** A horizontal card rail from the approved design: arrows, a progress bar and mouse drag. */
export function Rail({ head, side, children, prev, next, arrowStyle }: { head: ReactNode; side?: ReactNode; children: ReactNode; prev: string; next: string; arrowStyle?: React.CSSProperties }) {
  const rail = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLElement>(null);

  useEffect(() => {
    const r = rail.current;
    const b = bar.current;
    if (!r || !b) return;
    const upd = () => {
      const max = r.scrollWidth - r.clientWidth;
      const vis = r.clientWidth / Math.max(r.scrollWidth, 1);
      b.style.width = `${Math.max(vis * 100, 12)}%`;
      b.style.transform = `translateX(${max > 0 ? (r.scrollLeft / max) * (100 / Math.max(vis, 0.12) - 100) : 0}%)`;
    };
    let down = false;
    let sx = 0;
    let sl = 0;
    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      down = true;
      sx = e.clientX;
      sl = r.scrollLeft;
    };
    const onMove = (e: PointerEvent) => {
      if (!down) return;
      const dx = e.clientX - sx;
      if (Math.abs(dx) > 4) r.classList.add("is-dragging");
      r.scrollLeft = sl - dx;
    };
    const onUp = () => {
      if (!down) return;
      down = false;
      setTimeout(() => r.classList.remove("is-dragging"), 0);
    };
    // A drag must not also follow the link under the pointer.
    const onClick = (e: MouseEvent) => {
      if (r.classList.contains("is-dragging")) e.preventDefault();
    };
    r.addEventListener("scroll", upd, { passive: true });
    r.addEventListener("pointerdown", onDown);
    r.addEventListener("click", onClick, true);
    addEventListener("pointermove", onMove);
    addEventListener("pointerup", onUp);
    addEventListener("resize", upd);
    upd();
    return () => {
      r.removeEventListener("scroll", upd);
      r.removeEventListener("pointerdown", onDown);
      r.removeEventListener("click", onClick, true);
      removeEventListener("pointermove", onMove);
      removeEventListener("pointerup", onUp);
      removeEventListener("resize", upd);
    };
  }, []);

  const step = (dir: number) => rail.current?.scrollBy({ left: dir * rail.current.clientWidth * 0.8, behavior: "smooth" });

  return (
    <>
      <div className="rail-head">
        {head}
        {side ?? (
          <div className="arrows">
            <button className="arrow" type="button" aria-label={prev} style={arrowStyle} onClick={() => step(-1)}>
              <Icon id="i-left" />
            </button>
            <button className="arrow" type="button" aria-label={next} style={arrowStyle} onClick={() => step(1)}>
              <Icon id="i-right" />
            </button>
          </div>
        )}
      </div>
      <div className="rail" ref={rail}>
        {children}
      </div>
      <span className="progress" aria-hidden="true">
        <i ref={bar} />
      </span>
    </>
  );
}
