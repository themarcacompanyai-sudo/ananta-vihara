import { adminRoute } from "@/server/admin-route";
import { body, ok } from "@/server/http";
import { unitPatchSchema, updateUnit } from "@/server/services/inventory";

export const PATCH = adminRoute<{ id: string }>("rooms.manage", async (req, { params, actor }) => {
  await updateUnit((await params).id, await body(req, unitPatchSchema), actor);
  return ok({ saved: true });
});
