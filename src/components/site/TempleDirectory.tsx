"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import { CalendarDays, MapPin, Navigation, Search } from "lucide-react";
import { cn } from "@/lib/cn";
import type { MapMarker } from "@/components/maps/LeafletMap";
import type { DestinationItem } from "./SacredDestinations";
import { DemoBadge } from "./Section";

const LeafletMap = dynamic(() => import("@/components/maps/LeafletMap").then((m) => m.LeafletMap), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-cream" />,
});

export interface DirectoryItem extends DestinationItem {
  nameAlt: string;
  deity: string;
  category: string;
  circuits: string[];
  distanceKm: number | null;
  festivals: number;
}

export function TempleDirectory({
  items,
  property,
  categories,
  initialCategory,
  labels,
}: {
  items: DirectoryItem[];
  property: { lat: number; lng: number; name: string } | null;
  categories: Record<string, string>;
  initialCategory: string;
  labels: { search: string; category: string; allCategories: string; deity: string; explore: string; directions: string; mapUnavailable: string; demo: string; withFestivals: string; maxDistance: string; any: string; results: string; none: string; upcoming: string };
}) {
  const [text, setText] = useState("");
  const [cat, setCat] = useState(initialCategory);
  const [deity, setDeity] = useState("");
  const [maxKm, setMaxKm] = useState(0);
  const [fest, setFest] = useState(false);
  const [active, setActive] = useState<string | null>(null);

  const deities = useMemo(() => [...new Set(items.map((i) => i.deity).filter(Boolean))].sort(), [items]);
  const usedCats = useMemo(() => Object.keys(categories).filter((c) => items.some((i) => i.category === c || i.circuits.includes(c))), [items, categories]);

  const list = useMemo(() => {
    const needle = text.trim().toLowerCase();
    return items.filter(
      (i) =>
        (!needle || [i.name, i.nameAlt, i.town, i.deity].some((v) => v.toLowerCase().includes(needle))) &&
        (!cat || i.category === cat || i.circuits.includes(cat)) &&
        (!deity || i.deity === deity) &&
        (!maxKm || (i.distanceKm !== null && i.distanceKm <= maxKm)) &&
        (!fest || i.festivals > 0),
    );
  }, [items, text, cat, deity, maxKm, fest]);

  const markers: MapMarker[] = [
    ...(property ? [{ id: "property", lat: property.lat, lng: property.lng, title: property.name, kind: "property" as const }] : []),
    ...list
      .filter((i) => i.lat !== null && i.lng !== null)
      .map((i, idx) => ({ id: i.id, lat: i.lat!, lng: i.lng!, title: i.name, subtitle: i.distanceLabel, href: i.href, kind: "temple" as const, label: String(idx + 1) })),
  ];

  return (
    <div>
      <div className="grid gap-px bg-mist shadow-soft sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_auto]">
        <label className="flex items-center gap-3 bg-white px-4 py-3">
          <Search size={16} className="text-gold" />
          <span className="sr-only">{labels.search}</span>
          <input className="w-full bg-transparent py-2 outline-none" placeholder={labels.search} value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        <label className="bg-white px-4 py-3">
          <span className="field-label">{labels.category}</span>
          <select className="w-full bg-transparent outline-none" value={cat} onChange={(e) => setCat(e.target.value)}>
            <option value="">{labels.allCategories}</option>
            {usedCats.map((c) => (
              <option key={c} value={c}>
                {categories[c]}
              </option>
            ))}
          </select>
        </label>
        <label className="bg-white px-4 py-3">
          <span className="field-label">{labels.deity}</span>
          <select className="w-full bg-transparent outline-none" value={deity} onChange={(e) => setDeity(e.target.value)}>
            <option value="">{labels.any}</option>
            {deities.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </label>
        <label className="bg-white px-4 py-3">
          <span className="field-label">{labels.maxDistance}</span>
          <select className="w-full bg-transparent outline-none" value={maxKm} onChange={(e) => setMaxKm(Number(e.target.value))}>
            <option value={0}>{labels.any}</option>
            {[5, 10, 20, 40].map((k) => (
              <option key={k} value={k}>
                ≤ {k} km
              </option>
            ))}
          </select>
        </label>
        <label className="flex cursor-pointer items-center gap-3 bg-white px-4 py-3 text-sm">
          <input type="checkbox" className="h-4 w-4 accent-[#123b32]" checked={fest} onChange={(e) => setFest(e.target.checked)} />
          {labels.withFestivals}
        </label>
      </div>

      <p className="mt-6 text-sm text-stone" aria-live="polite">
        {labels.results.replace("{n}", String(list.length))}
      </p>

      <div className="mt-6 grid gap-10 lg:grid-cols-12">
        <ul className="grid gap-6 sm:grid-cols-2 lg:col-span-7">
          {list.map((t, idx) => (
            <li key={t.id} onMouseEnter={() => setActive(t.id)} className={cn("group bg-white shadow-soft transition-shadow duration-500", active === t.id && "ring-1 ring-gold")}>
              <Link href={t.href} className="block">
                <div className="relative aspect-[4/3] overflow-hidden bg-forest">
                  {t.image ? (
                    <Image src={t.image} alt="" fill sizes="(min-width:1024px) 25vw, 50vw" className="object-cover transition-transform duration-[1.4s] group-hover:scale-105" />
                  ) : (
                    <div className="grain absolute inset-0 grid place-items-center bg-gradient-to-br from-forest to-forest-deep">
                      <span className="font-display text-6xl text-gold/30">{idx + 1}</span>
                    </div>
                  )}
                  {t.isDemo && (
                    <span className="absolute top-3 left-3">
                      <DemoBadge label={labels.demo} />
                    </span>
                  )}
                </div>
                <div className="p-5">
                  <p className="text-[0.7rem] tracking-[0.2em] text-gold uppercase">{categories[t.category] ?? t.category}</p>
                  <h3 className="mt-2 font-display text-2xl leading-tight group-hover:text-forest">{t.name}</h3>
                  <p className="text-sm text-stone">{t.nameAlt}</p>
                  <p className="mt-3 flex items-center gap-2 text-sm text-charcoal/80">
                    <MapPin size={14} className="text-gold" /> {t.town} · {t.distanceLabel}
                  </p>
                  {t.festivals > 0 && (
                    <p className="mt-1 flex items-center gap-2 text-sm text-emerald">
                      <CalendarDays size={14} /> {labels.upcoming}: {t.festivals}
                    </p>
                  )}
                </div>
              </Link>
              <div className="flex border-t border-mist text-xs tracking-[0.18em] uppercase">
                <Link href={t.href} className="flex-1 px-5 py-3 hover:text-forest">
                  {labels.explore}
                </Link>
                <a href={t.directionsHref} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 border-l border-mist px-5 py-3 hover:text-forest">
                  <Navigation size={12} /> {labels.directions}
                </a>
              </div>
            </li>
          ))}
          {list.length === 0 && <li className="text-stone sm:col-span-2">{labels.none}</li>}
        </ul>
        <div className="lg:col-span-5">
          <div className="sticky top-24 h-[70vh] min-h-[420px] overflow-hidden bg-cream">
            {markers.length > 0 ? (
              <LeafletMap markers={markers} activeId={active} onSelect={setActive} className="h-full w-full" />
            ) : (
              <p className="grid h-full place-items-center p-8 text-center text-sm text-stone">{labels.mapUnavailable}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
