import { NextRequest } from "next/server";
import { adminRoute } from "@/server/admin-route";
import { ok } from "@/server/http";
import { omit } from "@/lib/omit";
import { dashboard, rangeSchema } from "@/server/services/metrics";

export const GET = adminRoute("dashboard.view", async (req: NextRequest, { staff }) => {
  const d = await dashboard(rangeSchema.parse(Object.fromEntries(req.nextUrl.searchParams)));
  if (staff.permissions.has("payments.view")) return ok(d);
  return ok(omit(d, "revenue_paise", "refunded_paise", "net_revenue_paise", "outstanding_paise"));
}, { write: false });
