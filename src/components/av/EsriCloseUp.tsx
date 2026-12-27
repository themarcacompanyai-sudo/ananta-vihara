"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { Map as MapLibreMap, Marker, NavigationControl, setWorkerUrl } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { ARCGIS_KEY, esriSource } from "@/lib/satellite";

setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href);

const WORDS = {
  en: { "NavigationControl.ZoomIn": "Zoom in", "NavigationControl.ZoomOut": "Zoom out", "CooperativeGesturesHandler.WindowsHelpText": "Hold Ctrl and scroll to zoom the map", "CooperativeGesturesHandler.MacHelpText": "Hold ⌘ and scroll to zoom the map", "CooperativeGesturesHandler.MobileHelpText": "Use two fingers to move the map" },
  ta: { "NavigationControl.ZoomIn": "பெரிதாக்கு", "NavigationControl.ZoomOut": "சிறிதாக்கு", "CooperativeGesturesHandler.WindowsHelpText": "பெரிதாக்க Ctrl அழுத்தி உருட்டவும்", "CooperativeGesturesHandler.MacHelpText": "பெரிதாக்க ⌘ அழுத்தி உருட்டவும்", "CooperativeGesturesHandler.MobileHelpText": "வரைபடத்தை நகர்த்த இரண்டு விரல்களைப் பயன்படுத்தவும்" },
};

/** A close-up the visitor can move and zoom. The still picture below it stays when the device can't run this. */
export default function EsriCloseUp({ lat, lng, zoom, name, locale }: { lat: number; lng: number; zoom: number; name: string; locale: "en" | "ta" }) {
  const box = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let map: MapLibreMap;
    try {
      map = new MapLibreMap({
        container: el,
        center: [lng, lat],
        // This map counts zoom in 512-pixel squares, the page in 256-pixel ones.
        zoom: zoom - 1,
        minZoom: 9,
        maxZoom: 18.5,
        style: { version: 8, sources: { sat: esriSource(ARCGIS_KEY) }, layers: [{ id: "sat", type: "raster", source: "sat" }] },
        attributionControl: false,
        cooperativeGestures: true,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        renderWorldCopies: false,
        pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
        locale: WORDS[locale],
      });
    } catch {
      return; // No WebGL here.
    }
    map.touchZoomRotate.disableRotation();
    map.keyboard.disableRotation();
    map.addControl(new NavigationControl({ showCompass: false }), "top-right");
    const flag = document.createElement("div");
    flag.className = "nmap__flag";
    const label = document.createElement("span");
    label.textContent = name;
    flag.append(label);
    new Marker({ element: flag }).setLngLat([lng, lat]).addTo(map);
    map.on("error", (e) => console.warn("[map]", e.error?.message));
    map.once("load", () => setReady(true));
    return () => map.remove();
  }, [lat, lng, zoom, name, locale]);

  return <div ref={box} className={`nmap__move${ready ? " is-ready" : ""}`} />;
}
