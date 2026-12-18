import { adminRoute } from "@/server/admin-route";
import { ok } from "@/server/http";
import { cancelBlock } from "@/server/services/inventory";

export const DELETE = adminRoute<{ id: string }>("inventory.block", async (_req, { params, actor }) => {
  await cancelBlock((await params).id, actor);
  return ok({ released: true });
});
