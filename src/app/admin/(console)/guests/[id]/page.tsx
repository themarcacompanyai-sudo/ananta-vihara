import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaffPage } from "@/server/auth/session";
import { guestDetail } from "@/server/services/admin-ops";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { ApiForm } from "@/components/admin/ApiForm";
import { Card, Field, PageHeader, StatusBadge, Table } from "@/components/admin/ui";

export const metadata = { title: "Guest" };

export default async function GuestPage({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaffPage("guests.view");
  const g = await guestDetail((await params).id);
  if (!g) notFound();
  const finance = staff.permissions.has("payments.view");
  const manage = staff.permissions.has("guests.manage");
  return (
    <>
      <PageHeader
        eyebrow="Guest"
        title={g.full_name}
        actions={
          <>
            {staff.permissions.has("bookings.manage") && <Link href="/admin/reservations/new" className="adm-btn adm-btn-primary">New reservation</Link>}
            <Link href="/admin/guests" className="adm-btn adm-btn-secondary">All guests</Link>
          </>
        }
      >
        Guest since {formatDate(g.created_at.toISOString().slice(0, 10))}
        {g.profile_id ? " · has a website account" : ""}
      </PageHeader>
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Card title="Stays">
            <Table head={["Reference", "Dates", "Accommodation", "Status", ...(finance ? ["Total"] : [])]} empty="No reservations.">
              {g.bookings.map((b) => (
                <tr key={b.id}>
                  <td><Link className="adm-link font-mono" href={`/admin/reservations/${b.id}`}>{b.reference}</Link></td>
                  <td className="whitespace-nowrap">{formatDate(b.check_in)} → {formatDate(b.check_out)}</td>
                  <td>
                    {b.room_name}
                    {b.special_requests && <p className="text-xs text-stone">“{b.special_requests}”</p>}
                  </td>
                  <td><StatusBadge status={b.status} /></td>
                  {finance && <td className="tabular-nums">{formatINR(b.total_paise)}</td>}
                </tr>
              ))}
            </Table>
          </Card>
          <Card title="Communication history">
            {g.messages.length === 0 && g.support.length === 0 && <p className="text-sm text-stone">No messages yet.</p>}
            <ul className="space-y-2 text-sm">
              {g.support.map((s) => (
                <li key={s.id} className="flex flex-wrap justify-between gap-2">
                  <span><strong>Support request</strong> · {s.subject} <span className="text-stone">({s.kind.replace(/_/g, " ")})</span></span>
                  <span className="flex items-center gap-2 text-xs text-stone">{formatDateTime(s.created_at)} <StatusBadge status={s.status} /></span>
                </li>
              ))}
              {g.messages.map((m, i) => (
                <li key={i} className="flex flex-wrap justify-between gap-2">
                  <span>{m.channel === "email" ? "Email" : "WhatsApp"} · {m.template.replace(/_/g, " ")} {m.reference && <span className="font-mono text-xs text-stone">{m.reference}</span>}</span>
                  <span className="flex items-center gap-2 text-xs text-stone">{formatDateTime(m.created_at)} <StatusBadge status={m.status} /></span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
        <Card title="Profile">
          {manage ? (
            <ApiForm action={`/api/v1/admin/guests/${g.id}`} method="PUT" submitLabel="Save profile">
              <Field label="Full name"><input name="full_name" defaultValue={g.full_name} required className="adm-input" /></Field>
              <Field label="Email"><input name="email" type="email" defaultValue={g.email ?? ""} className="adm-input" /></Field>
              <Field label="Phone"><input name="phone" type="tel" defaultValue={g.phone ?? ""} className="adm-input" /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="City"><input name="city" defaultValue={g.city ?? ""} className="adm-input" /></Field>
                <Field label="Country"><input name="country" defaultValue={g.country} className="adm-input" /></Field>
              </div>
              <Field label="Preferred language">
                <select name="preferred_language" defaultValue={g.preferred_language} className="adm-input">
                  <option value="en">English</option>
                  <option value="ta">Tamil</option>
                </select>
              </Field>
              <Field label="Staff notes" hint="Internal only; never shown to the guest."><textarea name="notes" defaultValue={g.notes} rows={4} className="adm-input" /></Field>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="marketing_opt_in:bool" defaultChecked={g.marketing_opt_in} className="accent-emerald" /> Agreed to receive offers
              </label>
            </ApiForm>
          ) : (
            <dl className="space-y-2 text-sm">
              <div><dt className="adm-label">Phone</dt><dd>{g.phone ?? "—"}</dd></div>
              <div><dt className="adm-label">Email</dt><dd>{g.email ?? "—"}</dd></div>
              <div><dt className="adm-label">Language</dt><dd>{g.preferred_language === "ta" ? "Tamil" : "English"}</dd></div>
              <div><dt className="adm-label">Notes</dt><dd className="whitespace-pre-line">{g.notes || "—"}</dd></div>
            </dl>
          )}
        </Card>
      </div>
    </>
  );
}
