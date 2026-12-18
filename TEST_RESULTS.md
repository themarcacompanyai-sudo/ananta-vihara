# Test results

Run on 18 December 2026 against this repository (Next.js 16.5.3, local embedded Postgres, Chrome). External services were **not** configured; anything that depends on them is reported as unverified, never simulated.

## 1. Automated suites

| Suite | Command | Result |
|---|---|---|
| Type check | `npm run typecheck` | Pass |
| Lint | `npm run lint` | Pass (0 problems) |
| Unit + integration (Vitest) | `npm test` | **71 passed** (9 files) |
| End-to-end (Playwright, production build, fresh database) | `npm run e2e` | **9 passed** |
| Production build | `npm run build` | Pass (4 warnings: whole-project file tracing from the migration runner; harmless, see deployment checklist) |

## 2. Booking and payments (Task 6)

| Workflow | Evidence | Status |
|---|---|---|
| Room search and availability from the database | Integration: "returns server-priced quotes", "marks rooms over capacity" | Pass |
| Price calculation (nightly rates, seasonal, extra guests, tax, advance rounding) | Unit: 9 pricing tests, incl. the brief's ₹10,000 / 30% example | Pass |
| Reservation creation with payment hold | Integration + e2e guest booking | Pass |
| No double booking (same unit, overlapping dates; concurrent last-unit attempts; database constraint) | Integration: 4 tests | Pass (PGlite serialises transactions; repeat the concurrency test on Supabase staging) |
| Expired holds release the room | Integration | Pass |
| Payment order creation | Live call returns 503 "not configured" without Razorpay keys | **Unverified** |
| Payment verification (checkout signature) | Unit: HMAC verified, tampering rejected | Pass (logic); **live Razorpay unverified** |
| Webhook validation, idempotency, wrong amount, failed payment | Integration: 4 webhook tests | Pass (logic); **live delivery unverified** |
| Duplicate payment protection | Integration: "confirms on captured payment exactly once" | Pass |
| Late payment after the room was taken → refund flag | Integration | Pass |
| Booking confirmation, invoice PDF | Integration + browser (invoice issued for walk-in) | Pass; **email/WhatsApp delivery unverified** |
| Admin reservation view, check-in/out, record payment, refund entry | Browser test as Super Admin; Receptionist sees no money controls | Pass |
| Cancellation and refund policy (24 h window) | Integration + browser | Pass; **Razorpay refund API unverified** |
| Front-desk date rules (no check-in outside the stay) | Unit: 6 tests | Pass |

## 3. Links and pages

- Crawl of 59 public pages (EN + TA), 103 internal link and asset targets: **0 broken**, 0 console errors.
- All 24 admin pages as each of the 6 roles: correct access, 0 broken sidebar links, 0 console errors.
- Legacy redirects: 232 old URLs; 200 single-hop to a live page, 32 waiting for article publication, 0 multi-hop (`scripts/check-redirects.mjs`).

## 4. SEO metadata

See SEO_AUDIT.md. Unique titles and descriptions, canonical, hreflang, one h1, Open Graph on all indexable pages; JSON-LD types confirmed on real records (HinduTemple, Event, Article, BreadcrumbList, LodgingBusiness).

## 5. Mobile, Tamil, accessibility

| Check | Result |
|---|---|
| Horizontal overflow at 390 px | 0 pages |
| Tamil pages load Noto Serif Tamil / Noto Sans Tamil | All Tamil pages |
| Typography sizes (desktop / mobile) | Hero 100 / 46 px, page titles 76 / 38 px |
| `lang` attribute, `<main>`, skip link | All pages |
| Images without alt | 0 |
| Unlabelled form controls | 0 (the only hit is the hidden anti-spam field, correctly hidden from assistive tech) |
| Unnamed links/buttons | 0 |
| Heading order | Fixed on 8 listing pages |
| Reduced motion | Animations disabled under `prefers-reduced-motion` (CSS) |

Not run: a full WCAG audit with axe or Lighthouse (not installed in this environment) and colour-contrast measurement. Run Lighthouse on staging; target accessibility ≥ 95.

## 6. Performance

Production build, mobile emulation (390 px, DPR 2), CPU ×4, 1.6 Mbit/s with 150 ms latency, second load:

| Page | LCP before | LCP after | CLS | Blocking time | Transfer |
|---|---|---|---|---|---|
| / | 3.07 s | 3.06 s | 0.000 | 102 ms | 598 KB |
| /ta | 3.05 s | 3.04 s | 0.000 | 132 ms | 638 KB |
| /temples | 15.79 s | **1.09 s** | 0.000 | 156 ms | 466 KB |
| /accommodation | 3.67 s | **1.42 s** | 0.000 | 147 ms | 561 KB |
| /rooms/villa | 1.43 s | 1.43 s | 0.000 | 173 ms | 531 KB |
| /festivals | 4.45 s | **1.33 s** | 0.000 | 95 ms | 463 KB |
| /journal | 4.64 s | **1.28 s** | 0.000 | 96 ms | 497 KB |
| /contact | 4.39 s | **1.28 s** | 0.000 | 142 ms | 468 KB |

Target LCP < 2.5 s and CLS < 0.1: met everywhere except the homepage (3.1 s), which is limited by ~600 KB of transfer on this throttled profile. Lab numbers; confirm with field data (Search Console Core Web Vitals) after launch.

## 7. Security

See SECURITY_AUDIT.md: 220 unauthenticated admin API requests refused, cross-origin write refused, guest data hidden without token, dev sign-in refused outside development, RLS on all 47 tables, no secrets in source.

## 8. Not verified (needs credentials or staging)

Razorpay orders, checkout, webhooks and refunds · Resend email · WhatsApp Business · Supabase Auth sign-in, password reset, MFA · Supabase Storage uploads · Google/Mapbox routing · Claude concierge and article drafting · Search Console and GA4 · concurrency on real Postgres · backup restore.
