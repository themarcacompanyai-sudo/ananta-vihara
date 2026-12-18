import { z } from "zod";
import { body, ok, route } from "@/server/http";
import { AppError, unauthorized } from "@/server/errors";
import { actorFor, authMode, getSessionUser, supabaseServer } from "@/server/auth/session";
import { audit } from "@/server/services/audit";

const schema = z.object({ password: z.string().min(12, "Use at least 12 characters").max(200) });

/** Sets a new password for the signed-in user (after a reset link or from settings). */
export const POST = route(
  async (req) => {
    const { password } = await body(req, schema);
    if (authMode() !== "supabase") throw new AppError("auth_not_configured", "Passwords are managed by Supabase Auth, which is not configured.", 503);
    const user = await getSessionUser();
    if (!user) throw unauthorized();
    const { error } = await (await supabaseServer()).auth.updateUser({ password });
    if (error) throw new AppError("password_rejected", error.message, 422);
    await audit(await actorFor(user), "staff.password_changed", "profile", user.id);
    return ok({ updated: true });
  },
  { rate: { bucket: "admin-password", limit: 5, windowSeconds: 900 }, sameOrigin: true },
);
