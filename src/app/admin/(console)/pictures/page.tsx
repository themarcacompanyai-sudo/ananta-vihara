import { connection } from "next/server";
import { requireStaffPage } from "@/server/auth/session";
import { picturesBoard } from "@/server/console/pictures";
import { integrations } from "@/server/env";
import { PicturesPanel } from "@/components/avx/PicturesPanel";

export const metadata = { title: "Website pictures" };

export default async function PicturesPage({ searchParams }: PageProps<"/admin/pictures">) {
  await requireStaffPage("website.manage");
  await connection();
  const { show } = await searchParams;
  const start = show === "home" || show === "temple" || show === "festival" ? show : "article";
  return <PicturesPanel b={await picturesBoard()} storage={integrations.storage()} start={start} />;
}
