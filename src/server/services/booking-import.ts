import "server-only";
import { z } from "zod";
import { db, q, type Queryable } from "../db";
import { AppError, notFound } from "../errors";
import { bookingReference } from "../crypto";
import { MAX_SHEET_ROWS, readSheetRow, type SheetBooking } from "@/lib/domain/booking-sheet";
import { derivePaymentStatus } from "@/lib/domain/booking-status";
import { istInstant, todayIST } from "@/lib/dates";
import { audit, type AuditActor } from "./audit";
import { logActivity } from "./activity";
import { holdNights, upsertGuest, type BookingRow } from "./bookings";
import { removeIdProofs } from "./id-proofs";

export const importSchema = z.object({
  file: z.string().trim().max(160).default(""),
  rows: z.array(z.record(z.string().max(60), z.string().max(1200))).min(1, "The file has no booking rows").max(MAX_SHEET_ROWS, `Import at most ${MAX_SHEET_ROWS} rows at a time`),
});

export interface CheckedRow {
  row: number;
  errors: string[];
  total: number | null;
  paid: number | null;
  repeat: boolean;
}

async function insertRow(tx: Queryable, b: SheetBooking, file: string, row: number, batch: string, actor: AuditActor): Promise<{ id: string; guestId: string; newGuest: boolean }> {
  const [known] = await tx.query<{ id: string }>(`select id from guests where phone_key = $1 or ($2 <> '' and lower(email) = $2) order by (phone_key = $1) desc nulls last, created_at limit 1`, [b.phone, b.email]);
  // An old sheet must not overwrite what we already know about a guest.
  const guestId = known?.id ?? (await upsertGuest(tx, { fullName: b.name, email: b.email || null, phone: `+91 ${b.phone}`, city: b.city, preferredLanguage: "en" }));
  const breakdown = {
    nights: b.nights, lines: [], extra_guests: 0, extra_guest_paise: 0, subtotal_paise: b.base, discount_paise: 0, taxable_paise: b.base, tax_percent: b.taxPercent, tax_label: "GST",
    tax_paise: b.total - b.base, total_paise: b.total, due_now_paise: 0, balance_paise: b.total, imported: true,
  };
  const [booking] = await tx.query<BookingRow>(
    `insert into bookings (reference, guest_id, room_id, check_in, check_out, nights, adults, children, status, payment_status, payment_mode, subtotal_paise, tax_paise, total_paise,
        amount_paid_paise, price_breakdown, source, purpose, internal_note, external_ref, import_batch_id, created_by, checked_in_at, checked_out_at, cancelled_at, created_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'manual',$11,$12,$13,$14,$15,'import',$16,$17,$18,$19,$20,$21,$22,$23,least(now(), $24::timestamptz)) returning *`,
    [
      bookingReference(), guestId, b.roomId, b.checkIn, b.checkOut, b.nights, b.adults, b.children, b.status, derivePaymentStatus(b.total, b.paid, 0), b.base, b.total - b.base, b.total, b.paid, JSON.stringify(breakdown),
      b.purpose, b.notes, b.ref || null, batch, actor.id,
      ["checked_in", "checked_out"].includes(b.status) ? istInstant(b.checkIn, "12:00") : null, b.status === "checked_out" ? istInstant(b.checkOut, "11:00") : null, b.status === "cancelled" ? new Date() : null, istInstant(b.checkIn, "12:00"),
    ],
  );
  if (b.status !== "cancelled") await holdNights(tx, booking, "booking", null);
  await tx.query(`insert into booking_guests (booking_id, full_name, age_group) values ($1,$2,'adult')`, [booking.id, b.name]);
  await tx.query(`insert into booking_status_history (booking_id, from_status, to_status, changed_by, note) values ($1, null, $2, $3, $4)`, [booking.id, b.status, actor.id, `Imported from ${file || "a sheet"}`]);
  if (b.paid > 0) {
    await tx.query(
      `insert into payments (booking_id, provider, purpose, status, amount_paise, method, recorded_by, raw, captured_at) values ($1,$2,$3,'captured',$4,$5,$6,$7,least(now(), $8::timestamptz))`,
      [booking.id, b.method, b.paid >= b.total ? "full" : "advance", b.paid, b.methodText, actor.id, JSON.stringify({ imported: true }), istInstant(b.checkIn, "12:00")],
    );
  }
  await logActivity(tx, booking.id, { channel: "system", body: `Imported from ${file || "a sheet"} (row ${row})${b.source ? ` · ${b.source}` : ""}`, status: "done", by: actor.id });
  return { id: booking.id, guestId, newGuest: !known };
}

class Rollback extends Error {}

/**
 * Checks or saves the whole sheet. Both do exactly the same work; checking rolls it back.
 * So "ready" means the row really was accepted, including clashes with other rows in the sheet.
 */
async function process(input: z.output<typeof importSchema>, save: boolean, actor: AuditActor) {
  const today = todayIST();
  const checked: CheckedRow[] = [];
  const saved: { index: number; id: string }[] = [];
  let batchId = "", repeat = 0;
  try {
    await (await db()).transaction(async (tx) => {
      const rooms = await tx.query<{ id: string; name: string }>(`select id, name_en as name from rooms where deleted_at is null`);
      const [batch] = await tx.query<{ id: string }>(`insert into import_batches (file_name, rows_total, created_by) values ($1,$2,$3) returning id`, [input.file, input.rows.length, actor.id]);
      batchId = batch.id;
      const newGuests: string[] = [];
      for (const [index, raw] of input.rows.entries()) {
        const { errors, booking } = readSheetRow(raw, rooms, today);
        const line: CheckedRow = { row: index + 2, errors, total: booking?.total ?? null, paid: booking?.paid ?? null, repeat: false };
        checked.push(line);
        if (!booking) continue;
        if (booking.ref) {
          const [dup] = await tx.query<{ reference: string }>(`select reference from bookings where external_ref = $1 limit 1`, [booking.ref]);
          if (dup) { line.errors.push(`Already imported as ${dup.reference}`); continue; }
        }
        await tx.query("savepoint sheet_row");
        try {
          const r = await insertRow(tx, booking, input.file, line.row, batchId, actor);
          await tx.query("release savepoint sheet_row");
          line.repeat = !r.newGuest;
          if (r.newGuest) newGuests.push(r.guestId);
          else repeat++;
          saved.push({ index, id: r.id });
        } catch (e) {
          await tx.query("rollback to savepoint sheet_row");
          if (!(e instanceof AppError)) throw e;
          line.errors.push(e.message);
        }
      }
      if (!save) throw new Rollback();
      if (!saved.length) throw new AppError("nothing_ready", "No row is ready to import.", 422);
      await tx.query(`update import_batches set rows_imported = $2, created_guest_ids = $3 where id = $1`, [batchId, saved.length, newGuests]);
      await audit(actor, "bookings.imported", "import_batch", batchId, { after: { file: input.file, bookings: saved.length } }, tx);
    });
  } catch (e) {
    if (!(e instanceof Rollback)) throw e;
  }
  return { rows: checked, saved, batchId, repeat };
}

export const checkImport = async (input: z.output<typeof importSchema>, actor: AuditActor) => ({ rows: (await process(input, false, actor)).rows });
export const runImport = (input: z.output<typeof importSchema>, actor: AuditActor) => process(input, true, actor);

/** Takes back an import: its bookings go, and so do guests it added who have nothing else. */
export async function undoImport(batchId: string, actor: AuditActor): Promise<{ removed: number }> {
  const docs = await q<{ id: string }>(`select d.id from id_documents d join bookings b on b.id = d.booking_id where b.import_batch_id = $1 and d.deleted_at is null`, [batchId]);
  const [later] = await q<{ reference: string }>(
    `select b.reference from bookings b where b.import_batch_id = $1
        and (exists (select 1 from invoices i where i.booking_id = b.id) or exists (select 1 from refunds r where r.booking_id = b.id)
             or exists (select 1 from payments p where p.booking_id = b.id and p.raw->>'imported' is distinct from 'true')) limit 1`,
    [batchId],
  );
  if (later) throw new AppError("in_use", `${later.reference} has an invoice or a newer payment, so this import can't be undone.`, 409);
  if (docs.length && (await removeIdProofs(docs.map((d) => d.id))) < docs.length) throw new AppError("storage", "The ID files could not be deleted, so nothing was undone.", 502);
  return (await db()).transaction(async (tx) => {
    const [batch] = await tx.query<{ undone_at: Date | null; created_guest_ids: string[]; file_name: string }>(`select * from import_batches where id = $1 for update`, [batchId]);
    if (!batch) throw notFound("Import");
    if (batch.undone_at) throw new AppError("already_undone", "This import was already undone.", 409);
    await tx.query(`delete from payments where booking_id in (select id from bookings where import_batch_id = $1)`, [batchId]);
    const gone = await tx.query(`delete from bookings where import_batch_id = $1 returning id`, [batchId]);
    await tx.query(`delete from guests g where id = any($1::uuid[]) and not exists (select 1 from bookings b where b.guest_id = g.id)`, [batch.created_guest_ids]);
    await tx.query(`update import_batches set undone_at = now() where id = $1`, [batchId]);
    await audit(actor, "bookings.import_undone", "import_batch", batchId, { after: { file: batch.file_name, bookings: gone.length } }, tx);
    return { removed: gone.length };
  });
}
