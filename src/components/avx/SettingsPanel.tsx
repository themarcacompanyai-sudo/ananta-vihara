"use client";

import Link from "next/link";
import { useState } from "react";
import type { Integration, SettingsForm } from "@/server/console/settings";
import { Ic } from "./Icon";
import { Field, Modal, Toggle, useConsole } from "./kit";
import { CardHead, PageHead } from "./view";

const MODES = [["both", "Request + Pay", "Guests can pay the advance to confirm instantly, or send a WhatsApp request."], ["pay", "Pay only", "Removes the request button. Every website booking pays the advance to confirm."]] as const;

export function SettingsPanel({ form, place, integrations }: { form: SettingsForm; place: string; integrations: Integration[] }) {
  const { run, busy } = useConsole();
  const [f, setF] = useState(form);
  const [show, setShow] = useState<Integration | null>(null);
  const set = (p: Partial<SettingsForm>) => setF((x) => ({ ...x, ...p }));
  const text = (k: "whatsapp" | "phone" | "email" | "address", label: string, hint?: string) => <Field label={label} hint={hint}><input value={f[k]} type={k === "email" ? "email" : k === "address" ? "text" : "tel"} onChange={(e) => set({ [k]: e.target.value })} /></Field>;
  const num = (k: "advance" | "holdHours" | "idDays" | "idDaysImported", label: string, min: number, max: number, hint?: string) => <Field label={label} hint={hint}><input type="number" min={min} max={max} value={f[k] || ""} onChange={(e) => set({ [k]: Number(e.target.value) })} /></Field>;
  const pay = integrations.find((i) => i.name === "Razorpay")?.on;
  return (
    <div className="avx avx-page">
      <PageHead
        eyebrow="Admin" title="Settings" text="Property details, booking rules and integrations."
        actions={<><Link className="btn btn--ghost btn--sm" href="/admin/settings/advanced"><Ic n="gear" />Advanced settings</Link><button className="btn btn--saffron btn--sm" type="button" disabled={busy !== null} onClick={() => void run("settings.save", f, "Settings saved")}><Ic n="check" />{busy ? "Saving…" : "Save settings"}</button></>}
      />
      <div className="grid g-2" style={{ marginBottom: "1rem" }}>
        <section className="card">
          <CardHead title="Website booking mode" />
          <div className="form">
            <div className="modes" role="radiogroup" aria-label="Website booking mode">
              {MODES.map(([k, t, d]) => <label key={k} className={`mode${f.bookingMode === k ? " is-on" : ""}`}><input type="radio" name="bmode" checked={f.bookingMode === k} onChange={() => set({ bookingMode: k })} /><b>{t}</b><small>{d}</small></label>)}
            </div>
            {!pay && <p className="info"><Ic n="info" /><span>Online payment needs Razorpay. Until it is connected, the website takes booking requests in both modes.</span></p>}
            <div className="form-2">
              {num("advance", "Default advance (%)", 1, 100, "Can be changed on each booking.")}
              {num("holdHours", "Hold dates while unpaid (hours)", 1, 48, "For links you share with guests.")}
            </div>
            {num("idDays", "Delete ID proofs after check-out (days)", 1, 365, "ID proofs are visible only to Super admin and Manager.")}
            {num("idDaysImported", "Delete imported (past) ID proofs after (days)", 1, 730, "Counted from the import date. Ask your local police station or accountant how long guest ID records must be kept.")}
          </div>
        </section>
        <section className="card">
          <CardHead title="Stay & payment policies" />
          <div className="form">
            <div className="form-2">
              <Field label="Check-in time"><input type="time" value={f.checkIn} onChange={(e) => set({ checkIn: e.target.value })} /></Field>
              <Field label="Check-out time"><input type="time" value={f.checkOut} onChange={(e) => set({ checkOut: e.target.value })} /></Field>
            </div>
            <Field label="Cancellation policy" hint="The wording guests see. The refund rule itself is in Advanced settings."><textarea rows={2} value={f.cancellation} onChange={(e) => set({ cancellation: e.target.value })} /></Field>
            <Toggle checked={f.gst} onChange={(gst) => set({ gst })}>Charge GST (none up to ₹1,000/night, 5% up to ₹7,500, 18% above)</Toggle>
            {f.gst && <Field label="GSTIN" hint="Printed on tax invoices. Needed to charge GST."><input value={f.gstin} maxLength={15} placeholder="15 characters" onChange={(e) => set({ gstin: e.target.value.toUpperCase() })} /></Field>}
            {text("whatsapp", "WhatsApp number")}
            {text("phone", "Call number")}
            {text("email", "Booking email")}
            {text("address", "Address", place)}
          </div>
        </section>
      </div>
      <section className="card" id="integrations" style={{ scrollMarginTop: "6rem" }}>
        <CardHead title="Integrations" text="What the website and this admin connect to. Keys are stored in Vercel, never shown here." />
        <div className="integ">
          {integrations.map((i) => (
            <div className="integ__card" key={i.name}>
              <span className="integ__logo" style={{ ["--c" as string]: `rgb(var(${i.tint}))` }}>{i.logo}</span>
              <div>
                <h4>{i.name}</h4>
                <p>{i.text}</p>
                <span className={`pill pill--${i.on ? (["Webhook missing", "Spend only"].includes(i.status) ? "saffron" : "green") : "red"}`}>{i.status}</span>{" "}
                <button className="btn btn--ghost btn--sm" type="button" onClick={() => setShow(i)}>{i.on ? "Details" : i.button}</button>
              </div>
            </div>
          ))}
        </div>
      </section>
      <Modal open={show !== null} onClose={() => setShow(null)} eyebrow={show?.status} title={show?.name ?? ""}>
        {show && (
          <div className="form">
            <ol style={{ margin: 0, paddingLeft: "1.25rem", display: "grid", gap: ".5rem", listStyle: "decimal" }}>
              {show.steps.map((s) => <li key={s} style={{ overflowWrap: "anywhere" }}>{s}</li>)}
              {show.vars.length > 0 && <li>In Vercel open Settings → Environment Variables, add these for Production, then redeploy:</li>}
            </ol>
            {show.vars.length > 0 && <div className="chips">{show.vars.map((v) => <code className="chip chip--sm" key={v} style={{ cursor: "text", userSelect: "all" }}>{v}</code>)}</div>}
            <div style={{ display: "flex", justifyContent: "flex-end" }}><button className="btn btn--ghost" type="button" onClick={() => setShow(null)}>Close</button></div>
          </div>
        )}
      </Modal>
    </div>
  );
}
