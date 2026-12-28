import { requireStaffPage } from "@/server/auth/session";
import { env, integrations } from "@/server/env";
import { q1 } from "@/server/db";
import { getSettings } from "@/server/services/settings";
import { formatINR } from "@/lib/money";
import { AutomationsPanel } from "@/components/avx/AutomationsPanel";

export const metadata = { title: "Automations" };

export default async function AutomationsPage() {
  const staff = await requireStaffPage("automations.manage");
  const s = await getSettings();
  // The preview shows a real booking that still owes money, to people who may see bookings.
  const real = staff.permissions.has("bookings.view")
    ? await q1<{ reference: string; name: string; room: string; due: number }>(
        `select b.reference, g.full_name as name, r.name_en as room, b.total_paise - (b.amount_paid_paise - b.amount_refunded_paise) as due
           from bookings b join guests g on g.id = b.guest_id join rooms r on r.id = b.room_id
          where b.status in ('confirmed','checked_in') and not b.is_demo and b.total_paise > b.amount_paid_paise - b.amount_refunded_paise
          order by b.check_in, b.created_at limit 1`)
    : null;
  const due = formatINR(real?.due ?? 288800);
  const example = { name: real?.name.split(" ")[0] ?? "Guest", room: real?.room ?? "The Villa", balance: due, amount: due, link: `${env().APP_URL.replace(/^https?:\/\//, "")}/pay/${real?.reference ?? "AV-EXAMPLE"}`, phone: s.contact.phones[0] ?? "" };
  return <AutomationsPanel saved={s.automations} connected={integrations.whatsapp()} email={integrations.email()} vars={example} booking={real?.reference ?? null} />;
}
