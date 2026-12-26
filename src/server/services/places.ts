import "server-only";
import data from "../data/places-in.json";
import { haversineMeters } from "@/lib/geo";
import type { LatLngPair } from "@/lib/polyline";

/**
 * Towns in India, from GeoNames (geonames.org, CC BY 4.0), so a guest's "Coming from Chennai" becomes
 * a point on the map without asking an outside service. Largest first.
 */
type Row = [name: string, state: string, lat: number, lng: number, thousands: number, ta: string, others: string];
const ROWS = data as unknown as Row[];

export interface Place { name: string; name_ta: string; state: string; at: LatLngPair }

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{M}]/gu, "");
/** Everyday names that GeoNames lists differently or not at all. */
const EVERYDAY: Record<string, string> = {
  madras: "Chennai", trichy: "Tiruchirappalli", tiruchy: "Tiruchirappalli", kovai: "Coimbatore", tanjore: "Thanjavur", pondy: "Puducherry", nellai: "Tirunelveli", tuty: "Thoothukudi", bangalore: "Bengaluru", blr: "Bengaluru",
  cochin: "Kochi", ernakulam: "Kochi", trivandrum: "Thiruvananthapuram", tvm: "Thiruvananthapuram", calicut: "Kozhikode", trichur: "Thrissur", alleppey: "Alappuzha", quilon: "Kollam", mangalore: "Mangaluru", mysore: "Mysuru",
  bombay: "Mumbai", calcutta: "Kolkata", delhi: "Delhi", newdelhi: "New Delhi", kanyakumari: "Kanniyakumari", vizag: "Visakhapatnam", ooty: "Udhagamandalam", tenkasi: "Thenkasi", secunderabad: "Hyderabad",
};

let index: Map<string, Row> | null = null;
function lookup(): Map<string, Row> {
  if (index) return index;
  index = new Map();
  for (const names of [(r: Row) => [r[0], r[5]], (r: Row) => r[6].split("|")]) for (const r of ROWS) for (const n of names(r)) {
    const k = plain(n);
    if (k && !index.has(k)) index.set(k, r);
  }
  for (const [k, name] of Object.entries(EVERYDAY)) {
    const r = index.get(plain(name));
    if (r) index.set(k, r);
  }
  return index;
}
const toPlace = (r: Row): Place => ({ name: r[0], name_ta: r[5], state: r[1], at: [r[2], r[3]] });

/** The town in a guest's own words: "Chennai", "T. Nagar, Chennai", "from madurai", "சென்னை". */
export function findPlace(text: string): Place | null {
  const map = lookup();
  const whole = text.trim().slice(0, 200);
  if (!whole) return null;
  const words = whole.split(/[\s,;/()-]+/).filter(Boolean);
  const pairs = words.slice(1).map((w, i) => `${words[i]} ${w}`);
  for (const t of [whole, ...whole.split(/[,;/()]/), ...pairs.reverse(), ...words.toReversed().filter((w) => plain(w).length >= 4)]) {
    const r = map.get(plain(t));
    if (r) return toPlace(r);
  }
  return null;
}

/** The nearest town of some size, for a rest on a long drive. */
export function townNear(at: LatLngPair, withinKm = 20): Place | null {
  let best: Row | null = null;
  let far = withinKm * 1000;
  for (const r of ROWS) {
    if (Math.abs(r[2] - at[0]) > 0.3 || Math.abs(r[3] - at[1]) > 0.3) continue;
    const d = haversineMeters({ lat: at[0], lng: at[1] }, { lat: r[2], lng: r[3] });
    if (d < far) {
      best = r;
      far = d;
    }
  }
  return best && toPlace(best);
}

/** Names to offer while typing: the larger towns of the south, then the country's largest cities. */
export function placeNames(locale: "en" | "ta"): string[] {
  const south = new Set(["Tamil Nadu", "Kerala", "Puducherry", "Karnataka", "Andhra Pradesh", "Telangana"]);
  const list = [...ROWS.filter((r) => south.has(r[1])).slice(0, 110), ...ROWS.slice(0, 40)];
  return [...new Set(list.map((r) => (locale === "ta" && r[5] ? r[5] : r[0])))];
}
