"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ARCGIS_KEY, ESRI_SOURCES } from "@/lib/satellite";
import { EsriLayer } from "./EsriLayer";
import { GOOGLE_MAPS_KEY } from "./google-maps";
import { GoogleLayer } from "./GoogleLayer";
import { Gopuram } from "./Gopuram";
import { Icon } from "./Icons";
import { PhotoCredits } from "./PhotoCredits";
import type { GuideTemple } from "./temple-guide";
import { APPROXIMATE, PLACES, picture, project, roadPath, SIZE, STAY_AT, type CircuitKey, type MapPlace } from "./temple-map";

/** Whose sharp picture goes over the bundled one. */
const SHARP = GOOGLE_MAPS_KEY ? "google" : ARCGIS_KEY ? "esri" : null;
const SharpLayer = SHARP === "google" ? GoogleLayer : EsriLayer;

export interface TempleMapCopy {
  mapLabel: string;
  tabs: string;
  stay: string;
  from: string;
  morning: string;
  evening: string;
  open: string;
  show: string;
  note: string;
  satellite: string;
  roads: string;
  photos: string;
  closer: string;
  wider: string;
}

export interface MapTemple extends GuideTemple {
  number: number;
  photo: string | null;
  /** Whether the photo is one of the bundled ones, which carry a credit. */
  credited: boolean;
}

export interface MapCircuit {
  key: CircuitKey;
  label: string;
  temples: MapTemple[];
}

/** Each circuit stays for ten seconds, showing two temples' roads in that time. */
const VIEW_MS = 10_000;
const STEP_MS = VIEW_MS / 2;
/** After a tap the map keeps still this long before it carries on. */
const HOLD_MS = 25_000;
const SHAPES = ["wide", "tall"] as const;

type Placed = MapTemple & { spot: MapPlace };

interface MapViewProps {
  circuit: CircuitKey;
  spots: Placed[];
  active: number;
  on: boolean;
  /** On screen now or next, so its sharp picture is worth fetching. */
  near: boolean;
  google: "off" | "loading" | "ready";
  closeUp: boolean;
  copy: TempleMapCopy;
  locale: "en" | "ta";
  choose: (i: number) => void;
  onGoogle: (state: "ready" | "off") => void;
}

function MapView({ circuit, spots, active, on, near, google, closeUp, copy, locale, choose, onGoogle }: MapViewProps) {
  const [wanted, setWanted] = useState(near);
  if (near && !wanted) setWanted(true);
  const drawn = useMemo(
    () =>
      SHAPES.map((shape) => ({
        shape,
        stay: project(circuit, shape, STAY_AT),
        roads: spots.map((s) => ({ ...roadPath(circuit, shape, s.spot), at: project(circuit, shape, s.spot.at), photo: { x: (s.spot[shape][0] / 100) * SIZE[shape].w, y: (s.spot[shape][1] / 100) * SIZE[shape].h } })),
      })),
    [circuit, spots],
  );
  const current = spots[active];
  const pct = (p: { x: number; y: number }, shape: (typeof SHAPES)[number]) => [`${(p.x / SIZE[shape].w) * 100}%`, `${(p.y / SIZE[shape].h) * 100}%`];
  const [sx, sy] = pct(drawn[0].stay, "wide");
  const [tx, ty] = pct(drawn[1].stay, "tall");

  return (
    <div className={`nmap__view${on ? " is-on" : ""}${google === "ready" ? " is-google" : ""}${closeUp ? " is-close" : ""}`} inert={!on}>
      {drawn.map(({ shape }) => (
        <div key={shape} className={`nmap__layer nmap__layer--${shape}`} aria-hidden="true">
          <Image src={picture(circuit, shape)} alt="" fill sizes={shape === "wide" ? "(min-width: 1280px) 1200px, 100vw" : "100vw"} />
        </div>
      ))}
      {wanted && google !== "off" && (
        <SharpLayer circuit={circuit} locale={locale} close={closeUp ? { at: current.spot.at, name: current.name } : null} ready={google === "ready"} onReady={() => onGoogle("ready")} onFail={() => onGoogle("off")} />
      )}
      {drawn.map(({ shape, roads }) => {
        const { w, h } = SIZE[shape];
        const road = roads[active];
        const [bx, by] = pct(road.mid, shape);
        return (
          <div key={shape} className={`nmap__layer nmap__layer--${shape} nmap__drawn`} aria-hidden="true">
            <svg className="nmap__svg" viewBox={`0 0 ${w} ${h}`}>
              {roads.map((r, i) => (
                <path key={spots[i].slug} className="nmap__road" d={r.d} />
              ))}
              {roads.map((r, i) => (
                <g key={spots[i].slug} className={i === active ? "is-active" : undefined}>
                  <path className="nmap__lead" d={`M${r.at.x} ${r.at.y}L${r.photo.x} ${r.photo.y}`} />
                  <circle className="nmap__dot" cx={r.at.x} cy={r.at.y} r={shape === "wide" ? 6 : 4} />
                </g>
              ))}
              {on && (
                <g key={current.slug}>
                  <path className="nmap__road nmap__road--case" d={road.d} pathLength={1} />
                  <path className="nmap__road nmap__road--on" d={road.d} pathLength={1} />
                  {road.long && (
                    <g className="nmap__car" style={{ offsetPath: `path("${road.d}")` }}>
                      <circle r="13" />
                      <path d="M-8 3v-3l2-4.500h12l2 4.500v3zM-5 3v2.500M5 3v2.500" />
                    </g>
                  )}
                </g>
              )}
            </svg>
            {on && road.long && current.dist && (
              <span key={`km-${current.slug}`} className="nmap__bubble" style={{ left: bx, top: by }}>
                {current.dist}
              </span>
            )}
          </div>
        );
      })}

      <span className="nmap__stay" style={{ ["--wx" as string]: sx, ["--wy" as string]: sy, ["--tx" as string]: tx, ["--ty" as string]: ty }}>
        <i>
          <Image src="/images/brand/monogram-av.webp" alt="" width={72} height={94} />
        </i>
        <b>{copy.stay}</b>
      </span>

      {spots.map((s, i) => (
        <button
          key={s.slug}
          type="button"
          className={`nmap__pin nmap__pin--w${s.spot.wide[2]} nmap__pin--t${s.spot.tall[2]}`}
          style={{ ["--wx" as string]: `${s.spot.wide[0]}%`, ["--wy" as string]: `${s.spot.wide[1]}%`, ["--tx" as string]: `${s.spot.tall[0]}%`, ["--ty" as string]: `${s.spot.tall[1]}%`, ["--i" as string]: i }}
          aria-pressed={i === active}
          aria-label={copy.show.replace("{name}", s.name).replace("{dist}", s.dist ?? "")}
          onClick={() => choose(i)}
        >
          <span className="nmap__face">{s.photo ? <Image src={s.photo} alt="" width={160} height={160} sizes="80px" /> : <Gopuram />}</span>
          <span className="nmap__num">{s.number}</span>
          <span className="nmap__label">
            <b>{s.spot[locale]}</b>
            {s.dist && <small>{s.dist}</small>}
          </span>
        </button>
      ))}
    </div>
  );
}

/** The two circuits on real satellite pictures, taking turns every ten seconds, with the road and distance from the stay. */
export function TempleMap({ circuits, copy, locale }: { circuits: MapCircuit[]; copy: TempleMapCopy; locale: "en" | "ta" }) {
  const views = useMemo(
    () => circuits.map((c) => ({ ...c, spots: c.temples.filter((t) => PLACES[t.slug]).map((t) => ({ ...t, spot: PLACES[t.slug] })) })).filter((c) => c.spots.length > 0),
    [circuits],
  );
  const stage = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [seen, setSeen] = useState(false);
  const [paused, setPaused] = useState(false);
  /** Set by a tap: the map keeps still for a while before it carries on. */
  const [held, setHeld] = useState(0);
  /** Where the tour is: which circuit, and which temple of each. */
  const [google, setGoogle] = useState<("off" | "loading" | "ready")[]>(() => views.map(() => (SHARP ? "loading" : "off")));
  const [closeUp, setCloseUp] = useState(false);
  const [at, setAt] = useState<{ view: number; temple: number[]; half: number }>(() => ({ view: 0, temple: views.map(() => 0), half: 0 }));

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        setVisible(e.isIntersecting);
        if (e.isIntersecting) setSeen(true);
      },
      { threshold: 0.25 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const moving = visible && !paused && !closeUp;
  useEffect(() => {
    if (!moving || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (held) {
      const wait = window.setTimeout(() => setHeld(0), HOLD_MS);
      return () => window.clearTimeout(wait);
    }
    const id = window.setInterval(() => {
      setAt((s) => {
        const temple = s.temple.map((t, i) => (i === s.view ? (t + 1) % views[i].spots.length : t));
        return s.half === 0 ? { ...s, temple, half: 1 } : { view: (s.view + 1) % views.length, temple, half: 0 };
      });
    }, STEP_MS);
    return () => window.clearInterval(id);
  }, [moving, held, views]);

  const view = views[at.view];
  if (!view) return null;
  const current = view.spots[at.temple[at.view]];
  const onGoogle = google[at.view] === "ready";
  const close = closeUp && onGoogle;
  const zoom = () => {
    setHeld((n) => n + 1);
    setCloseUp(!close);
  };
  const show = (v: number, temple?: number) => {
    setHeld((n) => n + 1);
    setCloseUp(false);
    setAt((s) => ({ view: v, half: 0, temple: temple === undefined ? s.temple : s.temple.map((t, i) => (i === v ? temple : t)) }));
  };

  return (
    <div
      className={`nmap${seen ? " is-drawn" : ""}${visible ? " is-live" : ""}`}
      onFocus={(e) => e.target.matches(":focus-visible") && setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      {views.length > 1 && (
        <div className="nmap__tabs" role="group" aria-label={copy.tabs}>
          {views.map((v, i) => (
            <button key={v.key} type="button" aria-pressed={i === at.view} onClick={() => show(i)}>
              {v.label}
            </button>
          ))}
        </div>
      )}
      <div className="nmap__frame">
        <div className={`nmap__stage${onGoogle ? " has-google" : ""}`} ref={stage} role="group" aria-label={copy.mapLabel}>
          {views.map((v, i) => (
            <MapView key={v.key} circuit={v.key} spots={v.spots} active={at.temple[i]} on={i === at.view} near={seen && (i === at.view || (at.half === 1 && i === (at.view + 1) % views.length))} google={google[i]} closeUp={close && i === at.view} onGoogle={(state) => setGoogle((g) => g.map((x, k) => (state === "off" || k === i ? state : x)))} copy={copy} locale={locale} choose={(t) => show(i, t)} />
          ))}
        </div>

        <div className="nmap__card" key={current.slug} onPointerEnter={(e) => e.pointerType === "mouse" && setPaused(true)} onPointerLeave={() => setPaused(false)}>
          <p className="nmap__route">
            <span>{copy.from}</span>
            <Icon id="i-arrow" />
            <span>{current.spot[locale]}</span>
            {current.dist && <strong>{current.dist}</strong>}
          </p>
          <h3>
            <span>{current.number}</span>
            {current.name}
          </h3>
          {current.graha && <p className="nmap__graha">{current.graha}</p>}
          {(current.am || current.pm) && (
            <dl>
              {current.am && (
                <div>
                  <dt>{copy.morning}</dt>
                  <dd>{current.am}</dd>
                </div>
              )}
              {current.pm && (
                <div>
                  <dt>{copy.evening}</dt>
                  <dd>{current.pm}</dd>
                </div>
              )}
            </dl>
          )}
          {onGoogle && !APPROXIMATE.has(current.slug) && (
            <button type="button" className={`nmap__zoom${close ? " is-back" : ""}`} onClick={zoom}>
              <Icon id={close ? "i-arrow" : "i-pin"} />
              {close ? copy.wider : copy.closer}
            </button>
          )}
          <Link className="nmap__link" href={current.href}>
            {copy.open}
            <Icon id="i-arrow" />
          </Link>
        </div>
      </div>

      <div className="nmap__credit">
        <p>
          {copy.note} {copy.satellite}:{" "}
          {onGoogle && SHARP === "google" ? (
            "Google"
          ) : onGoogle ? (
            <>
              <a href="https://www.esri.com" target="_blank" rel="noopener">
                Powered by Esri
              </a>{" "}
              ({ESRI_SOURCES})
            </>
          ) : (
            <>
              <a href="https://cloudless.eox.at" target="_blank" rel="noopener">
                EOxCloudless
              </a>{" "}
              by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016 &amp; 2017),{" "}
              <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener license">
                CC BY 4.0
              </a>
            </>
          )}
          . {copy.roads}:{" "}
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">
            © OpenStreetMap contributors
          </a>
          .
        </p>
        <PhotoCredits label={copy.photos} photos={views.flatMap((v) => v.spots.filter((s) => s.credited).map((s) => ({ slug: s.slug, name: s.name })))} />
      </div>
    </div>
  );
}
