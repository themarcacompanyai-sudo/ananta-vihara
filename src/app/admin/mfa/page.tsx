import { redirect } from "next/navigation";
import { getStaffUser } from "@/server/auth/session";
import { AuthShell } from "@/components/admin/AuthShell";
import { MfaForm } from "@/components/admin/AuthForms";

export const dynamic = "force-dynamic";
export const metadata = { title: "Two-factor verification" };

export default async function MfaPage() {
  const staff = await getStaffUser();
  if (!staff) redirect("/admin/login");
  if (!staff.mfaPending) redirect("/admin");
  return (
    <AuthShell title="Two-factor verification">
      <MfaForm />
    </AuthShell>
  );
}
