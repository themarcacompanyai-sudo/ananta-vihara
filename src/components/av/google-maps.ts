/**
 * Loads Google's map script once, when a map needs it. The key is a browser key: it is public by
 * nature, and is protected in Google Cloud by the site addresses it may be used from.
 */
export const GOOGLE_MAPS_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY ?? "";

type MapsWindow = Window & { __avMapsReady?: () => void; gm_authFailure?: () => void };

let loading: Promise<google.maps.MapsLibrary> | undefined;
let refused = false;
const onRefused = new Set<() => void>();

/** Google calls this for a wrong or unpaid key, sometimes after the map has appeared. */
export function whenRefused(fn: () => void): () => void {
  if (refused) fn();
  onRefused.add(fn);
  return () => void onRefused.delete(fn);
}

export function loadGoogleMaps(language: string): Promise<google.maps.MapsLibrary> {
  loading ??= new Promise<google.maps.MapsLibrary>((resolve, reject) => {
    const w = window as MapsWindow;
    w.gm_authFailure = () => {
      refused = true;
      onRefused.forEach((fn) => fn());
    };
    w.__avMapsReady = () => {
      (google.maps.importLibrary("maps") as Promise<google.maps.MapsLibrary>).then(resolve, reject);
    };
    const script = document.createElement("script");
    script.async = true;
    script.src = `https://maps.googleapis.com/maps/api/js?${new URLSearchParams({ key: GOOGLE_MAPS_KEY, v: "quarterly", loading: "async", callback: "__avMapsReady", language, region: "IN" })}`;
    script.onerror = () => reject(new Error("Google Maps did not load"));
    document.head.append(script);
  });
  return loading;
}
