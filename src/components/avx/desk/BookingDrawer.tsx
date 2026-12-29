"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { BookingDetail } from "@/server/console/bookings";
import { MANUAL_METHODS, type AdvanceMode, type ManualMethod } from "@/lib/domain/desk";
import { shrinkImage } from "@/lib/shrink-image";
import { Ic, type IconName } from "../Icon";
import { Drawer, Field, FormFoot, Modal, toast, useConsole } from "../kit";
import { Pill, ago } from "../view";
import { clock, fdy, inr, istDay, mask, plural, when } from "../format";
import type { DeskCan } from "./Desk";

const CHANNEL: Record<string, [IconName, string]> = {
  whatsapp: ["wa", "--green-s"], email: ["mail", "--blue-s"], payment: ["rupee", "--saffron-s"], schedule: ["clock", "--mist"], alert: ["alert", "--red-s"], system: ["check", "--mist"], note: ["shield", "--lotus"],
};

type Ask = { kind: "advance" | "balance"; amount: number } | { kind: "cancel" } | null;

export function BookingDrawer({ id, can, onClose }: { id: string; can: DeskCan; onClose: () => void }) {
  const { run, busy } = useConsole();
  const [b, setB] = useState<BookingDetail | null>(null);
  const [ask, setAsk] = useState<Ask>(null);

  const load = useCallback(async () => {
    const d = await run<BookingDetail>("booking.detail", { id }, undefined, { refresh: false, key: "load" });
    if (d) setB(d);
    else onClose();
    // onClose is a new function on every render of the parent; the drawer is keyed by booking.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, run]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the booking when the drawer opens
    void load();
  }, [load]);

  async function act<T>(action: string, input: object, done: string | ((d: T) => string)) {
    const r = await run<T>(action, { id, ...input }, done);
    await load();
    return r !== null;
  }

  if (!b) return <Drawer open onClose={onClose} label="Booking" head={<span className="ph__eyebrow">Loading…</span>}><p className="empty">Loading the booking…</p></Drawer>;

  const s = b.statusKey;
  const open = s === "requested" || s === "pending_payment" || s === "confirmed";
  const advanceLeft = Math.max(0, b.advance - b.paid);
  const off = busy !== null;
  const foot = (
    <>
      {can.manage && (s === "requested" || s === "expired") && advanceLeft > 0 && (
        <button className="btn btn--saffron" type="button" disabled={off} onClick={() => act<{ amount: number }>("booking.link", {}, (d) => `${inr(d.amount)} payment link ready · dates held`)}><Ic n="link" />Send {inr(advanceLeft)} advance link</button>
      )}
      {can.manage && s === "pending_payment" && (
        <button className="btn btn--saffron" type="button" disabled={off} onClick={() => act("booking.link", {}, "New link ready · hold extended")}><Ic n="wa" />Resend link</button>
      )}
      {can.manage && s === "confirmed" && (
        <button className="btn btn--saffron" type="button" disabled={off || b.canCheckIn !== null} title={b.canCheckIn ?? undefined} onClick={() => act<{ due: number }>("booking.checkin", {}, (d) => (d.due > 0 ? `Checked in · ${inr(d.due)} balance due` : "Checked in · nothing due"))}><Ic n="in" />Check in</button>
      )}
      {can.manage && s === "checked_in" && (
        <button className="btn btn--saffron" type="button" disabled={off} onClick={() => act("booking.checkout", {}, "Checked out · housekeeping task created")}><Ic n="out" />Check out</button>
      )}
      {can.collect && open && advanceLeft > 0 && (
        <button className="btn btn--ghost" type="button" disabled={off} onClick={() => setAsk({ kind: "advance", amount: advanceLeft })}><Ic n="rupee" />Advance received</button>
      )}
      {can.collect && ["confirmed", "checked_in", "checked_out"].includes(s) && b.balance > 0 && advanceLeft === 0 && (
        <button className="btn btn--ghost" type="button" disabled={off} onClick={() => setAsk({ kind: "balance", amount: b.balance })}><Ic n="rupee" />Paid at property</button>
      )}
      {can.manage && ["checked_in", "checked_out"].includes(s) && b.balance > 0 && (
        <button className="btn btn--ghost" type="button" disabled={off} onClick={() => act("payment.link", { purpose: "balance" }, "Balance link ready")}><Ic n="link" />Balance link</button>
      )}
      {(s === "pending_payment" || (["checked_in", "confirmed", "checked_out"].includes(s) && b.balance > 0)) && (
        <a className="btn btn--ghost" href={b.payUrl} target="_blank" rel="noopener noreferrer"><Ic n="eye" />Guest page</a>
      )}
      {can.manage && b.canNoShow && (
        <button className="btn btn--ghost" type="button" disabled={off} onClick={() => act("booking.no-show", {}, `${b.reference} marked as no show`)}>No show</button>
      )}
      {can.cancel && open && <button className="btn btn--danger" type="button" disabled={off} onClick={() => setAsk({ kind: "cancel" })}><Ic n="x" />Cancel</button>}
      {b.hasInvoice && can.collect && <a className="btn btn--ghost" href={`/api/v1/admin/bookings/${b.id}/invoice`} target="_blank" rel="noopener"><Ic n="log" />Invoice</a>}
      {b.whatsapp && <a className="btn btn--ghost" href={b.whatsapp} target="_blank" rel="noopener noreferrer"><Ic n="wa" />WhatsApp</a>}
    </>
  );

  return (
    <>
      <Drawer
        open onClose={onClose} label={`Booking ${b.reference}`} foot={foot}
        head={
          <>
            <span className="ph__eyebrow">{b.reference}</span>
            <h2 style={{ fontSize: "1.625rem", fontWeight: 800 }}>{b.guest}</h2>
            <p style={{ margin: ".25rem 0 0", color: "rgb(var(--muted))" }}>
              {b.city ? `${b.city} · ` : ""}{b.phone ? <a href={`tel:${b.phone}`}>{mask(b.phone)}</a> : "No number yet"} · <Pill s={b.status} />{b.repeat && <> <Pill s="Repeat guest" tone="green" plain /></>}
            </p>
          </>
        }
      >
        {s === "pending_payment" && b.holdUntil && (
          <div className="warn"><Ic n="clock" /><span>Dates held until <b>{istDay(b.holdUntil) === istDay(new Date()) ? clock(b.holdUntil) : when(b.holdUntil)}</b> while the guest pays {inr(advanceLeft)}. Released automatically if unpaid.</span></div>
        )}
        {s === "requested" && (
          <div className="info"><Ic n="info" /><span>{b.holdsDates ? <>Request from the website. Its dates are <b>kept</b> until you confirm or cancel it.</> : <>Enquiry only. Dates are <b>not</b> blocked until the guest pays the advance.</>}</span></div>
        )}
        <div className="kv">
          <div><span>Room</span><b>{b.room}{b.unit ? ` · ${b.unit}` : ""}</b></div>
          <div><span>Check-in</span><b>{fdy(b.check_in)} · {b.inTime}</b></div>
          <div><span>Check-out</span><b>{fdy(b.check_out)} · {b.outTime}</b></div>
          <div><span>Guests</span><b>{b.adults}{b.children ? ` + ${plural(b.children, "child", "children")}` : ""}</b></div>
          <div><span>Purpose</span><b>{b.purpose || "—"}</b></div>
          <div><span>Source</span><b>{b.source}</b></div>
          <div><span>Created</span><b>{fdy(istDay(b.created))}</b></div>
        </div>
        <div className="kv">
          <div><span>{plural(b.nights, "night")}</span><b>{inr(b.subtotal)}</b></div>
          {b.discount > 0 && <div><span>Discount</span><b>−{inr(b.discount)}</b></div>}
          <div><span>GST ({b.taxPercent}%)</span><b>{inr(b.tax)}</b></div>
          <div className="total"><span>Total</span><b>{inr(b.total)}</b></div>
          <div><span>Advance required ({b.advanceLabel})</span><b>{inr(b.advance)}</b></div>
          <div><span>Paid</span><b style={{ color: "rgb(var(--green))" }}>{inr(b.paid)}</b></div>
          <div><span>Balance due</span><b style={{ color: b.balance > 0 ? "rgb(var(--red))" : "inherit" }}>{inr(b.balance)}</b></div>
        </div>
        {can.manage && open && <AdvanceForm key={`${b.advanceMode}${b.advanceValue}`} b={b} busy={off} save={(mode, value) => act<{ amount: number }>("booking.advance", { mode, value }, (d) => `Advance for ${b.reference} is now ${inr(d.amount)}`)} />}
        <IdProof b={b} can={can} run={run} reload={load} />
        {b.requests && <div className="info"><Ic n="info" /><span><b>Guest&rsquo;s request:</b> {b.requests}</span></div>}
        <div>
          <h4 className="mini-h">Activity &amp; messages</h4>
          {b.activity.length ? (
            <ul className="timeline">
              {b.activity.map((x, i) => {
                const [icon, tint] = CHANNEL[x.channel] ?? CHANNEL.system;
                return (
                  <li key={x.id} style={{ ["--i" as string]: Math.min(i, 12) }}>
                    <span className="tl__ic" style={{ ["--c" as string]: `rgb(var(${tint}))` }}><Ic n={icon} /></span>
                    <div>
                      <b>{x.body}</b>
                      <small>{x.status === "Scheduled" && x.runAt ? `Planned for ${when(x.runAt)}` : ago(x.at)}{x.note && ` · ${x.note}`}</small>
                      {x.send && can.manage && (
                        <a className="linkbtn" href={x.send} target="_blank" rel="noopener noreferrer" onClick={() => void run("booking.sent", { id: x.id }, undefined, { refresh: false }).then(load)}>Send on WhatsApp</a>
                      )}
                    </div>
                    <time><Pill s={x.status} /></time>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="empty" style={{ padding: ".75rem" }}>No messages yet. Check-in prepares the welcome, Wi-Fi and balance messages automatically.</p>
          )}
        </div>
        <NoteBox key={b.note} note={b.note} disabled={!can.manage} save={(note) => void run("booking.note", { id, note }, "Note saved")} />
      </Drawer>
      {ask && ask.kind !== "cancel" && (
        <Collect
          title={ask.kind === "advance" ? "Advance received" : "Paid at property"} amount={ask.amount} busy={off} onClose={() => setAsk(null)}
          save={async (method) => {
            if (await act<{ amount: number }>(ask.kind === "advance" ? "booking.advance-received" : "booking.balance-received", { method }, (d) => `${ask.kind === "advance" ? "Advance" : "Balance"} ${inr(d.amount)} recorded`)) setAsk(null);
          }}
        />
      )}
      {ask?.kind === "cancel" && (
        <CancelBooking
          reference={b.reference} paid={b.paid} busy={off} onClose={() => setAsk(null)}
          save={async (reason) => {
            if (await act<{ refundable_paise: number }>("booking.cancel", { reason }, (d) => `${b.reference} cancelled${d.refundable_paise > 0 ? ` · ${inr(d.refundable_paise)} to refund under the policy` : ""}`)) setAsk(null);
          }}
        />
      )}
    </>
  );
}

function AdvanceForm({ b, busy, save }: { b: BookingDetail; busy: boolean; save: (mode: AdvanceMode, value: number) => void }) {
  const [mode, setMode] = useState(b.advanceMode);
  const [value, setValue] = useState(b.advanceValue);
  return (
    <form className="field" onSubmit={(e) => { e.preventDefault(); save(mode, value); }}>
      <span className="field__label">Advance for this booking</span>
      <div className="adv">
        <select aria-label="Advance type" value={mode} onChange={(e) => setMode(e.target.value as AdvanceMode)}><option value="pct">% of total</option><option value="amt">Fixed ₹</option></select>
        <input type="number" min={0} aria-label="Advance value" value={value} onChange={(e) => setValue(Math.max(0, Math.round(+e.target.value) || 0))} />
        <button className="btn btn--ghost btn--sm" type="submit" disabled={busy}>Update</button>
      </div>
      <small>Default {b.defaultAdvance}%. Change it here for this booking only.</small>
    </form>
  );
}

function IdProof({ b, can, run, reload }: { b: BookingDetail; can: DeskCan; run: ReturnType<typeof useConsole>["run"]; reload: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const p = b.id_proof;
  if (!p && (!can.manage || !b.storage || ["cancelled", "expired", "no_show"].includes(b.statusKey))) return null;
  async function attach(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    const form = new FormData();
    form.set("file", await shrinkImage(file));
    form.set("type", "Other");
    const res = await fetch(`/api/v1/admin/bookings/${b.id}/id-proof`, { method: "POST", body: form });
    const json = await res.json().catch(() => null);
    setBusy(false);
    toast(res.ok ? "ID proof attached" : (json?.error?.message ?? "The ID could not be saved"), res.ok ? "ok" : "error");
    if (res.ok) await reload();
  }
  async function view(proof: string) {
    // Open the tab first: browsers block a window opened after waiting for the server.
    const tab = window.open("", "_blank");
    const r = await run<{ url: string }>("booking.id-proof", { id: proof }, undefined, { refresh: false });
    if (r && tab) {
      tab.opener = null;
      tab.location.href = r.url;
    } else tab?.close();
  }
  return (
    <div className="kv">
      <div>
        <span>ID proof</span>
        <b>{p === "hidden" ? "Hidden for your role" : p ? `${p.type} · ${p.masked}` : "Not received"}</b>
      </div>
      {p && p !== "hidden" && (
        <>
          <div><span>File</span><b>{p.file} <button className="linkbtn" type="button" onClick={() => void view(p.id)}>View</button></b></div>
          <div><span>Auto-delete</span><b>{fdy(p.deleteAfter)}</b></div>
        </>
      )}
      {can.manage && b.storage && p !== "hidden" && (
        <div>
          <span>Photo or PDF</span>
          <label className="linkbtn">{busy ? "Uploading…" : p ? "Replace" : "Attach"}<input type="file" className="sr" accept="image/jpeg,image/png,image/webp,application/pdf" disabled={busy} onChange={(e) => { void attach(e.target.files?.[0]); e.target.value = ""; }} /></label>
        </div>
      )}
    </div>
  );
}

function NoteBox({ note, disabled, save }: { note: string; disabled: boolean; save: (note: string) => void }) {
  const [text, setText] = useState(note);
  return (
    <Field label="Internal note">
      <textarea value={text} maxLength={2000} disabled={disabled} placeholder="Arriving by car, elderly parents, needs ground floor…" onChange={(e) => setText(e.target.value)} onBlur={() => text !== note && save(text)} />
    </Field>
  );
}

export function Collect({ title, amount, busy, onClose, save }: { title: string; amount: number; busy: boolean; onClose: () => void; save: (m: ManualMethod) => void }) {
  const [method, setMethod] = useState<ManualMethod>("upi_manual");
  return (
    <Modal open onClose={onClose} eyebrow="Record a payment" title={title}>
      <form className="form" onSubmit={(e: FormEvent) => { e.preventDefault(); save(method); }}>
        <div className="kv"><div className="total"><span>Amount</span><b>{inr(amount)}</b></div></div>
        <Field label="Paid by">
          <select value={method} onChange={(e) => setMethod(e.target.value as ManualMethod)}>{Object.entries(MANUAL_METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </Field>
        <FormFoot onCancel={onClose} submit={`Record ${inr(amount)}`} busy={busy} icon="check" />
      </form>
    </Modal>
  );
}

function CancelBooking({ reference, paid, busy, onClose, save }: { reference: string; paid: number; busy: boolean; onClose: () => void; save: (reason: string) => void }) {
  const [reason, setReason] = useState("");
  return (
    <Modal open onClose={onClose} eyebrow={reference} title="Cancel this booking?">
      <form className="form" onSubmit={(e: FormEvent) => { e.preventDefault(); save(reason); }}>
        <div className="warn"><Ic n="alert" /><span>The dates are released at once and this can&rsquo;t be reversed.{paid > 0 && <> {inr(paid)} was paid; any refund is made from Payments.</>}</span></div>
        <Field label="Reason (optional)"><input value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder="Guest changed plans" /></Field>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: ".5rem" }}>
          <button className="btn btn--ghost" type="button" onClick={onClose}>Keep booking</button>
          <button className="btn btn--danger" type="submit" disabled={busy}>Cancel booking</button>
        </div>
      </form>
    </Modal>
  );
}
