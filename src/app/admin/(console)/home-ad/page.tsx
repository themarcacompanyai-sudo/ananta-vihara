import { connection } from "next/server";
import { requireStaffPage } from "@/server/auth/session";
import { homeAdsBoard } from "@/server/console/home-ads";
import { picturesBoard } from "@/server/console/pictures";
import { integrations } from "@/server/env";
import { ADS_AT_ONCE } from "@/server/services/home-ads";
import { HomeAdsPanel } from "@/components/avx/HomeAdsPanel";

export const metadata = { title: "Homepage ad" };

export default async function HomeAdPage() {
  await requireStaffPage("website.manage");
  await connection();
  const [b, { library }] = await Promise.all([homeAdsBoard(), picturesBoard()]);
  return <HomeAdsPanel b={b} library={library} storage={integrations.storage()} atOnce={ADS_AT_ONCE} />;
}
