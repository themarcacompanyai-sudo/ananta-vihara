"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { DeskSetup, GuestMatch } from "@/server/console/bookings";
import { MANUAL_METHODS, PURPOSES, SOURCE_LABEL, type BookingSource, type ManualMethod } from "@/lib/domain/desk";
import { addDays, todayIST } from "@/lib/dates";
import { Ic } from "../Icon";
import { Field, Modal, Toggle, toast, useConsole } from "../kit";
import { AdvanceField, GuestLookup, LastStay, PriceSummary, RoomSelect, changeStay, fromGuest, useQuote, type StayForm } from "./parts";

export interface NewBookingStart {
  guestId?: string;
  checkIn?: string;
  checkOut?: string;
  roomSlug?: string;
  lead?: { id: string; source: string; sourceKey: BookingSource; name: string; phone: string; email?: string; guests?: number; purpose?: string };
}

const SOURCES: BookingSource[] = ["website", "website_enquiry", "link", "whatsapp", "phone", "walk_in", "meta_ads", "google_ads", "ota"];

export function NewBooking({ setup, start, canCollect, onClose, onCreated }: { setup: DeskSetup; start: NewBookingStart; canCollect: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const { run, busy } = useConsole();
  const { lead } = start;
  const [f, setF] = useState<StayForm>(() => {
    const checkIn = start.checkIn ?? addDays(todayIST(), 1);
    return {
      name: lead?.name ?? "", phone: lead?.phone ?? "", email: lead?.email ?? "", city: "", roomSlug: start.roomSlug ?? setup.rooms[0]?.slug ?? "",
      checkIn, checkOut: start.checkOut ?? addDays(checkIn, 1), adults: lead?.guests ?? 2, purpose: lead?.purpose || PURPOSES[0], advMode: "pct", advValue: setup.advance,
    };
  });
  const [guest, setGuest] = useState<GuestMatch | null>(null);
  const [source, setSource] = useState<BookingSource>(lead?.sourceKey ?? "phone");
  const [received, setReceived] = useState(canCollect);
  const [method, setMethod] = useState<ManualMethod>("upi_manual");
  const { quote, error } = useQuote(f);
  const set = (p: Partial<StayForm>) => {
    if (p.phone !== undefined && p.guestId === undefined) setGuest(null);
    setF((v) => changeStay(v, p));
  };
  const pick = (g: GuestMatch) => {
    setGuest(g);
    setF((v) => changeStay(v, fromGuest(g, setup)));
  };

  // Started from a guest's page: fill in what we know about them.
  const { guestId } = start;
  useEffect(() => {
    if (!guestId) return;
    let live = true;
    void run<GuestMatch>("guests.pick", { id: guestId }, undefined, { refresh: false }).then((g) => {
      if (!live || !g) return;
      setGuest(g);
      setF((v) => changeStay(v, fromGuest(g, setup)));
    });
    return () => {
      live = false;
    };
  }, [guestId, run, setup]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (error) return toast(error, "error");
    if (received && quote && !quote.free) return toast("Dates clash with another booking", "error");
    if (f.phone.replace(/\D/g, "").length < 10) return toast("Enter a 10-digit mobile number", "error");
    const { advMode, advValue, ...rest } = f;
    const b = await run<{ id: string; reference: string; repeat: boolean }>(
      "booking.create",
      { ...rest, children: 0, advance: { mode: advMode, value: advValue }, source, advanceReceived: received, method, leadId: lead?.id },
      (d) => `Booking ${d.reference} created${d.repeat ? " · linked to repeat guest" : ""}`,
    );
    if (!b) return;
    onClose();
    onCreated(b.id);
  }

  const max = setup.rooms.find((r) => r.slug === f.roomSlug)?.max ?? 12;
  const purposes = [...new Set([...PURPOSES, ...(f.purpose ? [f.purpose] : [])])];
  return (
    <Modal open onClose={onClose} eyebrow={lead ? `From lead · ${lead.source}` : "Manual booking"} title="New booking">
      <form className="form" autoComplete="off" onSubmit={submit}>
        <div className="form-2">
          <GuestLookup value={f.phone} onChange={(phone) => set({ phone })} onPick={pick} required />
          <Field label="Guest name"><input value={f.name} onChange={(e) => set({ name: e.target.value })} required minLength={2} maxLength={120} placeholder="Full name" /></Field>
        </div>
        <LastStay guest={guest} />
        <div className="form-2">
          <Field label="Email (optional)"><input type="email" value={f.email} onChange={(e) => set({ email: e.target.value })} /></Field>
          <Field label="City"><input value={f.city} maxLength={80} onChange={(e) => set({ city: e.target.value })} /></Field>
        </div>
        <div className="form-2">
          <RoomSelect setup={setup} value={f.roomSlug} onChange={(roomSlug) => set({ roomSlug })} />
          <Field label="Guests"><input type="number" min={1} max={max} value={f.adults} onChange={(e) => set({ adults: Math.max(1, Math.round(+e.target.value) || 1) })} /></Field>
        </div>
        <div className="form-2">
          <Field label="Check-in"><input type="date" value={f.checkIn} min={todayIST()} required onChange={(e) => set({ checkIn: e.target.value })} /></Field>
          <Field label="Check-out"><input type="date" value={f.checkOut} min={f.checkIn} required onChange={(e) => set({ checkOut: e.target.value })} /></Field>
        </div>
        <div className="form-2">
          <Field label="Source">
            <select value={source} onChange={(e) => setSource(e.target.value as BookingSource)}>
              {SOURCES.map((s) => <option key={s} value={s}>{SOURCE_LABEL[s]}</option>)}
            </select>
          </Field>
          <Field label="Purpose of this visit">
            <select value={f.purpose} onChange={(e) => set({ purpose: e.target.value })}>{purposes.map((p) => <option key={p}>{p}</option>)}</select>
          </Field>
        </div>
        <div className="form-2">
          <AdvanceField f={f} set={set} standard={setup.advance} />
          <div className="field">
            <span className="field__label">Payment now</span>
            <Toggle checked={received} onChange={setReceived} disabled={!canCollect} style={{ minHeight: "2.9rem" }}>Advance received</Toggle>
            {received ? (
              <select aria-label="Paid by" value={method} onChange={(e) => setMethod(e.target.value as ManualMethod)}>
                {Object.entries(MANUAL_METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            ) : (
              <small>Off = saved as Enquiry until paid.</small>
            )}
          </div>
        </div>
        <PriceSummary q={quote} error={error} f={f} />
        <div style={{ display: "flex", gap: ".5rem", justifyContent: "flex-end", flexWrap: "wrap" }}>
          <button className="btn btn--ghost" type="button" onClick={onClose}>Cancel</button>
          <button className="btn btn--saffron" type="submit" disabled={busy !== null}><Ic n="check" />{busy === "booking.create" ? "Creating…" : "Create booking"}</button>
        </div>
      </form>
    </Modal>
  );
}
