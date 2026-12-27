"use client";

import { useEffect, useRef, useState } from "react";
import { loadGoogleMaps, whenRefused } from "./google-maps";
import { camera, type CircuitKey, type LatLng } from "./temple-map";

/** Close enough to see the towers and courtyards of a temple. */
const CLOSE_ZOOM = 18;

export interface CloseUp {
  at: LatLng;
  name: string;
}

export interface SharpLayerProps {
  circuit: CircuitKey;
  locale: "en" | "ta";
  close: CloseUp | null;
  ready: boolean;
  onReady: () => void;
  onFail: () => void;
}

/**
 * Google's satellite picture under the drawn roads and photographs. Its centre and zoom match the
 * bundled picture exactly, so everything drawn on top stays in place. In a close-up the visitor can
 * move and zoom it. Until its first tiles are in, and if anything fails, the bundled picture shows.
 */
export function GoogleLayer({ circuit, locale, close, ready, onReady, onFail }: SharpLayerProps) {
  const box = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<google.maps.Map | null>(null);
  const tell = useRef({ onReady, onFail });
  useEffect(() => {
    tell.current = { onReady, onFail };
  });

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let gone = false;
    const forget = whenRefused(() => tell.current.onFail());
    loadGoogleMaps(locale).then(
      ({ Map }) => {
        if (gone) return;
        const made = new Map(el, {
          ...camera(circuit, el.clientWidth, el.clientHeight),
          mapTypeId: "satellite",
          isFractionalZoomEnabled: true,
          tilt: 0,
          rotateControl: false,
          disableDefaultUI: true,
          gestureHandling: "none",
          keyboardShortcuts: false,
          clickableIcons: false,
          backgroundColor: "#4d5a45",
        });
        google.maps.event.addListenerOnce(made, "tilesloaded", () => !gone && tell.current.onReady());
        setMap(made);
      },
      () => !gone && tell.current.onFail(),
    );
    return () => {
      gone = true;
      forget();
    };
  }, [circuit, locale]);

  const lat = close?.at[0];
  const lng = close?.at[1];
  const name = close?.name;
  useEffect(() => {
    const el = box.current;
    if (!map || !el) return;
    if (lat === undefined || lng === undefined) {
      map.setOptions({ gestureHandling: "none", zoomControl: false, keyboardShortcuts: false });
      const fit = () => map.moveCamera(camera(circuit, el.clientWidth, el.clientHeight));
      const watch = new ResizeObserver(fit);
      watch.observe(el);
      return () => watch.disconnect();
    }
    map.setOptions({ gestureHandling: "cooperative", zoomControl: true, keyboardShortcuts: true });
    map.moveCamera({ center: { lat, lng }, zoom: CLOSE_ZOOM });
    const flag = document.createElement("div");
    flag.className = "nmap__flag";
    const label = document.createElement("span");
    label.textContent = name ?? "";
    flag.append(label);
    const overlay = new google.maps.OverlayView();
    overlay.onAdd = () => overlay.getPanes()?.floatPane.append(flag);
    overlay.draw = () => {
      const p = overlay.getProjection()?.fromLatLngToDivPixel(new google.maps.LatLng(lat, lng));
      if (p) flag.style.transform = `translate(${p.x}px, ${p.y}px)`;
    };
    overlay.onRemove = () => flag.remove();
    overlay.setMap(map);
    return () => overlay.setMap(null);
  }, [map, circuit, lat, lng, name]);

  return <div ref={box} className={`nmap__google${ready ? " is-ready" : ""}`} />;
}
