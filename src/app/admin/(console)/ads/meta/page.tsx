import { connection } from "next/server";
import { requireStaffPage } from "@/server/auth/session";
import { adsBoard } from "@/server/console/ads";
import { AdsPanel } from "@/components/avx/AdsPanel";
import { readRange } from "@/lib/domain/range";
import { todayIST } from "@/lib/dates";

export const metadata = { title: "Meta Ads" };

export default async function AdsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireStaffPage("ads.meta");
  await connection();
  const today = todayIST();
  const range = readRange(await searchParams, today);
  return <AdsPanel p="meta" b={await adsBoard("meta", range)} range={range} today={today} />;
}
