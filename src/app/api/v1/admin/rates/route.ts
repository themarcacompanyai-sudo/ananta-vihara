import { adminRoute } from "@/server/admin-route";
import { body, ok } from "@/server/http";
import { createRate, rateSchema } from "@/server/services/inventory";

export const POST = adminRoute("rates.manage", async (req, { actor }) => ok(await createRate(await body(req, rateSchema), actor), { status: 201 }));
