import { connection } from "next/server";
import { requireStaffPage } from "@/server/auth/session";
import { allAdsBoard } from "@/server/console/ads";
import { AllAdsPanel } from "@/components/avx/AdsPanel";
import { readRange } from "@/lib/domain/range";
import { todayIST } from "@/lib/dates";

export const metadata = { title: "All ads" };

export default async function AdsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireStaffPage("ads.view");
  await connection();
  const today = todayIST();
  const range = readRange(await searchParams, today);
  return <AllAdsPanel b={await allAdsBoard(range)} range={range} today={today} />;
}
