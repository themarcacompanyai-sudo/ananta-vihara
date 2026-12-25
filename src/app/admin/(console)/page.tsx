import Link from "next/link";
import { requireStaffPage } from "@/server/auth/session";
import { dashboard, rangeSchema } from "@/server/services/metrics";
import { formatINR } from "@/lib/money";
import { formatDate } from "@/lib/dates";
import { Card, Notice, PageHeader, Stat, StatusBadge, Table } from "@/components/admin/ui";
import { DateRange } from "@/components/admin/DateRange";
import { BedDouble, CalendarCheck, CalendarHeart, ClipboardList, Hourglass, IndianRupee, LogIn, LogOut, Newspaper, Percent, Undo2, Wallet } from "lucide-react";

export const metadata = { title: "Overview" };

const pct = (v: number | null) => (v === null ? "—" : `${(v * 100).toFixed(1)}%`);

export default async function Overview({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const staff = await requireStaffPage("dashboard.view");
  const sp = await searchParams;
  const range = rangeSchema.parse({ from: sp.from, to: sp.to });
  const d = await dashboard(range);
  const can = (p: Parameters<typeof staff.permissions.has>[0]) => staff.permissions.has(p);
  const finance = can("payments.view");

  return (
    <>
      <PageHeader
        eyebrow="Overview"
        title={`Good ${new Date().getUTCHours() + 5.5 < 12 ? "morning" : "day"}, *${staff.fullName.split(" ")[0] || "team"}*`}
        actions={
          <>
            {can("finance.reports") && (
              <a className="adm-btn adm-btn-secondary" href={`/api/v1/admin/reports/bookings?from=${range.from}&to=${range.to}`}>
                Download bookings CSV
              </a>
            )}
            {can("bookings.manage") && (
              <Link className="adm-btn adm-btn-primary" href="/admin/reservations/new">
                New reservation
              </Link>
            )}
          </>
        }
      >
        {formatDate(range.from)} – {formatDate(range.to)} · figures are live from the database.
      </PageHeader>
      {sp.denied && (
        <div className="mb-6">
          <Notice tone="red">Your role does not include access to that area ({sp.denied}).</Notice>
        </div>
      )}
      <div className="mb-6">
        <DateRange from={range.from} to={range.to} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat icon={<LogIn />} color="saffron" label="Today's arrivals" value={d.arrivals} href="/admin/reservations?view=arrivals" />
        <Stat icon={<LogOut />} color="mist" label="Today's departures" value={d.departures} href="/admin/reservations?view=departures" />
        <Stat icon={<BedDouble />} color="sandal" label="In house" value={d.in_house} href="/admin/reservations?status=checked_in" />
        <Stat icon={<Hourglass />} color="lotus" label="Pending bookings" value={d.pending} hint="Awaiting payment or confirmation" tone={d.pending ? "gold" : undefined} href="/admin/reservations?status=pending" />
        <Stat icon={<ClipboardList />} color="mist" label="Reservations (period)" value={d.reservations} />
        <Stat icon={<CalendarCheck />} color="green" label="Upcoming confirmed" value={d.confirmed} href="/admin/reservations?status=confirmed" />
        <Stat icon={<Percent />} color="saffron" label="Occupancy (period)" value={pct(d.occupancy)} hint={`${d.sold_nights} of ${d.capacity_nights} unit-nights`} />
        <Stat icon={<Undo2 />} color="lotus" label="Cancellation rate" value={pct(d.cancellation_rate)} hint={`${d.cancelled} of ${d.created} bookings`} />
        {finance && <Stat icon={<IndianRupee />} color="saffron" label="Net revenue (period)" value={formatINR(d.net_revenue_paise)} hint={`Received ${formatINR(d.revenue_paise)} · refunded ${formatINR(d.refunded_paise)}`} tone="gold" />}
        {finance && <Stat icon={<Wallet />} color="mist" label="Outstanding balances" value={formatINR(d.outstanding_paise)} hint="Confirmed and in-house stays" href="/admin/payments?view=outstanding" />}
        <Stat icon={<CalendarHeart />} color="lotus" label="Upcoming festivals (60 days)" value={d.upcoming_festivals} href="/admin/festivals" />
        <Stat icon={<Newspaper />} color="green" label="Published articles" value={d.published_articles} href="/admin/articles" />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card title="Today's movements" className="xl:col-span-2" pad={false}>
          <Table head={["", "Reference", "Guest", "Accommodation", "Status"]} empty="No arrivals or departures today.">
            {d.movements.map((m) => (
              <tr key={m.kind + m.id}>
                <td className="text-xs tracking-wider text-stone uppercase">{m.kind}</td>
                <td>
                  <Link className="adm-link font-mono" href={`/admin/reservations/${m.id}`}>
                    {m.reference}
                  </Link>
                </td>
                <td>{m.guest_name}</td>
                <td>{m.room}</td>
                <td>
                  <StatusBadge status={m.status} />
                </td>
              </tr>
            ))}
          </Table>
        </Card>
        <Card title="Needs attention">
          <ul className="space-y-3 text-sm">
            <li className="flex justify-between">
              <Link className="adm-link" href="/admin/housekeeping">Open housekeeping tasks</Link>
              <span className="tabular-nums">{d.open_tasks}</span>
            </li>
            <li className="flex justify-between">
              <Link className="adm-link" href="/admin/notifications?tab=enquiries">New enquiries</Link>
              <span className="tabular-nums">{d.new_enquiries}</span>
            </li>
            {(can("temples.manage") || can("festivals.manage")) && (
              <li className="flex justify-between">
                <Link className="adm-link" href="/admin/temples?verification=unverified">Unverified temple/festival records</Link>
                <span className="tabular-nums">{d.unverified_content}</span>
              </li>
            )}
          </ul>
        </Card>
        <Card title="Accommodation performance (period)" pad={false} className="xl:col-span-2">
          <Table head={["Accommodation", "Nights sold", ...(finance ? ["Booked value (arrivals in period)"] : [])]}>
            {d.popular.map((p) => (
              <tr key={p.name_en}>
                <td>{p.name_en}</td>
                <td className="tabular-nums">{p.nights}</td>
                {finance && <td className="tabular-nums">{formatINR(p.revenue_paise)}</td>}
              </tr>
            ))}
          </Table>
        </Card>
        <Card title="Website booking funnel (period)">
          <ol className="space-y-2 text-sm">
            {d.funnel.map((f) => (
              <li key={f.step} className="flex justify-between gap-4">
                <span className="text-stone">{f.step}</span>
                <span className="tabular-nums">{f.n.toLocaleString("en-IN")}</span>
              </li>
            ))}
          </ol>
          <p className="mt-4 text-xs text-stone">First-party, cookieless events. See Analytics for trends.</p>
        </Card>
      </div>
    </>
  );
}
