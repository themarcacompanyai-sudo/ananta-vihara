import { z } from "zod";
import { body, ok, route } from "@/server/http";
import { AppError } from "@/server/errors";
import { env } from "@/server/env";
import { authMode, devSignIn, ensureProfile, supabaseServer } from "@/server/auth/session";
import { safeNext } from "../safe-next";

const schema = z.object({ email: z.string().trim().toLowerCase().email().max(200), next: z.string().max(300).optional() });

/**
 * Guest sign-in by emailed magic link (Supabase). Staff use the password form
 * at /admin/login. In local development the dev adapter signs in directly.
 */
export const POST = route(
  async (req) => {
    const { email, next } = await body(req, schema);
    const dest = safeNext(next);
    const mode = authMode();
    if (mode === "dev") {
      const user = await devSignIn(email);
      await ensureProfile(user);
      return ok({ mode: "dev", redirect: dest });
    }
    if (mode !== "supabase") throw new AppError("auth_not_configured", "Sign-in is not available yet.", 503);
    const supabase = await supabaseServer();
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: true, emailRedirectTo: `${env().APP_URL}/api/v1/auth/callback?next=${encodeURIComponent(dest)}` },
    });
    if (error) throw new AppError("sign_in_failed", "We could not send the sign-in link. Please try again shortly.", 502);
    return ok({ mode: "link_sent" });
  },
  { rate: { bucket: "sign-in", limit: 5, windowSeconds: 900 }, sameOrigin: true },
);
