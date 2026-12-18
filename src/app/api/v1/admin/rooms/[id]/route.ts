import { z } from "zod";
import { adminRoute } from "@/server/admin-route";
import { body, ok } from "@/server/http";
import { notFound } from "@/server/errors";
import { getRoomById } from "@/server/services/rooms";
import { deleteRoom, roomInputSchema, setRoomStatus, updateRoom } from "@/server/services/inventory";

type P = { id: string };

export const GET = adminRoute<P>("rooms.view", async (_req, { params }) => {
  const room = await getRoomById((await params).id);
  if (!room) throw notFound("Accommodation");
  return ok(room);
}, { write: false });

export const PUT = adminRoute<P>("rooms.manage", async (req, { params, actor }) => {
  await updateRoom((await params).id, await body(req, roomInputSchema), actor);
  return ok({ saved: true });
});

export const PATCH = adminRoute<P>("rooms.manage", async (req, { params, actor }) => {
  const { status } = await body(req, z.object({ status: z.enum(["draft", "published", "archived"]) }));
  await setRoomStatus((await params).id, status, actor);
  return ok({ status });
});

export const DELETE = adminRoute<P>("rooms.manage", async (_req, { params, actor }) => {
  await deleteRoom((await params).id, actor);
  return ok({ deleted: true });
});
