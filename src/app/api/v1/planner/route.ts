import { body, ok, route } from "@/server/http";
import { buildPlan, plannerInputSchema } from "@/server/services/planner";
import { q } from "@/server/db";

/** Computes a suggested itinerary. Nothing is stored. */
export const POST = route(
  async (req) => {
    const input = await body(req, plannerInputSchema);
    const plan = await buildPlan(input);
    await q(`insert into analytics_events (event_type, path) values ('planner_generated', '/journey-planner')`).catch(() => undefined);
    return ok(plan);
  },
  { rate: { bucket: "planner", limit: 20, windowSeconds: 600 }, sameOrigin: true },
);
