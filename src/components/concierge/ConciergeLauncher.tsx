"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { Sparkles } from "lucide-react";
import type { Dictionary, Locale } from "@/lib/i18n";

const ConciergePanel = dynamic(() => import("./ConciergePanel").then((m) => m.ConciergePanel), { ssr: false });

/** Floating button; the chat panel's code is only downloaded on first open. */
export function ConciergeLauncher({ locale, dict }: { locale: Locale; dict: Dictionary["concierge"] }) {
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => { setLoaded(true); setOpen(true); }}
          onPointerEnter={() => setLoaded(true)}
          className="group fixed right-5 bottom-5 z-40 flex items-center gap-3 rounded-full bg-forest-deep p-2 text-ivory shadow-lift ring-1 ring-gold/40 transition-transform duration-500 hover:-translate-y-0.5 md:right-8 md:bottom-8"
          aria-label={dict.open}
        >
          <span className="grid h-9 w-9 place-items-center rounded-full bg-gold text-forest-deep"><Sparkles size={18} /></span>
          <span className="hidden text-sm font-medium group-hover:md:inline group-hover:pr-3">{dict.open}</span>
        </button>
      )}
      {loaded && <ConciergePanel open={open} onClose={() => setOpen(false)} locale={locale} dict={dict} />}
    </>
  );
}
