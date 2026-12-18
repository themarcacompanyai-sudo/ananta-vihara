import { NextRequest } from "next/server";
import { adminRoute } from "@/server/admin-route";
import { body, ok } from "@/server/http";
import { adminBookingSchema, createAdminBooking } from "@/server/services/bookings";
import { bookingFilterSchema, listAdminBookings } from "@/server/services/admin-bookings";
import { onBookingConfirmed } from "@/server/services/post-booking";

export const GET = adminRoute("bookings.view", async (req: NextRequest) => {
  const f = bookingFilterSchema.parse(Object.fromEntries(req.nextUrl.searchParams));
  return ok(await listAdminBookings(f));
}, { write: false });

/** Manual, phone or walk-in reservation. Uses the same atomic allocation as the website. */
export const POST = adminRoute("bookings.manage", async (req, { actor }) => {
  const input = await body(req, adminBookingSchema);
  const { booking } = await createAdminBooking(input, actor);
  if (booking.status === "confirmed") await onBookingConfirmed(booking.id);
  return ok({ id: booking.id, reference: booking.reference }, { status: 201 });
});
