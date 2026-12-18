import { z } from "zod";
import { ok, query, route } from "@/server/http";
import { listFestivalsBetween, listUpcomingFestivals } from "@/server/services/content";
import { isIsoDate } from "@/lib/dates";

const schema = z.object({ from: z.string().refine(isIsoDate).optional(), to: z.string().refine(isIsoDate).optional(), limit: z.coerce.number().int().min(1).max(100).default(20) });

export const GET = route(async (req) => {
  const { from, to, limit } = query(req, schema);
  return ok(from && to ? await listFestivalsBetween(from, to) : await listUpcomingFestivals(limit));
});
