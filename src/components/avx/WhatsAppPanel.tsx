"use client";

import Link from "next/link";
import { useState } from "react";
import type { TemplateState, WaChat, WhatsAppBoard } from "@/server/console/whatsapp";
import type { SubmitResult, WaCheck } from "@/server/services/whatsapp";
import { Ic } from "./Icon";
import { copyText, Field, FormFoot, Modal, Toggle, useConsole } from "./kit";
import { ago, CardHead, PageHead, Pill } from "./view";

const STATE: Record<TemplateState, [string, "green" | "saffron" | "red" | ""]> = {
  approved: ["Approved", "green"], waiting: ["Waiting for Meta", "saffron"], rejected: ["Not accepted", "red"], stopped: ["Stopped by Meta", "red"], new: ["Not sent yet", ""], invalid: ["Needs a change", "red"],
};
const TICKS: Record<string, string> = { sent: "Sent", delivered: "Delivered", read: "Read", failed: "Not delivered" };

function Setup({ b, canRegister }: { b: WhatsAppBoard; canRegister: boolean }) {
  const { run, busy } = useConsole();
  const [check, setCheck] = useState<WaCheck | null>(null);
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState<string | null>(null);
  const missing = b.values.filter((v) => !v.set).length;
  return (
    <section className="card">
      <CardHead title="Connection to Meta" text={missing ? `${missing} of 5 values are still missing on the live site.` : "All five values are in place."}>
        <button className="btn btn--ghost btn--sm" type="button" disabled={!b.connected || busy !== null} onClick={async () => setCheck(await run<WaCheck>("whatsapp.check", {}, "Meta answered", { refresh: false }))}>
          <Ic n="refresh" />{busy === "whatsapp.check" ? "Checking…" : "Check connection"}
        </button>
      </CardHead>
      <ul className="wab__values">
        {b.values.map((v) => <li key={v.name}><Pill s={v.set ? "Added" : "Missing"} tone={v.set ? "green" : "red"} /><span><code>{v.name}</code><small>{v.where}</small></span></li>)}
      </ul>
      {check && (
        <dl className="wab__check">
          <div><dt>Number</dt><dd>{check.number || "Unknown"}</dd></div>
          <div><dt>Name guests see</dt><dd>{check.name || "Not set"}</dd></div>
          <div><dt>State</dt><dd>{check.status === "CONNECTED" ? "Ready to send" : `Not ready (${check.status.replace(/_/g, " ").toLowerCase()})`}</dd></div>
          <div><dt>Quality</dt><dd>{({ GREEN: "Good", YELLOW: "Medium", RED: "Low" } as Record<string, string>)[check.quality] ?? "Not rated yet"}</dd></div>
          <div><dt>Account</dt><dd>{check.account || "Unknown"}</dd></div>
          <div><dt>Replies and delivery reports</dt><dd>{check.webhook ? "Switched on for this account" : "Off: the last two values are missing"}</dd></div>
        </dl>
      )}
      <details className="wab__how" open={missing > 0}>
        <summary>How to connect</summary>
        <ol className="steps-list">
          <li>In your Meta app open <b>Use cases → Connect with customers through WhatsApp → Customize</b>. Under <b>Step 1. Try it out</b> (API Setup), copy the first two values.</li>
          <li>In Meta <b>Business Settings → System users</b>, add an admin system user and give it full control of the app and the WhatsApp account. Generate a token with <code>whatsapp_business_messaging</code> and <code>whatsapp_business_management</code>. The key on the Try it out page stops working after a day, so don&rsquo;t use that one here.</li>
          <li>Add the five values in Vercel → Settings → Environment Variables (Production), then redeploy.</li>
          <li>
            In the same place open <b>Step 2. Production setup → Configure Webhooks</b>. Paste this address and the same verify token, then subscribe to <code>messages</code> and <code>message_template_status_update</code>.
            <span className="wab__url"><code>{b.webhookUrl}</code><button className="btn btn--ghost btn--sm" type="button" onClick={() => void copyText(b.webhookUrl, "Address copied")}>Copy</button></span>
          </li>
          <li>Press <b>Publish</b> in the Meta app. While it says “Unpublished”, guests&rsquo; replies and delivery reports don&rsquo;t reach this page.</li>
          <li>Come back here, press <b>Check connection</b>, then send yourself a test.</li>
          <li>Your real number must not be in use in the normal WhatsApp app. After adding it in Meta, copy its new Phone number ID and press <b>Register number</b>.</li>
        </ol>
      </details>
      <form className="wab__row" onSubmit={(e) => { e.preventDefault(); void run("whatsapp.test", { phone }, "Meta accepted the test. Look at that phone."); }}>
        <Field label="Send a test to"><input type="tel" required value={phone} maxLength={20} placeholder="Your own mobile number" autoComplete="off" onChange={(e) => setPhone(e.target.value)} /></Field>
        <button className="btn btn--saffron" type="submit" disabled={!b.connected || busy !== null}>{busy === "whatsapp.test" ? "Sending…" : "Send test"}</button>
        {canRegister && <button className="btn btn--ghost" type="button" disabled={!b.connected || busy !== null} onClick={() => setPin("")}>Register number</button>}
      </form>
      <Modal open={pin !== null} onClose={() => setPin(null)} eyebrow="WhatsApp" title="Register your number">
        <form className="form" onSubmit={async (e) => { e.preventDefault(); if ((await run("whatsapp.register", { pin }, "Number registered", { refresh: false })) !== null) setPin(null); }}>
          <p>Needed once for a real number, not for Meta&rsquo;s test number. Choose a six-digit PIN. If the number already has a PIN for two-step verification, enter that one.</p>
          <Field label="Six-digit PIN" hint="Write it down. Meta asks for it if you move the number, and this site doesn't keep it."><input inputMode="numeric" pattern="\d{6}" required maxLength={6} autoComplete="off" value={pin ?? ""} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} /></Field>
          <FormFoot onCancel={() => setPin(null)} submit="Register" busy={busy === "whatsapp.register"} />
        </form>
      </Modal>
    </section>
  );
}

function Templates({ b }: { b: WhatsAppBoard }) {
  const { run, busy } = useConsole();
  const [failed, setFailed] = useState<SubmitResult["failed"]>([]);
  const todo = b.templates.filter((t) => t.state === "new").length;
  const submit = async () => {
    const r = await run<SubmitResult>("whatsapp.submit", {}, (d) => (d.sent ? `${d.sent} ${d.sent === 1 ? "message" : "messages"} sent to Meta` : "Nothing new was sent"));
    if (r) setFailed(r.failed);
  };
  return (
    <section className="card">
      <CardHead title="Messages and approval" text="Meta must approve each wording before the site may send it. Until then, the message waits on the booking for you to send.">
        <button className="btn btn--ghost btn--sm" type="button" disabled={!b.connected || busy !== null} onClick={() => void run("whatsapp.sync", {}, "Up to date with Meta")}><Ic n="refresh" />Refresh</button>
        <button className="btn btn--saffron btn--sm" type="button" disabled={!b.connected || !todo || busy !== null} onClick={() => void submit()}>{busy === "whatsapp.submit" ? "Sending…" : "Send to Meta for approval"}</button>
      </CardHead>
      {failed.length > 0 && <div className="warn" role="alert"><Ic n="alert" /><span>{failed.map((f) => <span key={f.label} style={{ display: "block" }}><b>{f.label}:</b> {f.reason}</span>)}</span></div>}
      <ul className="wab__list">
        {b.templates.map((t) => (
          <li key={t.kind}>
            <details>
              <summary><span><b>{t.label}</b><small>{t.when}</small></span><Pill s={STATE[t.state][0]} tone={STATE[t.state][1]} /></summary>
              <p className="wab__text">{t.preview}</p>
              {t.note && <p className="hint">{t.state === "invalid" ? t.note : `Meta's reason: ${t.note}`}</p>}
              {t.marketing && <p className="hint">Meta counts this one as marketing, which costs more per message.</p>}
            </details>
          </li>
        ))}
      </ul>
      <p className="hint">The names and amounts are examples. Change the check-in messages under <Link href="/admin/automations">Automations</Link>; a changed message needs approval again.</p>
    </section>
  );
}

function Alerts({ b }: { b: WhatsAppBoard }) {
  const { run, busy } = useConsole();
  const [confirmations, setConfirmations] = useState(b.confirmations);
  const [on, setOn] = useState(b.alerts.on);
  const [phones, setPhones] = useState(b.alerts.phones.join(", "));
  return (
    <section className="card wab__top">
      <CardHead title="What is sent by itself" text="Both work once the message is approved." />
      <form className="form" onSubmit={(e) => { e.preventDefault(); void run("whatsapp.save", { confirmations, alertsOn: on, phones: phones.split(/[,\n]/) }, "Saved"); }}>
        <Toggle checked={confirmations} onChange={setConfirmations}>Send the booking confirmation to the guest</Toggle>
        <Toggle checked={on} onChange={setOn}>Tell the team about each new booking request</Toggle>
        <Field label="Team mobile numbers" hint="Up to five, with commas between them."><input value={phones} maxLength={140} placeholder="+91 …" autoComplete="off" onChange={(e) => setPhones(e.target.value)} /></Field>
        <div><button className="btn btn--saffron" type="submit" disabled={busy !== null}>{busy === "whatsapp.save" ? "Saving…" : "Save"}</button></div>
      </form>
    </section>
  );
}

const number = (c: string) => (c.startsWith("91") && c.length === 12 ? `+91 ${c.slice(2, 7)} ${c.slice(7)}` : `+${c}`);

function Thread({ c, canOpenBookings }: { c: WaChat; canOpenBookings: boolean }) {
  const { run, busy } = useConsole();
  const [text, setText] = useState("");
  return (
    <div className="wab__thread">
      <header>
        <div><b>{c.name || number(c.contact)}</b><small>{number(c.contact)}</small></div>
        {c.reference && canOpenBookings && <Link className="btn btn--ghost btn--sm" href={`/admin/reservations?open=${encodeURIComponent(c.reference ?? "")}`}>{c.reference}</Link>}
      </header>
      <div className="wa wab__msgs" tabIndex={0} role="log" aria-label={`Messages with ${c.name || number(c.contact)}`}>
        {c.messages.map((m) => (
          <div key={m.id} className={`wa__msg${m.mine ? " wa__msg--mine" : ""}`}>
            {m.body}
            {m.file && <a href={`/api/v1/admin/whatsapp/files/${m.id}`} target="_blank" rel="noopener">Open file</a>}
            {m.error && <small className="wa__err">{m.error}</small>}
            <time dateTime={m.at}>{ago(m.at)}{m.mine && ` · ${TICKS[m.status] ?? "Sent"}`}</time>
          </div>
        ))}
      </div>
      {c.open ? (
        <form className="wab__row" onSubmit={async (e) => { e.preventDefault(); if ((await run("whatsapp.reply", { contact: c.contact, text }, "Sent")) !== null) setText(""); }}>
          <Field label="Your reply"><textarea rows={2} required maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} /></Field>
          <button className="btn btn--saffron" type="submit" disabled={busy !== null || !text.trim()}>{busy === "whatsapp.reply" ? "Sending…" : "Send"}</button>
        </form>
      ) : (
        <p className="hint">WhatsApp allows a reply only within 24 hours of the guest&rsquo;s last message. <a href={`https://wa.me/${c.contact}`} target="_blank" rel="noopener noreferrer">Write from your own WhatsApp</a> instead.</p>
      )}
    </div>
  );
}

function Inbox({ b, canOpenBookings }: { b: WhatsAppBoard; canOpenBookings: boolean }) {
  const { run, router } = useConsole();
  const [open, setOpen] = useState<string | null>(null);
  const chat = b.chats.find((c) => c.contact === open);
  const pick = (c: WaChat) => {
    setOpen(c.contact);
    if (c.unread) void run("whatsapp.seen", { contact: c.contact });
  };
  return (
    <section className="card">
      <CardHead title="Messages with guests" text="Replies to your WhatsApp Business number arrive here, not in the WhatsApp app.">
        <button className="btn btn--ghost btn--sm" type="button" onClick={() => router.refresh()}><Ic n="refresh" />Look for new</button>
      </CardHead>
      {b.chats.length ? (
        <div className="wab__inbox">
          <ul>
            {b.chats.map((c) => {
              const last = c.messages[c.messages.length - 1];
              return (
                <li key={c.contact}>
                  <button type="button" aria-pressed={c.contact === open} onClick={() => pick(c)}>
                    <span><b>{c.name || number(c.contact)}</b><small>{ago(last.at)}</small></span>
                    <span className="wab__last">{last.mine && "You: "}{last.body}</span>
                    {c.unread > 0 && <Pill s={`${c.unread} new`} tone="saffron" />}
                  </button>
                </li>
              );
            })}
          </ul>
          {chat ? <Thread key={chat.contact} c={chat} canOpenBookings={canOpenBookings} /> : <p className="empty">Choose a guest to read the messages.</p>}
        </div>
      ) : (
        <p className="empty"><Ic n="wa" /><br />No messages yet.</p>
      )}
    </section>
  );
}

export function WhatsAppPanel({ b, canRegister, canOpenBookings }: { b: WhatsAppBoard; canRegister: boolean; canOpenBookings: boolean }) {
  const approved = b.templates.filter((t) => t.state === "approved").length;
  return (
    <div className="avx avx-page wab">
      <PageHead
        eyebrow="Operations" title="WhatsApp" em="Business"
        text={!b.connected ? "Not connected yet. Bookings still reach you through the normal WhatsApp button on the site." : `The values from Meta are in place. ${approved} of ${b.templates.length} messages are approved.`}
        actions={<Pill s={b.connected ? "Set up" : "Not connected"} tone={b.connected ? "green" : "red"} />}
      />
      {b.connected ? (
        <>
          <Inbox b={b} canOpenBookings={canOpenBookings} />
          <div className="grid g-2"><Templates b={b} /><Alerts b={b} /></div>
          <Setup b={b} canRegister={canRegister} />
        </>
      ) : (
        <>
          <Setup b={b} canRegister={canRegister} />
          <div className="grid g-2"><Templates b={b} /><Alerts b={b} /></div>
          {b.chats.length > 0 && <Inbox b={b} canOpenBookings={canOpenBookings} />}
        </>
      )}
    </div>
  );
}
