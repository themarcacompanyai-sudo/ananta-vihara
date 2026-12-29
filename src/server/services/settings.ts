import { q } from "../db";
import type { PaymentMode, PricingSettings, CancellationTerms } from "@/lib/domain/pricing";

export interface Settings {
  property: {
    name: string;
    tagline_en: string;
    address_line: string;
    locality: string;
    region: string;
    postal_code: string;
    country: string;
    latitude: number | null;
    longitude: number | null;
    coordinates_verified: boolean;
    google_maps_url: string;
    google_place_id: string;
  };
  contact: { phones: string[]; whatsapp: string; whatsapp_url: string; email: string; bookings_email: string };
  social: Record<string, string>;
  booking: { check_in_time: string; check_out_time: string; hold_minutes: number; max_nights: number; max_advance_days: number; min_lead_hours: number };
  payment: { mode: PaymentMode; advance_percent: number; currency: string };
  tax: { enabled: boolean; percent: number; label: string; gstin: string | null; slabs?: boolean };
  cancellation: { free_cancellation_hours: number; refund_percent_within_window: number; summary_en: string; summary_ta: string };
  features: { ai_concierge: boolean; journey_planner: boolean; whatsapp_notifications: boolean; guest_accounts: boolean; show_demo_content: boolean };
  house_rules: { items_en: string[]; items_ta: string[] };
  invoice: { prefix: string; legal_name: string; footer_note: string };
  desk: { booking_mode: "both" | "pay"; hold_hours: number; id_delete_days: number; id_delete_days_imported: number };
  automations: Automations;
  seo_engine: { cadence: "daily" | "3_per_week" | "2_per_week" | "weekly"; fact_check: boolean; checks?: Partial<Record<"gbp" | "sitemap" | "cwv" | "reviews" | "bing", "ok" | "mid" | "no">> };
  planner_setup: { sources: { inputs: boolean; db: boolean; web: boolean }; style: "road" | "timeline" | "table" | "cards" | "route"; contacts: "after" | "always"; questions?: unknown[]; costs?: import("@/lib/domain/journey").CostRates };
  ads: { capi: boolean; offline: boolean };
  site_copy: import("@/lib/site-copy").CopyOverrides;
  /** Missing until migration 0015 has run. */
  site_pictures?: import("@/components/av/media").SitePictures;
  /** Missing until migration 0016 has run. */
  whatsapp?: { alerts: { on: boolean; phones: string[] } };
}

export interface Automations {
  welcome: { on: boolean; whatsapp: boolean; email: boolean; text: string };
  wifi: { on: boolean; ssid: string; pass: string; text: string };
  balance: { on: boolean; text: string };
  reminders: { on: boolean; evening_before: boolean; morning: boolean; after: "staff" | "daily"; text: string };
  thanks: { on: boolean; text: string };
  checkout: { on: boolean; review_link: string; text: string };
}

export type SettingKey = keyof Settings;

export async function getSettings(): Promise<Settings> {
  const rows = await q<{ key: string; value: unknown }>("select key, value from site_settings");
  const out: Record<string, unknown> = {};
  for (const r of rows) out[r.key] = r.value;
  return out as unknown as Settings;
}

export function pricingSettings(s: Settings): PricingSettings {
  return {
    paymentMode: s.payment.mode,
    advancePercent: s.payment.advance_percent,
    taxEnabled: s.tax.enabled,
    taxPercent: s.tax.percent,
    taxLabel: s.tax.label,
    taxSlabs: s.tax.slabs ?? false,
  };
}

export function cancellationTerms(s: Settings): CancellationTerms {
  return {
    free_cancellation_hours: s.cancellation.free_cancellation_hours,
    refund_percent_within_window: s.cancellation.refund_percent_within_window,
    check_in_time: s.booking.check_in_time,
  };
}
