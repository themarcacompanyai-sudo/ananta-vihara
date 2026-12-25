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
