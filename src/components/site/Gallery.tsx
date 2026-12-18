"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { cn } from "@/lib/cn";

export function Gallery({ items, labels }: { items: { url: string; alt: string }[]; labels: { close: string; next: string; prev: string } }) {
  const [open, setOpen] = useState<number | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const step = useCallback((d: number) => setOpen((i) => (i === null ? null : (i + d + items.length) % items.length)), [items.length]);

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, close, step]);

  const pattern = ["md:col-span-7 md:row-span-2", "md:col-span-5", "md:col-span-5", "md:col-span-4", "md:col-span-4", "md:col-span-4"];
  return (
    <>
      <div className="grid auto-rows-[220px] grid-cols-2 gap-3 md:auto-rows-[260px] md:grid-cols-12">
        {items.map((it, i) => (
          <button
            key={it.url}
            type="button"
            onClick={() => setOpen(i)}
            className={cn("group relative overflow-hidden bg-cream", pattern[i % pattern.length], i % 5 === 0 && "col-span-2")}
            aria-label={it.alt || `Image ${i + 1}`}
          >
            <Image src={it.url} alt={it.alt} fill sizes="(min-width: 768px) 50vw, 100vw" className="object-cover photo-grade transition-transform duration-[1.8s] ease-[var(--ease-luxe)] group-hover:scale-[1.07]" />
            <span className="absolute inset-0 bg-forest-deep/0 transition-colors duration-700 group-hover:bg-forest-deep/20" />
          </button>
        ))}
      </div>
      <AnimatePresence>
        {open !== null && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={items[open].alt}
            className="fixed inset-0 z-[80] flex items-center justify-center bg-forest-deep/95 p-4 backdrop-blur"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={close}
          >
            <motion.div key={open} className="relative h-[80vh] w-full max-w-6xl" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }} onClick={(e) => e.stopPropagation()}>
              <Image src={items[open].url} alt={items[open].alt} fill sizes="100vw" className="object-contain" />
            </motion.div>
            <p className="absolute bottom-6 left-1/2 -translate-x-1/2 text-sm text-ivory/70">{items[open].alt} · {open + 1}/{items.length}</p>
            <button type="button" onClick={close} aria-label={labels.close} className="absolute top-5 right-5 p-2 text-ivory"><X size={28} /></button>
            <button type="button" onClick={(e) => { e.stopPropagation(); step(-1); }} aria-label={labels.prev} className="absolute left-3 p-3 text-ivory md:left-8"><ChevronLeft size={34} /></button>
            <button type="button" onClick={(e) => { e.stopPropagation(); step(1); }} aria-label={labels.next} className="absolute right-3 p-3 text-ivory md:right-8"><ChevronRight size={34} /></button>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
