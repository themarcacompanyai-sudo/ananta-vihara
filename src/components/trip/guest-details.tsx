"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { JCOPY } from "@/components/journey/copy";
import type { PlanGuest } from "@/lib/domain/plan-guest";
import type { TripLocale } from "@/lib/domain/trip";
import { localePath } from "@/lib/i18n";

// The page has two planners; what a guest types in one is filled in in the other. Kept in memory only.
const EMPTY: PlanGuest = { name: "", phone: "", email: "" };
let now = EMPTY;
const listeners = new Set<() => void>();
const subscribe = (f: () => void) => { listeners.add(f); return () => void listeners.delete(f); };
const change = (part: Partial<PlanGuest>) => { now = { ...now, ...part }; listeners.forEach((f) => f()); };
export const useGuest = () => useSyncExternalStore(subscribe, () => now, () => EMPTY);

const KEYS = ["name", "phone", "email"] as const;
const INPUT = {
  name: { type: "text", autoComplete: "name", minLength: 2, maxLength: 120 },
  phone: { type: "tel", autoComplete: "tel", inputMode: "tel", maxLength: 20 },
  email: { type: "email", autoComplete: "email", inputMode: "email", maxLength: 200 },
} as const;

/** Name, mobile and email, all required. `look` matches the form it sits in. */
export function GuestFields({ id, locale, look, bad, onEdit }: { id: string; locale: TripLocale; look: "trip" | "site"; bad?: keyof PlanGuest | null; onEdit?: () => void }) {
  const c = JCOPY[locale];
  const guest = useGuest();
  const trip = look === "trip";
  return (
    <fieldset className={trip ? "jguest" : "min-w-0"}>
      <legend className={trip ? undefined : "eyebrow mb-3"}>{c.yours}</legend>
      <p className={trip ? "hint" : "mb-4 text-sm text-stone"}>{c.yoursHint} <Link href={localePath(locale, "/policies/privacy")} target="_blank" className="underline">{c.privacy}</Link></p>
      <div className={trip ? "jq-grid" : "grid gap-4"}>
        {KEYS.map((k) => (
          <div key={k} className={trip ? "field jq" : undefined}>
            <label htmlFor={`${id}-${k}`} className={trip ? undefined : "field-label"}>{c.who[k]}</label>
            <input id={`${id}-${k}`} name={k} className={trip ? undefined : "field"} required {...INPUT[k]} value={guest[k]} aria-invalid={bad === k || undefined} onChange={(e) => { change({ [k]: e.target.value }); onEdit?.(); }} />
          </div>
        ))}
      </div>
    </fieldset>
  );
}
