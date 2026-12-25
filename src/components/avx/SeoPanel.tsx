"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import type { SeoBoard } from "@/server/console/seo";
import { apiCall } from "@/components/admin/ApiForm";
import { Markdown } from "@/lib/markdown";
import { CADENCES, type Cadence } from "@/lib/domain/seo";
import type { Brief, Draft, Outline, Research, Source } from "@/lib/blog-studio";
import type { QualityReport } from "@/lib/blog-quality";
import { Ic, type IconName } from "./Icon";
import { Field, FormFoot, Modal, Toggle, toast, useConsole } from "./kit";
import { CardHead, PageHead, Pill } from "./view";
import { fd, plural } from "./format";

const css = (v: string, i = 0) => ({ ["--c" as string]: `rgb(var(${v}))`, ["--i" as string]: i });
const STUDIO = "/api/v1/admin/blog-studio";
/** Where the AI Blog Studio keeps work in progress in this browser. */
const STUDIO_STORE = "av-blog-studio-v1";

interface Preview {
  id: string; title: string; status: string; excerpt: string; body: string; title_ta: string; body_ta: string; tamil: boolean; question: string | null; quality: QualityReport | null;
  faqs: { q_en: string; a_en: string }[]; sources: { id: string; url: string | null; title: string; verified: boolean }[];
}
type Can = { write: boolean; generate: boolean; approve: boolean; publish: boolean };

export function SeoPanel({ b, can }: { b: SeoBoard; can: Can }) {
  const { run, busy, router } = useConsole();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [tamil, setTamil] = useState(false);
  const [link, setLink] = useState("");
  const [adding, setAdding] = useState<"keyword" | "question" | null>(null);
  const [drafting, setDrafting] = useState<{ id: string; step: string } | null>(null);
  const [stuck, setStuck] = useState<{ why: string; saved: boolean } | null>(null);
  const n = (s: string) => b.drafts.filter((d) => d.status === s).length;

  const pipes: [string, number, string, IconName, string][] = [
    ["Discover", b.count.questions, "Questions found", "search", "--mist"], ["Draft", n("Needs review"), "Waiting for you", "spark", "--saffron-s"], ["Approved", n("Approved"), "Ready to schedule", "check", "--blue-s"],
    ["Scheduled", n("Scheduled"), CADENCES[b.cadence], "cal", "--lotus"], ["Published", b.count.published, "Live articles", "globe", "--green-s"],
  ];

  const open = async (id: string) => {
    const p = await run<Preview>("seo.preview", { id }, undefined, { refresh: false, key: `p${id}` });
    if (p) { setTamil(false); setLink(""); setPreview(p); }
  };
  const act = async (id: string, what: "approve" | "reject" | "schedule" | "publish") => {
    const done = { approve: "Draft approved", reject: "Draft rejected", schedule: (d: { on: string }) => `Scheduled for ${fd(d.on)}`, publish: "Published. It's on the website now." }[what];
    const ok = await run<{ on: string }>(`seo.${what}`, { id, ...(what === "approve" && { tamil }) }, done as string, { key: `${what}${id}` });
    if (ok !== null) setPreview(null);
  };

  /** Research, outline, write, check and save, one step at a time so each fits in one request. */
  const draft = async (qid: string) => {
    setStuck(null);
    const say = (step: string) => setDrafting({ id: qid, step });
    const studio = <T,>(input: object) => apiCall<T>(STUDIO, "POST", input);
    let work: { brief: Brief; research: Research | null; outline: Outline | null; draft: Draft | null } | null = null;
    try {
      say("Researching…");
      const setup = await apiCall<{ brief: Brief; sources: Source[] }>("/api/v1/admin/console/seo.brief", "POST", { id: qid });
      let brief = setup.brief;
      let research: Research;
      try {
        research = await studio<Research>({ action: "research", brief });
      } catch {
        // Google Search isn't available on every Gemini key: use the site's own records instead.
        brief = { ...brief, grounding: false };
        research = { ...(await studio<Research>({ action: "research", brief })), sources: setup.sources };
      }
      work = { brief, research, outline: null, draft: null };
      say("Outlining…");
      const outline = await studio<Outline>({ action: "outline", brief, research });
      work = { ...work, outline };
      say("Writing…");
      const d = await studio<Draft>({ action: "draft", brief, research, outline });
      work = { ...work, draft: d };
      say("Checking…");
      const saved = await studio<{ id: string }>({ action: "save", brief, research, outline, draft: d });
      await apiCall("/api/v1/admin/console/seo.drafted", "POST", { id: qid, articleId: saved.id });
      toast("Draft ready for review");
      router.refresh();
    } catch (e) {
      const why = e instanceof Error ? e.message : "Something went wrong";
      if (work) localStorage.setItem(STUDIO_STORE, JSON.stringify(work));
      setStuck({ why, saved: Boolean(work) });
      toast(why, "error");
    } finally {
      setDrafting(null);
    }
  };
  const onAdd = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const ok = adding === "keyword"
      ? await run("seo.keyword", { keyword: f.get("keyword"), intent: f.get("intent"), searches: f.get("searches") ? Number(f.get("searches")) : null }, "Added to the watchlist")
      : await run("seo.ask", { question: f.get("question") }, "Question added");
    if (ok !== null) setAdding(null);
  };
  const p = preview;
  const unchecked = p?.sources.filter((s) => !s.verified).length ?? 0;
  const reload = async () => { if (p) await open(p.id); };

  return (
    <div className="avx avx-page">
      <PageHead
        eyebrow="Growth" title="SEO &" em="AI blog" text="Gemini finds what pilgrims are asking, drafts answer-first articles, you approve, it publishes. Human approval stays on by design."
        actions={<><Link className="btn btn--ghost btn--sm" href="/admin/ai-studio"><Ic n="spark" />AI Blog Studio</Link><button className="btn btn--ghost btn--sm" type="button" disabled={busy === "seo.discover"} onClick={() => void run<{ added: number }>("seo.discover", {}, (d) => (d.added ? `${plural(d.added, "new question")} found` : "No new questions this time"))}><Ic n="refresh" />{busy === "seo.discover" ? "Looking…" : "Run discovery now"}</button></>}
      />
      <div className="pipeline">
        {pipes.map(([name, v, s, i, c], k) => <div className="pipe" style={css(c, k)} key={name}><Ic n={i} /><span>{name}</span><b>{v}</b><small>{s}</small></div>)}
      </div>
      {stuck && <div className="warn" role="alert" style={{ marginBottom: "1rem" }}><Ic n="alert" /><span><b>The draft was not saved.</b> {stuck.why} {stuck.saved && <>What was written so far is kept in this browser. <Link href="/admin/ai-studio"><b>Finish it in the AI Blog Studio</b></Link>.</>}</span></div>}
      <div className="grid g-21" style={{ marginBottom: "1rem" }}>
        <section className="card">
          <CardHead title="Draft queue" text="Every draft needs your approval before it goes live"><Link className="btn btn--ghost btn--sm" href="/admin/articles">Edit articles</Link></CardHead>
          {b.drafts.length ? (
            <div className="drafts">
              {b.drafts.map((d, i) => (
                <article className="draft" style={{ ["--i" as string]: i }} key={d.id}>
                  <div style={{ display: "flex", gap: ".875rem", alignItems: "center" }}>
                    <span className="score" title="Quality score" style={css(d.score === null ? "--mist" : d.score >= 85 ? "--green-s" : d.score >= 75 ? "--saffron-s" : "--red-s")}>{d.score ?? "—"}</span>
                    <div>
                      <h4>{d.title}</h4>
                      <div className="draft__meta">
                        <Pill s={d.status} /><span>{d.words} words</span>{d.question && <span>Answers: &quot;{d.question}&quot;</span>}
                        {d.status === "Needs review" && (d.sources === 0 || d.unchecked > 0) && <span style={{ color: "rgb(var(--red))", fontWeight: 600 }}>{d.sources === 0 ? "Needs a source" : `${plural(d.unchecked, "source")} to verify`}</span>}
                        {d.on && <span>Goes live {fd(d.on)}</span>}
                      </div>
                    </div>
                  </div>
                  <div className="draft__acts">
                    <button className="btn btn--ghost btn--sm" type="button" disabled={busy === `p${d.id}`} onClick={() => void open(d.id)}><Ic n="eye" />Preview</button>
                    {d.status === "Needs review" && can.approve && <><button className="btn btn--saffron btn--sm" type="button" disabled={busy === `approve${d.id}`} onClick={() => void act(d.id, "approve")}><Ic n="check" />Approve</button><button className="btn btn--danger btn--sm" type="button" disabled={busy === `reject${d.id}`} onClick={() => void act(d.id, "reject")}>Reject</button></>}
                    {d.status === "Approved" && can.publish && <button className="btn btn--saffron btn--sm" type="button" disabled={busy === `schedule${d.id}`} onClick={() => void act(d.id, "schedule")}><Ic n="cal" />Schedule</button>}
                    {d.status === "Scheduled" && can.publish && <button className="btn btn--ghost btn--sm" type="button" disabled={busy === `publish${d.id}`} onClick={() => void act(d.id, "publish")}>Publish now</button>}
                  </div>
                </article>
              ))}
            </div>
          ) : <p className="empty">No drafts waiting. Press Draft beside a question below, or write one in the AI Blog Studio.</p>}
        </section>
        <section className="card card--sandal">
          <CardHead title="Engine settings" text="How often and how safely it posts" />
          <div className="form">
            <Field label="Publishing cadence" hint="Recommended: 2–3 well-checked posts a week beat 7 thin ones.">
              <select value={b.cadence} onChange={(e) => void run("seo.engine", { cadence: e.target.value }, "Cadence saved")}>{(Object.keys(CADENCES) as Cadence[]).map((c) => <option key={c} value={c}>{CADENCES[c]}</option>)}</select>
            </Field>
            <Toggle checked={b.factCheck} disabled={!can.approve} onChange={(on) => void run("seo.engine", { fact_check: on }, on ? "Fact-check is on" : "Fact-check is off")}>Block publish until temple timings &amp; facts are verified</Toggle>
            <Toggle checked={false} disabled onChange={() => {}}>Auto-publish without my approval (locked off)</Toggle>
            <div className="warn"><Ic n="alert" /><span><b>Auto-publish stays off.</b> Google treats many AI pages made mainly to rank as &quot;scaled content abuse&quot;, which can push the whole site down. A wrong temple timing also costs guest trust.</span></div>
          </div>
        </section>
      </div>
      <div className="grid g-2">
        <section className="card">
          <CardHead title="Questions pilgrims are asking" text={b.searchConsole ? "From Search Console, Gemini and your staff" : "From Gemini and your staff. Connect Search Console to add real searches"}><button className="btn btn--ghost btn--sm" type="button" onClick={() => setAdding("question")}><Ic n="plus" />Add</button></CardHead>
          {b.questions.length ? (
            <ul className="timeline">
              {b.questions.map((x, i) => (
                <li key={x.id} style={{ ["--i" as string]: i }}>
                  <span className="tl__ic" style={css("--saffron-s")}><Ic n="temple" /></span>
                  <div><b>{x.question}</b><small>{x.source}{x.seen > 0 && ` · seen ${x.seen}×`} · <button className="linkbtn" type="button" onClick={() => void run("seo.dismiss", { id: x.id }, "Removed from the list")}>Dismiss</button></small></div>
                  {can.generate && <button className="btn btn--ghost btn--sm" type="button" disabled={drafting !== null || !b.gemini} title={b.gemini ? undefined : "Add the Gemini key in Settings → Integrations"} onClick={() => void draft(x.id)}><Ic n="spark" />{drafting?.id === x.id ? drafting.step : "Draft"}</button>}
                </li>
              ))}
            </ul>
          ) : <p className="empty">No questions yet. Press Run discovery now, or add one guests keep asking.</p>}
          {drafting && <p className="info" role="status" style={{ marginTop: "1rem" }}><Ic n="info" /><span>Gemini is working. A full draft takes three to five minutes, so keep this page open.</span></p>}
        </section>
        <section className="card">
          <CardHead title="Keyword watchlist" text="Monthly searches (est.) · your current Google position"><button className="btn btn--ghost btn--sm" type="button" onClick={() => setAdding("keyword")}><Ic n="plus" />Add</button></CardHead>
          {b.keywords.length ? (
            <div className="tbl-wrap">
              <table>
                <thead><tr><th>Keyword</th><th>Intent</th><th className="num">Searches</th><th className="num">Trend</th><th className="num">Rank</th><th><span className="sr">Remove</span></th></tr></thead>
                <tbody>
                  {b.keywords.map((k) => {
                    const up = k.rank && k.previous ? k.previous - k.rank : 0;
                    return <tr key={k.id}><td><b>{k.keyword}</b></td><td>{k.intent}</td><td className="num">{k.searches?.toLocaleString("en-IN") ?? "—"}</td><td className="num">{up ? <span className={`delta ${up > 0 ? "delta--up" : "delta--down"}`}>{up > 0 ? "▲" : "▼"} {plural(Math.abs(up), "place")}</span> : "—"}</td><td className="num"><b>{k.rank ? `#${k.rank}` : "—"}</b></td><td><button className="linkbtn" type="button" aria-label={`Remove ${k.keyword}`} onClick={() => void run("seo.keyword-remove", { id: k.id }, "Removed")}><Ic n="x" /></button></td></tr>;
                  })}
                </tbody>
              </table>
            </div>
          ) : <p className="empty">Nothing on the watchlist yet.</p>}
          {!b.searchConsole && <p className="hint" style={{ marginTop: ".75rem" }}>Rank and trend fill in once Search Console is connected. Search volume isn&apos;t in Search Console, so type it in from Google Keyword Planner if you have it.</p>}
        </section>
      </div>
      <section className="card" id="readiness" style={{ marginTop: "1rem", scrollMarginTop: "6rem" }}>
        <CardHead title="AI readiness checklist" text={`Score: ${b.readiness.score}/100 · fixing the red items has the biggest effect`} />
        <ul className="check" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(min(22.5rem,100%),1fr))", margin: 0 }}>
          {b.readiness.checks.map((c) => (
            <li className={c.state} key={c.text}>
              <i><Ic n={c.state === "ok" ? "check" : c.state === "no" ? "x" : "alert"} /></i>
              <span>{c.text}{c.note && <small style={{ display: "block", color: "rgb(var(--muted))" }}>{c.note}</small>}</span>
              {c.key ? (
                <select className="mini-select" aria-label={`${c.text}: status`} value={c.state} onChange={(e) => void run("seo.mark", { key: c.key, state: e.target.value }, "Checklist updated")}><option value="ok">Done</option><option value="mid">Partial</option><option value="no">Missing</option></select>
              ) : <em>{c.state === "ok" ? "Done" : c.state === "no" ? "Missing" : "Partial"}</em>}
            </li>
          ))}
        </ul>
      </section>

      <Modal open={p !== null} onClose={() => setPreview(null)} wide eyebrow={p ? `${p.quality ? "Gemini draft" : "Article"}${p.quality ? ` · ${p.quality.score}/100` : ""}` : ""} title={p?.title ?? ""}>
        {p && (
          <>
            {p.status === "Needs review" && (unchecked > 0 || !p.sources.length) && <div className="warn" style={{ marginBottom: ".875rem" }}><Ic n="alert" /><span>{p.sources.length ? `${plural(unchecked, "source")} to check. Open each one, compare it with the article, then tick it.` : "This draft has no source. Paste the page its facts come from before approving it."}</span></div>}
            <div className="preview-art">
              <h2>{p.title}</h2>
              {p.excerpt && <p><b>Short answer:</b> {p.excerpt}</p>}
              <Markdown source={p.body} />
              {p.faqs.length > 0 && <><h3>Frequently asked questions</h3>{p.faqs.map((f) => <p key={f.q_en}><b>{f.q_en}</b><br />{f.a_en}</p>)}<code>{`<script type="application/ld+json"> { "@type": "FAQPage", "mainEntity": [ ${p.faqs.length} questions ] }`}</code></>}
              {p.tamil && <details><summary>Tamil version</summary><h3>{p.title_ta}</h3><Markdown source={p.body_ta} /></details>}
            </div>
            <h4 className="mini-h">Sources</h4>
            <ul className="check">
              {p.sources.map((s) => (
                <li key={s.id} className={s.verified ? "ok" : "mid"}>
                  <i><Ic n={s.verified ? "check" : "alert"} /></i>
                  <span style={{ overflowWrap: "anywhere" }}>{s.url ? <a href={s.url} target="_blank" rel="noreferrer">{s.title}</a> : s.title}</span>
                  {can.approve && p.status === "Needs review" ? (
                    <em style={{ display: "flex", gap: ".5rem", alignItems: "center" }}>
                      <label style={{ whiteSpace: "nowrap" }}><input type="checkbox" checked={s.verified} onChange={async (e) => { if ((await run("seo.source", { id: s.id, verified: e.target.checked })) !== null) await reload(); }} /> Checked</label>
                      <button className="linkbtn" type="button" aria-label={`Remove source ${s.title}`} onClick={async () => { if ((await run("seo.source-remove", { id: s.id })) !== null) await reload(); }}><Ic n="x" /></button>
                    </em>
                  ) : <em>{s.verified ? "Checked" : "Not checked"}</em>}
                </li>
              ))}
            </ul>
            {p.status === "Needs review" && can.write && (
              <form style={{ display: "flex", gap: ".5rem", marginTop: ".75rem" }} onSubmit={async (e) => { e.preventDefault(); if ((await run("seo.source-add", { id: p.id, url: link.trim() }, "Source added")) !== null) await reload(); }}>
                <div className="field" style={{ flex: 1 }}><input aria-label="Source web address" placeholder="https://…" value={link} onChange={(e) => setLink(e.target.value)} /></div>
                <button className="btn btn--ghost btn--sm" type="submit" disabled={!link.trim()}><Ic n="plus" />Add source</button>
              </form>
            )}
            {p.quality && p.quality.checks.some((c) => c.status !== "pass") && <><h4 className="mini-h">Quality notes</h4><ul className="check">{p.quality.checks.filter((c) => c.status !== "pass").map((c) => <li key={c.id} className={c.status === "fail" ? "no" : "mid"}><i><Ic n="alert" /></i><span><b>{c.label}:</b> {c.detail}</span></li>)}</ul></>}
            {p.tamil && p.status === "Needs review" && can.approve && <Toggle checked={tamil} onChange={setTamil} style={{ marginTop: "1rem" }}>A Tamil reader has checked the Tamil version (it stays hidden otherwise)</Toggle>}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: ".5rem", marginTop: ".875rem", flexWrap: "wrap" }}>
              <button className="btn btn--ghost" type="button" onClick={() => setPreview(null)}>Close</button>
              {p.status === "Needs review" && can.approve && <button className="btn btn--saffron" type="button" disabled={busy === `approve${p.id}`} onClick={() => void act(p.id, "approve")}><Ic n="check" />Approve</button>}
            </div>
          </>
        )}
      </Modal>
      <Modal open={adding !== null} onClose={() => setAdding(null)} eyebrow="SEO & AI blog" title={adding === "keyword" ? "Track a keyword" : "Add a question"}>
        <form className="form" onSubmit={onAdd}>
          {adding === "keyword" ? (
            <>
              <Field label="Keyword"><input name="keyword" required minLength={3} placeholder="e.g. perungulam temple timings" data-autofocus /></Field>
              <div className="form-2">
                <Field label="Intent"><select name="intent">{["Temple info", "Stay", "Travel", "Itinerary", "Festival"].map((x) => <option key={x}>{x}</option>)}</select></Field>
                <Field label="Monthly searches (optional)"><input name="searches" type="number" min={0} /></Field>
              </div>
            </>
          ) : <Field label="Question" hint="Write it the way a guest would ask it."><input name="question" required minLength={8} maxLength={200} data-autofocus /></Field>}
          <FormFoot onCancel={() => setAdding(null)} submit="Add" busy={busy !== null} />
        </form>
      </Modal>
    </div>
  );
}
