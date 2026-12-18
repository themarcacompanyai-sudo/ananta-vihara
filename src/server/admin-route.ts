import "server-only";
import type { NextRequest } from "next/server";
import type { Permission } from "@/lib/domain/rbac";
import { actorFor, requireStaff, type StaffUser } from "./auth/session";
import type { AuditActor } from "./services/audit";
import { route } from "./http";

type Ctx<P> = { params: Promise<P> };

/**
 * Admin API wrapper: every call is authenticated and authorised server-side
 * against the staff member's role permissions; writes must be same-origin.
 */
export function adminRoute<P = Record<string, string>>(
  permission: Permission | Permission[],
  handler: (req: NextRequest, ctx: Ctx<P> & { staff: StaffUser; actor: AuditActor }) => Promise<Response>,
  opts: { write?: boolean } = {},
) {
  return route<P>(
    async (req, ctx) => {
      const perms = Array.isArray(permission) ? permission : [permission];
      const staff = await requireStaff(perms[0]);
      for (const p of perms.slice(1)) if (!staff.permissions.has(p)) await requireStaff(p);
      const actor = await actorFor(staff);
      return handler(req, { ...ctx, staff, actor });
    },
    { sameOrigin: opts.write ?? true, rate: { bucket: "admin", limit: 600, windowSeconds: 60 } },
  );
}
