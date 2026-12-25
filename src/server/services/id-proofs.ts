import "server-only";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { q, q1 } from "../db";
import { env, integrations } from "../env";
import { AppError, notConfigured, notFound } from "../errors";
import { addDays } from "@/lib/dates";
import { audit, type AuditActor } from "./audit";
import { logActivity } from "./activity";
import { getSettings } from "./settings";

export const ID_BUCKET = "id-proofs";
export const ID_TYPES = ["Aadhaar", "Driving licence", "Passport", "Voter ID", "Other"] as const;
const MAX = 4 * 1024 * 1024;

const storage = () => createClient(env().NEXT_PUBLIC_SUPABASE_URL!, env().SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } }).storage;

/** The type is read from the file itself; the name and declared type can't be trusted. */
function sniff(b: Uint8Array): { mime: string; ext: string } | null {
  const s = String.fromCharCode(...b.slice(0, 12));
  if (s.startsWith("%PDF-")) return { mime: "application/pdf", ext: "pdf" };
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mime: "image/jpeg", ext: "jpg" };
  if (s.startsWith("\x89PNG")) return { mime: "image/png", ext: "png" };
  if (s.startsWith("RIFF") && s.slice(8, 12) === "WEBP") return { mime: "image/webp", ext: "webp" };
  return null;
}

let bucketReady = false;
async function ensureBucket() {
  if (bucketReady) return;
  const { data } = await storage().getBucket(ID_BUCKET);
  if (data?.public) throw new AppError("bucket_public", "The id-proofs storage bucket is public. Make it private in Supabase first.", 503);
  if (!data) {
    const { error } = await storage().createBucket(ID_BUCKET, { public: false, fileSizeLimit: MAX });
    if (error && !/exist/i.test(error.message)) throw new AppError("upload_failed", "The private ID storage could not be set up.", 502);
  }
  bucketReady = true;
}

/** Stores an ID privately and replaces the one already on the booking. */
export async function saveIdProof(bookingId: string, file: File, type: string, source: "guest" | "staff" | "import", actor: AuditActor, last4 = ""): Promise<void> {
  if (!integrations.storage()) throw notConfigured("Private file storage");
  if (file.size > MAX) throw new AppError("too_large", "The ID file must be 4 MB or smaller.", 413);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = sniff(bytes);
  if (!kind) throw new AppError("bad_type", "Upload a photo (JPG, PNG, WebP) or a PDF.", 415);
  const b = await q1<{ guest_id: string; check_out: string }>(`select guest_id, check_out from bookings where id = $1`, [bookingId]);
  if (!b) throw notFound("Booking");
  await ensureBucket();
  const path = `${bookingId}/${randomUUID()}.${kind.ext}`;
  const { error } = await storage().from(ID_BUCKET).upload(path, bytes, { contentType: kind.mime, upsert: false });
  if (error) throw new AppError("upload_failed", "The ID could not be saved. Please try again.", 502);
  const { desk } = await getSettings();
  const until = source === "import" ? addDays(new Date().toISOString().slice(0, 10), desk.id_delete_days_imported) : addDays(b.check_out, desk.id_delete_days);
  const docType = (ID_TYPES as readonly string[]).includes(type) ? type : "Other";
  const old = await q<{ id: string }>(`select id from id_documents where booking_id = $1 and deleted_at is null`, [bookingId]);
  await q(
    `insert into id_documents (booking_id, guest_id, doc_type, last4, bucket, path, file_name, mime_type, source, uploaded_by, delete_after)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [bookingId, b.guest_id, docType, /^[A-Za-z0-9]{4}$/.test(last4) ? last4 : "", ID_BUCKET, path, file.name.slice(0, 120), kind.mime, source, actor.id, until],
  );
  await removeIdProofs(old.map((d) => d.id));
  await logActivity(null, bookingId, { channel: "note", kind: "id", body: source === "guest" ? `Guest uploaded ${docType}` : `${docType} attached`, status: "done", by: actor.id });
  await audit(actor, "id_proof.saved", "booking", bookingId, { after: { type: docType, source } });
}

/** A link that opens the file for one minute. Every view is recorded. */
export async function idProofUrl(id: string, actor: AuditActor): Promise<string> {
  const d = await q1<{ booking_id: string; path: string | null }>(`select booking_id, path from id_documents where id = $1 and deleted_at is null`, [id]);
  if (!d?.path) throw notFound("ID proof");
  if (!integrations.storage()) throw notConfigured("Private file storage");
  const { data, error } = await storage().from(ID_BUCKET).createSignedUrl(d.path, 60);
  if (error || !data) throw new AppError("not_found", "The file could not be opened.", 502);
  await audit(actor, "id_proof.viewed", "booking", d.booking_id);
  return data.signedUrl;
}

/** Deletes the files first; a row is only marked deleted once its file is gone. */
export async function removeIdProofs(ids: string[]): Promise<number> {
  if (!ids.length) return 0;
  const docs = await q<{ id: string; path: string | null }>(`select id, path from id_documents where id = any($1::uuid[]) and deleted_at is null`, [ids]);
  const paths = docs.flatMap((d) => (d.path ? [d.path] : []));
  if (paths.length) {
    if (!integrations.storage()) return 0;
    const { error } = await storage().from(ID_BUCKET).remove(paths);
    if (error) {
      console.error("[id-proofs] delete failed", error.message);
      return 0;
    }
  }
  await q(`update id_documents set deleted_at = now(), path = null, file_name = '', last4 = '' where id = any($1::uuid[])`, [docs.map((d) => d.id)]);
  return docs.length;
}

export async function deleteExpiredIdProofs(): Promise<number> {
  const due = await q<{ id: string }>(`select id from id_documents where deleted_at is null and delete_after < (now() at time zone 'Asia/Kolkata')::date limit 200`);
  return removeIdProofs(due.map((d) => d.id));
}
