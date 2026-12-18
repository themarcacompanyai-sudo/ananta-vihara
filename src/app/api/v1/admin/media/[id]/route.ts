import { adminRoute } from "@/server/admin-route";
import { body, ok } from "@/server/http";
import { deleteMedia, mediaMetaSchema, updateMedia } from "@/server/services/admin-extras";

export const PUT = adminRoute<{ id: string }>("media.manage", async (req, { params, actor }) => {
  await updateMedia((await params).id, await body(req, mediaMetaSchema), actor);
  return ok({ saved: true });
});

export const DELETE = adminRoute<{ id: string }>("media.manage", async (_req, { params, actor }) => {
  await deleteMedia((await params).id, actor);
  return ok({ deleted: true });
});
