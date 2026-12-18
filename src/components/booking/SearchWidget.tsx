"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { localePath, type Dictionary, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/cn";

function isoToday(offset = 0) {
  const d = new Date(Date.now() + 330 * 60_000);
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}

export interface SearchDefaults {
  checkIn?: string;
  checkOut?: string;
  adults?: number;
  children?: number;
  room?: string;
}

/** Availability search. Submits to /book, which queries the live availability API. */
export function SearchWidget({
  locale,
  dict,
  rooms,
  defaults = {},
  variant = "glass",
  compact = false,
  onSearch,
}: {
  locale: Locale;
  dict: Dictionary["search"];
  rooms: { slug: string; name: string }[];
  defaults?: SearchDefaults;
  variant?: "glass" | "solid";
  /** Stack the fields vertically (narrow sidebars). */
  compact?: boolean;
  onSearch?: (v: Required<Omit<SearchDefaults, "room">> & { room: string }) => void;
}) {
  const router = useRouter();
  const today = useMemo(() => isoToday(), []);
  const [checkIn, setCheckIn] = useState(defaults.checkIn ?? isoToday(7));
  const [checkOut, setCheckOut] = useState(defaults.checkOut ?? isoToday(8));
  const [adults, setAdults] = useState(defaults.adults ?? 2);
  const [children, setChildren] = useState(defaults.children ?? 0);
  const [room, setRoom] = useState(defaults.room ?? "");
  const invalid = checkOut <= checkIn;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (invalid) return;
    if (onSearch) return onSearch({ checkIn, checkOut, adults, children, room });
    const qs = new URLSearchParams({ checkIn, checkOut, adults: String(adults), children: String(children) });
    if (room) qs.set("room", room);
    router.push(`${localePath(locale, "/book")}?${qs}`);
  };

  const glass = variant === "glass";
  const label = cn("field-label", glass && "!text-ivory/60");
  const input = cn("w-full bg-transparent py-2 text-[0.95rem] outline-none", glass ? "text-ivory [color-scheme:dark]" : "text-charcoal");

  return (
    <form
      onSubmit={submit}
      aria-label="Check availability"
      className={cn(
        compact ? "grid grid-cols-2 gap-px overflow-hidden [&>*:nth-child(n+5)]:col-span-2" : "grid grid-cols-2 gap-px overflow-hidden md:grid-cols-[1.2fr_1.2fr_0.7fr_0.7fr_1.3fr_auto]",
        glass ? "border border-ivory/15 bg-ivory/10 backdrop-blur-xl" : "border border-mist bg-mist shadow-soft",
      )}
    >
      {[
        { id: "checkIn", label: dict.checkIn, value: checkIn, min: today, set: (v: string) => { setCheckIn(v); if (v >= checkOut) setCheckOut(isoDayAfter(v)); } },
        { id: "checkOut", label: dict.checkOut, value: checkOut, min: isoDayAfter(checkIn), set: setCheckOut },
      ].map((f) => (
        <label key={f.id} className={cn("px-4 py-3", glass ? "bg-forest-deep/40" : "bg-white")}>
          <span className={label}>{f.label}</span>
          <input type="date" required className={input} value={f.value} min={f.min} onChange={(e) => f.set(e.target.value)} aria-invalid={f.id === "checkOut" && invalid} />
        </label>
      ))}
      <label className={cn("px-4 py-3", glass ? "bg-forest-deep/40" : "bg-white")}>
        <span className={label}>{dict.adults}</span>
        <select className={input} value={adults} onChange={(e) => setAdults(Number(e.target.value))}>
          {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n} className="text-charcoal">{n}</option>)}
        </select>
      </label>
      <label className={cn("px-4 py-3", glass ? "bg-forest-deep/40" : "bg-white")}>
        <span className={label}>{dict.children}</span>
        <select className={input} value={children} onChange={(e) => setChildren(Number(e.target.value))}>
          {[0, 1, 2, 3, 4].map((n) => <option key={n} value={n} className="text-charcoal">{n}</option>)}
        </select>
      </label>
      <label className={cn("col-span-2 px-4 py-3 md:col-span-1", glass ? "bg-forest-deep/40" : "bg-white")}>
        <span className={label}>{dict.roomType}</span>
        <select className={input} value={room} onChange={(e) => setRoom(e.target.value)}>
          <option value="" className="text-charcoal">{dict.anyRoom}</option>
          {rooms.map((r) => <option key={r.slug} value={r.slug} className="text-charcoal">{r.name}</option>)}
        </select>
      </label>
      <button type="submit" disabled={invalid} className="btn btn-gold col-span-2 !min-h-16 md:col-span-1">
        <Search size={16} /> {dict.submit}
      </button>
    </form>
  );
}

function isoDayAfter(d: string) {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + 1);
  return x.toISOString().slice(0, 10);
}
