import { z } from "zod";
import { body, clientIp, ok, route } from "@/server/http";
import { q } from "@/server/db";
import { AppError } from "@/server/errors";
import { getSettings } from "@/server/services/settings";
import { guestTripSchema, makeTrip, planOutcome } from "@/server/services/trip";

/** The AI's advice can take half a minute when Gemini is busy. */
export const maxDuration = 60;

/** Plans a trip from the approved places and keeps it in the Plans log. */
export const POST = route(
  async (req) => {
    if (!(await getSettings()).features.journey_planner) throw new AppError("disabled", "The trip planner is switched off right now", 404);
    const input = await body(req, guestTripSchema);
    const trip = await makeTrip(input, { staff: false, ip: clientIp(req) });
    if (!input.planId) await q(`insert into analytics_events (event_type, path) values ('planner_generated', '/journey-planner')`).catch(() => undefined);
    return ok(trip);
  },
  { rate: { bucket: "trip", limit: 40, windowSeconds: 600 }, sameOrigin: true },
);

/** Marks that the guest went from this plan to the booking pop-up. */
export const PATCH = route(
  async (req) => {
    const { planId } = await body(req, z.object({ planId: z.string().uuid() }));
    await planOutcome(planId);
    return ok({ ok: true });
  },
  { rate: { bucket: "trip-outcome", limit: 30, windowSeconds: 600 }, sameOrigin: true },
);
