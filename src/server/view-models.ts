import "server-only";
import { amenityLabel, coverImage, type Room } from "./services/rooms";
import type { Festival, Temple } from "./services/content";
import type { Settings } from "./services/settings";
import { formatINR } from "@/lib/money";
import { daysBetween, formatDate } from "@/lib/dates";
import { haversineMeters, directionsUrl } from "@/lib/geo";
import { localePath, pick, t, type Dictionary, type Locale } from "@/lib/i18n";
import type { RoomCardData } from "@/components/site/RoomCard";
import type { DestinationItem } from "@/components/site/SacredDestinations";
import type { FestivalSlide } from "@/components/site/FestivalCarousel";

export function roomCard(r: Room, locale: Locale): RoomCardData {
  const cover = coverImage(r);
  return {
    slug: r.slug,
    name: pick(r, "name", locale),
    summary: pick(r, "summary", locale),
    image: cover?.url ?? null,
    imageAlt: cover ? pick(cover, "alt", locale) : "",
    maxOccupancy: r.max_occupancy,
    beds: pick(r, "bed_configuration", locale),
    amenities: r.amenities.map((a) => amenityLabel(a, locale)),
    priceLabel: formatINR(r.base_price_paise, locale),
    isDemo: r.is_demo,
  };
}

export function distanceLabel(temple: Temple, settings: Settings, dict: Dictionary): string {
  if (temple.stated_distance_km !== null) return t(dict.temples.distanceStated, { km: temple.stated_distance_km >= 10 ? Math.round(temple.stated_distance_km) : temple.stated_distance_km });
  const p = settings.property;
  if (p.latitude !== null && p.longitude !== null && temple.latitude !== null && temple.longitude !== null) {
    const km = haversineMeters({ lat: p.latitude, lng: p.longitude }, { lat: temple.latitude, lng: temple.longitude }) / 1000;
    return t(dict.temples.distanceStated, { km: km.toFixed(1) });
  }
  return dict.temples.distanceUnknown;
}

export function destinationItem(temple: Temple, settings: Settings, dict: Dictionary, locale: Locale): DestinationItem {
  const hasCoords = temple.latitude !== null && temple.longitude !== null;
  return {
    id: temple.id,
    name: pick(temple, "name", locale),
    town: temple.town,
    distanceLabel: distanceLabel(temple, settings, dict),
    intro: pick(temple, "intro", locale),
    image: temple.cover_image_url,
    href: localePath(locale, `/temples/${temple.slug}`),
    directionsHref: directionsUrl(hasCoords ? { lat: temple.latitude!, lng: temple.longitude! } : null, `${temple.name_en}, ${temple.town}, Tamil Nadu`),
    lat: temple.latitude,
    lng: temple.longitude,
    isDemo: temple.is_demo,
  };
}

export function festivalDates(f: Pick<Festival, "starts_on" | "ends_on">, locale: Locale, dict: Dictionary) {
  const days = daysBetween(f.starts_on, f.ends_on) + 1;
  const date =
    f.starts_on === f.ends_on
      ? formatDate(f.starts_on, locale, { day: "numeric", month: "long", year: "numeric" })
      : `${formatDate(f.starts_on, locale, { day: "numeric", month: "short" })} – ${formatDate(f.ends_on, locale, { day: "numeric", month: "short", year: "numeric" })}`;
  return { date, duration: days === 1 ? dict.festivals.oneDay : t(dict.festivals.days, { n: days }), days };
}

export function festivalSlide(f: Festival, locale: Locale, dict: Dictionary): FestivalSlide {
  const d = festivalDates(f, locale, dict);
  return {
    id: f.id,
    name: pick(f, "name", locale),
    temple: locale === "ta" && f.temple_name_ta ? f.temple_name_ta : (f.temple_name_en ?? ""),
    dateLabel: d.date,
    durationLabel: d.duration,
    summary: pick(f, "summary", locale),
    image: f.cover_image_url,
    href: localePath(locale, `/festivals/${f.slug}`),
    isDemo: f.is_demo,
  };
}

export function propertyPoint(settings: Settings): { lat: number; lng: number; name: string } | null {
  const p = settings.property;
  return p.latitude !== null && p.longitude !== null ? { lat: p.latitude, lng: p.longitude, name: p.name } : null;
}

/** Numeric distance for sorting/filters: the stated figure, else straight-line from verified coordinates. */
export function distanceKm(temple: Temple, settings: Settings): number | null {
  if (temple.stated_distance_km !== null) return temple.stated_distance_km;
  const p = settings.property;
  if (p.latitude === null || p.longitude === null || temple.latitude === null || temple.longitude === null) return null;
  return Math.round(haversineMeters({ lat: p.latitude, lng: p.longitude }, { lat: temple.latitude, lng: temple.longitude }) / 100) / 10;
}

export function templeListItem(temple: Temple, settings: Settings, dict: Dictionary, locale: Locale, festivalCount: number) {
  return {
    ...destinationItem(temple, settings, dict, locale),
    nameAlt: locale === "ta" ? temple.name_en : temple.name_ta,
    deity: pick(temple, "deity", locale),
    category: temple.category,
    circuits: temple.circuits,
    distanceKm: distanceKm(temple, settings),
    festivals: festivalCount,
  };
}
export type TempleListItem = ReturnType<typeof templeListItem>;
