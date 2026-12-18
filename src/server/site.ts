import "server-only";
import { cache } from "react";
import { getSettings } from "./services/settings";
import { getDictionary, type Locale } from "@/lib/i18n";

/** Per-request site context shared by layout and pages. */
export const siteContext = cache(async (locale: Locale) => {
  const settings = await getSettings();
  return { settings, dict: getDictionary(locale), locale };
});
