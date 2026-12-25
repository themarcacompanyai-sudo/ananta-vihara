import "server-only";
import { z } from "zod";
import { EDITABLE_ROLES, MODULES, permissionsFor, ROLES, type PermissionOverride, type Role } from "@/lib/domain/rbac";
import { db, q } from "../db";
import { forbidden } from "../errors";
import { audit } from "../services/audit";
import { inviteStaff, updateStaff } from "../services/staff";
import { action } from "./action";

/** Which modules each role can open, as the permission table shows them. */
export async function permissionMatrix(): Promise<Record<string, Record<string, boolean>>> {
  const rows = await q<{ role_key: string; permission: string; allowed: boolean }>(`select role_key, permission, allowed from role_permissions`);
  const overrides = rows.map((r): PermissionOverride => [r.role_key, r.permission, r.allowed]);
  return Object.fromEntries(
    ["super_admin", ...EDITABLE_ROLES].map((role) => {
      const perms = permissionsFor([role], overrides);
      return [role, Object.fromEntries(MODULES.map((m) => [m.key, perms.has(m.view)]))];
    }),
  );
}

export const staffActions = {
  "staff.invite": action(
    "staff.manage",
    z.object({ full_name: z.string().trim().min(2, "Enter a name").max(120), email: z.string().trim().toLowerCase().email("Enter an email address"), role: z.enum(ROLES) }),
    (i, { staff, actor }) => inviteStaff({ full_name: i.full_name, email: i.email, roles: [i.role], mfa_required: false }, staff, actor),
  ),
  "staff.active": action("staff.manage", z.object({ id: z.string().uuid(), active: z.boolean() }), async (i, { staff, actor }) => {
    await updateStaff(i.id, { is_active: i.active }, staff, actor);
  }),
  "staff.role": action("staff.manage", z.object({ id: z.string().uuid(), role: z.enum(ROLES) }), async (i, { staff, actor }) => {
    await updateStaff(i.id, { roles: [i.role] }, staff, actor);
  }),
  "staff.permission": action(
    "staff.manage",
    z.object({ role: z.enum(EDITABLE_ROLES as [Role, ...Role[]]), module: z.enum(MODULES.map((m) => m.key) as [string, ...string[]]), allowed: z.boolean() }),
    async (i, { staff, actor }) => {
      // Otherwise someone who manages staff could widen their own role.
      if (!staff.roles.some((r) => r === "super_admin" || r === "administrator")) throw forbidden("Only a super admin can change what a role may do.");
      const grants = MODULES.find((m) => m.key === i.module)!.grants;
      await (await db()).transaction(async (tx) => {
        for (const p of grants) {
          await tx.query(
            `insert into role_permissions (role_key, permission, allowed, updated_by) values ($1, $2, $3, $4)
             on conflict (role_key, permission) do update set allowed = excluded.allowed, updated_by = excluded.updated_by, updated_at = now()`,
            [i.role, p, i.allowed, staff.id],
          );
        }
        await audit(actor, "staff.permission_changed", "role", i.role, { after: { module: i.module, allowed: i.allowed } }, tx);
      });
    },
  ),
};
