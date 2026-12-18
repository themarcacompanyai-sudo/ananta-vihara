import "server-only";
import { z } from "zod";
import { q, q1 } from "../db";
import { isIsoDate, todayIST } from "@/lib/dates";

export const bookingFilterSchema = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.string().max(40).optional(),
  source: z.string().max(20).optional(),
  view: z.enum(["arrivals", "departures", "in_house", "upcoming"]).optional(),
  from: z.string().refine(isIsoDate).optional().or(z.literal("").transform(() => undefined)),
  to: z.string().refine(isIsoDate).optional().or(z.literal("").transform(() => undefined)),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
});
export type BookingFilter = z.infer<typeof bookingFilterSchema>;

export interface AdminBookingRow {
  id: string;
  reference: string;
  status: string;
  payment_status: string;
  source: string;
  check_in: string;
  check_out: string;
  nights: number;
  adults: number;
  children: number;
  total_paise: number;
  amount_paid_paise: number;
  amount_refunded_paise: number;
  guest_name: string;
  guest_phone: string | null;
  guest_email: string | null;
  room_name: string;
  unit_code: string | null;
  created_at: Date;
  is_demo: boolean;
}

const PAGE = 50;

function where(f: BookingFilter): { sql: string; args: unknown[] } {
  const c: string[] = [];
  const a: unknown[] = [];
  const add = (sql: string, v: unknown) => {
    a.push(v);
    c.push(sql.replace("?", `$${a.length}`));
  };
  const today = todayIST();
  if (f.q) {
    a.push(f.q);
    const n = `$${a.length}`;
    c.push(`(b.reference ilike '%' || ${n} || '%' or g.full_name ilike '%' || ${n} || '%' or g.email ilike '%' || ${n} || '%' or g.phone ilike '%' || ${n} || '%')`);
  }
  if (f.status === "pending") c.push(`b.status in ('pending_payment','requested')`);
  else if (f.status) add(`b.status = ?`, f.status);
  if (f.source) add(`b.source = ?`, f.source);
  if (f.view === "arrivals") add(`b.check_in = ? and b.status in ('confirmed','checked_in','requested')`, today);
  if (f.view === "departures") add(`b.check_out = ? and b.status in ('confirmed','checked_in','checked_out')`, today);
  if (f.view === "in_house") c.push(`b.status = 'checked_in'`);
  if (f.view === "upcoming") add(`b.check_in >= ? and b.status in ('confirmed','requested','pending_payment')`, today);
  if (f.from) add(`b.check_out > ?`, f.from);
  if (f.to) add(`b.check_in <= ?`, f.to);
  return { sql: c.length ? `where ${c.join(" and ")}` : "", args: a };
}

const SELECT = `
  select b.id, b.reference, b.status, b.payment_status, b.source, b.check_in, b.check_out, b.nights, b.adults, b.children,
         b.total_paise, b.amount_paid_paise, b.amount_refunded_paise, b.created_at, b.is_demo,
         g.full_name as guest_name, g.phone as guest_phone, g.email as guest_email, r.name_en as room_name, u.code as unit_code
    from bookings b join guests g on g.id = b.guest_id join rooms r on r.id = b.room_id left join physical_room_units u on u.id = b.unit_id`;

export async function listAdminBookings(f: BookingFilter) {
  const w = where(f);
  const order = f.view === "arrivals" || f.view === "upcoming" ? "b.check_in asc, b.reference" : "b.created_at desc";
  const rows = await q<AdminBookingRow>(`${SELECT} ${w.sql} order by ${order} limit ${PAGE + 1} offset ${(f.page - 1) * PAGE}`, w.args);
  return { rows: rows.slice(0, PAGE), hasMore: rows.length > PAGE };
}

export async function exportAdminBookings(f: BookingFilter): Promise<AdminBookingRow[]> {
  const w = where({ ...f, page: 1 });
  return q<AdminBookingRow>(`${SELECT} ${w.sql} order by b.check_in, b.reference limit 20000`, w.args);
}

export async function adminBookingDetail(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const b = await q1<
    AdminBookingRow & {
      guest_id: string;
      room_id: string;
      unit_id: string | null;
      payment_mode: string;
      amount_due_now_paise: number;
      subtotal_paise: number;
      discount_paise: number;
      tax_paise: number;
      price_breakdown: Record<string, unknown>;
      special_requests: string;
      cancellation_reason: string | null;
      hold_expires_at: Date | null;
      guest_city: string | null;
      guest_notes: string;
      guest_language: string;
      room_slug: string;
    }
  >(
    `select b.*, g.full_name as guest_name, g.phone as guest_phone, g.email as guest_email, g.city as guest_city, g.notes as guest_notes,
            g.preferred_language as guest_language, r.name_en as room_name, r.slug as room_slug, u.code as unit_code
       from bookings b join guests g on g.id = b.guest_id join rooms r on r.id = b.room_id left join physical_room_units u on u.id = b.unit_id
      where b.id = $1`,
    [id],
  );
  if (!b) return null;
  const [history, payments, refunds, invoice, notifications] = await Promise.all([
    q<{ from_status: string | null; to_status: string; note: string; created_at: Date; actor: string | null }>(
      `select h.from_status, h.to_status, h.note, h.created_at, p.email as actor from booking_status_history h left join profiles p on p.id = h.changed_by where h.booking_id = $1 order by h.created_at`,
      [id],
    ),
    q<{ id: string; provider: string; purpose: string; status: string; amount_paise: number; amount_refunded_paise: number; provider_payment_id: string | null; method: string | null; failure_reason: string | null; captured_at: Date | null; created_at: Date }>(
      `select id, provider, purpose, status, amount_paise, amount_refunded_paise, provider_payment_id, method, failure_reason, captured_at, created_at from payments where booking_id = $1 order by created_at`,
      [id],
    ),
    q<{ id: string; amount_paise: number; status: string; reason: string; provider_refund_id: string | null; created_at: Date }>(
      `select id, amount_paise, status, reason, provider_refund_id, created_at from refunds where booking_id = $1 order by created_at`,
      [id],
    ),
    q1<{ number: string; issued_at: Date }>(`select number, issued_at from invoices where booking_id = $1 order by issued_at desc limit 1`, [id]),
    q<{ channel: string; template: string; status: string; created_at: Date }>(`select channel, template, status, created_at from notifications where booking_id = $1 order by created_at desc limit 20`, [id]),
  ]);
  return { ...b, history, payments, refunds, invoice, notifications };
}

export function toCsv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return "";
  const cols = Object.keys(rows[0]);
  const cell = (v: unknown) => {
    const s = v instanceof Date ? v.toISOString() : v == null ? "" : String(v);
    // Neutralise spreadsheet formula injection and quote everything.
    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  return [cols.join(","), ...rows.map((r) => cols.map((c) => cell(r[c])).join(","))].join("\r\n");
}

export function csvResponse(name: string, csv: string): Response {
  return new Response("﻿" + csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "no-store" } });
}
