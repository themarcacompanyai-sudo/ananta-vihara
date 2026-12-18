import { adminRoute } from "@/server/admin-route";
import { body, ok } from "@/server/http";
import { blockSchema, createBlock } from "@/server/services/inventory";

/** Blocks a unit for maintenance or owner use. Refused (409) if it overlaps any active stay. */
export const POST = adminRoute("inventory.block", async (req, { actor }) => ok(await createBlock(await body(req, blockSchema), actor), { status: 201 }));
