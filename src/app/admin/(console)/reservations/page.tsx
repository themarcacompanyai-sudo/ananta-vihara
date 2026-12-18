import Link from "next/link";
import { requireStaffPage } from "@/server/auth/session";
import { bookingFilterSchema, listAdminBookings } from "@/server/services/admin-bookings";
import { formatINR } from "@/lib/money";
import { formatDate } from "@/lib/dates";
import { Badge, Card, PageHeader, Pager, StatusBadge, Table } from "@/components/admin/ui";

export const metadata = { title: "Reservations" };

const STATUSES = ["pending", "pending_payment", "requested", "confirmed", "checked_in", "checked_out", "cancelled", "expired", "no_show"];
const VIEWS = [
  ["", "All"],
  ["upcoming", "Upcoming"],
  ["arrivals", "Arriving today"],
  ["departures", "Departing today"],
  ["in_house", "In house"],
] as const;

export default async function ReservationsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const staff = await requireStaffPage("bookings.view");
  const sp = await searchParams;
  const f = bookingFilterSchema.parse(sp);
  const { rows, hasMore } = await listAdminBookings(f);
  const finance = staff.permissions.has("payments.view");
  const qs = new URLSearchParams(Object.entries(sp).filter(([k, v]) => k !== "page" && v) as [string, string][]).toString();

  return (
    <>
      <PageHeader
        eyebrow="Operations"
        title="Reservations"
        actions={
          <>
            {staff.permissions.has("finance.reports") && (
              <a className="adm-btn adm-btn-secondary" href={`/api/v1/admin/reports/bookings?${qs}`}>
                Export CSV
              </a>
            )}
            {staff.permissions.has("bookings.manage") && (
              <Link href="/admin/reservations/new" className="adm-btn adm-btn-primary">
                New reservation
              </Link>
            )}
          </>
        }
      />
      <nav className="mb-4 flex flex-wrap gap-2">
        {VIEWS.map(([v, label]) => (
          <Link key={v} href={v ? `/admin/reservations?view=${v}` : "/admin/reservations"} className={`adm-btn ${(f.view ?? "") === v && !f.status ? "adm-btn-primary" : "adm-btn-secondary"}`}>
            {label}
          </Link>
        ))}
      </nav>
      <form className="mb-5 flex flex-wrap items-end gap-3">
        <label>
          <span className="adm-label">Search</span>
          <input name="q" defaultValue={f.q} placeholder="Reference, name, phone, email" className="adm-input w-72" />
        </label>
        <label>
          <span className="adm-label">Status</span>
          <select name="status" defaultValue={f.status ?? ""} className="adm-input">
            <option value="">Any</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s === "pending" ? "pending (all)" : s.replace(/_/g, " ")}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="adm-label">Source</span>
          <select name="source" defaultValue={f.source ?? ""} className="adm-input">
            <option value="">Any</option>
            {["website", "admin", "walk_in", "phone", "whatsapp", "ota"].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="adm-label">Stay from</span>
          <input type="date" name="from" defaultValue={f.from} className="adm-input" />
        </label>
        <label>
          <span className="adm-label">to</span>
          <input type="date" name="to" defaultValue={f.to} className="adm-input" />
        </label>
        {f.view && <input type="hidden" name="view" value={f.view} />}
        <button className="adm-btn adm-btn-secondary">Filter</button>
        <Link href="/admin/reservations" className="text-sm text-stone underline">
          Reset
        </Link>
      </form>
      <Card pad={false}>
        <Table head={["Reference", "Guest", "Stay", "Accommodation", "Status", ...(finance ? ["Total", "Paid"] : []), "Source"]} empty="No reservations match.">
          {rows.map((r) => (
            <tr key={r.id}>
              <td>
                <Link href={`/admin/reservations/${r.id}`} className="adm-link font-mono">
                  {r.reference}
                </Link>
                {r.is_demo && <span className="ml-2"><Badge>demo</Badge></span>}
              </td>
              <td>
                <p className="font-medium">{r.guest_name}</p>
                <p className="text-xs text-stone">{r.guest_phone ?? r.guest_email}</p>
              </td>
              <td className="whitespace-nowrap">
                {formatDate(r.check_in)} → {formatDate(r.check_out)}
                <p className="text-xs text-stone">
                  {r.nights} night{r.nights > 1 ? "s" : ""} · {r.adults}A{r.children ? ` ${r.children}C` : ""}
                </p>
              </td>
              <td>
                {r.room_name}
                {r.unit_code && <p className="text-xs text-stone">{r.unit_code}</p>}
              </td>
              <td className="space-y-1">
                <StatusBadge status={r.status} />
                {finance && <div><StatusBadge status={r.payment_status} /></div>}
              </td>
              {finance && <td className="tabular-nums">{formatINR(r.total_paise)}</td>}
              {finance && <td className="tabular-nums">{formatINR(r.amount_paid_paise - r.amount_refunded_paise)}</td>}
              <td className="text-xs text-stone">{r.source}</td>
            </tr>
          ))}
        </Table>
        <Pager page={f.page} hasMore={hasMore} base={`/admin/reservations${qs ? `?${qs}` : ""}`} />
      </Card>
    </>
  );
}
