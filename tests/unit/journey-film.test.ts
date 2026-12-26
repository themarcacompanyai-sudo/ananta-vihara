import { describe, expect, it } from "vitest";
import type { Journey } from "@/lib/domain/journey";
import { encodePolyline } from "@/lib/polyline";
import { arrivalAt, cameraAt, dayStarts, headingAt, makeFilm, momentAt, pointAt, sceneAt, toPath, turnTo } from "@/components/journey/engine";

const stop = (kind: "start" | "stay" | "temple" | "end", at: [number, number], day: number) => ({ kind, name: kind, at, day, m: 600 });
const leg = (from: number, to: number, day: number, line: [number, number][]) => ({ from, to, day, km: 10, mins: 20, line: encodePolyline(line), road: true, rests: [] });
const j: Pick<Journey, "stops" | "legs"> = {
  stops: [stop("start", [8.7, 77.7], 0), stop("temple", [8.63, 77.9], 0), stop("stay", [8.6, 77.96], 0), stop("temple", [8.65, 78], 1)],
  legs: [leg(0, 1, 0, [[8.7, 77.7], [8.7, 77.9], [8.63, 77.9]]), leg(1, 2, 0, [[8.63, 77.9], [8.6, 77.96]]), leg(2, 3, 1, [[8.6, 77.96], [8.65, 78]])],
};
const film = makeFilm(j);
const whole = { center: [77.85, 8.65] as [number, number], zoom: 10, bearing: 0, pitch: 28 };

describe("the film of a journey", () => {
  it("runs scene after scene without a gap, one drive and one stop per road", () => {
    film.scenes.forEach((s, i) => i && expect(s.from).toBe(film.scenes[i - 1].to));
    expect(film.scenes.map((s) => s.kind)).toEqual(["intro", "drive", "stop", "drive", "stop", "drive", "stop", "outro"]);
    expect(film.scenes.at(-1)!.to).toBe(film.length);
  });
  it("keeps the vehicle on the road, going forward, from one end to the other", () => {
    const s = film.scenes[1];
    let last = -1;
    for (let t = s.from; t < s.to; t += 50) {
      const m = momentAt(film, j.stops, t);
      expect(m.along).toBeGreaterThanOrEqual(last);
      last = m.along;
      // This road goes east along 8.7°, then south along 77.9°.
      expect(Math.min(Math.abs(m.at[1] - 8.7), Math.abs(m.at[0] - 77.9))).toBeLessThan(1e-6);
    }
    expect(momentAt(film, j.stops, s.from).at[0]).toBeCloseTo(77.7, 4);
    expect(momentAt(film, j.stops, s.to - 0.01).at[1]).toBeCloseTo(8.63, 3);
  });
  it("faces the way it drives", () => {
    const p = toPath(j.legs[0].line);
    expect(headingAt(p, 5000, 30)).toBeCloseTo(90, 0);
    expect(Math.abs(headingAt(p, p.length - 100, 30))).toBeCloseTo(180, 0);
    expect(pointAt(p, -5)).toEqual(p.points[0]);
    expect(pointAt(p, 1e9)).toEqual(p.points.at(-1));
  });
  it("moves the camera without jumps, including between scenes", () => {
    const cam = (t: number) => cameraAt(film, j.stops, momentAt(film, j.stops, t), { flat: false, narrow: false, whole });
    for (let t = 16; t < film.length; t += 16) {
      const [a, b] = [cam(t - 16), cam(t)];
      expect(Math.abs(b.zoom - a.zoom)).toBeLessThan(0.12);
      expect(Math.abs(turnTo(0, b.bearing - a.bearing, 1))).toBeLessThan(4);
      const px = (Math.hypot(b.center[0] - a.center[0], b.center[1] - a.center[1]) / 360) * 512 * 2 ** a.zoom;
      expect(px).toBeLessThan(60);
    }
    expect(cam(film.length)).toMatchObject({ zoom: 10, pitch: 28 });
    const flat = cameraAt(film, j.stops, momentAt(film, j.stops, 9000), { flat: true, narrow: true, whole });
    expect(flat).toMatchObject({ bearing: 0, pitch: 0 });
  });
  it("knows when each day starts and when each stop is reached", () => {
    const [one, two] = dayStarts(film, 2);
    expect(one).toBe(0);
    expect(film.scenes[sceneAt(film, two)]).toMatchObject({ kind: "drive", day: 1 });
    expect(film.scenes[sceneAt(film, arrivalAt(film, 2))]).toMatchObject({ kind: "stop", stop: 2 });
  });
  it("is short when the visitor prefers less motion", () => expect(makeFilm(j, true).length).toBeLessThan(film.length / 2));
});
