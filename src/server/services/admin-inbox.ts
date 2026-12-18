/** Audit log browsing, outbound notification log, and inbound enquiries / support requests. */
import { z } from "zod";
import { q, q1 } from "../db";
import { notFound } from "../errors";
import { isIsoDate } from "@/lib/dates";
import { audit, type AuditActor } from "./audit";

const PAGE = 50;
const page = z.coerce.number().int().min(1).max(1000).default(1);

export const auditFilterSchema = z.object({
  actor: z.string().trim().max(120).optional(),
  action: z.string().trim().max(80).optional(),
  entity: z.string().trim().max(80).optional(),
  from: z.string().optional().transform((v) => (v && isIsoDate(v) ? v : undefined)),
  to: z.string().optional().transform((v) => (v && isIsoDate(v) ? v : undefined)),
  page,
});

export async function listAudit(f: z.infer<typeof auditFilterSchema>) {
  const w: string[] = [];
  const p: unknown[] = [];
  const add = (sql: string, v: unknown) => {
    p.push(v);
    w.push(sql.replaceAll("?", `$${p.length}`));
  };
  if (f.actor) add(`a.actor_email ilike ?`, `%${f.actor}%`);
  if (f.action) add(`a.action ilike ?`, `${f.action}%`);
  if (f.entity) add(`(a.entity_type = ? or a.entity_id = ?)`, f.entity);
  if (f.from) add(`(a.created_at at time zone 'Asia/Kolkata')::date >= ?::date`, f.from);
  if (f.to) add(`(a.created_at at time zone 'Asia/Kolkata')::date <= ?::date`, f.to);
  p.push(PAGE + 1, (f.page - 1) * PAGE);
  const rows = await q<{ id: string; created_at: Date; actor_email: string | null; action: string; entity_type: string; entity_id: string | null; before: unknown; after: unknown; ip: string | null }>(
    `select a.id, a.created_at, a.actor_email, a.action, a.entity_type, a.entity_id, a.before, a.after, a.ip
       from audit_logs a ${w.length ? `where ${w.join(" and ")}` : ""}
      order by a.created_at desc limit $${p.length - 1} offset $${p.length}`,
    p,
  );
  return { rows: rows.slice(0, PAGE), hasMore: rows.length > PAGE };
}

export async function notificationLog(status?: string) {
  return q<{ id: string; channel: string; template: string; recipient: string; status: string; attempts: number; last_error: string | null; created_at: Date; sent_at: Date | null; reference: string | null; booking_id: string | null }>(
    `select n.id, n.channel, n.template, n.recipient, n.status, n.attempts, n.last_error, n.created_at, n.sent_at, b.reference, b.id as booking_id
       from notifications n left join bookings b on b.id = n.booking_id
      where ($1::text is null or n.status = $1) order by n.created_at desc limit 200`,
    [status ?? null],
  );
}

export async function inbox() {
  const [enquiries, support] = await Promise.all([
    q<{ id: string; kind: string; name: string; email: string | null; phone: string | null; message: string; check_in: string | null; check_out: string | null; guests: number | null; itinerary_token: string | null; status: string; created_at: Date }>(
      `select e.id, e.kind, e.name, e.email, e.phone, e.message, e.check_in::text, e.check_out::text, e.guests, i.share_token as itinerary_token, e.status, e.created_at
         from contact_enquiries e left join itineraries i on i.id = e.itinerary_id
        order by (e.status in ('new','contacted')) desc, e.created_at desc limit 100`,
    ),
    q<{ id: string; kind: string; subject: string; message: string; status: string; created_at: Date; reference: string | null; booking_id: string | null; email: string | null }>(
      `select s.id, s.kind, s.subject, s.message, s.status, s.created_at, b.reference, b.id as booking_id, p.email
         from support_requests s left join bookings b on b.id = s.booking_id left join profiles p on p.id = s.profile_id
        order by (s.status in ('open','in_progress')) desc, s.created_at desc limit 100`,
    ),
  ]);
  return { enquiries, support };
}

export const enquiryStatus = z.object({ status: z.enum(["new", "contacted", "converted", "closed"]) });
export const supportStatus = z.object({ status: z.enum(["open", "in_progress", "resolved", "closed"]) });

export async function setEnquiryStatus(id: string, status: z.infer<typeof enquiryStatus>["status"], actor: AuditActor) {
  const r = await q1(`update contact_enquiries set status = $2 where id = $1 returning id`, [id, status]);
  if (!r) throw notFound("Enquiry");
  await audit(actor, "enquiry.status", "contact_enquiry", id, { after: { status } });
}

export async function setSupportStatus(id: string, status: z.infer<typeof supportStatus>["status"], actor: AuditActor) {
  const r = await q1(`update support_requests set status = $2 where id = $1 returning id`, [id, status]);
  if (!r) throw notFound("Support request");
  await audit(actor, "support.status", "support_request", id, { after: { status } });
}
