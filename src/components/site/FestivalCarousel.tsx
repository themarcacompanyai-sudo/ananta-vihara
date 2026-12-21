"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef } from "react";
import { ArrowLeft, ArrowRight, CalendarDays } from "lucide-react";

export interface FestivalSlide {
  id: string;
  name: string;
  temple: string;
  dateLabel: string;
  durationLabel: string;
  summary: string;
  image: string | null;
  href: string;
  isDemo: boolean;
}

export function FestivalCarousel({ slides, labels }: { slides: FestivalSlide[]; labels: { details: string; prev: string; next: string; demo: string } }) {
  const track = useRef<HTMLDivElement>(null);
  const scroll = (dir: 1 | -1) => {
    const t = track.current;
    if (!t) return;
    const card = t.querySelector<HTMLElement>("[data-slide]");
    t.scrollBy({ left: dir * ((card?.offsetWidth ?? 400) + 24), behavior: "smooth" });
  };
  return (
    <div>
      <div className="mb-6 flex justify-end gap-2">
        <button type="button" onClick={() => scroll(-1)} aria-label={labels.prev} className="grid h-11 w-11 place-items-center rounded-[4px] border border-ivory/40 bg-ink/40 text-ivory hover:border-gold-bright hover:text-gold-bright"><ArrowLeft size={18} /></button>
        <button type="button" onClick={() => scroll(1)} aria-label={labels.next} className="grid h-11 w-11 place-items-center rounded-[4px] border border-ivory/40 bg-ink/40 text-ivory hover:border-gold-bright hover:text-gold-bright"><ArrowRight size={18} /></button>
      </div>
      <div ref={track} className="-mx-5 flex snap-x snap-mandatory gap-6 overflow-x-auto px-5 pb-4 [scrollbar-width:none] md:-mx-10 md:px-10" tabIndex={0} aria-label="Upcoming festivals">
        {slides.map((s) => (
          <article key={s.id} data-slide className="group relative w-[85vw] shrink-0 snap-start overflow-hidden rounded-lg border border-gold/20 bg-ink/85 shadow-[var(--shadow-cinema)] sm:w-[420px]">
            <div className="relative aspect-[5/4] overflow-hidden">
              {s.image ? <Image src={s.image} alt="" fill sizes="420px" className="object-cover opacity-80 photo-grade transition-transform duration-[1.6s] ease-[var(--ease-luxe)] group-hover:scale-105" /> : <div className="cine-card-fallback" aria-hidden="true" />}
              <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/30 to-transparent" />
              {s.isDemo && <span className="absolute top-4 left-4 bg-gold px-2 py-0.5 text-[0.65rem] font-semibold text-forest-deep">{labels.demo}</span>}
            </div>
            <div className="relative -mt-16 p-7 text-ivory">
              <p className="flex items-center gap-2 text-sm font-semibold text-gold-bright"><CalendarDays size={15} />{s.dateLabel} · {s.durationLabel}</p>
              <h3 className="mt-3 font-display text-3xl !text-ivory">{s.name}</h3>
              <p className="mt-1 text-sm text-ivory/75">{s.temple}</p>
              <p className="mt-4 line-clamp-2 text-sm leading-relaxed text-ivory/85">{s.summary}</p>
              <Link href={s.href} className="mt-6 inline-flex items-center gap-2 text-[0.75rem] font-semibold tracking-[0.2em] text-gold uppercase">
                {labels.details} <ArrowRight size={14} className="transition-transform duration-500 group-hover:translate-x-1" />
              </Link>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
