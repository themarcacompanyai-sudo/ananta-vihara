import { z } from "zod";
import { isIsoDate } from "@/lib/dates";
import { SCENE_KEYS, TONES, type SceneKey } from "./scenes";

export const CROSSFADE_MS = { min: 600, max: 2000, default: 1100 } as const;
export const OVERLAY = { min: 0.5, max: 0.9, default: 0.62 } as const;
export const MAX_SLIDES_PER_SCENE = 8;

const LOCAL_IMAGE = /^\/images\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+(?:\.[a-z0-9_-]+)*\.(?:jpe?g|png|webp|avif)$/i;

/**
 * Backgrounds may only come from the site's own bundled images or from the
 * project's Supabase Storage bucket (uploaded through the media library).
 * Anything else would be a hotlink to a site we do not control.
 */
export function isAllowedImageSrc(src: string, supabaseUrl: string | undefined = process.env.NEXT_PUBLIC_SUPABASE_URL): boolean {
  if (typeof src !== "string" || src.length > 600 || /\s|\.\./.test(src)) return false;
  if (LOCAL_IMAGE.test(src)) return true;
  if (!supabaseUrl) return false;
  try {
    const base = new URL(supabaseUrl);
    const u = new URL(src);
    return u.protocol === "https:" && u.host === base.host && u.pathname.startsWith("/storage/v1/object/public/") && !u.search && !u.hash;
  } catch {
    return false;
  }
}

const imageSrc = z
  .string()
  .trim()
  .refine((s) => isAllowedImageSrc(s), "Use a bundled /images/… file or an image uploaded to the media library");

const isoDate = z
  .string()
  .trim()
  .refine((s) => isIsoDate(s), "Use a real date in YYYY-MM-DD form");

const focal = z.object({
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
});
export type FocalPoint = z.infer<typeof focal>;

export const slideSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9][a-z0-9-]{1,47}$/, "Slide ids use lowercase letters, digits and dashes"),
    src: imageSrc,
    mobileSrc: imageSrc.nullable().default(null),
    focal: focal.default({ x: 50, y: 50 }),
    mobileFocal: focal.nullable().default(null),
    zoom: z.number().min(1).max(1.8).default(1.06),
    blur: z.number().min(0).max(16).default(0),
    caption_en: z.string().trim().max(120).default(""),
    caption_ta: z.string().trim().max(160).default(""),
    credit: z.string().trim().max(120).default(""),
    active: z.boolean().default(true),
    rightsConfirmed: z.boolean().default(false),
    campaign: z.string().trim().max(80).default(""),
    startsOn: isoDate.nullable().default(null),
    endsOn: isoDate.nullable().default(null),
  })
  .refine((s) => !s.startsOn || !s.endsOn || s.startsOn <= s.endsOn, {
    message: "The end date must be on or after the start date",
    path: ["endsOn"],
  });
export type CinematicSlide = z.infer<typeof slideSchema>;

export const sceneSchema = z.object({
  crossfadeMs: z.number().int().min(CROSSFADE_MS.min).max(CROSSFADE_MS.max).default(CROSSFADE_MS.default),
  /** Seconds each photograph holds before the next one in the same scene; 0 keeps the first. */
  rotateSeconds: z.number().int().min(0).max(60).default(0),
  /** Strength of the forest-green scrim over the photograph (readability floor is enforced). */
  overlay: z.number().min(OVERLAY.min).max(OVERLAY.max).default(OVERLAY.default),
  tone: z.enum(TONES).default("forest"),
  kenBurns: z.boolean().default(true),
  slides: z.array(slideSchema).max(MAX_SLIDES_PER_SCENE).default([]),
});
export type CinematicScene = z.infer<typeof sceneSchema>;

const scenes = z.object({
  hero: sceneSchema,
  story: sceneSchema,
  temples: sceneSchema,
  festivals: sceneSchema,
  pilgrimage: sceneSchema,
  destinations: sceneSchema,
  accommodation: sceneSchema,
  journal: sceneSchema,
  gallery: sceneSchema,
  contact: sceneSchema,
});

// Every scene key must have a schema entry, and vice versa.
type _SceneKeysMatch = [keyof z.infer<typeof scenes>] extends [SceneKey] ? ([SceneKey] extends [keyof z.infer<typeof scenes>] ? true : never) : never;
const _check: _SceneKeysMatch = true;
void _check;

/** Stored configuration as read back: tolerant of fields added later. */
export const cinematicConfigSchema = z.object({
  schema: z.literal(1).default(1),
  scenes,
});
export type CinematicConfig = z.infer<typeof cinematicConfigSchema>;
export type CinematicConfigInput = z.input<typeof cinematicConfigSchema>;

/**
 * What the studio may publish: everything above, plus the rules that keep
 * the live site honest — unique slide ids, and no image goes live until
 * someone has confirmed the right to use it.
 */
export const cinematicPublishSchema = cinematicConfigSchema.superRefine((config, ctx) => {
  for (const key of SCENE_KEYS) {
    const seen = new Set<string>();
    config.scenes[key].slides.forEach((slide, i) => {
      if (seen.has(slide.id)) {
        ctx.addIssue({ code: "custom", message: `Two slides in “${key}” share the id “${slide.id}”`, path: ["scenes", key, "slides", i, "id"] });
      }
      seen.add(slide.id);
      if (slide.active && !slide.rightsConfirmed) {
        ctx.addIssue({
          code: "custom",
          message: `A live image in “${key}” (${slide.src.split("/").pop()}) has no rights confirmation. Confirm you may use it, or switch it off.`,
          path: ["scenes", key, "slides", i, "rightsConfirmed"],
        });
      }
    });
  }
});

export const cinematicSaveSchema = z.object({
  baseVersion: z.number().int().positive().nullable(),
  note: z.string().trim().max(200).default(""),
  config: cinematicPublishSchema,
});

export const cinematicRestoreSchema = z.object({
  version: z.number().int().positive(),
  baseVersion: z.number().int().positive().nullable(),
});
