import { z } from "zod";
import { body, ok, route } from "@/server/http";
import { AppError } from "@/server/errors";
import { actorFor, authMode, devSignIn, ensureProfile, getStaffUser, signOut, supabaseServer } from "@/server/auth/session";
import { audit } from "@/server/services/audit";

const schema = z.object({ email: z.string().trim().toLowerCase().email().max(200), password: z.string().max(200).optional() });

/** Staff sign-in. There is no public registration: accounts are created by a super admin. */
export const POST = route(
  async (req) => {
    const { email, password } = await body(req, schema);
    const mode = authMode();
    const denied = new AppError("invalid_login", "Email or password is incorrect, or this account has no staff access.", 401);
    if (mode === "dev") {
      await devSignIn(email);
    } else if (mode === "supabase") {
      if (!password) throw denied;
      const { error } = await (await supabaseServer()).auth.signInWithPassword({ email, password });
      if (error) throw denied;
    } else throw new AppError("auth_not_configured", "Sign-in is not configured.", 503);

    const staff = await getStaffUser();
    if (!staff) {
      await signOut();
      throw denied;
    }
    await ensureProfile(staff);
    await audit(await actorFor(staff), "staff.sign_in", "profile", staff.id);
    return ok({ mfa: staff.mfaPending });
  },
  { rate: { bucket: "admin-login", limit: 10, windowSeconds: 900 }, sameOrigin: true },
);
