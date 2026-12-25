import { requireStaffPage } from "@/server/auth/session";
import { housekeepingTasks } from "@/server/console/operations";
import { HousekeepingPanel } from "@/components/avx/HousekeepingPanel";

export const metadata = { title: "Housekeeping" };

export default async function HousekeepingPage() {
  await requireStaffPage("housekeeping.manage");
  return <HousekeepingPanel {...await housekeepingTasks()} />;
}
