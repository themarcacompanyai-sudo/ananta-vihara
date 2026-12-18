import { adminRoute } from "@/server/admin-route";
import { body, ok } from "@/server/http";
import { listAllRooms } from "@/server/services/rooms";
import { createRoom, roomInputSchema } from "@/server/services/inventory";

export const GET = adminRoute("rooms.view", async () => ok(await listAllRooms()), { write: false });

/** New accommodation always starts as a draft; publishing is a separate step. */
export const POST = adminRoute("rooms.manage", async (req, { actor }) => ok(await createRoom(await body(req, roomInputSchema), actor), { status: 201 }));
