import { adminRoute } from "@/server/admin-route";
import { query } from "@/server/http";
import { audit } from "@/server/services/audit";
import { csvResponse, toCsv } from "@/server/services/admin-bookings";
import { exportPayments, paymentFilterSchema } from "@/server/services/admin-ops";

export const GET = adminRoute("finance.reports", async (req, { actor }) => {
  const f = query(req, paymentFilterSchema);
  const rows = await exportPayments(f);
  await audit(actor, "report.payments_exported", "report", null, { after: { filter: f, rows: rows.length } });
  const csv = toCsv(
    rows.map((r) => ({
      date: r.created_at, captured_at: r.captured_at, reference: r.reference, guest: r.guest_name, provider: r.provider, method: r.method,
      purpose: r.purpose, status: r.status, amount_inr: r.amount_paise / 100, refunded_inr: r.amount_refunded_paise / 100,
      razorpay_order: r.provider_order_id, razorpay_payment: r.provider_payment_id, recorded_by: r.recorded_by, failure: r.failure_reason,
    })),
  );
  return csvResponse("payments", csv);
}, { write: false });
