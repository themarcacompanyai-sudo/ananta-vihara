"use client";

import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";
import type { Map as LMap } from "leaflet";

export interface MapMarker {
  id: string;
  lat: number;
  lng: number;
  title: string;
  subtitle?: string;
  href?: string;
  kind?: "temple" | "property" | "stop";
  label?: string;
}

const TILE_URL = process.env.NEXT_PUBLIC_MAP_TILE_URL || "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
const TILE_ATTR = process.env.NEXT_PUBLIC_MAP_TILE_ATTRIBUTION || '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/** Leaflet map loaded only in the browser. Coordinates must come from verified records. */
export function LeafletMap({
  markers,
  route,
  className,
  activeId,
  onSelect,
}: {
  markers: MapMarker[];
  route?: [number, number][];
  className?: string;
  activeId?: string | null;
  onSelect?: (id: string) => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<LMap | null>(null);
  const layers = useRef<Record<string, import("leaflet").Marker>>({});

  useEffect(() => {
    let cancelled = false;
    let io: IntersectionObserver | null = null;
    (async () => {
      // Download Leaflet only when the map is about to scroll into view (keeps it off the critical path).
      if (!map.current && el.current && "IntersectionObserver" in window) {
        await new Promise<void>((resolve) => {
          io = new IntersectionObserver((entries) => {
            if (entries.some((e) => e.isIntersecting)) {
              io?.disconnect();
              resolve();
            }
          }, { rootMargin: "400px" });
          io.observe(el.current!);
        });
      }
      const L = (await import("leaflet")).default;
      if (cancelled || !el.current) return;
      if (map.current) {
        map.current.remove();
        layers.current = {};
      }
      const m = L.map(el.current, { scrollWheelZoom: false, zoomControl: true, attributionControl: true });
      map.current = m;
      L.tileLayer(TILE_URL, { attribution: TILE_ATTR, maxZoom: 18 }).addTo(m);

      const icon = (kind: MapMarker["kind"], label?: string) =>
        L.divIcon({
          className: "",
          iconSize: kind === "property" ? [40, 40] : [28, 28],
          iconAnchor: kind === "property" ? [20, 20] : [14, 14],
          html:
            kind === "property"
              ? `<div style="width:40px;height:40px;border-radius:50%;background:#123B32;border:2px solid #C5A46D;display:grid;place-items:center;color:#C5A46D;font:600 13px/1 Georgia,serif;box-shadow:0 6px 18px rgba(11,41,35,.45)">AV</div>`
              : `<div style="width:28px;height:28px;border-radius:50%;background:#F7F3EA;border:2px solid #176B54;display:grid;place-items:center;color:#123B32;font:700 11px/1 sans-serif;box-shadow:0 4px 12px rgba(11,41,35,.3)">${esc(label ?? "")}</div>`,
        });

      const bounds: [number, number][] = [];
      for (const mk of markers) {
        const marker = L.marker([mk.lat, mk.lng], { icon: icon(mk.kind, mk.label), title: mk.title, keyboard: true }).addTo(m);
        const link = mk.href ? `<br/><a href="${esc(mk.href)}" style="color:#176B54;font-weight:600">Explore →</a>` : "";
        marker.bindPopup(`<strong style="font-family:Georgia,serif;font-size:15px;color:#123B32">${esc(mk.title)}</strong>${mk.subtitle ? `<br/><span style="color:#6b6f69">${esc(mk.subtitle)}</span>` : ""}${link}`);
        marker.on("click", () => onSelect?.(mk.id));
        layers.current[mk.id] = marker;
        bounds.push([mk.lat, mk.lng]);
      }
      if (route && route.length > 1) {
        L.polyline(route, { color: "#C5A46D", weight: 4, opacity: 0.9, dashArray: route.length === markers.length ? "6 8" : undefined }).addTo(m);
      }
      if (bounds.length > 1) m.fitBounds(bounds, { padding: [40, 40], maxZoom: 13 });
      else if (bounds.length === 1) m.setView(bounds[0], 14);
      else m.setView([8.6, 77.95], 11);
    })();
    return () => {
      cancelled = true;
      (io as IntersectionObserver | null)?.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(markers), JSON.stringify(route)]);

  useEffect(() => {
    if (activeId && layers.current[activeId]) layers.current[activeId].openPopup();
  }, [activeId]);

  useEffect(() => () => {
    map.current?.remove();
    map.current = null;
  }, []);

  return <div ref={el} className={className} role="region" aria-label="Map" />;
}
