import { ok, route } from "@/server/http";
import { notFound } from "@/server/errors";
import { getPublishedRoom } from "@/server/services/rooms";
import { roomCalendar } from "@/server/services/availability";
import { todayIST } from "@/lib/dates";

export const GET = route<{ slug: string }>(async (_req, { params }) => {
  const { slug } = await params;
  const room = await getPublishedRoom(slug);
  if (!room) throw notFound("Room");
  const rest = Object.fromEntries(Object.entries(room).filter(([key]) => key !== "data_source"));
  return ok({ ...rest, calendar: await roomCalendar(room.id, todayIST(), 90) });
});
