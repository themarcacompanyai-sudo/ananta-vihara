import { describe, expect, it } from "vitest";
import type { RasterSourceSpecification } from "maplibre-gl";
import { mapStyle } from "@/components/journey/map-styles";
import { camera } from "@/components/av/temple-map";
import { esriSource, tileGrid } from "@/lib/satellite";

const sat = (key: string) => mapStyle("satellite", key).sources.sat as RasterSourceSpecification;

describe("satellite pictures", () => {
  it("uses the free pictures, with their credit, without a key", () => {
    expect(sat("").tiles?.[0]).toContain("tiles.maps.eox.at");
    expect(sat("").attribution).toContain("CC BY 4.0");
  });
  it("uses Esri's pictures, with the credit Esri asks for, when a key is set", () => {
    expect(sat("abc").tiles).toEqual(["https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?token=abc"]);
    expect(sat("abc").attribution).toMatch(/Powered by .*Esri.*Source: Esri, Vantor/);
  });
  it("keeps odd characters in a key from changing the address", () => {
    expect(esriSource("a&b c").tiles[0]).toMatch(/\?token=a%26b%20c$/);
  });
  it("covers the whole box with pictures that touch, using few of them", () => {
    for (const circuit of ["nava_tirupati", "nava_kailayam"] as const)
      for (const [w, h, sharp] of [[1200, 600, 1], [1201, 601, 2], [350, 438, 3]]) {
        const { center, zoom } = camera(circuit, w, h);
        const tiles = tileGrid(center, zoom, w, h, sharp);
        const covered = tiles.reduce((sum, t) => sum + (Math.min(w, t.left + t.width) - Math.max(0, t.left)) * (Math.min(h, t.top + t.height) - Math.max(0, t.top)), 0);
        expect(covered).toBe(w * h);
        expect(tiles.length).toBeLessThan(130);
      }
  });
  it("puts the wanted place in the middle, and never asks for a level Esri lacks", () => {
    const at = { lat: 8.6312, lng: 77.9096 };
    const tiles = tileGrid(at, 18, 800, 400, 2);
    const mid = tiles.find((t) => t.left <= 400 && t.left + t.width > 400 && t.top <= 200 && t.top + t.height > 200)!;
    const n = 2 ** 18;
    const lng = ((mid.x + (400 - mid.left) / mid.width) / n) * 360 - 180;
    const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (mid.y + (200 - mid.top) / mid.height)) / n))) * 180) / Math.PI;
    expect(mid.z).toBe(18);
    expect(lng).toBeCloseTo(at.lng, 4);
    expect(lat).toBeCloseTo(at.lat, 4);
  });
  it("leaves the drawn looks alone", () => {
    expect(mapStyle("traditional", "abc").sources).not.toHaveProperty("sat");
    expect(mapStyle("cinematic", "abc").sources).not.toHaveProperty("sat");
  });
});
