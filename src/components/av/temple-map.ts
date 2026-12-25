/**
 * Drawing data for the home page's Nava Tirupati map.
 *
 * Temple positions and the river's course come from OpenStreetMap (© OpenStreetMap contributors,
 * ODbL), converted to percentages of the map. A few pins are nudged a little so close neighbours
 * don't overlap on phones, which is why the map says it is a sketch and not to scale.
 */
export type LabelSide = "t" | "b" | "l" | "r";

export interface MapSpot {
  x: number;
  y: number;
  side: LabelSide;
  /** How far the road line bows, as a share of its length. */
  bend: number;
  /** Where along the road (0 to 1) the distance is shown; null when the temple is too close for it. */
  at: number | null;
  en: string;
  ta: string;
}

/** The stay, beside the Thirukolur temple. */
export const STAY = { x: 46, y: 85 };

export const MAP_SPOTS: Record<string, MapSpot> = {
  "srivaikuntam-kallapiran": { x: 13, y: 31, side: "b", bend: 0.14, at: 0.62, en: "Srivaikuntam", ta: "ஸ்ரீவைகுண்டம்" },
  "natham-vijayasana-perumal": { x: 25, y: 14, side: "b", bend: 0.1, at: 0.55, en: "Natham", ta: "நத்தம்" },
  "thirupuliyangudi-kaisina-vendhan": { x: 40, y: 9, side: "r", bend: 0.06, at: 0.74, en: "Thirupuliyangudi", ta: "திருப்புளியங்குடி" },
  "rettai-tirupathi-north": { x: 60, y: 47, side: "t", bend: -0.12, at: 0.66, en: "Rettai Tirupathi (N)", ta: "இரட்டைத் திருப்பதி (வ)" },
  "rettai-tirupathi-south": { x: 70, y: 61, side: "r", bend: -0.1, at: 0.5, en: "Rettai Tirupathi (S)", ta: "இரட்டைத் திருப்பதி (தெ)" },
  "thenthiruperai-makara-nedunkuzhaikathar": { x: 82, y: 76, side: "b", bend: 0.16, at: 0.64, en: "Thenthiruperai", ta: "தென்திருப்பேரை" },
  "perungulam-mayakoothar": { x: 88, y: 14, side: "b", bend: -0.2, at: 0.72, en: "Perungulam", ta: "பெருங்குளம்" },
  "thirukolur-vaithamanidhi-perumal": { x: 63, y: 83, side: "b", bend: -0.18, at: null, en: "Thirukolur", ta: "திருக்கோளூர்" },
  "alwarthirunagari-adinathar": { x: 34, y: 73, side: "t", bend: 0.14, at: null, en: "Alwarthirunagari", ta: "ஆழ்வார்திருநகரி" },
};

/** The Thamirabarani, west to east. */
export const RIVER: [number, number][] = [
  [-6.7, 19.4], [0.6, 19], [5.1, 21.2], [8.4, 27.3], [10, 34], [9.8, 38.5], [12.8, 46.4], [21, 52.2], [26.5, 60.3], [28.4, 61.8], [33.7, 62.4],
  [37.2, 62.9], [41.2, 65.1], [43.9, 65.2], [51.3, 63.4], [56.7, 68], [61.5, 66.8], [67.9, 65.5], [70.3, 68.4], [76.2, 66.7], [79, 58.1],
  [83.5, 50.3], [89.5, 42.4], [94, 41.8], [98.6, 46.5], [103.2, 47.1], [109.5, 47.8],
];

export interface Size {
  w: number;
  h: number;
}

const n = (v: number) => Math.round(v * 10) / 10;

/** A smooth path through the river's points (Catmull-Rom as cubic curves). */
export function riverPath({ w, h }: Size): string {
  const p = RIVER.map(([x, y]) => [(x / 100) * w, (y / 100) * h]);
  let d = `M${n(p[0][0])} ${n(p[0][1])}`;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(0, i - 1)];
    const b = p[i];
    const c = p[i + 1];
    const e = p[Math.min(p.length - 1, i + 2)];
    d += `C${n(b[0] + (c[0] - a[0]) / 6)} ${n(b[1] + (c[1] - a[1]) / 6)} ${n(c[0] - (e[0] - b[0]) / 6)} ${n(c[1] - (e[1] - b[1]) / 6)} ${n(c[0])} ${n(c[1])}`;
  }
  return d;
}

/** The road line from the stay to a temple, and the point on it where the distance is shown. */
export function roadTo(spot: Pick<MapSpot, "x" | "y" | "bend" | "at">, { w, h }: Size): { d: string; sign: { x: number; y: number } | null } {
  const ax = (STAY.x / 100) * w;
  const ay = (STAY.y / 100) * h;
  const bx = (spot.x / 100) * w;
  const by = (spot.y / 100) * h;
  const cx = (ax + bx) / 2 - (by - ay) * spot.bend;
  const cy = (ay + by) / 2 + (bx - ax) * spot.bend;
  const t = spot.at;
  const on = (a: number, c: number, b: number, k: number) => n((1 - k) ** 2 * a + 2 * (1 - k) * k * c + k * k * b);
  return {
    d: `M${n(ax)} ${n(ay)}Q${n(cx)} ${n(cy)} ${n(bx)} ${n(by)}`,
    sign: t === null ? null : { x: on(ax, cx, bx, t), y: on(ay, cy, by, t) },
  };
}
