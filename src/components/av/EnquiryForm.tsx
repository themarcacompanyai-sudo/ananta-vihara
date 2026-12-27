"use client";

import { useState } from "react";
import { Icon } from "./Icons";
import { prepareWhatsApp } from "@/components/booking/whatsapp-tab";
import { fill, waLink, type AvCopy } from "./copy";

/** "Check availability" from the approved design: saved as a real enquiry, then sent on WhatsApp. */
export function EnquiryForm({ copy, rooms, whatsapp, errorText }: { copy: AvCopy["contact"]; rooms: { slug: string; label: string }[]; whatsapp: string; errorText: string }) {
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<{ name: string; wa: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const get = (k: string) => String(f.get(k) ?? "").trim();
    const room = rooms.find((r) => r.slug === get("room"))?.label ?? copy.notSure;
    const message = [`${copy.room}: ${room}`, get("message")].filter(Boolean).join("\n");
    const wa = whatsapp ? prepareWhatsApp(copy.sending) : null;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          kind: Number(get("guests")) > 6 ? "group" : "general",
          name: get("name"),
          phone: get("phone"),
          message,
          checkIn: get("checkin"),
          checkOut: get("checkout"),
          guests: Number(get("guests")) || undefined,
          website: get("website"),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error?.details?.issues?.[0]?.message ?? json?.error?.message ?? errorText);
      const lines = [
        `Hi Ananta Vihara! Booking enquiry:`,
        `Name: ${get("name")}`,
        `Phone: ${get("phone")}`,
        get("checkin") && `Check-in: ${get("checkin")}`,
        get("checkout") && `Check-out: ${get("checkout")}`,
        `Room: ${room}`,
        `Guests: ${get("guests")}`,
        get("message") && `Message: ${get("message")}`,
      ].filter(Boolean);
      const link = whatsapp ? waLink(whatsapp, lines.join("\n")) : "";
      setSent({ name: get("name"), wa: link });
      wa?.open(link);
    } catch (err) {
      wa?.cancel();
      setError(err instanceof Error ? err.message : errorText);
    } finally {
      setBusy(false);
    }
  }

  if (sent)
    return (
      <div className="form form--sent" role="status" data-av-reveal style={{ ["--i" as string]: 1 }}>
        <span className="bk__tick">
          <Icon id="i-check" />
        </span>
        <h3 className="form__title">{copy.formTitle}</h3>
        <p>{fill(copy.sent, { name: sent.name })}</p>
        {sent.wa && (
          <a className="btn btn--saffron" href={sent.wa} target="_blank" rel="noopener">
            <Icon id="i-wa" />
            {copy.alsoWa}
          </a>
        )}
      </div>
    );

  return (
    <form className="form" onSubmit={submit} data-av-reveal style={{ ["--i" as string]: 1 }}>
      <h3 className="form__title">{copy.formTitle}</h3>
      <div className="form__row">
        <div className="pfield">
          <label htmlFor="f-name">{copy.name}</label>
          <input id="f-name" name="name" autoComplete="name" required minLength={2} />
        </div>
        <div className="pfield">
          <label htmlFor="f-phone">{copy.phone}</label>
          <input id="f-phone" name="phone" type="tel" autoComplete="tel" required pattern="\+?[0-9 ()\-]{8,20}" />
        </div>
      </div>
      <div className="form__row">
        <div className="pfield">
          <label htmlFor="f-in">{copy.checkIn}</label>
          <input id="f-in" name="checkin" type="date" />
        </div>
        <div className="pfield">
          <label htmlFor="f-out">{copy.checkOut}</label>
          <input id="f-out" name="checkout" type="date" />
        </div>
      </div>
      <div className="form__row">
        <div className="pfield">
          <label htmlFor="f-room">{copy.room}</label>
          <select id="f-room" name="room" defaultValue="">
            {rooms.map((r) => (
              <option key={r.slug} value={r.slug}>
                {r.label}
              </option>
            ))}
            <option value="">{copy.notSure}</option>
          </select>
        </div>
        <div className="pfield">
          <label htmlFor="f-guests">{copy.guests}</label>
          <input id="f-guests" name="guests" type="number" min={1} max={50} defaultValue={2} />
        </div>
      </div>
      <div className="pfield">
        <label htmlFor="f-msg">{copy.message}</label>
        <textarea id="f-msg" name="message" placeholder={copy.messagePh} maxLength={2500} />
      </div>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="visually-hidden" />
      {error && (
        <p className="bk__error" role="alert">
          {error}
        </p>
      )}
      <button className="btn" type="submit" disabled={busy}>
        <Icon id="i-wa" />
        {busy ? copy.sending : copy.send}
      </button>
      <p className="form__note">{copy.note}</p>
    </form>
  );
}
