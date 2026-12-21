# Cinematic background

The public site paints a "living background" behind every page: a full-screen photograph for each part of the site, tinted for readability, crossfading as visitors scroll. Editors manage it in **Admin → Cinematic Media Studio** (`/admin/cinematic`, permission `cinematic.manage`, held by content roles).

## Scenes

| Scene | Shown on |
| --- | --- |
| Hero | Top of the homepage |
| Our story | Homepage story chapter; also policies, account and other utility pages |
| Sacred destinations | Homepage temples chapter, temple directory, temple pages without a cover photo |
| Festivals | Homepage festivals chapter, festival calendar and pages without a poster |
| Pilgrimage | Homepage pilgrimage chapter, pilgrimage guides, journey planner |
| Destinations | Destination guides |
| Accommodation | Homepage stay chapter, accommodation, rooms, booking |
| Travel journal | Homepage journal chapter, journal and travel guides |
| Gallery | Homepage gallery chapter |
| Contact | Homepage contact chapter, contact page |

Temple, festival, article and room pages that have their own cover image show it over the scene.

Every scene has a painted **atmosphere** (forest, dawn, stone, lamplight, river, night). It sits under the photograph and is shown alone when a scene has no photograph or an image fails to load.

## Photographs

- Desktop: landscape, at least 2400 px wide (3000 px or more for the hero). Phones: portrait, at least 1080 × 1920, or set a phone focal point on the desktop image.
- JPEG, PNG or WebP up to 8 MB. Next.js serves AVIF or WebP at the right size for each screen.
- Only bundled files under `/images/` or images uploaded to the project's Supabase Storage bucket are accepted. Links to other websites are refused.
- Set the focal point on what must stay in view. Headlines sit lower left.
- Files smaller than a laptop screen look soft: give them 6 px of blur or more (this also loads a smaller file).
- **Rights:** a photograph cannot go live until an editor confirms the property owns it or is licensed to use it. Replacing an image clears the confirmation. Credit the photographer.
- The built-in hero image is generated artwork; replace it with real photographs of the property when available.
- Festivals: use only real photographs of these festivals. Until there are some, the scene shows its lamplight atmosphere.

## Campaigns, publishing and history

- A photograph with dates is a campaign: between its first and last day (India time) it replaces the scene's regular photographs, then they return. Use **As on** in the preview to check any date.
- **Publish** stores a new version. Open pages pick it up within about a minute (each server caches the configuration for 30 seconds).
- If someone else published while you were editing, publishing is refused. Load the live version and reapply your changes.
- **Versions** lists the last 25. "Open in editor" loads a copy; "Make live again" republishes it as a new version, so it can be undone the same way. Every publish and restore is in the audit log.
- Until the first publish, the site uses the built-in configuration in `src/lib/cinematic/defaults.ts`.

## Motion and performance

The browser picks a motion level before first paint (`html[data-motion]`):

- **full** (desktop with a mouse): crossfades with a slight blur, slow Ken Burns drift, parallax.
- **lite** (touch devices): crossfades, no drift or parallax.
- **calm** (visitor prefers reduced motion): short fades only, no drift, rotation or entrance animation.
- **frugal** (Save-Data, slow connection, low memory or few cores): one static background per page, no scroll switching, no grain.

There is no on-screen pause button; visitors who set “reduce motion” in their device settings get the calm tier. Smooth-scroll hijacking, backdrop blur and blend modes are deliberately avoided to keep scrolling fast. GSAP loads only when needed. Only the opening hero image is preloaded; others load as their chapter approaches.

## Code

- `src/lib/cinematic/`: scenes, schema and validation, built-in defaults, date resolution.
- `src/components/cinematic/`: background, sections, hero, cards, typography, progress and motion controls.
- `src/server/services/cinematic.ts` and `db/migrations/0006_cinematic_media.sql`: versioned storage.
- `src/components/admin/CinematicMediaStudio.tsx`: the studio.
