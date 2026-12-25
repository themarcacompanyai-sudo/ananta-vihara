import { requireStaffPage } from "@/server/auth/session";
import { listStaff } from "@/server/services/staff";
import { permissionMatrix } from "@/server/console/staff";
import { canAssignRole, ROLES } from "@/lib/domain/rbac";
import { StaffPanel } from "@/components/avx/StaffPanel";

export const metadata = { title: "Staff & roles" };

export default async function StaffPage() {
  const me = await requireStaffPage("staff.manage");
  const [people, matrix] = [await listStaff(), await permissionMatrix()];
  const assignable = ROLES.filter((r) => canAssignRole(me.roles, r, me.permissions));
  return (
    <StaffPanel
      people={people.map((s) => ({ id: s.id, name: s.full_name || s.email, email: s.email, active: s.is_active, roles: s.roles, editable: s.id !== me.id && s.roles.every((r) => assignable.includes(r)) }))}
      matrix={matrix}
      assignable={assignable}
      canEditMatrix={me.roles.some((r) => r === "super_admin" || r === "administrator")}
    />
  );
}
