"use client";

import Link from "next/link";
import { useState } from "react";
import type { GuestLine } from "@/server/console/operations";
import { whatsappLink } from "@/lib/domain/desk";
import { Ic } from "./Icon";
import { Drawer, Field, useConsole } from "./kit";
import { Avatar, PageHead, Pill } from "./view";
import { fd, fdy, inr, mask } from "./format";
import { useDesk } from "./desk/Desk";

interface Detail {
  id: string; name: string; phone: string; city: string; email: string; notes: string;
  bookings: { id: string; reference: string; status: string; check_in: string; check_out: string; purpose: string; room: string; paid: number }[];
}
const GONE = ["Cancelled", "Expired", "Enquiry", "Pending payment"];

export function GuestsPanel({ rows, total, repeats, search, canEdit }: { rows: GuestLine[]; total: number; repeats: number; search: string; canEdit: boolean }) {
  const { openBooking, newBooking, can } = useDesk();
  const { run, busy } = useConsole();
  const [g, setG] = useState<Detail | null>(null);
  const open = async (id: string) => setG(await run<Detail>("guests.detail", { id }, undefined, { refresh: false, key: id }));
  const stays = g?.bookings.filter((b) => !GONE.includes(b.status)) ?? [];
  return (
    <div className="avx avx-page">
      <PageHead
        eyebrow="Operations" title="Guests" text={`${total} guest${total === 1 ? "" : "s"} · ${repeats} repeat guest${repeats === 1 ? "" : "s"}.`}
        actions={<a className="btn btn--ghost btn--sm" href={`/api/v1/admin/reports/guests${search ? `?q=${encodeURIComponent(search)}` : ""}`}><Ic n="log" />Export CSV</a>}
      />
      <section className="card">
        <form className="sortbar" style={{ marginBottom: ".875rem" }} role="search">
          <input name="q" type="search" defaultValue={search} placeholder="Name, town, email or phone" aria-label="Search guests" style={{ minWidth: "min(18rem,100%)" }} />
          <button className="btn btn--ghost btn--sm" type="submit"><Ic n="search" />Search</button>
          {search && <Link className="linkbtn" href="/admin/guests">Clear</Link>}
        </form>
        <div className="tbl-wrap">
          <table>
            <thead><tr><th>Guest</th><th>Phone</th><th className="num">Stays</th><th className="num">Total paid</th><th>Last stay</th><th>Tags</th></tr></thead>
            <tbody>
              {rows.map((x, i) => (
                <tr key={x.id} className="click" tabIndex={0} aria-label={`Open ${x.name}`} onClick={() => void open(x.id)} onKeyDown={(e) => e.key === "Enter" && void open(x.id)}>
                  <td><span className="cell-guest"><Avatar name={x.name} i={i} /><span><b>{x.name}</b><small>{x.city || x.email}</small></span></span></td>
                  <td>{mask(x.phone)}</td>
                  <td className="num"><b>{x.stays}</b></td>
                  <td className="num">{inr(x.spent)}</td>
                  <td>{x.last ? fdy(x.last) : "—"}</td>
                  <td><span style={{ display: "flex", gap: ".25rem", flexWrap: "wrap" }}>{x.stays > 1 && <Pill s="Repeat" tone="green" plain />}{x.largest > 2 ? <Pill s="Family" plain /> : x.largest === 2 && <Pill s="Couple" plain />}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!rows.length && <p className="empty">{search ? "No guest matches that search." : "Guests appear here after their first confirmed booking."}</p>}
        {total > rows.length && <p className="hint">Showing the latest {rows.length}. Search or export to see everyone.</p>}
      </section>

      <Drawer
        open={g !== null} onClose={() => setG(null)} label={g?.name ?? "Guest"}
        head={g && <><span className="ph__eyebrow">Guest</span><h2 style={{ fontSize: "1.625rem", fontWeight: 800 }}>{g.name}</h2><p style={{ margin: ".25rem 0 0", color: "rgb(var(--muted))" }}>{[g.city, g.phone, g.email].filter(Boolean).join(" · ")}</p></>}
        foot={g && (
          <>
            {g.phone && <a className="btn btn--saffron" href={whatsappLink(g.phone, "") ?? undefined} target="_blank" rel="noopener noreferrer"><Ic n="wa" />WhatsApp</a>}
            {can.manage && <button className="btn btn--ghost" type="button" onClick={() => { const id = g.id; setG(null); newBooking({ guestId: id }); }}><Ic n="plus" />New booking for guest</button>}
          </>
        )}
      >
        {g && (
          <>
            <div className="kv"><div><span>Stays</span><b>{stays.length}</b></div><div><span>Total paid</span><b>{inr(g.bookings.reduce((a, b) => a + b.paid, 0))}</b></div></div>
            <h4 style={{ fontSize: "1rem" }}>Booking history</h4>
            <ul className="timeline">
              {g.bookings.map((b) => (
                <li key={b.id} className="click" role="button" tabIndex={0} onClick={() => openBooking(b.id)} onKeyDown={(e) => e.key === "Enter" && openBooking(b.id)}>
                  <span className="tl__ic"><Ic n="bed" /></span>
                  <div><b>{b.room} · {fd(b.check_in)} → {fd(b.check_out)}</b><small>{b.reference}{b.purpose && ` · ${b.purpose}`}</small></div>
                  <time><Pill s={b.status} /></time>
                </li>
              ))}
            </ul>
            <Field label="Guest notes">
              <textarea key={g.id} defaultValue={g.notes} disabled={!canEdit || busy === "guests.note"} maxLength={2000} placeholder="Preferences, elderly parents, dietary needs…" onBlur={async (e) => { const note = e.target.value; if (note !== g.notes && await run("guests.note", { id: g.id, note }, "Guest note saved", { refresh: false })) setG((x) => x && { ...x, notes: note }); }} />
            </Field>
          </>
        )}
      </Drawer>
    </div>
  );
}
