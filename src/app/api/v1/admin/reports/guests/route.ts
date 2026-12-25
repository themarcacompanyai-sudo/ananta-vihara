import { adminRoute } from "@/server/admin-route";
import { guestLines } from "@/server/console/operations";
import { csvResponse, toCsv } from "@/server/services/admin-bookings";
import { audit } from "@/server/services/audit";
import { todayIST } from "@/lib/dates";

export const GET = adminRoute("guests.view", async (req, { actor }) => {
  const { rows } = await guestLines((req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 100), 20_000);
  await audit(actor, "report.guests_exported", "report", null, { after: { rows: rows.length } });
  return csvResponse(`guests-${todayIST()}.csv`, toCsv(rows.map((g) => ({ name: g.name, phone: g.phone, email: g.email, city: g.city, stays: g.stays, total_paid_inr: (g.spent / 100).toFixed(2), last_stay: g.last }))));
}, { write: false });
