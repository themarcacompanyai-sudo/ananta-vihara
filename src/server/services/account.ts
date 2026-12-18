import "server-only";
import { z } from "zod";
import { q, q1 } from "../db";
import { otpCode, safeEqual, sha256 } from "../crypto";
import { AppError } from "../errors";
import { escapeHtml, sendEmail } from "../notify";
import { getBookingByReference, issueAccessToken, signedBookingToken } from "./bookings";
import type { SessionUser } from "../auth/session";

const OTP_MINUTES = 10;
const OTP_MAX_ATTEMPTS = 5;

export const lookupRequestSchema = z.object({
  reference: z.string().trim().toUpperCase().min(4).max(20),
  email: z.string().trim().toLowerCase().email().max(200),
});
export const lookupVerifySchema = lookupRequestSchema.extend({ code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code") });

async function bookingForEmail(reference: string, email: string) {
  const b = await getBookingByReference(reference);
  if (!b) return null;
  const g = await q1<{ email: string | null }>(`select email from guests where id = $1`, [b.guest_id]);
  return g?.email && g.email.toLowerCase() === email ? b : null;
}

/**
 * Sends a one-time code to the booking's email. The response is identical
 * whether or not the reference/email pair exists, so it cannot be used to
 * discover bookings.
 */
export async function requestBookingOtp(reference: string, email: string): Promise<void> {
  const b = await bookingForEmail(reference, email);
  if (!b) return;
  const code = otpCode();
  await q(`insert into otp_codes (email, purpose, code_hash, expires_at) values ($1, 'booking_lookup', $2, now() + make_interval(mins => $3))`, [
    email,
    sha256(`${b.reference}:${code}`),
    OTP_MINUTES,
  ]);
  await sendEmail(
    "booking_lookup_otp",
    {
      to: email,
      subject: `Your Ananta Vihara code: ${code}`,
      text: `Your one-time code for booking ${b.reference} is ${code}. It expires in ${OTP_MINUTES} minutes. If you did not request it, ignore this email.`,
      html: `<p>Your one-time code for booking <strong>${escapeHtml(b.reference)}</strong> is</p><p style="font-size:28px;letter-spacing:6px"><strong>${code}</strong></p><p>It expires in ${OTP_MINUTES} minutes. If you did not request it, you can ignore this email.</p>`,
    },
    b.id,
  );
}

/** Verifies the code and returns a fresh private access token for the booking. */
export async function verifyBookingOtp(reference: string, email: string, code: string): Promise<{ reference: string; token: string }> {
  const fail = () => new AppError("invalid_code", "That code is not valid or has expired. Request a new one.", 400);
  const otp = await q1<{ id: string; code_hash: string; attempts: number }>(
    `select id, code_hash, attempts from otp_codes
      where lower(email) = $1 and purpose = 'booking_lookup' and consumed_at is null and expires_at > now()
      order by created_at desc limit 1`,
    [email],
  );
  if (!otp || otp.attempts >= OTP_MAX_ATTEMPTS) throw fail();
  const b = await bookingForEmail(reference, email);
  if (!b || !safeEqual(otp.code_hash, sha256(`${b.reference}:${code}`))) {
    await q(`update otp_codes set attempts = attempts + 1 where id = $1`, [otp.id]);
    throw fail();
  }
  await q(`update otp_codes set consumed_at = now() where id = $1`, [otp.id]);
  return { reference: b.reference, token: await issueAccessToken(b.id) };
}

// ---- signed-in guest --------------------------------------------------------

export interface AccountBooking {
  id: string;
  reference: string;
  status: string;
  check_in: string;
  check_out: string;
  nights: number;
  total_paise: number;
  amount_paid_paise: number;
  room_name_en: string;
  room_name_ta: string;
  manage_token: string;
}

/**
 * Bookings for the signed-in user's verified email. Email ownership is proven
 * by the sign-in link, so matching on it is safe; matched guests are linked to
 * the profile for later.
 */
export async function accountBookings(user: SessionUser): Promise<AccountBooking[]> {
  await q(`update guests set profile_id = $1 where lower(email) = lower($2) and profile_id is null`, [user.id, user.email]);
  const rows = await q<Omit<AccountBooking, "manage_token">>(
    `select b.id, b.reference, b.status, b.check_in, b.check_out, b.nights, b.total_paise, b.amount_paid_paise, r.name_en as room_name_en, r.name_ta as room_name_ta
       from bookings b join guests g on g.id = b.guest_id join rooms r on r.id = b.room_id
      where g.profile_id = $1 or lower(g.email) = lower($2)
      order by b.check_in desc limit 100`,
    [user.id, user.email],
  );
  return rows.map((r) => ({ ...r, manage_token: signedBookingToken(r.id) }));
}

export async function accountProfile(user: SessionUser) {
  return q1<{ full_name: string; phone: string | null; preferred_language: "en" | "ta" }>(`select full_name, phone, preferred_language from profiles where id = $1`, [user.id]);
}

export const profileSchema = z.object({
  fullName: z.string().trim().max(120).default(""),
  phone: z.string().trim().regex(/^(\+?[0-9 ()-]{8,20})?$/, "Please enter a valid phone number").default(""),
  preferredLanguage: z.enum(["en", "ta"]).default("en"),
});
export async function updateProfile(user: SessionUser, v: z.infer<typeof profileSchema>) {
  await q(`update profiles set full_name = $2, phone = nullif($3, ''), preferred_language = $4 where id = $1`, [user.id, v.fullName, v.phone, v.preferredLanguage]);
}

export async function savedTemples(user: SessionUser) {
  return q<{ slug: string; name_en: string; name_ta: string; town: string }>(
    `select t.slug, t.name_en, t.name_ta, t.town from saved_temples s join temples t on t.id = s.temple_id
      where s.profile_id = $1 and t.status = 'published' order by s.created_at desc`,
    [user.id],
  );
}

export async function setTempleSaved(user: SessionUser, slug: string, saved: boolean): Promise<void> {
  const t = await q1<{ id: string }>(`select id from temples where slug = $1 and status = 'published' and verification_status = 'verified'`, [slug]);
  if (!t) throw new AppError("not_found", "Temple not found", 404);
  if (saved) await q(`insert into saved_temples (profile_id, temple_id) values ($1, $2) on conflict do nothing`, [user.id, t.id]);
  else await q(`delete from saved_temples where profile_id = $1 and temple_id = $2`, [user.id, t.id]);
}

export async function isTempleSaved(user: SessionUser, templeId: string): Promise<boolean> {
  return Boolean(await q1(`select 1 from saved_temples where profile_id = $1 and temple_id = $2`, [user.id, templeId]));
}

export async function savedItineraries(user: SessionUser) {
  return q<{ share_token: string; title: string; travel_date: string | null; created_at: Date }>(
    `select share_token, title, travel_date, created_at from itineraries where profile_id = $1 order by created_at desc limit 50`,
    [user.id],
  );
}

export const supportSchema = z.object({
  kind: z.enum(["general", "cancellation", "special_request", "invoice"]).default("general"),
  bookingReference: z.string().trim().max(20).optional().or(z.literal("").transform(() => undefined)),
  subject: z.string().trim().min(3).max(200),
  message: z.string().trim().min(5).max(3000),
});

export async function createSupportRequest(user: SessionUser, v: z.infer<typeof supportSchema>): Promise<string> {
  let bookingId: string | null = null;
  if (v.bookingReference) {
    const owned = (await accountBookings(user)).find((b) => b.reference === v.bookingReference!.toUpperCase());
    if (!owned) throw new AppError("not_found", "That booking is not linked to your account.", 404);
    bookingId = owned.id;
  }
  const row = await q1<{ id: string }>(`insert into support_requests (profile_id, booking_id, kind, subject, message) values ($1,$2,$3,$4,$5) returning id`, [
    user.id,
    bookingId,
    v.kind,
    v.subject,
    v.message,
  ]);
  return row!.id;
}

export async function supportRequests(user: SessionUser) {
  return q<{ id: string; subject: string; status: string; created_at: Date }>(`select id, subject, status, created_at from support_requests where profile_id = $1 order by created_at desc limit 20`, [user.id]);
}
