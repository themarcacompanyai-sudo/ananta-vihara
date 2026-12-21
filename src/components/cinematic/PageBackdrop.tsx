"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { isAllowedImageSrc } from "@/lib/cinematic/schema";
import type { PlanSlide } from "@/lib/cinematic/resolve";
import type { Tone } from "@/lib/cinematic/scenes";
import { cn } from "@/lib/cn";
import { SceneLayerView } from "./SceneLayerView";

const noop = () => () => {};

/**
 * A page's own photograph (a temple's cover, an article's lead image) laid
 * over the living background while the page is open. Rendered on the server
 * so it is the first thing painted; on client-side navigation it fades in.
 * Images from outside the site's own storage are ignored (no hotlinks).
 */
export function PageBackdrop({
  src,
  id = "page",
  focalX = 50,
  focalY = 45,
  tone = "forest",
  overlay = 0.66,
  caption,
}: {
  src: string | null | undefined;
  id?: string;
  focalX?: number;
  focalY?: number;
  tone?: Tone;
  overlay?: number;
  caption?: string;
}) {
  // false while hydrating server HTML, true when mounted by a client-side navigation.
  const clientMount = useSyncExternalStore(noop, () => true, () => false);
  const [entering] = useState(clientMount);
  const slide = useMemo<PlanSlide | null>(
    () =>
      src && isAllowedImageSrc(src)
        ? {
            id: `backdrop-${id}`.toLowerCase().replace(/[^a-z0-9-]/g, "-").slice(0, 48),
            src,
            mobileSrc: null,
            focal: { x: focalX, y: focalY },
            mobileFocal: null,
            zoom: 1.05,
            blur: 0,
            caption_en: "",
            caption_ta: "",
            credit: "",
          }
        : null,
    [src, id, focalX, focalY],
  );
  if (!slide) return null;
  return (
    <div className={cn("cine-backdrop", entering && "is-entering")} aria-hidden="true">
      <SceneLayerView slide={slide} tone={tone} overlay={overlay} kenBurns priority={!entering} />
      {caption && <p className="cine-caption">{caption}</p>}
    </div>
  );
}
