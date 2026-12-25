import { requireStaffPage } from "@/server/auth/session";
import { roomCards } from "@/server/console/operations";
import { env } from "@/server/env";
import { RoomsPanel } from "@/components/avx/RoomsPanel";

export const metadata = { title: "Rooms & pricing" };

export default async function RoomsPage() {
  await requireStaffPage("rooms.manage");
  return <RoomsPanel {...await roomCards()} site={env().APP_URL.replace(/^https?:\/\//, "")} />;
}
