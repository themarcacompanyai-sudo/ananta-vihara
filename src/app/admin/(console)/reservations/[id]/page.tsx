import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaffPage } from "@/server/auth/session";
import { adminBookingDetail } from "@/server/services/admin-bookings";
import { frontDeskDateError } from "@/server/services/bookings";
import { todayIST } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { formatDate, formatDateTime } from "@/lib/dates";
import { ActionButton, ApiForm } from "@/components/admin/ApiForm";
import { Badge, Card, Field, Notice, PageHeader, StatusBadge, Table } from "@/components/admin/ui";

export const metadata = { title: "Reservation" };

const ACTIVE = ["pending_payment", "requested", "confirmed", "checked_in"];

export default async function ReservationDetail({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaffPage("bookings.view");
  const { id } = await params;
  const b = await adminBookingDetail(id);
  if (!b) notFound();
  const can = (p: Parameters<typeof staff.permissions.has>[0]) => staff.permissions.has(p);
  const finance = can("payments.view");
  const api = `/api/v1/admin/bookings/${b.id}`;
  const paid = b.amount_paid_paise - b.amount_refunded_paise;
  const balance = Math.max(0, b.total_paise - paid);
  const today = todayIST();
  const canCheckIn = !frontDeskDateError(b, "checked_in", today);
  const canNoShow = !frontDeskDateError(b, "no_show", today);
  const invoiceable = ["confirmed", "checked_in", "checked_out"].includes(b.status);

  return (
    <>
      <PageHeader
        eyebrow="Reservation"
        title={b.reference}
        actions={
          <>
            {invoiceable && (
              <a className="adm-btn adm-btn-secondary" href={`${api}/invoice`} target="_blank" rel="noopener">
                {b.invoice ? `Invoice ${b.invoice.number}` : "Issue invoice"}
              </a>
            )}
            <Link href="/admin/reservations" className="adm-btn adm-btn-secondary">
              All reservations
            </Link>
          </>
        }
      >
        <span className="inline-flex flex-wrap items-center gap-2">
          <StatusBadge status={b.status} />
          {finance && <StatusBadge status={b.payment_status} />}
          <Badge>{b.source}</Badge>
          {b.is_demo && <Badge tone="gold">demo record</Badge>}
        </span>
      </PageHeader>

      {b.status === "pending_payment" && b.hold_expires_at && (
        <div className="mb-5">
          <Notice>Awaiting online payment. The room is held until {formatDateTime(b.hold_expires_at)}; the hold is released automatically after that.</Notice>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Card title="Stay">
            <dl className="grid gap-4 text-sm sm:grid-cols-3">
              <Item k="Check-in" v={formatDate(b.check_in)} />
              <Item k="Check-out" v={formatDate(b.check_out)} />
              <Item k="Nights" v={b.nights} />
              <Item k="Accommodation" v={<Link className="adm-link" href={`/admin/accommodation?room=${b.room_slug}`}>{b.room_name}</Link>} />
              <Item k="Unit" v={b.unit_code ?? "—"} />
              <Item k="Guests" v={`${b.adults} adult${b.adults > 1 ? "s" : ""}${b.children ? `, ${b.children} child${b.children > 1 ? "ren" : ""}` : ""}`} />
            </dl>
          </Card>

          <Card title="Front desk">
            <div className="flex flex-wrap gap-3">
              {can("bookings.manage") && b.status === "requested" && <ActionButton action={api} method="PATCH" body={{ action: "status", status: "confirmed" }} label="Confirm reservation" variant="primary" />}
              {can("frontdesk.checkin") && b.status === "confirmed" && canCheckIn && <ActionButton action={api} method="PATCH" body={{ action: "status", status: "checked_in" }} label="Check in" variant="primary" confirm="Mark the guest as checked in?" />}
              {can("frontdesk.checkin") && b.status === "checked_in" && (
                <ActionButton
                  action={api}
                  method="PATCH"
                  body={{ action: "status", status: "checked_out" }}
                  label="Check out"
                  variant="primary"
                  confirm={balance > 0 && finance ? `A balance of ${formatINR(balance)} is still outstanding. Check out anyway?` : "Mark the guest as checked out?"}
                />
              )}
              {can("bookings.manage") && b.status === "confirmed" && canNoShow && <ActionButton action={api} method="PATCH" body={{ action: "status", status: "no_show" }} label="Mark no-show" confirm="Mark this reservation as a no-show? The room is released." />}
              {b.status === "confirmed" && !canCheckIn && today < b.check_in && <p className="text-sm text-stone">Check-in opens on {formatDate(b.check_in)}.</p>}
              {!ACTIVE.includes(b.status) && <p className="text-sm text-stone">No front-desk actions for a {b.status.replace(/_/g, " ")} reservation.</p>}
            </div>
            {can("bookings.cancel") && ACTIVE.includes(b.status) && b.status !== "checked_in" && (
              <details className="mt-5 border-t border-cream pt-4">
                <summary className="cursor-pointer text-sm font-medium text-red-800">Cancel reservation</summary>
                <ApiForm action={api} method="PATCH" extra={{ action: "cancel" }} submitLabel="Cancel reservation" danger confirm="Cancel this reservation? The room is released immediately." className="mt-3">
                  <Field label="Reason" hint="Recorded in the history and shared with the guest.">
                    <input name="reason" required minLength={3} maxLength={500} className="adm-input" />
                  </Field>
                  {finance && paid > 0 && <Notice tone="grey">Cancelling does not refund automatically: issue any refund due from the payments card.</Notice>}
                </ApiForm>
              </details>
            )}
          </Card>

          {finance && (
            <Card title="Payments">
              <Table head={["Date", "Method", "Purpose", "Status", "Amount", "Refunded", ""]} empty="No payments yet.">
                {b.payments.map((p) => (
                  <tr key={p.id}>
                    <td className="whitespace-nowrap">{formatDateTime(p.captured_at ?? p.created_at)}</td>
                    <td>
                      {p.provider.replace(/_/g, " ")}
                      {p.provider_payment_id && <p className="font-mono text-xs text-stone">{p.provider_payment_id}</p>}
                      {p.failure_reason && <p className="text-xs text-red-800">{p.failure_reason}</p>}
                    </td>
                    <td>{p.purpose}</td>
                    <td><StatusBadge status={p.status} /></td>
                    <td className="tabular-nums">{formatINR(p.amount_paise)}</td>
                    <td className="tabular-nums">{p.amount_refunded_paise ? formatINR(p.amount_refunded_paise) : "—"}</td>
                    <td>
                      {can("refunds.manage") && ["captured", "partially_refunded"].includes(p.status) && p.amount_refunded_paise < p.amount_paise && (
                        <details>
                          <summary className="cursor-pointer text-xs text-emerald underline">Refund</summary>
                          <ApiForm action={`/api/v1/admin/payments/${p.id}/refund`} submitLabel="Issue refund" danger confirm="Issue this refund? Online payments are refunded through Razorpay." className="mt-2 w-64">
                            <Field label={`Amount (₹, max ${((p.amount_paise - p.amount_refunded_paise) / 100).toFixed(2)})`}>
                              <input name="amountRupees:number" type="number" step="0.01" min="1" max={(p.amount_paise - p.amount_refunded_paise) / 100} required className="adm-input" />
                            </Field>
                            <Field label="Reason">
                              <input name="reason" required minLength={3} className="adm-input" />
                            </Field>
                          </ApiForm>
                        </details>
                      )}
                    </td>
                  </tr>
                ))}
              </Table>
              {b.refunds.length > 0 && (
                <div className="mt-4">
                  <p className="adm-eyebrow mb-2">Refunds</p>
                  <ul className="space-y-1 text-sm">
                    {b.refunds.map((r) => (
                      <li key={r.id}>
                        {formatDateTime(r.created_at)} · {formatINR(r.amount_paise)} · <StatusBadge status={r.status} /> · {r.reason}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {can("payments.record") && ACTIVE.concat("checked_out").includes(b.status) && (
                <details className="mt-5 border-t border-cream pt-4" open={balance > 0 && b.status === "checked_in"}>
                  <summary className="cursor-pointer text-sm font-medium">Record a payment taken at the property</summary>
                  <ApiForm action={`${api}/payments`} submitLabel="Record payment" className="mt-3" resetOnSuccess>
                    <div className="grid gap-4 sm:grid-cols-3">
                      <Field label="Amount (₹)">
                        <input name="amountRupees:number" type="number" step="0.01" min="1" defaultValue={balance ? balance / 100 : undefined} required className="adm-input" />
                      </Field>
                      <Field label="Method">
                        <select name="provider" className="adm-input">
                          <option value="cash">Cash</option>
                          <option value="upi_manual">UPI (manual)</option>
                          <option value="card_terminal">Card terminal</option>
                          <option value="bank_transfer">Bank transfer</option>
                        </select>
                      </Field>
                      <Field label="Purpose">
                        <select name="purpose" className="adm-input" defaultValue={paid ? "balance" : "full"}>
                          <option value="advance">Advance</option>
                          <option value="balance">Balance</option>
                          <option value="full">Full</option>
                          <option value="other">Other</option>
                        </select>
                      </Field>
                      <Field label="Reference / note" className="sm:col-span-3">
                        <input name="note" maxLength={300} className="adm-input" placeholder="UPI ref, receipt number…" />
                      </Field>
                    </div>
                  </ApiForm>
                </details>
              )}
            </Card>
          )}

          <Card title="History">
            <ol className="space-y-3 text-sm">
              {b.history.map((h, i) => (
                <li key={i} className="flex gap-3">
                  <span className="w-40 shrink-0 text-stone">{formatDateTime(h.created_at)}</span>
                  <span>
                    {h.from_status ? `${h.from_status.replace(/_/g, " ")} → ` : ""}
                    <strong>{h.to_status.replace(/_/g, " ")}</strong>
                    {h.note && <span className="text-stone"> · {h.note}</span>}
                    <span className="text-stone"> · {h.actor ?? "system / guest"}</span>
                  </span>
                </li>
              ))}
            </ol>
          </Card>
        </div>

        <div className="space-y-5">
          <Card title="Guest">
            <p className="font-medium">{b.guest_name}</p>
            <ul className="mt-2 space-y-1 text-sm">
              {b.guest_phone && <li><a className="adm-link" href={`tel:${b.guest_phone}`}>{b.guest_phone}</a></li>}
              {b.guest_email && <li><a className="adm-link" href={`mailto:${b.guest_email}`}>{b.guest_email}</a></li>}
              {b.guest_city && <li className="text-stone">{b.guest_city}</li>}
              <li className="text-stone">Prefers {b.guest_language === "ta" ? "Tamil" : "English"}</li>
            </ul>
            {can("guests.view") && (
              <Link href={`/admin/guests/${b.guest_id}`} className="adm-link mt-3 inline-block text-sm">
                Guest profile & history
              </Link>
            )}
          </Card>

          {finance && (
            <Card title="Charges">
              <dl className="space-y-2 text-sm">
                <Row k="Room charges" v={formatINR(b.subtotal_paise)} />
                {b.discount_paise > 0 && <Row k="Discount" v={`− ${formatINR(b.discount_paise)}`} />}
                {b.tax_paise > 0 && <Row k="Taxes" v={formatINR(b.tax_paise)} />}
                <Row k="Total" v={formatINR(b.total_paise)} strong />
                <Row k="Paid (net of refunds)" v={formatINR(paid)} />
                <Row k="Balance" v={formatINR(balance)} strong={balance > 0} />
              </dl>
              <p className="mt-3 text-xs text-stone">Payment mode: {b.payment_mode.replace(/_/g, " ")}</p>
            </Card>
          )}

          <Card title="Special requests">
            {can("bookings.manage") ? (
              <ApiForm action={api} method="PATCH" extra={{ action: "notes" }} submitLabel="Save">
                <textarea name="specialRequests" defaultValue={b.special_requests} maxLength={1000} rows={4} className="adm-input" />
              </ApiForm>
            ) : (
              <p className="whitespace-pre-line text-sm">{b.special_requests || "None"}</p>
            )}
            {b.cancellation_reason && <p className="mt-3 text-sm text-red-800">Cancelled: {b.cancellation_reason}</p>}
          </Card>

          {b.notifications.length > 0 && (
            <Card title="Messages sent">
              <ul className="space-y-1 text-xs">
                {b.notifications.map((n, i) => (
                  <li key={i} className="flex justify-between gap-2">
                    <span>{n.channel} · {n.template.replace(/_/g, " ")}</span>
                    <StatusBadge status={n.status} />
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}

function Item({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div>
      <dt className="adm-label">{k}</dt>
      <dd>{v}</dd>
    </div>
  );
}

function Row({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between ${strong ? "font-semibold" : ""}`}>
      <dt>{k}</dt>
      <dd className="tabular-nums">{v}</dd>
    </div>
  );
}
