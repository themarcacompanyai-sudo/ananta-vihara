import "server-only";
import { z } from "zod";
import { env, integrations } from "../env";
import { AppError } from "../errors";
import { getSettings, type Settings, type SettingKey } from "../services/settings";
import { SETTING_SCHEMAS, updateSetting } from "../services/admin-settings";
import type { AuditActor } from "../services/audit";
import { action } from "./action";

export interface Integration {
  name: string;
  logo: string;
  text: string;
  tint: string;
  button: string;
  on: boolean;
  status: string;
  steps: string[];
  vars: string[];
}

function integrationList(s: Settings): Integration[] {
  const app = env().APP_URL;
  const item = (name: string, logo: string, text: string, tint: string, button: string, on: boolean, steps: string[], vars: string[], status = on ? "Connected" : "Not connected"): Integration => ({ name, logo, text, tint, button, on, steps, vars, status });
  return [
    item("Razorpay", "R", "Online payments, payment links, refunds, webhooks", "--saffron-s", "Connect", integrations.razorpay(), [
      "In the Razorpay dashboard open Account & Settings → API keys and generate a live key.",
      `Open Webhooks, add ${app}/api/v1/webhooks/razorpay, choose payment.captured, payment.failed and refund.processed, and set a secret.`,
    ], ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET"], integrations.razorpay() && !integrations.razorpayWebhook() ? "Webhook missing" : undefined),
    item("WhatsApp Business API", "WA", "Confirmations, Wi-Fi, payment links and reminders (approved templates)", "--green-s", "Connect", integrations.whatsapp(), [
      "Open WhatsApp in the menu, under Messages. It lists each value, where to find it in Meta, and what is still missing.",
      `Webhook address for Meta: ${app}/api/v1/webhooks/whatsapp, with the fields messages and message_template_status_update.`,
      "Use a phone number that isn't in the normal WhatsApp app. Then send the messages to Meta for approval from the same page.",
    ], ["WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_BUSINESS_ACCOUNT_ID", "WHATSAPP_ACCESS_TOKEN", "WHATSAPP_APP_SECRET", "WHATSAPP_WEBHOOK_VERIFY_TOKEN"], integrations.whatsapp() && !integrations.whatsappWebhook() ? "Sending only" : undefined),
    item("Meta Ads", "M", "Ad spend, campaigns and lead-form leads", "--blue-s", "Connect", integrations.metaAds(), [
      "In Meta Business settings create a System User with access to the ad account and page. Generate a token with ads_read, leads_retrieval and pages_manage_metadata.",
      `For leads, create a Meta app with Webhooks → Page → leadgen, callback address ${app}/api/v1/webhooks/meta, and a verify token you make up.`,
      "To report bookings back, add the ID of your Meta pixel (dataset) and give the system user access to it.",
    ], ["META_AD_ACCOUNT_ID", "META_ACCESS_TOKEN", "META_APP_SECRET", "META_WEBHOOK_VERIFY_TOKEN", "META_PIXEL_ID"], integrations.metaAds() && !integrations.metaLeads() ? "Spend only" : undefined),
    item("Google Ads", "G", "Spend, search terms and lead forms", "--sandal", "Connect", integrations.googleAds(), [
      "Apply for a developer token in your Google Ads manager account (Tools → API Center).",
      "In Google Cloud create an OAuth client and authorise it once with the adwords, datamanager and webmasters.readonly scopes to get a refresh token.",
      `For lead forms, set the webhook address on the form to ${app}/api/v1/webhooks/google-leads with a key you make up.`,
      "To report bookings back, turn on the Data Manager API in Google Cloud and create a conversion action of the type “Import from clicks”.",
    ], ["GOOGLE_ADS_DEVELOPER_TOKEN", "GOOGLE_ADS_CUSTOMER_ID", "GOOGLE_ADS_LOGIN_CUSTOMER_ID", "GOOGLE_OAUTH_CLIENT_ID", "GOOGLE_OAUTH_CLIENT_SECRET", "GOOGLE_OAUTH_REFRESH_TOKEN", "GOOGLE_LEADS_WEBHOOK_KEY", "GOOGLE_ADS_CONVERSION_ACTION_ID"]),
    item("Google Gemini API", "AI", "Blog drafts and journey plans", "--lotus", "Add API key", integrations.gemini(), ["Create a key at aistudio.google.com. Turn on billing there if you want research with Google Search."], ["GEMINI_API_KEY"]),
    item("Satellite pictures (Esri)", "ES", "Sharp satellite pictures on the home page map and the journey planner", "--mist", "Add API key", integrations.arcgisMap(), [
      "Make a free account at location.arcgis.com and leave pay-as-you-go off. The free plan covers 2 million map pictures a month.",
      "Open My portal → Content → My content → New item → Developer credentials → API key credentials, and choose Public application.",
      "Under Privileges tick only Basemaps. Choose an expiry date; the longest is one year.",
      `Limit the key to the site's address (referrer) ${app}, and any other address of the site. Then generate the key and copy it: it is shown once.`,
      "Add the key in Vercel, then redeploy. Until then, and if the key expires, the maps show their built-in pictures.",
    ], ["NEXT_PUBLIC_ARCGIS_API_KEY"]),
    item("Google Maps", "GM", "Optional: Google's picture on the home page map instead of Esri's", "--mist", "Add API key", integrations.googleMap(), [
      "In console.cloud.google.com make a project, turn on billing and enable the Maps JavaScript API.",
      `Create an API key. Under Application restrictions choose Websites and add ${app}/* and any other address of the site. Under API restrictions allow only the Maps JavaScript API.`,
      "Set a budget alert under Billing, so you hear about any charge early.",
      "Add the key in Vercel, then redeploy. Until then the map shows its built-in satellite picture.",
    ], ["NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY"]),
    item("Google Search Console", "SC", "Real search queries, rankings, indexing", "--green-s", "Verify site", integrations.searchConsole(), [
      "At search.google.com/search-console add your domain and verify it.",
      `Submit the sitemap: ${app}/sitemap.xml.`,
      "Use the same Google sign-in as Google Ads (OAuth client and refresh token), with the webmasters.readonly scope.",
    ], ["SEARCH_CONSOLE_SITE", "GOOGLE_OAUTH_CLIENT_ID", "GOOGLE_OAUTH_CLIENT_SECRET", "GOOGLE_OAUTH_REFRESH_TOKEN"]),
    item("Google Analytics 4", "GA", "Page views, channels, booking funnel events", "--mist", "Details", true, ["The website already records page views, visitor channels and booking steps itself, without cookies. Business analytics uses those numbers, so Google Analytics isn't needed."], [], "Built in"),
    item("Cloudflare", "CF", "AI crawler logs for the crawl report", "--sandal", "Details", true, ["Visits by AI crawlers such as GPTBot, ClaudeBot and PerplexityBot are recorded by the website itself, so Cloudflare isn't needed for the report."], [], "Built in"),
    item("Google Business Profile", "GBP", "Reviews and listing consistency for local SEO", "--lotus", "Details", Boolean(s.property.google_maps_url), [
      "Keep the name, address and phone number in your Google Business Profile the same as on this page.",
      "Google gives review access through its API only to approved partners, so reviews are added under More tools → Reviews.",
      "Add your Google Maps link under Advanced settings → Property.",
    ], [], s.property.google_maps_url ? "Linked" : "Not linked"),
  ];
}

export async function settingsBoard() {
  const s = await getSettings();
  return {
    form: {
      bookingMode: s.desk.booking_mode, advance: s.payment.advance_percent, holdHours: s.desk.hold_hours, idDays: s.desk.id_delete_days, idDaysImported: s.desk.id_delete_days_imported,
      checkIn: s.booking.check_in_time, checkOut: s.booking.check_out_time, cancellation: s.cancellation.summary_en,
      gst: s.tax.enabled, gstin: s.tax.gstin ?? "", whatsapp: s.contact.whatsapp, phone: s.contact.phones[0] ?? "", email: s.contact.bookings_email, address: s.property.address_line,
    },
    place: `${s.property.locality}, ${s.property.region} ${s.property.postal_code}`,
    integrations: integrationList(s),
  };
}
export type SettingsForm = Awaited<ReturnType<typeof settingsBoard>>["form"];

const digits = (p: string) => p.replace(/\D/g, "");

/** Checks every group first, so a mistake in one field never leaves the page half saved. */
export async function saveAll(next: Partial<Record<SettingKey, unknown>>, actor: AuditActor) {
  const now = await getSettings();
  const changed = (Object.entries(next) as [SettingKey, unknown][]).filter(([k, v]) => JSON.stringify(now[k]) !== JSON.stringify(v));
  for (const [k, v] of changed) {
    const r = SETTING_SCHEMAS[k].safeParse(v);
    if (!r.success) throw new AppError("validation_error", r.error.issues[0]?.message ?? "Check the settings", 422);
  }
  for (const [k, v] of changed) await updateSetting(k, v, actor, { production: env().APP_ENV === "production" });
  return { changed: changed.length };
}

export const settingsActions = {
  "settings.save": action("settings.manage", z.object({
    bookingMode: z.enum(["both", "pay"]), advance: z.number().int().min(1, "The advance must be at least 1%").max(100), holdHours: z.number().int().min(1).max(48), idDays: z.number().int(), idDaysImported: z.number().int(),
    checkIn: z.string(), checkOut: z.string(), cancellation: z.string().trim(), gst: z.boolean(), gstin: z.string().trim(), whatsapp: z.string().trim(), phone: z.string().trim(), email: z.string().trim(), address: z.string().trim(),
  }), async (i, { actor }) => {
    const s = await getSettings();
    const wa = digits(i.whatsapp);
    return saveAll({
      desk: { ...s.desk, booking_mode: i.bookingMode, hold_hours: i.holdHours, id_delete_days: i.idDays, id_delete_days_imported: i.idDaysImported },
      payment: { ...s.payment, advance_percent: i.advance },
      booking: { ...s.booking, check_in_time: i.checkIn, check_out_time: i.checkOut },
      cancellation: { ...s.cancellation, summary_en: i.cancellation },
      // GST follows the night's rate, so the flat percentage is only a fallback.
      tax: { ...s.tax, enabled: i.gst, slabs: i.gst ? true : (s.tax.slabs ?? false), gstin: i.gstin || null },
      contact: { ...s.contact, whatsapp: i.whatsapp, whatsapp_url: i.whatsapp === s.contact.whatsapp ? s.contact.whatsapp_url : wa ? `https://wa.me/${wa.length === 10 ? `91${wa}` : wa}` : "", phones: [i.phone, ...s.contact.phones.slice(1)], bookings_email: i.email },
      property: { ...s.property, address_line: i.address },
    }, actor);
  }),
  "automations.save": action("automations.manage", z.unknown(), (i, { actor }) => saveAll({ automations: i }, actor)),
};
