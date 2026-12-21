/**
 * Cinematic background scenes. A scene is a visual environment (a set of
 * photographs plus an atmosphere) that the living background shows while a
 * part of the site is on screen. Pages pick a scene by route; homepage
 * chapters switch scenes as they scroll into view.
 *
 * This module is shared by the public site, the admin studio and the server.
 * It holds no image paths: those live in the editable configuration
 * (see ./defaults.ts for the built-in starting point).
 */

export const SCENE_KEYS = [
  "hero",
  "story",
  "temples",
  "festivals",
  "pilgrimage",
  "destinations",
  "accommodation",
  "journal",
  "gallery",
  "contact",
] as const;
export type SceneKey = (typeof SCENE_KEYS)[number];

export function isSceneKey(v: unknown): v is SceneKey {
  return typeof v === "string" && (SCENE_KEYS as readonly string[]).includes(v);
}

/**
 * Atmospheres are painted in CSS. They sit under every photograph, tint it,
 * and are what visitors see if a photograph is missing or fails to load.
 */
export const TONES = ["forest", "dawn", "stone", "lamp", "river", "night"] as const;
export type Tone = (typeof TONES)[number];

export const TONE_LABEL: Record<Tone, string> = {
  forest: "Forest — deep green canopy",
  dawn: "Dawn — warm horizon over green",
  stone: "Stone — temple granite and terracotta",
  lamp: "Lamplight — golden glow in the dark",
  river: "River — cool teal landscape",
  night: "Night — indigo and forest",
};

/** What each scene is for, shown in the Cinematic Media Studio. */
export const SCENE_INFO: Record<SceneKey, { label: string; brief: string }> = {
  hero: { label: "Hero", brief: "Opening view of the homepage: the property, its greenery and architecture." },
  story: { label: "Our story", brief: "Traditional architecture and nature around the property. Also the calm default for utility pages." },
  temples: { label: "Sacred destinations", brief: "Temple architecture: gopurams, mandapams, tanks. Used by the temple directory and temple pages without a cover photo." },
  festivals: { label: "Festivals", brief: "Celebrations, lamps and decorations in golden light. Used by the festival calendar." },
  pilgrimage: { label: "Pilgrimage", brief: "Landscapes and routes between the shrines. Used by pilgrimage guides and the journey planner." },
  destinations: { label: "Destinations", brief: "Scenic places near the property: hills, rivers, falls." },
  accommodation: { label: "Accommodation", brief: "The rooms and the house itself. Used by room pages and booking." },
  journal: { label: "Travel journal", brief: "Editorial temple and destination photography. Used by the journal and travel guides." },
  gallery: { label: "Gallery", brief: "Wide photography of the property and nature." },
  contact: { label: "Contact", brief: "The property's location and surrounding landscape." },
};

/** Homepage chapters in reading order: each is a scene shown while it is on screen. */
export const HOME_CHAPTERS = [
  "hero",
  "story",
  "temples",
  "festivals",
  "pilgrimage",
  "accommodation",
  "journal",
  "gallery",
  "contact",
] as const satisfies readonly SceneKey[];

const ROUTE_SCENES: ReadonlyArray<readonly [RegExp, SceneKey]> = [
  [/^\/temples(?:\/|$)/, "temples"],
  [/^\/festivals(?:\/|$)/, "festivals"],
  [/^\/(?:pilgrimage-guides|journey-planner)(?:\/|$)/, "pilgrimage"],
  [/^\/destinations(?:\/|$)/, "destinations"],
  [/^\/(?:journal|travel-guides)(?:\/|$)/, "journal"],
  [/^\/(?:accommodation|rooms|book|booking)(?:\/|$)/, "accommodation"],
  [/^\/contact(?:\/|$)/, "contact"],
];

/** The scene a page opens with. Expects a pathname without the /en or /ta prefix. */
export function sceneForPath(pathname: string): SceneKey {
  const path = (pathname.split(/[?#]/)[0] || "/").replace(/\/+$/, "") || "/";
  if (path === "/") return "hero";
  for (const [re, scene] of ROUTE_SCENES) if (re.test(path)) return scene;
  return "story";
}
