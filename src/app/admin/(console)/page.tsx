import { requireStaffPage } from "@/server/auth/session";
import { analyticsBoard } from "@/server/console/analytics";
import { DashboardPanel } from "@/components/avx/DashboardPanel";
import { readRange } from "@/lib/domain/range";
import { todayIST } from "@/lib/dates";

export const metadata = { title: "Business analytics" };

export default async function AnalyticsHome({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const staff = await requireStaffPage("analytics.view");
  const today = todayIST();
  const range = readRange(await searchParams, today);
  return <DashboardPanel b={await analyticsBoard(range)} range={range} today={today} canSeo={staff.permissions.has("seo.manage")} />;
}
