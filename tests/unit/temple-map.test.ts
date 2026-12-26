import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PLACES, SIZE, STAY_AT, decodeRoad, picture, project, roadPath, type CircuitKey } from "@/components/av/temple-map";
import { TEMPLE_PHOTOS, templePhoto } from "@/components/av/temple-photos";
import { avCopy } from "@/components/av/copy";
import { copyLeaves, copySections } from "@/lib/site-copy";
import { roadKm } from "@/lib/domain/temple-roads";

const circuit = (slug: string): CircuitKey => (/kailasanathar|papanasanathar/.test(slug) ? "nava_kailayam" : "nava_tirupati");
const all = Object.entries(PLACES);

describe("satellite temple map", () => {
  it("has nine temples in each circuit, all inside both pictures", () => {
    expect(all.filter(([s]) => circuit(s) === "nava_tirupati")).toHaveLength(9);
    expect(all.filter(([s]) => circuit(s) === "nava_kailayam")).toHaveLength(9);
    for (const [slug, p] of all)
      for (const shape of ["wide", "tall"] as const)
        for (const at of [p.at, STAY_AT]) {
          const { x, y } = project(circuit(slug), shape, at);
          expect(x > 0 && x < SIZE[shape].w && y > 0 && y < SIZE[shape].h, `${slug} ${shape}`).toBe(true);
        }
  });
  it("draws each road from the stay to its temple", () => {
    for (const [slug, p] of all) {
      const road = decodeRoad(p.road);
      const end = road[road.length - 1];
      expect(Math.hypot(road[0][0] - STAY_AT[0], road[0][1] - STAY_AT[1]), slug).toBeLessThan(0.003);
      expect(Math.hypot(end[0] - p.at[0], end[1] - p.at[1]), slug).toBeLessThan(0.003);
      expect(roadPath(circuit(slug), "wide", p).d).toMatch(/^M[\d. -]+L/);
    }
  });
  it("has its pictures and photographs, and a credit for every photograph", () => {
    for (const key of ["nava_tirupati", "nava_kailayam"] as const) for (const shape of ["wide", "tall"] as const) expect(existsSync(`public${picture(key, shape)}`)).toBe(true);
    for (const [slug, c] of Object.entries(TEMPLE_PHOTOS)) {
      expect(PLACES[slug], slug).toBeDefined();
      expect(existsSync(`public${templePhoto(slug)}`), slug).toBe(true);
      expect(c.by && c.licence && c.licenceUrl.startsWith("https://") && c.source.startsWith("https://commons.wikimedia.org/"), slug).toBeTruthy();
    }
    expect(templePhoto("murappanadu-kailasanathar")).toBeNull();
  });
  it("knows the road between any two temples, the same both ways", () => {
    for (const [a] of all) for (const [b] of all) {
      expect(roadKm(a, b), `${a} ${b}`).not.toBeNull();
      expect(roadKm(a, b)).toBe(roadKm(b, a));
    }
    expect(roadKm("rettai-tirupathi-north", "thirukolur-vaithamanidhi-perumal")).toBeGreaterThan(7);
    expect(roadKm("somewhere", "rajapathy-kailasanathar")).toBeNull();
  });
});

describe("website text editor", () => {
  it("lists every piece of the page's text once, in both languages", () => {
    const paths = copySections(avCopy("en")).flatMap((x) => x.fields.map((y) => y.path));
    expect(new Set(paths).size).toBe(paths.length);
    expect([...paths].sort()).toEqual(copyLeaves(avCopy("en")).map(([p]) => p).sort());
    expect(copyLeaves(avCopy("ta")).map(([p]) => p).sort()).toEqual([...paths].sort());
  });
});
