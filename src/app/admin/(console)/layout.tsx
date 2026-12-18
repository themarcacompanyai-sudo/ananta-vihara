import { requireStaffPage } from "@/server/auth/session";
import { ROLE_LABEL, type Role } from "@/lib/domain/rbac";
import { ADMIN_NAV } from "@/components/admin/nav";
import { Sidebar } from "@/components/admin/Sidebar";
import { env } from "@/server/env";

export const dynamic = "force-dynamic";

export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const staff = await requireStaffPage();
  const items = ADMIN_NAV.filter((i) => staff.permissions.has(i.permission));
  const envLabel = env().APP_ENV;
  return (
    <div className="min-h-screen">
      <Sidebar items={items} user={{ name: staff.fullName, email: staff.email, roles: staff.roles.map((r) => ROLE_LABEL[r as Role] ?? r).join(", ") }} />
      <div className="lg:pl-64">
        {envLabel !== "production" && (
          <div className="bg-gold/20 px-6 py-1.5 text-center text-xs text-[#6b5228]">
            {envLabel === "development" ? "Development environment — demo data may be shown" : "Staging environment"}
          </div>
        )}
        <main className="mx-auto max-w-[1400px] px-5 py-8 md:px-8">{children}</main>
      </div>
    </div>
  );
}
