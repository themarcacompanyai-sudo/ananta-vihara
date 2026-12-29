import { connection } from "next/server";
import { requireStaffPage } from "@/server/auth/session";
import { whatsappBoard } from "@/server/console/whatsapp";
import { WhatsAppPanel } from "@/components/avx/WhatsAppPanel";

export const metadata = { title: "WhatsApp" };

export default async function WhatsAppPage() {
  const staff = await requireStaffPage("automations.manage");
  await connection();
  return <WhatsAppPanel b={await whatsappBoard()} canRegister={staff.permissions.has("settings.manage")} canOpenBookings={staff.permissions.has("bookings.view")} />;
}
