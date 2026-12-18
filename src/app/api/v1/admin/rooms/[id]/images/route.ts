import { adminRoute } from "@/server/admin-route";
import { body, ok } from "@/server/http";
import { addRoomImage, roomImageSchema } from "@/server/services/inventory";

export const POST = adminRoute<{ id: string }>("rooms.manage", async (req, { params, actor }) =>
  ok(await addRoomImage((await params).id, await body(req, roomImageSchema), actor), { status: 201 }),
);
