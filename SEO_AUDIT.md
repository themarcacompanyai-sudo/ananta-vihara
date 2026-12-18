# SEO audit

Date: 18 December 2026. New site checked on a production build (59 pages crawled, English and Tamil).

## Information architecture

Primary navigation leads with information: Temples, Festivals, Pilgrimage Guides, Travel Journal, Experiences, About; Accommodation and "Book your stay" come last. Booking prompts appear inside content (festival pages show rooms actually free for the festival dates; articles end with a stay link).

| Route | Purpose |
|---|---|
| `/temples`, `/temples/[slug]` | Temple directory and profiles (only verified, published records are public) |
| `/festivals`, `/festivals/[slug]` | Festival calendar (only verified records with an official source) |
| `/pilgrimage-guides/[slug]` | Circuit guides (Nava Tirupati, Nava Kailasam) |
| `/destinations/[slug]` | Nearby places (sanctuaries, falls, beaches) |
| `/travel-guides/[slug]` | Practical travel advice |
| `/journal/[slug]` | Temple guides and other articles |
| `/ta/…` | Tamil versions; a Tamil URL is published only after Tamil review |

## Technical checks (crawl results)

| Check | Result |
|---|---|
| Broken internal links or images | 0 of 103 targets |
| Unique `<title>` | Yes, except the noindex /account (fixed) |
| Meta description present | 59/59; generic ones on policy pages fixed |
| Canonical | On every indexable page, self-referencing; absent only on noindex pages (/account, /book) |
| hreflang en / ta / x-default | On every indexable page; an article without reviewed Tamil lists English only, by design |
| One `h1` per page | 59/59 |
| Open Graph title | 59/59 |
| Structured data | Valid JSON on every page. Homepage: LodgingBusiness. Temple: HinduTemple + TouristAttraction. Festival: Event. Article: Article. Every detail page: BreadcrumbList. Demo records emit none and are noindex (checked on real records by temporarily publishing one of each). |
| `robots.txt` | Disallows everything unless `APP_ENV=production`; production allows all except /admin, /api, /account, /book, /booking and shared itineraries (and their /ta forms) |
| `sitemap.xml` | Published, non-demo pages only, with en/ta alternates |
| Images | Next.js optimisation (AVIF/WebP, responsive sizes); all `<img>` have alt text |
| Mobile | No horizontal overflow at 390 px on any page |
| Redirects | 232 old URLs mapped (REDIRECT_MAP.md) |
| Search Console verification | `GOOGLE_SITE_VERIFICATION` supported; owner must add it |

## Content

- 31 old articles migrated as drafts with information-first titles (CORRECTION_LOG.md). They become indexable only after review.
- 7 old articles are under 200 words and flagged to expand.
- 181 factual statements in the old articles are listed for verification (timings, distances, prices, dates).
- Spelling standardised to "Nava Tirupati" and "Nava Kailasam".
- No misleading location claims in the new site; distances appear only when computed from verified coordinates (straight-line distances are labelled as such).

## Remaining SEO work

1. Review and publish the 31 migrated articles (blocks the redirect cut-over).
2. Verify and publish real temple and festival records with official sources (none are public yet).
3. Verify the property coordinates in Settings so maps and distances appear.
4. Tamil review for each article; until then Tamil URLs are not published.
5. 16 pages have descriptions outside 70–170 characters (collection pages, demo records); tune when real content is in.
6. Search Console: add the property, submit `/sitemap.xml`, monitor 404s after cut-over.
7. One temple title exceeds 65 characters (`Rettai Tirupathi (North) — Aravindalochanar Temple`); acceptable, shorten if it truncates in results.
