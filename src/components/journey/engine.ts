import { decodePolyline } from "@/lib/polyline";
import type { Journey } from "@/lib/domain/journey";

/**
 * The film of a journey as pure arithmetic: for any moment it says where the vehicle is and where the
 * camera looks. Nothing here touches the map, so playing, pausing and scrubbing all ask the same question.
 */
export type LngLat = [lng: number, lat: number];

export interface Path { points: LngLat[]; /** Metres from the start to each point. */ along: number[]; length: number }
export interface Scene {
  kind: "intro" | "drive" | "stop" | "outro";
  from: number;
  to: number;
  day: number;
  /** The leg being driven. */
  leg?: number;
  /** The stop the vehicle is at, or leaves from. */
  stop: number;
  /** Compass direction the camera faces as the scene opens. */
  turn: number;
}
export interface Film { scenes: Scene[]; paths: Path[]; length: number }
export interface Moment { scene: Scene; /** 0 to 1 through the scene. */ share: number; /** 0 to 1 along the leg. */ along: number; at: LngLat; heading: number }
export interface Camera { center: LngLat; zoom: number; bearing: number; pitch: number }

const rad = Math.PI / 180;
const metres = (a: LngLat, b: LngLat) => {
  const x = (b[0] - a[0]) * Math.cos(((a[1] + b[1]) / 2) * rad);
  return Math.hypot(x, b[1] - a[1]) * 111_320;
};
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};
/** The short way round between two compass directions. */
export const turnTo = (a: number, b: number, t: number) => a + ((((b - a) % 360) + 540) % 360 - 180) * t;

export function toPath(line: string): Path {
  const points = decodePolyline(line).map(([lat, lng]): LngLat => [lng, lat]);
  const along = [0];
  for (let i = 1; i < points.length; i++) along.push(along[i - 1] + metres(points[i - 1], points[i]));
  return { points, along, length: along[along.length - 1] };
}

export function pointAt(p: Path, distance: number): LngLat {
  const d = clamp(distance, 0, p.length);
  let lo = 0;
  let hi = p.along.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (p.along[mid] <= d) lo = mid;
    else hi = mid;
  }
  const span = p.along[hi] - p.along[lo];
  const t = span ? (d - p.along[lo]) / span : 0;
  return [mix(p.points[lo][0], p.points[hi][0], t), mix(p.points[lo][1], p.points[hi][1], t)];
}
/** Direction of travel, looking `reach` metres either side so small bends don't jerk it. */
export function headingAt(p: Path, distance: number, reach: number): number {
  const a = pointAt(p, distance - reach);
  const b = pointAt(p, distance + reach);
  if (a[0] === b[0] && a[1] === b[1]) return 0;
  return Math.atan2((b[0] - a[0]) * Math.cos(a[1] * rad), b[1] - a[1]) / rad;
}

const TIMES = { intro: 5200, temple: 4800, stay: 1600, outro: 4200 };
const driveTime = (m: number) => 3000 + 2000 * Math.log2(1 + m / 3000);

export function makeFilm(j: Pick<Journey, "stops" | "legs">, quick = false): Film {
  const paths = j.legs.map((l) => toPath(l.line));
  const scenes: Scene[] = [];
  let t = 0;
  let turn = 0;
  const add = (s: Omit<Scene, "from" | "to" | "turn">, ms: number) => {
    scenes.push({ ...s, from: t, to: t + ms, turn });
    t += ms;
  };
  add({ kind: "intro", day: 0, stop: 0 }, quick ? 600 : TIMES.intro);
  if (paths[0]?.length) turn = turnTo(0, camHeading(paths[0], 0), 1) * 0.35;
  scenes[0].turn = turn;
  j.legs.forEach((l, i) => {
    add({ kind: "drive", day: l.day, leg: i, stop: l.from }, quick ? 700 : driveTime(paths[i].length));
    if (paths[i].length) turn = turnTo(turn, camHeading(paths[i], paths[i].length), 1);
    const kind = j.stops[l.to].kind;
    add({ kind: "stop", day: l.day, stop: l.to }, kind === "temple" ? TIMES.temple : TIMES.stay);
    turn += ORBIT;
  });
  add({ kind: "outro", day: j.legs.at(-1)?.day ?? 0, stop: j.stops.length - 1 }, quick ? 600 : TIMES.outro);
  return { scenes, paths, length: t };
}
const ORBIT = 14;

/** Pulls away and arrives gently, at an even pace between. */
const pace = (u: number) => {
  const e = 0.16;
  const full = 1 - e;
  if (u < e) return (u * u) / (2 * e * full);
  if (u > 1 - e) return 1 - ((1 - u) * (1 - u)) / (2 * e * full);
  return (u - e / 2) / full;
};

export function sceneAt(f: Film, t: number): number {
  const i = f.scenes.findIndex((s) => t < s.to);
  return i < 0 ? f.scenes.length - 1 : i;
}

export function momentAt(f: Film, stops: Journey["stops"], t: number): Moment {
  const scene = f.scenes[sceneAt(f, t)];
  const share = clamp((t - scene.from) / (scene.to - scene.from), 0, 1);
  if (scene.kind === "drive") {
    const path = f.paths[scene.leg!];
    const along = pace(share);
    const d = along * path.length;
    return { scene, share, along, at: pointAt(path, d), heading: headingAt(path, d, Math.max(25, path.length * 0.003)) };
  }
  // Parked: keep facing the way it came in, or the way it is about to leave.
  const s = stops[scene.stop].at;
  const before = f.scenes[f.scenes.indexOf(scene) - 1];
  const path = scene.kind === "intro" ? f.paths[0] : before?.leg !== undefined ? f.paths[before.leg] : f.paths[f.paths.length - 1];
  const heading = path ? headingAt(path, scene.kind === "intro" ? 0 : path.length, Math.max(25, path.length * 0.003)) : 0;
  return { scene, share, along: 0, at: [s[1], s[0]], heading };
}

const camHeading = (p: Path, d: number) => headingAt(p, d, clamp(p.length * 0.12, 300, 30_000));
const INDIA: Camera = { center: [79.4, 20.8], zoom: 3.5, bearing: 0, pitch: 0 };
/** Close enough to see the village, far enough to see the way in. */
const CLOSE = { temple: 14.1, stay: 13.6, start: 12.6, end: 12.6 } as const;
/** A leg crosses about this many pixels of map, whatever its length, so long roads aren't a blur. */
const TRAVEL_PX = 2200;
const travelZoom = (m: number, narrow: boolean) => clamp(Math.log2((77_400 * TRAVEL_PX * (narrow ? 0.7 : 1)) / Math.max(m, 500)), 8.4, 13.9);

export function cameraAt(f: Film, stops: Journey["stops"], m: Moment, o: { flat: boolean; narrow: boolean; whole: Camera }): Camera {
  const { scene, share } = m;
  const drop = o.narrow ? 0.4 : 0;
  const close = (i: number) => CLOSE[stops[i].kind] - drop;
  let cam: Camera;
  if (scene.kind === "intro") {
    const u = smooth((share - 0.12) / 0.82);
    const zoom = mix(INDIA.zoom - drop, close(0), u);
    // Moving the centre with the scale keeps the starting point still on screen while the map grows.
    const z0 = INDIA.zoom - drop;
    const k = (1 - 2 ** -(zoom - z0)) / (1 - 2 ** -(close(0) - z0));
    cam = { center: [mix(INDIA.center[0], m.at[0], k), mix(INDIA.center[1], m.at[1], k)], zoom, bearing: scene.turn * smooth((u - 0.6) / 0.4), pitch: 56 * smooth((u - 0.55) / 0.45) };
  } else if (scene.kind === "drive") {
    const path = f.paths[scene.leg!];
    const travel = Math.min(travelZoom(path.length, o.narrow), 13.9);
    const zoom = share < 0.5 ? mix(close(scene.stop), travel, smooth(share / 0.3)) : mix(travel, close(scene.stop + 1), smooth((share - 0.7) / 0.3));
    cam = { center: m.at, zoom, bearing: turnTo(scene.turn, camHeading(path, m.along * path.length), smooth(share / 0.35)), pitch: 56 };
  } else if (scene.kind === "stop") {
    cam = { center: m.at, zoom: close(scene.stop), bearing: scene.turn + ORBIT * smooth(share), pitch: 56 };
  } else {
    const u = smooth(share / 0.75);
    cam = { center: [mix(m.at[0], o.whole.center[0], u), mix(m.at[1], o.whole.center[1], u)], zoom: mix(close(scene.stop), o.whole.zoom, u), bearing: turnTo(scene.turn, o.whole.bearing, u), pitch: mix(56, o.whole.pitch, u) };
  }
  return o.flat ? { ...cam, bearing: 0, pitch: 0 } : cam;
}

/** When each day begins, for jumping to it. */
export const dayStarts = (f: Film, days: number): number[] => Array.from({ length: days }, (_, d) => (d === 0 ? 0 : (f.scenes.find((s) => s.kind === "drive" && s.day === d)?.from ?? f.length)));
/** The moment the vehicle reaches a stop. */
export const arrivalAt = (f: Film, stop: number): number => f.scenes.find((s) => s.kind === "stop" && s.stop === stop)?.from ?? 0;

export function boundsOf(points: LngLat[]): [LngLat, LngLat] {
  const lng = points.map((p) => p[0]);
  const lat = points.map((p) => p[1]);
  return [[Math.min(...lng), Math.min(...lat)], [Math.max(...lng), Math.max(...lat)]];
}
