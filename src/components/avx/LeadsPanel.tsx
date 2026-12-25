"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { LeadCard } from "@/server/console/leads";
import { LEAD_SOURCES, LEAD_STAGES, LOST_REASONS, REPLY_MINUTES, leadBookingSource, type LeadSource, type LeadStage } from "@/lib/domain/leads";
import { PURPOSES, SOURCE_LABEL, whatsappLink } from "@/lib/domain/desk";
import { Ic } from "./Icon";
import { Drawer, Field, FormFoot, Modal, useConsole } from "./kit";
import { PageHead, Pill, ago } from "./view";
import { fd } from "./format";
import { useDesk } from "./desk/Desk";

const STAGE_TINT: Record<LeadStage, string> = { new: "--saffron-s", qualified: "--blue-s", hot: "--red-s", warm: "--lotus", converted: "--green-s", lost: "--mist" };
const SOURCE_TINT: Record<LeadSource, string> = { meta_form: "--blue-s", whatsapp_ad: "--green-s", google_form: "--saffron-s", google_call: "--sandal", website: "--mist", phone: "--mist", walk_in: "--mist", other: "--mist" };
const AD_SOURCES: LeadSource[] = ["meta_form", "whatsapp_ad", "google_form", "google_call"];
const stages = Object.keys(LEAD_STAGES) as LeadStage[];
const css = (v: string) => ({ ["--c" as string]: `rgb(var(${v}))` });

/** The current minute, so "waiting" times stay right while the board is open. */
let minute = 0;
const subscribe = (cb: () => void) => {
  const t = window.setInterval(() => { minute = Date.now(); cb(); }, 30_000);
  return () => window.clearInterval(t);
};
const useNow = (server: number) => useSyncExternalStore(subscribe, () => minute || server, () => server);

export function LeadsPanel({ leads, now: loaded, connected }: { leads: LeadCard[]; now: number; connected: boolean }) {
  const { run, busy, router } = useConsole();
  const { newBooking, openBooking, can } = useDesk();
  const now = Math.max(useNow(loaded), loaded);
  const [src, setSrc] = useState<LeadSource | "">("");
  const [open, setOpen] = useState<string | null>(null);
  const [notes, setNotes] = useState<{ id: string; who: string; body: string; at: string }[]>([]);
  const [note, setNote] = useState("");
  const [adding, setAdding] = useState(false);
  const [lost, setLost] = useState<LeadCard | null>(null);
  const [reason, setReason] = useState<(typeof LOST_REASONS)[number]>(LOST_REASONS[0]);
  const [won, setWon] = useState<LeadCard | null>(null);
  const [over, setOver] = useState<LeadStage | null>(null);
  const [drag, setDrag] = useState<string | null>(null);

  // New ad leads arrive while the board is open.
  useEffect(() => {
    const t = window.setInterval(() => document.visibilityState === "visible" && router.refresh(), 60_000);
    return () => window.clearInterval(t);
  }, [router]);

  const late = (l: LeadCard) => l.stage === "new" && !l.touched && now - new Date(l.created).getTime() > REPLY_MINUTES * 60_000;
  const waiting = leads.filter(late).length;
  const list = leads.filter((l) => !src || l.source === src);
  const lead = leads.find((l) => l.id === open) ?? null;
  const shown = [...AD_SOURCES, ...(Object.keys(LEAD_SOURCES) as LeadSource[]).filter((s) => !AD_SOURCES.includes(s) && leads.some((l) => l.source === s))];

  const show = async (l: LeadCard) => {
    setNotes([]);
    setNote("");
    setOpen(l.id);
    setNotes((await run<typeof notes>("leads.open", { id: l.id }, undefined, { refresh: !l.touched })) ?? []);
  };
  const move = async (l: LeadCard, stage: LeadStage) => {
    if (l.stage === stage) return;
    setOpen(null);
    if (stage === "lost") return setLost(l);
    const ask = stage === "converted" && !l.bookingId;
    const ok = await run("leads.move", { id: l.id, stage }, ask ? undefined : `${l.name} → ${LEAD_STAGES[stage]}`);
    if (ok !== null && ask) setWon(l);
  };
  const book = (l: LeadCard) => {
    const key = leadBookingSource(l.source);
    setWon(null);
    setOpen(null);
    newBooking({ checkIn: l.checkIn || undefined, checkOut: l.checkOut || undefined, lead: { id: l.id, source: SOURCE_LABEL[key], sourceKey: key, name: l.name, phone: l.phone, email: l.email || undefined, guests: l.guests ?? undefined, purpose: l.purpose || undefined } });
  };

  return (
    <div className="avx avx-page">
      <PageHead
        eyebrow="Ads" title="Leads" em="pipeline" text={<>Leads from Meta and Google land in <b>New lead</b>. Drag a card to move it to another stage.</>}
        actions={<button className="btn btn--saffron btn--sm" type="button" onClick={() => setAdding(true)}><Ic n="plus" />Add lead</button>}
      />
      {waiting > 0 && <div className="warn" style={{ marginBottom: "1rem" }}><Ic n="alert" /><span><b>{waiting} new lead{waiting > 1 ? "s" : ""} waiting more than {REPLY_MINUTES} minutes.</b> Leads contacted within minutes convert far better. Call or WhatsApp them now.</span></div>}
      {!connected && <p className="info" style={{ marginBottom: "1rem" }}><Ic n="info" /><span>Meta and Google lead forms aren&apos;t connected yet, so leads are added by hand. Connect them under Settings → Integrations.</span></p>}
      <div className="chips" style={{ marginBottom: ".875rem" }}>
        <button className="chip" type="button" aria-pressed={!src} onClick={() => setSrc("")}>All sources <b>{leads.length}</b></button>
        {shown.map((s) => <button key={s} className="chip" type="button" aria-pressed={src === s} onClick={() => setSrc(s)}>{LEAD_SOURCES[s]} <b>{leads.filter((l) => l.source === s).length}</b></button>)}
      </div>
      <div className="board board--leads">
        {stages.map((s) => {
          const items = list.filter((l) => l.stage === s);
          return (
            <section
              key={s} className={`col${over === s ? " dragover" : ""}`} style={css(STAGE_TINT[s])} aria-label={LEAD_STAGES[s]}
              onDragOver={(e) => { if (!drag) return; e.preventDefault(); if (over !== s) setOver(s); }}
              onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null); }}
              onDrop={(e) => { e.preventDefault(); const l = leads.find((x) => x.id === drag); setOver(null); setDrag(null); if (l) void move(l, s); }}
            >
              <h4>{LEAD_STAGES[s]}<span className="pill pill--plain">{items.length}</span></h4>
              {items.map((l) => (
                <div
                  key={l.id} className={`task lead${drag === l.id ? " dragging" : ""}`} draggable role="button" tabIndex={0} aria-label={`Open ${l.name}`}
                  onDragStart={(e) => { e.dataTransfer.setData("text/plain", l.id); e.dataTransfer.effectAllowed = "move"; setDrag(l.id); }} onDragEnd={() => { setDrag(null); setOver(null); }}
                  onClick={() => void show(l)} onKeyDown={(e) => e.key === "Enter" && void show(l)}
                >
                  <span className="lead__top"><b>{l.name}</b><span className="tt" style={css(SOURCE_TINT[l.source])}>{LEAD_SOURCES[l.source]}</span></span>
                  <small>{[l.dates || (l.checkIn && `${fd(l.checkIn)}${l.checkOut ? `–${fd(l.checkOut)}` : ""}`) || "Dates not given", l.guests && `${l.guests} guest${l.guests === 1 ? "" : "s"}`, l.purpose].filter(Boolean).join(" · ")}</small>
                  {l.campaign && <small className="lead__camp">{l.campaign}</small>}
                  <span className="lead__foot">
                    <span className={late(l) ? "late" : ""} suppressHydrationWarning>{late(l) ? "Reply now · " : ""}{ago(l.created, now)}</span>
                    {l.booking ? <Pill s={l.booking} tone="green" plain /> : l.lostReason ? <Pill s={l.lostReason} plain /> : null}
                  </span>
                </div>
              ))}
              {!items.length && <p className="col__empty">Drop here</p>}
            </section>
          );
        })}
      </div>

      <Drawer
        open={lead !== null} onClose={() => setOpen(null)} label={lead?.name ?? "Lead"}
        head={lead && <><span className="ph__eyebrow">{[LEAD_SOURCES[lead.source], lead.campaign].filter(Boolean).join(" · ")}</span><h2 style={{ fontSize: "1.625rem", fontWeight: 800 }}>{lead.name}</h2><p style={{ margin: ".25rem 0 0" }}><Pill s={LEAD_STAGES[lead.stage]} /> <span style={{ color: "rgb(var(--muted))" }}>{[lead.phone, lead.email, ago(lead.created, now)].filter(Boolean).join(" · ")}</span></p></>}
        foot={lead && (
          <>
            {lead.phone && <a className="btn btn--ghost" href={`tel:${lead.phone.replace(/[^+\d]/g, "")}`}><Ic n="phone" />Call</a>}
            {lead.phone && <a className="btn btn--ghost" href={whatsappLink(lead.phone) ?? undefined} target="_blank" rel="noopener noreferrer"><Ic n="wa" />WhatsApp</a>}
            {!lead.bookingId && can.manage && <button className="btn btn--saffron" type="button" onClick={() => book(lead)}><Ic n="plus" />Create booking</button>}
            {lead.stage !== "lost" && <button className="btn btn--danger" type="button" onClick={() => void move(lead, "lost")}>Mark lost</button>}
          </>
        )}
      >
        {lead && (
          <>
            <div className="kv">
              <div><span>Dates wanted</span><b>{lead.dates || (lead.checkIn ? `${fd(lead.checkIn)}${lead.checkOut ? ` – ${fd(lead.checkOut)}` : ""}` : "—")}</b></div>
              <div><span>Guests</span><b>{lead.guests ?? "—"}</b></div>
              <div><span>Purpose</span><b>{lead.purpose || "—"}</b></div>
              {lead.bookingId && <div><span>Booking</span><b><button className="linkbtn" type="button" onClick={() => openBooking(lead.bookingId!)}>{lead.booking}</button></b></div>}
              {lead.lostReason && <div><span>Lost reason</span><b>{lead.lostReason}</b></div>}
            </div>
            <div className="form-2">
              <Field label="Stage"><select value={lead.stage} onChange={(e) => void move(lead, e.target.value as LeadStage)}>{stages.map((s) => <option key={s} value={s}>{LEAD_STAGES[s]}</option>)}</select></Field>
              <Field label="Follow up on"><input type="date" defaultValue={lead.followUp} key={lead.id} onChange={(e) => { const on = e.target.value; void run("leads.follow-up", { id: lead.id, on }, on ? `Follow-up set for ${fd(on)}` : "Follow-up removed"); }} /></Field>
            </div>
            <div>
              <h4 className="mini-h">Notes</h4>
              {notes.length ? <ul className="timeline">{notes.map((n) => <li key={n.id}><span className="tl__ic"><Ic n="edit" /></span><div><b>{n.who}</b><small style={{ whiteSpace: "pre-line" }}>{n.body}</small></div><time>{ago(n.at)}</time></li>)}</ul> : <p className="empty" style={{ padding: ".625rem" }}>No notes yet.</p>}
              <div className="field" style={{ marginTop: ".625rem" }}><textarea aria-label="New note" value={note} maxLength={2000} placeholder="Called, wants Villa for 4, will confirm tonight…" onChange={(e) => setNote(e.target.value)} /></div>
              <button className="btn btn--ghost btn--sm" type="button" style={{ marginTop: ".5rem" }} disabled={!note.trim() || busy !== null} onClick={async () => { if (await run("leads.note", { id: lead.id, text: note }, "Note added", { refresh: false }) !== null) { setNote(""); setNotes((await run<typeof notes>("leads.open", { id: lead.id }, undefined, { refresh: false })) ?? notes); } }}>Add note</button>
            </div>
          </>
        )}
      </Drawer>

      <Modal open={adding} onClose={() => setAdding(false)} eyebrow="Leads pipeline" title="Add lead">
        <form className="form" onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const t = (k: string) => String(f.get(k) ?? "");
          if (await run("leads.add", { name: t("name"), phone: t("phone"), source: t("source"), guests: Number(t("guests")) || null, dates: t("dates"), purpose: t("purpose") }, "Lead added")) setAdding(false);
        }}>
          <div className="form-2"><Field label="Name"><input name="name" required minLength={2} data-autofocus /></Field><Field label="Mobile"><input name="phone" required inputMode="tel" /></Field></div>
          <div className="form-2">
            <Field label="Source"><select name="source">{Object.entries(LEAD_SOURCES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
            <Field label="Guests"><input name="guests" type="number" min={1} max={60} defaultValue={2} /></Field>
          </div>
          <div className="form-2">
            <Field label="Dates wanted"><input name="dates" maxLength={80} placeholder="e.g. 10–11 Jan" /></Field>
            <Field label="Purpose"><select name="purpose">{PURPOSES.map((p) => <option key={p}>{p}</option>)}</select></Field>
          </div>
          <FormFoot onCancel={() => setAdding(false)} submit="Add" busy={busy === "leads.add"} />
        </form>
      </Modal>

      <Modal open={lost !== null} onClose={() => setLost(null)} eyebrow={lost?.name} title="Why was this lead lost?">
        {lost && (
          <form className="form" onSubmit={async (e) => { e.preventDefault(); if (await run("leads.move", { id: lost.id, stage: "lost", reason }, "Marked lost") !== null) setLost(null); }}>
            <div className="chips" role="group" aria-label="Reason">{LOST_REASONS.map((r) => <button key={r} className="chip" type="button" aria-pressed={reason === r} onClick={() => setReason(r)}>{r}</button>)}</div>
            <p className="hint">This tells you what to fix in the ads or pricing.</p>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: ".5rem" }}><button className="btn btn--ghost" type="button" onClick={() => setLost(null)}>Cancel</button><button className="btn btn--danger" type="submit" disabled={busy !== null}>Mark lost</button></div>
          </form>
        )}
      </Modal>

      <Modal open={won !== null} onClose={() => setWon(null)} eyebrow={won && `${won.name} · ${LEAD_SOURCES[won.source]}`} title="Create the booking now?">
        {won && (
          <>
            <p>Linking the booking gives this ad credit for the revenue in the Ads reports.</p>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: ".5rem", marginTop: "1rem" }}><button className="btn btn--ghost" type="button" onClick={() => setWon(null)}>Later</button>{can.manage && <button className="btn btn--saffron" type="button" onClick={() => book(won)}><Ic n="plus" />Create booking</button>}</div>
          </>
        )}
      </Modal>
    </div>
  );
}
