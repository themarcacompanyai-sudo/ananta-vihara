import { z } from "zod";
import { body, ok, route } from "@/server/http";
import { ensureProfile } from "@/server/auth/session";
import { saveJourney } from "@/server/services/journey";
import { requireUser } from "../../account/_user";

/** Keeps a journey in the signed-in guest's account. */
export const POST = route(
  async (req) => {
    const user = await requireUser();
    const { token } = await body(req, z.object({ token: z.string().max(64) }));
    await ensureProfile(user);
    await saveJourney(user, token);
    return ok({ saved: true });
  },
  { rate: { bucket: "journey-save", limit: 30, windowSeconds: 600 }, sameOrigin: true },
);
