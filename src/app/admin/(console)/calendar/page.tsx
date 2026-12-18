import Link from "next/link";
import { requireStaffPage } from "@/server/auth/session";
import { calendarGrid, type CalendarEntry } from "@/server/services/inventory";
import { addDays, daysBetween, dayOfWeek, formatDate, isIsoDate, todayIST } from "@/lib/dates";
import { Card, PageHeader } from "@/components/admin/ui";

export const metadata = { title: "Booking calendar" };

const SPANS = [14, 21, 31] as const;
const DOW = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

const TONE: Record<string, string> = {
  confirmed: "bg-emerald text-white",
  checked_in: "bg-forest text-white",
  checked_out: "bg-stone/40 text-charcoal",
  requested: "bg-gold/70 text-charcoal",
  pending_payment: "bg-gold/30 text-charcoal border border-dashed border-gold",
  hold: "bg-gold/30 text-charcoal border border-dashed border-gold",
  block: "bg-[repeating-linear-gradient(45deg,#e7dfd2,#e7dfd2_6px,#d8cdbb_6px,#d8cdbb_12px)] text-charcoal",
};

function label(e: CalendarEntry) {
  if (e.kind === "block") return `${(e.block_kind ?? "block").replace(/_/g, " ")}${e.block_reason ? ` · ${e.block_reason}` : ""}`;
  return `${e.guest_name ?? "Guest"} · ${e.reference ?? ""}`;
}

export default async function CalendarPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const staff = await requireStaffPage("bookings.view");
  const sp = await searchParams;
  const today = todayIST();
  const start = sp.start && isIsoDate(sp.start) ? sp.start : addDays(today, -2);
  const days = SPANS.includes(Number(sp.days) as (typeof SPANS)[number]) ? Number(sp.days) : 21;
  const grid = await calendarGrid(start, days);
  const dates = Array.from({ length: days }, (_, i) => addDays(start, i));
  const canBook = staff.permissions.has("bookings.manage");
  const nav = (s: string, d = days) => `/admin/calendar?start=${s}&days=${d}`;
  const cols = `minmax(150px,180px) repeat(${days}, minmax(38px, 1fr))`;
  const byUnit = new Map<string, CalendarEntry[]>();
  for (const e of grid.entries) byUnit.set(e.unit_id, [...(byUnit.get(e.unit_id) ?? []), e]);

  return (
    <>
      <PageHeader eyebrow="Operations" title="Booking calendar">
        Every physical unit and what occupies it each night. Click a stay to open it{canBook ? ", or an empty night to start a reservation" : ""}.
      </PageHeader>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Link className="adm-btn adm-btn-secondary" href={nav(addDays(start, -days))}>← Earlier</Link>
        <Link className="adm-btn adm-btn-secondary" href={nav(addDays(today, -2))}>Today</Link>
        <Link className="adm-btn adm-btn-secondary" href={nav(addDays(start, days))}>Later →</Link>
        <span className="mx-3 text-sm text-stone">
          {formatDate(start)} – {formatDate(addDays(start, days - 1))}
        </span>
        <form className="flex items-center gap-2">
          <input type="date" name="start" defaultValue={start} className="adm-input py-1.5" aria-label="Start date" />
          <select name="days" defaultValue={days} className="adm-input py-1.5" aria-label="Days shown">
            {SPANS.map((d) => <option key={d} value={d}>{d} days</option>)}
          </select>
          <button className="adm-btn adm-btn-secondary">Go</button>
        </form>
      </div>
      <Card pad={false}>
        <div className="overflow-x-auto">
          <div className="min-w-[900px] text-xs" role="grid" aria-label="Unit occupancy by night">
            <div className="grid border-b border-cream bg-ivory/60" style={{ gridTemplateColumns: cols }} role="row">
              <div className="sticky left-0 z-10 bg-ivory px-3 py-2 font-semibold uppercase tracking-wider text-stone">Unit</div>
              {dates.map((d) => {
                const wk = dayOfWeek(d);
                return (
                  <div key={d} role="columnheader" className={`border-l border-cream py-1.5 text-center ${d === today ? "bg-gold/25 font-semibold" : wk === 0 || wk === 6 ? "bg-cream/40" : ""}`}>
                    <div className="text-[10px] text-stone">{DOW[wk]}</div>
                    <div>{Number(d.slice(8))}</div>
                  </div>
                );
              })}
            </div>
            {grid.units.length === 0 && <p className="p-6 text-sm text-stone">No units yet. Add them under Room Inventory.</p>}
            {grid.units.map((u, idx) => {
              const header = idx === 0 || grid.units[idx - 1].room_id !== u.room_id;
              const entries = byUnit.get(u.id) ?? [];
              return (
                <div key={u.id}>
                  {header && <div className="border-b border-cream bg-cream/30 px-3 py-1 font-semibold text-forest">{u.room_name}</div>}
                  <div className="relative grid border-b border-cream" style={{ gridTemplateColumns: cols, gridAutoRows: "40px" }} role="row">
                    <div className="sticky left-0 z-10 flex flex-col justify-center bg-white px-3" style={{ gridColumn: 1, gridRow: 1 }}>
                      <span className="font-mono font-medium">{u.code}</span>
                      {u.status === "maintenance" && <span className="text-[10px] text-red-800">maintenance – not sellable</span>}
                      {u.label && u.status !== "maintenance" && <span className="truncate text-[10px] text-stone">{u.label}</span>}
                    </div>
                    {dates.map((d, i) => {
                      const cell = `border-l border-cream ${d === today ? "bg-gold/10" : ""}`;
                      const style = { gridColumn: i + 2, gridRow: 1 };
                      return canBook && d >= today && u.status === "active" ? (
                        <Link key={d} href={`/admin/reservations/new?room=${u.room_slug}&checkIn=${d}&checkOut=${addDays(d, 1)}`} className={`${cell} hover:bg-emerald/10`} style={style} aria-label={`New reservation ${u.code} ${d}`} />
                      ) : (
                        <div key={d} className={cell} style={style} />
                      );
                    })}
                    {entries.map((e, k) => {
                      const from = Math.max(0, daysBetween(start, e.starts_on));
                      const to = Math.min(days, daysBetween(start, e.ends_on));
                      if (to <= from) return null;
                      const tone = TONE[e.kind === "booking" ? (e.booking_status ?? "confirmed") : e.kind];
                      const cls = `z-[5] m-1 flex items-center overflow-hidden rounded-md px-2 text-[11px] font-medium whitespace-nowrap ${tone}`;
                      const style = { gridColumn: `${from + 2} / ${to + 2}`, gridRow: 1 };
                      const title = `${label(e)} (${e.starts_on} → ${e.ends_on})`;
                      return e.booking_id ? (
                        <Link key={k} href={`/admin/reservations/${e.booking_id}`} className={cls} style={style} title={title}>
                          {label(e)}
                        </Link>
                      ) : (
                        <Link key={k} href="/admin/inventory#blocks" className={cls} style={style} title={title}>
                          {label(e)}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </Card>
      <ul className="mt-4 flex flex-wrap gap-4 text-xs text-stone" aria-label="Legend">
        {[
          ["confirmed", "Confirmed"],
          ["checked_in", "In house"],
          ["requested", "Requested"],
          ["hold", "Awaiting payment (hold)"],
          ["checked_out", "Checked out"],
          ["block", "Blocked"],
        ].map(([k, l]) => (
          <li key={k} className="flex items-center gap-2">
            <span className={`inline-block h-3 w-6 rounded ${TONE[k]}`} /> {l}
          </li>
        ))}
      </ul>
    </>
  );
}
