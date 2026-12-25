"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { BookingFilterName, BookingLine, BookingSort } from "@/server/console/bookings";
import { Ic } from "./Icon";
import { useConsole } from "./kit";
import { Avatar, PageHead, Pill } from "./view";
import { fd, inr, istDay, plural } from "./format";
import { useDesk } from "./desk/Desk";

const SORTS: [BookingSort, string][] = [["cin", "Check-in date"], ["created", "Booked on"], ["total", "Total amount"], ["balance", "Balance due"], ["guest", "Guest name"], ["room", "Room"], ["status", "Status"]];

export function BookingsPanel({ lines, counts, ins, outs, batch, filter, sort, dir, search }: {
  lines: BookingLine[]; counts: Record<BookingFilterName, number>; ins: number; outs: number; batch: { id: string; file_name: string; rows_imported: number } | null;
  filter: BookingFilterName; sort: BookingSort; dir: 1 | -1; search: string;
}) {
  const { openBooking, newBooking, shareLink, importBookings, can } = useDesk();
  const { run, busy } = useConsole();
  const router = useRouter();
  const [more, setMore] = useState(false);
  const href = (p: { f?: string; s?: string; d?: 1 | -1 | null; q?: string }) => {
    const u = new URLSearchParams();
    const q = p.q ?? search;
    if (q) u.set("q", q);
    u.set("f", p.f ?? filter);
    const s = p.s ?? sort;
    if (s !== "cin") u.set("s", s);
    const d = p.d === undefined ? (p.f && p.f !== filter ? null : dir) : p.d;
    if (d) u.set("d", d > 0 ? "asc" : "desc");
    return `/admin/reservations?${u}`;
  };
  const th = (k: BookingSort, label: string, num = false) => (
    <th className={`sortable${num ? " num" : ""}`} aria-sort={sort === k ? (dir > 0 ? "ascending" : "descending") : "none"}>
      <button type="button" onClick={() => router.push(href({ s: k, d: sort === k ? (dir > 0 ? -1 : 1) : 1 }))}>
        {label}
        <span className="arr">{sort === k ? (dir > 0 ? "↑" : "↓") : "↕"}</span>
      </button>
    </th>
  );
  return (
    <div className="avx avx-page">
      <PageHead
        eyebrow="Operations" title="Bookings"
        text={`${plural(ins, "check-in")} and ${plural(outs, "check-out")} today. Click any booking to confirm, collect payment or check in.`}
        actions={can.manage && (
          <>
            {batch && (
              <span className="pill pill--blue pill--plain imp-pill">
                Imported {batch.rows_imported} from {batch.file_name || "a sheet"} ·{" "}
                <button className="linkbtn" type="button" disabled={busy !== null} onClick={() => window.confirm(`Remove the ${batch.rows_imported} imported bookings?`) && void run("import.undo", { id: batch.id }, "Import undone")}>Undo</button>
              </span>
            )}
            <button className={`btn btn--ghost btn--sm${more ? "" : " hide-m"}`} type="button" onClick={importBookings}><Ic n="upload" />Import bookings</button>
            <button className={`btn btn--ghost btn--sm${more ? "" : " hide-m"}`} type="button" onClick={shareLink}><Ic n="link" />Share booking link</button>
            <button className="btn btn--ghost btn--sm more-m" type="button" aria-expanded={more} onClick={() => setMore(!more)}>⋯ More</button>
            <button className="btn btn--saffron btn--sm" type="button" onClick={() => newBooking()}><Ic n="plus" />New booking</button>
          </>
        )}
      />
      <section className="card">
        <div className="card__head card__head--wrap">
          <div className="chips">
            {(Object.keys(counts) as BookingFilterName[]).map((k) => (
              <Link key={k} className="chip" href={href({ f: k, d: null })} aria-current={k === filter ? "page" : undefined} aria-pressed={k === filter} role="button">{k} <b>{counts[k]}</b></Link>
            ))}
          </div>
          <div className="sortbar">
            <label htmlFor="bsort">Sort by</label>
            <select id="bsort" value={sort} onChange={(e) => router.push(href({ s: e.target.value, d: null }))}>{SORTS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            <button className="dirbtn" type="button" aria-label={dir > 0 ? "Ascending, click for descending" : "Descending, click for ascending"} onClick={() => router.push(href({ d: dir > 0 ? -1 : 1 }))}>{dir > 0 ? "↑ Asc" : "↓ Desc"}</button>
          </div>
        </div>
        {search && <p className="hint" style={{ marginBottom: ".75rem" }}>Showing matches for “{search}”. <Link className="linkbtn" href={href({ q: "" })}>Clear search</Link></p>}
        <div className="tbl-wrap">
          <table>
            <thead>
              <tr>{th("created", "Booking")}{th("guest", "Guest")}{th("room", "Room")}{th("cin", "Stay")}<th>Source</th>{th("total", "Total", true)}{th("balance", "Paid · Balance", true)}{th("status", "Status")}</tr>
            </thead>
            <tbody>
              {lines.map((b, i) => (
                <tr key={b.id} className="click" tabIndex={0} onClick={() => openBooking(b.id)} onKeyDown={(e) => e.key === "Enter" && openBooking(b.id)} aria-label={`Open booking ${b.reference}`}>
                  <td><b>{b.reference}</b><small>{fd(istDay(b.created_at))}{b.purpose ? ` · ${b.purpose}` : ""}{b.is_demo ? " · demo" : ""}</small></td>
                  <td>
                    <span className="cell-guest">
                      <Avatar name={b.guest} i={i} />
                      <span><b>{b.guest}</b><small>{b.city ? `${b.city} · ` : ""}{plural(b.guests, "guest")}{b.repeat && <> · <span className="rep">Repeat</span></>}</small></span>
                    </span>
                  </td>
                  <td>{b.room}</td>
                  <td><b>{fd(b.check_in)} → {fd(b.check_out)}</b><small>{plural(b.nights, "night")}</small></td>
                  <td>{b.source}</td>
                  <td className="num"><b>{inr(b.total)}</b></td>
                  <td className="num">{b.paid >= b.total ? <Pill s="Paid" plain /> : b.paid > 0 ? <>{inr(b.paid)}<small className="due">{inr(b.total - b.paid)} due</small></> : <span style={{ color: "rgb(var(--muted))" }}>—</span>}</td>
                  <td><Pill s={b.status} /></td>
                </tr>
              ))}
              {!lines.length && <tr><td colSpan={8} className="empty">No bookings match.</td></tr>}
            </tbody>
          </table>
        </div>
        {lines.length === 200 && <p className="hint" style={{ marginTop: ".75rem" }}>Showing the first 200. Search or filter to narrow it down.</p>}
      </section>
    </div>
  );
}
