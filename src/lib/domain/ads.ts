import { z } from "zod";

const token = z.string().regex(/^[A-Za-z0-9_.~-]{1,500}$/);
/** The ad click that brought a guest, kept in their own browser until they book. */
export const adClickSchema = z.object({
  gclid: token.optional(), gbraid: token.optional(), wbraid: token.optional(),
  /** Meta's click ID in the form its Conversions API expects: fb.1.<time>.<fbclid> */
  fbc: z.string().regex(/^fb\.1\.\d{10,14}\.[A-Za-z0-9_.~-]{1,500}$/).optional(),
  campaign: z.string().trim().max(200).optional(), paid: z.boolean().optional(), at: z.number().int().positive(), ua: z.string().max(400).optional(),
});
export type AdClick = z.infer<typeof adClickSchema>;

/** Facebook adds its click ID to ordinary posts too, so a Meta click counts as an ad only with campaign tags. */
export const adSource = (c: AdClick): "google_ads" | "meta_ads" | undefined => (c.gclid || c.gbraid || c.wbraid ? "google_ads" : c.fbc && c.paid ? "meta_ads" : undefined);

/** Reads the click from a landing address. Null when the visit didn't come from an ad link. */
export function clickFrom(p: URLSearchParams, now: number): AdClick | null {
  const get = (k: string) => { const r = token.safeParse(p.get(k)); return r.success ? r.data : undefined; };
  const fbclid = get("fbclid");
  const campaign = (p.get("utm_id") || p.get("utm_campaign") || p.get("gad_campaignid") || "").trim().slice(0, 200) || undefined;
  const c = { gclid: get("gclid"), gbraid: get("gbraid"), wbraid: get("wbraid"), fbc: fbclid && `fb.1.${now}.${fbclid}`, campaign, paid: Boolean(fbclid && (campaign || /paid|cpc|ads?$/i.test(p.get("utm_medium") ?? ""))) || undefined, at: now };
  return c.gclid || c.gbraid || c.wbraid || c.fbc ? c : null;
}

export interface AdTotals { spend: number; impressions: number; reach: number; clicks: number; leads: number; bookings: number; revenue: number }
export const NO_ADS: AdTotals = { spend: 0, impressions: 0, reach: 0, clicks: 0, leads: 0, bookings: 0, revenue: 0 };
export const addTotals = (a: AdTotals, b: AdTotals): AdTotals => Object.fromEntries((Object.keys(NO_ADS) as (keyof AdTotals)[]).map((k) => [k, a[k] + b[k]])) as unknown as AdTotals;
