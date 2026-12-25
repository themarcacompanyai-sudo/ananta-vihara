import { body, ok, route } from "@/server/http";
import { actorFor, requireStaff } from "@/server/auth/session";
import { CONSOLE_ACTIONS } from "@/server/console/registry";
import { notFound } from "@/server/errors";

/** Runs one admin console action. Sign-in, permission and input are checked here for all of them. */
export const POST = route<{ action: string }>(
  async (req, { params }) => {
    const { action } = await params;
    const staff = await requireStaff();
    const def = Object.hasOwn(CONSOLE_ACTIONS, action) ? CONSOLE_ACTIONS[action] : null;
    if (!def) throw notFound("Action");
    await requireStaff(def.permission);
    const input = await body(req, def.schema);
    return ok((await def.run(input as never, { staff, actor: await actorFor(staff) })) ?? {});
  },
  { sameOrigin: true, rate: { bucket: "admin", limit: 600, windowSeconds: 60 } },
);
