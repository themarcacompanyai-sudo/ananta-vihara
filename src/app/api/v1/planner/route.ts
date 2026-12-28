import { z } from "zod";
import { body, ok, route } from "@/server/http";
import { logOwnPlan } from "@/server/services/trip";
import { planGuestSchema } from "@/lib/domain/plan-guest";
import { buildPlan, plannerInputSchema } from "@/server/services/planner";
import { q } from "@/server/db";

const schema = plannerInputSchema.extend({ guest: planGuestSchema, locale: z.enum(["en", "ta"]).default("en"), planId: z.string().uuid().optional() });
const VEHICLE = { driving: "Car", two_wheeler: "Two-wheeler", walking: "On foot" };

/** Computes a suggested itinerary and notes in the Plans log who it is for. */
export const POST = route(
  async (req) => {
    const { guest, locale, planId, ...input } = await body(req, schema);
    const plan = await buildPlan(input);
    await q(`insert into analytics_events (event_type, path) values ('planner_generated', '/journey-planner')`).catch(() => undefined);
    const log = await logOwnPlan({
      request: input, guest, locale, planId, people: input.travellers, from: input.start === "property" ? "" : plan.stops[0].label, vehicle: VEHICLE[input.mode], date: input.travelDate ?? null,
      temples: plan.stops.filter((s) => s.kind === "temple").map((s) => ({ slug: s.slug, name: s.label })),
    });
    return ok({ ...plan, log });
  },
  { rate: { bucket: "planner", limit: 20, windowSeconds: 600 }, sameOrigin: true },
);
