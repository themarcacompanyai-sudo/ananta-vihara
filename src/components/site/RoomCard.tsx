"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef } from "react";
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "motion/react";
import { Users, BedDouble, ArrowUpRight } from "lucide-react";

export interface RoomCardData {
  slug: string;
  name: string;
  summary: string;
  image: string | null;
  imageAlt: string;
  maxOccupancy: number;
  beds: string;
  amenities: string[];
  priceLabel: string;
  isDemo?: boolean;
}

/** Room card with a subtle 3D tilt on fine pointers. */
export function RoomCard({ room, href, bookHref, labels }: { room: RoomCardData; href: string; bookHref: string; labels: { from: string; perNight: string; guests: string; view: string; check: string } }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const rx = useSpring(useTransform(my, [-0.5, 0.5], [5, -5]), { stiffness: 140, damping: 18 });
  const ry = useSpring(useTransform(mx, [-0.5, 0.5], [-6, 6]), { stiffness: 140, damping: 18 });

  const move = (e: React.PointerEvent) => {
    if (reduce || e.pointerType !== "mouse" || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    mx.set((e.clientX - r.left) / r.width - 0.5);
    my.set((e.clientY - r.top) / r.height - 0.5);
  };
  const leave = () => {
    mx.set(0);
    my.set(0);
  };

  return (
    <motion.article
      ref={ref}
      onPointerMove={move}
      onPointerLeave={leave}
      style={{ rotateX: rx, rotateY: ry, transformPerspective: 1200 }}
      className="group relative flex h-full flex-col overflow-hidden rounded-lg bg-white shadow-[var(--shadow-cinema)] transition-shadow duration-700 hover:shadow-lift"
    >
      <Link href={href} className="relative block aspect-[4/5] overflow-hidden" aria-label={room.name}>
        {room.image && (
          <Image src={room.image} alt={room.imageAlt} fill sizes="(min-width: 1024px) 40vw, 100vw" className="object-cover photo-grade transition-transform duration-[1.6s] ease-[var(--ease-luxe)] group-hover:scale-[1.06]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-forest-deep/70 via-transparent to-transparent" />
        <div className="absolute bottom-0 left-0 p-6 text-ivory">
          <p className="text-[0.7rem] font-bold tracking-[0.25em] text-gold-bright uppercase">{labels.from}</p>
          <p className="font-display text-3xl">{room.priceLabel} <span className="text-sm font-sans text-ivory/70">/ {labels.perNight}</span></p>
        </div>
        {room.isDemo && <span className="absolute top-4 left-4 bg-gold px-2 py-1 text-[0.65rem] font-semibold text-forest-deep">DEMO</span>}
      </Link>
      <div className="flex flex-1 flex-col p-7">
        <h3 className="type-card">{room.name}</h3>
        <p className="mt-3 text-[0.95rem] leading-relaxed text-stone">{room.summary}</p>
        <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm text-charcoal/80">
          <span className="inline-flex items-center gap-2"><Users size={15} className="text-gold" />{labels.guests}</span>
          <span className="inline-flex items-center gap-2"><BedDouble size={15} className="text-gold" />{room.beds}</span>
        </div>
        <ul className="mt-5 flex flex-wrap gap-2">
          {room.amenities.slice(0, 5).map((a) => (
            <li key={a} className="rounded-[3px] border border-mist px-2.5 py-1 text-[0.72rem] text-stone">{a}</li>
          ))}
        </ul>
        <div className="mt-auto flex flex-wrap gap-3 pt-7">
          <Link href={href} className="btn btn-ghost !min-h-11 flex-1">{labels.view}</Link>
          <Link href={bookHref} className="btn btn-forest !min-h-11 flex-1">{labels.check} <ArrowUpRight size={14} /></Link>
        </div>
      </div>
    </motion.article>
  );
}
