import { requireStaffPage } from "@/server/auth/session";
import { env, integrations } from "@/server/env";
import { getSettings } from "@/server/services/settings";
import { AutomationsPanel } from "@/components/avx/AutomationsPanel";

export const metadata = { title: "Automations" };

export default async function AutomationsPage() {
  await requireStaffPage("automations.manage");
  const s = await getSettings();
  const example = { name: "Guest", room: "The Villa", balance: "₹2,888", amount: "₹2,888", link: `${env().APP_URL.replace(/^https?:\/\//, "")}/pay/AV-EXAMPLE`, phone: s.contact.phones[0] ?? "" };
  return <AutomationsPanel saved={s.automations} connected={integrations.whatsapp()} email={integrations.email()} vars={example} />;
}
