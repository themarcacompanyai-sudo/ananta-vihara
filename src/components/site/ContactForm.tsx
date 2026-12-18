"use client";
import {track} from "@/components/site/PageViewTracker";

import { useState } from "react";
import { Loader2, Send } from "lucide-react";
import type { Dictionary } from "@/lib/i18n";

export function ContactForm({ dict, booking, search }: { dict: Dictionary["contact"]; booking: Dictionary["booking"]; search: Dictionary["search"] }) {
  const [v, setV] = useState({ name: "", email: "", phone: "", checkIn: "", checkOut: "", guests: "", message: "", website: "" });
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);
  if (state === "sent")
    return (
      <p role="status" className="bg-forest p-8 font-display text-2xl text-ivory">
        {dict.thanks}
      </p>
    );
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV({ ...v, [k]: e.target.value });
  return (
    <form
      className="grid gap-5 sm:grid-cols-2"
      onSubmit={async (e) => {
        e.preventDefault();
        setState("sending");
        setError(null);
        const res = await fetch("/api/v1/contact", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ ...v, guests: v.guests ? Number(v.guests) : undefined }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(json?.error?.details?.issues?.[0]?.message ?? json?.error?.message ?? "Error");
          setState("idle");
        } else {if(v.checkIn||v.checkOut||v.guests)track("enquiry"); setState("sent");}
      }}
    >
      <label className="block sm:col-span-2">
        <span className="field-label">{dict.name} *</span>
        <input className="field" required minLength={2} value={v.name} onChange={set("name")} autoComplete="name" />
      </label>
      <label className="block">
        <span className="field-label">{booking.phone}</span>
        <input className="field" type="tel" value={v.phone} onChange={set("phone")} autoComplete="tel" />
      </label>
      <label className="block">
        <span className="field-label">{booking.email}</span>
        <input className="field" type="email" value={v.email} onChange={set("email")} autoComplete="email" />
      </label>
      <label className="block">
        <span className="field-label">{search.checkIn}</span>
        <input className="field" type="date" value={v.checkIn} onChange={set("checkIn")} />
      </label>
      <label className="block">
        <span className="field-label">{search.checkOut}</span>
        <input className="field" type="date" value={v.checkOut} onChange={set("checkOut")} min={v.checkIn || undefined} />
      </label>
      <label className="block sm:col-span-2">
        <span className="field-label">{dict.message}</span>
        <textarea className="field min-h-36" maxLength={3000} value={v.message} onChange={set("message")} />
      </label>
      <input tabIndex={-1} aria-hidden className="hidden" value={v.website} onChange={set("website")} autoComplete="off" />
      {error && (
        <p role="alert" className="text-sm text-red-800 sm:col-span-2">
          {error}
        </p>
      )}
      <button type="submit" className="btn btn-forest sm:col-span-2 sm:justify-self-start" disabled={state === "sending" || (!v.email && !v.phone)}>
        {state === "sending" ? <Loader2 size={16} className="animate-spin" /> : <Send size={14} />} {dict.send}
      </button>
    </form>
  );
}
