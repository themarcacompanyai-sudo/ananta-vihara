import { Map as MapLibreMap, Marker, setWorkerUrl, type ExpressionSpecification, type GeoJSONSource, type PaddingOptions } from "maplibre-gl";
import type { Journey } from "@/lib/domain/journey";
import { arrivalAt, boundsOf, cameraAt, dayStarts, makeFilm, momentAt, sceneAt, turnTo, type Camera, type Film, type LngLat } from "./engine";
import { ARCGIS_KEY } from "@/lib/satellite";
import { mapStyle, ROUTE_PAINT, type MapStyle } from "./map-styles";
import { vehicleLayer, type VehicleLayer } from "./vehicle";

setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href);

export interface PlayerOptions {
  el: HTMLElement;
  card: HTMLElement;
  journey: Journey;
  style: MapStyle;
  flat: boolean;
  reduced: boolean;
  /** Draws the marker for a stop. */
  marker: (stop: number, order: number) => HTMLElement;
  /** Draws the small mark for a rest stop on a long road. */
  rest: (name: string) => HTMLElement;
  gestures: Record<string, string>;
  onTime: (t: number, length: number) => void;
  /** The stop to describe, while the vehicle waits there, and the day being shown. */
  onScene: (s: { stop: number | null; day: number; ended: boolean }) => void;
  onPlaying: (on: boolean) => void;
  onReady: () => void;
  /** Map pictures could not be fetched; the route still shows. */
  onTrouble: () => void;
}

const CLEAR = "rgba(0,0,0,0)";

/** Runs the map: one canvas, one animation loop that only turns while something moves. */
export class JourneyPlayer {
  readonly film: Film;
  private map: MapLibreMap;
  private car: VehicleLayer;
  private o: PlayerOptions;
  private stops: Journey["stops"];
  private t = 0;
  private speed = 1;
  private playing = false;
  private frame = 0;
  private last = 0;
  private cam: Camera | null = null;
  private whole: Camera = { center: [78, 8.7], zoom: 9, bearing: 0, pitch: 0 };
  private flat: boolean;
  private look: MapStyle;
  /** Emptied when Esri refuses it, so the satellite look goes back to the free pictures. */
  private key = ARCGIS_KEY;
  private sharp = false;
  private route = true;
  private leg = -1;
  private scene = -1;
  private cardStop: number | null = null;
  private started = false;
  private dead = false;
  private slow: ReturnType<typeof setTimeout> | undefined;
  private resizer: ResizeObserver;
  private pad: PaddingOptions = { top: 0, bottom: 0, left: 0, right: 0 };

  constructor(o: PlayerOptions) {
    this.o = o;
    this.stops = o.journey.stops;
    this.film = makeFilm(o.journey, o.reduced);
    this.flat = o.flat;
    this.look = o.style;
    this.car = vehicleLayer({ van: o.journey.people > 4, size: this.narrow ? 50 : 62 });
    const all = this.bounds();
    this.map = new MapLibreMap({
      container: o.el, style: mapStyle(o.style, this.key), bounds: all, fitBoundsOptions: { padding: this.narrow ? 40 : 80 }, maxPitch: 65, minZoom: 2.5, maxZoom: 17,
      attributionControl: { compact: true }, cooperativeGestures: true, locale: o.gestures, pixelRatio: Math.min(window.devicePixelRatio || 1, 2), fadeDuration: 150, dragRotate: true,
      // The camera of the opening shot looks at one India, not three.
      renderWorldCopies: false,
    });
    this.map.on("style.load", this.dress);
    let ready = false;
    const begin = () => {
      if (ready || this.dead) return;
      ready = true;
      this.measure();
      o.onReady();
    };
    this.map.once("load", begin);
    // On a slow line, start with the route rather than wait for every map picture.
    this.map.once("style.load", () => { this.slow = setTimeout(begin, 3000); });
    let told = false;
    this.map.on("sourcedata", (e) => {
      if (e.sourceId === "sat" && e.tile) this.sharp = true;
    });
    this.map.on("error", (e) => {
      if (this.key && !this.sharp && (e as { sourceId?: string }).sourceId === "sat") {
        this.key = "";
        if (this.look === "satellite") this.map.setStyle(mapStyle("satellite", ""), { diff: false });
        return;
      }
      if (told) return;
      told = true;
      console.warn("[journey map]", e.error?.message);
      o.onTrouble();
    });
    // Touching the map hands it to the visitor.
    for (const type of ["dragstart", "zoomstart", "rotatestart", "pitchstart"] as const) this.map.on(type, (e) => { if ((e as { originalEvent?: Event }).originalEvent && this.playing) this.pause(); });
    this.map.on("move", this.follow);
    this.pins();
    this.resizer = new ResizeObserver(() => {
      this.map.resize();
      this.measure();
      if (!this.started) this.map.jumpTo(this.whole);
    });
    this.resizer.observe(o.el);
  }

  private get narrow() {
    return this.o.el.clientWidth < 700;
  }
  private bounds(day?: number): [LngLat, LngLat] {
    const legs = this.o.journey.legs.flatMap((l, i) => (day === undefined || l.day === day ? this.film.paths[i].points : []));
    const [y, x] = this.stops[0].at;
    return boundsOf(legs.length ? legs : [[x - 0.05, y - 0.05], [x + 0.05, y + 0.05]]);
  }
  private measure() {
    const c = this.map.cameraForBounds(this.bounds(), { padding: this.narrow ? 40 : 80, bearing: 0 });
    if (!c?.center) return;
    const at = c.center as { lng: number; lat: number };
    this.whole = { center: [at.lng, at.lat], zoom: (c.zoom ?? 9) - 0.15, bearing: 0, pitch: this.flat ? 0 : 28 };
  }

  /** Puts our route and vehicle on a freshly loaded style. */
  private dress = () => {
    const m = this.map;
    const paint = ROUTE_PAINT[this.look];
    const under = m.getStyle().layers.find((l) => l.type === "symbol")?.id;
    const line = (coordinates: LngLat[], leg: number, road: boolean) => ({ type: "Feature" as const, properties: { leg, road }, geometry: { type: "LineString" as const, coordinates } });
    m.addSource("route", { type: "geojson", data: { type: "FeatureCollection", features: this.film.paths.map((p, i) => line(p.points, i, this.o.journey.legs[i].road)) } });
    m.addSource("now", { type: "geojson", lineMetrics: true, data: { type: "FeatureCollection", features: [] } });
    const round = { "line-cap": "round" as const, "line-join": "round" as const };
    const road = ["get", "road"] as unknown as boolean;
    m.addLayer({ id: "ahead", type: "line", source: "route", filter: road, layout: round, paint: { "line-color": paint.ahead, "line-width": 3, "line-opacity": 0.75, "line-dasharray": [0.4, 2] } }, under);
    // No road was found for these: a faint straight hint, never drawn as a road.
    m.addLayer({ id: "ahead-gap", type: "line", source: "route", filter: ["!", ["get", "road"]], paint: { "line-color": paint.ahead, "line-width": 1.5, "line-opacity": 0.5, "line-dasharray": [2, 4] } }, under);
    const none = ["==", ["get", "leg"], -1] as unknown as boolean;
    for (const [id, source] of [["done", "route"], ["now", "now"]] as const) {
      const only = source === "route" ? { filter: none } : {};
      m.addLayer({ id: `${id}-glow`, type: "line", source, ...only, layout: round, paint: { "line-color": paint.glow, "line-width": 16, "line-blur": 11, "line-opacity": paint.glowOpacity } }, under);
      m.addLayer({ id: `${id}-edge`, type: "line", source, ...only, layout: round, paint: { "line-color": paint.edge, "line-width": 7.5 } }, under);
      m.addLayer({ id: `${id}-line`, type: "line", source, ...only, layout: round, paint: { "line-color": paint.line, "line-width": 4 } }, under);
    }
    this.car.night(this.look === "cinematic");
    m.addLayer(this.car);
    this.leg = -2;
    this.showRoute(this.route);
    this.draw(false);
  };

  private pins() {
    const seen: LngLat[] = [];
    let order = 0;
    this.stops.forEach((s, i) => {
      const at: LngLat = [s.at[1], s.at[0]];
      if (seen.some((p) => Math.abs(p[0] - at[0]) < 1e-5 && Math.abs(p[1] - at[1]) < 1e-5)) return;
      seen.push(at);
      if (s.kind === "temple") order++;
      new Marker({ element: this.o.marker(i, order), anchor: "bottom", offset: [0, -24] }).setLngLat(at).addTo(this.map);
    });
    for (const l of this.o.journey.legs) for (const r of l.rests) new Marker({ element: this.o.rest(r.name) }).setLngLat([r.at[1], r.at[0]]).addTo(this.map);
  }

  /** The route so far, the road being driven, and the vehicle, for this moment. */
  private draw(move = true) {
    const m = momentAt(this.film, this.stops, this.t);
    const { scene } = m;
    const parked = this.o.reduced && scene.kind === "drive";
    const leg = scene.kind === "drive" ? scene.leg! : -1;
    const next = this.film.scenes.slice(this.film.scenes.indexOf(scene)).find((s) => s.leg !== undefined)?.leg ?? this.film.paths.length;
    if (this.map.getLayer("done-line")) {
      const paint = ROUTE_PAINT[this.look];
      const key = leg < 0 ? -1000 - next : leg;
      if (key !== this.leg) {
        this.leg = key;
        const done = ["all", ["<", ["get", "leg"], next], ["get", "road"]] as unknown as boolean;
        for (const id of ["done-glow", "done-edge", "done-line"]) this.map.setFilter(id, done);
        const path = leg >= 0 && this.o.journey.legs[leg].road ? this.film.paths[leg].points : null;
        this.map.getSource<GeoJSONSource>("now")?.setData(path ? { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: path } } : { type: "FeatureCollection", features: [] });
      }
      if (leg >= 0) {
        const p = Math.min(0.9999, Math.max(0.0001, m.along));
        const upTo = (c: string) => ["step", ["line-progress"], c, p, CLEAR] as unknown as ExpressionSpecification;
        this.map.setPaintProperty("now-glow", "line-gradient", upTo(paint.glow));
        this.map.setPaintProperty("now-edge", "line-gradient", upTo(paint.edge));
        this.map.setPaintProperty("now-line", "line-gradient", upTo(paint.line));
      }
    }
    if (!parked) this.car.place(m.at, m.heading);
    if (!move) this.map.triggerRepaint();
    return m;
  }

  private announce() {
    const i = sceneAt(this.film, this.t);
    if (i === this.scene) return;
    const s = this.film.scenes[i];
    const dayChanged = this.film.scenes[this.scene]?.day !== s.day;
    this.scene = i;
    const stop = s.kind === "stop" && this.stops[s.stop].kind === "temple" ? s.stop : null;
    this.point(stop);
    this.o.onScene({ stop, day: s.day, ended: s.kind === "outro" });
    if (this.o.reduced && this.started && (dayChanged || s.kind === "outro")) this.fit(s.kind === "outro" ? undefined : s.day);
  }

  private tick = (now: number) => {
    this.frame = 0;
    if (this.dead) return;
    const dt = Math.min(64, now - this.last || 16);
    this.last = now;
    if (this.playing) this.t = Math.min(this.film.length, this.t + dt * this.speed);
    const m = this.draw();
    this.announce();
    this.o.onTime(this.t, this.film.length);
    let settled = true;
    if (!this.o.reduced) {
      const aim = cameraAt(this.film, this.stops, m, { flat: this.flat, narrow: this.narrow, whole: this.whole });
      const from = this.cam ?? aim;
      const k = 1 - Math.exp((-dt * Math.max(1, this.speed * 0.8)) / 150);
      const c: Camera = {
        center: [from.center[0] + (aim.center[0] - from.center[0]) * k, from.center[1] + (aim.center[1] - from.center[1]) * k],
        zoom: from.zoom + (aim.zoom - from.zoom) * k, bearing: turnTo(from.bearing, aim.bearing, k), pitch: from.pitch + (aim.pitch - from.pitch) * k,
      };
      this.cam = c;
      this.map.jumpTo({ center: c.center, zoom: c.zoom, bearing: c.bearing, pitch: c.pitch });
      settled = Math.abs(aim.zoom - c.zoom) < 0.003 && Math.hypot(aim.center[0] - c.center[0], aim.center[1] - c.center[1]) * 2 ** c.zoom < 0.5;
    } else this.map.triggerRepaint();
    if (this.playing && this.t >= this.film.length) this.set(false);
    if (this.playing || !settled) this.spin();
  };
  private spin() {
    if (!this.frame && !this.dead) this.frame = requestAnimationFrame(this.tick);
  }
  private set(on: boolean) {
    if (this.playing === on) return;
    this.playing = on;
    this.o.onPlaying(on);
  }
  /** Start the next move from wherever the visitor left the camera. */
  private take() {
    const c = this.map.getCenter();
    this.cam = { center: [c.lng, c.lat], zoom: this.map.getZoom(), bearing: this.map.getBearing(), pitch: this.map.getPitch() };
    this.last = 0;
  }

  play() {
    if (this.t >= this.film.length - 1) {
      this.t = 0;
      this.scene = -1;
    }
    this.map.stop();
    // The opening shot cuts to the whole country; everything after it glides.
    if (this.t === 0) this.cam = null;
    else this.take();
    this.last = 0;
    if (!this.started && this.o.reduced) this.scene = -1;
    this.started = true;
    this.set(true);
    this.spin();
  }
  pause() {
    this.set(false);
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }
  replay() {
    this.pause();
    this.t = 0;
    this.scene = -1;
    this.play();
  }
  /** Moves to a moment; the camera glides there unless the visitor is dragging the timeline quickly. */
  seek(t: number) {
    if (!this.playing) this.take();
    this.started = true;
    this.t = Math.min(this.film.length, Math.max(0, t));
    this.spin();
  }
  setSpeed(v: number) {
    this.speed = v;
  }
  setStyle(s: MapStyle) {
    if (s === this.look) return;
    this.look = s;
    this.map.setStyle(mapStyle(s, this.key), { diff: false });
  }
  setFlat(on: boolean) {
    this.flat = on;
    this.measure();
    if (!this.playing) this.map.easeTo({ pitch: on ? 0 : 50, bearing: on ? 0 : this.map.getBearing(), duration: this.o.reduced ? 0 : 700 });
  }
  showRoute(on: boolean) {
    this.route = on;
    for (const l of ["ahead", "ahead-gap", "done-glow", "done-edge", "done-line", "now-glow", "now-edge", "now-line"]) if (this.map.getLayer(l)) this.map.setLayoutProperty(l, "visibility", on ? "visible" : "none");
  }
  /** Shows one day's roads, or the whole journey, and leaves the film ready to play from there. */
  fit(day?: number) {
    const camera = this.map.cameraForBounds(this.bounds(day), { padding: this.narrow ? { top: 70, bottom: 150, left: 40, right: 40 } : { top: 110, bottom: 140, left: 80, right: 80 }, bearing: 0, maxZoom: 14 });
    if (camera) this.map.easeTo({ ...camera, pitch: this.flat || this.o.reduced ? 0 : 35, duration: this.o.reduced ? 0 : 1400 });
  }
  goToDay(day: number) {
    this.pause();
    this.started = true;
    this.t = dayStarts(this.film, this.o.journey.days.length)[day] ?? 0;
    // Just past the start, so the film opens on this day and not on the night before.
    if (day > 0) this.t += 1;
    this.scene = sceneAt(this.film, this.t);
    this.point(null);
    this.draw(false);
    this.o.onTime(this.t, this.film.length);
    this.o.onScene({ stop: null, day, ended: false });
    this.fit(day);
  }
  goToStop(stop: number) {
    this.pause();
    this.started = true;
    this.t = arrivalAt(this.film, stop) + 1;
    this.scene = sceneAt(this.film, this.t);
    this.draw(false);
    this.o.onTime(this.t, this.film.length);
    this.point(this.stops[stop].kind === "temple" ? stop : null);
    this.o.onScene({ stop: this.cardStop, day: this.stops[stop].day, ended: false });
    const [lat, lng] = this.stops[stop].at;
    this.map.easeTo({ center: [lng, lat], zoom: Math.max(this.map.getZoom(), 13.6), pitch: this.flat || this.o.reduced ? 0 : 50, duration: this.o.reduced ? 0 : 1100 });
  }
  /** Room taken by the side panel, so what matters stays in the open part of the map. */
  setPadding(p: PaddingOptions) {
    // Setting it stops any camera move, so only when something changed.
    if ((Object.keys(p) as (keyof PaddingOptions)[]).every((k) => p[k] === this.pad[k])) return;
    this.pad = p;
    this.map.setPadding(this.pad);
  }
  /** Inside the page, one finger scrolls the page; in full screen it moves the map. */
  setFull(on: boolean) {
    if (on) this.map.cooperativeGestures.disable();
    else this.map.cooperativeGestures.enable();
  }

  private point(stop: number | null) {
    this.cardStop = stop;
    this.follow();
  }
  /** Keeps the temple card beside its temple. */
  private follow = () => {
    const z = this.map.getZoom();
    this.o.el.dataset.far = String(z < 9.6);
    // Neighbouring temples are a few kilometres apart: their names only fit once the map is close.
    this.o.el.dataset.names = String(z > 12.2);
    if (this.cardStop === null) return;
    const [lat, lng] = this.stops[this.cardStop].at;
    const p = this.map.project([lng, lat]);
    this.o.card.style.setProperty("--x", `${p.x.toFixed(1)}px`);
    this.o.card.style.setProperty("--y", `${p.y.toFixed(1)}px`);
  };

  destroy() {
    this.dead = true;
    clearTimeout(this.slow);
    cancelAnimationFrame(this.frame);
    this.resizer.disconnect();
    this.map.remove();
  }
}
