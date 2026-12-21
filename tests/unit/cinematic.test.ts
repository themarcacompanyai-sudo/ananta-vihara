import { describe, expect, it } from "vitest";
import { cinematicConfigSchema, cinematicPublishSchema, isAllowedImageSrc, type CinematicConfig, type CinematicSlide } from "@/lib/cinematic/schema";
import { BUNDLED_IMAGES, DEFAULT_CINEMATIC_CONFIG } from "@/lib/cinematic/defaults";
import { resolvePlan } from "@/lib/cinematic/resolve";
import { SCENE_KEYS, sceneForPath } from "@/lib/cinematic/scenes";
import { markdownHeadings } from "@/lib/markdown";
import { permissionsFor } from "@/lib/domain/rbac";

const SUPABASE = "https://abcd1234.supabase.co";

function slide(over: Partial<CinematicSlide> = {}): CinematicSlide {
  return {
    id: "slide-a",
    src: "/images/property/courtyard-1.jpeg",
    mobileSrc: null,
    focal: { x: 50, y: 50 },
    mobileFocal: null,
    zoom: 1.06,
    blur: 0,
    caption_en: "",
    caption_ta: "",
    credit: "",
    active: true,
    rightsConfirmed: true,
    campaign: "",
    startsOn: null,
    endsOn: null,
    ...over,
  };
}

function withSlides(slides: CinematicSlide[], key: keyof CinematicConfig["scenes"] = "hero"): CinematicConfig {
  const config = structuredClone(DEFAULT_CINEMATIC_CONFIG);
  for (const k of SCENE_KEYS) config.scenes[k].slides = config.scenes[k].slides.map((s) => ({ ...s, rightsConfirmed: true }));
  config.scenes[key].slides = slides;
  return config;
}

describe("background image sources", () => {
  it.each([
    "/images/property/courtyard-1.jpeg",
    "/images/nearby/temple-dawn.png",
    "/images/a/b/c.webp",
    `${SUPABASE}/storage/v1/object/public/media/2026-12/0b6c.jpg`,
  ])("allows %s", (src) => expect(isAllowedImageSrc(src, SUPABASE)).toBe(true));

  it.each([
    "https://example.com/photo.jpg",
    "http://abcd1234.supabase.co/storage/v1/object/public/media/x.jpg",
    `${SUPABASE}/storage/v1/object/sign/media/x.jpg`,
    `${SUPABASE}/storage/v1/object/public/media/x.jpg?token=1`,
    "https://evil.example/storage/v1/object/public/media/x.jpg",
    "/images/../secrets.png",
    "/images/logo.svg",
    "/uploads/photo.jpg",
    "javascript:alert(1)",
    "//example.com/images/a.jpg",
    "/images/with space.jpg",
  ])("rejects %s", (src) => expect(isAllowedImageSrc(src, SUPABASE)).toBe(false));

  it("rejects storage URLs when no project is configured", () => {
    expect(isAllowedImageSrc(`${SUPABASE}/storage/v1/object/public/media/x.jpg`, undefined)).toBe(false);
  });

  it("only bundles files the schema accepts", () => {
    for (const b of BUNDLED_IMAGES) expect(isAllowedImageSrc(b.src, undefined), b.src).toBe(true);
  });
});

describe("studio configuration rules", () => {
  it("ships a valid built-in configuration that still needs rights confirmation to publish", () => {
    expect(cinematicConfigSchema.safeParse(DEFAULT_CINEMATIC_CONFIG).success).toBe(true);
    const r = cinematicPublishSchema.safeParse(DEFAULT_CINEMATIC_CONFIG);
    expect(r.success).toBe(false);
    expect(r.error?.issues.every((i) => i.path.at(-1) === "rightsConfirmed")).toBe(true);
    // No photograph is invented for the festivals scene.
    expect(DEFAULT_CINEMATIC_CONFIG.scenes.festivals.slides).toHaveLength(0);
    // Generated artwork keeps its caption.
    for (const k of SCENE_KEYS)
      for (const s of DEFAULT_CINEMATIC_CONFIG.scenes[k].slides.filter((x) => x.src.endsWith("temple-dawn.png") && x.blur < 6))
        expect(s.caption_en, `${k}/${s.id}`).toMatch(/Artist's impression/);
  });

  it("publishes once every live image has confirmed rights", () => {
    expect(cinematicPublishSchema.safeParse(withSlides([slide()])).success).toBe(true);
    expect(cinematicPublishSchema.safeParse(withSlides([slide({ rightsConfirmed: false })])).success).toBe(false);
    // An image that is switched off may wait for its confirmation.
    expect(cinematicPublishSchema.safeParse(withSlides([slide({ rightsConfirmed: false, active: false })])).success).toBe(true);
  });

  it("rejects duplicate ids, reversed or impossible dates and unsafe sources", () => {
    expect(cinematicPublishSchema.safeParse(withSlides([slide(), slide()])).success).toBe(false);
    expect(cinematicPublishSchema.safeParse(withSlides([slide({ startsOn: "2027-01-10", endsOn: "2027-01-02" })])).success).toBe(false);
    expect(cinematicPublishSchema.safeParse(withSlides([slide({ startsOn: "2027-02-30" })])).success).toBe(false);
    expect(cinematicPublishSchema.safeParse(withSlides([slide({ src: "https://example.com/a.jpg" })])).success).toBe(false);
    expect(cinematicPublishSchema.safeParse(withSlides([slide({ mobileSrc: "/images/x.gif" })])).success).toBe(false);
  });

  it("keeps the readability scrim and crossfade within bounds", () => {
    const config = withSlides([slide()]);
    config.scenes.hero.overlay = 0.3;
    expect(cinematicPublishSchema.safeParse(config).success).toBe(false);
    config.scenes.hero.overlay = 0.6;
    config.scenes.hero.crossfadeMs = 5000;
    expect(cinematicPublishSchema.safeParse(config).success).toBe(false);
  });
});

describe("today's plan", () => {
  const evergreen = slide({ id: "evergreen" });
  const off = slide({ id: "off", active: false });
  const campaign = slide({ id: "festival", campaign: "Festival", startsOn: "2027-01-05", endsOn: "2027-01-07" });
  const config = withSlides([evergreen, off, campaign]);

  it("shows regular photographs outside a campaign", () => {
    expect(resolvePlan(config, "2027-01-04").hero.slides.map((s) => s.id)).toEqual(["evergreen"]);
    expect(resolvePlan(config, "2027-01-08").hero.slides.map((s) => s.id)).toEqual(["evergreen"]);
  });

  it("lets a running campaign take over its scene, inclusive of both dates", () => {
    expect(resolvePlan(config, "2027-01-05").hero.slides.map((s) => s.id)).toEqual(["festival"]);
    expect(resolvePlan(config, "2027-01-07").hero.slides.map((s) => s.id)).toEqual(["festival"]);
  });

  it("leaves the atmosphere alone when nothing is live, and exposes no admin fields", () => {
    const plan = resolvePlan(withSlides([off]), "2027-01-01");
    expect(plan.hero.slides).toEqual([]);
    const [s] = resolvePlan(config, "2027-01-01").hero.slides;
    expect(Object.keys(s)).not.toContain("rightsConfirmed");
    expect(Object.keys(s)).not.toContain("campaign");
  });
});

describe("scenes by route", () => {
  it.each([
    ["/", "hero"],
    ["/temples", "temples"],
    ["/temples/srivaikuntam-kallapiran", "temples"],
    ["/festivals/vaikunta-ekadasi", "festivals"],
    ["/pilgrimage-guides/planning", "pilgrimage"],
    ["/journey-planner/i/abc", "pilgrimage"],
    ["/destinations", "destinations"],
    ["/journal/x", "journal"],
    ["/travel-guides", "journal"],
    ["/accommodation", "accommodation"],
    ["/rooms/villa", "accommodation"],
    ["/book?checkIn=2027-01-01", "accommodation"],
    ["/booking/AV-123", "accommodation"],
    ["/contact", "contact"],
    ["/policies/privacy", "story"],
    ["/account", "story"],
    ["/templesque", "story"],
  ])("%s → %s", (path, scene) => expect(sceneForPath(path)).toBe(scene));
});

describe("article headings", () => {
  it("gives every h2 and h3 a unique, readable id, Tamil included", () => {
    const hs = markdownHeadings("## Getting there\ntext\n### By **train**\n## Getting there\n## கோயில் நேரம்\n# Title is not listed");
    expect(hs.map((h) => h.id)).toEqual(["getting-there", "by-train", "getting-there-2", "கோயில்-நேரம்"]);
    expect(hs.map((h) => h.level)).toEqual([2, 3, 2, 2]);
    expect(hs[1].text).toBe("By train");
  });
});

describe("studio permission", () => {
  it("belongs to content roles, not the front desk", () => {
    expect(permissionsFor(["content_editor"]).has("cinematic.manage")).toBe(true);
    expect(permissionsFor(["receptionist"]).has("cinematic.manage")).toBe(false);
  });
});
