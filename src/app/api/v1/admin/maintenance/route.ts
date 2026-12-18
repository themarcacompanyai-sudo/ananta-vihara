import { adminRoute } from "@/server/admin-route";
import { body, ok } from "@/server/http";
import { forbidden } from "@/server/errors";
import { createMaintenance, maintenanceSchema } from "@/server/services/admin-ops";

export const POST = adminRoute("housekeeping.manage", async (req, { actor, staff }) => {
  const input = await body(req, maintenanceSchema);
  if (input.block && !staff.permissions.has("inventory.block")) throw forbidden("Blocking a unit needs inventory permission; log the issue without blocking and ask a manager.");
  return ok(await createMaintenance(input, actor), { status: 201 });
});
