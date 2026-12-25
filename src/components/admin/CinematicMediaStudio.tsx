"use client";

import Image from "next/image";
import { useEffect, useMemo, useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { ArrowDown, ArrowUp, History, ImagePlus, Loader2, Monitor, Pause, Play, RotateCcw, Smartphone, Trash2, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { SCENE_INFO, SCENE_KEYS, TONES, TONE_LABEL, isSceneKey, type SceneKey, type Tone } from "@/lib/cinematic/scenes";
import {
  CROSSFADE_MS,
  MAX_SLIDES_PER_SCENE,
  OVERLAY,
  cinematicPublishSchema,
  type CinematicConfig,
  type CinematicScene,
  type CinematicSlide,
  type FocalPoint,
} from "@/lib/cinematic/schema";
import { BUNDLED_IMAGES, DEFAULT_CINEMATIC_CONFIG } from "@/lib/cinematic/defaults";
import { isScheduled, isSlideLive, resolvePlan } from "@/lib/cinematic/resolve";
import { SceneLayerView } from "@/components/cinematic/SceneLayerView";
import { Badge, Card } from "./ui";

export interface LibraryImage {
  src: string;
  label: string;
  credit: string;
  tags: string[];
}

interface LiveState {
  version: number | null;
  config: CinematicConfig;
  publishedAt: string | null;
}

interface VersionRow {
  version: number;
  note: string;
  restored_from: number | null;
  created_at: string;
  author: string | null;
}

interface Issue {
  scene: SceneKey | null;
  slide: number | null;
  field: string;
  message: string;
}

type Status =
  | { kind: "idle" }
  | { kind: "busy"; text: string }
  | { kind: "ok"; text: string }
  | { kind: "error"; text: string; issues?: Issue[]; stale?: boolean };

type PickTarget = "add" | "src" | "mobileSrc";

class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly details: unknown,
  ) {
    super(message);
  }
}

async function api<T>(url: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(url, {
    method: init.method ?? "GET",
    headers: init.body === undefined ? undefined : { "content-type": "application/json" },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(json?.error?.message ?? `Request failed (${res.status})`, res.status, json?.error?.details);
  return json.data as T;
}

/** Map a validation path (["scenes","hero","slides",0,"rightsConfirmed"] or "config.scenes.hero…") to the editor. */
function toIssue(path: readonly PropertyKey[], message: string): Issue {
  const parts = path.map(String);
  const i = parts.indexOf("scenes");
  const scene = i >= 0 && isSceneKey(parts[i + 1]) ? (parts[i + 1] as SceneKey) : null;
  const j = parts.indexOf("slides");
  const slide = j >= 0 && /^\d+$/.test(parts[j + 1] ?? "") ? Number(parts[j + 1]) : null;
  const field = j >= 0 ? parts.slice(j + 2).join(".") : i >= 0 ? parts.slice(i + 2).join(".") : parts.join(".");
  return { scene, slide, field, message };
}

const DATE_TIME = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
const formatWhen = (iso: string) => DATE_TIME.format(Date.parse(iso));
const fileName = (src: string) => decodeURIComponent(src.split("/").pop() ?? src);
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const bundledInfo = (src: string) => BUNDLED_IMAGES.find((b) => b.src === src);

function slideId(src: string, taken: readonly CinematicSlide[]): string {
  const stem =
    fileName(src)
      .replace(/\.[a-z0-9]+$/i, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "image";
  const base = stem.length >= 2 ? stem : `image-${stem}`;
  let id = base;
  for (let n = 2; taken.some((s) => s.id === id); n++) id = `${base}-${n}`;
  return id;
}

function newSlide(src: string, taken: readonly CinematicSlide[]): CinematicSlide {
  const known = bundledInfo(src);
  return {
    id: slideId(src, taken),
    src,
    mobileSrc: null,
    focal: { x: 50, y: 50 },
    mobileFocal: null,
    zoom: 1.06,
    // A file narrower than a laptop screen looks soft: start it softly blurred.
    blur: known && known.width < 1200 ? 7 : 0,
    caption_en: "",
    caption_ta: "",
    credit: "",
    active: true,
    rightsConfirmed: false,
    campaign: "",
    startsOn: null,
    endsOn: null,
  };
}

export function CinematicMediaStudio({
  initial,
  versions: initialVersions,
  library,
  today,
}: {
  initial: LiveState;
  versions: VersionRow[];
  library: LibraryImage[];
  /** Today in India (YYYY-MM-DD), from the server. */
  today: string;
}) {
  const [draft, setDraft] = useState<CinematicConfig>(initial.config);
  const [savedJson, setSavedJson] = useState(() => JSON.stringify(initial.config));
  const [live, setLive] = useState({ version: initial.version, publishedAt: initial.publishedAt });
  const [versions, setVersions] = useState(initialVersions);
  const [sceneKey, setSceneKey] = useState<SceneKey>("hero");
  const [selected, setSelected] = useState<string | null>(initial.config.scenes.hero.slides[0]?.id ?? null);
  const [picker, setPicker] = useState<PickTarget | null>(null);
  const [previewDate, setPreviewDate] = useState(today);
  const [playing, setPlaying] = useState(false);
  const [tick, setTick] = useState(0);
  const [note, setNote] = useState("");
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [openedFrom, setOpenedFrom] = useState<string | null>(null);

  const dirty = useMemo(() => JSON.stringify(draft) !== savedJson, [draft, savedJson]);
  const issues = useMemo<Issue[]>(() => {
    const r = cinematicPublishSchema.safeParse(draft);
    return r.success ? [] : r.error.issues.map((i) => toIssue(i.path, i.message));
  }, [draft]);
  const plan = useMemo(() => resolvePlan(draft, previewDate || today), [draft, previewDate, today]);

  const scene = draft.scenes[sceneKey];
  const slide = scene.slides.find((s) => s.id === selected) ?? null;
  const slideIndex = slide ? scene.slides.indexOf(slide) : -1;
  const onAir = plan[sceneKey].slides;
  const busy = status.kind === "busy";

  // Leaving with unpublished work asks first.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // "Play" walks through what is on air for the preview date, at the scene's pace.
  useEffect(() => {
    if (!playing) return;
    const every = Math.max(scene.rotateSeconds || 4, 2) * 1000 + scene.crossfadeMs;
    const t = window.setInterval(() => setTick((n) => n + 1), every);
    return () => window.clearInterval(t);
  }, [playing, scene.rotateSeconds, scene.crossfadeMs]);

  const shownId = playing ? (onAir.length ? onAir[tick % onAir.length].id : null) : (slide?.id ?? onAir[0]?.id ?? null);

  // ---- editing -------------------------------------------------------------

  const setScene = (key: SceneKey, fn: (s: CinematicScene) => CinematicScene) =>
    setDraft((d) => ({ ...d, scenes: { ...d.scenes, [key]: fn(d.scenes[key]) } }));
  const patchScene = (patch: Partial<CinematicScene>) => setScene(sceneKey, (s) => ({ ...s, ...patch }));
  const patchSlide = (id: string, patch: Partial<CinematicSlide>) =>
    setScene(sceneKey, (s) => ({ ...s, slides: s.slides.map((x) => (x.id === id ? { ...x, ...patch } : x)) }));

  const moveSlide = (id: string, by: -1 | 1) =>
    setScene(sceneKey, (s) => {
      const i = s.slides.findIndex((x) => x.id === id);
      const j = i + by;
      if (i < 0 || j < 0 || j >= s.slides.length) return s;
      const slides = [...s.slides];
      [slides[i], slides[j]] = [slides[j], slides[i]];
      return { ...s, slides };
    });

  const removeSlide = (id: string) => {
    if (!window.confirm("Remove this photograph from the scene? (The file stays in the library.)")) return;
    const rest = scene.slides.filter((x) => x.id !== id);
    setScene(sceneKey, (s) => ({ ...s, slides: s.slides.filter((x) => x.id !== id) }));
    setSelected(rest[0]?.id ?? null);
  };

  const pick = (src: string) => {
    if (picker === "add") {
      const created = newSlide(src, scene.slides);
      setScene(sceneKey, (s) => ({ ...s, slides: [...s.slides, created] }));
      setSelected(created.id);
    } else if (slide && picker === "src") {
      // A different photograph needs its own rights confirmation.
      patchSlide(slide.id, { src, rightsConfirmed: false });
    } else if (slide && picker === "mobileSrc") {
      patchSlide(slide.id, { mobileSrc: src, rightsConfirmed: false });
    }
    setPicker(null);
  };

  const chooseScene = (key: SceneKey) => {
    setSceneKey(key);
    setSelected(draft.scenes[key].slides[0]?.id ?? null);
    setPicker(null);
    setPlaying(false);
  };

  const goToIssue = (issue: Issue) => {
    if (!issue.scene) return;
    const target = draft.scenes[issue.scene].slides[issue.slide ?? -1];
    setSceneKey(issue.scene);
    setSelected(target?.id ?? draft.scenes[issue.scene].slides[0]?.id ?? null);
    setPicker(null);
    setPlaying(false);
  };

  const replaceDraft = (config: CinematicConfig) => {
    setDraft(config);
    setSelected((cur) => (config.scenes[sceneKey].slides.some((s) => s.id === cur) ? cur : (config.scenes[sceneKey].slides[0]?.id ?? null)));
    setPicker(null);
  };

  // ---- server --------------------------------------------------------------

  const fail = (e: unknown) => {
    if (e instanceof ApiError) {
      const list = Array.isArray(e.details)
        ? (e.details as { path?: unknown; message?: unknown }[])
            .filter((d) => typeof d?.message === "string")
            .map((d) => toIssue(String(d.path ?? "").split("."), String(d.message)))
        : undefined;
      setStatus({ kind: "error", text: e.message, issues: list, stale: e.status === 409 });
    } else {
      setStatus({ kind: "error", text: e instanceof Error ? e.message : String(e) });
    }
  };

  const syncFromServer = async (message?: string) => {
    const data = await api<{ live: LiveState; versions: VersionRow[] }>("/api/v1/admin/cinematic");
    replaceDraft(data.live.config);
    setSavedJson(JSON.stringify(data.live.config));
    setLive({ version: data.live.version, publishedAt: data.live.publishedAt });
    setVersions(data.versions);
    setOpenedFrom(null);
    setStatus(message ? { kind: "ok", text: message } : { kind: "idle" });
  };

  const publish = async () => {
    setStatus({ kind: "busy", text: "Publishing…" });
    try {
      const r = await api<{ version: number }>("/api/v1/admin/cinematic", { method: "PUT", body: { baseVersion: live.version, note: note.trim(), config: draft } });
      setNote("");
      await syncFromServer(`Version ${r.version} is live. Open pages pick it up within a minute.`);
    } catch (e) {
      fail(e);
    }
  };

  const reloadLive = async () => {
    if (dirty && !window.confirm("Load the live configuration? Your unpublished changes will be discarded.")) return;
    setStatus({ kind: "busy", text: "Loading the live configuration…" });
    try {
      await syncFromServer("Loaded the live configuration.");
    } catch (e) {
      fail(e);
    }
  };

  const openVersion = async (version: number) => {
    if (dirty && !window.confirm(`Open version ${version} in the editor? Your unpublished changes will be discarded.`)) return;
    setStatus({ kind: "busy", text: `Opening version ${version}…` });
    try {
      const r = await api<{ version: number; config: CinematicConfig }>(`/api/v1/admin/cinematic?version=${version}`);
      replaceDraft(r.config);
      setOpenedFrom(`version ${version}`);
      setStatus({ kind: "ok", text: `Version ${version} is open in the editor. Nothing changes on the site until you publish.` });
    } catch (e) {
      fail(e);
    }
  };

  const restore = async (version: number) => {
    const extra = dirty ? " Your unpublished changes will be discarded." : "";
    if (!window.confirm(`Make version ${version} live again? It is published as a new version, so this can be undone the same way.${extra}`)) return;
    setStatus({ kind: "busy", text: `Restoring version ${version}…` });
    try {
      const r = await api<{ version: number }>("/api/v1/admin/cinematic/restore", { method: "POST", body: { version, baseVersion: live.version } });
      await syncFromServer(`Version ${version} is live again (published as version ${r.version}).`);
    } catch (e) {
      fail(e);
    }
  };

  const loadDefaults = () => {
    if (dirty && !window.confirm("Replace your unpublished changes with the built-in configuration?")) return;
    replaceDraft(DEFAULT_CINEMATIC_CONFIG);
    setOpenedFrom("the built-in configuration");
    setStatus({ kind: "ok", text: "The built-in configuration is open in the editor. Confirm image rights, then publish." });
  };

  const discard = () => {
    if (!window.confirm("Discard all unpublished changes?")) return;
    replaceDraft(JSON.parse(savedJson) as CinematicConfig);
    setOpenedFrom(null);
    setStatus({ kind: "idle" });
  };

  // ---- view ----------------------------------------------------------------

  const issuesFor = (key: SceneKey) => issues.filter((i) => i.scene === key);
  const slideIssues = slide ? issues.filter((i) => i.scene === sceneKey && i.slide === slideIndex) : [];

  return (
    <div className="space-y-6">
      <div className="grid gap-6 xl:grid-cols-[230px_minmax(0,1fr)]">
        {/* Scenes */}
        <nav aria-label="Scenes" className="adm-card h-fit p-2">
          <p className="adm-label px-3 pt-2">Scenes</p>
          <ul className="mt-1 space-y-0.5">
            {SCENE_KEYS.map((key) => {
              const s = draft.scenes[key];
              const onAirCount = plan[key].slides.length;
              const problems = issuesFor(key).length;
              return (
                <li key={key}>
                  <button
                    type="button"
                    onClick={() => chooseScene(key)}
                    aria-current={key === sceneKey ? "true" : undefined}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors",
                      key === sceneKey ? "bg-forest text-ivory" : "hover:bg-cream",
                    )}
                  >
                    <ToneSwatch tone={s.tone} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{SCENE_INFO[key].label}</span>
                      <span className={cn("block text-[0.7rem]", key === sceneKey ? "text-ivory/70" : "text-stone")}>
                        {s.slides.length ? `${onAirCount} of ${s.slides.length} on air` : "Atmosphere only"}
                      </span>
                    </span>
                    {problems > 0 && (
                      <span className="rounded-full bg-red-600 px-1.5 text-[0.65rem] font-bold text-white" title={`${problems} to fix`}>
                        {problems}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="min-w-0 space-y-6">
          {/* Preview */}
          <Card
            title={
              <span>
                Preview · {SCENE_INFO[sceneKey].label}
                {openedFrom && <span className="ml-2 font-normal tracking-normal normal-case text-stone">(editing a copy of {openedFrom})</span>}
              </span>
            }
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-2 text-xs text-stone">
                  As on
                  <input type="date" className="adm-input !min-h-0 !w-auto py-1 text-xs" value={previewDate} onChange={(e) => setPreviewDate(e.target.value || today)} />
                </label>
                <button
                  type="button"
                  className="adm-btn adm-btn-secondary !min-h-0 py-1.5 text-xs"
                  onClick={() => setPlaying((p) => !p)}
                  disabled={onAir.length < 2}
                  aria-pressed={playing}
                  title={onAir.length < 2 ? "Needs two photographs on air" : undefined}
                >
                  {playing ? <Pause size={13} /> : <Play size={13} />} {playing ? "Stop" : "Play transitions"}
                </button>
              </div>
            }
          >
            <p className="mb-4 text-sm text-stone">{SCENE_INFO[sceneKey].brief}</p>
            <div className="flex flex-wrap items-start gap-5">
              <figure className="min-w-[280px] flex-1">
                <PreviewFrame form="desktop" scene={scene} shownId={shownId} sceneKey={sceneKey} />
                <figcaption className="mt-2 flex items-center gap-1.5 text-xs text-stone">
                  <Monitor size={13} /> Desktop and tablet
                </figcaption>
              </figure>
              <figure className="w-[170px] shrink-0">
                <PreviewFrame form="mobile" scene={scene} shownId={shownId} sceneKey={sceneKey} />
                <figcaption className="mt-2 flex items-center gap-1.5 text-xs text-stone">
                  <Smartphone size={13} /> Phone
                </figcaption>
              </figure>
            </div>
            {scene.slides.length > 0 && onAir.length === 0 && (
              <p className="mt-4 text-sm text-[#7d6233]">Nothing is on air on {previewDate}: visitors see the {scene.tone} atmosphere alone.</p>
            )}
          </Card>

          <div className="grid gap-6 2xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <div className="space-y-6">
              {/* Photographs in this scene */}
              <Card
                title={`Photographs (${scene.slides.length}/${MAX_SLIDES_PER_SCENE})`}
                actions={
                  <button
                    type="button"
                    className="adm-btn adm-btn-primary !min-h-0 py-1.5 text-xs"
                    onClick={() => setPicker(picker === "add" ? null : "add")}
                    disabled={scene.slides.length >= MAX_SLIDES_PER_SCENE}
                  >
                    <ImagePlus size={14} /> Add
                  </button>
                }
              >
                {picker === "add" && <ImagePicker title="Add a photograph to this scene" library={library} onPick={pick} onClose={() => setPicker(null)} />}
                {scene.slides.length === 0 ? (
                  <p className="text-sm text-stone">No photographs: this scene shows its painted atmosphere. Add one, or keep it that way until a suitable photograph exists.</p>
                ) : (
                  <ol className="space-y-2">
                    {scene.slides.map((s, i) => (
                      <li key={s.id}>
                        <div
                          className={cn(
                            "flex items-center gap-3 rounded-lg border p-2 transition-colors",
                            s.id === selected ? "border-forest bg-forest/5" : "border-mist hover:border-stone/40",
                          )}
                        >
                          <button type="button" onClick={() => setSelected(s.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-current={s.id === selected ? "true" : undefined}>
                            <span className="relative block h-12 w-16 shrink-0 overflow-hidden rounded-md bg-cream">
                              <Image src={s.src} alt="" fill sizes="64px" className="object-cover" />
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-semibold">{s.caption_en || fileName(s.src)}</span>
                              <span className="mt-1 flex flex-wrap gap-1">
                                <SlideBadges slide={s} onAir={onAir.some((x) => x.id === s.id)} date={previewDate} />
                              </span>
                            </span>
                          </button>
                          <div className="flex shrink-0 flex-col">
                            <button type="button" className="rounded p-1 text-stone hover:bg-cream disabled:opacity-30" onClick={() => moveSlide(s.id, -1)} disabled={i === 0} aria-label="Move up">
                              <ArrowUp size={14} />
                            </button>
                            <button type="button" className="rounded p-1 text-stone hover:bg-cream disabled:opacity-30" onClick={() => moveSlide(s.id, 1)} disabled={i === scene.slides.length - 1} aria-label="Move down">
                              <ArrowDown size={14} />
                            </button>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
                {scene.slides.length > 1 && <p className="mt-3 text-xs text-stone">The first photograph on air opens the scene; with a hold time set, the others follow in this order.</p>}
              </Card>

              {/* Scene settings */}
              <Card title="Scene settings">
                <div className="space-y-5">
                  <label className="block">
                    <span className="adm-label">Atmosphere</span>
                    <select className="adm-input" value={scene.tone} onChange={(e) => patchScene({ tone: e.target.value as Tone })}>
                      {TONES.map((t) => (
                        <option key={t} value={t}>
                          {TONE_LABEL[t]}
                        </option>
                      ))}
                    </select>
                    <span className="mt-1 block text-xs text-stone">Painted under every photograph, and shown alone if a photograph is missing or fails to load.</span>
                  </label>
                  <Range
                    label="Readability scrim"
                    value={scene.overlay}
                    min={OVERLAY.min}
                    max={OVERLAY.max}
                    step={0.01}
                    display={`${Math.round(scene.overlay * 100)}%`}
                    hint="How strongly the forest-green shade darkens the photograph so text stays readable. 50% is the lowest allowed."
                    onChange={(v) => patchScene({ overlay: v })}
                  />
                  <Range
                    label="Crossfade"
                    value={scene.crossfadeMs}
                    min={CROSSFADE_MS.min}
                    max={CROSSFADE_MS.max}
                    step={50}
                    display={`${(scene.crossfadeMs / 1000).toFixed(2)} s`}
                    hint="How long this scene takes to dissolve in. 0.8–1.4 s feels cinematic; visitors who ask for reduced motion get a short fade."
                    onChange={(v) => patchScene({ crossfadeMs: Math.round(v) })}
                  />
                  <label className="block">
                    <span className="adm-label">Hold each photograph (seconds)</span>
                    <input
                      type="number"
                      className="adm-input"
                      min={0}
                      max={60}
                      value={scene.rotateSeconds}
                      onChange={(e) => patchScene({ rotateSeconds: clamp(Math.round(Number(e.target.value) || 0), 0, 60) })}
                    />
                    <span className="mt-1 block text-xs text-stone">0 keeps the first photograph on air. Rotation needs two or more, runs only on capable devices, and visitors can pause it.</span>
                  </label>
                  <label className="flex items-start gap-2 text-sm">
                    <input type="checkbox" className="mt-1 accent-emerald" checked={scene.kenBurns} onChange={(e) => patchScene({ kenBurns: e.target.checked })} />
                    <span>
                      Slow drift (Ken Burns)
                      <span className="block text-xs text-stone">Desktop only. Off for visitors who prefer reduced motion or pause it.</span>
                    </span>
                  </label>
                </div>
              </Card>
            </div>

            {/* Selected photograph */}
            <div className="min-w-0">
              {slide ? (
                <Card
                  title="Selected photograph"
                  actions={
                    <button type="button" className="adm-btn adm-btn-danger !min-h-0 py-1.5 text-xs" onClick={() => removeSlide(slide.id)}>
                      <Trash2 size={13} /> Remove
                    </button>
                  }
                >
                  <SlideEditor
                    key={`${sceneKey}:${slide.id}`}
                    slide={slide}
                    issues={slideIssues}
                    picker={picker}
                    setPicker={setPicker}
                    library={library}
                    onPick={pick}
                    onChange={(patch) => patchSlide(slide.id, patch)}
                  />
                </Card>
              ) : (
                <Card title="Selected photograph">
                  <p className="text-sm text-stone">Select a photograph to set its focal points, zoom, captions, rights and dates.</p>
                </Card>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* History */}
      <Card
        title={
          <span className="inline-flex items-center gap-2">
            <History size={14} /> Versions
          </span>
        }
        actions={
          <button type="button" className="adm-btn adm-btn-secondary !min-h-0 py-1.5 text-xs" onClick={loadDefaults}>
            <RotateCcw size={13} /> Open the built-in configuration
          </button>
        }
      >
        {versions.length === 0 ? (
          <p className="text-sm text-stone">Nothing published yet: the site is showing the built-in configuration. Publishing from here records the first version.</p>
        ) : (
          <ol className="divide-y divide-mist">
            {versions.map((v) => (
              <li key={v.version} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 text-sm">
                <span className="font-mono text-xs text-stone">v{v.version}</span>
                {v.version === live.version && <Badge tone="green">Live</Badge>}
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{v.note || (v.restored_from ? `Restored version ${v.restored_from}` : "No note")}</span>
                  <span className="block text-xs text-stone">
                    {formatWhen(v.created_at)}
                    {v.author ? ` · ${v.author}` : ""}
                  </span>
                </span>
                <span className="flex gap-2">
                  <button type="button" className="adm-btn adm-btn-secondary !min-h-0 py-1 text-xs" onClick={() => openVersion(v.version)} disabled={busy}>
                    Open in editor
                  </button>
                  {v.version !== live.version && (
                    <button type="button" className="adm-btn adm-btn-secondary !min-h-0 py-1 text-xs" onClick={() => restore(v.version)} disabled={busy}>
                      Make live again
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ol>
        )}
      </Card>

      {/* Publish bar */}
      <div className="sticky bottom-0 z-20 -mx-4 border-t border-mist bg-white/95 px-4 sm:-mx-5 sm:px-5 py-3 shadow-[0_-8px_24px_rgb(0_0_0_/_0.06)] backdrop-blur md:-mx-8 md:px-8">
        {issues.length > 0 && (
          <details className="mb-2 text-sm">
            <summary className="cursor-pointer font-semibold text-red-700">
              {issues.length} {issues.length === 1 ? "thing" : "things"} to fix before publishing
            </summary>
            <ul className="mt-2 max-h-44 space-y-1 overflow-auto">
              {issues.map((issue, i) => (
                <li key={i}>
                  <button type="button" className="text-left text-red-800 underline-offset-2 hover:underline" onClick={() => goToIssue(issue)}>
                    {issue.scene ? `${SCENE_INFO[issue.scene].label}: ` : ""}
                    {issue.message}
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm">
            {dirty ? (
              <strong className="text-[#7d6233]">Unpublished changes</strong>
            ) : (
              <span className="text-stone">
                Live: {live.version ? `version ${live.version}` : "built-in configuration"}
                {live.publishedAt ? ` · ${formatWhen(live.publishedAt)}` : ""}
              </span>
            )}
          </span>
          <input
            className="adm-input !w-auto min-w-[14rem] flex-1"
            placeholder="What changed? (kept in the history)"
            maxLength={200}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            aria-label="Version note"
          />
          {dirty && (
            <button type="button" className="adm-btn adm-btn-secondary" onClick={discard} disabled={busy}>
              Discard
            </button>
          )}
          <button type="button" className="adm-btn adm-btn-primary" onClick={publish} disabled={!dirty || busy || issues.length > 0}>
            {busy && <Loader2 size={14} className="animate-spin" />} Publish
          </button>
        </div>
        <StatusLine status={status} onReload={reloadLive} onIssue={goToIssue} />
      </div>
    </div>
  );
}

// ---- pieces ----------------------------------------------------------------

function StatusLine({ status, onReload, onIssue }: { status: Status; onReload: () => void; onIssue: (i: Issue) => void }) {
  if (status.kind === "idle") return null;
  if (status.kind === "busy")
    return (
      <p role="status" className="mt-2 text-sm text-stone">
        {status.text}
      </p>
    );
  if (status.kind === "ok")
    return (
      <p role="status" className="mt-2 text-sm text-emerald">
        {status.text}
      </p>
    );
  return (
    <div role="alert" className="mt-2 text-sm text-red-700">
      <p>
        {status.text}
        {status.stale && (
          <button type="button" className="ml-2 font-semibold underline" onClick={onReload}>
            Load the live version
          </button>
        )}
      </p>
      {status.issues && status.issues.length > 1 && (
        <ul className="mt-1 list-disc pl-5">
          {status.issues.map((i, n) => (
            <li key={n}>
              <button type="button" className="text-left hover:underline" onClick={() => onIssue(i)}>
                {i.message}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const SWATCH: Record<Tone, string> = {
  forest: "linear-gradient(135deg,#1f5747,#061a16)",
  dawn: "linear-gradient(135deg,#ecb874,#143a31)",
  stone: "linear-gradient(135deg,#b27a52,#1f2a24)",
  lamp: "linear-gradient(135deg,#f3c47a,#2a160a)",
  river: "linear-gradient(135deg,#76bab0,#0d3134)",
  night: "linear-gradient(135deg,#5c70ac,#050f10)",
};

function ToneSwatch({ tone }: { tone: Tone }) {
  return <span aria-hidden className="size-5 shrink-0 rounded-full ring-1 ring-black/10" style={{ background: SWATCH[tone] }} />;
}

function SlideBadges({ slide, onAir, date }: { slide: CinematicSlide; onAir: boolean; date: string }) {
  const out: ReactNode[] = [];
  if (!slide.active) out.push(<Badge key="off">Off</Badge>);
  else if (onAir) out.push(<Badge key="air" tone="green">On air</Badge>);
  else if (isSlideLive(slide, date)) out.push(<Badge key="held" tone="gold">Held by campaign</Badge>);
  else if (slide.startsOn && date < slide.startsOn) out.push(<Badge key="soon" tone="blue">From {slide.startsOn}</Badge>);
  else out.push(<Badge key="ended">Ended</Badge>);
  if (isScheduled(slide)) out.push(<Badge key="camp" tone="blue">{slide.campaign || "Campaign"}</Badge>);
  if (slide.mobileSrc) out.push(<Badge key="mob">Phone image</Badge>);
  if (slide.active && !slide.rightsConfirmed) out.push(<Badge key="rights" tone="red">Rights needed</Badge>);
  return <>{out}</>;
}

function PreviewFrame({ form, scene, shownId, sceneKey }: { form: "desktop" | "mobile"; scene: CinematicScene; shownId: string | null; sceneKey: SceneKey }) {
  const shown = scene.slides.find((s) => s.id === shownId) ?? null;
  const fade = { transition: `opacity ${scene.crossfadeMs}ms cubic-bezier(0.22, 0.61, 0.36, 1)` };
  const isHero = sceneKey === "hero";
  return (
    <div className={cn("relative isolate overflow-hidden rounded-xl bg-[#061a16] shadow-md", form === "desktop" ? "aspect-video" : "aspect-[9/19]")}>
      <SceneLayerView slide={null} tone={scene.tone} overlay={scene.overlay} kenBurns={false} force={form} />
      {scene.slides.map((s) => (
        <div key={s.id} className="absolute inset-0" style={{ ...fade, opacity: s.id === shownId ? 1 : 0 }} aria-hidden>
          <SceneLayerView slide={s} tone={scene.tone} overlay={scene.overlay} kenBurns={false} force={form} />
        </div>
      ))}
      {/* Sample type, to judge readability. */}
      <div className={cn("absolute inset-x-0 bottom-0 text-ivory", form === "desktop" ? "p-[5%]" : "p-3")}>
        <p className={cn("font-sans font-bold tracking-[0.2em] uppercase text-[#edca89]", form === "desktop" ? "text-[0.6rem]" : "text-[0.45rem]")}>{SCENE_INFO[sceneKey].label}</p>
        <p
          className={cn("mt-1 font-display leading-[0.98] font-bold", form === "desktop" ? "text-[clamp(1.4rem,3.2vw,2.6rem)]" : "text-[1.05rem]")}
          style={{ textShadow: "0 2px 24px rgb(0 0 0 / .35)" } as CSSProperties}
        >
          {isHero ? "Where heritage meets serenity." : "A heading over this scene"}
        </p>
        <p className={cn("mt-2 max-w-md text-ivory/85", form === "desktop" ? "text-xs" : "text-[0.55rem]")}>Body text sits here too: it must stay easy to read over the photograph.</p>
      </div>
      {shown?.caption_en && form === "desktop" && <p className="absolute right-3 bottom-2 text-[0.55rem] text-ivory/80">{shown.caption_en}</p>}
    </div>
  );
}

function Range({
  label,
  value,
  min,
  max,
  step,
  display,
  hint,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  hint?: string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block">
      <span className="adm-label flex justify-between">
        <span>{label}</span>
        <span className="font-mono tracking-normal normal-case">{display}</span>
      </span>
      <input type="range" className="w-full accent-emerald" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      {hint && <span className="mt-1 block text-xs text-stone">{hint}</span>}
    </label>
  );
}

function SlideEditor({
  slide,
  issues,
  picker,
  setPicker,
  library,
  onPick,
  onChange,
}: {
  slide: CinematicSlide;
  issues: Issue[];
  picker: PickTarget | null;
  setPicker: (p: PickTarget | null) => void;
  library: LibraryImage[];
  onPick: (src: string) => void;
  onChange: (patch: Partial<CinematicSlide>) => void;
}) {
  const known = bundledInfo(slide.src);
  const knownMobile = slide.mobileSrc ? bundledInfo(slide.mobileSrc) : undefined;
  const soft = known && known.width < 1600 && slide.blur < 6;
  return (
    <div className="space-y-6">
      {issues.length > 0 && (
        <ul role="alert" className="space-y-1 rounded-lg bg-red-50 p-3 text-sm text-red-800">
          {issues.map((i, n) => (
            <li key={n}>{i.message}</li>
          ))}
        </ul>
      )}

      <section className="grid gap-5 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div>
          <FocalPicker label="Desktop image · focal point" src={slide.src} value={slide.focal} onChange={(focal) => onChange({ focal })} />
          <p className="mt-2 truncate text-xs text-stone" title={slide.src}>
            {fileName(slide.src)}
            {known ? ` · ${known.width}×${known.height}` : ""}
          </p>
          {known?.note && <p className="mt-1 text-xs text-[#7d6233]">{known.note}</p>}
          {soft && <p className="mt-1 text-xs text-[#7d6233]">This file is narrower than most laptop screens and will look soft. Add 6 px of blur or more, or use a larger photograph.</p>}
          <button type="button" className="adm-btn adm-btn-secondary mt-3 !min-h-0 py-1.5 text-xs" onClick={() => setPicker(picker === "src" ? null : "src")}>
            Change image
          </button>
          {picker === "src" && <ImagePicker title="Choose the desktop image" library={library} onPick={onPick} onClose={() => setPicker(null)} />}
        </div>
        <div>
          {slide.mobileSrc ? (
            <FocalPicker
              label="Phone image · focal point"
              src={slide.mobileSrc}
              value={slide.mobileFocal ?? slide.focal}
              onChange={(mobileFocal) => onChange({ mobileFocal })}
            />
          ) : (
            <FocalPicker
              label="Phone focal point (same image)"
              src={slide.src}
              value={slide.mobileFocal ?? slide.focal}
              onChange={(mobileFocal) => onChange({ mobileFocal })}
            />
          )}
          {slide.mobileSrc && (
            <p className="mt-2 truncate text-xs text-stone" title={slide.mobileSrc}>
              {fileName(slide.mobileSrc)}
              {knownMobile ? ` · ${knownMobile.width}×${knownMobile.height}` : ""}
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="adm-btn adm-btn-secondary !min-h-0 py-1.5 text-xs" onClick={() => setPicker(picker === "mobileSrc" ? null : "mobileSrc")}>
              {slide.mobileSrc ? "Change phone image" : "Use a different image on phones"}
            </button>
            {slide.mobileSrc && (
              <button type="button" className="adm-btn adm-btn-secondary !min-h-0 py-1.5 text-xs" onClick={() => onChange({ mobileSrc: null })}>
                Use the desktop image
              </button>
            )}
            {slide.mobileFocal && (
              <button type="button" className="adm-btn adm-btn-secondary !min-h-0 py-1.5 text-xs" onClick={() => onChange({ mobileFocal: null })}>
                Same focal point as desktop
              </button>
            )}
          </div>
          {picker === "mobileSrc" && <ImagePicker title="Choose the phone image (portrait works best)" library={library} onPick={onPick} onClose={() => setPicker(null)} />}
        </div>
      </section>

      <section className="grid gap-5 sm:grid-cols-2">
        <Range
          label="Zoom"
          value={slide.zoom}
          min={1}
          max={1.8}
          step={0.01}
          display={`${Math.round(slide.zoom * 100)}%`}
          hint="Crops in around the focal point."
          onChange={(zoom) => onChange({ zoom })}
        />
        <Range
          label="Blur"
          value={slide.blur}
          min={0}
          max={16}
          step={1}
          display={`${slide.blur} px`}
          hint="6 px or more also loads a lighter file."
          onChange={(blur) => onChange({ blur })}
        />
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="adm-label">Caption (English)</span>
          <input className="adm-input" maxLength={120} value={slide.caption_en} onChange={(e) => onChange({ caption_en: e.target.value })} placeholder="e.g. Courtyard at dawn" />
        </label>
        <label className="block">
          <span className="adm-label">Caption (Tamil)</span>
          <input className="adm-input" lang="ta" maxLength={160} value={slide.caption_ta} onChange={(e) => onChange({ caption_ta: e.target.value })} />
        </label>
        <label className="block sm:col-span-2">
          <span className="adm-label">Credit</span>
          <input className="adm-input" maxLength={120} value={slide.credit} onChange={(e) => onChange({ credit: e.target.value })} placeholder="Photographer or source" />
          <span className="mt-1 block text-xs text-stone">Captions and credits appear in the corner of the screen while the photograph is on air.</span>
        </label>
      </section>

      <section className="space-y-3 rounded-lg border border-mist p-4">
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1 accent-emerald" checked={slide.active} onChange={(e) => onChange({ active: e.target.checked })} />
          <span>
            <strong>Switched on</strong>
            <span className="block text-xs text-stone">Off keeps the photograph here without showing it.</span>
          </span>
        </label>
        <label className={cn("flex items-start gap-2 rounded-md p-2 text-sm", slide.active && !slide.rightsConfirmed && "bg-red-50")}>
          <input type="checkbox" className="mt-1 accent-emerald" checked={slide.rightsConfirmed} onChange={(e) => onChange({ rightsConfirmed: e.target.checked })} />
          <span>
            <strong>I confirm the property owns this photograph or is licensed to use it on the website</strong>
            <span className="block text-xs text-stone">Required before it can go live. Changing the image clears this.</span>
          </span>
        </label>
      </section>

      <section>
        <p className="adm-label">Campaign (optional)</p>
        <p className="mb-3 text-xs text-stone">
          With dates, this photograph replaces the scene’s regular photographs from the first day to the last (India time), for example during a
          festival season. Without dates it is a regular photograph.
        </p>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block">
            <span className="adm-label">Name</span>
            <input className="adm-input" maxLength={80} value={slide.campaign} onChange={(e) => onChange({ campaign: e.target.value })} placeholder="e.g. Vaikunta Ekadasi" />
          </label>
          <label className="block">
            <span className="adm-label">First day</span>
            <input type="date" className="adm-input" value={slide.startsOn ?? ""} onChange={(e) => onChange({ startsOn: e.target.value || null })} />
          </label>
          <label className="block">
            <span className="adm-label">Last day</span>
            <input type="date" className="adm-input" value={slide.endsOn ?? ""} min={slide.startsOn ?? undefined} onChange={(e) => onChange({ endsOn: e.target.value || null })} />
          </label>
        </div>
      </section>
    </div>
  );
}

function FocalPicker({ label, src, value, onChange }: { label: string; src: string; value: FocalPoint; onChange: (p: FocalPoint) => void }) {
  const place = (e: MouseEvent<HTMLButtonElement>) => {
    if (e.detail === 0) return; // keyboard activation: use the sliders
    const r = e.currentTarget.getBoundingClientRect();
    onChange({
      x: Math.round(clamp(((e.clientX - r.left) / r.width) * 100, 0, 100)),
      y: Math.round(clamp(((e.clientY - r.top) / r.height) * 100, 0, 100)),
    });
  };
  return (
    <div>
      <p className="adm-label">{label}</p>
      <button type="button" onClick={place} className="relative block w-full cursor-crosshair overflow-hidden rounded-lg bg-cream" aria-label={`${label}: click the part of the photograph that must stay in view`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- natural aspect ratio needed so a click maps to image coordinates */}
        <img src={src} alt="" className="block h-auto max-h-80 w-full object-contain" draggable={false} />
        <span
          aria-hidden
          className="pointer-events-none absolute size-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_2px_rgb(0_0_0_/_0.55)]"
          style={{ left: `${value.x}%`, top: `${value.y}%` }}
        />
      </button>
      <div className="mt-2 grid grid-cols-2 gap-3">
        <label className="block text-xs text-stone">
          Across {value.x}%
          <input type="range" className="w-full accent-emerald" min={0} max={100} value={value.x} onChange={(e) => onChange({ ...value, x: Number(e.target.value) })} />
        </label>
        <label className="block text-xs text-stone">
          Down {value.y}%
          <input type="range" className="w-full accent-emerald" min={0} max={100} value={value.y} onChange={(e) => onChange({ ...value, y: Number(e.target.value) })} />
        </label>
      </div>
    </div>
  );
}

function ImagePicker({ title, library, onPick, onClose }: { title: string; library: LibraryImage[]; onPick: (src: string) => void; onClose: () => void }) {
  const [tab, setTab] = useState<"bundled" | "library">(library.length ? "library" : "bundled");
  const items =
    tab === "bundled"
      ? BUNDLED_IMAGES.map((b) => ({ src: b.src, label: b.label, meta: `${b.width}×${b.height}`, note: b.note }))
      : library.map((m) => ({ src: m.src, label: m.label, meta: m.credit ? `© ${m.credit}` : m.tags.join(", "), note: undefined as string | undefined }));
  return (
    <div role="group" aria-label={title} className="my-4 rounded-xl border border-forest/20 bg-[#fbf8f2] p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-sm font-semibold">{title}</p>
        <button type="button" onClick={onClose} className="rounded p-1 text-stone hover:bg-cream" aria-label="Close the picker">
          <X size={16} />
        </button>
      </div>
      <div className="mb-3 flex gap-2" role="tablist">
        {(["library", "bundled"] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={cn("adm-btn !min-h-0 py-1 text-xs", tab === t ? "adm-btn-primary" : "adm-btn-secondary")}
          >
            {t === "library" ? `Media library (${library.length})` : `Bundled with the site (${BUNDLED_IMAGES.length})`}
          </button>
        ))}
      </div>
      {items.length === 0 ? (
        <p className="text-sm text-stone">No usable images yet. Upload one below; only files in the project’s own storage or bundled with the site can be used.</p>
      ) : (
        <ul className="grid max-h-[26rem] grid-cols-2 gap-3 overflow-auto pr-1 sm:grid-cols-3">
          {items.map((it) => (
            <li key={it.src}>
              <button type="button" onClick={() => onPick(it.src)} className="group block w-full text-left">
                <span className="relative block aspect-[4/3] overflow-hidden rounded-md bg-cream ring-forest/0 transition group-hover:ring-2 group-hover:ring-forest">
                  <Image src={it.src} alt="" fill sizes="180px" className="object-cover" />
                </span>
                <span className="mt-1 block truncate text-xs font-semibold">{it.label}</span>
                <span className="block truncate text-[0.68rem] text-stone">{it.meta}</span>
                {it.note && <span className="block text-[0.68rem] leading-snug text-[#7d6233]">{it.note}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
