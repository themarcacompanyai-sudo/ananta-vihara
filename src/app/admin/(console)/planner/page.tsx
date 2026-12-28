import { connection } from "next/server";
import { requireStaffPage } from "@/server/auth/session";
import { plannerBoard } from "@/server/console/planner";
import { PlannerPanel } from "@/components/avx/PlannerPanel";

export const metadata = { title: "Journey planner" };

export default async function PlannerPage() {
  const staff = await requireStaffPage("planner.manage");
  await connection();
  return <PlannerPanel b={await plannerBoard({ contacts: staff.permissions.has("guests.view") })} circuits="/admin/circuits" />;
}
