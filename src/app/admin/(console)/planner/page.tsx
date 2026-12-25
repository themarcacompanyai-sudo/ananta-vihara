import { connection } from "next/server";
import { requireStaffPage } from "@/server/auth/session";
import { plannerBoard } from "@/server/console/planner";
import { PlannerPanel } from "@/components/avx/PlannerPanel";

export const metadata = { title: "Journey planner" };

export default async function PlannerPage() {
  await requireStaffPage("planner.manage");
  await connection();
  return <PlannerPanel b={await plannerBoard()} circuits="/admin/circuits" />;
}
