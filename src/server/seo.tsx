import "server-only";
import { env } from "./env";
import { getSettings } from "./services/settings";
import { coverImage, type Room } from "./services/rooms";
import { localePath, type Locale } from "@/lib/i18n";

export function absoluteUrl(path: string): string {
  return new URL(path, env().APP_URL).toString();
}

/** hreflang alternates + canonical for a public path (without locale prefix). */
export function alternates(locale: Locale, path: string) {
  return {
    canonical: absoluteUrl(localePath(locale, path)),
    languages: { en: absoluteUrl(localePath("en", path)), ta: absoluteUrl(localePath("ta", path)), "x-default": absoluteUrl(localePath("en", path)) },
  };
}

export function JsonLd({ data }: { data: unknown }) {
  // JSON.stringify output with "<" escaped cannot break out of the script tag.
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}

export async function lodgingJsonLd(locale: Locale, rooms: Room[]) {
  const s = await getSettings();
  const p = s.property;
  return {
    "@context": "https://schema.org",
    "@type": "LodgingBusiness",
    name: p.name,
    url: absoluteUrl(localePath(locale, "/")),
    image: absoluteUrl("/images/property/courtyard-1.jpeg"),
    telephone: s.contact.phones[0],
    email: s.contact.email,
    address: { "@type": "PostalAddress", streetAddress: p.address_line, addressLocality: p.locality, addressRegion: p.region, postalCode: p.postal_code, addressCountry: p.country },
    ...(p.latitude !== null && p.longitude !== null && p.coordinates_verified ? { geo: { "@type": "GeoCoordinates", latitude: p.latitude, longitude: p.longitude } } : {}),
    hasMap: p.google_maps_url,
    checkinTime: s.booking.check_in_time,
    checkoutTime: s.booking.check_out_time,
    priceRange: rooms.length ? `₹${Math.min(...rooms.map((r) => r.base_price_paise)) / 100}+` : undefined,
    sameAs: Object.values(s.social).filter(Boolean),
    containsPlace: rooms.map((r) => ({
      "@type": "HotelRoom",
      name: r.name_en,
      description: r.summary_en,
      image: coverImage(r)?.url ? absoluteUrl(coverImage(r)!.url) : undefined,
      occupancy: { "@type": "QuantitativeValue", maxValue: r.max_occupancy },
    })),
  };
}

export function breadcrumbJsonLd(locale: Locale, items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: absoluteUrl(localePath(locale, it.path)) })),
  };
}
