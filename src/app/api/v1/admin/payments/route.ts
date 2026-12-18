import { adminRoute } from "@/server/admin-route";
import { ok, query } from "@/server/http";
import { listPayments, paymentFilterSchema } from "@/server/services/admin-ops";

export const GET = adminRoute("payments.view", async (req) => ok(await listPayments(query(req, paymentFilterSchema))), { write: false });
