/** Guests, payments and housekeeping for the admin console. All figures come straight from the database. */
import { z } from "zod";
import { isUniqueViolation, q, q1 } from "../db";
import { conflict, notFound } from "../errors";
import { isIsoDate, todayIST } from "@/lib/dates";
import { audit, type AuditActor } from "./audit";
import { createBlock } from "./inventory";

const PAGE = 50;
const page = z.coerce.number().int().min(1).max(1000).default(1);
const optDate = z
  .string()
  .optional()
  .transform((v) => (v && isIsoDate(v) ? v : undefined));
const like = (s: string) => `%${s.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

// --- Guests -----------------------------------------------------------------

export const guestFilterSchema = z.object({ q: z.string().trim().max(100).optional(), page });

export async function listGuests(f: z.infer<typeof guestFilterSchema>) {
  const params: unknown[] = [];
  let where = "";
  if (f.q) {
    params.push(like(f.q));
    where = `where g.full_name ilike $1 or g.email ilike $1 or g.phone ilike $1 or g.city ilike $1`;
  }
  params.push(PAGE + 1, (f.page - 1) * PAGE);
  const rows = await q<{
    id: string; full_name: string; email: string | null; phone: string | null; city: string | null; preferred_language: string;
    stays: number; upcoming: number; last_stay: string | null; spent_paise: number; created_at: Date;
  }>(
    `select g.id, g.full_name, g.email, g.phone, g.city, g.preferred_language, g.created_at,
            count(b.id) filter (where b.status in ('checked_in','checked_out'))::int as stays,
            count(b.id) filter (where b.status in ('confirmed','requested','pending_payment') and b.check_in >= current_date)::int as upcoming,
            max(b.check_in) filter (where b.status in ('confirmed','checked_in','checked_out'))::text as last_stay,
            coalesce(sum(b.amount_paid_paise - b.amount_refunded_paise), 0)::int as spent_paise
       from guests g left join bookings b on b.guest_id = g.id
       ${where}
      group by g.id order by max(b.created_at) desc nulls last, g.created_at desc
      limit $${params.length - 1} offset $${params.length}`,
    params,
  );
  return { rows: rows.slice(0, PAGE), hasMore: rows.length > PAGE };
}

export async function guestDetail(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const g = await q1<{
    id: string; full_name: string; email: string | null; phone: string | null; city: string | null; country: string;
    preferred_language: "en" | "ta"; notes: string; marketing_opt_in: boolean; profile_id: string | null; created_at: Date;
  }>(`select * from guests where id = $1`, [id]);
  if (!g) return null;
  const [bookings, messages, support] = await Promise.all([
    q<{ id: string; reference: string; status: string; check_in: string; check_out: string; room_name: string; total_paise: number; special_requests: string }>(
      `select b.id, b.reference, b.status, b.check_in::text, b.check_out::text, r.name_en as room_name, b.total_paise, b.special_requests
         from bookings b join rooms r on r.id = b.room_id where b.guest_id = $1 order by b.check_in desc`,
      [id],
    ),
    q<{ channel: string; template: string; status: string; created_at: Date; reference: string | null }>(
      `select n.channel, n.template, n.status, n.created_at, b.reference
         from notifications n join bookings b on b.id = n.booking_id where b.guest_id = $1 order by n.created_at desc limit 50`,
      [id],
    ),
    q<{ id: string; subject: string; kind: string; status: string; created_at: Date }>(
      `select s.id, s.subject, s.kind, s.status, s.created_at from support_requests s
        where s.booking_id in (select id from bookings where guest_id = $1)
           or ($2::uuid is not null and s.profile_id = $2) order by s.created_at desc`,
      [id, g.profile_id],
    ),
  ]);
  return { ...g, bookings, messages, support };
}

export const guestUpdateSchema = z.object({
  full_name: z.string().trim().min(2).max(120),
  email: z.preprocess((v) => (v === "" ? null : v), z.string().trim().toLowerCase().email().max(200).nullable()),
  phone: z.preprocess((v) => (v === "" ? null : v), z.string().trim().regex(/^\+?[0-9 ()-]{7,20}$/, "Enter a valid phone number").nullable()),
  city: z.preprocess((v) => (v === "" ? null : v), z.string().trim().max(80).nullable()),
  country: z.string().trim().min(2).max(60).default("India"),
  preferred_language: z.enum(["en", "ta"]),
  notes: z.string().trim().max(2000).default(""),
  marketing_opt_in: z.boolean().default(false),
});

export async function updateGuest(id: string, input: z.infer<typeof guestUpdateSchema>, actor: AuditActor) {
  const before = await q1(`select full_name, email, phone, city, country, preferred_language, notes, marketing_opt_in from guests where id = $1`, [id]);
  if (!before) throw notFound("Guest");
  try {
    await q(
      `update guests set full_name=$2, email=$3, phone=$4, city=$5, country=$6, preferred_language=$7, notes=$8, marketing_opt_in=$9 where id = $1`,
      [id, input.full_name, input.email, input.phone, input.city, input.country, input.preferred_language, input.notes, input.marketing_opt_in],
    );
  } catch (e) {
    if (isUniqueViolation(e)) throw conflict("email_taken", "Another guest profile already uses this email address.");
    throw e;
  }
  await audit(actor, "guest.updated", "guest", id, { before, after: input });
}

// --- Payments ---------------------------------------------------------------

export const paymentFilterSchema = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.enum(["created", "authorized", "captured", "failed", "refunded", "partially_refunded"]).optional().catch(undefined),
  provider: z.enum(["razorpay", "cash", "upi_manual", "bank_transfer", "card_terminal"]).optional().catch(undefined),
  from: optDate,
  to: optDate,
  page,
});
export type PaymentFilter = z.infer<typeof paymentFilterSchema>;

function paymentWhere(f: PaymentFilter) {
  const w: string[] = [];
  const params: unknown[] = [];
  const add = (sql: string, v: unknown) => {
    params.push(v);
    w.push(sql.replace("?", `$${params.length}`));
  };
  if (f.q) add(`(b.reference ilike ? or g.full_name ilike $${params.length + 1} or p.provider_payment_id ilike $${params.length + 1})`, like(f.q));
  if (f.status) add(`p.status = ?`, f.status);
  if (f.provider) add(`p.provider = ?`, f.provider);
  if (f.from) add(`(p.created_at at time zone 'Asia/Kolkata')::date >= ?::date`, f.from);
  if (f.to) add(`(p.created_at at time zone 'Asia/Kolkata')::date <= ?::date`, f.to);
  return { where: w.length ? `where ${w.join(" and ")}` : "", params };
}

const PAYMENT_SELECT = `
  select p.id, p.created_at, p.captured_at, p.provider, p.purpose, p.status, p.amount_paise, p.amount_refunded_paise,
         p.provider_order_id, p.provider_payment_id, p.method, p.failure_reason,
         b.id as booking_id, b.reference, g.full_name as guest_name, pr.email as recorded_by
    from payments p join bookings b on b.id = p.booking_id join guests g on g.id = b.guest_id
    left join profiles pr on pr.id = p.recorded_by`;

export interface PaymentRow {
  id: string; created_at: Date; captured_at: Date | null; provider: string; purpose: string; status: string;
  amount_paise: number; amount_refunded_paise: number; provider_order_id: string | null; provider_payment_id: string | null;
  method: string | null; failure_reason: string | null; booking_id: string; reference: string; guest_name: string; recorded_by: string | null;
}

export async function listPayments(f: PaymentFilter) {
  const { where, params } = paymentWhere(f);
  params.push(PAGE + 1, (f.page - 1) * PAGE);
  const rows = await q<PaymentRow>(`${PAYMENT_SELECT} ${where} order by p.created_at desc limit $${params.length - 1} offset $${params.length}`, params);
  return { rows: rows.slice(0, PAGE), hasMore: rows.length > PAGE };
}

export async function exportPayments(f: PaymentFilter) {
  const { where, params } = paymentWhere(f);
  return q<PaymentRow>(`${PAYMENT_SELECT} ${where} order by p.created_at desc limit 20000`, params);
}

/** Money summary plus items that need a person to look at them. */
export async function paymentsOverview(from: string, to: string) {
  const [totals, outstanding, stuck, webhooks, pendingRefunds] = await Promise.all([
    q1<{ captured: number; refunded: number; failed: number; online: number; offline: number }>(
      `select coalesce(sum(amount_paise) filter (where status in ('captured','partially_refunded','refunded')), 0)::int as captured,
              coalesce(sum(amount_refunded_paise), 0)::int as refunded,
              count(*) filter (where status = 'failed')::int as failed,
              coalesce(sum(amount_paise) filter (where provider = 'razorpay' and status in ('captured','partially_refunded','refunded')), 0)::int as online,
              coalesce(sum(amount_paise) filter (where provider <> 'razorpay' and status in ('captured','partially_refunded','refunded')), 0)::int as offline
         from payments where (created_at at time zone 'Asia/Kolkata')::date between $1::date and $2::date`,
      [from, to],
    ),
    q<{ id: string; reference: string; guest_name: string; check_in: string; status: string; total_paise: number; balance_paise: number }>(
      `select b.id, b.reference, g.full_name as guest_name, b.check_in::text, b.status, b.total_paise,
              (b.total_paise - (b.amount_paid_paise - b.amount_refunded_paise))::int as balance_paise
         from bookings b join guests g on g.id = b.guest_id
        where b.status in ('confirmed','checked_in','checked_out') and b.total_paise > b.amount_paid_paise - b.amount_refunded_paise
        order by b.check_in limit 100`,
    ),
    // Online orders opened more than 30 minutes ago that never completed: usually abandoned,
    // occasionally a captured payment whose webhook was missed. Compare with the Razorpay dashboard.
    q<{ id: string; reference: string; booking_id: string; provider_order_id: string | null; amount_paise: number; created_at: Date }>(
      `select p.id, b.reference, b.id as booking_id, p.provider_order_id, p.amount_paise, p.created_at
         from payments p join bookings b on b.id = p.booking_id
        where p.provider = 'razorpay' and p.status in ('created','authorized') and p.created_at < now() - interval '30 minutes'
          and p.created_at > now() - interval '14 days'
        order by p.created_at desc limit 50`,
    ),
    q<{ id: string; event_type: string; signature_valid: boolean; processing_error: string | null; received_at: Date }>(
      `select id, event_type, signature_valid, processing_error, received_at from webhook_events
        where provider = 'razorpay' and (not signature_valid or processing_error is not null) and received_at > now() - interval '30 days'
        order by received_at desc limit 50`,
    ),
    q<{ id: string; reference: string; booking_id: string; amount_paise: number; status: string; reason: string; created_at: Date }>(
      `select r.id, b.reference, b.id as booking_id, r.amount_paise, r.status, r.reason, r.created_at
         from refunds r join bookings b on b.id = r.booking_id where r.status in ('pending','failed') order by r.created_at desc`,
    ),
  ]);
  return { totals: totals!, outstanding, stuck, webhooks, pendingRefunds };
}

// --- Housekeeping & maintenance --------------------------------------------

export const taskFilterSchema = z.object({
  date: optDate,
  status: z.enum(["open", "in_progress", "done", "cancelled", "all"]).catch("open").default("open"),
});

export async function housekeepingBoard(f: z.infer<typeof taskFilterSchema>) {
  const date = f.date ?? todayIST();
  const [tasks, maintenance, units, staff, arrivals] = await Promise.all([
    q<{ id: string; unit_code: string; room_name: string; kind: string; status: string; due_on: string; notes: string; assigned_to: string | null; assignee: string | null; reference: string | null }>(
      `select t.id, u.code as unit_code, r.name_en as room_name, t.kind, t.status, t.due_on::text, t.notes, t.assigned_to,
              coalesce(nullif(p.full_name, ''), p.email) as assignee, b.reference
         from housekeeping_tasks t join physical_room_units u on u.id = t.unit_id join rooms r on r.id = u.room_id
         left join profiles p on p.id = t.assigned_to left join bookings b on b.id = t.booking_id
        where ($2 = 'all' or t.status = $2) and (t.due_on <= $1::date or $2 = 'all')
        order by t.due_on, u.code limit 200`,
      [date, f.status === "all" ? "all" : f.status],
    ),
    q<{ id: string; unit_code: string; title: string; description: string; priority: string; status: string; created_at: Date; block_id: string | null }>(
      `select m.id, u.code as unit_code, m.title, m.description, m.priority, m.status, m.created_at, m.block_id
         from maintenance_requests m join physical_room_units u on u.id = m.unit_id
        where m.status in ('open','in_progress') order by case m.priority when 'urgent' then 0 when 'high' then 1 when 'normal' then 2 else 3 end, m.created_at`,
    ),
    q<{ id: string; code: string; room_name: string; status: string }>(
      `select u.id, u.code, r.name_en as room_name, u.status from physical_room_units u join rooms r on r.id = u.room_id where u.status <> 'retired' order by u.code`,
    ),
    q<{ id: string; name: string }>(
      `select p.id, coalesce(nullif(p.full_name, ''), p.email) as name from profiles p
        where p.is_staff and p.is_active and exists (select 1 from user_roles ur where ur.user_id = p.id) order by 2`,
    ),
    q<{ unit_code: string; reference: string; guest_name: string }>(
      `select u.code as unit_code, b.reference, g.full_name as guest_name from bookings b
         join physical_room_units u on u.id = b.unit_id join guests g on g.id = b.guest_id
        where b.check_in = $1::date and b.status in ('confirmed','requested') order by u.code`,
      [date],
    ),
  ]);
  return { date, tasks, maintenance, units, staff, arrivals };
}

export const taskSchema = z.object({
  unit_id: z.string().uuid(),
  kind: z.enum(["turnover", "daily", "deep_clean", "inspection", "other"]),
  due_on: z.string().refine(isIsoDate, "Use a valid date"),
  notes: z.string().trim().max(500).default(""),
  assigned_to: z.preprocess((v) => (v === "" ? null : v), z.string().uuid().nullable().default(null)),
});

export async function createTask(input: z.infer<typeof taskSchema>, actor: AuditActor) {
  const row = await q1<{ id: string }>(
    `insert into housekeeping_tasks (unit_id, kind, due_on, notes, assigned_to) values ($1,$2,$3,$4,$5) returning id`,
    [input.unit_id, input.kind, input.due_on, input.notes, input.assigned_to],
  );
  await audit(actor, "housekeeping.created", "housekeeping_task", row!.id, { after: input });
  return row!;
}

export const taskPatchSchema = z.object({
  status: z.enum(["open", "in_progress", "done", "cancelled"]).optional(),
  assigned_to: z.preprocess((v) => (v === "" ? null : v), z.string().uuid().nullable()).optional(),
});

export async function updateTask(id: string, patch: z.infer<typeof taskPatchSchema>, actor: AuditActor) {
  const r = await q1<{ id: string }>(
    `update housekeeping_tasks set
        status = coalesce($2, status),
        assigned_to = case when $3::boolean then $4::uuid else assigned_to end,
        completed_at = case when $2 = 'done' then now() when $2 is not null then null else completed_at end
      where id = $1 returning id`,
    [id, patch.status ?? null, patch.assigned_to !== undefined, patch.assigned_to ?? null],
  );
  if (!r) throw notFound("Task");
  await audit(actor, "housekeeping.updated", "housekeeping_task", id, { after: patch });
}

export const maintenanceSchema = z
  .object({
    unit_id: z.string().uuid(),
    title: z.string().trim().min(3).max(120),
    description: z.string().trim().max(2000).default(""),
    priority: z.enum(["low", "normal", "high", "urgent"]).default("normal"),
    block: z.boolean().default(false),
    block_from: optDate,
    block_until: optDate,
  })
  .refine((m) => !m.block || (m.block_from && m.block_until && m.block_until > m.block_from), {
    message: "Give the dates to block (until must be after from)",
    path: ["block_until"],
  });

/** Logs a maintenance issue; optionally blocks the unit (refused if guests are booked on those dates). */
export async function createMaintenance(input: z.infer<typeof maintenanceSchema>, actor: AuditActor) {
  let blockId: string | null = null;
  if (input.block) {
    const b = await createBlock({ unit_id: input.unit_id, starts_on: input.block_from!, ends_on: input.block_until!, kind: "maintenance", reason: input.title }, actor);
    blockId = b.id;
  }
  const row = await q1<{ id: string }>(
    `insert into maintenance_requests (unit_id, title, description, priority, block_id, reported_by) values ($1,$2,$3,$4,$5,$6) returning id`,
    [input.unit_id, input.title, input.description, input.priority, blockId, actor.id],
  );
  await audit(actor, "maintenance.reported", "maintenance_request", row!.id, { after: input });
  return row!;
}

export async function updateMaintenance(id: string, status: "open" | "in_progress" | "resolved" | "cancelled", actor: AuditActor) {
  const r = await q1<{ id: string }>(
    `update maintenance_requests set status = $2, resolved_at = case when $2 = 'resolved' then now() else null end where id = $1 returning id`,
    [id, status],
  );
  if (!r) throw notFound("Maintenance request");
  await audit(actor, `maintenance.${status}`, "maintenance_request", id);
}
