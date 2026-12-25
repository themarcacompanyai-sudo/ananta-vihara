import "server-only";
import type { ZodType, z } from "zod";
import type { Permission } from "@/lib/domain/rbac";
import type { StaffUser } from "../auth/session";
import type { AuditActor } from "../services/audit";

export interface ConsoleContext {
  staff: StaffUser;
  actor: AuditActor;
}

export interface ConsoleAction {
  permission: Permission;
  schema: ZodType;
  run: (input: never, ctx: ConsoleContext) => Promise<unknown>;
}

/** One thing the console can do: who may do it, what it accepts, and the work itself. */
export function action<S extends ZodType>(permission: Permission, schema: S, run: (input: z.output<S>, ctx: ConsoleContext) => Promise<unknown>): ConsoleAction {
  return { permission, schema, run: run as ConsoleAction["run"] };
}
