/**
 * Sharp satellite pictures from Esri (World Imagery), used when a key is set. The key is a browser key:
 * it is public by nature, and is limited in the ArcGIS account to the site's addresses and to basemaps.
 * Without a key, or if Esri refuses it, the maps keep their free, softer 2016 pictures.
 */
export const ARCGIS_KEY = process.env.NEXT_PUBLIC_ARCGIS_API_KEY?.trim() ?? "";

const link = (href: string, text: string) => `<a href="${href}" target="_blank" rel="noopener">${text}</a>`;

/** Esri asks for these names on the map itself. */
export const ESRI_SOURCES = "Esri, Vantor, Earthstar Geographics, and the GIS User Community";
export const ESRI_CREDIT = `Powered by ${link("https://www.esri.com", "Esri")} | Source: ${ESRI_SOURCES}`;

export const esriTile = (key: string, z: number | string, y: number | string, x: number | string) =>
  `https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}?token=${encodeURIComponent(key)}`;

/** Level 18 is the closest Esri has around the temples. */
const CLOSEST = 18;

export interface Tile {
  z: number;
  x: number;
  y: number;
  left: number;
  top: number;
  width: number;
  height: number;
}

/** The pictures that fill a box, and where each goes. Edges are whole pixels, so no lines show between them. */
export function tileGrid(center: { lat: number; lng: number }, zoom: number, w: number, h: number, sharp = 1): Tile[] {
  if (w <= 0 || h <= 0) return [];
  const z = Math.min(CLOSEST, Math.round(zoom + Math.min(1, Math.log2(Math.max(1, sharp)))));
  const side = 256 * 2 ** (zoom - z);
  const count = 2 ** z;
  const sin = Math.sin((center.lat * Math.PI) / 180);
  const left = ((center.lng + 180) / 360) * count * side - w / 2;
  const top = (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * count * side - h / 2;
  const tiles: Tile[] = [];
  for (let y = Math.floor(top / side); y * side < top + h; y++)
    for (let x = Math.floor(left / side); x * side < left + w; x++) {
      const l = Math.round(x * side - left);
      const t = Math.round(y * side - top);
      tiles.push({ z, x, y, left: l, top: t, width: Math.round((x + 1) * side - left) - l, height: Math.round((y + 1) * side - top) - t });
    }
  return tiles;
}

/** The map source. Nearer than its closest level, a picture is enlarged. */
export const esriSource = (key: string) => ({
  type: "raster" as const,
  tiles: [esriTile(key, "{z}", "{y}", "{x}")],
  tileSize: 256,
  maxzoom: CLOSEST,
  attribution: ESRI_CREDIT,
});
