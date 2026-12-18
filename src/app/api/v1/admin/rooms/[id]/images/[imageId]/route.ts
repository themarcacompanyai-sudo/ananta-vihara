import { z } from "zod";
import { adminRoute } from "@/server/admin-route";
import { body, ok } from "@/server/http";
import { updateRoomImage } from "@/server/services/inventory";

const patch = z.object({ is_cover: z.literal(true).optional(), move: z.enum(["up", "down"]).optional() });

export const PATCH = adminRoute<{ id: string; imageId: string }>("rooms.manage", async (req, { params, actor }) => {
  const { id, imageId } = await params;
  await updateRoomImage(id, imageId, await body(req, patch), actor);
  return ok({ saved: true });
});

export const DELETE = adminRoute<{ id: string; imageId: string }>("rooms.manage", async (_req, { params, actor }) => {
  const { id, imageId } = await params;
  await updateRoomImage(id, imageId, { remove: true }, actor);
  return ok({ deleted: true });
});
