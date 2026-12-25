"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { WebsiteBoard } from "@/server/console/website";
import { avCopy } from "@/components/av/copy";
import { copyLeaves, copyProblem, copySections } from "@/lib/site-copy";
import { Ic } from "./Icon";
import { Modal, useConsole } from "./kit";
import { PageHead } from "./view";
import { plural, when } from "./format";

type Lang = "en" | "ta";
const HOURS = "timings";

export function WebsitePanel({ b }: { b: WebsiteBoard }) {
  const { run, busy } = useConsole();
  const [lang, setLang] = useState<Lang>("en");
  const [edits, setEdits] = useState<Record<Lang, Record<string, string>>>({ en: {}, ta: {} });
  const [hours, setHours] = useState(b.timings?.hours ?? null);
  const [find, setFind] = useState("");
  const [labels, setLabels] = useState(false);
  const [history, setHistory] = useState(false);

  const sections = useMemo(() => copySections(avCopy("en")), []);
  const built = useMemo(() => ({ en: new Map(copyLeaves(avCopy("en"))), ta: new Map(copyLeaves(avCopy("ta"))) }), []);
  const live = (l: Lang, p: string) => b.changes[l]?.[p] ?? built[l].get(p) ?? "";
  const value = (l: Lang, p: string) => edits[l][p] ?? live(l, p);
  const changed = (l: Lang, p: string) => edits[l][p] !== undefined && edits[l][p] !== live(l, p);
  const dirty = sections.filter((s) => s.fields.some((f) => changed("en", f.path) || changed("ta", f.path)));
  const hoursDirty = Boolean(b.timings && hours && JSON.stringify(hours) !== JSON.stringify(b.timings.hours));
  const total = dirty.length + (hoursDirty ? 1 : 0);

  useEffect(() => {
    if (!total) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [total]);

  const publish = async () => {
    const pick = (l: Lang) => Object.fromEntries(Object.entries(edits[l]).filter(([p]) => changed(l, p)));
    const ok = await run("website.publish", { en: pick("en"), ta: pick("ta"), sections: dirty.map((s) => s.title), ...(hoursDirty && { timings: hours }) }, "Website updated");
    if (ok !== null) setEdits({ en: {}, ta: {} });
  };
  const restore = async (id: string) => {
    if ((await run("website.restore", { id }, "That version is live again")) !== null) { setEdits({ en: {}, ta: {} }); setHistory(false); }
  };
  const term = find.trim().toLowerCase();
  const shown = sections.filter((s) => (labels || term ? true : s.group === "main") && (!term || s.title.toLowerCase().includes(term) || s.fields.some((f) => value(lang, f.path).toLowerCase().includes(term))));
  const hour = (i: number, k: "opens" | "closes", v: string) => setHours((h) => h && h.map((x, n) => (n === i ? { ...x, [k]: v } : x)));

  const timingsCard = b.timings && hours && (!term || "temple timings card".includes(term)) && (
    <section className={`content-sec${hoursDirty ? " is-dirty" : ""}`} key={HOURS}>
      <h4>Temple timings card{hoursDirty && <span className="pill pill--saffron">Edited</span>}</h4>
      {["Morning", "Evening"].map((n, i) => (
        <div className="field" key={n}>
          <span className="field__label">{n}</span>
          <div style={{ display: "flex", gap: ".5rem", alignItems: "center" }}><input type="time" aria-label={`${n} opening time`} value={hours[i].opens} onChange={(e) => hour(i, "opens", e.target.value)} />–<input type="time" aria-label={`${n} closing time`} value={hours[i].closes} onChange={(e) => hour(i, "closes", e.target.value)} /></div>
        </div>
      ))}
      <p className="hint">{b.timings.temple}. {b.timings.verified ? "These hours are marked as verified; changing them removes the mark." : "Not marked as verified yet."} Other temples are edited under <Link href="/admin/temples"><b>Temples</b></Link>.</p>
    </section>
  );

  return (
    <div className="avx avx-page">
      <PageHead
        eyebrow="Growth" title="Website" em="content" text="Edit the words on the website without touching code. Changes go live when you publish."
        actions={<><span className={`pill ${total ? "pill--saffron" : "pill--green"}`} role="status">{total ? plural(total, "unpublished change") : "All published"}</span><button className="btn btn--ghost btn--sm" type="button" onClick={() => setHistory(true)}><Ic n="clock" />Version history</button><button className="btn btn--saffron btn--sm" type="button" disabled={!total || busy !== null} onClick={() => void publish()}><Ic n="globe" />{busy === "website.publish" ? "Publishing…" : "Publish changes"}</button></>}
      />
      <div className="toolbar">
        <div className="toolbar__btns">
          <div className="seg" role="group" aria-label="Language"><button type="button" aria-pressed={lang === "en"} onClick={() => setLang("en")}>English</button><button type="button" aria-pressed={lang === "ta"} onClick={() => setLang("ta")}>தமிழ்</button></div>
          <button className="chip" type="button" aria-pressed={labels} onClick={() => setLabels(!labels)}>Buttons and small labels</button>
        </div>
        <div className="field" style={{ minWidth: "min(18rem,100%)" }}><input type="search" aria-label="Find text" placeholder="Find words on the website…" value={find} onChange={(e) => setFind(e.target.value)} /></div>
      </div>
      <div className="grid g-2" style={{ alignItems: "start" }}>
        {shown.flatMap((s) => {
          const on = dirty.includes(s);
          const card = (
            <section className={`content-sec${on ? " is-dirty" : ""}`} key={s.id}>
              <h4>{s.title}{on && <span className="pill pill--saffron">Edited</span>}</h4>
              {s.fields.map((f) => {
                const v = value(lang, f.path);
                const original = built[lang].get(f.path) ?? "";
                const problem = changed(lang, f.path) ? copyProblem(original, v) : null;
                const set = (text: string) => setEdits((e) => ({ ...e, [lang]: { ...e[lang], [f.path]: text } }));
                return (
                  <div className="field" key={`${lang}${f.path}`}>
                    <label htmlFor={`w-${f.path}`}>{f.label}</label>
                    {Math.max(v.length, original.length) > 70 ? <textarea id={`w-${f.path}`} lang={lang} value={v} onChange={(e) => set(e.target.value)} /> : <input id={`w-${f.path}`} lang={lang} value={v} onChange={(e) => set(e.target.value)} />}
                    {problem ? <small role="alert" style={{ color: "rgb(var(--red))" }}>{problem}</small> : v !== original && <small><button className="linkbtn" type="button" onClick={() => set(original)}>Use the original text</button></small>}
                  </div>
                );
              })}
            </section>
          );
          return s.id === "about" ? [card, timingsCard] : [card];
        })}
      </div>
      {!shown.length && <p className="empty">Nothing on the website matches that.</p>}
      <p className="info" style={{ marginTop: "1rem" }}><Ic n="info" /><span>Words in curly brackets, such as {"{whatsapp}"} or {"{checkIn}"}, are filled in from Settings. Room names, prices and photos are under <Link href="/admin/accommodation"><b>Rooms &amp; pricing</b></Link>, the temple table is under <Link href="/admin/temples"><b>Temples</b></Link>, and guest reviews under <Link href="/admin/reviews"><b>Reviews</b></Link>.</span></p>

      <Modal open={history} onClose={() => setHistory(false)} eyebrow="Website content" title="Version history">
        <ul className="timeline">
          {b.versions.map((v, i) => (
            <li key={v.id}><span className="tl__ic" style={{ ["--c" as string]: `rgb(var(${i ? "--mist" : "--green-s"}))` }}><Ic n={i ? "clock" : "globe"} /></span><div><b>{v.summary}</b><small>{v.who} · {when(v.at)}</small></div>{i === 0 ? <span className="pill pill--green">Live</span> : <button className="btn btn--ghost btn--sm" type="button" disabled={busy !== null} onClick={() => void restore(v.id)}>Restore</button>}</li>
          ))}
          <li><span className="tl__ic" style={{ ["--c" as string]: "rgb(var(--sandal))" }}><Ic n="home" /></span><div><b>Original text</b><small>The words the website was built with</small></div>{b.versions.length ? <button className="btn btn--ghost btn--sm" type="button" disabled={busy !== null} onClick={() => void restore("original")}>Restore</button> : <span className="pill pill--green">Live</span>}</li>
        </ul>
        <p className="hint" style={{ marginTop: "1rem" }}>Restoring replaces all website text, in both languages, with that version. The current version stays in this list.</p>
      </Modal>
    </div>
  );
}
