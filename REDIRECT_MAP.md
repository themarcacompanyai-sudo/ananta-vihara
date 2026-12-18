# Redirect map — anantavihara.com (WordPress) → new site

Source of truth: `src/lib/legacy-redirects.ts` (wired in `next.config.ts`). Inventory: the four live sitemaps on 18 December 2026, 232 unique URLs, saved in `db/import/legacy-urls.txt`.

All redirects are **301, single hop**, with or without the old trailing slash. Tamil URLs did not exist on the old site.

## Rules

| Old | New | Count |
|---|---|---|
| 32 article URLs (`/stay-near-…/`, `/courtallam-falls/` …) | The matching imported guide under `/journal/`, `/pilgrimage-guides/` or `/destinations/` | 32 (2 duplicates share a target) |
| `/room/villa/`, `/room-type/villa/` | `/rooms/villa` | 2 |
| `/room/single-ac-room/`, `/room-type/single-ac-room/` | `/rooms/single-ac-room` | 2 |
| `/rooms/`, `/aminities/`, `/search-result/`, `/hotel-search/`, `/cart/`, `/checkout/` | `/accommodation` | 6 |
| `/about-us/`, `/gallery/`, `/thank-you/` | `/` | 3 |
| `/terms-conditions/`, `/hotel-term-condition/` | `/policies/terms` | 2 |
| `/cancellation-policy/` | `/policies/cancellation` | 1 |
| `/privacy-policy/` | `/policies/privacy` | 1 |
| `/blogs/` | `/journal` | 1 |
| `/nearby-highlights/` | `/destinations` | 1 |
| `/temple-timings/` | `/temples` | 1 |
| `/category/temples/` | `/temples` | 1 |
| `/category/nava-tirupathi-temples/`, `/category/nava-kailasam-temples/` | `/pilgrimage-guides` | 2 |
| `/category/nearby-attractions/` | `/destinations` | 1 |
| `/tag/*` | `/journal` | ~170 |
| `/2022/`, `/2026/…` date archives, `/author/*`, `/feed` | `/journal` | 5+ |
| `/sitemap.rss`, `/sitemap_index.xml`, `/wp-sitemap.xml`, `/*-sitemap.xml` | `/sitemap.xml` | 4+ |
| `/contact/`, `/account/` | same page without the slash (308) | 2 |
| `/?wpr_templates=…`, `/?wpr_mega_menu=…` (theme internals) | not redirected: the homepage answers; not in the new sitemap | 3 |

The full article list, old title → new title and URL, is in `src/lib/legacy-redirects.ts`.

## Verification

```
node scripts/check-redirects.mjs https://<staging-host>
```

Result on 18 December 2026 against a local production build:

- 200 URLs: one 301 to a page that returns 200
- 0 not redirected, 0 multi-hop
- 32 article targets return 404 **until their drafts are reviewed and published**

Spot check after temporarily publishing one imported draft: `/nava-tirupati-temples/` → 301 → `/pilgrimage-guides/nava-tirupati-temples` → 200, listed in `/sitemap.xml` (then reverted to draft).

## Cut-over rule

Switch the domain only when the checker exits 0 against staging, i.e. all 32 migrated articles are published. If an article cannot be made accurate in time, change its rule's destination to the nearest hub (`/temples`, `/pilgrimage-guides` or `/destinations`) and record it here, instead of letting it 404.

After the switch: submit the new sitemap in Search Console, keep the redirects for at least a year, and watch the Coverage report for 404s.
