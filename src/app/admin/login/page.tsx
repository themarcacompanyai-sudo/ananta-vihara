import { redirect } from "next/navigation";
import { authMode, getStaffUser } from "@/server/auth/session";
import { q } from "@/server/db";
import { ROLE_LABEL, type Role } from "@/lib/domain/rbac";
import { AuthShell } from "@/components/admin/AuthShell";
import { LoginForm } from "@/components/admin/AuthForms";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in" };

export default async function AdminLogin({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const sp = await searchParams;
  const next = sp.next?.startsWith("/admin") ? sp.next : "/admin";
  if (await getStaffUser()) redirect(next);
  const mode = authMode();
  const devAccounts =
    mode === "dev"
      ? (
          await q<{ email: string; role_key: string }>(
            `select p.email, min(ur.role_key) as role_key from profiles p join user_roles ur on ur.user_id = p.id where p.is_staff and p.is_active group by p.email order by p.email`,
          )
        ).map((r) => ({ email: r.email, label: ROLE_LABEL[r.role_key as Role] ?? r.role_key }))
      : [];
  return (
    <AuthShell title="Staff sign in">
      <LoginForm mode={mode} next={next} devAccounts={devAccounts} />
    </AuthShell>
  );
}
