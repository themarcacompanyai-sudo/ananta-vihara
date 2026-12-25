import { requireStaffPage } from "@/server/auth/session";
import { settingsBoard } from "@/server/console/settings";
import { SettingsPanel } from "@/components/avx/SettingsPanel";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requireStaffPage("settings.manage");
  return <SettingsPanel {...await settingsBoard()} />;
}
