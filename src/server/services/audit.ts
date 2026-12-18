import type { Queryable } from "../db";
import { q } from "../db";

export interface AuditActor {
  id: string | null;
  email: string | null;
  ip?: string | null;
  userAgent?: string | null;
}

export async function audit(
  actor: AuditActor,
  action: string,
  entityType: string,
  entityId: string | null,
  change: { before?: unknown; after?: unknown } = {},
  tx?: Queryable,
): Promise<void> {
  const run = tx ? tx.query.bind(tx) : q;
  await run(
    `insert into audit_logs (actor_id, actor_email, action, entity_type, entity_id, before, after, ip, user_agent)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [
      actor.id,
      actor.email,
      action,
      entityType,
      entityId,
      change.before === undefined ? null : JSON.stringify(change.before),
      change.after === undefined ? null : JSON.stringify(change.after),
      actor.ip ?? null,
      actor.userAgent ?? null,
    ],
  );
}

export const SYSTEM_ACTOR: AuditActor = { id: null, email: "system" };
