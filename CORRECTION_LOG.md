# Correction log

Changes made during the 18 December 2026 audit. Nothing was changed on the live WordPress site or the old portal (no access, and the brief says not to overwrite client data); their defects are corrected by moving to the new site.

## Content migration

- Exported the 32 live posts through the public WordPress REST API and converted them to Markdown: `db/import/wordpress-posts.json` (31 articles; the duplicate `…-2` post is not imported).
- Removed from the text: page-builder chrome, sidebars and tag clouds, links to the Hostinger staging site, links to the theme vendor's demo site, and links to old internal URLs (editors re-link to the new pages).
- Swapped the Kunnathur and Kodaganallur bodies back to their own temples; removed a stray "Thirupuliyangudi Perumal Temple" heading from the Papanasam article.
- New information-first titles and URLs, e.g.
  - "Stay Near Vallanadu Wildlife Sanctuary | Blackbuck, Birds & Nature Getaway | Ananta Vihara, Thirukolur" → **"Vallanadu Wildlife Sanctuary: Complete Visitor Guide"** at `/destinations/vallanadu-wildlife-sanctuary-visitor-guide`
  - "Stay Near Sri Kailasanathar Temple, Rajapathy | Nava Kailayam 8th Temple | Ketu Sthalam" → **"Kailasanathar Temple, Rajapathy: Nava Kailasam Temple Guide"**
  - Full list: the `title_en` and `slug` fields of the import file, and REDIRECT_MAP.md.
- Each draft carries review notes: the original URL and title, "UNVERIFIED", the factual statements to check (timings, distances, prices, dates; 181 found), image re-upload note, and any editor note (swapped text, missing content, thin content).
- Each draft has the old page recorded as an **unverified** source; publishing still requires an editor-verified source and an administrator's approval.
- Loader: `npx tsx scripts/import-wordpress.ts` (idempotent; existing slugs are never overwritten). Loaded into the local database: 31 drafts.

## Spelling standard

| Use | Not |
|---|---|
| Nava Tirupati | Navathirupathi, Navatirupati, Nava Tirupathi, Nava Thirupathi |
| Nava Kailasam | Navakailasam, Nava Kailash; "Nava Kailayam" only when giving the Tamil name |
| Thoothukudi (Tuticorin) | Tuticorin alone |
| Tamirabarani | Thamirabarani (except in quotations) |

Village spellings that vary in sources (Saendha Poomangalam / Sernthapoomangalam) are flagged for the client rather than changed.

## Contact details

Not changed. The new site reads them from Website Settings: phones +91 86086 25550 and +91 86086 15550, WhatsApp +91 86086 25550 via `https://wa.link/ar9lt7`, email anantaviharastay@gmail.com. Telephone links now use the international format. A direct `https://wa.me/918608625550` link is recommended in place of the third-party shortener once the client confirms the WhatsApp number.

## New site code changes

| File | Change |
|---|---|
| `src/lib/legacy-redirects.ts`, `next.config.ts` | 301 map for every old URL; single-hop handling of trailing slashes |
| `scripts/check-redirects.mjs`, `db/import/legacy-urls.txt` | Redirect verifier for staging and production |
| `src/server/services/legacy-import.ts`, `scripts/import-wordpress.ts` | Draft importer |
| `src/components/site/Section.tsx` | Optimised hero images |
| `src/components/maps/LeafletMap.tsx` | Map library loads near the viewport |
| `src/lib/i18n/en.ts`, `ta.ts` | Unsourced transport distances removed |
| `src/app/[lang]/policies/[slug]/page.tsx`, `account/page.tsx` | Unique metadata |
| Listing pages, `Collection.tsx` | Heading structure |
| `src/server/http.ts` | Malformed ids → 404 |
| `src/components/admin/Records.tsx` | Unique list keys |

## Transport distances (why removed)

| Statement | Source on the live site |
|---|---|
| Thoothukudi Airport ~30 km from Thirukolur | Vaithamanidhi Perumal Temple post |
| Thoothukudi Airport 35–40 km from Thirukolur | Contact page |
| Tirunelveli ~38 km | Vaithamanidhi Perumal Temple post |
| Tirunelveli railway station "about 30 km" | New site only; no source |

Re-add once the property coordinates are verified and a routing provider is configured.
