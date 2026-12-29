import "server-only";
import { q, type Queryable } from "../db";

export type ActivityChannel = "whatsapp" | "email" | "payment" | "schedule" | "alert" | "note" | "system";
export type ActivityStatus = "sent" | "failed" | "not_connected" | "ready" | "scheduled" | "cancelled" | "done" | "alert";

export interface ActivityRow {
  id: string;
  booking_id: string;
  channel: ActivityChannel;
  kind: string;
  body: string;
  status: ActivityStatus;
  message: string;
  run_at: Date | null;
  created_at: Date;
  /** What WhatsApp reported after sending, if anything. */
  delivery: "sent" | "delivered" | "read" | "failed" | null;
  delivery_error: string | null;
}

/** Adds a line to a booking's "Activity & messages". `message` is the full text, for sending by hand. */
export async function logActivity(
  tx: Queryable | null,
  bookingId: string,
  a: { channel: ActivityChannel; body: string; status: ActivityStatus; kind?: string; message?: string; runAt?: Date; by?: string | null },
): Promise<string> {
  const sql = `insert into booking_activity (booking_id, channel, kind, body, status, message, run_at, created_by, created_at) values ($1,$2,$3,$4,$5,$6,$7,$8,clock_timestamp()) returning id`;
  const args = [bookingId, a.channel, a.kind ?? "note", a.body, a.status, a.message ?? "", a.runAt ?? null, a.by ?? null];
  const [row] = await (tx ? tx.query<{ id: string }>(sql, args) : q<{ id: string }>(sql, args));
  return row.id;
}

export const cancelScheduled = (tx: Queryable, bookingId: string) =>
  tx.query(`update booking_activity set status = 'cancelled' where booking_id = $1 and status = 'scheduled'`, [bookingId]);

export const listActivity = (bookingId: string) =>
  q<ActivityRow>(
    `select a.id, a.booking_id, a.channel, a.kind, a.body, a.status, a.message, a.run_at, a.created_at, m.status as delivery, m.error as delivery_error
       from booking_activity a left join whatsapp_messages m on m.activity_id = a.id where a.booking_id = $1 order by a.created_at desc, a.id limit 200`, [bookingId]);
