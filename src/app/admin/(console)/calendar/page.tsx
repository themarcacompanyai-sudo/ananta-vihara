import { requireStaffPage } from "@/server/auth/session";
import { calendarMonth } from "@/server/console/operations";
import { CalendarPanel } from "@/components/avx/CalendarPanel";
import { isIsoDate, todayIST } from "@/lib/dates";

export const metadata = { title: "Calendar" };

export default async function CalendarPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const staff = await requireStaffPage("calendar.view");
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? sp[k] : "");
  const today = todayIST();
  const day = isIsoDate(one("day")) ? one("day") : "";
  const month = /^20\d{2}-(0[1-9]|1[0-2])$/.test(one("m")) ? one("m") : (day || today).slice(0, 7);
  return <CalendarPanel key={`${month}${day}`} {...await calendarMonth(month)} today={today} view={one("v") === "month" ? "month" : "timeline"} openDay={day} canBlock={staff.permissions.has("inventory.block")} />;
}
