import { adminRoute } from "@/server/admin-route";
import { body, ok } from "@/server/http";
import { staffPatchSchema, updateStaff } from "@/server/services/staff";

export const PATCH = adminRoute<{ id: string }>("staff.manage", async (req, { params, staff, actor }) => {
  await updateStaff((await params).id, await body(req, staffPatchSchema), staff, actor);
  return ok({ saved: true });
});
