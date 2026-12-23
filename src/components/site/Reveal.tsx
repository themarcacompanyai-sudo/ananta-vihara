import { Fragment, type CSSProperties, type HTMLAttributes, type ReactNode } from "react";

export type RevealVariant = "rise" | "fade" | "mask" | "curtain" | "wipe-left" | "wipe-right" | "words" | "draw";

/**
 * Marks content for a scroll entrance. MotionDirector (GSAP ScrollTrigger)
 * adds .is-in when it comes into view; CSS runs the entrance for the chosen
 * variant. Server-rendered and visible by default: nothing is hidden without
 * JavaScript, for reduced motion or on frugal devices.
 */
export function Reveal({
  children,
  delay = 0,
  variant = "rise",
  className,
  as: Tag = "div",
  style,
  ...rest
}: {
  children: ReactNode;
  delay?: number;
  variant?: RevealVariant;
  className?: string;
  as?: "div" | "section" | "li" | "article" | "figure" | "span" | "p" | "header";
  /** Kept for older call sites; the distance is set in CSS. */
  y?: number;
} & Omit<HTMLAttributes<HTMLElement>, "children">) {
  const { y: _y, ...attrs } = rest as typeof rest & { y?: number };
  void _y;
  return (
    <Tag data-reveal={variant} className={className} style={{ ...(delay ? { "--rd": `${delay}s` } : {}), ...style } as CSSProperties} {...attrs}>
      {children}
    </Tag>
  );
}

/** Splits text into words that rise in sequence (use with variant "words"). */
export function SplitWords({ text }: { text: string }) {
  const words = text.split(/\s+/).filter(Boolean);
  return (
    <span className="split-words">
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {words.map((w, i) => (
          <Fragment key={i}>
            <span className="w" style={{ "--wi": i } as CSSProperties}>
              <span>{w}</span>
            </span>
            {i < words.length - 1 ? " " : null}
          </Fragment>
        ))}
      </span>
    </span>
  );
}
