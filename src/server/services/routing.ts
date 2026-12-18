import "server-only";
import { env, integrations } from "../env";
import { haversineMeters, type LatLng } from "@/lib/geo";

export type TravelMode = "driving" | "two_wheeler" | "walking";

export interface Leg {
  distance_m: number | null;
  duration_s: number | null;
  kind: "routed" | "straight_line";
}

export interface RouteResult {
  provider: "google" | "mapbox" | "none";
  legs: Leg[];
  /** [lat, lng] polyline; for straight-line results this is just the stop sequence. */
  geometry: [number, number][];
}

/** Decodes a Google encoded polyline into [lat, lng] pairs. */
export function decodePolyline(str: string): [number, number][] {
  const out: [number, number][] = [];
  let i = 0,
    lat = 0,
    lng = 0;
  while (i < str.length) {
    for (const which of [0, 1]) {
      let shift = 0,
        result = 0,
        b: number;
      do {
        b = str.charCodeAt(i++) - 63;
        result |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20);
      const d = result & 1 ? ~(result >> 1) : result >> 1;
      if (which === 0) lat += d;
      else lng += d;
    }
    out.push([lat / 1e5, lng / 1e5]);
  }
  return out;
}

function straightLine(points: LatLng[]): RouteResult {
  const legs: Leg[] = [];
  for (let i = 1; i < points.length; i++) legs.push({ distance_m: Math.round(haversineMeters(points[i - 1], points[i])), duration_s: null, kind: "straight_line" });
  return { provider: "none", legs, geometry: points.map((p) => [p.lat, p.lng]) };
}

async function google(points: LatLng[], mode: TravelMode): Promise<RouteResult> {
  const wp = (p: LatLng) => ({ location: { latLng: { latitude: p.lat, longitude: p.lng } } });
  const res = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": env().GOOGLE_MAPS_SERVER_KEY!,
      "X-Goog-FieldMask": "routes.legs.distanceMeters,routes.legs.duration,routes.polyline.encodedPolyline",
    },
    body: JSON.stringify({
      origin: wp(points[0]),
      destination: wp(points[points.length - 1]),
      intermediates: points.slice(1, -1).map(wp),
      travelMode: mode === "walking" ? "WALK" : mode === "two_wheeler" ? "TWO_WHEELER" : "DRIVE",
      regionCode: "IN",
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Google Routes ${res.status}`);
  const json = (await res.json()) as { routes?: { legs: { distanceMeters?: number; duration?: string }[]; polyline?: { encodedPolyline: string } }[] };
  const r = json.routes?.[0];
  if (!r) throw new Error("No route");
  return {
    provider: "google",
    legs: r.legs.map((l) => ({ distance_m: l.distanceMeters ?? null, duration_s: l.duration ? parseInt(l.duration, 10) : null, kind: "routed" })),
    geometry: r.polyline ? decodePolyline(r.polyline.encodedPolyline) : points.map((p) => [p.lat, p.lng]),
  };
}

async function mapbox(points: LatLng[], mode: TravelMode): Promise<RouteResult> {
  const profile = mode === "walking" ? "walking" : "driving";
  const coords = points.map((p) => `${p.lng.toFixed(6)},${p.lat.toFixed(6)}`).join(";");
  const url = `https://api.mapbox.com/directions/v5/mapbox/${profile}/${coords}?geometries=geojson&overview=full&access_token=${encodeURIComponent(env().MAPBOX_ACCESS_TOKEN!)}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`Mapbox ${res.status}`);
  const json = (await res.json()) as { routes?: { legs: { distance: number; duration: number }[]; geometry: { coordinates: [number, number][] } }[] };
  const r = json.routes?.[0];
  if (!r) throw new Error("No route");
  return {
    provider: "mapbox",
    legs: r.legs.map((l) => ({ distance_m: Math.round(l.distance), duration_s: Math.round(l.duration), kind: "routed" })),
    geometry: r.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
  };
}

/**
 * Road routing through the configured provider. With no provider (or if it
 * fails) we return straight-line distances, explicitly marked as such and with
 * no travel times — never passed off as driving distance.
 */
export async function routeBetween(points: LatLng[], mode: TravelMode): Promise<RouteResult> {
  if (points.length < 2) return { provider: "none", legs: [], geometry: points.map((p) => [p.lat, p.lng]) };
  if (integrations.routing()) {
    try {
      return env().MAPS_PROVIDER === "google" ? await google(points, mode) : await mapbox(points, mode);
    } catch (e) {
      console.error("[routing] provider failed, falling back to straight-line", e);
    }
  }
  return straightLine(points);
}
