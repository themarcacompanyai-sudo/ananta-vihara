import { getImageProps } from "next/image";
import type { PlanSlide } from "@/lib/cinematic/resolve";

export const MOBILE_QUERY = "(max-width: 767px)";

/**
 * Responsive AVIF/WebP sources for a background photograph, via the Next.js
 * image optimiser. Softened (blurred) photographs request smaller files:
 * detail they would lose to the blur is not worth downloading.
 */
export function slideSources(slide: Pick<PlanSlide, "src" | "mobileSrc" | "blur">) {
  const sizes = slide.blur >= 6 ? "50vw" : "100vw";
  const desktop = getImageProps({ src: slide.src, alt: "", fill: true, sizes }).props;
  const mobile = slide.mobileSrc ? getImageProps({ src: slide.mobileSrc, alt: "", fill: true, sizes }).props : null;
  return { sizes, desktop, mobile };
}

const warmed = new Set<string>();

/** Start downloading a slide (the same candidate the browser would pick) so its crossfade is instant. */
export function preloadSlide(slide: PlanSlide): void {
  if (typeof window === "undefined") return;
  const { sizes, desktop, mobile } = slideSources(slide);
  const pick = mobile && window.matchMedia(MOBILE_QUERY).matches ? mobile : desktop;
  const key = pick.srcSet ?? pick.src;
  if (warmed.has(key)) return;
  warmed.add(key);
  const img = new Image();
  img.decoding = "async";
  if (pick.srcSet) {
    img.sizes = sizes;
    img.srcset = pick.srcSet;
  }
  img.src = pick.src;
}

/** Small deterministic variation so neighbouring scenes do not drift the same way. */
export function driftFor(id: string): { x: string; y: string } {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  const xs = ["-2.2%", "1.8%", "-1.2%", "2.4%"];
  const ys = ["-1.4%", "1.2%", "1.6%", "-1%"];
  return { x: xs[Math.abs(h) % 4], y: ys[Math.abs(h >> 3) % 4] };
}
