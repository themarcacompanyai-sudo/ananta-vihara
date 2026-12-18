"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { Coffee, Flag, Home, MapPin } from "lucide-react";
import type { Dictionary, Locale } from "@/lib/i18n";
import { t } from "@/lib/i18n";
import type { MapMarker } from "@/components/maps/LeafletMap";
import type { Plan } from "@/server/services/planner";

const LeafletMap = dynamic(() => import("@/components/maps/LeafletMap").then((m) => m.LeafletMap), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-cream" />,
});

const km = (m: number | null) => (m == null ? "—" : `${(m / 1000).toFixed(1)} km`);
export function duration(minutes: number, locale: Locale) {
  const m = Math.round(minutes);
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (locale === "ta") return h ? `${h} மணி ${r} நிமி` : `${r} நிமி`;
  return h ? `${h} h ${r} min` : `${r} min`;
}

export function ItineraryView({ plan, locale, dict, templeBase }: { plan: Plan; locale: Locale; dict: Dictionary["planner"]; templeBase: string }) {
  const name = (s: Plan["stops"][number]) => (locale === "ta" && s.label_ta ? s.label_ta : s.label);
  let n = 0;
  const markers: MapMarker[] = plan.stops
    .filter((s) => s.lat !== null && s.lng !== null && s.kind !== "end" && s.kind !== "lunch")
    .map((s, i) => ({ id: `${i}`, lat: s.lat!, lng: s.lng!, title: name(s), kind: s.kind === "start" ? ("property" as const) : ("temple" as const), label: s.kind === "temple" ? String(++n) : undefined }));
  n = 0;

  return (
    <div className="grid gap-10 lg:grid-cols-12">
      <div className="lg:col-span-6">
        <ol>
          {plan.stops.map((s, i) => {
            const leg = s.leg;
            return (
              <li key={i}>
                {leg && (leg.distance_m != null || leg.duration_s != null) && (
                  <div className="grid grid-cols-[4rem_2rem_1fr] gap-x-4">
                    <span />
                    <span className="mx-auto w-px self-stretch bg-gold/50" />
                    <p className="py-3 text-xs text-stone">
                      {leg.kind === "routed" && leg.duration_s != null
                        ? t(dict.byRoad, { km: km(leg.distance_m), time: duration(leg.duration_s / 60, locale) })
                        : t(dict.straight, { km: km(leg.distance_m) })}
                    </p>
                  </div>
                )}
                <div className="grid grid-cols-[4rem_2rem_1fr] items-start gap-x-4 py-2">
                  <span className="pt-1.5 text-right font-mono text-sm text-gold">{s.arrive ?? s.depart ?? ""}</span>
                  <span className="grid h-8 w-8 place-items-center rounded-full border border-gold bg-ivory text-xs text-forest">
                    {s.kind === "temple" ? ++n : s.kind === "lunch" ? <Coffee size={14} /> : s.kind === "start" ? <Flag size={14} /> : <Home size={14} />}
                  </span>
                  <div>
                    {s.kind === "temple" && s.slug ? (
                      <Link href={`${templeBase}/${s.slug}`} className="font-display text-2xl leading-tight hover:text-forest">
                        {name(s)}
                      </Link>
                    ) : (
                      <p className="font-display text-2xl leading-tight">{s.kind === "lunch" ? dict.lunch : name(s)}</p>
                    )}
                    {s.visit_minutes > 0 && <p className="text-sm text-stone">{t(dict.allow, { n: s.visit_minutes })}</p>}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>

        <div className="mt-10 space-y-2 border-t border-mist pt-6 text-sm">
          {plan.total_distance_m != null && (
            <p>
              {plan.distance_kind === "routed" && plan.total_minutes != null
                ? t(dict.totalRoad, { km: km(plan.total_distance_m), time: duration(plan.total_minutes, locale) })
                : t(dict.totalStraight, { km: km(plan.total_distance_m) })}
            </p>
          )}
          <p className="text-stone">{t(dict.visitTime, { time: duration(plan.visit_minutes, locale) })}</p>
          {plan.exceeds_hours && <p className="border-l-2 border-gold bg-cream px-4 py-2">{dict.tooMany}</p>}
          {plan.skipped.length > 0 && (
            <p className="flex gap-2 text-stone">
              <MapPin size={14} className="mt-0.5 shrink-0" />
              {dict.needCoords} ({plan.skipped.join(", ")})
            </p>
          )}
          <p className="pt-2 text-xs text-stone">{dict.disclaimer}</p>
        </div>
      </div>
      <div className="lg:col-span-6">
        <div className="sticky top-24 h-[60vh] min-h-[380px] overflow-hidden bg-cream">
          <LeafletMap markers={markers} route={plan.geometry.length > 1 ? plan.geometry : undefined} className="h-full w-full" />
        </div>
        {plan.distance_kind === "straight_line" && <p className="mt-3 text-xs text-stone">{dict.straightLine}</p>}
      </div>
    </div>
  );
}
