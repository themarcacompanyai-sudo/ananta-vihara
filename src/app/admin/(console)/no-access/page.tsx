import { requireStaffPage } from "@/server/auth/session";
import { PageHead } from "@/components/avx/view";

export const metadata = { title: "No access" };

export default async function NoAccessPage() {
  await requireStaffPage();
  return (
    <div className="avx avx-page">
      <PageHead eyebrow="Admin" title="Nothing here" em="yet" text="Your role has no pages switched on. Ask a super admin to give it access in Staff & roles." />
    </div>
  );
}
