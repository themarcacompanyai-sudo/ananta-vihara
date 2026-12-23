# Design, motion and the Cinematic Media Studio

The public site keeps Ananta Vihara's original identity: white and ash-grey surfaces, slate (#414F69) type and buttons, and a small antique-brass accent. Display type is Cormorant Garamond with Cinzel for small-capitals labels; body text is Lato (the original site's body face). Tamil uses Noto Serif and Noto Sans Tamil.

Photography appears in editorial frames (the homepage hero, page covers and cards), not as a dark full-screen background behind every page.

## Design tokens

Tokens live in `src/app/globals.css` (`@theme`). Older names are kept so every component follows the palette:

| Token | Value | Use |
| --- | --- | --- |
| `forest` / `slate` | #414F69 | Headings, buttons, links (the original primary colour) |
| `ivory` | #FFFFFF | Main surface |
| `cream` / `ash` | #F2F2F2 | Alternate sections (the original secondary colour) |
| `charcoal` | #2B2F36 | Body text |
| `stone` | #636873 | Secondary text |
| `mist` | #DEDFE2 | Fine borders |
| `gold` | #A68A5B | Brass accent: rules, ornaments, small labels only |
| `gold-deep` | #7A5F33 | Brass text on white (meets contrast) |

Homepage sections alternate `surface-white` and `surface-ash`. The footer is slate.

## Hero and the Cinematic Media Studio

Editors manage photographs in **Admin → Cinematic Media Studio** (`/admin/cinematic`, permission `cinematic.manage`). The homepage hero crossfades the **Hero** scene's photographs, with the first **Accommodation** photograph as the small inset. Pages without a photograph of their own read covers from the same plan.

- Use real photographs of the property and the temples. Generated images are not used for rooms or temples.
- Desktop: landscape, at least 2400 px wide. Phones: portrait 1080 × 1920, or set a phone focal point.
- JPEG, PNG or WebP up to 8 MB. Next.js serves AVIF or WebP at the right size.
- Only bundled files under `/images/` or images in the project's Supabase Storage bucket are accepted.
- **Rights:** a photograph cannot go live until an editor confirms the property owns it or is licensed to use it.
- Campaigns (dated photographs), publishing, version history and restore work as before; every publish and restore is in the audit log. Until the first publish the built-in configuration in `src/lib/cinematic/defaults.ts` is used.

## Motion

The browser picks a motion level before first paint (`html[data-motion]`):

- **full** (desktop with a mouse): Lenis smooth scrolling, scroll reveals, gentle hero and cover parallax.
- **lite** (touch devices): native scrolling and scroll reveals; no parallax.
- **calm** (visitor prefers reduced motion): no reveals, parallax or smooth scrolling; content is shown immediately.
- **frugal** (Save-Data, slow connection, low memory): as calm.

`MotionDirector` (in the root layout) runs Lenis on the GSAP ticker and uses ScrollTrigger to add `.is-in` to elements marked `data-reveal`. The variants (`rise`, `fade`, `mask`, `curtain`, `wipe-left`, `wipe-right`, `words`, `draw`) use only CSS transforms, opacity and clip-path, so they stay on the compositor. If scripts fail, a timeout removes the hidden state so content is never left invisible. Open menus and maps (`data-lenis-prevent`) keep native scrolling.

Use the `Reveal` and `SplitWords` components (`src/components/site/Reveal.tsx`) rather than new animation code, and vary the variants between sections.

## Code

- `src/lib/cinematic/`: scenes, schema and validation, built-in defaults, date resolution.
- `src/components/cinematic/`: hero, motion director, motion tier, page covers, cards.
- `src/server/services/cinematic.ts` and `db/migrations/0006_cinematic_media.sql`: versioned storage.
- `src/components/admin/CinematicMediaStudio.tsx`: the studio.
