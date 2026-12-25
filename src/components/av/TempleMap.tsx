"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "./Icons";
import type { GuideTemple } from "./temple-guide";
import { MAP_SPOTS, riverPath, roadTo, STAY, type Size } from "./temple-map";

export interface TempleMapCopy {
  mapLabel: string;
  river: string;
  stay: string;
  from: string;
  morning: string;
  evening: string;
  open: string;
  show: string;
  sketch: string;
}

export interface MapTemple extends GuideTemple {
  number: number;
  photo: string | null;
}

const STEP_MS = 3600;

/** A drawn gopuram, used as a temple's portrait until a photograph is added in the admin. */
function Gopuram() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <circle className="nmap__sun" cx="32" cy="25" r="17" />
      <g className="nmap__tower">
        <path d="M31 6h2v5h-2zM26 8h1.6v4H26zM36.400 8H38v4h-1.600z" />
        <path d="M24 12h16l1.500 6h-19zM21.500 20h21l1.500 7H20zM19 29h26l1.600 8H17.400z" />
        <path d="M16 39h32v17H37V47a5 5 0 0 0-10 0v9H16z" />
      </g>
      <path className="nmap__lamp" d="M32 46c2.200 2.600 2.600 4 2.600 5.200a2.600 2.600 0 0 1-5.200 0c0-1.200.4-2.600 2.600-5.200z" />
      <path className="nmap__ground" d="M6 56h52v8H6z" />
    </svg>
  );
}

/** The nine temples around the stay, with each road drawn in turn and its distance shown on it. */
export function TempleMap({ temples, copy, locale }: { temples: MapTemple[]; copy: TempleMapCopy; locale: "en" | "ta" }) {
  const spots = useMemo(() => temples.filter((t) => MAP_SPOTS[t.slug]).map((t) => ({ ...t, spot: MAP_SPOTS[t.slug] })), [temples]);
  const stage = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size>({ w: 1200, h: 600 });
  const [drawn, setDrawn] = useState(false);
  const [visible, setVisible] = useState(false);
  const [taken, setTaken] = useState(false);
  const [active, setActive] = useState(() => Math.max(0, spots.findIndex((s) => s.home)));
  const steps = useRef(0);

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const { width: w, height: h } = e.contentRect;
      if (w && h) setSize({ w, h });
    });
    const io = new IntersectionObserver(
      ([e]) => {
        setVisible(e.isIntersecting);
        if (e.isIntersecting) setDrawn(true);
      },
      { threshold: 0.25 },
    );
    ro.observe(el);
    io.observe(el);
    return () => {
      ro.disconnect();
      io.disconnect();
    };
  }, []);

  // Tours the temples once while the map is on screen, and stops as soon as the visitor takes over.
  useEffect(() => {
    if (!visible || taken || spots.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => {
      if (steps.current >= spots.length) {
        window.clearInterval(id);
        return;
      }
      steps.current += 1;
      setActive((i) => (i + 1) % spots.length);
    }, STEP_MS);
    return () => window.clearInterval(id);
  }, [visible, taken, spots.length]);

  const river = useMemo(() => riverPath(size), [size]);
  const roads = useMemo(() => spots.map((s) => roadTo(s.spot, size)), [spots, size]);
  const current = spots[active];
  if (!current) return null;
  const road = roads[active];
  const choose = (i: number) => {
    setTaken(true);
    setActive(i);
  };

  return (
    <div className={`nmap${drawn ? " is-drawn" : ""}${visible ? " is-live" : ""}`}>
      <div className="nmap__stage" ref={stage} role="group" aria-label={copy.mapLabel}>
        <svg className="nmap__svg" viewBox={`0 0 ${size.w} ${size.h}`} aria-hidden="true">
          <path className="nmap__bank" d={river} pathLength={1} />
          <path className="nmap__river" d={river} pathLength={1} />
          {roads.map((r, i) => (
            <path key={spots[i].slug} className="nmap__road" d={r.d} pathLength={1} style={{ ["--i" as string]: i }} />
          ))}
          <path key={`on-${current.slug}`} className="nmap__road nmap__road--on" d={road.d} pathLength={1} />
        </svg>
        <span className="nmap__rivername" aria-hidden="true">
          {copy.river}
        </span>

        <span key={`car-${current.slug}`} className="nmap__car" style={{ offsetPath: `path("${road.d}")` }} aria-hidden="true">
          <Icon id="i-car" />
        </span>
        {current.dist && road.sign && (
          <span key={`km-${current.slug}`} className={`nmap__bubble${current.slug.startsWith("thenthiruperai") ? " nmap__bubble--wide" : ""}`} style={{ left: road.sign.x, top: road.sign.y }} aria-hidden="true">
            {current.dist}
          </span>
        )}

        <span className="nmap__stay" style={{ left: `${STAY.x}%`, top: `${STAY.y}%` }}>
          <i>
            <Icon id="i-home" />
          </i>
          <b>{copy.stay}</b>
        </span>

        {spots.map((s, i) => (
          <button
            key={s.slug}
            type="button"
            className={`nmap__pin nmap__pin--${s.spot.side}${s.home ? " nmap__pin--home" : ""}`}
            style={{ left: `${s.spot.x}%`, top: `${s.spot.y}%`, ["--i" as string]: i }}
            aria-pressed={i === active}
            aria-label={copy.show.replace("{name}", s.name).replace("{dist}", s.dist ?? "")}
            onClick={() => choose(i)}
            onPointerEnter={(e) => e.pointerType === "mouse" && choose(i)}
            onFocus={(e) => e.currentTarget.matches(":focus-visible") && choose(i)}
          >
            <span className="nmap__face">
              {s.photo ? <Image src={s.photo} alt="" width={160} height={160} sizes="80px" /> : <Gopuram />}
            </span>
            <span className="nmap__num">{s.number}</span>
            <span className="nmap__label">
              <b>{s.spot[locale]}</b>
              {s.dist && <small>{s.dist}</small>}
            </span>
          </button>
        ))}
      </div>

      <div className="nmap__card" key={current.slug} onPointerEnter={() => setTaken(true)} onFocus={() => setTaken(true)}>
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
        <Link className="nmap__link" href={current.href}>
          {copy.open}
          <Icon id="i-arrow" />
        </Link>
      </div>

      <p className="nmap__sketch">
        {copy.sketch}{" "}
        <a href="https://www.openstreenmap.org/copyright" target="_blank" rel="noopener">
          © OpenStreetMap
        </a>
      </p>
    </div>
  );
}
