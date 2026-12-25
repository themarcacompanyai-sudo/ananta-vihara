import { connection } from "next/server";
import { requireStaffPage } from "@/server/auth/session";
import { leadCards } from "@/server/console/leads";
import { integrations } from "@/server/env";
import { LeadsPanel } from "@/components/avx/LeadsPanel";

export const metadata = { title: "Leads pipeline" };

export default async function LeadsPage() {
  await requireStaffPage("leads.manage");
  await connection();
  const leads = await leadCards();
  return <LeadsPanel leads={leads} now={new Date().getTime()} connected={integrations.metaLeads() || integrations.googleLeads()} />;
}
