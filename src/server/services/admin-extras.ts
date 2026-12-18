/** Media library, guest reviews and journey-planner administration. */
import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import { q, q1 } from "../db";
import { env, integrations } from "../env";
import { AppError, notConfigured, notFound } from "../errors";
import { isIsoDate } from "@/lib/dates";
import { audit, type AuditActor } from "./audit";

// --- Media ------------------------------------------------------------------

export const MEDIA_BUCKET = "media";
const MAX_BYTES = 8 * 1024 * 1024;
const TAGS = ["gallery", "property", "rooms", "temples", "festivals", "journal", "nature", "culture"] as const;

/** Identify the image type from its first bytes; the browser-supplied type is not trusted. */
export function sniffImage(buf: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "image/png";
  if (String.fromCharCode(...buf.slice(0, 4)) === "RIFF" && String.fromCharCode(...buf.slice(8, 12)) === "WEBP") return "image/webp";
  return null;
}

const tagsField = z.array(z.enum(TAGS)).max(TAGS.length).default([]);
export const mediaMetaSchema = z.object({
  alt_en: z.string().trim().min(3, "Describe the image for screen readers").max(200),
  alt_ta: z.string().trim().max(300).default(""),
  credit: z.string().trim().max(120).default(""),
  tags: tagsField,
});

export async function listMedia(tag?: string) {
  return q<{ id: string; public_url: string | null; path: string; bucket: string; mime_type: string; bytes: number; alt_en: string; alt_ta: string; credit: string; tags: string[]; created_at: Date }>(
    `select id, public_url, path, bucket, mime_type, bytes, alt_en, alt_ta, credit, tags, created_at from media_assets
      where ($1::text is null or $1 = any(tags)) order by created_at desc limit 300`,
    [tag && (TAGS as readonly string[]).includes(tag) ? tag : null],
  );
}

export async function uploadMedia(file: File, meta: z.infer<typeof mediaMetaSchema>, actor: AuditActor) {
  if (!integrations.storage()) throw notConfigured("Supabase Storage");
  if (file.size > MAX_BYTES) throw new AppError("too_large", "Images must be 8 MB or smaller.", 413);
  const buf = new Uint8Array(await file.arrayBuffer());
  const mime = sniffImage(buf);
  if (!mime) throw new AppError("bad_type", "Upload a JPEG, PNG or WebP image.", 415);
  const ext = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[mime];
  const path = `${new Date().toISOString().slice(0, 7)}/${randomUUID()}.${ext}`;
  const sb = createClient(env().NEXT_PUBLIC_SUPABASE_URL!, env().SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const { error } = await sb.storage.from(MEDIA_BUCKET).upload(path, buf, { contentType: mime, upsert: false, cacheControl: "31536000" });
  if (error) throw new AppError("upload_failed", `Storage rejected the upload: ${error.message}`, 502);
  const publicUrl = sb.storage.from(MEDIA_BUCKET).getPublicUrl(path).data.publicUrl;
  const row = await q1<{ id: string }>(
    `insert into media_assets (bucket, path, public_url, mime_type, bytes, alt_en, alt_ta, credit, tags, uploaded_by)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
    [MEDIA_BUCKET, path, publicUrl, mime, buf.byteLength, meta.alt_en, meta.alt_ta, meta.credit, meta.tags, actor.id],
  );
  await audit(actor, "media.uploaded", "media_asset", row!.id, { after: { path, bytes: buf.byteLength } });
  return { id: row!.id, url: publicUrl };
}

/** Registers an image that already exists (in /public/images or at an https URL) without uploading. */
export const mediaLinkSchema = mediaMetaSchema.extend({
  url: z.string().trim().refine((u) => /^\/images\/[\w\-./]+\.(jpe?g|png|webp|avif)$/i.test(u) || /^https:\/\/\S+$/.test(u), "Use /images/… or an https URL"),
});

export async function linkMedia(input: z.infer<typeof mediaLinkSchema>, actor: AuditActor) {
  try {
    const row = await q1<{ id: string }>(
      `insert into media_assets (bucket, path, public_url, mime_type, bytes, alt_en, alt_ta, credit, tags, uploaded_by)
       values ('external', $1, $1, 'image/*', 0, $2, $3, $4, $5, $6) returning id`,
      [input.url, input.alt_en, input.alt_ta, input.credit, input.tags, actor.id],
    );
    await audit(actor, "media.linked", "media_asset", row!.id, { after: { url: input.url } });
    return row!;
  } catch (e) {
    if ((e as { code?: string }).code === "23505") throw new AppError("duplicate", "That image is already in the library.", 409);
    throw e;
  }
}

export async function updateMedia(id: string, meta: z.infer<typeof mediaMetaSchema>, actor: AuditActor) {
  const r = await q1(`update media_assets set alt_en=$2, alt_ta=$3, credit=$4, tags=$5 where id = $1 returning id`, [id, meta.alt_en, meta.alt_ta, meta.credit, meta.tags]);
  if (!r) throw notFound("Image");
  await audit(actor, "media.updated", "media_asset", id, { after: meta });
}

export async function deleteMedia(id: string, actor: AuditActor) {
  const m = await q1<{ bucket: string; path: string; public_url: string | null }>(`select bucket, path, public_url from media_assets where id = $1`, [id]);
  if (!m) throw notFound("Image");
  const inUse = await q1<{ n: number }>(`select count(*)::int as n from room_images where url = $1`, [m.public_url]);
  if (inUse && inUse.n > 0) throw new AppError("in_use", "This image is used in an accommodation gallery. Remove it there first.", 409);
  if (m.bucket !== "external" && integrations.storage()) {
    const sb = createClient(env().NEXT_PUBLIC_SUPABASE_URL!, env().SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
    await sb.storage.from(m.bucket).remove([m.path]);
  }
  await q(`delete from media_assets where id = $1`, [id]);
  await audit(actor, "media.deleted", "media_asset", id, { before: m });
}

// --- Reviews ----------------------------------------------------------------

/**
 * Reviews are entered from real sources only. A review can be published only after a
 * staff member marks it verified (enforced by a database check as well).
 */
export const reviewSchema = z
  .object({
    guest_name: z.string().trim().min(2).max(80),
    rating: z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().int().min(1).max(5).nullable()),
    title: z.string().trim().max(120).default(""),
    body: z.string().trim().min(10).max(3000),
    source: z.enum(["direct", "google", "airbnb", "other"]),
    source_url: z.preprocess((v) => (v === "" ? null : v), z.string().trim().url().nullable().default(null)),
    review_date: z.string().refine(isIsoDate, "Enter the date of the review"),
    booking_reference: z.preprocess((v) => (v === "" ? null : v), z.string().trim().toUpperCase().nullable().default(null)),
  })
  .refine((r) => r.source === "direct" || r.source_url, { message: "Link to the original review on that platform", path: ["source_url"] })
  .refine((r) => r.source !== "direct" || r.booking_reference, { message: "Direct reviews must be linked to the guest's reservation", path: ["booking_reference"] });

export async function listReviews() {
  return q<{ id: string; guest_name: string; rating: number | null; title: string; body: string; source: string; source_url: string | null; review_date: string | null; verified: boolean; status: string; is_demo: boolean; reference: string | null; moderator: string | null }>(
    `select r.id, r.guest_name, r.rating, r.title, r.body, r.source, r.source_url, r.review_date::text, r.verified, r.status, r.is_demo,
            b.reference, p.email as moderator
       from reviews r left join bookings b on b.id = r.booking_id left join profiles p on p.id = r.moderated_by
      order by (r.status = 'pending') desc, r.review_date desc nulls last`,
  );
}

export async function createReview(input: z.infer<typeof reviewSchema>, actor: AuditActor) {
  let bookingId: string | null = null;
  if (input.booking_reference) {
    const b = await q1<{ id: string; status: string }>(`select id, status from bookings where reference = $1`, [input.booking_reference]);
    if (!b) throw new AppError("unknown_booking", "No reservation with that reference.", 422);
    if (b.status !== "checked_out") throw new AppError("not_stayed", "Direct reviews can only be linked to completed stays.", 422);
    bookingId = b.id;
  }
  const row = await q1<{ id: string }>(
    `insert into reviews (booking_id, guest_name, rating, title, body, source, source_url, review_date) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
    [bookingId, input.guest_name, input.rating, input.title, input.body, input.source, input.source_url, input.review_date],
  );
  await audit(actor, "review.created", "review", row!.id, { after: input });
  return row!;
}

export const reviewActionSchema = z.object({ action: z.enum(["verify", "publish", "unpublish", "reject"]) });

export async function moderateReview(id: string, action: z.infer<typeof reviewActionSchema>["action"], actor: AuditActor) {
  const r = await q1<{ verified: boolean; status: string; is_demo: boolean }>(`select verified, status, is_demo from reviews where id = $1`, [id]);
  if (!r) throw notFound("Review");
  if (action === "publish" && !r.verified) throw new AppError("not_verified", "Verify the review against its source before publishing.", 409);
  if (action === "publish" && r.is_demo && env().APP_ENV === "production") throw new AppError("demo", "Demo reviews cannot be published.", 409);
  const sql = {
    verify: `update reviews set verified = true, moderated_by = $2 where id = $1`,
    publish: `update reviews set status = 'published', published_at = now(), moderated_by = $2 where id = $1`,
    unpublish: `update reviews set status = 'pending', published_at = null, moderated_by = $2 where id = $1`,
    reject: `update reviews set status = 'rejected', published_at = null, moderated_by = $2 where id = $1`,
  }[action];
  await q(sql, [id, actor.id]);
  await audit(actor, `review.${action}`, "review", id, { before: r });
}

// --- Journey planner ---------------------------------------------------------

export async function plannerAdmin() {
  const [stats, recent, circuits, temples] = await Promise.all([
    q1<{ total: number; last30: number; with_enquiry: number; with_account: number }>(
      `select count(*)::int as total, count(*) filter (where created_at > now() - interval '30 days')::int as last30,
              (select count(distinct itinerary_id)::int from contact_enquiries where itinerary_id is not null) as with_enquiry,
              count(*) filter (where profile_id is not null)::int as with_account
         from itineraries`,
    ),
    q<{ id: string; share_token: string; title: string; travel_date: string | null; travellers: number; transport_mode: string; routing_provider: string; stops: number; created_at: Date; enquiry: string | null }>(
      `select i.id, i.share_token, i.title, i.travel_date::text, i.travellers, i.transport_mode, i.routing_provider, i.created_at,
              (select count(*)::int from itinerary_stops s where s.itinerary_id = i.id) as stops,
              (select e.status from contact_enquiries e where e.itinerary_id = i.id order by e.created_at desc limit 1) as enquiry
         from itineraries i order by i.created_at desc limit 50`,
    ),
    q<{ id: string; slug: string; name_en: string; circuit: string; status: string; stops: { name: string; minutes: number }[] }>(
      `select r.id, r.slug, r.name_en, r.circuit, r.status,
              coalesce((select json_agg(json_build_object('name', t.name_en, 'minutes', s.suggested_minutes) order by s.position)
                          from pilgrimage_stops s join temples t on t.id = s.temple_id where s.route_id = r.id), '[]'::json) as stops
         from pilgrimage_routes r order by r.name_en`,
    ),
    q<{ name_en: string; picks: number }>(
      `select t.name_en, count(*)::int as picks from itinerary_stops s join temples t on t.id = s.temple_id
        group by t.name_en order by picks desc limit 10`,
    ),
  ]);
  return { stats: stats!, recent, circuits, temples };
}

export async function setCircuitStatus(id: string, status: "draft" | "published" | "archived", actor: AuditActor) {
  const r = await q1(`update pilgrimage_routes set status = $2 where id = $1 returning id`, [id, status]);
  if (!r) throw notFound("Circuit");
  await audit(actor, `circuit.${status}`, "pilgrimage_route", id);
}
