import { body, ok, route } from "@/server/http";
import { verifyCheckoutPayment, verifyPaymentSchema } from "@/server/services/payments";

export const POST = route(
  async (req) => {
    const input = await body(req, verifyPaymentSchema);
    const r = await verifyCheckoutPayment(input);
    return ok({ outcome: r.outcome, reference: r.reference });
  },
  { rate: { bucket: "pay-verify", limit: 20, windowSeconds: 600 }, sameOrigin: true },
);
