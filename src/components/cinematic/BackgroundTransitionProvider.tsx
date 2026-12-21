"use client";

import { createContext, useContext, useEffect, useMemo, type ReactNode } from "react";
import type { CinematicPlan } from "@/lib/cinematic/resolve";
import type { Locale } from "@/lib/i18n";
import { cinema } from "./store";
import { detectTier } from "./tier";

interface CinemaContext {
  plan: CinematicPlan;
  locale: Locale;
}

const Ctx = createContext<CinemaContext | null>(null);

export function useCinemaPlan(): CinemaContext {
  const c = useContext(Ctx);
  if (!c) throw new Error("Cinematic components must sit inside BackgroundTransitionProvider.");
  return c;
}

/**
 * Holds today's background plan (resolved on the server from the Cinematic
 * Media Studio configuration) and keeps the motion tier in step with the
 * visitor's settings. Business components never touch it.
 */
export function BackgroundTransitionProvider({ plan, locale, children }: CinemaContext & { children: ReactNode }) {
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const wide = window.matchMedia("(min-width: 1024px)");
    const update = () => {
      const next = detectTier();
      if (next !== cinema.get().tier) cinema.setTier(next);
    };
    reduce.addEventListener("change", update);
    wide.addEventListener("change", update);
    return () => {
      reduce.removeEventListener("change", update);
      wide.removeEventListener("change", update);
    };
  }, []);
  const value = useMemo(() => ({ plan, locale }), [plan, locale]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
