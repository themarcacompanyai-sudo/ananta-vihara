"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/** Opens the booking pop-up for a room slug ("" = let the guest choose). */
export const AV_BOOK = "av:book";
/** Opens the photo viewer: { set: room slug or "gallery", start }. */
export const AV_GALLERY = "av:gallery";

export interface BookStart { room?: string; checkIn?: string; checkOut?: string; guests?: number; planId?: string }

export function openBooking(start: BookStart = {}) {
  window.dispatchEvent(new CustomEvent(AV_BOOK, { detail: start }));
}

/**
 * Page-wide behaviour from the approved design: scroll reveals, card tilt, click sparkles,
 * and [data-book] / [data-open] buttons anywhere opening the booking pop-up and photo viewer.
 */
export function AvRuntime() {
  const pathname = usePathname();

  // Scroll reveals: re-scan after every navigation.
  useEffect(() => {
    document.documentElement.classList.add("avjs");
    const els = [...document.querySelectorAll<HTMLElement>("[data-av-reveal]:not(.is-in)")];
    if (!("IntersectionObserver" in window)) {
      els.forEach((el) => el.classList.add("is-in"));
      return;
    }
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("is-in");
            io.unobserve(e.target);
          }
        }),
      { rootMargin: "0px 0px -10% 0px", threshold: 0.12 },
    );
    els.forEach((el) => io.observe(el));
    // Anything already on screen at load shows at once, without waiting for a scroll.
    const safety = setTimeout(() => els.forEach((el) => el.getBoundingClientRect().top < innerHeight && el.classList.add("is-in")), 1200);
    return () => {
      io.disconnect();
      clearTimeout(safety);
    };
  }, [pathname]);

  // Booking and photo buttons anywhere on the page.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const target = e.target as Element | null;
      const book = target?.closest<HTMLElement>("[data-book]");
      if (book) {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent(AV_GALLERY, { detail: { close: true } }));
        window.dispatchEvent(new CustomEvent(AV_BOOK, { detail: { room: book.dataset.book ?? "" } }));
        return;
      }
      const open = target?.closest<HTMLElement>("[data-open]");
      if (open && !open.closest(".rail.is-dragging")) {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent(AV_GALLERY, { detail: { set: open.dataset.open, start: Number(open.dataset.start ?? 0) } }));
      }
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  // Tilt on the amenity tiles, and click sparkles (desktop, full motion only).
  useEffect(() => {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fine = matchMedia("(hover:hover) and (pointer:fine)").matches;
    if (reduced || !fine) return;
    const onMove = (e: PointerEvent) => {
      const t = (e.target as Element | null)?.closest<HTMLElement>("[data-tilt]");
      if (!t) return;
      const r = t.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      const y = (e.clientY - r.top) / r.height;
      t.style.setProperty("--ry", `${((x - 0.5) * 8).toFixed(2)}deg`);
      t.style.setProperty("--rx", `${((0.5 - y) * 8).toFixed(2)}deg`);
      t.style.setProperty("--mx", `${(x * 100).toFixed(1)}%`);
      t.style.setProperty("--my", `${(y * 100).toFixed(1)}%`);
    };
    const onOut = (e: PointerEvent) => {
      const t = (e.target as Element | null)?.closest<HTMLElement>("[data-tilt]");
      if (t && !t.contains(e.relatedTarget as Node | null)) {
        t.style.setProperty("--rx", "0deg");
        t.style.setProperty("--ry", "0deg");
      }
    };
    let layer: HTMLDivElement | null = null;
    let live = 0;
    const spark = (x: number, y: number, delay: number, o: { dist?: number; max?: number; min?: number; spread?: number } = {}) => {
      if (live > (o.max ?? 24)) return;
      if (!layer) {
        layer = document.createElement("div");
        layer.className = "sparkles";
        layer.setAttribute("aria-hidden", "true");
        document.body.appendChild(layer);
      }
      const s = document.createElement("span");
      const size = (o.min ?? 9) + Math.random() * (o.spread ?? 12);
      s.className = "sparkle" + (Math.random() < 0.45 ? " petal" : "");
      Object.assign(s.style, { width: `${size}px`, height: `${size}px`, left: `${x - size / 2}px`, top: `${y - size / 2}px` });
      layer.appendChild(s);
      live++;
      const a = Math.random() * Math.PI * 2;
      const d = (o.dist ?? 50) + Math.random() * (o.dist ?? 50);
      const dx = Math.cos(a) * d;
      const dy = Math.sin(a) * d - 30;
      const an = s.animate(
        [
          { transform: "translate(0,0) scale(.2) rotate(0)", opacity: 0 },
          { transform: `translate(${dx * 0.6}px,${dy * 0.6}px) scale(1.1) rotate(90deg)`, opacity: 1, offset: 0.35 },
          { transform: `translate(${dx}px,${dy + 40}px) scale(.4) rotate(220deg)`, opacity: 0 },
        ],
        { duration: 900 + Math.random() * 500, delay, easing: "cubic-bezier(.2,0,0,1)", fill: "backwards" },
      );
      an.onfinish = () => {
        s.remove();
        live--;
      };
    };
    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || e.button !== 0 || innerWidth < 990) return;
      const b = (e.target as Element | null)?.closest(".btn");
      const n = b ? 12 : 4 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) spark(e.clientX, e.clientY, i * 30, b ? { dist: 70, max: 40, min: 10, spread: 14 } : {});
    };
    document.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerout", onOut, { passive: true });
    document.addEventListener("pointerdown", onDown, { passive: true });
    return () => {
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerout", onOut);
      document.removeEventListener("pointerdown", onDown);
      layer?.remove();
    };
  }, []);

  return null;
}
