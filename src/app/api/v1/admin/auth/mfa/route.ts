import { z } from "zod";
import { body, ok, route } from "@/server/http";
import { AppError, unauthorized } from "@/server/errors";
import { actorFor, authMode, getSessionUser, supabaseServer } from "@/server/auth/session";
import { audit } from "@/server/services/audit";

const schema = z.discriminatedUnion("step", [
  z.object({ step: z.literal("status") }),
  z.object({ step: z.literal("enroll") }),
  z.object({ step: z.literal("verify"), factorId: z.string().min(1).max(100), code: z.string().regex(/^\d{6}$/) }),
]);

/** TOTP two-factor via Supabase Auth: enrol an authenticator app, then verify a code to reach AAL2. */
export const POST = route(
  async (req) => {
    if (authMode() !== "supabase") throw new AppError("auth_not_configured", "Two-factor authentication requires Supabase Auth.", 503);
    const user = await getSessionUser();
    if (!user) throw unauthorized();
    const input = await body(req, schema);
    const sb = await supabaseServer();
    if (input.step === "status") {
      const { data } = await sb.auth.mfa.listFactors();
      const factor = data?.totp?.find((f) => f.status === "verified");
      return ok({ factorId: factor?.id ?? null });
    }
    if (input.step === "enroll") {
      const { data, error } = await sb.auth.mfa.enroll({ factorType: "totp", friendlyName: `Ananta Vihara ${Date.now()}` });
      if (error || !data) throw new AppError("mfa_failed", error?.message ?? "Could not start enrolment", 502);
      return ok({ factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
    }
    const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: input.factorId, code: input.code });
    if (error) throw new AppError("mfa_invalid", "That code is not valid. Try again.", 400);
    await audit(await actorFor(user), "staff.mfa_verified", "profile", user.id);
    return ok({ verified: true });
  },
  { rate: { bucket: "admin-mfa", limit: 15, windowSeconds: 900 }, sameOrigin: true },
);
