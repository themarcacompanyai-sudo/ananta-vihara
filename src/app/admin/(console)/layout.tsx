import { after } from "next/server";
import { requireStaffPage } from "@/server/auth/session";
import { EDITABLE_ROLES, ROLE_LABEL, type Role } from "@/lib/domain/rbac";
import { CONSOLE_NAV, MORE_NAV } from "@/components/admin/nav";
import { DeskProvider } from "@/components/avx/desk/Desk";
import { AdminShell } from "@/components/admin/Sidebar";
import { consoleBadges } from "@/server/console/badges";
import { env } from "@/server/env";
import { catchUp } from "@/server/services/background";

export const dynamic = "force-dynamic";

export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const staff = await requireStaffPage();
  after(() => catchUp());
  const can = (i: { permission: Parameters<typeof staff.permissions.has>[0] }) => staff.permissions.has(i.permission);
  const items = [...CONSOLE_NAV.map((i) => ({ ...i, locked: !can(i) })), ...MORE_NAV.filter(can).map((i) => ({ ...i, locked: false }))];
  return (
    <AdminShell
      items={items}
      badges={await consoleBadges(staff.permissions)}
      env={env().APP_ENV}
      canSearch={staff.permissions.has("bookings.view")}
      viewAs={
        staff.canViewAs
          ? { current: staff.viewAs ?? "super_admin", options: (["super_admin", ...EDITABLE_ROLES] as Role[]).map((r) => ({ value: r, label: ROLE_LABEL[r] })) }
          : null
      }
      user={{ name: staff.fullName, email: staff.email, roles: staff.roles.map((r) => ROLE_LABEL[r as Role] ?? r).join(", ") }}
    >
      <DeskProvider
        can={{
          manage: staff.permissions.has("bookings.manage"),
          collect: staff.permissions.has("bookings.collect"),
          cancel: staff.permissions.has("bookings.cancel"),
          idProofs: staff.permissions.has("id_proofs.view"),
        }}
      >
        {children}
      </DeskProvider>
    </AdminShell>
  );
}
