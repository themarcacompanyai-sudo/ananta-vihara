import { adminRoute } from "@/server/admin-route";
import { body, ok } from "@/server/http";
import { recordManualPayment, recordPaymentSchema } from "@/server/services/payments";

/** Records cash / UPI / bank / card-terminal payments taken at the property. */
export const POST = adminRoute<{ id: string }>("payments.record", async (req, { params, actor }) => {
  const input = await body(req, recordPaymentSchema);
  return ok(await recordManualPayment((await params).id, input, actor), { status: 201 });
});
