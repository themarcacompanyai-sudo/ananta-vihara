import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PLACES, SIZE, camera, project } from "@/components/av/temple-map";
import { TEMPLE_POINTS } from "@/components/av/temple-points";
import { TEMPLE_PHOTOS, largeTemplePhoto } from "@/components/av/temple-photos";

describe("points about each temple", () => {
  it("has five points in both languages and a source for every temple on the map", () => {
    for (const slug of Object.keys(PLACES)) expect(TEMPLE_POINTS[slug], slug).toBeDefined();
    for (const [slug, p] of Object.entries(TEMPLE_POINTS)) {
      expect(p.en, slug).toHaveLength(5);
      expect(p.ta, slug).toHaveLength(5);
      expect(new Set([...p.en, ...p.ta]).size, slug).toBe(10);
      expect(p.ta.every((t) => /[\u0B80-\u0BFF]/.test(t)), slug).toBe(true);
      expect(p.sources.length > 0 && p.sources.every((s) => s.url.startsWith("https://")), slug).toBe(true);
    }
  });
  it("has a large copy of every credited photograph", () => {
    for (const slug of Object.keys(TEMPLE_PHOTOS)) expect(existsSync(`public${largeTemplePhoto(slug)}`), slug).toBe(true);
    expect(largeTemplePhoto("murappanadu-kailasanathar")).toBeNull();
  });
});

describe("Google picture under the map", () => {
  it("shows the same ground as the bundled picture at any size", () => {
    const world = (lat: number, lng: number, zoom: number) => {
      const s = 256 * 2 ** zoom;
      const sin = Math.sin((lat * Math.PI) / 180);
      return { x: ((lng + 180) / 360) * s, y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * s };
    };
    for (const key of ["nava_tirupati", "nava_kailayam"] as const)
      for (const [w, h, shape] of [[1360, 680, "wide"], [760, 380, "wide"], [358, 447.5, "tall"]] as const) {
        const c = camera(key, w, h);
        const mid = world(c.center.lat, c.center.lng, c.zoom);
        for (const p of Object.values(PLACES)) {
          const at = world(p.at[0], p.at[1], c.zoom);
          const drawn = project(key, shape, p.at);
          expect(Math.abs(at.x - mid.x + w / 2 - (drawn.x / SIZE[shape].w) * w)).toBeLessThan(0.5);
          expect(Math.abs(at.y - mid.y + h / 2 - (drawn.y / SIZE[shape].h) * h)).toBeLessThan(0.5);
        }
      }
  });
});
