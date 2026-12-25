"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "./Icons";
import { AV_GALLERY } from "./AvRuntime";

export interface PhotoSet {
  title: string;
  images: { src: string; alt: string }[];
}

/** The photo viewer from the approved design. Opened by any [data-open="<room slug>|gallery"] button. */
export function GalleryModal({ sets, labels }: { sets: Record<string, PhotoSet>; labels: { close: string; prev: string; next: string; photo: string } }) {
  const [state, setState] = useState<{ set: string; cur: number } | null>(null);
  const last = useRef<HTMLElement | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const thumbs = useRef<HTMLDivElement>(null);
  const set = state ? (sets[state.set] ?? sets.gallery) : null;
  const n = set?.images.length ?? 0;

  const close = useCallback(() => {
    setState(null);
    last.current?.focus?.();
  }, []);
  const show = useCallback((i: number) => setState((s) => (s ? { ...s, cur: (i + n) % n } : s)), [n]);

  useEffect(() => {
    const onOpen = (e: Event) => {
      const d = (e as CustomEvent<{ set?: string; start?: number; close?: boolean }>).detail;
      if (d.close) return setState(null);
      last.current = document.activeElement as HTMLElement | null;
      setState({ set: d.set && sets[d.set] ? d.set : "gallery", cur: d.start ?? 0 });
    };
    window.addEventListener(AV_GALLERY, onOpen);
    return () => window.removeEventListener(AV_GALLERY, onOpen);
  }, [sets]);

  useEffect(() => {
    if (!state) return;
    document.body.classList.add("no-scroll");
    const t = setTimeout(() => closeRef.current?.focus(), 50);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight") show(state.cur + 1);
      if (e.key === "ArrowLeft") show(state.cur - 1);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(t);
      document.removeEventListener("keydown", onKey);
      if (!document.querySelector(".bk.is-open")) document.body.classList.remove("no-scroll");
    };
  }, [state, close, show]);

  useEffect(() => {
    if (state) thumbs.current?.children[state.cur]?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [state]);

  const img = set && state ? set.images[state.cur] : null;
  return (
    <div className={`modal${state ? " is-open" : ""}`} role="dialog" aria-modal="true" aria-labelledby="m-title" aria-hidden={!state} onClick={(e) => e.target === e.currentTarget && close()}>
      <div className="modal__panel">
        <button ref={closeRef} className="modal__close" type="button" aria-label={labels.close} onClick={close}>
          <Icon id="i-x" />
        </button>
        <h2 className="modal__title" id="m-title">
          {set?.title}
        </h2>
        <div className="gallery__main">
          {img && (
            // eslint-disable-next-line @next/next/no-img-element -- full-size viewer of already optimised photos
            <img key={img.src} src={img.src} alt={img.alt} />
          )}
          <button className="gallery__nav gallery__nav--prev" type="button" aria-label={labels.prev} onClick={() => state && show(state.cur - 1)}>
            <Icon id="i-left" />
          </button>
          <button className="gallery__nav gallery__nav--next" type="button" aria-label={labels.next} onClick={() => state && show(state.cur + 1)}>
            <Icon id="i-right" />
          </button>
        </div>
        <div className="gallery__thumbs" ref={thumbs}>
          {set?.images.map((p, k) => (
            <button key={p.src + k} type="button" aria-label={labels.photo.replace("{n}", String(k + 1))} aria-current={state?.cur === k} onClick={() => show(k)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.src} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
