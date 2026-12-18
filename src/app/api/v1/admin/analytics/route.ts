import { NextRequest } from "next/server";
import { adminRoute } from "@/server/admin-route";
import { ok } from "@/server/http";
import { rangeSchema } from "@/server/services/metrics";
import { businessReport } from "@/server/services/analytics-report";

/** Business analytics. Revenue figures are included only for roles with payments.view. */
export const GET = adminRoute("analytics.view", async (req: NextRequest, { staff }) => {
  const range = rangeSchema.parse(Object.fromEntries(req.nextUrl.searchParams));
  return ok(await businessReport(range, { finance: staff.permissions.has("payments.view") }));
}, { write: false });
