import { body, ok, route } from "@/server/http";
import { lookupVerifySchema, verifyBookingOtp } from "@/server/services/account";

export const POST = route(
  async (req) => {
    const { reference, email, code } = await body(req, lookupVerifySchema);
    return ok(await verifyBookingOtp(reference, email, code));
  },
  { rate: { bucket: "booking-lookup-verify", limit: 10, windowSeconds: 900 }, sameOrigin: true },
);
