import { ok, query, route } from "@/server/http";
import { searchAvailability, stayQuerySchema } from "@/server/services/availability";
import { q } from "@/server/db";

export const GET = route(
  async (req) => {
    const input = query(req, stayQuerySchema);
    const res = await searchAvailability(input);
    await q(`insert into analytics_events (event_type, path) values ('availability_search', $1)`, [req.nextUrl.pathname]).catch(() => undefined);
    return ok({
      query: res.query,
      results: res.results.map((r) => ({
        room: { slug: r.room.slug, name_en: r.room.name_en, name_ta: r.room.name_ta, max_occupancy: r.room.max_occupancy, image: r.room.images[0]?.url ?? null },
        available: r.available,
        reason: r.reason,
        quote: r.quote,
      })),
    });
  },
  { rate: { bucket: "availability", limit: 60, windowSeconds: 60 } },
);
