import { adminRoute } from "@/server/admin-route";
import { body, ok } from "@/server/http";
import { issueRefund, refundSchema } from "@/server/services/payments";

/** Refunds go through Razorpay for online payments; manual payments are recorded as manual refunds. */
export const POST = adminRoute<{ id: string }>("refunds.manage", async (req, { params, actor }) => {
  const input = await body(req, refundSchema.omit({ paymentId: true }));
  return ok(await issueRefund({ ...input, paymentId: (await params).id }, actor), { status: 201 });
});
