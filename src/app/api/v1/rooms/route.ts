import { ok, route } from "@/server/http";
import { listPublishedRooms } from "@/server/services/rooms";

export const GET = route(async () => {
  const rooms = await listPublishedRooms();
  return ok(rooms.map((room) => Object.fromEntries(Object.entries(room).filter(([key]) => key !== "data_source"))));
});
