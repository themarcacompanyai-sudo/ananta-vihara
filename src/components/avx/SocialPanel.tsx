"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import type { SocialBoard, SocialItem } from "@/server/console/social";
import { SOCIAL_PLATFORMS, SOCIAL_ROLES, SOCIAL_STAGES, SOCIAL_TYPES, stageProblem, type SocialStage } from "@/lib/domain/social";
import { addDays, dayOfWeek, formatDate } from "@/lib/dates";
import { shrinkImage } from "@/lib/shrink-image";
import { Ic, type IconName } from "./Icon";
import { Drawer, Field, FormFoot, Modal, toast, useConsole } from "./kit";
import { PageHead, Pill, ago } from "./view";
import { fd, fdy } from "./format";

const TINT: Record<SocialStage, string> = { Idea: "--mist", Brief: "--mist", "In production": "--blue-s", "Ready for review": "--saffron-s", "Changes needed": "--red-s", Approved: "--blue-s", Scheduled: "--lotus", Posted: "--green-s" };
const css = (v: string, i = 0) => ({ ["--c" as string]: `rgb(var(${v}))`, ["--i" as string]: i });
const clock12 = (t: string) => { const [h, m] = t.split(":").map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`; };
type View = "month" | "board" | "list";

export function SocialPanel({ b, month, today, now, view: first, canApprove }: { b: SocialBoard; month: string; today: string; now: number; view: View; canApprove: boolean }) {
  const { run, busy, router } = useConsole();
  const [view, setView] = useState<View>(first);
  const [fp, setFp] = useState("");
  const [fs, setFs] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [key, setKey] = useState(false);
  const [text, setText] = useState("");
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<SocialStage | null>(null);
  const [upload, setUpload] = useState(false);

  const start = `${month}-01`;
  const items = b.items.filter((c) => (!fp || c.platform === fp) && (!fs || c.status === fs));
  const inMonth = b.items.filter((c) => c.on.startsWith(month));
  const count = (...s: SocialStage[]) => b.items.filter((c) => s.includes(c.status)).length;
  const c = b.items.find((x) => x.id === open) ?? null;
  const team = [...new Set([...SOCIAL_ROLES, ...b.people])];
  const shift = (n: number) => { const [y, m] = month.split("-").map(Number); return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7); };
  const url = (m: string, v: View) => `/admin/content-calendar?m=${m}&v=${v}`;
  const show = (v: View) => { setView(v); window.history.replaceState(null, "", url(month, v)); };
  const lead = (dayOfWeek(start) + 6) % 7;
  const length = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate();
  const grid = Array.from({ length: Math.ceil((lead + length) / 7) * 7 }, (_, i) => addDays(start, i - lead));
  const show1 = (id: string) => { setText(""); setOpen(id); };

  const drop = (to: SocialStage) => {
    const x = b.items.find((i) => i.id === drag);
    setOver(null);
    setDrag(null);
    if (!x || x.status === to) return;
    const problem = stageProblem(x.status, to, canApprove);
    if (problem) return toast(problem, "error");
    if (to === "Approved") return void run("social.approve", { id: x.id, text: "" }, "Approved");
    if (to === "Changes needed") { show1(x.id); return toast("Write what needs to change, then press Request changes"); }
    void run("social.move", { id: x.id, status: to }, `Moved to ${to}`);
  };
  const act = async (what: "approve" | "changes" | "comment" | "review" | "schedule" | "posted" | "delete") => {
    if (!c) return;
    const t = text.trim();
    if (what === "changes" && !t) { document.getElementById("cc-comment")?.focus(); return toast("Write what needs to change first", "error"); }
    if (what === "comment" && !t) return toast("Write a comment first", "error");
    if (what === "delete" && !window.confirm(`Delete “${c.title}” and its file? This can't be undone.`)) return;
    const calls = {
      approve: ["social.approve", { id: c.id, text: t }, "Approved"], changes: ["social.changes", { id: c.id, text: t }, "Sent back with your comment"], comment: ["social.comment", { id: c.id, text: t }, "Comment added"],
      review: ["social.move", { id: c.id, status: "Ready for review" }, "Sent for review"], schedule: ["social.move", { id: c.id, status: "Scheduled" }, "Marked scheduled"], posted: ["social.move", { id: c.id, status: "Posted" }, "Marked posted. Add the post link."], delete: ["social.delete", { id: c.id }, "Deleted"],
    } as const;
    const [name, input, done] = calls[what];
    if ((await run(name, input, done)) === null) return;
    if (what === "delete") setOpen(null);
    if (["approve", "changes", "comment"].includes(what)) setText("");
  };
  const send = async (file: File | undefined) => {
    if (!c || !file) return;
    setUpload(true);
    try {
      const f = await shrinkImage(file);
      const slot = await run<{ path: string; url: string }>("social.upload", { id: c.id, mime: f.type, size: f.size }, undefined, { refresh: false });
      if (!slot) return;
      const r = await fetch(slot.url, { method: "PUT", headers: { "content-type": f.type, "x-upsert": "false" }, body: f });
      if (!r.ok) return toast("The upload didn't finish. Please try again.", "error");
      await run<{ review: boolean }>("social.uploaded", { id: c.id, path: slot.path }, (d) => (d.review ? "New draft uploaded. It needs approval again." : "Draft uploaded"));
    } catch {
      toast("The upload didn't finish. Check your connection and try again.", "error");
    } finally {
      setUpload(false);
    }
  };
  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!c) return;
    const f = Object.fromEntries(new FormData(e.currentTarget));
    await run("social.save", { id: c.id, link: c.link, ...f }, "Saved");
  };
  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if ((await run("social.add", Object.fromEntries(new FormData(e.currentTarget)), "Added to the calendar")) !== null) setAdding(null);
  };
  const addKey = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if ((await run("social.key-date", Object.fromEntries(new FormData(e.currentTarget)), "Key date added")) !== null) setKey(false);
  };

  const kpis: [string, number, IconName, string][] = [["Planned this month", inMonth.length, "grid", "--sandal"], ["Waiting for your review", count("Ready for review"), "eye", "--saffron-s"], ["Approved / scheduled", count("Approved", "Scheduled"), "check", "--blue-s"], ["Posted this month", inMonth.filter((x) => x.status === "Posted").length, "globe", "--green-s"]];
  const kd = b.keyDates.filter((k) => k.day.startsWith(month));
  const video = c?.mime.startsWith("video/");
  const picks = (x: SocialItem | null) => (
    <>
      <div className="form-2">
        <Field label="Date"><input type="date" name="on" required defaultValue={x?.on ?? (adding || addDays(today, 3))} /></Field>
        <Field label="Time"><input type="time" name="time" required defaultValue={x?.time ?? "19:00"} /></Field>
      </div>
      <div className="form-2">
        <Field label="Platform"><select name="platform" defaultValue={x?.platform}>{SOCIAL_PLATFORMS.map((p) => <option key={p}>{p}</option>)}</select></Field>
        <Field label="Type"><select name="type" defaultValue={x?.type}>{SOCIAL_TYPES.map((p) => <option key={p}>{p}</option>)}</select></Field>
      </div>
    </>
  );
  const who = (x: SocialItem | null) => <Field label="Assigned to"><select name="assignee" defaultValue={x?.assignee ?? team[0]}><option value="">Nobody yet</option>{[...new Set([...(x?.assignee ? [x.assignee] : []), ...team])].map((p) => <option key={p}>{p}</option>)}</select></Field>;

  return (
    <div className="avx avx-page">
      <PageHead
        eyebrow="Growth" title="Content" em="calendar" text="Plan posters and videos, review them here, and keep track of what got posted."
        actions={<><button className="btn btn--ghost btn--sm" type="button" onClick={() => setKey(true)}><Ic n="star" />Add key date</button><button className="btn btn--saffron btn--sm" type="button" onClick={() => setAdding("")}><Ic n="plus" />New content</button></>}
      />
      <div className="grid g-kpi" style={{ marginBottom: "1rem" }}>{kpis.map(([l, v, i, t], k) => <div className="kpi" key={l} style={{ ["--i" as string]: k }}><div className="kpi__top"><span className="kpi__label">{l}</span><span className="kpi__icon" style={css(t)}><Ic n={i} /></span></div><span className="kpi__val">{v}</span></div>)}</div>
      <section className="card">
        <div className="card__head card__head--wrap">
          <div style={{ display: "flex", gap: ".5rem", flexWrap: "wrap", alignItems: "center" }}>
            <div className="seg" role="group" aria-label="View">{(["month", "board", "list"] as View[]).map((v) => <button key={v} type="button" aria-pressed={view === v} onClick={() => show(v)}>{v[0].toUpperCase() + v.slice(1)}</button>)}</div>
            {view === "month" && <><button className="btn btn--ghost btn--sm" type="button" aria-label="Previous month" onClick={() => router.push(url(shift(-1), view))}><Ic n="left" /></button><span className="chip" style={{ cursor: "default" }}>{formatDate(start, "en", { month: "long", year: "numeric" })}</span><button className="btn btn--ghost btn--sm" type="button" aria-label="Next month" onClick={() => router.push(url(shift(1), view))}><Ic n="right" /></button></>}
          </div>
          <div className="sortbar">
            <select aria-label="Platform" value={fp} onChange={(e) => setFp(e.target.value)}><option value="">All platforms</option>{SOCIAL_PLATFORMS.map((p) => <option key={p}>{p}</option>)}</select>
            <select aria-label="Status" value={fs} onChange={(e) => setFs(e.target.value)}><option value="">All statuses</option>{SOCIAL_STAGES.map((p) => <option key={p}>{p}</option>)}</select>
          </div>
        </div>
        <div className="keydates"><Ic n="star" /><b>Key dates:</b> {kd.length ? kd.map((k) => <span className="pill pill--lotus pill--plain" key={k.id ?? k.day + k.title}>{fd(k.day)} · {k.title}{k.id && <button className="linkbtn" type="button" aria-label={`Remove ${k.title}`} style={{ marginLeft: ".25rem", display: "inline-flex" }} onClick={() => void run("social.key-date-remove", { id: k.id }, "Key date removed")}><Ic n="x" /></button>}</span>) : <span>None this month. Add temple festivals and holidays so content is planned around them.</span>}</div>
        {view === "month" && (
          <div className="mcal">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div className="mcal__dow" key={d}>{d}</div>)}
            {grid.map((d) => (
              <div key={d} className={`mcal__day${d.startsWith(month) ? "" : " out"}${d === today ? " today" : ""}`} role="button" tabIndex={0} aria-label={`Add content on ${fdy(d)}`} onClick={() => setAdding(d)} onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); setAdding(d); } }}>
                <div className="mcal__top"><b>{Number(d.slice(8))}</b>{b.keyDates.filter((k) => k.day === d).map((k) => <span className="kd" key={k.title}>{k.title}</span>)}</div>
                {items.filter((x) => x.on === d).map((x) => <button type="button" className="mcal__chip" style={css(TINT[x.status])} key={x.id} title={`${x.title} · ${x.status}`} onClick={(e) => { e.stopPropagation(); show1(x.id); }}><i className="tt">{x.type}</i>{x.title}</button>)}
                {b.blogs.filter((x) => x.day === d).map((x) => <Link className="mcal__chip mcal__chip--blog" href="/admin/seo" key={x.id} title={x.title} onClick={(e) => e.stopPropagation()}><i className="tt">Blog</i>{x.title}</Link>)}
              </div>
            ))}
          </div>
        )}
        {view === "board" && (
          <div className="board board--cc">
            {SOCIAL_STAGES.map((s) => {
              const list = items.filter((x) => x.status === s);
              return (
                <section key={s} className={`col${over === s ? " dragover" : ""}`} style={css(TINT[s])} aria-label={s} onDragOver={(e) => { if (!drag) return; e.preventDefault(); if (over !== s) setOver(s); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null); }} onDrop={(e) => { e.preventDefault(); drop(s); }}>
                  <h4>{s}<span className="pill pill--plain">{list.length}</span></h4>
                  {list.map((x) => (
                    <div key={x.id} className={`task ccard${drag === x.id ? " dragging" : ""}`} draggable role="button" tabIndex={0} aria-label={`Open ${x.title}`} onDragStart={(e) => { e.dataTransfer.setData("text/plain", x.id); e.dataTransfer.effectAllowed = "move"; setDrag(x.id); }} onDragEnd={() => { setDrag(null); setOver(null); }} onClick={() => show1(x.id)} onKeyDown={(e) => e.key === "Enter" && show1(x.id)}>
                      {/* eslint-disable-next-line @next/next/no-img-element -- private, short-lived link */}
                      {x.url && x.mime.startsWith("image/") && <img src={x.url} alt="" loading="lazy" />}
                      <b>{x.title}</b><span className="ccard__meta"><i className="tt">{x.type}</i>{x.platform} · {fd(x.on)}</span><small>{x.assignee || "Unassigned"}</small>
                    </div>
                  ))}
                  {!list.length && <p className="col__empty">Drop here</p>}
                </section>
              );
            })}
          </div>
        )}
        {view === "list" && (items.length ? (
          <div className="tbl-wrap"><table><thead><tr><th>Date</th><th>Content</th><th>Platform</th><th>Assigned to</th><th>Status</th></tr></thead><tbody>
            {items.map((x) => <tr className="click" key={x.id} tabIndex={0} onClick={() => show1(x.id)} onKeyDown={(e) => e.key === "Enter" && show1(x.id)}><td><b>{fd(x.on)}</b><small>{clock12(x.time)}</small></td><td><b>{x.title}</b><small>{x.type}</small></td><td>{x.platform}</td><td>{x.assignee || "—"}</td><td><Pill s={x.status} /></td></tr>)}
          </tbody></table></div>
        ) : <p className="empty">Nothing here yet. Press New content to plan the first post.</p>)}
        <div className="legend" style={{ marginTop: ".875rem" }}>{SOCIAL_STAGES.map((s) => <span key={s}><i style={css(TINT[s])} />{s}</span>)}<span><i style={css("--navy")} />SEO blog</span></div>
      </section>

      <Drawer
        open={c !== null} onClose={() => setOpen(null)} label={c?.title ?? ""}
        head={c && <><span className="ph__eyebrow">{c.type} · {c.platform}</span><h2 style={{ fontSize: "1.5rem", fontWeight: 800 }}>{c.title}</h2><p style={{ margin: ".25rem 0 0" }}><Pill s={c.status} /> <span style={{ color: "rgb(var(--muted))" }}>{fdy(c.on)} · {clock12(c.time)}</span></p></>}
        foot={c && <>
          {(c.status === "Ready for review" || c.status === "Changes needed") && (canApprove ? <><button className="btn btn--saffron" type="button" disabled={busy !== null} onClick={() => void act("approve")}><Ic n="check" />Approve</button><button className="btn btn--danger" type="button" disabled={busy !== null} onClick={() => void act("changes")}><Ic n="edit" />Request changes</button></> : <span className="hint">Only Super admin or Manager can approve.</span>)}
          {c.status === "Approved" && <button className="btn btn--saffron" type="button" disabled={busy !== null} onClick={() => void act("schedule")}><Ic n="cal" />Mark scheduled</button>}
          {c.status === "Scheduled" && <button className="btn btn--saffron" type="button" disabled={busy !== null} onClick={() => void act("posted")}><Ic n="globe" />Mark posted</button>}
          {["Idea", "Brief", "In production", ...(canApprove ? [] : ["Changes needed"])].includes(c.status) && <button className="btn btn--saffron" type="button" disabled={busy !== null} onClick={() => void act("review")}><Ic n="eye" />Send for review</button>}
          <button className="btn btn--ghost" type="button" disabled={busy !== null} onClick={() => void act("comment")}>Add comment</button>
          <button className="btn btn--danger" type="button" disabled={busy !== null} onClick={() => void act("delete")}><Ic n="x" />Delete</button>
        </>}
      >
        {c && (
          <>
            <div className="cc-prev">
              {/* eslint-disable-next-line @next/next/no-img-element -- private draft files */}
              {c.url ? (video ? <video src={c.url} controls preload="metadata" /> : <img src={c.url} alt={`Draft of ${c.title}`} />) : <div className="cc-prev__ph"><Ic n={c.mime ? "alert" : "upload"} /><b>{c.mime ? "The file can't be shown right now" : "No draft uploaded yet"}</b></div>}
              <label className="btn btn--ghost btn--sm"><Ic n="upload" />{upload ? "Uploading…" : c.mime ? "Replace draft" : "Upload poster / video"}<input className="sr" type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm" disabled={upload} onChange={(e) => { void send(e.target.files?.[0]); e.target.value = ""; }} /></label>
              <small className="hint">Images or video up to 50 MB. Only staff can see drafts.</small>
            </div>
            <form className="form" key={`${c.id}${c.status}`} onSubmit={save}>
              <Field label="Title / idea"><input name="title" required minLength={2} defaultValue={c.title} /></Field>
              {picks(c)}
              <div className="form-2">{who(c)}<Field label="Stage"><select name="status" defaultValue={c.status}>{SOCIAL_STAGES.filter((s) => s === c.status || (!["Approved", "Changes needed"].includes(s) && !stageProblem(c.status, s, canApprove))).map((s) => <option key={s}>{s}</option>)}</select></Field></div>
              <Field label={c.type === "Reel" ? "Script / brief" : "Brief"}><textarea name="brief" placeholder="What should this show?" defaultValue={c.brief} /></Field>
              <Field label="Caption"><textarea name="caption" defaultValue={c.caption} /></Field>
              <Field label="Hashtags"><input name="hashtags" defaultValue={c.hashtags} /></Field>
              {(c.status === "Posted" || c.status === "Scheduled") && <Field label="Post link (after posting)"><input name="link" type="url" defaultValue={c.link} placeholder="https://instagram.com/p/…" /></Field>}
              <button className="btn btn--ghost btn--sm" type="submit" style={{ justifySelf: "start" }} disabled={busy !== null}><Ic n="check" />Save details</button>
            </form>
            {c.link && <p><a className="linkbtn" href={c.link} target="_blank" rel="noreferrer">Open the post</a></p>}
            <div>
              <h4 className="mini-h">Comments</h4>
              {c.comments.length ? <ul className="timeline">{c.comments.map((m, i) => <li key={m.id} style={{ ["--i" as string]: i }}><span className="tl__ic" style={css(m.kind === "changes" ? "--red-s" : m.kind === "approve" ? "--green-s" : "--mist")}><Ic n={m.kind === "approve" ? "check" : "edit"} /></span><div><b>{m.who}</b><small>{m.body}</small></div><time>{ago(m.at, now)}</time></li>)}</ul> : <p className="empty" style={{ padding: ".625rem" }}>No comments yet.</p>}
              <div className="field" style={{ marginTop: ".625rem" }}><label htmlFor="cc-comment">Add comment</label><textarea id="cc-comment" placeholder="Feedback for the designer or editor…" value={text} onChange={(e) => setText(e.target.value)} /></div>
            </div>
          </>
        )}
      </Drawer>
      <Modal open={adding !== null} onClose={() => setAdding(null)} eyebrow="Content calendar" title="New content">
        <form className="form" onSubmit={add}>
          <Field label="Title / idea"><input name="title" required minLength={2} maxLength={160} data-autofocus placeholder="e.g. Villa morning walkthrough" /></Field>
          {picks(null)}
          {who(null)}
          <FormFoot onCancel={() => setAdding(null)} submit="Add" icon="plus" busy={busy === "social.add"} />
        </form>
      </Modal>
      <Modal open={key} onClose={() => setKey(false)} eyebrow="Content calendar" title="Add key date">
        <form className="form" onSubmit={addKey}>
          <Field label="Name"><input name="name" required minLength={2} data-autofocus placeholder="e.g. Garuda Sevai, Pongal, school holidays" /></Field>
          <Field label="Date"><input type="date" name="on" required /></Field>
          <p className="info"><Ic n="info" /><span>Add exact festival dates from the temple calendar. The system will not guess them. Festivals you publish with a checked source appear by themselves.</span></p>
          <FormFoot onCancel={() => setKey(false)} submit="Add" busy={busy === "social.key-date"} />
        </form>
      </Modal>
    </div>
  );
}
