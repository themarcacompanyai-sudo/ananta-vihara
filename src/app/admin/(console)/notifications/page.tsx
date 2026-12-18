import Link from "next/link";
import { requireStaffPage } from "@/server/auth/session";
import { inbox, notificationLog } from "@/server/services/admin-inbox";
import { integrations } from "@/server/env";
import { formatDate, formatDateTime } from "@/lib/dates";
import { ActionButton } from "@/components/admin/ApiForm";
import { Card, Notice, PageHeader, StatusBadge, Table } from "@/components/admin/ui";

export const metadata = { title: "Notifications & enquiries" };

const NEXT_ENQUIRY: Record<string, [string, string][]> = {
  new: [["contacted", "Mark contacted"], ["closed", "Close"]],
  contacted: [["converted", "Converted to booking"], ["closed", "Close"]],
};
const NEXT_SUPPORT: Record<string, [string, string][]> = {
  open: [["in_progress", "Start"], ["resolved", "Resolved"]],
  in_progress: [["resolved", "Resolved"]],
};

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireStaffPage("notifications.view");
  const sp = await searchParams;
  const status = ["queued", "sent", "failed", "not_configured"].includes(sp.status) ? sp.status : undefined;
  const [log, box] = await Promise.all([notificationLog(status), inbox()]);
  return (
    <>
      <PageHeader eyebrow="Business" title="Notifications & enquiries">
        Messages from guests, and every email or WhatsApp message the system tried to send.
      </PageHeader>
      {(!integrations.email() || !integrations.whatsapp()) && (
        <div className="mb-5">
          <Notice tone="grey">
            {!integrations.email() && "Email (Resend) is not configured: emails are logged as “not configured” and not sent. "}
            {!integrations.whatsapp() && "WhatsApp Business is not configured: no WhatsApp messages are sent."}
          </Notice>
        </div>
      )}
      <div className="grid gap-5 xl:grid-cols-2">
        <Card title={`Enquiries (${box.enquiries.filter((e) => e.status === "new").length} new)`}>
          <ul className="divide-y divide-cream text-sm">
            {box.enquiries.map((e) => (
              <li key={e.id} className="py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p><strong>{e.name}</strong> <span className="text-xs text-stone">· {e.kind} · {formatDateTime(e.created_at)}</span></p>
                  <StatusBadge status={e.status} />
                </div>
                <p className="text-xs text-stone">
                  {[e.phone, e.email].filter(Boolean).join(" · ")}
                  {e.check_in && ` · ${formatDate(e.check_in)}${e.check_out ? ` → ${formatDate(e.check_out)}` : ""}`}
                  {e.guests ? ` · ${e.guests} guests` : ""}
                </p>
                {e.message && <p className="mt-1 whitespace-pre-line">{e.message}</p>}
                {e.itinerary_token && <a className="adm-link text-xs" href={`/journey-planner/i/${e.itinerary_token}`} target="_blank" rel="noopener">View their itinerary</a>}
                <div className="mt-2 flex flex-wrap gap-1 [&_button]:px-2 [&_button]:py-1 [&_button]:text-xs">
                  {(NEXT_ENQUIRY[e.status] ?? []).map(([s, l]) => <ActionButton key={s} action={`/api/v1/admin/enquiries/${e.id}`} method="PATCH" body={{ status: s }} label={l} />)}
                </div>
              </li>
            ))}
            {box.enquiries.length === 0 && <li className="py-2 text-stone">No enquiries yet.</li>}
          </ul>
        </Card>
        <Card title={`Guest support requests (${box.support.filter((s) => s.status === "open").length} open)`}>
          <ul className="divide-y divide-cream text-sm">
            {box.support.map((s) => (
              <li key={s.id} className="py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p><strong>{s.subject}</strong> <span className="text-xs text-stone">· {s.kind.replace(/_/g, " ")} · {formatDateTime(s.created_at)}</span></p>
                  <StatusBadge status={s.status} />
                </div>
                <p className="text-xs text-stone">
                  {s.email}
                  {s.reference && <> · <Link className="adm-link font-mono" href={`/admin/reservations/${s.booking_id}`}>{s.reference}</Link></>}
                </p>
                <p className="mt-1 whitespace-pre-line">{s.message}</p>
                <div className="mt-2 flex flex-wrap gap-1 [&_button]:px-2 [&_button]:py-1 [&_button]:text-xs">
                  {(NEXT_SUPPORT[s.status] ?? []).map(([st, l]) => <ActionButton key={st} action={`/api/v1/admin/support/${s.id}`} method="PATCH" body={{ status: st }} label={l} />)}
                </div>
              </li>
            ))}
            {box.support.length === 0 && <li className="py-2 text-stone">No support requests.</li>}
          </ul>
        </Card>
        <Card title="Outgoing messages" className="xl:col-span-2" pad={false}>
          <nav className="flex flex-wrap gap-2 p-4">
            {[["", "All"], ["failed", "Failed"], ["not_configured", "Not configured"], ["sent", "Sent"], ["queued", "Queued"]].map(([v, l]) => (
              <Link key={v} href={v ? `/admin/notifications?status=${v}` : "/admin/notifications"} className={`adm-btn ${(status ?? "") === v ? "adm-btn-primary" : "adm-btn-secondary"}`}>{l}</Link>
            ))}
          </nav>
          <Table head={["When", "Channel", "Message", "To", "Reservation", "Status"]} empty="No messages.">
            {log.map((n) => (
              <tr key={n.id}>
                <td className="whitespace-nowrap text-xs">{formatDateTime(n.created_at)}</td>
                <td>{n.channel}</td>
                <td>{n.template.replace(/_/g, " ")}</td>
                <td className="text-xs">{n.recipient}</td>
                <td>{n.reference && <Link className="adm-link font-mono text-xs" href={`/admin/reservations/${n.booking_id}`}>{n.reference}</Link>}</td>
                <td>
                  <StatusBadge status={n.status} />
                  {n.last_error && <p className="max-w-xs text-xs text-red-800">{n.last_error}</p>}
                </td>
              </tr>
            ))}
          </Table>
        </Card>
      </div>
    </>
  );
}
