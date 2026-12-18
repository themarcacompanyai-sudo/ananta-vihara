import { body, ok, route } from "@/server/http";
import { lookupRequestSchema, requestBookingOtp } from "@/server/services/account";

/** Always answers the same way, whether or not the booking exists. */
export const POST = route(
  async (req) => {
    const { reference, email } = await body(req, lookupRequestSchema);
    await requestBookingOtp(reference, email);
    return ok({ sent: true });
  },
  { rate: { bucket: "booking-lookup", limit: 5, windowSeconds: 900 }, sameOrigin: true },
);
