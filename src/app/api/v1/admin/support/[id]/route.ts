import { adminRoute } from "@/server/admin-route";
import { body, ok } from "@/server/http";
import { setSupportStatus, supportStatus } from "@/server/services/admin-inbox";

export const PATCH = adminRoute<{ id: string }>("notifications.view", async (req, { params, actor }) => {
  const { status } = await body(req, supportStatus);
  await setSupportStatus((await params).id, status, actor);
  return ok({ status });
});
