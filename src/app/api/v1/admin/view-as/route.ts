import { cookies } from "next/headers";
import { z } from "zod";
import { body, ok, route } from "@/server/http";
import { requireStaff, VIEW_AS_COOKIE } from "@/server/auth/session";
import { forbidden } from "@/server/errors";
import { env } from "@/server/env";
import { ROLES } from "@/lib/domain/rbac";

/** Lets a super admin preview the console as another role. It only ever removes access. */
export const POST = route(
  async (req) => {
    const staff = await requireStaff();
    if (!staff.canViewAs) throw forbidden("Only a super admin can preview other roles.");
    const { role } = await body(req, z.object({ role: z.enum(ROLES) }));
    const store = await cookies();
    if (role === "super_admin") store.delete(VIEW_AS_COOKIE);
    else store.set(VIEW_AS_COOKIE, role, { httpOnly: true, sameSite: "lax", secure: env().APP_URL.startsWith("https"), path: "/", maxAge: 4 * 3600 });
    return ok({ role });
  },
  { sameOrigin: true, rate: { bucket: "admin", limit: 60, windowSeconds: 60 } },
);
