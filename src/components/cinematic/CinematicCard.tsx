"use client";

import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";
import { motion, useMotionValue, useSpring, useTransform } from "motion/react";
import { cn } from "@/lib/cn";
import { useCinema } from "./store";

export interface CinematicCardProps {
  href: string;
  title: string;
  eyebrow?: ReactNode;
  summary?: ReactNode;
  meta?: ReactNode;
  cta?: string;
  image?: { src: string; alt: string } | null;
  sizes?: string;
  /** overlay: text set over the photograph. stacked: photograph above a text panel. */
  variant?: "overlay" | "stacked";
  /** The surface the card sits on, for its text panel. */
  surface?: "dark" | "paper";
  aspect?: string;
  badge?: ReactNode;
  heading?: "h2" | "h3";
  lang?: string;
  className?: string;
}

/**
 * Photographic card: large image that eases in on hover, serif title,
 * gold rule, one clear call to action. The title link covers the card, so
 * there is a single tab stop. A gentle 3D tilt follows a mouse on desktop.
 */
export function CinematicCard({
  href,
  title,
  eyebrow,
  summary,
  meta,
  cta,
  image,
  sizes = "(min-width: 1024px) 30vw, (min-width: 640px) 50vw, 100vw",
  variant = "stacked",
  surface = "dark",
  aspect = "aspect-[4/5]",
  badge,
  heading: H = "h3",
  lang,
  className,
}: CinematicCardProps) {
  const tier = useCinema((s) => s.tier);
  const paused = useCinema((s) => s.paused);
  const tilt = tier === "full" && !paused;
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const rx = useSpring(useTransform(my, [-0.5, 0.5], [4, -4]), { stiffness: 150, damping: 20 });
  const ry = useSpring(useTransform(mx, [-0.5, 0.5], [-5, 5]), { stiffness: 150, damping: 20 });

  const move = (e: React.PointerEvent<HTMLElement>) => {
    if (!tilt || e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect();
    mx.set((e.clientX - r.left) / r.width - 0.5);
    my.set((e.clientY - r.top) / r.height - 0.5);
  };
  const leave = () => {
    mx.set(0);
    my.set(0);
  };

  const media = (
    <div className={cn("cine-card-media", variant === "overlay" ? "absolute inset-0" : cn("relative", aspect))}>
      {image ? (
        <Image src={image.src} alt={image.alt} fill sizes={sizes} className="cine-card-img object-cover photo-grade" />
      ) : (
        <div className="cine-card-fallback" aria-hidden="true" />
      )}
      <div className="cine-card-veil" />
      {badge && <div className="absolute top-4 left-4 z-[2]">{badge}</div>}
    </div>
  );

  return (
    <motion.article
      lang={lang}
      onPointerMove={move}
      onPointerLeave={leave}
      style={tilt ? { rotateX: rx, rotateY: ry, transformPerspective: 1100 } : undefined}
      className={cn("cine-card group", `is-${variant}`, `on-${surface}`, variant === "overlay" && aspect, className)}
    >
      {media}
      <div className="cine-card-body">
        {eyebrow && <p className="cine-card-eyebrow">{eyebrow}</p>}
        <H className="cine-card-title type-card">
          <Link href={href} className="cine-card-link">
            {title}
          </Link>
        </H>
        <span className="cine-card-rule" aria-hidden="true" />
        {summary && <div className="cine-card-summary">{summary}</div>}
        {meta && <div className="cine-card-meta">{meta}</div>}
        {cta && (
          <span className="cine-card-cta" aria-hidden="true">
            {cta} <ArrowUpRight size={15} />
          </span>
        )}
      </div>
    </motion.article>
  );
}
