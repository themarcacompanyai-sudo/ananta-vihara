import Link from "next/link";
import { requireStaffPage } from "@/server/auth/session";
import { housekeepingBoard, taskFilterSchema } from "@/server/services/admin-ops";
import { addDays, formatDate, formatDateTime } from "@/lib/dates";
import { ActionButton, ApiForm } from "@/components/admin/ApiForm";
import { Badge, Card, Field, PageHeader, StatusBadge, Table } from "@/components/admin/ui";

export const metadata = { title: "Housekeeping" };

const PRIORITY_TONE = { urgent: "red", high: "gold", normal: "grey", low: "grey" } as const;

export default async function HousekeepingPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const staff = await requireStaffPage("housekeeping.manage");
  const f = taskFilterSchema.parse(await searchParams);
  const board = await housekeepingBoard(f);
  const canBlock = staff.permissions.has("inventory.block");
  return (
    <>
      <PageHeader eyebrow="Operations" title="Housekeeping">
        Turnover tasks are created automatically at check-out. Shown: {f.status === "all" ? "all tasks" : `${f.status.replace(/_/g, " ")} tasks due by ${formatDate(board.date)}`}.
      </PageHeader>
      <nav className="mb-5 flex flex-wrap gap-2">
        {(["open", "in_progress", "done", "all"] as const).map((s) => (
          <Link key={s} href={`/admin/housekeeping?status=${s}${f.date ? `&date=${f.date}` : ""}`} className={`adm-btn ${f.status === s ? "adm-btn-primary" : "adm-btn-secondary"}`}>
            {s === "all" ? "All" : s.replace(/_/g, " ")}
          </Link>
        ))}
        <Link href={`/admin/housekeeping?date=${addDays(board.date, 1)}&status=${f.status}`} className="adm-btn adm-btn-secondary">Include tomorrow</Link>
      </nav>
      <div className="grid gap-5 xl:grid-cols-3">
        <div className="space-y-5 xl:col-span-2">
          <Card title="Tasks" pad={false}>
            <Table head={["Due", "Unit", "Task", "Assigned", "Status", ""]} empty="Nothing to do here.">
              {board.tasks.map((t) => (
                <tr key={t.id}>
                  <td className="whitespace-nowrap">{formatDate(t.due_on)}</td>
                  <td><span className="font-mono">{t.unit_code}</span><p className="text-xs text-stone">{t.room_name}</p></td>
                  <td>
                    {t.kind.replace(/_/g, " ")}
                    {t.reference && <span className="font-mono text-xs text-stone"> · {t.reference}</span>}
                    {t.notes && <p className="text-xs text-stone">{t.notes}</p>}
                  </td>
                  <td>
                    <AssignSelect taskId={t.id} current={t.assigned_to} staff={board.staff} />
                  </td>
                  <td><StatusBadge status={t.status} /></td>
                  <td className="space-x-1 whitespace-nowrap [&_button]:px-2 [&_button]:py-1 [&_button]:text-xs">
                    {t.status === "open" && <ActionButton action={`/api/v1/admin/housekeeping/${t.id}`} method="PATCH" body={{ status: "in_progress" }} label="Start" />}
                    {(t.status === "open" || t.status === "in_progress") && <ActionButton action={`/api/v1/admin/housekeeping/${t.id}`} method="PATCH" body={{ status: "done" }} label="Done" variant="primary" />}
                    {t.status === "done" && <ActionButton action={`/api/v1/admin/housekeeping/${t.id}`} method="PATCH" body={{ status: "open" }} label="Reopen" />}
                  </td>
                </tr>
              ))}
            </Table>
          </Card>
          <Card title="Maintenance issues">
            <ul className="divide-y divide-cream text-sm">
              {board.maintenance.map((m) => (
                <li key={m.id} className="flex flex-wrap items-start gap-3 py-3">
                  <Badge tone={PRIORITY_TONE[m.priority as keyof typeof PRIORITY_TONE]}>{m.priority}</Badge>
                  <div className="min-w-0 flex-1">
                    <p><span className="font-mono">{m.unit_code}</span> · <strong>{m.title}</strong></p>
                    {m.description && <p className="text-xs text-stone">{m.description}</p>}
                    <p className="text-xs text-stone">Reported {formatDateTime(m.created_at)}{m.block_id ? " · unit blocked" : ""}</p>
                  </div>
                  <StatusBadge status={m.status} />
                  <span className="space-x-1 [&_button]:px-2 [&_button]:py-1 [&_button]:text-xs">
                    {m.status === "open" && <ActionButton action={`/api/v1/admin/maintenance/${m.id}`} method="PATCH" body={{ status: "in_progress" }} label="Start" />}
                    <ActionButton action={`/api/v1/admin/maintenance/${m.id}`} method="PATCH" body={{ status: "resolved" }} label="Resolved" variant="primary" />
                  </span>
                </li>
              ))}
              {board.maintenance.length === 0 && <li className="py-2 text-stone">No open issues.</li>}
            </ul>
            {board.maintenance.some((m) => m.block_id) && <p className="mt-2 text-xs text-stone">Resolving an issue does not release its block: release it under Room Inventory when the unit is ready.</p>}
          </Card>
        </div>
        <div className="space-y-5">
          <Card title={`Arriving ${formatDate(board.date)}`}>
            <ul className="space-y-1 text-sm">
              {board.arrivals.map((a) => <li key={a.reference}><span className="font-mono">{a.unit_code}</span> · {a.guest_name}</li>)}
              {board.arrivals.length === 0 && <li className="text-stone">No arrivals.</li>}
            </ul>
          </Card>
          <Card title="New task">
            <ApiForm action="/api/v1/admin/housekeeping" submitLabel="Add task" resetOnSuccess>
              <Field label="Unit">
                <select name="unit_id" className="adm-input">{board.units.map((u) => <option key={u.id} value={u.id}>{u.code} · {u.room_name}</option>)}</select>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Type">
                  <select name="kind" className="adm-input">
                    {["daily", "turnover", "deep_clean", "inspection", "other"].map((k) => <option key={k} value={k}>{k.replace(/_/g, " ")}</option>)}
                  </select>
                </Field>
                <Field label="Due"><input type="date" name="due_on" defaultValue={board.date} required className="adm-input" /></Field>
              </div>
              <Field label="Assign to">
                <select name="assigned_to" className="adm-input"><option value="">Unassigned</option>{board.staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
              </Field>
              <Field label="Notes"><input name="notes" className="adm-input" /></Field>
            </ApiForm>
          </Card>
          <Card title="Report a maintenance issue">
            <ApiForm action="/api/v1/admin/maintenance" submitLabel="Report issue" resetOnSuccess>
              <Field label="Unit">
                <select name="unit_id" className="adm-input">{board.units.map((u) => <option key={u.id} value={u.id}>{u.code} · {u.room_name}</option>)}</select>
              </Field>
              <Field label="What is wrong"><input name="title" required minLength={3} className="adm-input" /></Field>
              <Field label="Details"><textarea name="description" rows={2} className="adm-input" /></Field>
              <Field label="Priority">
                <select name="priority" defaultValue="normal" className="adm-input">{["low", "normal", "high", "urgent"].map((p) => <option key={p}>{p}</option>)}</select>
              </Field>
              {canBlock && (
                <fieldset className="space-y-2 rounded-lg border border-cream p-3">
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="block:bool" className="accent-emerald" /> Block the unit so it can&apos;t be sold</label>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="From"><input type="date" name="block_from" defaultValue={board.date} className="adm-input" /></Field>
                    <Field label="Until"><input type="date" name="block_until" defaultValue={addDays(board.date, 1)} className="adm-input" /></Field>
                  </div>
                </fieldset>
              )}
            </ApiForm>
          </Card>
        </div>
      </div>
    </>
  );
}

function AssignSelect({ taskId, current, staff }: { taskId: string; current: string | null; staff: { id: string; name: string }[] }) {
  return (
    <ApiForm action={`/api/v1/admin/housekeeping/${taskId}`} method="PATCH" submitLabel="Set" inline className="[&_button]:px-2 [&_button]:py-1 [&_button]:text-xs">
      <select name="assigned_to" defaultValue={current ?? ""} className="adm-input py-1 text-xs" aria-label="Assign task">
        <option value="">Unassigned</option>
        {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select>
    </ApiForm>
  );
}
