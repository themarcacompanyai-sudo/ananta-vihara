import { adminRoute } from "@/server/admin-route";
import { body, ok } from "@/server/http";
import { inviteSchema, inviteStaff, listStaff } from "@/server/services/staff";

export const GET = adminRoute("staff.manage", async () => ok(await listStaff()), { write: false });

/** Invite-only: there is no public admin registration. */
export const POST = adminRoute("staff.manage", async (req, { staff, actor }) => ok(await inviteStaff(await body(req, inviteSchema), staff, actor), { status: 201 }));
