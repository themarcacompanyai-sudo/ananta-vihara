import { requireStaffPage, authMode } from "@/server/auth/session";
import { listStaff } from "@/server/services/staff";
import { canAssignRole, ROLE_LABEL, ROLE_PERMISSIONS, ROLES } from "@/lib/domain/rbac";
import { formatDateTime } from "@/lib/dates";
import { ActionButton, ApiForm } from "@/components/admin/ApiForm";
import { Badge, Card, Field, Notice, PageHeader, Table } from "@/components/admin/ui";

export const metadata = { title: "Staff & permissions" };

export default async function StaffPage() {
  const me = await requireStaffPage("staff.manage");
  const staff = await listStaff();
  const assignable = ROLES.filter((r) => canAssignRole(me.roles, r));
  const mode = authMode();
  return (
    <>
      <PageHeader eyebrow="Business" title="Staff & permissions">
        Accounts are invitation-only. Permissions are enforced on the server for every page and API call, not just hidden in the menu.
      </PageHeader>
      <div className="grid gap-5 xl:grid-cols-3">
        <div className="space-y-5 xl:col-span-2">
          <Card title="Team" pad={false}>
            <Table head={["Person", "Roles", "Two-factor", "Last sign-in", "Status", ""]}>
              {staff.map((s) => {
                const editable = s.id !== me.id && s.roles.every((r) => canAssignRole(me.roles, r));
                const api = `/api/v1/admin/staff/${s.id}`;
                return (
                  <tr key={s.id} className={s.is_active ? "" : "opacity-60"}>
                    <td>
                      <p className="font-medium">{s.full_name || "—"}{s.id === me.id && <span className="text-xs text-stone"> (you)</span>}</p>
                      <p className="text-xs text-stone">{s.email}</p>
                    </td>
                    <td>
                      {editable ? (
                        <details>
                          <summary className="cursor-pointer">
                            <span className="inline-flex flex-wrap gap-1">{s.roles.map((r) => <Badge key={r} tone={r === "super_admin" ? "gold" : "grey"}>{ROLE_LABEL[r]}</Badge>)}</span>
                          </summary>
                          <ApiForm action={api} method="PATCH" submitLabel="Save roles" className="mt-2 w-56 !space-y-2">
                            {assignable.map((r) => (
                              <label key={r} className="flex items-center gap-2 text-xs">
                                <input type="checkbox" name="roles:multi" value={r} defaultChecked={s.roles.includes(r)} className="accent-emerald" /> {ROLE_LABEL[r]}
                              </label>
                            ))}
                          </ApiForm>
                        </details>
                      ) : (
                        <span className="inline-flex flex-wrap gap-1">{s.roles.map((r) => <Badge key={r} tone={r === "super_admin" ? "gold" : "grey"}>{ROLE_LABEL[r]}</Badge>)}</span>
                      )}
                    </td>
                    <td className="text-xs">
                      {s.mfa_required ? "Required" : "Optional"}
                      {editable && (
                        <div className="mt-1 [&_button]:px-2 [&_button]:py-0.5 [&_button]:text-xs">
                          <ActionButton action={api} method="PATCH" body={{ mfa_required: !s.mfa_required }} label={s.mfa_required ? "Make optional" : "Require"} />
                        </div>
                      )}
                    </td>
                    <td className="whitespace-nowrap text-xs">{s.last_sign_in_at ? formatDateTime(s.last_sign_in_at) : "Never"}</td>
                    <td>{s.is_active ? <Badge tone="green">active</Badge> : <Badge tone="red">deactivated</Badge>}</td>
                    <td className="[&_button]:px-2 [&_button]:py-1 [&_button]:text-xs">
                      {editable &&
                        (s.is_active ? (
                          <ActionButton action={api} method="PATCH" body={{ is_active: false }} label="Deactivate" variant="danger" confirm={`Remove ${s.email}'s access immediately?`} />
                        ) : (
                          <ActionButton action={api} method="PATCH" body={{ is_active: true }} label="Reactivate" />
                        ))}
                    </td>
                  </tr>
                );
              })}
            </Table>
          </Card>
          <Card title="What each role can do">
            <div className="grid gap-4 text-xs sm:grid-cols-2 lg:grid-cols-3">
              {ROLES.map((r) => (
                <div key={r}>
                  <p className="mb-1 text-sm font-semibold text-forest">{ROLE_LABEL[r]}</p>
                  <p className="text-stone">{ROLE_PERMISSIONS[r].length === 0 ? "—" : ROLE_PERMISSIONS[r].join(", ").replace(/\./g, " ")}</p>
                </div>
              ))}
            </div>
          </Card>
        </div>
        <Card title="Invite a team member">
          {mode === "dev" && <div className="mb-4"><Notice tone="grey">Development: the account is created locally and can sign in from the dev account picker. In production Supabase emails an invitation link.</Notice></div>}
          {mode === "unconfigured" ? (
            <Notice tone="red">Authentication is not configured, so staff cannot be invited.</Notice>
          ) : (
            <ApiForm action="/api/v1/admin/staff" submitLabel="Send invitation" resetOnSuccess>
              <Field label="Full name"><input name="full_name" required minLength={2} className="adm-input" /></Field>
              <Field label="Email"><input name="email" type="email" required className="adm-input" /></Field>
              <fieldset>
                <legend className="adm-label mb-2">Roles</legend>
                <div className="space-y-1">
                  {assignable.map((r) => (
                    <label key={r} className="flex items-center gap-2 text-sm">
                      <input type="checkbox" name="roles:multi" value={r} className="accent-emerald" /> {ROLE_LABEL[r]}
                    </label>
                  ))}
                </div>
              </fieldset>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="mfa_required:bool" defaultChecked className="accent-emerald" /> Require two-factor sign-in</label>
            </ApiForm>
          )}
        </Card>
      </div>
    </>
  );
}
