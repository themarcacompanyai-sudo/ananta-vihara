export interface LatLng {
  lat: number;
  lng: number;
}

/** The stay, beside the Thirukolur temple; used until the exact position is saved in the settings. */
export const STAY_POINT: LatLng = { lat: 8.5966, lng: 77.9588 };

/** Great-circle ("straight-line") distance in metres. Never present this as road distance. */
export function haversineMeters(a: LatLng, b: LatLng): number {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function directionsUrl(dest: LatLng | null, fallbackQuery?: string): string {
  if (dest) return `https://www.google.com/maps/dir/?api=1&destination=${dest.lat},${dest.lng}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fallbackQuery ?? "")}`;
}
