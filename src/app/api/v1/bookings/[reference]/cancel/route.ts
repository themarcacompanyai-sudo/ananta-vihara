import { z } from "zod";
import { body, clientIp, ok, route } from "@/server/http";
import { cancelBooking, getBookingForGuest, guestCanCancel } from "@/server/services/bookings";
import { AppError } from "@/server/errors";
import { getSettings } from "@/server/services/settings";
import { escapeHtml, sendEmail } from "@/server/notify";
import { formatINR } from "@/lib/money";

const schema = z.object({ token: z.string().min(10).max(200), reason: z.string().trim().max(500).default("") });

/** Guest self-service cancellation. Refunds owed are reported to staff, who issue them from the admin. */
export const POST = route<{ reference: string }>(
  async (req, { params }) => {
    const { reference } = await params;
    const { token, reason } = await body(req, schema);
    const b = await getBookingForGuest(reference, token);
    const settings = await getSettings();
    if (!guestCanCancel(b, settings)) throw new AppError("not_cancellable", "This booking can no longer be cancelled online. Please contact us.", 409);
    const r = await cancelBooking(b.id, reason ? `Guest: ${reason}` : "Cancelled by guest", { id: null, email: `guest:${b.reference}`, ip: clientIp(req) });
    const to = settings.contact.bookings_email || settings.contact.email;
    if (to) {
      await sendEmail(
        "staff_guest_cancellation",
        {
          to,
          subject: `Guest cancelled ${b.reference}`,
          html: `<p>Booking <strong>${escapeHtml(b.reference)}</strong> (${b.check_in} → ${b.check_out}) was cancelled by the guest.</p><p>Reason: ${escapeHtml(reason || "—")}</p><p>Refund due under policy: <strong>${formatINR(r.refundable_paise)}</strong>. Issue it from Admin → Payments.</p>`,
          text: `Booking ${b.reference} (${b.check_in} → ${b.check_out}) was cancelled by the guest. Reason: ${reason || "—"}. Refund due under policy: ${formatINR(r.refundable_paise)}.`,
        },
        b.id,
      );
    }
    return ok({ status: "cancelled", refundablePaise: r.refundable_paise, withinFreeWindow: r.within_free_window });
  },
  { rate: { bucket: "booking-cancel", limit: 5, windowSeconds: 600 }, sameOrigin: true },
);
