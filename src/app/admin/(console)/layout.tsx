import { requireStaffPage } from "@/server/auth/session";
import { ROLE_LABEL, type Role } from "@/lib/domain/rbac";
import { ADMIN_NAV } from "@/components/admin/nav";
import { AdminShell } from "@/components/admin/Sidebar";
import { env } from "@/server/env";

export const dynamic = "force-dynamic";

export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const staff = await requireStaffPage();
  const items = ADMIN_NAV.filter((i) => staff.permissions.has(i.permission));
  return (
    <AdminShell
      items={items}
      env={env().APP_ENV}
      canSearch={staff.permissions.has("bookings.view")}
      user={{ name: staff.fullName, email: staff.email, roles: staff.roles.map((r) => ROLE_LABEL[r as Role] ?? r).join(", ") }}
    >
      {children}
    </AdminShell>
  );
}
