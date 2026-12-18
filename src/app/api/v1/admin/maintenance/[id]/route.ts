import { z } from "zod";
import { adminRoute } from "@/server/admin-route";
import { body, ok } from "@/server/http";
import { updateMaintenance } from "@/server/services/admin-ops";

export const PATCH = adminRoute<{ id: string }>("housekeeping.manage", async (req, { params, actor }) => {
  const { status } = await body(req, z.object({ status: z.enum(["open", "in_progress", "resolved", "cancelled"]) }));
  await updateMaintenance((await params).id, status, actor);
  return ok({ status });
});
