import { adminRoute } from "@/server/admin-route";
import { AppError } from "@/server/errors";
import { q1 } from "@/server/db";
import { ensureInvoice, renderInvoicePdf } from "@/server/services/invoices";

export const GET = adminRoute<{ id: string }>("bookings.view", async (_req, { params }) => {
  const { id } = await params;
  const b = await q1<{ status: string }>(`select status from bookings where id = $1`, [id]);
  if (!b || !["confirmed", "checked_in", "checked_out"].includes(b.status)) throw new AppError("no_invoice", "Invoices are issued for confirmed stays.", 409);
  const inv = await ensureInvoice(id);
  const pdf = await renderInvoicePdf(inv.snapshot);
  return new Response(Buffer.from(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${inv.number}.pdf"`, "Cache-Control": "private, no-store" } });
}, { write: false });
