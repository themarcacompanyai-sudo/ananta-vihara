"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Box, ChevronDown, Coffee, ExternalLink, ListTree, LoaderCircle, Maximize2, Minimize2, Pause, Play, RotateCcw, Route, Square, X } from "lucide-react";
import "maplibre-gl/dist/maplibre-gl.css";
import { templePhoto } from "@/components/av/temple-photos";
import { directionsUrl } from "@/lib/geo";
import { localePath } from "@/lib/i18n";
import { clock, lasts } from "@/lib/domain/trip";
import type { Journey } from "@/lib/domain/journey";
import { dayStarts } from "./engine";
import { MAP_STYLES, type MapStyle } from "./map-styles";
import { JourneyPlayer } from "./player";
import { JCOPY, kmText, put } from "./copy";

/** Something the page asks the map to do; `n` makes the same request count twice. */
export interface Cue { n: number; play?: boolean; day?: number }

const SPEEDS = [1, 2, 4];
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const el = (tag: string, cls: string, text?: string) => {
  const e = document.createElement(tag);
  e.className = cls;
  if (text) e.textContent = text;
  return e;
};

export default function JourneyMap({ journey, cue, onDay, name }: { journey: Journey; cue: Cue | null; onDay?: (day: number) => void; /** Who the journey is for. */ name?: string }) {
  const locale = journey.locale;
  const c = JCOPY[locale];
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const cardBox = useRef<HTMLDivElement>(null);
  const range = useRef<HTMLInputElement>(null);
  const player = useRef<JourneyPlayer | null>(null);
  const wanted = useRef<MapStyle>("traditional");
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [trouble, setTrouble] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [style, setStyle] = useState<MapStyle>("traditional");
  const [flat, setFlat] = useState(false);
  const [route, setRoute] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [full, setFull] = useState(false);
  const [side, setSide] = useState(false);
  const [scene, setScene] = useState<{ stop: number | null; day: number; ended: boolean }>({ stop: null, day: 0, ended: false });
  const [shut, setShut] = useState<number | null>(null);
  const [marks, setMarks] = useState<number[]>([]);
  const { stops, days, temples } = journey;

  useEffect(() => {
    const box = canvas.current;
    if (!box) return;
    let p: JourneyPlayer;
    // Twin temples share a town: one name is enough.
    const named = new Set<string>();
    try {
      p = new JourneyPlayer({
        el: box, card: cardBox.current!, journey, style: wanted.current, flat: false, reduced: calm(),
        gestures: { "CooperativeGesturesHandler.WindowsHelpText": c.gestureKeys, "CooperativeGesturesHandler.MacHelpText": c.gestureMac, "CooperativeGesturesHandler.MobileHelpText": c.gestureTouch },
        marker: (i, order) => {
          const s = stops[i];
          const pin = el("button", `jmap__pin jmap__pin--${s.kind}`) as HTMLButtonElement;
          pin.type = "button";
          pin.setAttribute("aria-label", s.name);
          const disc = el("span", "jmap__disc");
          const src = s.kind === "stay" ? "/images/brand/monogram-av.webp" : s.kind === "temple" ? templePhoto(s.slug) : null;
          if (src) {
            const img = document.createElement("img");
            img.src = src;
            img.alt = "";
            disc.append(img);
          } else disc.classList.add("is-plain");
          pin.append(disc);
          if (s.kind === "temple") pin.append(el("i", "jmap__num", String(order)));
          const name = s.kind === "temple" ? (locale === "ta" ? s.name : (temples[s.slug!]?.town ?? s.name)) : s.name;
          if (!named.has(name)) pin.append(el("b", "jmap__name", name));
          named.add(name);
          pin.addEventListener("click", () => {
            setShut(null);
            player.current?.goToStop(i);
          });
          return pin;
        },
        rest: (name) => {
          const pin = el("span", "jmap__rest");
          pin.title = put(c.restNear, { p: name });
          return pin;
        },
        onTime: (t, length) => {
          const r = range.current;
          if (!r) return;
          r.value = String(Math.round((t / length) * 1000));
          r.style.setProperty("--p", `${(t / length) * 100}%`);
        },
        onScene: (s) => { setScene(s); setShut(null); },
        onPlaying: setPlaying,
        onReady: () => setReady(true),
        onTrouble: () => setTrouble(true),
      });
    } catch (e) {
      console.warn("[journey map]", e);
      // The browser has no WebGL, or it is switched off.
      queueMicrotask(() => setFailed(true));
      return;
    }
    player.current = p;
    queueMicrotask(() => setMarks(dayStarts(p.film, days.length).map((t) => (t / p.film.length) * 100)));
    // Phones hide a page's tab without closing it; nothing should keep running there.
    const hide = () => { if (document.hidden) p.pause(); };
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      player.current = null;
      p.destroy();
      setReady(false);
      setPlaying(false);
    };
  }, [journey, stops, temples, days.length, c, locale]);

  useEffect(() => onDay?.(scene.day), [scene.day, onDay]);

  /* Full screen: the browser's own where there is one, otherwise (iPhone) a layer over the page. */
  const open = useCallback(async () => {
    const box = root.current;
    if (!box) return;
    setFull(true);
    if (box.clientWidth > 900) setSide(true);
    try {
      // Browsers only allow this moments after a tap; if the map took longer to load, the layer covers the page instead.
      if (!box.requestFullscreen || navigator.userActivation?.isActive === false) throw new Error("no fullscreen");
      await box.requestFullscreen();
    } catch {
      try {
        box.popover = "manual";
        box.showPopover();
      } catch { /* The fixed layer alone still covers the page. */ }
    }
  }, []);
  const close = useCallback(() => {
    const box = root.current;
    setFull(false);
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    if (box?.popover) {
      box.hidePopover();
      box.popover = null;
    }
  }, []);
  useEffect(() => {
    player.current?.setFull(full);
    if (!full) return;
    const html = document.documentElement;
    const before = html.style.overflow;
    html.style.overflow = "hidden";
    const left = () => { if (!document.fullscreenElement && !root.current?.popover) close(); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("fullscreenchange", left);
    document.addEventListener("keydown", key);
    return () => {
      html.style.overflow = before;
      document.removeEventListener("fullscreenchange", left);
      document.removeEventListener("keydown", key);
    };
  }, [full, close, ready]);

  useEffect(() => {
    const width = root.current?.clientWidth ?? 0;
    // The plan panel covers the left of a wide map; the temple card covers the foot of a narrow one.
    player.current?.setPadding({ top: 0, right: 0, left: side && width > 900 ? 336 : 0, bottom: width < 760 ? Math.round((canvas.current?.clientHeight ?? 0) * 0.3) : 0 });
  }, [side, ready, full]);

  const cueN = cue?.n;
  useEffect(() => {
    if (cueN && cue?.play) queueMicrotask(() => void open());
    // Opens at once, while the visitor's click still counts; playing waits for the map below.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one run per cue
  }, [cueN]);
  useEffect(() => {
    if (!ready || !cue) return;
    if (cue.play) player.current?.replay();
    else if (cue.day !== undefined) player.current?.goToDay(cue.day);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one run per cue
  }, [ready, cueN]);

  const toDay = (d: number) => player.current?.goToDay(d);
  const pick = (s: MapStyle) => { wanted.current = s; setStyle(s); player.current?.setStyle(s); };
  const shown = scene.stop !== null && scene.stop !== shut ? scene.stop : null;
  const temple = shown !== null ? temples[stops[shown].slug ?? ""] : undefined;
  const order = useMemo(() => {
    const seen: string[] = [];
    for (const s of stops) if (s.slug && !seen.includes(s.slug)) seen.push(s.slug);
    return seen;
  }, [stops]);

  if (failed) return <div className="jmap jmap--off" role="status"><Route aria-hidden /><p>{c.noMap}</p></div>;
  return (
    <div className={`jmap is-${style}${full ? " is-full" : ""}${side ? " has-side" : ""}`} ref={root} role="region" aria-label={c.mapLabel}>
      <div className="jmap__stage">
        <div className="jmap__canvas" ref={canvas} data-far="true" />
        {!ready && <p className="jmap__wait" role="status"><LoaderCircle aria-hidden />{c.loading}</p>}
        {trouble && <p className="jmap__note" role="status">{c.trouble}</p>}

        <div className="jmap__top">
          <button type="button" className="jbtn jbtn--text" aria-expanded={side} onClick={() => setSide(!side)}><ListTree aria-hidden /><span>{c.plan}</span></button>
          <div className="jseg jseg--days" role="group" aria-label={c.days}>{days.map((_, d) => <button key={d} type="button" aria-pressed={scene.day === d && !scene.ended} disabled={!ready} onClick={() => toDay(d)}>{put(c.day, { n: d + 1 })}</button>)}</div>
          <div className="jseg jseg--styles" role="group" aria-label={c.style}>{(Object.keys(MAP_STYLES) as MapStyle[]).map((s) => <button key={s} type="button" aria-pressed={style === s} disabled={!ready} onClick={() => pick(s)}><i className={`jswatch jswatch--${s}`} aria-hidden /><span>{MAP_STYLES[s][locale]}</span></button>)}</div>
        </div>
        {name && <p className="jmap__whose">{put(c.madeBy, { name })}</p>}
        <div className="jmap__tools">
          <button type="button" className="jbtn" disabled={!ready} aria-pressed={!flat} aria-label={c.threeD} title={c.threeD} onClick={() => { setFlat(!flat); player.current?.setFlat(!flat); }}>{flat ? <Square aria-hidden /> : <Box aria-hidden />}<b>{flat ? "2D" : "3D"}</b></button>
          <button type="button" className="jbtn" disabled={!ready} aria-pressed={route} aria-label={c.route} title={c.route} onClick={() => { setRoute(!route); player.current?.showRoute(!route); }}><Route aria-hidden /></button>
          <button type="button" className="jbtn" aria-label={full ? c.exitFull : c.full} title={full ? c.exitFull : c.full} onClick={() => (full ? close() : void open())}>{full ? <Minimize2 aria-hidden /> : <Maximize2 aria-hidden />}</button>
        </div>

        <aside className="jmap__side" aria-label={c.plan} inert={!side}>
          <button type="button" className="jmap__grip" onClick={() => setSide(false)} aria-label={c.hidePlan}><ChevronDown aria-hidden /></button>
          {days.map((d, i) => (
            <section key={i}>
              <h4><button type="button" onClick={() => toDay(i)}>{put(c.day, { n: i + 1 })}</button><small>{[kmText(d, locale), lasts(d.mins, locale)].join(" · ")}</small></h4>
              <ol>{stops.map((s, k) => (s.day === i ? <li key={k} className={shown === k ? "is-on" : undefined}><button type="button" disabled={!ready} onClick={() => { setShut(null); player.current?.goToStop(k); if ((root.current?.clientWidth ?? 0) < 900) setSide(false); }}><i className={`jdot jdot--${s.kind}`} aria-hidden>{s.slug ? order.indexOf(s.slug) + 1 : ""}</i><span>{s.name}</span>{s.m !== null && <time>{clock(s.m, locale)}</time>}</button></li> : null))}</ol>
            </section>
          ))}
        </aside>

        <div className="jmap__card" ref={cardBox} data-on={Boolean(temple)} aria-live="polite">
          {temple && (
            <article key={temple.slug}>
              <button type="button" className="jmap__shut" aria-label={c.closeCard} onClick={() => setShut(shown)}><X aria-hidden /></button>
              {/* eslint-disable-next-line @next/next/no-img-element -- already the right size, and shown the moment the vehicle stops */}
              {temple.photo ? <img src={temple.photo} alt={temple.name} /> : <span className="jmap__blank" aria-hidden />}
              <div>
                <h4>{temple.name}</h4>
                <p className="jmap__town">{[temple.town, temple.deity].filter(Boolean).join(" · ")}</p>
                {temple.about ? <p>{temple.about}</p> : <ul>{temple.points.slice(0, 3).map((x) => <li key={x}>{x}</li>)}</ul>}
                {temple.hours && <p className="jmap__hours"><b>{c.open}</b> {temple.hours}{!temple.hoursVerified && <small>{c.unverified}</small>}</p>}
                <p className="jmap__links">
                  <a href={directionsUrl({ lat: temple.at[0], lng: temple.at[1] })} target="_blank" rel="noopener noreferrer">{c.directions}<ExternalLink aria-hidden /></a>
                  <a href={localePath(locale, `/temples/${temple.slug}`)} target="_blank" rel="noopener">{c.more}</a>
                </p>
              </div>
            </article>
          )}
        </div>
      </div>

      <div className="jmap__bar">
        <button type="button" className="jbtn jbtn--play" disabled={!ready} aria-label={playing ? c.pause : c.play} onClick={() => (playing ? player.current?.pause() : player.current?.play())}>{playing ? <Pause aria-hidden /> : <Play aria-hidden />}</button>
        <button type="button" className="jbtn" disabled={!ready} aria-label={c.replay} title={c.replay} onClick={() => player.current?.replay()}><RotateCcw aria-hidden /></button>
        <div className="jmap__time">
          {marks.slice(1).map((m) => <i key={m} style={{ left: `${m}%` }} aria-hidden />)}
          <input ref={range} type="range" min={0} max={1000} defaultValue={0} disabled={!ready} aria-label={c.timeline} aria-valuetext={scene.ended ? c.whole : put(c.day, { n: scene.day + 1 })} onChange={(e) => { const p = player.current; if (p) p.seek((+e.target.value / 1000) * p.film.length); }} />
        </div>
        <div className="jseg jseg--speed" role="group" aria-label={c.speed}>{SPEEDS.map((v) => <button key={v} type="button" aria-pressed={speed === v} onClick={() => { setSpeed(v); player.current?.setSpeed(v); }}>{v}×</button>)}</div>
      </div>
      {journey.legs.some((l) => l.rests.length > 0) && <p className="jmap__key"><Coffee aria-hidden />{c.restKey}</p>}
    </div>
  );
}
