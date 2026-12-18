import { z } from "zod";
import { adminRoute } from "@/server/admin-route";
import { ok, query } from "@/server/http";
import { isIsoDate, todayIST } from "@/lib/dates";
import { calendarGrid } from "@/server/services/inventory";

const schema = z.object({
  start: z.string().refine(isIsoDate).optional(),
  days: z.coerce.number().int().min(7).max(62).default(21),
});

export const GET = adminRoute("bookings.view", async (req) => {
  const { start, days } = query(req, schema);
  return ok(await calendarGrid(start ?? todayIST(), days));
}, { write: false });
