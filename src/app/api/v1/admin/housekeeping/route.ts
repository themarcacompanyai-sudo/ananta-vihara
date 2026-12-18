import { adminRoute } from "@/server/admin-route";
import { body, ok } from "@/server/http";
import { createTask, taskSchema } from "@/server/services/admin-ops";

export const POST = adminRoute("housekeeping.manage", async (req, { actor }) => ok(await createTask(await body(req, taskSchema), actor), { status: 201 }));
