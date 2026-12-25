"use client";

import { useState, type FormEvent } from "react";
import type { DeskSetup, GuestMatch } from "@/server/console/bookings";
import { PURPOSES, whatsappLink } from "@/lib/domain/desk";
import { addDays, todayIST } from "@/lib/dates";
import { Ic } from "../Icon";
import { Field, Modal, copyText, toast, useConsole } from "../kit";
import { clock, inr } from "../format";
import { AdvanceField, GuestLookup, LastStay, PriceSummary, RoomSelect, changeStay, fromGuest, useQuote, type StayForm } from "./parts";

interface Shared {
  id: string; reference: string; url: string; amount: number; balance: number; until: string; purpose: string; phone: string | null; message: string;
}

export function ShareLink({ setup, onClose }: { setup: DeskSetup; onClose: () => void }) {
  const { run, busy } = useConsole();
  const checkIn = addDays(todayIST(), 2);
  const [f, setF] = useState<StayForm>({
    name: "", phone: "", email: "", city: "", roomSlug: setup.rooms.find((r) => r.live)?.slug ?? "", checkIn, checkOut: addDays(checkIn, 1), adults: 2, purpose: PURPOSES[0], advMode: "pct", advValue: setup.advance,
  });
  const [guest, setGuest] = useState<GuestMatch | null>(null);
  const [hold, setHold] = useState(setup.holdHours);
  const [done, setDone] = useState<Shared | null>(null);
  const { quote, error } = useQuote(f);
  const set = (p: Partial<StayForm>) => {
    if (p.phone !== undefined && p.guestId === undefined) setGuest(null);
    setF((v) => changeStay(v, p));
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (error) return toast(error, "error");
    if (quote && !quote.free) return toast("Those dates are not free", "error");
    const { advMode, advValue, ...rest } = f;
    const r = await run<Shared>("booking.share", { ...rest, children: 0, advance: { mode: advMode, value: advValue }, holdHours: hold });
    if (r) setDone(r);
  }

  if (done) {
    return (
      <Modal open onClose={onClose} eyebrow={`${done.reference} · dates held until ${clock(done.until)}`} title="Link ready to share">
        <div className="linkbox">
          <code>{done.url}</code>
          <button className="btn btn--ghost btn--sm" type="button" onClick={() => void copyText(done.url)}>Copy</button>
        </div>
        <div className="kv" style={{ marginTop: ".9rem" }}>
          <div><span>Purpose of visit</span><b>{done.purpose || "—"}</b></div>
          <div><span>Guest pays now</span><b>{inr(done.amount)}</b></div>
          <div><span>Balance at check-in</span><b>{inr(done.balance)}</b></div>
        </div>
        <div style={{ display: "flex", gap: ".5rem", flexWrap: "wrap", marginTop: "1rem" }}>
          <a className="btn btn--saffron" href={whatsappLink(done.phone, done.message) ?? `https://wa.me/?text=${encodeURIComponent(done.message)}`} target="_blank" rel="noopener noreferrer"><Ic n="wa" />Send on WhatsApp</a>
          <a className="btn btn--ghost" href={done.url} target="_blank" rel="noopener noreferrer"><Ic n="eye" />Preview guest page</a>
          <button className="btn btn--ghost" type="button" onClick={onClose}>Done</button>
        </div>
      </Modal>
    );
  }
  return (
    <Modal open onClose={onClose} eyebrow="For phone enquiries" title="Share booking link">
      <form className="form" autoComplete="off" onSubmit={submit}>
        <div className="form-2">
          <GuestLookup value={f.phone} onChange={(phone) => set({ phone })} onPick={(g) => { setGuest(g); setF((v) => changeStay(v, fromGuest(g, setup))); }} />
          <Field label="Guest name (optional)"><input value={f.name} maxLength={120} onChange={(e) => set({ name: e.target.value })} placeholder="Guest fills it if empty" /></Field>
        </div>
        <LastStay guest={guest} />
        <div className="form-2">
          <RoomSelect setup={setup} value={f.roomSlug} onChange={(roomSlug) => set({ roomSlug })} liveOnly />
          <Field label="Purpose of visit"><select value={f.purpose} onChange={(e) => set({ purpose: e.target.value })}>{PURPOSES.map((p) => <option key={p}>{p}</option>)}</select></Field>
        </div>
        <div className="form-2">
          <Field label="Check-in"><input type="date" value={f.checkIn} min={todayIST()} required onChange={(e) => set({ checkIn: e.target.value })} /></Field>
          <Field label="Check-out"><input type="date" value={f.checkOut} min={f.checkIn} required onChange={(e) => set({ checkOut: e.target.value })} /></Field>
        </div>
        <div className="form-2">
          <Field label="Guests"><input type="number" min={1} max={setup.rooms.find((r) => r.slug === f.roomSlug)?.max ?? 12} value={f.adults} onChange={(e) => set({ adults: Math.max(1, Math.round(+e.target.value) || 1) })} /></Field>
          <Field label="Hold dates for" hint="Released automatically if unpaid.">
            <select value={hold} onChange={(e) => setHold(+e.target.value)}>
              {[...new Set([2, 6, 24, setup.holdHours])].sort((a, b) => a - b).map((h) => <option key={h} value={h}>{h} hours</option>)}
            </select>
          </Field>
        </div>
        <AdvanceField f={f} set={set} standard={setup.advance} />
        <PriceSummary q={quote} error={error} f={f} payLabel="Guest pays now" />
        <div style={{ display: "flex", gap: ".5rem", justifyContent: "flex-end" }}>
          <button className="btn btn--ghost" type="button" onClick={onClose}>Cancel</button>
          <button className="btn btn--saffron" type="submit" disabled={busy !== null}><Ic n="link" />{busy ? "Creating…" : "Create link"}</button>
        </div>
      </form>
    </Modal>
  );
}
