import { ok, route } from "@/server/http";
import { signOut } from "@/server/auth/session";

export const POST = route(
  async () => {
    await signOut();
    return ok({ signedOut: true });
  },
  { sameOrigin: true },
);
