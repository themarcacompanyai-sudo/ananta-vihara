import { connection } from "next/server";
import { requireStaffPage } from "@/server/auth/session";
import { socialBoard } from "@/server/console/social";
import { SocialPanel } from "@/components/avx/SocialPanel";
import { addDays, todayIST } from "@/lib/dates";

export const metadata = { title: "Content calendar" };

export default async function ContentCalendarPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const staff = await requireStaffPage("social.manage");
  await connection();
  const sp = await searchParams;
  const today = todayIST();
  const month = /^20\d{2}-(0[1-9]|1[0-2])$/.test(sp.m ?? "") ? sp.m : today.slice(0, 7);
  const b = await socialBoard(addDays(`${month}-01`, -7), addDays(`${month}-28`, 14));
  const view = sp.v === "board" || sp.v === "list" ? sp.v : "month";
  return <SocialPanel b={b} month={month} today={today} now={new Date().getTime()} view={view} canApprove={staff.permissions.has("content.approve")} />;
}
