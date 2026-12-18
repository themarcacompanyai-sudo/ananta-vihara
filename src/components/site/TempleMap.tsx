"use client";

import dynamic from "next/dynamic";
import type { MapMarker } from "@/components/maps/LeafletMap";

const LeafletMap = dynamic(() => import("@/components/maps/LeafletMap").then((m) => m.LeafletMap), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-cream" />,
});

export function TempleMap({ markers, className }: { markers: MapMarker[]; className?: string }) {
  return <LeafletMap markers={markers} activeId={markers.find((m) => m.kind === "temple")?.id} className={className} />;
}
