import { after } from "next/server";
import { ok, body, route } from "@/server/http";
import { createBookingSchema, createWebsiteBooking } from "@/server/services/bookings";
import { onBookingConfirmed } from "@/server/services/post-booking";
import { q } from "@/server/db";
import { z } from "zod";
import { adClickSchema } from "@/lib/domain/ads";
import { integrations } from "@/server/env";
import { getSettings } from "@/server/services/settings";
import { planOutcome } from "@/server/services/trip";
import { alertStaff } from "@/server/services/whatsapp";

const extras = z.object({
  /** "request" sends an enquiry instead of paying the advance now. */
  intent: z.enum(["pay", "request"]).default("pay"),
  /** The trip plan the guest came from. */
  planId: z.string().uuid().optional(),
  ad: adClickSchema.optional(),
});

/** Creates a booking with a server-priced, atomically held room. Returns the private access token once. */
export const POST = route(
  async (req) => {
    const { intent, planId, ad, ...input } = await body(req, createBookingSchema.and(extras));
    // Without online payments a payment hold could only run out, so the booking goes in as an enquiry.
    const settings = await getSettings();
    const request = !integrations.razorpay() || (intent === "request" && settings.desk.booking_mode === "both");
    const { booking, accessToken } = await createWebsiteBooking(input, new Date(), { request, ad: ad && { ...ad, ua: (req.headers.get("user-agent") ?? "").slice(0, 400) } });
    if (planId) await planOutcome(planId, booking.id).catch(() => undefined);
    await q(`insert into analytics_events (event_type, booking_id, room_id) values ('booking_created', $1, $2)`, [booking.id, booking.room_id]).catch(() => undefined);
    if (booking.status === "confirmed") await onBookingConfirmed(booking.id);
    if (booking.status === "requested") after(() => alertStaff(booking.id));
    return ok(
      {
        reference: booking.reference,
        token: accessToken,
        status: booking.status,
        holdExpiresAt: booking.hold_expires_at,
        holdMinutes: settings.booking.hold_minutes,
        amountDueNowPaise: booking.amount_due_now_paise,
        totalPaise: booking.total_paise,
        paymentMode: booking.payment_mode,
      },
      { status: 201 },
    );
  },
  { rate: { bucket: "booking-create", limit: 8, windowSeconds: 600 }, sameOrigin: true },
);
