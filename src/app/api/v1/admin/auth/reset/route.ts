import { z } from "zod";
import { body, ok, route } from "@/server/http";
import { authMode, supabaseServer } from "@/server/auth/session";
import { env } from "@/server/env";

const schema = z.object({ email: z.string().trim().toLowerCase().email().max(200) });

/** Sends a password reset email. Always answers the same way. */
export const POST = route(
  async (req) => {
    const { email } = await body(req, schema);
    if (authMode() === "supabase") {
      await (await supabaseServer()).auth.resetPasswordForEmail(email, { redirectTo: `${env().APP_URL}/api/v1/auth/callback?next=/admin/reset-password` });
    }
    return ok({ sent: true });
  },
  { rate: { bucket: "admin-reset", limit: 5, windowSeconds: 900 }, sameOrigin: true },
);
