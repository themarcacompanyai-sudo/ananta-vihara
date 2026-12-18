import { adminRoute } from "@/server/admin-route";
import { body, ok } from "@/server/http";
import { taskPatchSchema, updateTask } from "@/server/services/admin-ops";

export const PATCH = adminRoute<{ id: string }>("housekeeping.manage", async (req, { params, actor }) => {
  await updateTask((await params).id, await body(req, taskPatchSchema), actor);
  return ok({ saved: true });
});
