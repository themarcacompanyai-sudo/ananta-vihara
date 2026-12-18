import { body, ok, route } from "@/server/http";
import { profileSchema, updateProfile } from "@/server/services/account";
import { requireUser } from "../_user";

export const POST = route(
  async (req) => {
    const user = await requireUser();
    await updateProfile(user, await body(req, profileSchema));
    return ok({ saved: true });
  },
  { rate: { bucket: "account-profile", limit: 20, windowSeconds: 600 }, sameOrigin: true },
);
