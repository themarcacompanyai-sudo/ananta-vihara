# Website audit — Ananta Vihara

Audit date: 18 December 2026. Scope: the live WordPress site (anantavihara.com), the old management portal (ananta-vihara-app.vercel.app) and the new Next.js platform in this repository.

How the live site was inspected: the 4 public sitemaps (232 unique URLs), the 60 non-archive pages downloaded and scanned, the 32 posts exported through the public WordPress REST API, 170 image URLs checked. The old portal was inspected from its public login page only; no one signed in.

How the new site was inspected: a crawl of 59 pages (English and Tamil) on a production build, browser checks at 1440 px and 390 px, the automated suites listed in TEST_RESULTS.md.

Severity: **Critical** (security or data exposure, or loss of the site's search traffic), **High** (broken function or major SEO loss), **Medium** (quality or trust problem), **Low** (polish).

Status: **Fixed** (in the new site, tested), **Fixed by migration** (the defect stays on WordPress until the domain switches to the new site), **Client action** (needs the owner), **Open**.

## A. Live WordPress site and old portal

| # | Issue | URL / component | Severity | Correction | Status | Evidence |
|---|---|---|---|---|---|---|
| A1 | The old portal's public login page prints working-looking demo credentials for an Administrator and a Front Desk account (redacted here), with the notice "DEMO_MODE is on". | ananta-vihara-app.vercel.app/login | **Critical** | Turn DEMO_MODE off, change both passwords, review sign-in history and the data it holds; retire the app once the new admin is live. Its source is not in this repository. | **Client action** | Page text captured 18 Dec 2026; credentials were not tried. |
| A2 | Switching the domain without a plan would turn all 232 indexed URLs into 404s (the new routes differ). | Whole site | **Critical** | Single-hop 301 map for every URL (REDIRECT_MAP.md); the 32 articles imported as drafts. | **Fixed** (redirects) / **Open** (32 drafts need review) | `scripts/check-redirects.mjs`: 200 of 232 OK, 32 wait on publication. |
| A3 | "Rooms & Suits" section heading on the homepage. | / | Medium | New site uses "Accommodation"; no "Suits". | **Fixed by migration** | grep of live HTML; none in new code. |
| A4 | "Aminities" misspelt in the menu, page title and URL. | /aminities/, main menu on every page | Medium | New site has no such page; URL redirects to /accommodation. | **Fixed by migration** | Redirect tested (301). |
| A5 | Placeholder "Add Your Heading Text Here" published in the meta description and Open Graph description. | /temple-timings/ | High | New temple directory has its own metadata; URL redirects to /temples. | **Fixed by migration** | Live HTML `<meta name="description">`. |
| A6 | 9 posts link to the Hostinger staging site (`grey-reindeer-953869.hostingersite.com/rooms/`) from an "Explore More" button. | 9 posts (list in CORRECTION_LOG.md) | High | Stripped from the imported text; new site has no staging links. | **Fixed by migration** | Test `legacy-import.test.ts` asserts none remain. |
| A7 | 261 links to the theme vendor's demo site (`royal-elementor-addons.com`) in distance tables. | 22 pages | Medium | Removed in the import. | **Fixed by migration** | Same test. |
| A8 | The developer's personal Gmail is published as the author of every article (`<meta name="author">`, 102 occurrences). | All posts | Medium | New articles carry the brand as publisher; no personal email. | **Fixed by migration** | Live HTML. |
| A9 | Telephone links without country code (`tel:8608615550`) and one malformed link (`tel:86086%2015550%20%20`). | Header/footer, contact | Medium | New site generates `tel:+918608625550` / `tel:+918608615550` from Settings. | **Fixed** | Crawl of /contact. |
| A10 | Two posts carry each other's text: the Kunnathur (Nava Kailasam 4) URL shows the Kodaganallur (3) article and vice versa. | 2 Nava Kailasam posts | High | Bodies swapped back in the drafts; flagged for editor confirmation. | **Fixed by migration** (pending review) | Import notes. |
| A11 | "Koonthankulam Bird Sanctuary" page contains only a paragraph about the Nava Tirupati temples. | /koonthankulam-bird-sanctuary/ | High | Draft flagged: write from Forest Department sources before publishing. | **Open** | Import notes. |
| A12 | Duplicate post: "Stay Close to Vaithamanidhi Perumal Temple…" published twice (second with `-2`), one copy in the wrong category (Nava Kailasam). | 2 URLs | Medium | One draft; both URLs redirect to it. | **Fixed by migration** | REDIRECT_MAP.md. |
| A13 | Overlapping articles (Tiruchendur 2022 short page vs 2026 guide; Nava Tirupati overview). | 2 pairs | Low | Short page redirects to the full guide; merge note on the draft. | **Fixed by migration** | — |
| A14 | Nearby-highlights cards repeat the same Navathirupathi description. | /nearby-highlights/ | Medium | New Destinations section uses one description per guide. | **Fixed by migration** | Duplicate-paragraph scan. |
| A15 | Nava Tirupati and Nava Kailasam spelt seven different ways (Navathirupathi, Nava Tirupathi, Navakailasam, Nava Kailayam…). | Site-wide | Low | Standard English forms: **Nava Tirupati**, **Nava Kailasam**. "Nava Kailayam" kept only where quoting the Tamil name. | **Fixed** in new UI and new titles; body text in drafts left for editors | See CORRECTION_LOG.md. |
| A16 | Commercial titles ("Stay Near … | Ananta Vihara") on informational articles. | 25 posts | Medium | Rewritten as information-first titles (e.g. "Vallanadu Wildlife Sanctuary: Complete Visitor Guide"). | **Fixed by migration** | Test asserts no draft title starts "Stay Near/Close". |
| A17 | Unsupported or conflicting facts: airport distance given as 30 km and as 35–40 km; temple timings without a source; "just 2 minutes away" claim. | Contact, posts | High | Not repeated in the new site. 181 such statements listed on the drafts for verification. | **Open** (editorial review) | `review_notes` on each draft. |
| A18 | Thin content (under 200 words). | 7 posts from 2022 | Medium | Drafts flagged "expand before publishing". | **Open** | Import notes. |
| A19 | Two broken images (`/wp-content/uploads/2022/01/123.jpg`, `signature.png`). | /about-us/ | Low | Not used in the new site. | **Fixed by migration** | HTTP 404 on 18 Dec. |
| A20 | ~170 thin tag archives and date archives indexed. | /tag/*, /2022/, /2026/* | Medium | 301 to /journal; not recreated. | **Fixed** | Redirect check. |
| A21 | Hostinger "reach" embed script on every page. | All pages | Low | Not present in the new site. | **Fixed by migration** | — |
| A22 | No Nava Kailasam 2nd-temple (Cheranmahadevi) article although the series numbers 1–9. | Content gap | Low | Temple record exists (unverified); article to be written. | **Open** | Content calendar shows it under "Needs verification". |

## B. New platform (this repository)

| # | Issue | URL / component | Severity | Correction | Status | Evidence |
|---|---|---|---|---|---|---|
| B1 | Old URLs with a trailing slash took two hops (308 then 301). | next.config.ts | High | Legacy rules match both forms; one generic slash rule for the rest (`skipTrailingSlashRedirect`). | **Fixed** | Redirect check: 0 multi-hop. |
| B2 | Inner-page heroes served the 2.5 MB original PNG/JPEG. | PageHero (`src/components/site/Section.tsx`) | High | Next.js image optimisation with `priority`. | **Fixed** | /temples LCP 14.9 s → 1.1 s (throttled mobile). |
| B3 | Map library (145 KB) downloaded on page load even when the map is far below the fold. | `LeafletMap.tsx` | Medium | Loads when the map is within 400 px of the viewport. | **Fixed** | Homepage transfer 687 → ~600 KB. |
| B4 | Unsourced transport distances ("Tirunelveli railway station — about 30 km", "airport 35–40 km"). Sources disagree. | Location section, `en.ts`/`ta.ts` | High | Distances removed; station and airport names kept. Re-add from verified coordinates. | **Fixed** | Source comparison in CORRECTION_LOG.md. |
| B5 | Listing pages jumped from h1 to h3. | /temples, /accommodation, /journal, collections | Low | Screen-reader h2 added. | **Fixed** | Crawl heading check. |
| B6 | Policy pages and /account reused the site-wide description/title. | /policies/*, /account | Low | Per-page description; /account titled and noindex. | **Fixed** | Crawl duplicate check. |
| B7 | A malformed id in an admin URL returned 500. | `src/server/http.ts` | Low | Database "invalid input" errors return 404. | **Fixed** | Browser test. |
| B8 | Duplicate React keys on the temple/festival editor. | `Records.tsx` | Low | Key includes the record id. | **Fixed** | Admin sweep: 0 console errors. |
| B9 | Homepage LCP 3.1 s on emulated slow 4G (target 2.5 s). Bandwidth-bound by ~600 KB transfer, mostly JavaScript. | / and /ta | Medium | Reduce client JS (motion/scroll libraries on the homepage). | **Open** | PERF table in TEST_RESULTS.md. |
| B10 | Content-Security-Policy allows `'unsafe-inline'` scripts (needed for Next.js inline scripts without nonces). | All pages | Medium | Move to nonce-based CSP. | **Open** | Response headers. |
| B11 | Project is not under version control; no CI. | Repository | High | Create the GitHub repository and the PR checks in PRODUCTION_DEPLOYMENT_CHECKLIST.md. | **Client action** | `git status`: not a repository. |
| B12 | External services not connected: Razorpay, Resend, WhatsApp, Supabase Auth/Storage, maps routing, Claude. | Integrations | High | Configure on staging and run the checks in TEST_RESULTS.md §6. | **Open** (unverified, not simulated) | Settings → Integrations shows "not configured". |
| B13 | All temple, festival and article records in the local database are demo records; production starts empty apart from the 31 imported drafts, 3 editorial drafts and 10 unverified Nava Kailasam temples. | Content | **Critical** for launch | Verify and publish real temples, festivals and the migrated articles before switching the domain. | **Open** | Content calendar "Needs verification". |
