"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { ARCGIS_KEY, ESRI_SOURCES, esriTile, tileGrid } from "@/lib/satellite";
import type { SharpLayerProps } from "./GoogleLayer";
import { camera } from "./temple-map";

/** The movable map is heavy, so it is only fetched for a close-up. */
const EsriCloseUp = dynamic(() => import("./EsriCloseUp"), { ssr: false });

/** Close enough to see the towers and courtyards of a temple. */
const CLOSE_ZOOM = 18;

/**
 * Esri's satellite picture under the drawn roads and photographs: plain picture tiles, framed exactly
 * like the bundled picture, which shows until these are in and whenever Esri refuses the key.
 */
export function EsriLayer({ circuit, locale, close, ready, onReady, onFail }: SharpLayerProps) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number; sharp: number } | null>(null);
  const waiting = useRef(new Set<string>());
  const done = useRef(false);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const watch = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight, sharp: window.devicePixelRatio || 1 }));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const view = size && (close ? { center: { lat: close.at[0], lng: close.at[1] }, zoom: CLOSE_ZOOM } : camera(circuit, size.w, size.h));
  const tiles = size && view ? tileGrid(view.center, view.zoom, size.w, size.h, size.sharp) : [];

  return (
    <div ref={box} className={`nmap__google nmap__google--esri${ready ? " is-ready" : ""}`}>
      {tiles.map((t) => {
        const key = `${t.z}/${t.y}/${t.x}`;
        return (
          // eslint-disable-next-line @next/next/no-img-element -- Esri's tiles may not be stored or resized by our server
          <img
            key={key}
            src={esriTile(ARCGIS_KEY, t.z, t.y, t.x)}
            alt=""
            decoding="async"
            draggable={false}
            style={{ left: t.left, top: t.top, width: t.width, height: t.height }}
            ref={(img) => {
              if (img && !img.complete) waiting.current.add(key);
              return () => void waiting.current.delete(key);
            }}
            onLoad={() => {
              waiting.current.delete(key);
              if (waiting.current.size || done.current) return;
              done.current = true;
              onReady();
            }}
            onError={(e) => {
              // A refused key fails on the first pictures. One lost later doesn't matter.
              waiting.current.delete(key);
              e.currentTarget.style.visibility = "hidden";
              if (done.current) return;
              done.current = true;
              onFail();
            }}
          />
        );
      })}
      {close && (
        <>
          <div className="nmap__flag nmap__flag--mid">
            <span>{close.name}</span>
          </div>
          <EsriCloseUp lat={close.at[0]} lng={close.at[1]} zoom={CLOSE_ZOOM} name={close.name} locale={locale} />
        </>
      )}
      <p className="nmap__esri">
        Powered by{" "}
        <a href="https://www.esri.com" target="_blank" rel="noopener">
          Esri
        </a>{" "}
        | Source: {ESRI_SOURCES}
      </p>
    </div>
  );
}
