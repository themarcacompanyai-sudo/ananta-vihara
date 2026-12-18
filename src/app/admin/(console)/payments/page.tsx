import Link from "next/link";
import { requireStaffPage } from "@/server/auth/session";
import { listPayments, paymentFilterSchema, paymentsOverview } from "@/server/services/admin-ops";
import { rangeSchema } from "@/server/services/metrics";
import { integrations } from "@/server/env";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { Card, Notice, PageHeader, Pager, Stat, StatusBadge, Table } from "@/components/admin/ui";

export const metadata = { title: "Payments" };

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const staff = await requireStaffPage("payments.view");
  const sp = await searchParams;
  const f = paymentFilterSchema.parse(sp);
  const range = rangeSchema.parse({ from: sp.from, to: sp.to });
  const [{ rows, hasMore }, ov] = await Promise.all([listPayments(f), paymentsOverview(range.from, range.to)]);
  const qs = new URLSearchParams(Object.entries(sp).filter(([k, v]) => k !== "page" && v) as [string, string][]).toString();
  const outstanding = ov.outstanding.reduce((s, b) => s + b.balance_paise, 0);
  return (
    <>
      <PageHeader
        eyebrow="Finance"
        title="Payments"
        actions={staff.permissions.has("finance.reports") && <a className="adm-btn adm-btn-secondary" href={`/api/v1/admin/reports/payments?${qs}`}>Export CSV</a>}
      >
        {formatDate(range.from)} – {formatDate(range.to)} (payment date, IST). Online payments are marked paid only after Razorpay&apos;s signature is verified on the server.
      </PageHeader>
      {!integrations.razorpay() && <div className="mb-5"><Notice tone="grey">Razorpay is not configured in this environment, so no online payments can be taken. Manual payments can still be recorded on each reservation.</Notice></div>}
      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Stat label="Collected" value={formatINR(ov.totals.captured)} hint="captured in period" />
        <Stat label="Online (Razorpay)" value={formatINR(ov.totals.online)} />
        <Stat label="At property" value={formatINR(ov.totals.offline)} hint="cash, UPI, card, bank" />
        <Stat label="Refunded" value={formatINR(ov.totals.refunded)} hint="on payments in period" />
        <Stat label="Outstanding balances" value={formatINR(outstanding)} hint={`${ov.outstanding.length} reservation(s), all dates`} tone={outstanding ? "alert" : undefined} />
      </div>

      {(ov.stuck.length > 0 || ov.webhooks.length > 0 || ov.pendingRefunds.length > 0) && (
        <Card title="Reconciliation: needs a look" className="mb-5">
          <div className="grid gap-5 lg:grid-cols-3 text-sm">
            <div>
              <p className="adm-eyebrow mb-2">Unfinished online payments ({ov.stuck.length})</p>
              <p className="mb-2 text-xs text-stone">Orders opened over 30 minutes ago and never completed. Usually abandoned; check the Razorpay dashboard for any that were actually captured.</p>
              <ul className="space-y-1">
                {ov.stuck.map((s) => (
                  <li key={s.id}><Link className="adm-link font-mono" href={`/admin/reservations/${s.booking_id}`}>{s.reference}</Link> · {formatINR(s.amount_paise)} · <span className="font-mono text-xs">{s.provider_order_id}</span></li>
                ))}
              </ul>
            </div>
            <div>
              <p className="adm-eyebrow mb-2">Webhook problems ({ov.webhooks.length})</p>
              <ul className="space-y-1">
                {ov.webhooks.map((w) => (
                  <li key={w.id}>{formatDateTime(w.received_at)} · {w.event_type} · <span className="text-red-800">{w.signature_valid ? w.processing_error : "invalid signature"}</span></li>
                ))}
              </ul>
            </div>
            <div>
              <p className="adm-eyebrow mb-2">Refunds pending or failed ({ov.pendingRefunds.length})</p>
              <ul className="space-y-1">
                {ov.pendingRefunds.map((r) => (
                  <li key={r.id}><Link className="adm-link font-mono" href={`/admin/reservations/${r.booking_id}`}>{r.reference}</Link> · {formatINR(r.amount_paise)} · <StatusBadge status={r.status} /></li>
                ))}
              </ul>
            </div>
          </div>
        </Card>
      )}

      {ov.outstanding.length > 0 && (
        <Card title="Balances due" className="mb-5" pad={false}>
          <Table head={["Reservation", "Guest", "Check-in", "Status", "Total", "Balance"]}>
            {ov.outstanding.map((b) => (
              <tr key={b.id}>
                <td><Link className="adm-link font-mono" href={`/admin/reservations/${b.id}`}>{b.reference}</Link></td>
                <td>{b.guest_name}</td>
                <td className="whitespace-nowrap">{formatDate(b.check_in)}</td>
                <td><StatusBadge status={b.status} /></td>
                <td className="tabular-nums">{formatINR(b.total_paise)}</td>
                <td className="tabular-nums font-semibold">{formatINR(b.balance_paise)}</td>
              </tr>
            ))}
          </Table>
        </Card>
      )}

      <form className="mb-4 flex flex-wrap items-end gap-3">
        <label><span className="adm-label">Search</span><input name="q" defaultValue={f.q} placeholder="Reference, guest, payment ID" className="adm-input w-64" /></label>
        <label>
          <span className="adm-label">Status</span>
          <select name="status" defaultValue={f.status ?? ""} className="adm-input">
            <option value="">Any</option>
            {["captured", "created", "authorized", "failed", "partially_refunded", "refunded"].map((s) => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}
          </select>
        </label>
        <label>
          <span className="adm-label">Method</span>
          <select name="provider" defaultValue={f.provider ?? ""} className="adm-input">
            <option value="">Any</option>
            {["razorpay", "cash", "upi_manual", "card_terminal", "bank_transfer"].map((s) => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}
          </select>
        </label>
        <label><span className="adm-label">From</span><input type="date" name="from" defaultValue={range.from} className="adm-input" /></label>
        <label><span className="adm-label">To</span><input type="date" name="to" defaultValue={range.to} className="adm-input" /></label>
        <button className="adm-btn adm-btn-secondary">Filter</button>
        <Link href="/admin/payments" className="self-center text-sm text-stone underline">Reset</Link>
      </form>
      <Card pad={false}>
        <Table head={["Date", "Reservation", "Method", "Purpose", "Status", "Amount", "Refunded", "Reference"]} empty="No payments in this period.">
          {rows.map((p) => (
            <tr key={p.id}>
              <td className="whitespace-nowrap">{formatDateTime(p.captured_at ?? p.created_at)}</td>
              <td>
                <Link className="adm-link font-mono" href={`/admin/reservations/${p.booking_id}`}>{p.reference}</Link>
                <p className="text-xs text-stone">{p.guest_name}</p>
              </td>
              <td>{p.provider.replace(/_/g, " ")}{p.method && p.method !== p.provider && <p className="text-xs text-stone">{p.method}</p>}</td>
              <td>{p.purpose}</td>
              <td>
                <StatusBadge status={p.status} />
                {p.failure_reason && <p className="text-xs text-red-800">{p.failure_reason}</p>}
              </td>
              <td className="tabular-nums">{formatINR(p.amount_paise)}</td>
              <td className="tabular-nums">{p.amount_refunded_paise ? formatINR(p.amount_refunded_paise) : "—"}</td>
              <td className="font-mono text-xs">{p.provider_payment_id ?? (p.recorded_by ? `by ${p.recorded_by}` : "—")}</td>
            </tr>
          ))}
        </Table>
        <Pager page={f.page} hasMore={hasMore} base={`/admin/payments${qs ? `?${qs}` : ""}`} />
      </Card>
    </>
  );
}
