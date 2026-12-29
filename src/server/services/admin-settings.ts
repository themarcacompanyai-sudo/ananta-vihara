/**
 * Validated editing of site_settings. Each key has its own schema so a typo can never
 * break the booking engine (e.g. an advance percentage of 300).
 */
import { questionSchema } from "@/lib/domain/trip";
import { costRatesSchema } from "@/lib/domain/journey";
import { waNumber } from "@/lib/domain/whatsapp";
import { z } from "zod";
import { q, q1 } from "../db";
import { AppError, notFound } from "../errors";
import { audit, type AuditActor } from "./audit";
import type { SettingKey } from "./settings";

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM (24-hour)");
const url = z.union([z.literal(""), z.string().trim().url().refine((u) => u.startsWith("https://"), "Use an https link")]);
const phone = z.string().trim().regex(/^\+?[0-9 ()-]{7,20}$/, "Enter a valid phone number");
const message = z.string().trim().min(5, "Write a message").max(1000);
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
      slabs: z.boolean().default(false),
      label: z.string().trim().min(2).max(20),
      gstin: z.preprocess((v) => (v === "" ? null : v), z.string().trim().toUpperCase().regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, "Not a valid GSTIN").nullable()),
    })
    .refine((t) => !t.enabled || ((t.slabs || t.percent > 0) && t.gstin), { message: "Tax needs a rate and a GSTIN before it can be enabled", path: ["enabled"] }),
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
  desk: z.object({
    booking_mode: z.enum(["both", "pay"]),
    hold_hours: z.number().int().min(1).max(48),
    id_delete_days: z.number().int().min(1).max(365),
    id_delete_days_imported: z.number().int().min(1).max(730),
  }),
  automations: z
    .object({
      welcome: z.object({ on: z.boolean(), whatsapp: z.boolean(), email: z.boolean(), text: message }),
      wifi: z.object({ on: z.boolean(), ssid: z.string().trim().max(64), pass: z.string().trim().max(64), text: message }),
      balance: z.object({ on: z.boolean(), text: message }),
      reminders: z.object({ on: z.boolean(), evening_before: z.boolean(), morning: z.boolean(), after: z.enum(["staff", "daily"]), text: message }),
      thanks: z.object({ on: z.boolean(), text: message }),
      checkout: z.object({ on: z.boolean(), review_link: url, text: message }),
    })
    .refine((a) => !a.wifi.on || a.wifi.ssid, { message: "Add the Wi-Fi name before switching this on", path: ["wifi", "ssid"] })
    .refine((a) => !a.checkout.on || a.checkout.review_link, { message: "Add your Google review link before switching this on", path: ["checkout", "review_link"] }),
  seo_engine: z.object({
    cadence: z.enum(["daily", "3_per_week", "2_per_week", "weekly"]),
    fact_check: z.boolean(),
    checks: z.partialRecord(z.enum(["gbp", "sitemap", "cwv", "reviews", "bing"]), z.enum(["ok", "mid", "no"])).optional(),
  }),
  planner_setup: z.object({
    sources: z.object({ inputs: z.boolean(), db: z.boolean(), web: z.boolean() }),
    style: z.enum(["road", "timeline", "table", "cards", "route"]),
    contacts: z.enum(["after", "always"]),
    questions: z.array(questionSchema).min(1).max(40).optional(),
    costs: costRatesSchema.optional(),
  }),
  ads: z.object({ capi: z.boolean(), offline: z.boolean() }),
  site_copy: z.object({ en: z.record(z.string(), z.string()).optional(), ta: z.record(z.string(), z.string()).optional() }),
  site_pictures: z.record(z.string().max(40), z.object({ url: z.string().max(600) })),
  whatsapp: z.object({ alerts: z.object({ on: z.boolean(), phones: z.array(z.string().trim().refine((p) => waNumber(p) !== null, "Enter a full mobile number")).max(5) }) })
    .refine((w) => !w.alerts.on || w.alerts.phones.length, { message: "Add a mobile number before switching alerts on", path: ["alerts", "phones"] }),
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
