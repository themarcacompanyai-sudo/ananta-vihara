/**
 * Kilometres by road between the eighteen circuit temples, measured on OpenStreetMap roads
 * (© OpenStreetMap contributors, ODbL) in December 2026. The Thamirabarani runs between them, so a
 * straight line would be far too short. Each row lists the distances to the temples before it.
 */
const ROWS: [slug: string, km: number[]][] = [
  ["srivaikuntam-kallapiran", []],
  ["natham-vijayasana-perumal", [1.9]],
  ["thirupuliyangudi-kaisina-vendhan", [3, 1.2]],
  ["rettai-tirupathi-north", [8.1, 7.9, 7]],
  ["rettai-tirupathi-south", [8.4, 8.2, 7.3, 0.3]],
  ["thenthiruperai-makara-nedunkuzhaikathar", [10.7, 11.3, 10.4, 10.3, 10.6]],
  ["perungulam-mayakoothar", [12.1, 10.3, 9.4, 5.5, 5.8, 10.6]],
  ["thirukolur-vaithamanidhi-perumal", [8.5, 9.2, 8.3, 8.2, 8.5, 4.5, 13.4]],
  ["alwarthirunagari-adinathar", [5.1, 6.6, 6.5, 6.4, 6.7, 6.3, 11.6, 4.1]],
  ["papanasam-papanasanathar", [72, 73.4, 74.6, 79.3, 79.6, 80.6, 83.7, 78.5, 75]],
  ["cheranmahadevi-kailasanathar", [49.6, 51.1, 52.3, 56.9, 57.2, 58.3, 61.4, 56.1, 52.7, 28.2]],
  ["kodaganallur-kailasanathar", [44, 45.5, 46.7, 51.3, 51.6, 52.7, 55.8, 50.5, 47.1, 32.4, 8.6]],
  ["kunnathur-kailasanathar", [36.4, 37.8, 39, 43.7, 44, 45, 48.1, 42.8, 39.4, 41.6, 18.2, 12.6]],
  ["murappanadu-kailasanathar", [18.8, 20.2, 21.3, 26.5, 26.8, 28.5, 31.6, 26.3, 22.9, 59.9, 37.5, 31.9, 24.2]],
  ["srivaikuntam-kailasanathar", [1.1, 1.7, 2.8, 8.7, 9, 11.8, 11.9, 9.3, 5.9, 72.7, 50.4, 44.8, 37.1, 19.3]],
  ["thenthiruperai-kailasanathar", [11.2, 11.8, 10.9, 10.8, 11.1, 0.4, 11, 5, 6.7, 81.1, 58.8, 53.2, 45.5, 29, 12.3]],
  ["rajapathy-kailasanathar", [16.1, 15.9, 15, 8.3, 8.6, 6.5, 7.2, 11.3, 13.1, 87.3, 64.9, 59.3, 51.7, 40.2, 16.7, 6.9]],
  ["saendha-poomangalam-kailasanathar", [22.4, 22.1, 21.2, 14.6, 14.8, 14.6, 13.4, 19.5, 20.6, 93.5, 71.2, 65.6, 57.9, 47.8, 23, 15, 7.5]],
];
const INDEX = new Map(ROWS.map(([slug], i) => [slug, i]));

export function roadKm(a: string | undefined, b: string | undefined): number | null {
  const i = INDEX.get(a ?? "");
  const j = INDEX.get(b ?? "");
  if (i === undefined || j === undefined) return null;
  return i === j ? 0 : ROWS[Math.max(i, j)][1][Math.min(i, j)];
}
