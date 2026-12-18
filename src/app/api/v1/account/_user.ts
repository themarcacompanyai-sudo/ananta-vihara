import { getSessionUser } from "@/server/auth/session";
import { unauthorized } from "@/server/errors";

export async function requireUser() {
  const u = await getSessionUser();
  if (!u) throw unauthorized();
  return u;
}
