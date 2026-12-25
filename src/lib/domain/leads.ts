import type { BookingSource } from "./desk";

export const LEAD_STAGES = { new: "New lead", qualified: "Qualified", hot: "Hot", warm: "Warm", converted: "Converted", lost: "Lost" } as const;
export type LeadStage = keyof typeof LEAD_STAGES;
export const LEAD_SOURCES = { meta_form: "Meta form", whatsapp_ad: "WhatsApp ad", google_form: "Google form", google_call: "Google call", website: "Website", phone: "Phone", walk_in: "Walk-in", other: "Other" } as const;
export type LeadSource = keyof typeof LEAD_SOURCES;
export const LOST_REASONS = ["Price too high", "Dates not available", "No reply", "Booked elsewhere", "Just enquiring", "Other"] as const;
/** Which booking source an ad lead's booking is credited to. */
export const leadBookingSource = (s: LeadSource): BookingSource =>
  s === "meta_form" || s === "whatsapp_ad" ? "meta_ads" : s === "google_form" || s === "google_call" ? "google_ads" : s === "website" ? "website_enquiry" : s === "walk_in" ? "walk_in" : "phone";
/** New leads should hear back within this many minutes. */
export const REPLY_MINUTES = 15;
