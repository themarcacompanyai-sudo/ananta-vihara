"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";

/** Month grid of nightly availability (data from the live inventory ledger). */
export function AvailabilityCalendar({ days, locale, labels }: { days: { date: string; free: boolean }[]; locale: "en" | "ta"; labels: { free: string; booked: string } }) {
  const months = useMemo(() => {
    const m = new Map<string, { date: string; free: boolean }[]>();
    days.forEach((d) => {
      const k = d.date.slice(0, 7);
      m.set(k, [...(m.get(k) ?? []), d]);
    });
    return [...m.entries()];
  }, [days]);
  const [idx, setIdx] = useState(0);
  if (!months.length) return null;
  const [key, list] = months[idx];
  const first = new Date(`${key}-01T00:00:00Z`);
  const lead = first.getUTCDay();
  const dim = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const byDate = new Map(list.map((d) => [d.date, d.free]));
  const fmt = new Intl.DateTimeFormat(locale === "ta" ? "ta-IN" : "en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
  const wd = new Intl.DateTimeFormat(locale === "ta" ? "ta-IN" : "en-IN", { weekday: "narrow", timeZone: "UTC" });

  return (
    <div className="bg-white p-6 shadow-soft">
      <div className="flex items-center justify-between">
        <button type="button" onClick={() => setIdx((v) => Math.max(0, v - 1))} disabled={idx === 0} aria-label="Previous month" className="p-2 disabled:opacity-30"><ChevronLeft size={18} /></button>
        <p className="font-display text-xl">{fmt.format(first)}</p>
        <button type="button" onClick={() => setIdx((v) => Math.min(months.length - 1, v + 1))} disabled={idx === months.length - 1} aria-label="Next month" className="p-2 disabled:opacity-30"><ChevronRight size={18} /></button>
      </div>
      <div className="mt-4 grid grid-cols-7 gap-1 text-center text-[0.7rem] text-stone">
        {Array.from({ length: 7 }, (_, i) => <span key={i}>{wd.format(new Date(Date.UTC(2023, 0, 1 + i)))}</span>)}
      </div>
      <div className="mt-2 grid grid-cols-7 gap-1 text-center text-sm">
        {Array.from({ length: lead }, (_, i) => <span key={`l${i}`} />)}
        {Array.from({ length: dim }, (_, i) => {
          const date = `${key}-${String(i + 1).padStart(2, "0")}`;
          const state = byDate.get(date);
          return (
            <span key={date} className={cn("grid aspect-square place-items-center", state === undefined ? "text-mist" : state ? "bg-emerald/10 text-forest" : "bg-charcoal/5 text-stone line-through")} aria-label={`${date}: ${state === undefined ? "" : state ? labels.free : labels.booked}`}>
              {i + 1}
            </span>
          );
        })}
      </div>
      <div className="mt-4 flex gap-5 text-xs text-stone">
        <span className="flex items-center gap-2"><span className="h-3 w-3 bg-emerald/20" />{labels.free}</span>
        <span className="flex items-center gap-2"><span className="h-3 w-3 bg-charcoal/10" />{labels.booked}</span>
      </div>
    </div>
  );
}
