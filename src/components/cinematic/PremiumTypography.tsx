import type { CSSProperties, ElementType, ReactNode } from "react";
import { cn } from "@/lib/cn";

export type TypeSize = "hero" | "page" | "section" | "article" | "card";

/**
 * Heritage type roles. Cormorant Garamond 700 for English display, Noto Serif
 * Tamil 700 for Tamil (picked automatically by :lang), Manrope for the rest.
 * Sizes are fluid clamp() values (see --type-* in globals.css):
 * hero 46–110px, page 44–88px, section 36–72px, article 34–64px, card 24–36px.
 */
export function DisplayTitle({
  as: Tag = "h2",
  size = "section",
  className,
  children,
  id,
  lang,
  style,
}: {
  as?: ElementType;
  size?: TypeSize;
  className?: string;
  children: ReactNode;
  id?: string;
  lang?: string;
  style?: CSSProperties;
}) {
  return (
    <Tag id={id} lang={lang} style={style} className={cn(`type-${size}`, className)}>
      {children}
    </Tag>
  );
}

/** Small spaced capitals above a title. Colour follows the surface. */
export function Eyebrow({ children, className, as: Tag = "p", style }: { children: ReactNode; className?: string; as?: ElementType; style?: CSSProperties }) {
  return (
    <Tag className={cn("eyebrow", className)} style={style}>
      {children}
    </Tag>
  );
}

export function Lede({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn("type-lead", className)}>{children}</p>;
}

/** The brand name set as a title: spaced capitals, bold serif. */
export function Wordmark({ className, as: Tag = "span" }: { className?: string; as?: ElementType }) {
  return <Tag className={cn("wordmark", className)}>Ananta Vihara</Tag>;
}
