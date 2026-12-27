import type { LayerSpecification, StyleSpecification } from "maplibre-gl";
import { ARCGIS_KEY, esriSource } from "@/lib/satellite";

/**
 * The three looks of the journey map. Vector tiles: OpenFreeMap (free for commercial use, no key).
 * Satellite: Esri's sharp pictures when its key is set, otherwise EOxCloudless 2016, CC BY 4.0. National borders are left out on purpose: OpenStreetMap does
 * not draw India's as the Survey of India does, and a pilgrimage map doesn't need them.
 */
export const MAP_STYLES = { traditional: { en: "Traditional", ta: "பாரம்பரியம்" }, satellite: { en: "Satellite", ta: "செயற்கைக்கோள்" }, cinematic: { en: "Cinematic", ta: "திரைக்காட்சி" } } as const;
export type MapStyle = keyof typeof MAP_STYLES;

interface Paint { land: string; wood: string; built: string; water: string; river: string; road: string; edge: string; main: string; rail: string; state: string; text: string; halo: string; waterText: string; building: string }
const PAINTS: Record<"traditional" | "cinematic", Paint> = {
  traditional: { land: "#f5f3ee", wood: "#e3e8da", built: "#ebe7de", water: "#c3d5da", river: "#a9c4cb", road: "#ffffff", edge: "#d9d2c3", main: "#fbe9cb", rail: "#c9c3b8", state: "#b9a98a", text: "#4a4235", halo: "#fbfaf6", waterText: "#5f8089", building: "#ddd6c8" },
  cinematic: { land: "#10151f", wood: "#121d20", built: "#161c29", water: "#0a2230", river: "#12384a", road: "#27303f", edge: "#0c1018", main: "#3a4152", rail: "#2a3140", state: "#4b4433", text: "#cbbf9f", halo: "#0c1018", waterText: "#4f8296", building: "#1d2533" },
};
/** Route colours for each look: the glow, the edge, the line, and the road not driven yet. */
export const ROUTE_PAINT: Record<MapStyle, { glow: string; glowOpacity: number; edge: string; line: string; ahead: string }> = {
  traditional: { glow: "#f7a33b", glowOpacity: 0.45, edge: "#ffffff", line: "#c2410c", ahead: "#7c6a4c" },
  satellite: { glow: "#ffb347", glowOpacity: 0.75, edge: "#5b2a06", line: "#ffc661", ahead: "#ffffff" },
  cinematic: { glow: "#ff9a2e", glowOpacity: 0.85, edge: "#ffb95c", line: "#fff0cf", ahead: "#8d93a5" },
};

const OSM = '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
const EOX = '<a href="https://cloudless.eox.at" target="_blank" rel="noopener">EOxCloudless</a> by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016), <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>';
// The map can't shape Tamil letters, so its own labels stay in English; our markers carry the Tamil names.
const NAME = ["coalesce", ["get", "name:en"], ["get", "name:latin"]] as unknown as string;
const main = ["match", ["get", "class"], ["motorway", "trunk", "primary"], true, false] as unknown as boolean;
const middle = ["match", ["get", "class"], ["secondary", "tertiary"], true, false] as unknown as boolean;
const small = ["match", ["get", "class"], ["minor", "service", "track"], true, false] as unknown as boolean;
const grow = (...stops: number[]) => ["interpolate", ["exponential", 1.4], ["zoom"], ...stops] as unknown as number;

function labels(text: string, halo: string): LayerSpecification[] {
  const place = (id: string, cls: string, size: number[], minzoom: number, font: string): LayerSpecification => ({
    id, type: "symbol", source: "osm", "source-layer": "place", minzoom, filter: ["==", ["get", "class"], cls],
    layout: { "text-field": NAME, "text-font": [font], "text-size": ["interpolate", ["linear"], ["zoom"], ...size] as unknown as number, "text-max-width": 8, "text-padding": 6 },
    paint: { "text-color": text, "text-halo-color": halo, "text-halo-width": 1.4, "text-halo-blur": 0.4 },
  });
  return [
    { ...place("label-state", "state", [4, 10, 7, 14], 4.2, "Noto Sans Regular"), maxzoom: 8 } as LayerSpecification,
    place("label-village", "village", [11, 11, 15, 14], 11, "Noto Sans Regular"),
    place("label-town", "town", [8, 11, 14, 16], 8.5, "Noto Sans Regular"),
    place("label-city", "city", [4, 11, 12, 20], 4.5, "Noto Sans Bold"),
  ];
}

function drawn(p: Paint): LayerSpecification[] {
  const osm = { source: "osm" } as const;
  const road = (id: string, filter: boolean, color: string, width: number, minzoom: number): LayerSpecification => ({ id, type: "line", ...osm, "source-layer": "transportation", minzoom, filter, layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": color, "line-width": width } });
  return [
    { id: "land", type: "background", paint: { "background-color": p.land } },
    { id: "wood", type: "fill", ...osm, "source-layer": "landcover", filter: ["match", ["get", "class"], ["wood", "grass", "farmland"], true, false], paint: { "fill-color": p.wood, "fill-opacity": 0.75 } },
    { id: "built", type: "fill", ...osm, "source-layer": "landuse", filter: ["match", ["get", "class"], ["residential", "suburb", "commercial"], true, false], paint: { "fill-color": p.built } },
    { id: "water", type: "fill", ...osm, "source-layer": "water", paint: { "fill-color": p.water } },
    { id: "river", type: "line", ...osm, "source-layer": "waterway", paint: { "line-color": p.river, "line-width": grow(8, 0.6, 14, 3) } },
    { id: "state", type: "line", ...osm, "source-layer": "boundary", minzoom: 5.5, filter: ["all", ["==", ["get", "admin_level"], 4], ["!=", ["get", "maritime"], 1], ["!=", ["get", "disputed"], 1]], paint: { "line-color": p.state, "line-width": 1, "line-dasharray": [3, 2], "line-opacity": 0.7 } },
    { id: "rail", type: "line", ...osm, "source-layer": "transportation", minzoom: 9, filter: ["==", ["get", "class"], "rail"], paint: { "line-color": p.rail, "line-width": 1.2, "line-dasharray": [4, 2] } },
    road("small", small, p.road, grow(12, 0.6, 16, 6), 12),
    road("middle-edge", middle, p.edge, grow(9, 1, 16, 12), 9),
    road("main-edge", main, p.edge, grow(6, 1.2, 16, 17), 5.5),
    road("middle", middle, p.road, grow(9, 0.6, 16, 9), 9),
    road("main", main, p.main, grow(6, 0.7, 16, 13), 5.5),
    { id: "building", type: "fill-extrusion", ...osm, "source-layer": "building", minzoom: 14, paint: { "fill-extrusion-color": p.building, "fill-extrusion-height": ["coalesce", ["get", "render_height"], 4] as unknown as number, "fill-extrusion-opacity": 0.75 } },
    ...labels(p.text, p.halo),
    { id: "label-water", type: "symbol", ...osm, "source-layer": "water_name", minzoom: 5, layout: { "text-field": NAME, "text-font": ["Noto Sans Italic"], "text-size": 12, "text-max-width": 6 }, paint: { "text-color": p.waterText, "text-halo-color": p.halo, "text-halo-width": 1 } },
  ];
}

export function mapStyle(kind: MapStyle, key = ARCGIS_KEY): StyleSpecification {
  const base = { version: 8 as const, glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf" };
  const osm = { type: "vector" as const, url: "https://tiles.openfreemap.org/planet", attribution: OSM };
  if (kind !== "satellite") return { ...base, sources: { osm }, layers: drawn(PAINTS[kind]) };
  return {
    ...base,
    sources: { osm, sat: key ? esriSource(key) : { type: "raster", tiles: ["https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/GoogleMapsCompatible/{z}/{y}/{x}.jpg"], tileSize: 256, maxzoom: 14, attribution: EOX } },
    layers: [
      { id: "land", type: "background", paint: { "background-color": "#0d2530" } },
      // The 2016 pictures are dark at village scale; a little light brings out fields and water.
      { id: "sat", type: "raster", source: "sat", paint: key ? { "raster-fade-duration": 200 } : { "raster-brightness-min": 0.06, "raster-contrast": 0.08, "raster-saturation": 0.12, "raster-fade-duration": 200 } },
      { id: "main", type: "line", source: "osm", "source-layer": "transportation", minzoom: 7, filter: main, paint: { "line-color": "#ffffff", "line-opacity": 0.28, "line-width": grow(7, 0.5, 16, 6) } },
      ...labels("#ffffff", "rgba(8,16,24,.85)"),
    ],
  };
}
