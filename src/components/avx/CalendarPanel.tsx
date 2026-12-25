"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { CalendarBar, CalendarUnitLine } from "@/server/console/operations";
import { addDays, dayOfWeek, daysBetween, formatDate } from "@/lib/dates";
import { Ic } from "./Icon";
import { Drawer, Modal, useConsole } from "./kit";
import { PageHead, Pill } from "./view";
import { fd, fdy, inr } from "./format";
import { useDesk } from "./desk/Desk";

const TINT: Record<string, string> = { Enquiry: "--saffron-s", "Pending payment": "--lotus", Confirmed: "--blue-s", "Checked in": "--green-s", Completed: "--mist" };
const tint = (s: string) => ({ ["--c" as string]: `rgb(var(${TINT[s] ?? "--mist"}))` });
const first = (s: string) => s.trim().split(/\s+/)[0] ?? "";
const initials = (s: string) => s.trim().split(/\s+/).map((x) => x[0]).join("").slice(0, 2).toUpperCase();
const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const long = (d: string) => formatDate(d, "en", { weekday: "long", day: "numeric", month: "long" });

export function CalendarPanel({ month, days, units, bars, today, view, openDay, canBlock }: { month: string; days: number; units: CalendarUnitLine[]; bars: CalendarBar[]; today: string; view: "timeline" | "month"; openDay: string; canBlock: boolean }) {
  const { openBooking, newBooking, can } = useDesk();
  const { run, busy } = useConsole();
  const router = useRouter();
  const [day, setDay] = useState<string | null>(openDay || null);
  const [cell, setCell] = useState<{ unit: CalendarUnitLine; date: string } | null>(null);
  useEffect(() => {
    if (openDay) window.history.replaceState(null, "", `/admin/calendar?m=${month}&v=${view}`);
  }, [openDay, month, view]);

  // Long months scroll sideways: start at today, not at the 1st.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current?.querySelector<HTMLElement>(".cal__h.today");
    if (el && box.current) box.current.scrollLeft = el.offsetLeft - box.current.clientWidth / 2;
  }, [view]);

  const start = `${month}-01`;
  const end = addDays(start, days);
  const go = (m: string, v = view, d = "") => router.push(`/admin/calendar?m=${m}&v=${v}${d ? `&day=${d}` : ""}`, { scroll: false });
  const shift = (n: number) => {
    const [y, m] = month.split("-").map(Number);
    const t = y * 12 + (m - 1) + n;
    return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
  };
  const showDay = (d: string) => (d.slice(0, 7) === month ? setDay(d) : go(d.slice(0, 7), view, d));
  const at = (unit: string, d: string) => bars.find((b) => b.unit === unit && b.from <= d && b.to > d);
  const stays = bars.filter((b) => !b.blockId);
  const unit = (id: string) => units.find((u) => u.id === id);

  const book = (u: CalendarUnitLine, d: string) => {
    setCell(null);
    setDay(null);
    newBooking({ roomSlug: u.slug, checkIn: d });
  };
  const block = async (u: CalendarUnitLine, d: string) => {
    setCell(null);
    await run("calendar.block", { unitId: u.id, from: d, nights: 1, reason: "" }, "Date blocked on the website");
  };
  const unblock = (blockId: string, d: string) => run("calendar.unblock", { blockId, day: d }, "Date unblocked");
  const onCell = (u: CalendarUnitLine, d: string) => {
    const b = at(u.id, d);
    if (b?.bookingId) return openBooking(b.bookingId);
    if (b?.blockId) return void (canBlock && unblock(b.blockId, d));
    if (!can.manage && !canBlock) return;
    setCell({ unit: u, date: d });
  };

  const legend = (
    <div className="legend" style={{ marginTop: ".875rem" }}>
      {Object.keys(TINT).map((s) => <span key={s}><i style={tint(s)} />{s}</span>)}
      <span><i style={{ ["--c" as string]: "repeating-linear-gradient(135deg,rgba(30,41,61,.25) 0 3px,transparent 3px 6px)" }} />Blocked</span>
    </div>
  );
  const dates = Array.from({ length: days }, (_, i) => addDays(start, i));
  const lead = (dayOfWeek(start) + 6) % 7;
  const cells = Array.from({ length: Math.ceil((lead + days) / 7) * 7 }, (_, i) => addDays(start, i - lead));

  const move = (label: string, list: CalendarBar[]) => (
    <div>
      <h4 className="mini-h">{label} ({list.length})</h4>
      {list.length ? (
        <ul className="timeline">
          {list.map((b) => (
            <li key={b.bookingId} className="click" role="button" tabIndex={0} onClick={() => openBooking(b.bookingId!)} onKeyDown={(e) => e.key === "Enter" && openBooking(b.bookingId!)}>
              <span className="tl__ic" style={tint(b.status)}><Ic n="bed" /></span>
              <div><b>{b.guest} · {unit(b.unit)?.name}</b><small>{b.reference} · {b.guests} guests · {fd(b.from)} → {fd(b.to)}</small></div>
              <time><Pill s={b.status} /></time>
            </li>
          ))}
        </ul>
      ) : <p className="empty" style={{ padding: ".625rem" }}>None</p>}
    </div>
  );

  return (
    <div className="avx avx-page">
      <PageHead
        eyebrow="Operations" title="Availability" em="calendar"
        text={view === "timeline" ? "Bars are bookings. Click an empty day to block it or add a booking." : "Each day shows who is staying. Click a day for check-ins, check-outs and actions."}
        actions={
          <>
            <div className="seg" role="group" aria-label="Calendar view">
              <button type="button" aria-pressed={view === "timeline"} onClick={() => go(month, "timeline")}>Timeline</button>
              <button type="button" aria-pressed={view === "month"} onClick={() => go(month, "month")}>Month</button>
            </div>
            <button className="btn btn--ghost btn--sm" type="button" aria-label="Previous month" onClick={() => go(shift(-1))}><Ic n="left" /></button>
            <span className="chip" style={{ cursor: "default" }}>{formatDate(start, "en", { month: "long", year: "numeric" })}</span>
            <button className="btn btn--ghost btn--sm" type="button" aria-label="Next month" onClick={() => go(shift(1))}><Ic n="right" /></button>
            <button className="btn btn--ghost btn--sm" type="button" onClick={() => showDay(addDays(today, -1))}>Yesterday</button>
            <button className="btn btn--ghost btn--sm" type="button" onClick={() => showDay(today)}>Today</button>
          </>
        }
      />
      {view === "timeline" ? (
        <section className="card">
          <div className="cal" ref={box} style={{ position: "relative" }}>
            <div className="cal__grid" style={{ ["--days" as string]: days }}>
              <div className="cal__h" style={{ textAlign: "left", paddingLeft: ".875rem" }}>Room</div>
              {dates.map((d, i) => (
                <div key={d} className={`cal__h${d === today ? " today" : dayOfWeek(d) % 6 === 0 ? " we" : ""}`}>{WEEK[(dayOfWeek(d) + 6) % 7].slice(0, 2)}<b>{i + 1}</b></div>
              ))}
              {units.map((u) => (
                <div key={u.id} style={{ display: "contents" }}>
                  <div className="cal__room">{u.name}<small>{inr(u.rate)} · max {u.max}</small></div>
                  {dates.map((d) => {
                    const b = at(u.id, d);
                    const begins = b?.bookingId && (b.from === d || (d === start && b.from < start));
                    const n = begins ? daysBetween(d, b.to < end ? b.to : end) : 0;
                    return (
                      <div
                        key={d} className={`cal__cell${b?.blockId ? " blocked" : ""}`} role="button" tabIndex={b?.bookingId && !begins ? -1 : 0}
                        aria-label={`${u.name}, ${fdy(d)}: ${b ? (b.blockId ? "blocked" : `${b.guest}, ${b.status}`) : "free"}`}
                        title={b ? (b.blockId ? `Blocked${b.reason ? `: ${b.reason}` : ""}${canBlock ? " · click to unblock" : ""}` : undefined) : "Click to block or add booking"}
                        onClick={() => onCell(u, d)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onCell(u, d); } }}
                      >
                        {begins && (
                          <span className={`cal__bar${n === 1 ? " cal__bar--short" : ""}`} title={`${b.reference} · ${b.guest} · ${b.guests} guests · ${b.status}`} style={{ ...tint(b.status), left: "8%", width: `calc(${n * 100}% - 16% + ${n - 1}px)` }}>
                            {n === 1 ? initials(b.guest) : `${first(b.guest)} · ${b.guests}p`}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
          {!units.length && <p className="empty">No active rooms yet. Add one under Rooms &amp; pricing.</p>}
          {legend}
        </section>
      ) : (
        <section className="card">
          <div className="mcal">
            {WEEK.map((w) => <div className="mcal__dow" key={w}>{w}</div>)}
            {cells.map((d) => {
              const here = units.map((u) => ({ u, b: at(u.id, d) })).filter((x) => x.b);
              const free = units.length - here.length;
              const ins = stays.filter((b) => b.from === d).length;
              const outs = stays.filter((b) => b.to === d).length;
              return (
                <div key={d} className={`mcal__day${d.slice(0, 7) !== month ? " out" : ""}${d === today ? " today" : ""}`} role="button" tabIndex={0} aria-label={`${fdy(d)}: ${free} of ${units.length} free`} onClick={() => showDay(d)} onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); showDay(d); } }}>
                  <div className="mcal__top"><b>{Number(d.slice(8))}</b><span className={`mcal__free ${free === 0 ? "full" : free === units.length ? "all" : ""}`}>{free === 0 ? "Full" : free === units.length ? "All free" : `${free} free`}</span></div>
                  {here.map(({ u, b }) => b!.blockId
                    ? <span key={u.id} className="mcal__chip mcal__chip--bl">{first(u.name.replace(/^The /, ""))} · Blocked</span>
                    : <span key={u.id} className="mcal__chip" style={tint(b!.status)} title={`${u.name} · ${b!.guest} · ${b!.status}`} onClick={(e) => { e.stopPropagation(); openBooking(b!.bookingId!); }}>{first(u.name.replace(/^The /, ""))} · {first(b!.guest)} · {b!.guests}p</span>)}
                  {(ins > 0 || outs > 0) && <span className="mcal__io">{ins > 0 && `↘ ${ins} in`}{ins > 0 && outs > 0 && " · "}{outs > 0 && `↗ ${outs} out`}</span>}
                </div>
              );
            })}
          </div>
          {legend}
        </section>
      )}

      <Modal open={cell !== null} onClose={() => setCell(null)} eyebrow={cell && `${cell.unit.name} · ${fdy(cell.date)}`} title="What would you like to do?">
        {cell && (
          <div style={{ display: "flex", gap: ".5rem", flexWrap: "wrap" }}>
            {can.manage && <button className="btn btn--saffron" type="button" onClick={() => book(cell.unit, cell.date)}><Ic n="plus" />Add booking</button>}
            {canBlock && <button className="btn btn--ghost" type="button" disabled={busy !== null} onClick={() => void block(cell.unit, cell.date)}>Block this date</button>}
          </div>
        )}
      </Modal>

      <Drawer
        open={day !== null} onClose={() => setDay(null)} label={day ? long(day) : "Day"}
        head={day && <><span className="ph__eyebrow">{day === today ? "Today" : day === addDays(today, -1) ? "Yesterday" : "Day view"}</span><h2 style={{ fontSize: "1.625rem", fontWeight: 800 }}>{long(day)}</h2></>}
      >
        {day && (
          <>
            {move("Check-ins", stays.filter((b) => b.from === day))}
            {move("Check-outs", stays.filter((b) => b.to === day))}
            <div>
              <h4 className="mini-h">Rooms</h4>
              <div className="rules">
                {units.map((u) => {
                  const b = at(u.id, day);
                  return (
                    <div className="rule" key={u.id}>
                      <span><b>{u.name}</b> · {b ? (b.blockId ? `Blocked${b.reason ? ` (${b.reason})` : ""}` : `${b.guest} (${b.status})`) : "Free"}</span>
                      {b?.bookingId ? <button className="btn btn--ghost btn--sm" type="button" onClick={() => openBooking(b.bookingId!)}>Open</button>
                        : b?.blockId ? canBlock && <button className="btn btn--ghost btn--sm" type="button" disabled={busy !== null} onClick={() => void unblock(b.blockId!, day)}>Unblock</button>
                        : (
                          <span style={{ display: "flex", gap: ".25rem" }}>
                            {can.manage && <button className="btn btn--saffron btn--sm" type="button" onClick={() => book(u, day)}>Book</button>}
                            {canBlock && <button className="btn btn--ghost btn--sm" type="button" disabled={busy !== null} onClick={() => void block(u, day)}>Block</button>}
                          </span>
                        )}
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </Drawer>
    </div>
  );
}
