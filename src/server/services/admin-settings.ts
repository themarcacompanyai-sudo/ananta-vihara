/**
 * Validated editing of site_settings. Each key has its own schema so a typo can never
 * break the booking engine (e.g. an advance percentage of 300).
 */
import { z } from "zod";
import { q, q1 } from "../db";
import { AppError, notFound } from "../errors";
import { audit, type AuditActor } from "./audit";
import type { SettingKey } from "./settings";

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM (24-hour)");
const url = z.union([z.literal(""), z.string().trim().url().refine((u) => u.startsWith("https://"), "Use an https link")]);
const phone = z.string().trim().regex(/^\+?[0-9 ()-]{7,20}$/, "Enter a valid phone number");
const lines = z.array(z.string().trim().min(1).max(300)).max(30);

export const SETTING_SCHEMAS = {
  property: z
    .object({
      name: z.string().trim().min(2).max(80),
      tagline_en: z.string().trim().max(120),
      address_line: z.string().trim().min(5).max(200),
      locality: z.string().trim().min(2).max(80),
      region: z.string().trim().min(2).max(80),
      postal_code: z.string().trim().regex(/^\d{6}$/, "Six-digit PIN code"),
      country: z.string().trim().length(2),
      latitude: z.number().min(-90).max(90).nullable(),
      longitude: z.number().min(-180).max(180).nullable(),
      coordinates_verified: z.boolean(),
      google_maps_url: url,
      google_place_id: z.string().trim().max(200),
    })
    .refine((p) => !p.coordinates_verified || (p.latitude != null && p.longitude != null), {
      message: "Enter both coordinates before marking them verified",
      path: ["coordinates_verified"],
    }),
  contact: z.object({
    phones: z.array(phone).min(1).max(4),
    whatsapp: z.union([z.literal(""), phone]),
    whatsapp_url: url,
    email: z.string().trim().email(),
    bookings_email: z.string().trim().email(),
  }),
  // Empty fields are dropped so the site never renders a blank social link.
  social: z.preprocess(
    (v) => (v && typeof v === "object" ? Object.fromEntries(Object.entries(v).filter(([, u]) => u !== "")) : v),
    z.partialRecord(z.enum(["facebook", "instagram", "youtube", "x", "tripadvisor", "google"]), url),
  ),
  booking: z.object({
    check_in_time: time,
    check_out_time: time,
    hold_minutes: z.number().int().min(5).max(60),
    max_nights: z.number().int().min(1).max(90),
    max_advance_days: z.number().int().min(7).max(730),
    min_lead_hours: z.number().int().min(0).max(168),
  }),
  payment: z.object({
    mode: z.enum(["online_advance", "online_full", "pay_at_property", "manual"]),
    advance_percent: z.number().int().min(1).max(100),
    currency: z.literal("INR"),
  }),
  tax: z
    .object({
      enabled: z.boolean(),
      percent: z.number().min(0).max(28),
      label: z.string().trim().min(2).max(20),
      gstin: z.preprocess((v) => (v === "" ? null : v), z.string().trim().toUpperCase().regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, "Not a valid GSTIN").nullable()),
    })
    .refine((t) => !t.enabled || (t.percent > 0 && t.gstin), { message: "Tax needs a rate and a GSTIN before it can be enabled", path: ["enabled"] }),
  cancellation: z.object({
    free_cancellation_hours: z.number().int().min(0).max(720),
    refund_percent_within_window: z.number().int().min(0).max(100),
    summary_en: z.string().trim().min(10).max(1000),
    summary_ta: z.string().trim().max(1500),
  }),
  features: z.object({
    ai_concierge: z.boolean(),
    journey_planner: z.boolean(),
    whatsapp_notifications: z.boolean(),
    guest_accounts: z.boolean(),
    show_demo_content: z.boolean().default(false),
  }),
  house_rules: z.object({ items_en: lines, items_ta: lines }),
  invoice: z.object({
    prefix: z.string().trim().regex(/^[A-Z]{2,6}$/, "2–6 capital letters"),
    legal_name: z.string().trim().min(2).max(120),
    footer_note: z.string().trim().max(300),
  }),
} satisfies Record<SettingKey, z.ZodType>;

export async function listSettingRows() {
  return q<{ key: SettingKey; value: Record<string, unknown>; description: string; updated_at: Date; updated_by_email: string | null }>(
    `select s.key, s.value, s.description, s.updated_at, p.email as updated_by_email from site_settings s left join profiles p on p.id = s.updated_by order by s.key`,
  );
}

export async function updateSetting(key: string, value: unknown, actor: AuditActor, opts: { production: boolean }) {
  if (!(key in SETTING_SCHEMAS)) throw notFound("Setting");
  const schema = SETTING_SCHEMAS[key as SettingKey];
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new AppError("validation_error", parsed.error.issues[0]?.message ?? "Invalid setting", 422, parsed.error.issues);
  if (key === "features" && opts.production && (parsed.data as { show_demo_content: boolean }).show_demo_content) {
    throw new AppError("demo_in_production", "Demo content cannot be shown in production.", 409);
  }
  const before = await q1<{ value: unknown }>(`select value from site_settings where key = $1`, [key]);
  if (!before) throw notFound("Setting");
  await q(`update site_settings set value = $2::jsonb, updated_by = $3, updated_at = now() where key = $1`, [key, JSON.stringify(parsed.data), actor.id]);
  await audit(actor, "settings.updated", "site_setting", key, { before: before.value, after: parsed.data });
}
