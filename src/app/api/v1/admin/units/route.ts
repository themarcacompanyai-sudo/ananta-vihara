import { adminRoute } from "@/server/admin-route";
import { body, ok } from "@/server/http";
import { createUnit, unitSchema } from "@/server/services/inventory";

export const POST = adminRoute("rooms.manage", async (req, { actor }) => ok(await createUnit(await body(req, unitSchema), actor), { status: 201 }));
