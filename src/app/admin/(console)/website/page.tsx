import { connection } from "next/server";
import { requireStaffPage } from "@/server/auth/session";
import { websiteBoard } from "@/server/console/website";
import { WebsitePanel } from "@/components/avx/WebsitePanel";

export const metadata = { title: "Website content" };

export default async function WebsitePage() {
  await requireStaffPage("website.manage");
  await connection();
  const b = await websiteBoard();
  return <WebsitePanel key={JSON.stringify(b.timings)} b={b} />;
}
