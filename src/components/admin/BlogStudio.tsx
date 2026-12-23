"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Loader2, Plus, RefreshCw, Trash2 } from "lucide-react";
import { ARTICLE_TYPES, replaceSection, slugify, splitSections, type Brief, type Draft, type Outline, type Research } from "@/lib/blog-studio";
import { checkDraft, INTERNAL_PATHS, words, type QualityReport } from "@/lib/blog-quality";
import { Badge, Card, Field, Notice } from "./ui";

type Step = "brief" | "research" | "outline" | "draft" | "saved";
type Saved = { id: string; slug: string; report: QualityReport };
interface Work {
  brief: Brief;
  research: Research | null;
  outline: Outline | null;
  draft: Draft | null;
}

const STORE = "av-blog-studio-v1";
const EMPTY_BRIEF: Brief = {
  category: "",
  primaryKeyword: "",
  secondaryKeywords: [],
  language: "en",
  articleType: "temple-guide",
  destination: "",
  notes: "",
  grounding: true,
};

class ApiError extends Error {
  constructor(
    message: string,
    readonly details: unknown,
  ) {
    super(message);
  }
}

async function post<T>(body: unknown): Promise<T> {
  const res = await fetch("/api/v1/admin/blog-studio", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(json?.error?.message ?? `Request failed (${res.status}).`, json?.error?.details);
  return json.data as T;
}

const input = "adm-input w-full";

export function BlogStudio({
  categories,
  titles,
  configured,
  model,
  canSave,
}: {
  categories: Array<{ slug: string; name_en: string }>;
  titles: string[];
  configured: boolean;
  model: string;
  canSave: boolean;
}) {
  const [work, setWork] = useState<Work>({ brief: { ...EMPTY_BRIEF, category: categories[0]?.slug ?? "" }, research: null, outline: null, draft: null });
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [serverReport, setServerReport] = useState<QualityReport | null>(null);
  const [restored, setRestored] = useState(false);
  const [instructions, setInstructions] = useState<Record<number, string>>({});

  // Keep work in progress in this browser, so a reload or a failed request loses nothing.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORE);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restore once after hydration
      if (raw) setWork(JSON.parse(raw) as Work);
    } catch {}
    setRestored(true);
  }, []);
  useEffect(() => {
    if (restored) localStorage.setItem(STORE, JSON.stringify(work));
  }, [work, restored]);

  const { brief, research, outline, draft } = work;
  const step: Step = saved ? "saved" : draft ? "draft" : outline ? "outline" : research ? "research" : "brief";
  const setBrief = (p: Partial<Brief>) => setWork((w) => ({ ...w, brief: { ...w.brief, ...p } }));
  const setDraft = (p: Partial<Draft>) => {
    setServerReport(null);
    setWork((w) => (w.draft ? { ...w, draft: { ...w.draft, ...p } } : w));
  };

  async function run<T>(label: string, fn: () => Promise<T>): Promise<T | undefined> {
    setBusy(label);
    setError(null);
    try {
      return await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      if (e instanceof ApiError && e.details && typeof e.details === "object" && "checks" in e.details) setServerReport(e.details as QualityReport);
    } finally {
      setBusy(null);
    }
  }

  // Live checks in the browser (duplicate content against existing articles runs on the server).
  const report = useMemo(
    () =>
      draft
        ? checkDraft(
            {
              ...draft,
              primaryKeyword: brief.primaryKeyword,
              secondaryKeywords: brief.secondaryKeywords,
              articleType: brief.articleType,
            },
            { existing: [] },
          )
        : null,
    [draft, brief],
  );
  const shown = serverReport ?? report;

  function reset() {
    if (!confirm("Start a new article? The current work in this studio will be cleared.")) return;
    setWork({ brief: { ...EMPTY_BRIEF, category: categories[0]?.slug ?? "" }, research: null, outline: null, draft: null });
    setSaved(null);
    setServerReport(null);
    setError(null);
  }

  const sections = draft ? splitSections(draft.body).sections : [];
  const wc = draft ? words(draft.body).length : 0;

  return (
    <div className="grid gap-6">
      {!configured && (
        <Notice tone="red">
          Gemini is not configured on this server. Add <code>GEMINI_API_KEY</code> (and optionally <code>GEMINI_MODEL</code>) to the server environment, then
          redeploy. The key stays on the server and is never sent to the browser.
        </Notice>
      )}
      <ol className="flex flex-wrap gap-2 text-xs font-semibold tracking-wide text-stone uppercase" aria-label="Progress">
        {(["brief", "research", "outline", "draft", "saved"] as Step[]).map((s, i) => (
          <li key={s} className={s === step ? "text-forest" : ""}>
            {i + 1}. {s === "saved" ? "Draft saved" : s === "draft" ? "Article" : s}
            {i < 4 && <span className="ml-2 text-mist">›</span>}
          </li>
        ))}
      </ol>
      {error && <Notice tone="red">{error}</Notice>}

      {/* 1. Brief */}
      <Card
        title="1 · Brief"
        actions={
          <button type="button" className="adm-btn adm-btn-secondary" onClick={reset}>
            New article
          </button>
        }
      >
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Category">
            <select className={input} value={brief.category} onChange={(e) => setBrief({ category: e.target.value })}>
              {categories.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.name_en}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Article type" hint="Temple, festival and pilgrimage guides need at least two sources.">
            <select className={input} value={brief.articleType} onChange={(e) => setBrief({ articleType: e.target.value as Brief["articleType"] })}>
              {ARTICLE_TYPES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Primary keyword">
            <input className={input} value={brief.primaryKeyword} maxLength={80} onChange={(e) => setBrief({ primaryKeyword: e.target.value })} placeholder="e.g. Thirukolur temple timings" />
          </Field>
          <Field label="Secondary keywords" hint="Separate with commas (up to 8).">
            <input
              className={input}
              defaultValue={brief.secondaryKeywords.join(", ")}
              key={brief.secondaryKeywords.join("|") + restored}
              onBlur={(e) =>
                setBrief({
                  secondaryKeywords: e.target.value
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean)
                    .slice(0, 8),
                })
              }
            />
          </Field>
          <Field label="Target destination">
            <input className={input} value={brief.destination} maxLength={120} onChange={(e) => setBrief({ destination: e.target.value })} placeholder="e.g. Sri Vaithamanidhi Perumal Temple, Thirukolur" />
          </Field>
          <Field label="Language" hint="Tamil is drafted for a native reviewer; it only appears on the site once approved.">
            <select className={input} value={brief.language} onChange={(e) => setBrief({ language: e.target.value as Brief["language"] })}>
              <option value="en">English</option>
              <option value="en+ta">English and Tamil</option>
            </select>
          </Field>
          <Field label="Verified notes and must-cover points" className="md:col-span-2" hint="Facts you have already checked (timings from the temple office, distances you know). The article will not add facts beyond these and the research.">
            <textarea className={input} rows={4} maxLength={6000} value={brief.notes} onChange={(e) => setBrief({ notes: e.target.value })} />
          </Field>
          <label className="flex items-start gap-2 text-sm md:col-span-2">
            <input type="checkbox" checked={brief.grounding} onChange={(e) => setBrief({ grounding: e.target.checked })} />
            <span>Research with Google Search (Gemini grounding). Sources found are attached to the draft for you to verify.</span>
          </label>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            className="adm-btn adm-btn-primary"
            disabled={!!busy || !configured || brief.primaryKeyword.trim().length < 2 || !brief.category}
            onClick={() =>
              run("research", async () => {
                const r = await post<Research>({ action: "research", brief });
                setWork((w) => ({ ...w, research: r, outline: null, draft: null }));
              })
            }
          >
            {busy === "research" && <Loader2 className="mr-2 size-4 animate-spin" />}
            {research ? "Research again" : "Research the topic"}
          </button>
          <span className="text-xs text-stone">Model: {model}</span>
        </div>
      </Card>

      {/* 2. Research */}
      {research && (
        <Card title="2 · Research notes" actions={research.grounded ? <Badge tone="green">Google Search</Badge> : <Badge>Your notes only</Badge>}>
          <p className="mb-3 text-sm text-stone">Edit the notes before outlining: delete anything you cannot confirm. The article is written only from these notes.</p>
          <textarea
            className={input + " font-mono text-[13px]"}
            rows={14}
            value={research.notes}
            onChange={(e) => setWork((w) => ({ ...w, research: w.research ? { ...w.research, notes: e.target.value } : null }))}
          />
          {research.sources.length > 0 && (
            <div className="mt-4">
              <p className="adm-label">Sources found ({research.sources.length})</p>
              <ul className="grid gap-1 text-sm">
                {research.sources.map((s, i) => (
                  <li key={s.url} className="flex items-start gap-2">
                    <button
                      type="button"
                      aria-label={`Remove ${s.title || s.url}`}
                      className="text-stone hover:text-red-700"
                      onClick={() => setWork((w) => ({ ...w, research: w.research ? { ...w.research, sources: w.research.sources.filter((_, j) => j !== i) } : null }))}
                    >
                      <Trash2 className="size-4" />
                    </button>
                    <a href={s.url} target="_blank" rel="noopener noreferrer" className="break-all text-forest underline">
                      {s.title || s.url}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {research.queries.length > 0 && <p className="mt-3 text-xs text-stone">Searches: {research.queries.join(" · ")}</p>}
          <button
            type="button"
            className="adm-btn adm-btn-primary mt-4"
            disabled={!!busy || !configured}
            onClick={() =>
              run("outline", async () => {
                const o = await post<Outline>({ action: "outline", brief, research });
                setWork((w) => ({ ...w, outline: o, draft: null }));
              })
            }
          >
            {busy === "outline" && <Loader2 className="mr-2 size-4 animate-spin" />}
            {outline ? "Outline again" : "Generate outline"}
          </button>
        </Card>
      )}

      {/* 3. Outline */}
      {outline && (
        <Card title="3 · Outline">
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="Title">
              <input className={input} value={outline.title} onChange={(e) => setWork((w) => ({ ...w, outline: w.outline && { ...w.outline, title: e.target.value } }))} />
            </Field>
            <Field label="URL slug">
              <input className={input} value={outline.slug} onChange={(e) => setWork((w) => ({ ...w, outline: w.outline && { ...w.outline, slug: slugify(e.target.value) } }))} />
            </Field>
          </div>
          <ol className="mt-4 grid gap-2">
            {outline.sections.map((s, i) => (
              <li key={i} className={"grid gap-2 rounded-md border border-mist p-3 md:grid-cols-[auto_1fr_auto] " + (s.level === 3 ? "md:ml-8" : "")}>
                <select
                  className="adm-input"
                  aria-label="Heading level"
                  value={s.level}
                  onChange={(e) => editSection(i, { level: Number(e.target.value) as 2 | 3 })}
                >
                  <option value={2}>H2</option>
                  <option value={3}>H3</option>
                </select>
                <div className="grid gap-1">
                  <input className={input} aria-label="Heading" value={s.heading} onChange={(e) => editSection(i, { heading: e.target.value })} />
                  <input className={input + " text-sm"} aria-label="What it covers" value={s.purpose} onChange={(e) => editSection(i, { purpose: e.target.value })} />
                </div>
                <div className="flex gap-1">
                  <button type="button" aria-label="Move up" className="adm-btn adm-btn-secondary px-2" disabled={i === 0} onClick={() => moveSection(i, -1)}>
                    <ArrowUp className="size-4" />
                  </button>
                  <button type="button" aria-label="Move down" className="adm-btn adm-btn-secondary px-2" disabled={i === outline.sections.length - 1} onClick={() => moveSection(i, 1)}>
                    <ArrowDown className="size-4" />
                  </button>
                  <button type="button" aria-label="Remove section" className="adm-btn adm-btn-secondary px-2" disabled={outline.sections.length <= 2} onClick={() => removeSection(i)}>
                    <Trash2 className="size-4" />
                  </button>
                </div>
              </li>
            ))}
          </ol>
          <button
            type="button"
            className="adm-btn adm-btn-secondary mt-2"
            disabled={outline.sections.length >= 14}
            onClick={() => setWork((w) => ({ ...w, outline: w.outline && { ...w.outline, sections: [...w.outline.sections, { heading: "New section", level: 2, purpose: "" }] } }))}
          >
            <Plus className="mr-1 size-4" /> Add section
          </button>
          {outline.faqQuestions.length > 0 && (
            <p className="mt-3 text-sm text-stone">Planned questions: {outline.faqQuestions.join(" · ")}</p>
          )}
          <button
            type="button"
            className="adm-btn adm-btn-primary mt-4 block"
            disabled={!!busy || !configured}
            onClick={() =>
              run("draft", async () => {
                const d = await post<Draft>({ action: "draft", brief, research, outline });
                setServerReport(null);
                setWork((w) => ({ ...w, draft: d }));
              })
            }
          >
            {busy === "draft" && <Loader2 className="mr-2 inline size-4 animate-spin" />}
            {draft ? "Write the article again (replaces your edits)" : "Write the full article"}
          </button>
          {busy === "draft" && <p className="mt-2 text-xs text-stone">Writing usually takes 30 to 90 seconds.</p>}
        </Card>
      )}

      {/* 4. Article */}
      {draft && !saved && (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
          <Card title="4 · Article">
            <div className="grid gap-3 md:grid-cols-2">
              <Field label="Title (H1)">
                <input className={input} value={draft.title} onChange={(e) => setDraft({ title: e.target.value })} />
              </Field>
              <Field label="URL slug" hint={`/journal/…/${draft.slug || "slug"}`}>
                <input className={input} value={draft.slug} onChange={(e) => setDraft({ slug: slugify(e.target.value) })} />
              </Field>
              <Field label={`SEO title (${draft.seoTitle.length}/60)`}>
                <input className={input} value={draft.seoTitle} onChange={(e) => setDraft({ seoTitle: e.target.value })} />
              </Field>
              <Field label={`Meta description (${draft.metaDescription.length}/160)`}>
                <textarea className={input} rows={2} value={draft.metaDescription} onChange={(e) => setDraft({ metaDescription: e.target.value })} />
              </Field>
              <Field label="Introduction (excerpt)" className="md:col-span-2">
                <textarea className={input} rows={2} value={draft.excerpt} onChange={(e) => setDraft({ excerpt: e.target.value })} />
              </Field>
              <Field label={`Body (Markdown, ${wc} words)`} className="md:col-span-2" hint="## for sections and ### for subsections. Links are added by the site, not in the text.">
                <textarea className={input + " font-mono text-[13px]"} rows={24} value={draft.body} onChange={(e) => setDraft({ body: e.target.value })} />
              </Field>
            </div>

            <h3 className="mt-6 mb-2 font-sans text-sm font-semibold text-forest">Regenerate a section</h3>
            <ul className="grid gap-2">
              {sections.map((s, i) => (
                <li key={i + s.heading} className="grid gap-2 rounded-md border border-mist p-3 md:grid-cols-[1fr_1.4fr_auto] md:items-center">
                  <span className="text-sm font-semibold">{s.heading}</span>
                  <input
                    className={input + " text-sm"}
                    placeholder="Optional instruction, e.g. shorter, add the walking route"
                    value={instructions[i] ?? ""}
                    onChange={(e) => setInstructions((x) => ({ ...x, [i]: e.target.value }))}
                  />
                  <button
                    type="button"
                    className="adm-btn adm-btn-secondary"
                    disabled={!!busy || !configured}
                    onClick={() =>
                      run(`section-${i}`, async () => {
                        const r = await post<{ markdown: string }>({ action: "section", brief, research, draft, index: i, instruction: instructions[i] ?? "" });
                        setDraft({ body: replaceSection(draft.body, i, r.markdown) });
                      })
                    }
                  >
                    {busy === `section-${i}` ? <Loader2 className="mr-1 size-4 animate-spin" /> : <RefreshCw className="mr-1 size-4" />} Regenerate
                  </button>
                </li>
              ))}
            </ul>

            <h3 className="mt-6 mb-2 font-sans text-sm font-semibold text-forest">Frequently asked questions</h3>
            <ul className="grid gap-3">
              {draft.faqs.map((f, i) => (
                <li key={i} className="grid gap-1 rounded-md border border-mist p-3">
                  <input className={input} aria-label="Question" value={f.q} onChange={(e) => setDraft({ faqs: draft.faqs.map((x, j) => (j === i ? { ...x, q: e.target.value } : x)) })} />
                  <textarea className={input} aria-label="Answer" rows={2} value={f.a} onChange={(e) => setDraft({ faqs: draft.faqs.map((x, j) => (j === i ? { ...x, a: e.target.value } : x)) })} />
                  <button type="button" className="justify-self-start text-xs text-stone underline" onClick={() => setDraft({ faqs: draft.faqs.filter((_, j) => j !== i) })}>
                    Remove question
                  </button>
                </li>
              ))}
            </ul>
            <button type="button" className="adm-btn adm-btn-secondary mt-2" disabled={draft.faqs.length >= 10} onClick={() => setDraft({ faqs: [...draft.faqs, { q: "", a: "" }] })}>
              <Plus className="mr-1 size-4" /> Add question
            </button>

            <h3 className="mt-6 mb-2 font-sans text-sm font-semibold text-forest">Internal links</h3>
            <div className="flex flex-wrap gap-3 text-sm">
              {INTERNAL_PATHS.map((p) => (
                <label key={p} className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={draft.internalLinks.includes(p)}
                    onChange={(e) => setDraft({ internalLinks: e.target.checked ? [...draft.internalLinks, p] : draft.internalLinks.filter((x) => x !== p) })}
                  />
                  <code>{p}</code>
                </label>
              ))}
            </div>

            <h3 className="mt-6 mb-2 font-sans text-sm font-semibold text-forest">Photographs to source</h3>
            <p className="mb-2 text-xs text-stone">Use real photographs you own or are licensed to use. Generated images are not used for temples or rooms.</p>
            <ul className="grid gap-2">
              {draft.imageSuggestions.map((s, i) => (
                <li key={i} className="grid gap-1 rounded-md border border-mist p-3 text-sm">
                  <input className={input} aria-label="Photograph" value={s.description} onChange={(e) => setDraft({ imageSuggestions: draft.imageSuggestions.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)) })} />
                  <input className={input} aria-label="ALT text" value={s.alt} onChange={(e) => setDraft({ imageSuggestions: draft.imageSuggestions.map((x, j) => (j === i ? { ...x, alt: e.target.value } : x)) })} />
                </li>
              ))}
            </ul>

            {draft.ta && (
              <>
                <h3 className="mt-6 mb-2 font-sans text-sm font-semibold text-forest">Tamil version (for native review)</h3>
                <div className="grid gap-3" lang="ta">
                  <Field label="Title">
                    <input className={input} value={draft.ta.title} onChange={(e) => setDraft({ ta: { ...draft.ta!, title: e.target.value } })} />
                  </Field>
                  <Field label="Excerpt">
                    <textarea className={input} rows={2} value={draft.ta.excerpt} onChange={(e) => setDraft({ ta: { ...draft.ta!, excerpt: e.target.value } })} />
                  </Field>
                  <Field label="Body">
                    <textarea className={input} rows={14} value={draft.ta.body} onChange={(e) => setDraft({ ta: { ...draft.ta!, body: e.target.value } })} />
                  </Field>
                </div>
              </>
            )}
          </Card>

          <div className="grid content-start gap-6 xl:sticky xl:top-6">
            <Card title={`Quality · ${shown?.score ?? 0}/100`} actions={serverReport ? <Badge tone="green">Full check</Badge> : <Badge>Live</Badge>}>
              <ul className="grid gap-2 text-sm">
                {shown?.checks.map((c) => (
                  <li key={c.id} className="flex gap-2">
                    <span
                      className={
                        "mt-0.5 inline-block min-w-11 rounded px-1.5 text-center text-[11px] font-bold uppercase " +
                        (c.status === "fail" ? "bg-red-100 text-red-800" : c.status === "warn" ? "bg-gold/15 text-gold-deep" : "bg-forest/10 text-forest")
                      }
                    >
                      {c.status === "fail" ? "Fix" : c.status === "warn" ? "Check" : "OK"}
                    </span>
                    <span>
                      <strong>{c.label}.</strong> {c.detail}
                    </span>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className="adm-btn adm-btn-secondary mt-4 w-full"
                disabled={!!busy}
                onClick={() => run("check", async () => setServerReport(await post<QualityReport>({ action: "check", brief, draft })))}
              >
                {busy === "check" && <Loader2 className="mr-2 size-4 animate-spin" />}
                Full check (includes duplicate content)
              </button>
            </Card>
            <Card title="Sources attached">
              {draft.sources.length ? (
                <ul className="grid gap-1 text-sm">
                  {draft.sources.map((s) => (
                    <li key={s.url}>
                      <a href={s.url} target="_blank" rel="noopener noreferrer" className="break-all text-forest underline">
                        {s.title || s.url}
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-stone">No sources. Add verified source links in the editorial studio before approval.</p>
              )}
            </Card>
            <Card title="Save">
              <p className="mb-3 text-sm text-stone">
                Saves a draft for review. It is not published: an approver checks every fact and source, then publishes or schedules it in the editorial
                studio.
              </p>
              <button
                type="button"
                className="adm-btn adm-btn-primary w-full"
                disabled={!!busy || !canSave || !!report?.blocking}
                onClick={() =>
                  run("save", async () => {
                    const s = await post<Saved>({ action: "save", brief, research, outline, draft });
                    setSaved(s);
                    localStorage.removeItem(STORE);
                  })
                }
              >
                {busy === "save" && <Loader2 className="mr-2 size-4 animate-spin" />}
                Save as draft
              </button>
              {report?.blocking && <p className="mt-2 text-xs text-red-800">Fix the items marked “Fix” first.</p>}
              {!canSave && <p className="mt-2 text-xs text-stone">Saving needs the manage articles permission.</p>}
            </Card>
          </div>
        </div>
      )}

      {saved && (
        <Card title="Draft saved">
          <p className="text-sm">
            “{draft?.title}” is saved as a draft (quality {saved.report.score}/100). Review it, verify its sources and submit it for approval in the editorial
            studio.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link href={`/admin/articles#article-${saved.slug}`} className="adm-btn adm-btn-primary">
              Open in the editorial studio
            </Link>
            <button
              type="button"
              className="adm-btn adm-btn-secondary"
              onClick={() => {
                setSaved(null);
                setWork({ brief: { ...EMPTY_BRIEF, category: categories[0]?.slug ?? "" }, research: null, outline: null, draft: null });
              }}
            >
              Start another article
            </button>
          </div>
        </Card>
      )}

      {titles.length > 0 && step === "brief" && (
        <Card title="Already on the site">
          <p className="mb-2 text-sm text-stone">Pick a topic these do not already cover. The outline step is told about them too.</p>
          <ul className="columns-1 gap-6 text-sm md:columns-2">
            {titles.slice(0, 30).map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );

  function editSection(i: number, p: Partial<Outline["sections"][number]>) {
    setWork((w) => (w.outline ? { ...w, outline: { ...w.outline, sections: w.outline.sections.map((s, j) => (j === i ? { ...s, ...p } : s)) } } : w));
  }
  function moveSection(i: number, d: -1 | 1) {
    setWork((w) => {
      if (!w.outline) return w;
      const s = [...w.outline.sections];
      [s[i], s[i + d]] = [s[i + d], s[i]];
      return { ...w, outline: { ...w.outline, sections: s } };
    });
  }
  function removeSection(i: number) {
    setWork((w) => (w.outline ? { ...w, outline: { ...w.outline, sections: w.outline.sections.filter((_, j) => j !== i) } } : w));
  }
}
