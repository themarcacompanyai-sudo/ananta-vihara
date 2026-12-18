import { AuthShell } from "@/components/admin/AuthShell";
import { NewPasswordForm } from "@/components/admin/AuthForms";

export const metadata = { title: "Set a new password" };

export default function ResetPasswordPage() {
  return (
    <AuthShell title="Set a new password">
      <NewPasswordForm />
    </AuthShell>
  );
}
