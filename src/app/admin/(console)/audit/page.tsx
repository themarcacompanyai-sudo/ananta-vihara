import Link from "next/link";
import { requireStaffPage } from "@/server/auth/session";
import { auditFilterSchema, listAudit } from "@/server/services/admin-inbox";
import { formatDateTime } from "@/lib/dates";
import { Card, PageHeader, Pager, Table } from "@/components/admin/ui";

export const metadata = { title: "Audit log" };

const short = (v: unknown) => {
  if (v == null) return "";
  const s = JSON.stringify(v);
  return s.length > 220 ? s.slice(0, 220) + "…" : s;
};

export default async function AuditPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireStaffPage("audit.view");
  const sp = await searchParams;
  const f = auditFilterSchema.parse(sp);
  const { rows, hasMore } = await listAudit(f);
  const qs = new URLSearchParams(Object.entries(sp).filter(([k, v]) => k !== "page" && v) as [string, string][]).toString();
  return (
    <>
      <PageHeader eyebrow="Business" title="Audit log">
        Every staff action that changes data, with who did it and what changed. Entries cannot be edited or deleted from the dashboard.
      </PageHeader>
      <form className="mb-4 flex flex-wrap items-end gap-3">
        <label><span className="adm-label">Staff email</span><input name="actor" defaultValue={f.actor} className="adm-input" /></label>
        <label><span className="adm-label">Action starts with</span><input name="action" defaultValue={f.action} placeholder="booking., settings." className="adm-input" /></label>
        <label><span className="adm-label">Entity type or ID</span><input name="entity" defaultValue={f.entity} className="adm-input" /></label>
        <label><span className="adm-label">From</span><input type="date" name="from" defaultValue={f.from} className="adm-input" /></label>
        <label><span className="adm-label">To</span><input type="date" name="to" defaultValue={f.to} className="adm-input" /></label>
        <button className="adm-btn adm-btn-secondary">Filter</button>
        <Link href="/admin/audit" className="self-center text-sm text-stone underline">Reset</Link>
      </form>
      <Card pad={false}>
        <Table head={["When", "Who", "Action", "Entity", "Change"]} empty="No entries.">
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="whitespace-nowrap text-xs">{formatDateTime(r.created_at)}</td>
              <td className="text-xs">{r.actor_email ?? "system"}{r.ip && <p className="text-stone">{r.ip}</p>}</td>
              <td className="font-mono text-xs">{r.action}</td>
              <td className="text-xs">{r.entity_type}{r.entity_id && <p className="font-mono text-stone">{r.entity_id.slice(0, 13)}</p>}</td>
              <td className="max-w-md break-all font-mono text-[11px] text-stone">
                {r.before != null && <p><span className="text-red-800">−</span> {short(r.before)}</p>}
                {r.after != null && <p><span className="text-emerald">+</span> {short(r.after)}</p>}
              </td>
            </tr>
          ))}
        </Table>
        <Pager page={f.page} hasMore={hasMore} base={`/admin/audit${qs ? `?${qs}` : ""}`} />
      </Card>
    </>
  );
}
