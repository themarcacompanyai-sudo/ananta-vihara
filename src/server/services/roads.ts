import "server-only";
import data from "../data/roads.json";
import { q, q1 } from "../db";
import { env } from "../env";
import { haversineMeters } from "@/lib/geo";
import { decodePolyline, encodePolyline, simplifyLine, type LatLngPair } from "@/lib/polyline";

/**
 * Real roads for the animated journey. The routes between the stay, the circuit temples, the airports,
 * stations, bus stands and the towns most guests drive from were measured once and ship with the site.
 * Anything else is asked of an OSRM server once and kept in the database.
 *
 * Google's routes are not used here: its terms don't allow them on another company's map, or kept.
 */
const SHIPPED = data as unknown as Record<string, [metres: number, seconds: number, line: string]>;

export interface Road { metres: number; seconds: number; line: string }

const spot = (p: LatLngPair) => `${p[0].toFixed(4)},${p[1].toFixed(4)}`;
/** Both directions share one entry, so a road is only ever measured once. */
function entry(a: LatLngPair, b: LatLngPair): { key: string; flip: boolean } {
  const there = `${spot(a)}>${spot(b)}`;
  const back = `${spot(b)}>${spot(a)}`;
  return there <= back ? { key: there, flip: false } : { key: back, flip: true };
}
const reversed = (line: string) => encodePolyline(decodePolyline(line).reverse());

interface OsrmReply { code: string; routes?: { distance: number; duration: number; geometry: string }[] }

async function measure(a: LatLngPair, b: LatLngPair, signal: AbortSignal): Promise<Road | null> {
  const base = env().OSRM_URL.replace(/\/$/, "");
  if (!base) return null;
  const at = (p: LatLngPair) => `${p[1].toFixed(5)},${p[0].toFixed(5)}`;
  const res = await fetch(`${base}/route/v1/driving/${at(a)};${at(b)}?overview=full&geometries=polyline&continue_straight=false`, { headers: { "User-Agent": env().OSRM_USER_AGENT }, signal });
  if (!res.ok) throw new Error(`OSRM ${res.status}`);
  const r = ((await res.json()) as OsrmReply).routes?.[0];
  if (!r?.geometry) return null;
  const line = simplifyLine(decodePolyline(r.geometry), Math.max(10, (r.distance / 1000) * 0.22));
  // A place far from any road is snapped to one elsewhere; that isn't the way there.
  const off = (p: LatLngPair, end: LatLngPair) => haversineMeters({ lat: p[0], lng: p[1] }, { lat: end[0], lng: end[1] });
  if (line.length < 2 || off(a, line[0]) > 3000 || off(b, line[line.length - 1]) > 3000) return null;
  return { metres: Math.round(r.distance), seconds: Math.round(r.duration), line: encodePolyline(line) };
}

/** The road for each pair, in order; null where none could be found. Never throws: a journey without one road is still a journey. */
export async function roads(pairs: readonly (readonly [LatLngPair, LatLngPair])[], budgetMs = 12_000): Promise<(Road | null)[]> {
  const wanted = pairs.map(([a, b]) => entry(a, b));
  const known = new Map<string, Road>();
  for (const { key } of wanted) {
    const s = SHIPPED[key];
    if (s) known.set(key, { metres: s[0], seconds: s[1], line: s[2] });
  }
  let missing = [...new Set(wanted.map((w) => w.key))].filter((k) => !known.has(k));
  if (missing.length) {
    const rows = await q<{ key: string; distance_m: number; duration_s: number; line: string }>(`select key, distance_m, duration_s, line from road_legs where key = any($1)`, [missing]).catch((e) => {
      console.error("[roads] stored roads could not be read", e);
      return [];
    });
    for (const r of rows) known.set(r.key, { metres: r.distance_m, seconds: r.duration_s, line: r.line });
    missing = missing.filter((k) => !known.has(k));
  }
  if (missing.length && env().OSRM_URL) {
    const signal = AbortSignal.timeout(budgetMs);
    // One at a time: the public server asks for that.
    for (const key of missing) {
      const [a, b] = key.split(">").map((p) => p.split(",").map(Number) as LatLngPair);
      try {
        const road = await measure(a, b, signal);
        if (!road) continue;
        known.set(key, road);
        await q1(`insert into road_legs (key, provider, distance_m, duration_s, line) values ($1, 'osrm', $2, $3, $4) on conflict (key) do nothing`, [key, road.metres, road.seconds, road.line]);
      } catch (e) {
        console.error("[roads] could not measure a road", e instanceof Error ? e.message : e);
        if (signal.aborted) break;
      }
    }
  }
  return wanted.map(({ key, flip }) => {
    const r = known.get(key);
    return r ? (flip ? { ...r, line: reversed(r.line) } : r) : null;
  });
}
