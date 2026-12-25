"use client";

import { useEffect, useRef, useState } from "react";
import type { DeskSetup, GuestMatch } from "@/server/console/bookings";
import { advanceAmount, type AdvanceMode } from "@/lib/domain/desk";
import { addDays, daysBetween, isIsoDate } from "@/lib/dates";
import { apiCall } from "@/components/admin/ApiForm";
import { Ic } from "../Icon";
import { Field } from "../kit";
import { Avatar } from "../view";
import { fd, fdy, inr, plural } from "../format";

export interface StayForm {
  guestId?: string;
  name: string;
  phone: string;
  email: string;
  city: string;
  roomSlug: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  purpose: string;
  advMode: AdvanceMode;
  advValue: number;
}

export interface QuoteResult {
  nights: number;
  subtotal: number;
  tax: number;
  taxPercent: number;
  total: number;
  free: boolean;
  heldBy: string | null;
}

/** Applies a change, keeping check-out after check-in. */
export function changeStay(f: StayForm, patch: Partial<StayForm>): StayForm {
  const next = { ...f, ...patch };
  if (patch.checkIn && isIsoDate(patch.checkIn) && next.checkOut <= patch.checkIn) next.checkOut = addDays(patch.checkIn, 1);
  if (patch.phone !== undefined && patch.guestId === undefined) next.guestId = undefined;
  // 1500 "%" can only mean ₹1,500.
  if (next.advMode === "pct" && next.advValue > 100) next.advMode = "amt";
  return next;
}

/** The server's price and availability for the chosen stay, refreshed as the form changes. */
export function useQuote(f: StayForm): { quote: QuoteResult | null; error: string } {
  const key = JSON.stringify([f.roomSlug, f.checkIn, f.checkOut, f.adults]);
  const [state, setState] = useState<{ key: string; quote: QuoteResult | null; error: string }>({ key: "", quote: null, error: "" });
  const ready = isIsoDate(f.checkIn) && isIsoDate(f.checkOut) && f.checkOut > f.checkIn && f.adults > 0 && Boolean(f.roomSlug);
  useEffect(() => {
    if (!ready) return;
    let live = true;
    const [roomSlug, checkIn, checkOut, adults] = JSON.parse(key) as [string, string, string, number];
    const t = window.setTimeout(() => {
      apiCall<QuoteResult>("/api/v1/admin/console/desk.quote", "POST", { roomSlug, checkIn, checkOut, adults })
        .then((quote) => live && setState({ key, quote, error: "" }))
        .catch((e: Error) => live && setState({ key, quote: null, error: e.message }));
    }, 250);
    return () => {
      live = false;
      window.clearTimeout(t);
    };
  }, [key, ready]);
  if (!ready) return { quote: null, error: f.checkOut <= f.checkIn ? "Check-out must be after check-in" : "" };
  return state.key === key ? { quote: state.quote, error: state.error } : { quote: null, error: "" };
}

export function GuestLookup({ value, onChange, onPick, required }: { value: string; onChange: (v: string) => void; onPick: (g: GuestMatch) => void; required?: boolean }) {
  const [found, setFound] = useState<GuestMatch[]>([]);
  const [open, setOpen] = useState(false);
  const typed = useRef(false);
  const digits = value.replace(/\D/g, "");
  useEffect(() => {
    if (!typed.current || digits.length < 4) return;
    let live = true;
    const t = window.setTimeout(() => {
      apiCall<GuestMatch[]>("/api/v1/admin/console/guests.lookup", "POST", { q: digits.slice(0, 20) })
        .then((g) => {
          if (!live) return;
          setFound(g);
          setOpen(g.length > 0);
        })
        .catch(() => {});
    }, 200);
    return () => {
      live = false;
      window.clearTimeout(t);
    };
  }, [digits]);
  return (
    <div className="field lookup" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}>
      <label htmlFor="desk-phone">Mobile</label>
      <input
        id="desk-phone" name="phone" inputMode="tel" autoComplete="off" placeholder="Type mobile number, repeat guests pop up" value={value} required={required} data-autofocus
        onChange={(e) => {
          typed.current = true;
          if (e.target.value.replace(/\D/g, "").length < 4) setOpen(false);
          onChange(e.target.value);
        }}
      />
      {open && digits.length >= 4 && (
        <div className="lookup__list">
          {found.map((g, i) => (
            <button key={g.id} type="button" className="lookup__item" onClick={() => { typed.current = false; setOpen(false); onPick(g); }}>
              <Avatar name={g.name} i={i} />
              <span>
                <b>{g.name}</b>
                <small>{[g.phone, g.city, plural(g.stays, "stay"), g.last && `last ${fdy(g.last.check_in)}`].filter(Boolean).join(" · ")}</small>
              </span>
              {g.stays > 1 && <span className="pill pill--green pill--plain">Repeat guest</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function LastStay({ guest }: { guest: GuestMatch | null }) {
  if (!guest) return null;
  const l = guest.last;
  return (
    <div className="info">
      <Ic n="users" />
      <span>
        <b>{guest.stays > 1 ? "Repeat guest" : "Existing guest"} · {plural(guest.stays, "stay")}.</b>
        {l && ` Last stay: ${l.room} · ${fd(l.check_in)} → ${fdy(l.check_out)} · ${inr(l.total)}${l.purpose ? ` · ${l.purpose}` : ""}.`}
        {guest.notes && <><br />Note: {guest.notes}</>}
        <br />
        Just set the new dates and purpose.
      </span>
    </div>
  );
}

/** Fills the form from a known guest and their last stay. */
export const fromGuest = (g: GuestMatch, setup: DeskSetup): Partial<StayForm> => ({
  guestId: g.id, phone: g.phone, name: g.name, email: g.email, city: g.city,
  ...(g.last && setup.rooms.some((r) => r.slug === g.last!.roomSlug) ? { roomSlug: g.last.roomSlug } : {}),
  ...(g.last ? { adults: g.last.adults } : {}),
});

export function AdvanceField({ f, set, standard }: { f: StayForm; set: (p: Partial<StayForm>) => void; standard: number }) {
  return (
    <div className="field">
      <span className="field__label">Advance to collect</span>
      <div className="adv">
        <select aria-label="Advance type" value={f.advMode} onChange={(e) => set({ advMode: e.target.value as AdvanceMode })}>
          <option value="pct">% of total</option>
          <option value="amt">Fixed ₹</option>
        </select>
        <input type="number" min={0} aria-label="Advance value" value={f.advValue} onChange={(e) => set({ advValue: Math.max(0, Math.round(+e.target.value) || 0) })} />
      </div>
      <small>Default is {standard}% (change it in Settings).</small>
    </div>
  );
}

export function RoomSelect({ setup, value, onChange, liveOnly }: { setup: DeskSetup; value: string; onChange: (v: string) => void; liveOnly?: boolean }) {
  return (
    <Field label="Room">
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {setup.rooms.filter((r) => !liveOnly || r.live).map((r) => (
          <option key={r.slug} value={r.slug}>{r.name} · {inr(r.rate)}{r.live ? "" : " (hidden)"}</option>
        ))}
      </select>
    </Field>
  );
}

export function PriceSummary({ q, error, f, payLabel = "Advance" }: { q: QuoteResult | null; error: string; f: StayForm; payLabel?: string }) {
  if (error) return <div className="warn"><Ic n="alert" /><span>{error}</span></div>;
  const adv = q ? advanceAmount(q.total, f.advMode, f.advValue) : 0;
  return (
    <div className="kv" aria-live="polite" style={{ opacity: q ? 1 : 0.5 }}>
      <div><span>Room · {plural(q?.nights ?? daysBetween(f.checkIn, f.checkOut), "night")}</span><b>{q ? inr(q.subtotal) : "…"}</b></div>
      {(!q || q.tax > 0) && <div><span>GST{q ? ` (${q.taxPercent}%)` : ""}</span><b>{q ? inr(q.tax) : "…"}</b></div>}
      <div className="total"><span>Total</span><b>{q ? inr(q.total) : "…"}</b></div>
      <div><span>{payLabel}</span><b>{q ? inr(adv) : "…"}</b></div>
      <div><span>Balance at check-in</span><b>{q ? inr(q.total - adv) : "…"}</b></div>
      {q && !q.free && <div style={{ color: "rgb(var(--red))", fontWeight: 600 }}>{q.heldBy ? `Already held by ${q.heldBy} on some of these dates.` : "Blocked on the calendar on some of these dates."}</div>}
    </div>
  );
}
