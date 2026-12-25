import "server-only";
import { env, integrations } from "../env";
import { AppError } from "../errors";

let cached: { token: string; until: number } | null = null;

/** Exchanges the owner's refresh token for a short-lived access token (Search Console and Google Ads). */
export async function googleToken(): Promise<string> {
  if (!integrations.googleOauth()) throw new AppError("unconfigured", "Google isn't connected yet. See Settings → Integrations.", 503);
  if (cached && cached.until > Date.now()) return cached.token;
  const e = env();
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: e.GOOGLE_OAUTH_CLIENT_ID!, client_secret: e.GOOGLE_OAUTH_CLIENT_SECRET!, refresh_token: e.GOOGLE_OAUTH_REFRESH_TOKEN!, grant_type: "refresh_token" }),
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  });
  const j = (await r.json().catch(() => ({}))) as { access_token?: string; expires_in?: number };
  if (!r.ok || !j.access_token) throw new AppError("google_auth", "Google refused the sign-in. Create a new refresh token and update GOOGLE_OAUTH_REFRESH_TOKEN in Vercel.", 502);
  cached = { token: j.access_token, until: Date.now() + Math.max(60, (j.expires_in ?? 3600) - 120) * 1000 };
  return j.access_token;
}

export interface SearchRow { query: string; clicks: number; impressions: number; position: number }

/** What people searched on Google before seeing the site, from Search Console. */
export async function searchQueries(from: string, to: string, limit = 1000): Promise<SearchRow[]> {
  const site = encodeURIComponent(env().SEARCH_CONSOLE_SITE!);
  const r = await fetch(`https://www.googleapis.com/webmasters/v3/sites/${site}/searchAnalytics/query`, {
    method: "POST",
    headers: { authorization: `Bearer ${await googleToken()}`, "content-type": "application/json" },
    body: JSON.stringify({ startDate: from, endDate: to, dimensions: ["query"], rowLimit: limit }),
    signal: AbortSignal.timeout(20_000),
    cache: "no-store",
  });
  const j = (await r.json().catch(() => ({}))) as { rows?: { keys: string[]; clicks: number; impressions: number; position: number }[]; error?: { message?: string } };
  if (!r.ok) throw new AppError("search_console", `Search Console answered: ${j.error?.message ?? r.status}`, 502);
  return (j.rows ?? []).map((x) => ({ query: x.keys[0], clicks: x.clicks, impressions: x.impressions, position: x.position }));
}
