import { cinematicConfigSchema, type CinematicConfig, type CinematicConfigInput } from "./schema";

/**
 * Images shipped with the site, offered in the studio's picker beside the
 * media library. Dimensions let the studio warn when a file is too small to
 * fill a screen sharply.
 */
export interface BundledImage {
  src: string;
  width: number;
  height: number;
  label: string;
  note?: string;
}

export const BUNDLED_IMAGES: readonly BundledImage[] = [
  { src: "/images/nearby/temple-dawn.png", width: 1942, height: 809, label: "Temple tank at dawn", note: "Generated artwork: keep the “Artist's impression” caption." },
  { src: "/images/property/courtyard-1.jpeg", width: 1600, height: 1200, label: "Courtyard with palms" },
  { src: "/images/property/courtyard-2.jpeg", width: 1600, height: 1200, label: "Covered courtyard" },
  { src: "/images/property/villa-bedroom-1.jpeg", width: 960, height: 1280, label: "Villa bedroom" },
  { src: "/images/property/villa-bedroom-2.jpeg", width: 1200, height: 1600, label: "Villa bedroom, air-conditioned" },
  { src: "/images/property/villa-bedroom-3.jpg", width: 500, height: 500, label: "Villa bedroom with wardrobe", note: "Small file: use blur or keep it for mobile." },
  { src: "/images/property/single-ac-room-1.jpeg", width: 1200, height: 1600, label: "Single AC room" },
  { src: "/images/property/single-ac-room-2.jpeg", width: 1200, height: 1600, label: "Single AC room, dresser" },
  { src: "/images/property/kitchenette-1.jpeg", width: 1600, height: 1200, label: "Kitchenette" },
  { src: "/images/property/kitchenette-2.jpeg", width: 1600, height: 1200, label: "Kitchenette, second view" },
  { src: "/images/property/kitchen-utensils.jpeg", width: 1200, height: 1600, label: "Kitchen utensils" },
  { src: "/images/property/entrance-night-small.jpg", width: 300, height: 225, label: "Entrance at night", note: "Very small file: only usable heavily blurred." },
  { src: "/images/nearby/papanasam.jpg", width: 600, height: 300, label: "Papanasam", note: "Small file and usage rights not yet confirmed." },
  { src: "/images/nearby/kazhugumalai.jpg", width: 600, height: 300, label: "Kazhugumalai", note: "Small file and usage rights not yet confirmed." },
  { src: "/images/nearby/vallanadu.jpg", width: 600, height: 300, label: "Vallanadu", note: "Small file and usage rights not yet confirmed." },
];

const ARTWORK = { caption_en: "Artist's impression · Temple tank at dawn", caption_ta: "கற்பனை ஓவியம் · கோயில் குளம்" };

/**
 * The built-in configuration, used until someone publishes from the
 * Cinematic Media Studio. It uses only images the site already shows today.
 * None is marked rights-confirmed: the first publish from the studio asks
 * an editor to confirm each live image (or switch it off).
 *
 * The festivals scene deliberately has no photograph: the site holds no
 * festival photography, and a lamp-lit atmosphere is more honest than a
 * stock picture of a celebration that did not happen here.
 */
const input: CinematicConfigInput = {
  schema: 1,
  scenes: {
    hero: {
      tone: "dawn",
      overlay: 0.56,
      crossfadeMs: 1200,
      slides: [
        { id: "dawn-gopuram", src: "/images/nearby/temple-dawn.png", focal: { x: 72, y: 42 }, mobileFocal: { x: 76, y: 46 }, zoom: 1.04, ...ARTWORK },
      ],
    },
    story: {
      tone: "forest",
      overlay: 0.64,
      slides: [
        { id: "dawn-canopy", src: "/images/nearby/temple-dawn.png", focal: { x: 16, y: 52 }, mobileFocal: { x: 20, y: 52 }, zoom: 1.22, ...ARTWORK },
      ],
    },
    temples: {
      tone: "stone",
      overlay: 0.62,
      slides: [
        { id: "dawn-tower", src: "/images/nearby/temple-dawn.png", focal: { x: 80, y: 30 }, mobileFocal: { x: 80, y: 34 }, zoom: 1.32, ...ARTWORK },
      ],
    },
    festivals: { tone: "lamp", overlay: 0.66, crossfadeMs: 1300, slides: [] },
    pilgrimage: {
      tone: "river",
      overlay: 0.64,
      slides: [{ id: "papanasam", src: "/images/nearby/papanasam.jpg", focal: { x: 50, y: 50 }, zoom: 1.1, blur: 7 }],
    },
    destinations: {
      tone: "forest",
      overlay: 0.64,
      slides: [{ id: "kazhugumalai", src: "/images/nearby/kazhugumalai.jpg", focal: { x: 50, y: 45 }, zoom: 1.1, blur: 7 }],
    },
    accommodation: {
      tone: "night",
      overlay: 0.66,
      slides: [
        { id: "villa-bedroom", src: "/images/property/villa-bedroom-2.jpeg", focal: { x: 50, y: 58 }, mobileFocal: { x: 50, y: 55 }, zoom: 1.05, blur: 1 },
      ],
    },
    journal: {
      tone: "dawn",
      overlay: 0.64,
      slides: [
        { id: "dawn-reflection", src: "/images/nearby/temple-dawn.png", focal: { x: 42, y: 78 }, mobileFocal: { x: 58, y: 70 }, zoom: 1.28, ...ARTWORK },
      ],
    },
    gallery: {
      tone: "forest",
      overlay: 0.62,
      slides: [{ id: "vallanadu", src: "/images/nearby/vallanadu.jpg", focal: { x: 50, y: 50 }, zoom: 1.1, blur: 7 }],
    },
    contact: {
      tone: "night",
      overlay: 0.7,
      slides: [{ id: "entrance-night", src: "/images/property/entrance-night-small.jpg", focal: { x: 50, y: 50 }, zoom: 1.15, blur: 14 }],
    },
  },
};

export const DEFAULT_CINEMATIC_CONFIG: CinematicConfig = cinematicConfigSchema.parse(input);
