"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { MapPin, Navigation } from "lucide-react";
import { cn } from "@/lib/cn";
import type { MapMarker } from "@/components/maps/LeafletMap";

const LeafletMap = dynamic(() => import("@/components/maps/LeafletMap").then((m) => m.LeafletMap), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-cream" />,
});

export interface DestinationItem {
  id: string;
  name: string;
  town: string;
  distanceLabel: string;
  intro: string;
  image: string | null;
  href: string;
  directionsHref: string;
  lat: number | null;
  lng: number | null;
  isDemo: boolean;
}

export function SacredDestinations({
  items,
  property,
  labels,
}: {
  items: DestinationItem[];
  property: { lat: number; lng: number; name: string } | null;
  labels: { explore: string; directions: string; mapUnavailable: string; demo: string };
}) {
  const [active, setActive] = useState<string | null>(items[0]?.id ?? null);
  const markers: MapMarker[] = [
    ...(property ? [{ id: "property", lat: property.lat, lng: property.lng, title: property.name, kind: "property" as const }] : []),
    ...items
      .filter((i) => i.lat !== null && i.lng !== null)
      .map((i, idx) => ({ id: i.id, lat: i.lat!, lng: i.lng!, title: i.name, subtitle: i.distanceLabel, href: i.href, kind: "temple" as const, label: String(idx + 1) })),
  ];
  const current = items.find((i) => i.id === active) ?? items[0];

  return (
    <div className="grid gap-8 lg:grid-cols-12">
      <ol className="min-w-0 space-y-px lg:col-span-5" aria-label="Temples">
        {items.map((t, idx) => (
          <li key={t.id}>
            <button
              type="button"
              onClick={() => setActive(t.id)}
              onMouseEnter={() => setActive(t.id)}
              aria-pressed={active === t.id}
              className={cn(
                "group flex w-full items-baseline gap-5 border-b border-mist py-5 text-left transition-colors duration-500",
                active === t.id ? "text-forest" : "text-charcoal hover:text-forest",
              )}
            >
              <span className="w-6 font-display text-lg text-gold-deep">{String(idx + 1).padStart(2, "0")}</span>
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                <span className="block font-display text-2xl leading-tight">{t.name}</span>
                <span className="mt-1 flex items-center gap-1.5 text-sm text-stone"><MapPin size={13} />{t.town} · {t.distanceLabel}</span>
              </span>
              <span className={cn("h-px w-8 bg-gold transition-all duration-700", active === t.id ? "w-12 opacity-100" : "opacity-0")} />
            </button>
          </li>
        ))}
      </ol>
      <div className="min-w-0 lg:col-span-7">
        <div className="relative aspect-[4/3] overflow-hidden bg-cream shadow-soft">
          {markers.length > 0 ? (
            <LeafletMap markers={markers} activeId={active} onSelect={setActive} className="h-full w-full" />
          ) : (
            <div className="grid h-full place-items-center p-10 text-center text-stone">{labels.mapUnavailable}</div>
          )}
        </div>
        {current && (
          <div className="mt-6 grid gap-5 bg-white p-6 shadow-soft sm:grid-cols-[160px_1fr]">
            {current.image && (
              <div className="relative aspect-square overflow-hidden">
                <Image src={current.image} alt="" fill sizes="160px" className="object-cover photo-grade" />
              </div>
            )}
            <div>
              {current.isDemo && <span className="mb-2 inline-block bg-gold px-2 py-0.5 text-[0.65rem] font-semibold text-forest-deep">{labels.demo}</span>}
              <h3 className="font-display text-2xl">{current.name}</h3>
              <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-stone">{current.intro}</p>
              <div className="mt-4 flex flex-wrap gap-3">
                <Link href={current.href} className="btn btn-forest !min-h-10 !px-4">{labels.explore}</Link>
                <a href={current.directionsHref} target="_blank" rel="noopener noreferrer" className="btn btn-ghost !min-h-10 !px-4"><Navigation size={14} />{labels.directions}</a>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
