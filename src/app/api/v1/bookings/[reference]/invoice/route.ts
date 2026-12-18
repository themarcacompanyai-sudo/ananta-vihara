import { route } from "@/server/http";
import { AppError } from "@/server/errors";
import { getBookingForGuest } from "@/server/services/bookings";
import { ensureInvoice, renderInvoicePdf } from "@/server/services/invoices";

export const GET = route<{ reference: string }>(
  async (req, { params }) => {
    const { reference } = await params;
    const b = await getBookingForGuest(reference, req.nextUrl.searchParams.get("token") ?? "");
    if (!["confirmed", "checked_in", "checked_out"].includes(b.status)) throw new AppError("no_invoice", "An invoice is issued once the booking is confirmed.", 409);
    const inv = await ensureInvoice(b.id);
    const pdf = await renderInvoicePdf(inv.snapshot);
    return new Response(Buffer.from(pdf), {
      headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${inv.number}.pdf"`, "Cache-Control": "private, no-store" },
    });
  },
  { rate: { bucket: "invoice", limit: 20, windowSeconds: 600 } },
);
