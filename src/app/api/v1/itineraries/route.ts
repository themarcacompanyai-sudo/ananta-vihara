import { body, ok, route } from "@/server/http";
import { plannerInputSchema, savePlan } from "@/server/services/planner";
import { getSessionUser } from "@/server/auth/session";

/** Saves a plan (recomputed server-side) and returns its unguessable share token. */
export const POST = route(
  async (req) => {
    const input = await body(req, plannerInputSchema);
    const user = await getSessionUser().catch(() => null);
    const { token } = await savePlan(input, user?.id ?? null);
    return ok({ token }, { status: 201 });
  },
  { rate: { bucket: "itinerary-save", limit: 10, windowSeconds: 600 }, sameOrigin: true },
);
