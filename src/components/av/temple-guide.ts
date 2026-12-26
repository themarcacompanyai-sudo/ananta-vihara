import type { Locale } from "@/lib/i18n";
import { localePath } from "@/lib/i18n";
import type { Temple } from "@/server/services/content";
import { avCopy, fill } from "./copy";

export interface GuideTemple {
  slug: string;
  href: string;
  name: string;
  place: string;
  graha: string;
  am: string | null;
  pm: string | null;
  dist: string | null;
  home: boolean;
}

export interface GuideCircuit {
  key: string;
  label: string;
  text: string;
  items: GuideTemple[];
}

/** "07:00" -> "7:00 AM", "13:30" -> "1:30 PM". */
export function clock(hhmm: string): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm);
  if (!m) return hhmm;
  const h = Number(m[1]);
  const suffix = h >= 12 ? "PM" : "AM";
  return `${((h + 11) % 12) + 1}:${m[2]} ${suffix}`;
}

interface Timing {
  label_en?: string;
  opens?: string;
  closes?: string;
}

export function templeTimes(t: Pick<Temple, "timings">): { am: string | null; pm: string | null } {
  const list = (Array.isArray(t.timings) ? t.timings : []) as Timing[];
  const span = (x?: Timing) => (x?.opens && x?.closes ? `${clock(x.opens)} – ${clock(x.closes)}` : null);
  return { am: span(list[0]), pm: span(list[1]) };
}

/** The property's own temple, a short walk away. */
export const isHomeTemple = (t: Pick<Temple, "stated_distance_km" | "town">) =>
  (t.stated_distance_km !== null && Number(t.stated_distance_km) <= 0.5) || /thirukolur/i.test(t.town);

export function guideTemple(t: Temple, locale: Locale, c = avCopy(locale).guide): GuideTemple {
  const ta = locale === "ta";
  const name = ((ta && t.name_ta) || t.name_en).replace(/\s+(Temple|கோயில்)$/u, "");
  const home = isHomeTemple(t);
  const km = t.stated_distance_km === null ? null : Number(t.stated_distance_km);
  return {
    slug: t.slug,
    href: localePath(locale, `/temples/${t.slug}`),
    name,
    place: t.town,
    graha: (ta && t.graha_ta) || t.graha_en,
    ...templeTimes(t),
    dist: home ? c.walk : km === null ? null : fill(c.km, { km: km >= 10 ? Math.round(km) : Number(km.toFixed(1)) }),
    home,
  };
}

const CIRCUITS = ["nava_tirupati", "nava_kailayam"] as const;

/** Groups published temples into the guide's tabs: the two circuits, then any others. */
export function buildGuide(temples: Temple[], locale: Locale, c = avCopy(locale).guide): GuideCircuit[] {
  const inCircuit = (t: Temple, key: string) => t.category === key || t.circuits?.includes(key);
  const byOrder = (a: Temple, b: Temple) => (a.circuit_order ?? 99) - (b.circuit_order ?? 99) || Number(a.stated_distance_km ?? 999) - Number(b.stated_distance_km ?? 999);
  const out: GuideCircuit[] = [
    { key: "nava_tirupati", label: c.tirupati, text: c.tirupatiText, items: temples.filter((t) => inCircuit(t, "nava_tirupati")).sort(byOrder).map((t) => guideTemple(t, locale, c)) },
    { key: "nava_kailayam", label: c.kailayam, text: c.kailayamText, items: temples.filter((t) => inCircuit(t, "nava_kailayam")).sort(byOrder).map((t) => guideTemple(t, locale, c)) },
  ];
  const others = temples.filter((t) => !CIRCUITS.some((k) => inCircuit(t, k)));
  if (others.length) {
    out.push({
      key: "other",
      label: locale === "ta" ? "மேலும் கோயில்கள்" : "More temples",
      text: locale === "ta" ? "திருக்கோளூரிலிருந்து ஒரு நாள் பயணத்தில் செல்லக்கூடிய மேலும் சில புகழ்பெற்ற கோயில்கள்." : "More well-known temples within a day trip of Thirukolur.",
      items: others.sort(byOrder).map((t) => guideTemple(t, locale, c)),
    });
  }
  return out.filter((x) => x.items.length > 0);
}
