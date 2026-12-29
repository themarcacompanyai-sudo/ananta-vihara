import { z } from "zod";

/**
 * Server environment. Every integration is optional at boot so the app can run
 * locally without credentials; each integration reports itself as
 * "not configured" instead of pretending to work.
 */
/**
 * The site's own address. On Vercel, a missing or left-over localhost address would put
 * "localhost" into the sitemap, search results and emailed links, so Vercel's own name for the site is
 * used instead: the custom domain once one is connected, otherwise the vercel.app address.
 */
export function siteAddress(vars: Record<string, string | undefined>): string | undefined {
  const given = vars.APP_URL?.trim();
  const host = vars.VERCEL_ENV === "production" ? vars.VERCEL_PROJECT_PRODUCTION_URL : vars.VERCEL_URL;
  if (!vars.VERCEL || !host) return given || undefined;
  return given && !/^https?:\/\/(localhost|127\.)/i.test(given) ? given : `https://${host}`;
}

/**
 * Which kind of site this is. A site hosted on Vercel is never a development copy: when APP_ENV is missing
 * or still says "development" there, the live site counts as production and any other deployment as staging.
 * Typed by hand in a dashboard, so capitals, spaces and quotes around the word are forgiven.
 */
export function siteStage(vars: Record<string, string | undefined>): string | undefined {
  const given = vars.APP_ENV?.replace(/["'\s]/g, "").toLowerCase() || undefined;
  if (!vars.VERCEL || (given && given !== "development")) return given;
  if (vars.VERCEL_ENV === "production") return "production";
  // A preview without a database of its own can only show the sample records.
  return vars.DATABASE_URL ? "staging" : given;
}

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_URL: z.string().url().default("http://localhost:3000"),
  APP_ENV: z.enum(["development", "staging", "production"]).default("development"),

  DATABASE_URL: z.string().optional(),
  PGLITE_DIR: z.string().default(".data/pglite"),

  AUTH_PROVIDER: z.enum(["supabase", "dev"]).default("supabase"),
  SESSION_SECRET: z.string().min(32).optional(),
  NEXT_PUBLIC_SUPABASE_URL: z.string().url().optional(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
  SUPABASE_STORAGE_BUCKET: z.string().default("media"),

  RAZORPAY_KEY_ID: z.string().optional(),
  RAZORPAY_KEY_SECRET: z.string().optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional(),

  ANTHROPIC_API_KEY: z.string().optional(),
  AI_MODEL: z.string().default("claude-opus-5-5"),
  /** Google Gemini, for the AI Blog Studio. Server-side only: never prefix with NEXT_PUBLIC_. */
  GEMINI_API_KEY: z.string().optional(),
  /** Any Gemini model id; the alias follows Google's current Flash model. */
  GEMINI_MODEL: z.string().trim().default("gemini-flash-latest"),
  GEMINI_FALLBACK_MODEL: z.string().trim().default("gemini-flash-lite-latest"),

  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().default("Ananta Vihara <bookings@anantavihara.com>"),

  WHATSAPP_PHONE_NUMBER_ID: z.string().trim().optional(),
  /** "Messaging account ID" or "WhatsApp Business Account ID" in Meta. */
  WHATSAPP_BUSINESS_ACCOUNT_ID: z.string().trim().optional(),
  WHATSAPP_ACCESS_TOKEN: z.string().trim().optional(),
  WHATSAPP_APP_SECRET: z.string().trim().optional(),
  WHATSAPP_WEBHOOK_VERIFY_TOKEN: z.string().trim().optional(),
  /** Only for templates made by hand in Meta. JSON: message kind -> approved name, with its variables numbered in the order of our text. */
  WHATSAPP_TEMPLATES: z.string().optional(),

  MAPS_PROVIDER: z.enum(["none", "google", "mapbox"]).default("none"),
  GOOGLE_MAPS_SERVER_KEY: z.string().optional(),
  /** Browser key for the home page's satellite map. Public by nature: restrict it to the site's addresses in Google Cloud. */
  NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY: z.string().optional(),
  /** Browser key for sharp satellite pictures on both maps. Public by nature: limit it to the site's addresses in ArcGIS. */
  NEXT_PUBLIC_ARCGIS_API_KEY: z.string().optional(),
  MAPBOX_ACCESS_TOKEN: z.string().optional(),
  /** Road routing for the animated journey, for places not measured in advance. Your own OSRM server, or empty to switch it off. */
  OSRM_URL: z.string().trim().default("https://router.project-osrm.org"),
  /** OSRM's rules ask for a name that identifies the application. */
  OSRM_USER_AGENT: z.string().trim().default("pilgrimage-journey-planner/1.0"),

  // Meta Ads: spend and campaigns (System User token with ads_read), and Instant Form leads (webhook).
  META_AD_ACCOUNT_ID: z.string().trim().optional(),
  META_ACCESS_TOKEN: z.string().trim().optional(),
  META_APP_SECRET: z.string().trim().optional(),
  META_WEBHOOK_VERIFY_TOKEN: z.string().trim().optional(),
  META_PIXEL_ID: z.string().trim().optional(),
  // Google Ads: spend and search terms (Google Ads API), and lead forms (webhook key).
  GOOGLE_ADS_DEVELOPER_TOKEN: z.string().trim().optional(),
  GOOGLE_ADS_CUSTOMER_ID: z.string().trim().optional(),
  GOOGLE_ADS_LOGIN_CUSTOMER_ID: z.string().trim().optional(),
  GOOGLE_OAUTH_CLIENT_ID: z.string().trim().optional(),
  GOOGLE_OAUTH_CLIENT_SECRET: z.string().trim().optional(),
  GOOGLE_OAUTH_REFRESH_TOKEN: z.string().trim().optional(),
  GOOGLE_LEADS_WEBHOOK_KEY: z.string().trim().optional(),
  GOOGLE_ADS_CONVERSION_ACTION_ID: z.string().trim().optional(),
  // Search Console: real queries and rankings. The property, e.g. sc-domain:anantavihara.com
  SEARCH_CONSOLE_SITE: z.string().trim().optional(),
  CRON_SECRET: z.string().optional(),
  SENTRY_DSN: z.string().optional(),
});

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

export function env(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse({ ...process.env, APP_URL: siteAddress(process.env), APP_ENV: siteStage(process.env) });
  if (!parsed.success) {
    throw new Error(`Invalid environment: ${parsed.error.issues.map((i) => i.path.join(".") + " " + i.message).join("; ")}`);
  }
  const e = parsed.data;
  if (e.NODE_ENV === "production" && e.APP_ENV !== "development") {
    if (e.AUTH_PROVIDER === "dev") throw new Error("AUTH_PROVIDER=dev is not allowed outside development.");
    if (!e.DATABASE_URL) throw new Error("DATABASE_URL is required in staging/production.");
  }
  cached = e;
  return e;
}

export const integrations = {
  razorpay: () => Boolean(env().RAZORPAY_KEY_ID && env().RAZORPAY_KEY_SECRET),
  razorpayWebhook: () => Boolean(env().RAZORPAY_WEBHOOK_SECRET),
  ai: () => Boolean(env().ANTHROPIC_API_KEY),
  gemini: () => Boolean(env().GEMINI_API_KEY),
  googleMap: () => Boolean(process.env.NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY),
  arcgisMap: () => Boolean(process.env.NEXT_PUBLIC_ARCGIS_API_KEY?.trim()),
  email: () => Boolean(env().RESEND_API_KEY),
  whatsapp: () => Boolean(env().WHATSAPP_PHONE_NUMBER_ID && env().WHATSAPP_ACCESS_TOKEN),
  whatsappTemplates: (): boolean => integrations.whatsapp() && Boolean(env().WHATSAPP_BUSINESS_ACCOUNT_ID),
  whatsappWebhook: (): boolean => integrations.whatsapp() && Boolean(whatsappAppSecret() && whatsappVerifyToken()),
  routing: () =>
    (env().MAPS_PROVIDER === "google" && Boolean(env().GOOGLE_MAPS_SERVER_KEY)) ||
    (env().MAPS_PROVIDER === "mapbox" && Boolean(env().MAPBOX_ACCESS_TOKEN)),
  supabaseAuth: () => Boolean(env().NEXT_PUBLIC_SUPABASE_URL && env().NEXT_PUBLIC_SUPABASE_ANON_KEY),
  metaAds: () => Boolean(env().META_AD_ACCOUNT_ID && env().META_ACCESS_TOKEN),
  metaLeads: () => Boolean(env().META_ACCESS_TOKEN && env().META_APP_SECRET && env().META_WEBHOOK_VERIFY_TOKEN),
  googleOauth: (): boolean => Boolean(env().GOOGLE_OAUTH_CLIENT_ID && env().GOOGLE_OAUTH_CLIENT_SECRET && env().GOOGLE_OAUTH_REFRESH_TOKEN),
  googleAds: (): boolean => Boolean(env().GOOGLE_ADS_DEVELOPER_TOKEN && env().GOOGLE_ADS_CUSTOMER_ID) && integrations.googleOauth(),
  googleLeads: () => Boolean(env().GOOGLE_LEADS_WEBHOOK_KEY),
  metaReports: () => Boolean(env().META_PIXEL_ID && env().META_ACCESS_TOKEN),
  googleReports: (): boolean => Boolean(env().GOOGLE_ADS_CONVERSION_ACTION_ID && env().GOOGLE_ADS_CUSTOMER_ID) && integrations.googleOauth(),
  searchConsole: (): boolean => Boolean(env().SEARCH_CONSOLE_SITE) && integrations.googleOauth(),
  storage: () => Boolean(env().NEXT_PUBLIC_SUPABASE_URL && env().SUPABASE_SERVICE_ROLE_KEY),
};

/** WhatsApp may live in the same Meta app as lead ads, or in its own. */
export const whatsappAppSecret = () => env().WHATSAPP_APP_SECRET || env().META_APP_SECRET;
export const whatsappVerifyToken = () => env().WHATSAPP_WEBHOOK_VERIFY_TOKEN || env().META_WEBHOOK_VERIFY_TOKEN;

export function sessionSecret(): string {
  const s = env().SESSION_SECRET;
  if (s) return s;
  if (env().NODE_ENV === "production") throw new Error("SESSION_SECRET is required in production.");
  return "dev-only-insecure-session-secret-change-me-0000";
}
