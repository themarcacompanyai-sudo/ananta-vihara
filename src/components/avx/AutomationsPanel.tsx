"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import type { Automations } from "@/server/services/settings";
import { fillTemplate } from "@/lib/domain/desk";
import { Ic } from "./Icon";
import { Field, Toggle, useConsole } from "./kit";
import { CardHead, PageHead } from "./view";

function Step({ n, title, on, onToggle, children }: { n: number; title: string; on: boolean; onToggle: (on: boolean) => void; children: ReactNode }) {
  return (
    <section className="flow__step card" aria-label={title}>
      <div className="flow__num">{n}</div>
      <div className="flow__body">
        <div className="card__head" style={{ marginBottom: ".625rem" }}><h3>{title}</h3><Toggle checked={on} onChange={onToggle}>{on ? "On" : "Off"}</Toggle></div>
        {children}
      </div>
    </section>
  );
}

export function AutomationsPanel({ saved, connected, email, vars, booking }: { saved: Automations; connected: boolean; email: boolean; vars: Record<string, string>; /** The real booking the preview shows, if there is one. */ booking: string | null }) {
  const { run, busy } = useConsole();
  const [a, setA] = useState(saved);
  const set = <K extends keyof Automations>(k: K, p: Partial<Automations[K]>) => setA((x) => ({ ...x, [k]: { ...x[k], ...p } }));
  const text = (k: keyof Automations, label: string) => <textarea rows={3} aria-label={label} maxLength={1000} value={a[k].text} onChange={(e) => set(k, { text: e.target.value })} />;
  const v = { ...vars, ssid: a.wifi.ssid || "your network", pass: a.wifi.pass || "your password", review_link: a.checkout.review_link || "your review link" };
  const preview: [boolean, string, string][] = [
    [a.welcome.on && a.welcome.whatsapp, a.welcome.text, "11:02 AM"], [a.wifi.on, a.wifi.text, "11:02 AM"], [a.balance.on, a.balance.text, "11:03 AM"], [a.thanks.on, a.thanks.text, "4:18 PM"],
  ];
  return (
    <div className="avx avx-page">
      <PageHead
        eyebrow="Operations" title="Check-in" em="automations" text={<>What happens by itself when you press <b>Check in</b>. Messages go by WhatsApp and email.</>}
        actions={<button className="btn btn--saffron btn--sm" type="button" disabled={busy !== null} onClick={() => void run("automations.save", a, "Automations saved")}><Ic n="check" />{busy ? "Saving…" : "Save automations"}</button>}
      />
      {!connected && (
        <div className="warn" style={{ marginBottom: "1rem" }}>
          <Ic n="alert" />
          <span><b>Needs the WhatsApp Business API</b> from Meta, not the normal WhatsApp app. <Link href="/admin/whatsapp">Connect it here</Link>. Meta approves each message and charges a small fee for it. Until then, each message waits on the booking with a button that opens it in your own WhatsApp, ready to send.{!email && " Email isn't connected yet either."}</span>
        </div>
      )}
      {connected && <p className="hint" style={{ marginBottom: "1rem" }}>If you change a message, send it to Meta again on the <Link href="/admin/whatsapp">WhatsApp page</Link>. Until the new wording is approved, it waits on the booking for you to send.</p>}
      <div className="grid g-21">
        <div className="flow">
          <Step n={1} title="Welcome message" on={a.welcome.on} onToggle={(on) => set("welcome", { on })}>
            <div className="chips" style={{ marginBottom: ".625rem" }}>
              <Toggle checked={a.welcome.whatsapp} onChange={(whatsapp) => set("welcome", { whatsapp })}>WhatsApp</Toggle>
              <Toggle checked={a.welcome.email} onChange={(on) => set("welcome", { email: on })}>Email</Toggle>
            </div>
            {text("welcome", "Welcome message")}
          </Step>
          <Step n={2} title="Wi-Fi details" on={a.wifi.on} onToggle={(on) => set("wifi", { on })}>
            <div className="form-2" style={{ marginBottom: ".625rem" }}>
              <Field label="Network name"><input value={a.wifi.ssid} maxLength={64} onChange={(e) => set("wifi", { ssid: e.target.value })} /></Field>
              <Field label="Password"><input value={a.wifi.pass} maxLength={64} autoComplete="off" onChange={(e) => set("wifi", { pass: e.target.value })} /></Field>
            </div>
            {text("wifi", "Wi-Fi message")}
          </Step>
          <Step n={3} title="Balance payment link (only if balance is due)" on={a.balance.on} onToggle={(on) => set("balance", { on })}>
            {text("balance", "Balance message")}
            <small className="hint">The amount is checked on the booking at check-in. If nothing is due, this step is skipped.</small>
          </Step>
          <Step n={4} title="Reminders until paid" on={a.reminders.on} onToggle={(on) => set("reminders", { on })}>
            <div className="form">
              <Toggle checked={a.reminders.evening_before} onChange={(x) => set("reminders", { evening_before: x })}>Evening before check-out (6 PM)</Toggle>
              <Toggle checked={a.reminders.morning} onChange={(x) => set("reminders", { morning: x })}>Check-out morning (8 AM)</Toggle>
              {text("reminders", "Reminder message")}
              <Field label="If still unpaid at check-out">
                <select value={a.reminders.after} onChange={(e) => set("reminders", { after: e.target.value as "staff" | "daily" })}>
                  <option value="staff">Stop reminders · alert front desk to collect in person (recommended)</option>
                  <option value="daily">Keep sending a daily reminder until paid</option>
                </select>
              </Field>
            </div>
          </Step>
          <Step n={5} title="Payment thank-you" on={a.thanks.on} onToggle={(on) => set("thanks", { on })}>{text("thanks", "Thank-you message")}</Step>
          <Step n={6} title="After check-out: thank-you + Google review request" on={a.checkout.on} onToggle={(on) => set("checkout", { on })}>
            <Field label="Google review link" hint="In Google Business Profile choose Ask for reviews and copy the link."><input type="url" value={a.checkout.review_link} placeholder="https://g.page/r/…" onChange={(e) => set("checkout", { review_link: e.target.value })} /></Field>
            {text("checkout", "Review request message")}
          </Step>
        </div>
        <section className="card card--sandal wa-prev">
          <CardHead title="Preview" text={booking ? `What the guest of ${booking} would receive` : "What a guest with a balance due receives"} />
          <div className="wa">
            {preview.filter(([on]) => on).map(([, t, time], i) => <div className="wa__msg" key={i} style={{ whiteSpace: "pre-line" }}>{fillTemplate(t, v)}<time>{time}</time></div>)}
          </div>
          <p className="hint">Variables: {"{name} {room} {balance} {link} {ssid} {pass} {amount} {phone} {review_link}"}. {booking ? "Nothing is sent from this preview." : "No confirmed booking owes a balance now, so the guest and amounts shown are examples."}</p>
        </section>
      </div>
    </div>
  );
}
