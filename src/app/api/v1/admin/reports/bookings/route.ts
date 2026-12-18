import { NextRequest } from "next/server";
import { adminRoute } from "@/server/admin-route";
import { bookingFilterSchema, csvResponse, exportAdminBookings, toCsv } from "@/server/services/admin-bookings";
import { audit } from "@/server/services/audit";

export const GET = adminRoute("finance.reports", async (req: NextRequest, { actor }) => {
  const f = bookingFilterSchema.parse(Object.fromEntries(req.nextUrl.searchParams));
  const rows = await exportAdminBookings(f);
  await audit(actor, "report.bookings_exported", "report", null, { after: { filters: f, rows: rows.length } });
  return csvResponse(
    `bookings-${f.from ?? "all"}-${f.to ?? "all"}.csv`,
    toCsv(
      rows.map((r) => ({
        reference: r.reference,
        status: r.status,
        payment_status: r.payment_status,
        source: r.source,
        check_in: r.check_in,
        check_out: r.check_out,
        nights: r.nights,
        adults: r.adults,
        children: r.children,
        accommodation: r.room_name,
        unit: r.unit_code,
        guest: r.guest_name,
        phone: r.guest_phone,
        email: r.guest_email,
        total_inr: (r.total_paise / 100).toFixed(2),
        paid_inr: (r.amount_paid_paise / 100).toFixed(2),
        refunded_inr: (r.amount_refunded_paise / 100).toFixed(2),
        created_at: r.created_at,
        demo: r.is_demo ? "yes" : "",
      })),
    ),
  );
}, { write: false });
