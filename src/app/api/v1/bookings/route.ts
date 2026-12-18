import { ok, body, route } from "@/server/http";
import { createBookingSchema, createWebsiteBooking } from "@/server/services/bookings";
import { onBookingConfirmed } from "@/server/services/post-booking";
import { q } from "@/server/db";

/** Creates a booking with a server-priced, atomically held room. Returns the private access token once. */
export const POST = route(
  async (req) => {
    const input = await body(req, createBookingSchema);
    const { booking, accessToken } = await createWebsiteBooking(input);
    await q(`insert into analytics_events (event_type, booking_id, room_id) values ('booking_created', $1, $2)`, [booking.id, booking.room_id]).catch(() => undefined);
    if (booking.status === "confirmed") await onBookingConfirmed(booking.id);
    return ok(
      {
        reference: booking.reference,
        token: accessToken,
        status: booking.status,
        holdExpiresAt: booking.hold_expires_at,
        amountDueNowPaise: booking.amount_due_now_paise,
        totalPaise: booking.total_paise,
        paymentMode: booking.payment_mode,
      },
      { status: 201 },
    );
  },
  { rate: { bucket: "booking-create", limit: 8, windowSeconds: 600 }, sameOrigin: true },
);
