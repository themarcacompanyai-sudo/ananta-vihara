import { ok, route } from "@/server/http";
import { getBookingDetails, getBookingForGuest } from "@/server/services/bookings";

/** Guest view of a booking. Requires the private token; the reference alone reveals nothing. */
export const GET = route<{ reference: string }>(
  async (req, { params }) => {
    const { reference } = await params;
    const token = req.nextUrl.searchParams.get("token") ?? req.headers.get("x-booking-token") ?? "";
    const b = await getBookingForGuest(reference, token);
    const d = (await getBookingDetails(b.id))!;
    return ok({
      reference: d.reference,
      status: d.status,
      paymentStatus: d.payment_status,
      paymentMode: d.payment_mode,
      room: { slug: d.room_slug, name_en: d.room_name_en, name_ta: d.room_name_ta },
      checkIn: d.check_in,
      checkOut: d.check_out,
      nights: d.nights,
      adults: d.adults,
      children: d.children,
      guestName: d.guest_name,
      totalPaise: d.total_paise,
      amountDueNowPaise: d.amount_due_now_paise,
      amountPaidPaise: d.amount_paid_paise,
      amountRefundedPaise: d.amount_refunded_paise,
      holdExpiresAt: d.hold_expires_at,
      priceBreakdown: d.price_breakdown,
    });
  },
  { rate: { bucket: "booking-read", limit: 60, windowSeconds: 60 } },
);
