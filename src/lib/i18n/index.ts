import { en } from "./en";
import { ta } from "./ta";

export const LOCALES = ["en", "ta"] as const;
export type Locale = (typeof LOCALES)[number];
export type Dictionary = typeof en;

const dictionaries: Record<Locale, Dictionary> = { en, ta };

export function isLocale(v: string): v is Locale {
  return (LOCALES as readonly string[]).includes(v);
}

export function getDictionary(locale: Locale): Dictionary {
  return dictionaries[locale];
}

/** English lives at the root; Tamil under /ta. */
export function localePath(locale: Locale, path: string): string {
  const clean = path.startsWith("/") ? path : `/${path}`;
  if (locale === "en") return clean;
  return clean === "/" ? "/ta" : `/ta${clean}`;
}

/** Strip a locale prefix from a pathname. */
export function stripLocale(pathname: string): string {
  return pathname.replace(/^\/(en|ta)(?=\/|$)/, "") || "/";
}

/**
 * Pick the localized field from a record with *_en / *_ta columns. Falls back
 * to English when the Tamil text has not been written yet.
 */
export function pick(row: object, field: string, locale: Locale): string {
  const r = row as Record<string, unknown>;
  const ta = r[`${field}_ta`];
  const en = r[`${field}_en`];
  if (locale === "ta" && typeof ta === "string" && ta.trim()) return ta;
  return typeof en === "string" ? en : "";
}

/** True when the Tamil page is showing English fallback text for this field. */
export function isFallback(row: object, field: string, locale: Locale): boolean {
  if (locale !== "ta") return false;
  const ta = (row as Record<string, unknown>)[`${field}_ta`];
  return !(typeof ta === "string" && ta.trim());
}

export function t(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`));
}
