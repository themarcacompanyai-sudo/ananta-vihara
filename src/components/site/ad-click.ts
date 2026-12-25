import { clickFrom, type AdClick } from "@/lib/domain/ads";

const KEY = "av_ad";
const KEEP = 90 * 864e5;

/** Remembers which ad brought this visitor, in their own browser, so a later booking can be credited to it. */
export function keepAdClick(params: URLSearchParams) {
  const c = clickFrom(params, Date.now());
  if (!c) return;
  try { localStorage.setItem(KEY, JSON.stringify(c)); } catch {}
}

export function savedAdClick(): AdClick | undefined {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) ?? "null") as AdClick | null;
    if (c && Date.now() - c.at < KEEP) return c;
    localStorage.removeItem(KEY);
  } catch {}
  return undefined;
}
