/**
 * Photographs used by the approved design. Property photos and banners are the client's own;
 * the nearby-place photos came with the design from the client's earlier website and their
 * rights should be confirmed before launch (see CINEMATIC.md).
 */
const P = "/images/property";

/** Hero slides, in the order of the copy's hero.slides: [scene, sticker]. */
export const HERO_MEDIA: [string, string][] = [
  ["/images/banners/temple-stay.webp", `${P}/villa-room-a.webp`],
  [`${P}/terrace-1.webp`, `${P}/kitchenette-3.webp`],
  ["/images/banners/nava-tirupati.webp", "/images/temples/temple-festival.webp"],
  ["/images/banners/nava-kailayam.webp", "/images/temples/nava-kailayam.webp"],
  ["/images/banners/day-trips.webp", "/images/nearby/courtallam.webp"],
];

export const MARQUEE_MEDIA = [
  "/images/banners/temple-stay.webp",
  "/images/temples/nava-kailasam.webp",
  "/images/nearby/tiruchendur.webp",
  "/images/nearby/thamirabarani.webp",
  "/images/nearby/courtallam.webp",
  `${P}/terrace-1.webp`,
];

export const MATES_MEDIA = ["/images/banners/temple-stay.webp", `${P}/backyard-1.webp`, "/images/banners/devotees.webp", "/images/temples/temple-festival.webp"];

/** Nearby places, in the order of the copy's nearby.places. */
export const PLACES_MEDIA = [
  "/images/nearby/tiruchendur.webp",
  "/images/nearby/courtallam.webp",
  "/images/nearby/papanasam-falls.webp",
  "/images/nearby/thamirabarani.webp",
  "/images/nearby/tuticorin-beach.avif",
  "/images/nearby/kmtr.webp",
  "/images/nearby/vallanadu-2.webp",
  "/images/nearby/kazhugumalai-2.webp",
];

export const GALLERY_MEDIA = [
  `${P}/terrace-1.webp`,
  `${P}/villa-room-a.webp`,
  `${P}/kitchenette-3.webp`,
  `${P}/backyard-1.webp`,
  `${P}/single-room-a.webp`,
  `${P}/room-d.webp`,
  `${P}/villa-room-b.webp`,
  `${P}/villa-room-c.webp`,
  `${P}/terrace-2.webp`,
  `${P}/kitchenette-4.webp`,
  `${P}/room-e.webp`,
  `${P}/single-room-b.webp`,
];

/** Card colours from the design, by position. */
export const ROOM_COLORS = ["rgb(var(--av-sandal))", "rgb(var(--av-mist))", "rgb(var(--av-lotus))"];
export const PLACE_COLORS = ["rgb(var(--av-saffron-soft))", "rgb(var(--av-mist))", "rgb(var(--av-lotus))", "rgb(var(--av-sandal))"];

/** Pictures changed in the admin, by slot. An empty slot shows the built-in picture above. */
export type SitePictures = Record<string, { url: string }>;

const place = (key: string, i: number) => `${key}.${i}`;
export const ABOUT_MEDIA = [`${P}/terrace-1.webp`, `${P}/villa-room-a.webp`];
export const FAQ_MEDIA = `${P}/kitchenette-3.webp`;

/** Every homepage picture, with the admin's changes applied. */
export function siteMedia(changed: SitePictures | null | undefined) {
  const at = (slot: string, built: string) => changed?.[slot]?.url ?? built;
  const list = (key: string, built: string[]) => built.map((src, i) => at(place(key, i), src));
  return {
    hero: HERO_MEDIA.map(([scene, sticker], i): [string, string] => [at(`hero.${i}.scene`, scene), at(`hero.${i}.sticker`, sticker)]),
    marquee: list("marquee", MARQUEE_MEDIA),
    about: list("about", ABOUT_MEDIA),
    mates: list("mates", MATES_MEDIA),
    places: list("places", PLACES_MEDIA),
    gallery: list("gallery", GALLERY_MEDIA),
    faq: at("faq.0", FAQ_MEDIA),
  };
}

export interface PictureSlot { slot: string; group: string; label: string; built: string }

/** The same pictures as a list for the admin, named after what the page says beside them. */
export function pictureSlots(names: { places: string[]; mates: string[] }): PictureSlot[] {
  const numbered = (key: string, group: string, built: string[], label: (i: number) => string): PictureSlot[] =>
    built.map((src, i) => ({ slot: place(key, i), group, label: label(i), built: src }));
  return [
    ...HERO_MEDIA.flatMap(([scene, sticker], i) => [
      { slot: `hero.${i}.scene`, group: "Top banner", label: `Slide ${i + 1}: large picture`, built: scene },
      { slot: `hero.${i}.sticker`, group: "Top banner", label: `Slide ${i + 1}: small picture`, built: sticker },
    ]),
    ...numbered("about", "About us", ABOUT_MEDIA, (i) => ["Large picture", "Small picture"][i]),
    ...numbered("places", "Nearby places", PLACES_MEDIA, (i) => names.places[i] ?? `Place ${i + 1}`),
    ...numbered("gallery", "Photo gallery", GALLERY_MEDIA, (i) => `Photo ${i + 1}`),
    ...numbered("mates", "Why stay with us", MATES_MEDIA, (i) => names.mates[i] ?? `Picture ${i + 1}`),
    ...numbered("marquee", "Moving strip under the banner", MARQUEE_MEDIA, (i) => `Picture ${i + 1}`),
    ...numbered("faq", "Questions section", [FAQ_MEDIA], () => "Picture beside the questions"),
  ];
}
