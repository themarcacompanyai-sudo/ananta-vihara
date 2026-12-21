"use client";

import { useEffect, useState } from "react";
import type { MarkdownHeading } from "@/lib/markdown";
import { cn } from "@/lib/cn";

/** Sticky contents list for long reads; marks the section being read. */
export function TableOfContents({ headings, label, className }: { headings: MarkdownHeading[]; label: string; className?: string }) {
  const [active, setActive] = useState<string | null>(null);
  useEffect(() => {
    const targets = headings.map((h) => document.getElementById(h.id)).filter((el): el is HTMLElement => el !== null);
    if (!targets.length) return;
    const io = new IntersectionObserver(
      (entries) => {
        const hit = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (hit) setActive(hit.target.id);
      },
      { rootMargin: "-12% 0px -70% 0px" },
    );
    targets.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [headings]);

  return (
    <nav aria-label={label} className={cn("text-sm", className)}>
      <p className="eyebrow">{label}</p>
      <ol className="mt-4 space-y-1 border-l border-mist">
        {headings.map((h) => (
          <li key={h.id}>
            <a
              href={`#${h.id}`}
              aria-current={active === h.id ? "location" : undefined}
              className={cn(
                "-ml-px block border-l-2 py-1.5 leading-snug transition-colors",
                h.level === 3 ? "pl-7 text-[0.82rem]" : "pl-4 font-semibold",
                active === h.id ? "border-gold text-forest" : "border-transparent text-stone hover:text-forest",
              )}
            >
              {h.text}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
