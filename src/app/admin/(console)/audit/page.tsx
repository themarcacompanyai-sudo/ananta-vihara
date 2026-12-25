import Link from "next/link";
import { requireStaffPage } from "@/server/auth/session";
import { auditFilterSchema, listAudit } from "@/server/services/admin-inbox";
import { auditDetail, auditLook, auditTitle } from "@/lib/domain/audit-text";
import { formatDateTime } from "@/lib/dates";
import { Ic } from "@/components/avx/Icon";
import { ago, PageHead } from "@/components/avx/view";

export const metadata = { title: "Audit log" };

export default async function AuditPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireStaffPage("audit.view");
  const sp = await searchParams;
  const f = auditFilterSchema.parse(sp);
  const { rows, hasMore } = await listAudit(f);
  const link = (page: number) => `/admin/audit?${new URLSearchParams([...Object.entries(sp).filter(([k, v]) => k !== "page" && v), ["page", String(page)]])}`;
  return (
    <div className="avx avx-page">
      <PageHead eyebrow="Admin" title="Audit" em="log" text="Every change, who made it and when. It can't be edited, even by the super admin." />
      <form className="toolbar">
        <div className="range">
          <input name="actor" defaultValue={f.actor} placeholder="Staff email" aria-label="Staff email" />
          <input name="action" defaultValue={f.action} placeholder="Action, e.g. booking" aria-label="Action starts with" />
          <input type="date" name="from" defaultValue={f.from} aria-label="From date" />
          <span className="range__to">→</span>
          <input type="date" name="to" defaultValue={f.to} aria-label="To date" />
          <button className="btn btn--saffron btn--sm">Filter</button>
          <Link href="/admin/audit" className="linkbtn">Reset</Link>
        </div>
      </form>
      <section className="card">
        {rows.length === 0 && <p className="empty">No entries match.</p>}
        <ul className="timeline">
          {rows.map((r, i) => {
            const look = auditLook(r.action);
            const detail = auditDetail(r.before, r.after);
            return (
              <li key={r.id} style={{ ["--i" as string]: Math.min(i, 20) }}>
                <span className="tl__ic" style={{ ["--c" as string]: `rgb(var(${look.tint}))` }}>
                  <Ic n={look.icon} />
                </span>
                <div>
                  <b>{r.actor_email ?? "system"}</b> · {auditTitle(r.action)}
                  {detail && <small>{detail}</small>}
                  {(r.before != null || r.after != null) && (
                    <details className="tl__more">
                      <summary>Full record</summary>
                      {r.entity_type} {r.entity_id}
                      {r.ip && ` · from ${r.ip}`}
                      {r.before != null && <div>Before: {JSON.stringify(r.before)}</div>}
                      {r.after != null && <div>After: {JSON.stringify(r.after)}</div>}
                    </details>
                  )}
                </div>
                <time dateTime={new Date(r.created_at).toISOString()} title={formatDateTime(r.created_at)}>{ago(r.created_at)}</time>
              </li>
            );
          })}
        </ul>
        {(f.page > 1 || hasMore) && (
          <p style={{ display: "flex", gap: ".5rem", marginTop: "1rem" }}>
            {f.page > 1 && <Link className="btn btn--ghost btn--sm" href={link(f.page - 1)}>Newer</Link>}
            {hasMore && <Link className="btn btn--ghost btn--sm" href={link(f.page + 1)}>Older</Link>}
          </p>
        )}
      </section>
    </div>
  );
}
