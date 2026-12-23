import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/cn";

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
 * Photographic card: white, with a fine border, a large image that eases in
 * on hover, serif title, brass rule and one clear call to action. The title
 * link covers the card, so there is a single tab stop.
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
    <article
      lang={lang}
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
    </article>
  );
}
