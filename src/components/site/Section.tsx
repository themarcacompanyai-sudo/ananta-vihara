import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Reveal, SplitWords } from "./Reveal";
import { DisplayTitle, Eyebrow } from "@/components/cinematic/PremiumTypography";

export function SectionHeading({
  eyebrow,
  title,
  intro,
  align = "left",
  light = false,
  className,
  id,
}: {
  eyebrow: string;
  title: string;
  intro?: string;
  align?: "left" | "center";
  /** Kept for older call sites: colours now follow the surface (scene or paper) automatically. */
  light?: boolean;
  className?: string;
  id?: string;
}) {
  return (
    <div className={cn("max-w-3xl", align === "center" && "mx-auto text-center", className)}>
      <Reveal variant="fade">
        <Eyebrow>{eyebrow}</Eyebrow>
      </Reveal>
      <Reveal variant="draw" delay={0.1} className={cn("rule-gold mt-5", align === "center" && "mx-auto [transform-origin:50%_50%]")} aria-hidden="true">
        {null}
      </Reveal>
      <Reveal variant="words" delay={0.05}>
        <DisplayTitle id={id} size="section" className={cn("mt-6", light && "!text-ivory")}>
          <SplitWords text={title} />
        </DisplayTitle>
      </Reveal>
      {intro && (
        <Reveal delay={0.25}>
          <p className="section-intro mt-5">{intro}</p>
        </Reveal>
      )}
    </div>
  );
}

export function Container({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("mx-auto max-w-[1400px] px-5 md:px-10", className)}>{children}</div>;
}

export function DemoBadge({ label }: { label: string }) {
  return <span className="inline-block rounded-[2px] bg-gold-deep px-2 py-0.5 text-[0.65rem] font-bold tracking-wider text-white uppercase">{label}</span>;
}

/**
 * Inner-page masthead: an ash band with a faint lattice and a brass rule,
 * set under the header, with the page title in the editorial serif.
 */
export function PageHero({
  eyebrow,
  title,
  intro,
  size = "tall",
  titleLang,
  children,
}: {
  eyebrow: ReactNode;
  title: string;
  intro?: ReactNode;
  size?: "tall" | "compact";
  titleLang?: string;
  children?: ReactNode;
}) {
  return (
    <section className={cn("cine-mast", size === "compact" && "is-compact")}>
      <Container className="relative w-full">
        <Eyebrow className="cine-in" style={{ "--d": "0s" } as CSSProperties}>
          {eyebrow}
        </Eyebrow>
        <DisplayTitle as="h1" size="page" lang={titleLang} className="cine-mast-title cine-in mt-5 max-w-5xl" style={{ "--d": ".08s" } as CSSProperties}>
          {title}
        </DisplayTitle>
        {intro && (
          <p className="cine-mast-intro cine-in mt-6 max-w-2xl" style={{ "--d": ".18s" } as CSSProperties}>
            {intro}
          </p>
        )}
        {children && (
          <div className="cine-in mt-8" style={{ "--d": ".26s" } as CSSProperties}>
            {children}
          </div>
        )}
      </Container>
    </section>
  );
}

/** The white surface that carries a page's working content (lists, forms, long text). */
export function PageSheet({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("paper-sheet", className)}>{children}</div>;
}

/** A thin brass ornament: two fading rules around a small lotus-diamond motif. */
export function Ornament({ className }: { className?: string }) {
  return (
    <div className={cn("ornament w-full max-w-xs", className)} aria-hidden="true">
      <svg width="34" height="14" viewBox="0 0 34 14" fill="none" stroke="currentColor" strokeWidth="1">
        <path d="M17 1 23 7 17 13 11 7Z" />
        <path d="M17 4.5 19.5 7 17 9.5 14.5 7Z" fill="currentColor" stroke="none" opacity=".55" />
        <path d="M1 7h7M26 7h7" />
        <circle cx="8.5" cy="7" r="1" fill="currentColor" stroke="none" />
        <circle cx="25.5" cy="7" r="1" fill="currentColor" stroke="none" />
      </svg>
    </div>
  );
}
