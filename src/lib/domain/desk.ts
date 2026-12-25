import type { BookingStatus } from "./booking-status";

/** Front-desk rules shared by the server and the console's forms. All money is in paise. */

export const DESK_STATUS: Record<BookingStatus, string> = {
  requested: "Enquiry",
  pending_payment: "Pending payment",
  confirmed: "Confirmed",
  checked_in: "Checked in",
  checked_out: "Completed",
  cancelled: "Cancelled",
  expired: "Expired",
  no_show: "No show",
};

export const BOOKING_SOURCES = ["website", "website_enquiry", "link", "whatsapp", "phone", "walk_in", "meta_ads", "google_ads", "ota", "admin", "import"] as const;
export type BookingSource = (typeof BOOKING_SOURCES)[number];

export const SOURCE_LABEL: Record<BookingSource, string> = {
  website: "Website (paid)",
  website_enquiry: "Website enquiry",
  link: "Manual link",
  whatsapp: "WhatsApp",
  phone: "Phone",
  walk_in: "Walk-in",
  meta_ads: "Meta Ads lead",
  google_ads: "Google Ads lead",
  ota: "Booking site",
  admin: "Added by staff",
  import: "Imported",
};

export const PURPOSES = ["Nava Tirupati yatra", "Nava Kailayam yatra", "Temple festival", "Family trip", "Tiruchendur visit"] as const;

export const MANUAL_METHODS = { upi_manual: "UPI", cash: "Cash", card_terminal: "Card machine", bank_transfer: "Bank transfer" } as const;
export type ManualMethod = keyof typeof MANUAL_METHODS;

export type AdvanceMode = "pct" | "amt";

/** A percentage above 100 can only mean rupees, so it is read as a fixed amount. */
export function normalizeAdvance(mode: AdvanceMode, value: number): { mode: AdvanceMode; value: number } {
  const v = Math.max(0, Math.round(value) || 0);
  return mode === "pct" && v > 100 ? { mode: "amt", value: v } : { mode, value: v };
}

/** What the guest pays up front, to the rupee and never more than the total. `value` is a percentage or whole rupees. */
export function advanceAmount(totalPaise: number, mode: AdvanceMode, value: number): number {
  const a = normalizeAdvance(mode, value);
  const paise = a.mode === "amt" ? a.value * 100 : Math.ceil((totalPaise * a.value) / 100 / 100) * 100;
  return Math.min(paise, totalPaise);
}

export const advanceLabel = (mode: AdvanceMode, value: number) => (normalizeAdvance(mode, value).mode === "amt" ? "fixed amount" : `${value}%`);

/** Replaces {name}-style words. A word with no value is left out rather than sent as "{name}". */
export function fillTemplate(text: string, vars: Record<string, string>): string {
  return text.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? "").replace(/[ \t]+([.,!?])/g, "$1").trim();
}

export const phoneKey = (phone: string | null | undefined): string => (phone ?? "").replace(/\D/g, "").slice(-10);

/** "+91 98••••••10": enough to recognise a number without showing it. */
export function maskPhone(phone: string | null | undefined): string {
  const k = phoneKey(phone);
  return k.length < 6 ? "—" : `${k.slice(0, 2)}•••••${k.slice(-3)}`;
}

export function whatsappLink(phone: string | null | undefined, text = ""): string | null {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (digits.length < 10) return null;
  const full = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${full}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}

/** GST on room tariffs by the night's rate: up to ₹1,000 none, up to ₹7,500 5%, above that 18%. */
export const gstPercent = (nightPaise: number): number => (nightPaise <= 100_000 ? 0 : nightPaise <= 750_000 ? 5 : 18);
