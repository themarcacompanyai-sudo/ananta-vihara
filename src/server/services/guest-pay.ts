import "server-only";
import { z } from "zod";
import { db, q1 } from "../db";
import { AppError } from "../errors";
import { integrations } from "../env";
import { todayIST } from "@/lib/dates";
import { SYSTEM_ACTOR, audit } from "./audit";
import { getBookingDetails, getBookingForGuest, upsertGuest, type BookingDetails } from "./bookings";
import { balanceOf } from "./guest-messages";
import { ID_TYPES, saveIdProof } from "./id-proofs";

/** What the guest's /pay page is for right now. */
export type PayState = "advance" | "balance" | "confirmed" | "expired" | "closed";

export interface PayView {
  booking: BookingDetails;
  state: PayState;
  amount: number;
  hasId: boolean;
}

export async function payView(reference: string, token: string): Promise<PayView> {
  const row = await getBookingForGuest(reference, token);
  const b = (await getBookingDetails(row.id))!;
  const link = await q1<{ purpose: string; amount_paise: number }>(
    `select purpose, amount_paise from payment_links where booking_id = $1 and status = 'open' and (expires_at is null or expires_at > now())`,
    [b.id],
  );
  const doc = await q1(`select 1 from id_documents where booking_id = $1 and deleted_at is null limit 1`, [b.id]);
  const live = b.status === "pending_payment" && (!b.hold_expires_at || new Date(b.hold_expires_at) > new Date());
  const settled = ["confirmed", "checked_in", "checked_out"].includes(b.status);
  const state: PayState = live
    ? "advance"
    : settled
      ? link && balanceOf(b) > 0 ? "balance" : "confirmed"
      : b.status === "pending_payment" || b.status === "expired" ? "expired" : "closed";
  return { booking: b, state, amount: link?.amount_paise ?? (live ? b.amount_due_now_paise : 0), hasId: Boolean(doc) };
}

const detailsSchema = z.object({
  name: z.string().trim().min(2, "Please enter your full name").max(120),
  phone: z.string().trim().max(24).refine((v) => v.replace(/\D/g, "").length >= 10, "Please enter a 10-digit mobile number"),
  email: z.string().trim().toLowerCase().email("Please enter a valid email").max(200).or(z.literal("")),
  city: z.string().trim().max(80),
  purpose: z.string().trim().max(80),
  idType: z.enum(ID_TYPES).catch("Other"),
  consent: z.literal("yes", { message: "Please agree to the use of your ID for check-in" }),
});

/** The guest completes their details and sends an ID before paying the advance. */
export async function saveGuestDetails(reference: string, form: FormData): Promise<void> {
  const view = await payView(reference, String(form.get("k") ?? ""));
  if (view.state !== "advance") throw new AppError("not_open", "This booking link is no longer open.", 409);
  const parsed = detailsSchema.safeParse(Object.fromEntries(["name", "phone", "email", "city", "purpose", "idType", "consent"].map((k) => [k, String(form.get(k) ?? "")])));
  if (!parsed.success) throw new AppError("validation_error", parsed.error.issues[0].message, 422);
  const d = parsed.data;
  const file = form.get("file");
  const hasFile = file instanceof File && file.size > 0;
  if (!hasFile && !view.hasId && integrations.storage()) throw new AppError("id_needed", "Please add a photo or PDF of your ID.", 422);
  const b = view.booking;
  await (await db()).transaction(async (tx) => {
    const guestId = await upsertGuest(tx, { fullName: d.name, email: d.email || null, phone: d.phone, city: d.city, preferredLanguage: b.guest_language === "ta" ? "ta" : "en" }, b.guest_id);
    await tx.query(`update bookings set guest_id = $2, purpose = $3, policies_accepted_at = coalesce(policies_accepted_at, now()) where id = $1`, [b.id, guestId, d.purpose || b.purpose]);
    await tx.query(`update booking_guests set full_name = $2 where booking_id = $1 and full_name = $3`, [b.id, d.name, b.guest_name]);
    await audit({ ...SYSTEM_ACTOR, email: "guest" }, "booking.guest_details", "booking", b.id, { after: { on: todayIST() } }, tx);
  });
  if (hasFile) await saveIdProof(b.id, file, d.idType, "guest", { ...SYSTEM_ACTOR, email: "guest" });
}
