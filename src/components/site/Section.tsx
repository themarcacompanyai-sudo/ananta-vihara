import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Reveal } from "./Reveal";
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
    <Reveal className={cn("max-w-3xl", align === "center" && "mx-auto text-center", className)}>
      <Eyebrow>{eyebrow}</Eyebrow>
      <div className={cn("rule-gold mt-5", align === "center" && "mx-auto")} />
      <DisplayTitle id={id} size="section" className={cn("mt-6", light && "!text-ivory")}>
        {title}
      </DisplayTitle>
      {intro && <p className="section-intro mt-5">{intro}</p>}
    </Reveal>
  );
}

export function Container({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("mx-auto max-w-[1400px] px-5 md:px-10", className)}>{children}</div>;
}

export function DemoBadge({ label }: { label: string }) {
  return <span className="inline-block rounded-[3px] bg-gold px-2 py-0.5 text-[0.65rem] font-bold tracking-wider text-forest-deep uppercase">{label}</span>;
}

/**
 * Cinematic masthead for inner pages: transparent, so the page's scene in
 * the living background shows through, with the title set large over a
 * readable scrim. Pages pick their scene by route (src/lib/cinematic/scenes).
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

/**
 * The ivory reading surface that carries a page's working content (lists,
 * forms, long text) over the living background, so nothing functional ever
 * sits on a busy photograph.
 */
export function PageSheet({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("paper-sheet", className)}>{children}</div>;
}
