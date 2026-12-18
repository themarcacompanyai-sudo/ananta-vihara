# Production deployment checklist

Do not switch anantavihara.com to the new site until every **Blocker** is ticked. Owner in brackets.

## Blockers

- [ ] **Old portal secured** (site owner): DEMO_MODE off, `admin` and `reception` passwords changed, sign-in history checked (SECURITY_AUDIT.md §1).
- [ ] **Client confirmations recorded** (owner): payment mode (30% advance vs pay at property), GST registration and rate, units per room type, "Family Suite" (exists or not), check-in/out times, cancellation and refund rules, official email and WhatsApp number, policy texts.
- [ ] **Property coordinates verified** in Settings → Property (enables maps and distances).
- [ ] **Content reviewed and published** (editorial lead): the 31 migrated articles, real temple records and festival records, each with official sources; Tamil reviewed where a Tamil page is wanted.
- [ ] **Redirect check passes on staging**: `node scripts/check-redirects.mjs https://<staging>` exits 0.
- [ ] **Integrations configured and tested on staging** (technical owner): Supabase (database, Auth, Storage bucket `media`), Razorpay (keys, webhook secret, webhook URL `/api/v1/webhooks/razorpay`), Resend, cron secret; one real booking paid, confirmed, cancelled and refunded end to end.
- [ ] **Staff accounts**: first Super Admin created in Supabase; others invited from Staff & Permissions; MFA required for administrators. No demo or old-portal accounts migrated.
- [ ] **Version control and CI**: repository created; pull requests run `npm run lint`, `npm run typecheck`, `npm test`, `npm run e2e`.
- [ ] **Backups**: Supabase point-in-time recovery on; one restore rehearsed.

## Environment (production)

- `APP_ENV=production`, `APP_URL=https://anantavihara.com`, `DATABASE_URL`, `SESSION_SECRET`, `CRON_SECRET`
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (server only)
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
- `RESEND_API_KEY`; optional `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`
- Optional: `ANTHROPIC_API_KEY`, `AI_MODEL`; `MAPS_PROVIDER` + key; `NEXT_PUBLIC_GA_ID`; `GOOGLE_SITE_VERIFICATION`; `GSC_SITE`, `GSC_ACCESS_TOKEN`; `SENTRY_DSN`
- Never set `AUTH_PROVIDER=dev` (the app refuses to start with it outside development).

## Steps

1. Apply migrations in order (`db/migrations/0001…0005`) to the Supabase database.
2. Load the migrated drafts: `npx tsx scripts/import-wordpress.ts` with `DATABASE_URL` set. Safe to re-run.
3. Deploy to Vercel staging with `APP_ENV=staging` (crawlers blocked automatically).
4. Run on staging: `npm run e2e` against staging, the redirect check, a real ₹1 test booking with Razorpay test keys, Lighthouse mobile on /, /temples, /accommodation (targets: performance ≥ 90 where practical, accessibility ≥ 95, SEO ≥ 95).
5. Editors publish reviewed content until the redirect check passes.
6. Switch DNS for anantavihara.com to Vercel; confirm SSL; set `APP_ENV=production`.
7. Immediately after: `/robots.txt` allows crawling, `/sitemap.xml` lists only real pages, the redirect check passes against https://anantavihara.com, a test booking succeeds, Razorpay webhook shows delivered.
8. Search Console: verify the domain property, submit `/sitemap.xml`, watch Coverage and Core Web Vitals for 4 weeks.
9. Keep the WordPress site's database export and media archive; decommission hosting after 30 days without 404 regressions. Shut down the old portal.

## Known non-blocking items

- Homepage LCP 3.1 s on emulated slow 4G; reduce homepage JavaScript.
- Nonce-based CSP to replace `'unsafe-inline'`.
- Migration runner causes whole-project file tracing in the build (warning only); scope the path or mark it `turbopackIgnore` to shrink the deployment.
- OpenStreetMap public tiles are for light use; switch to a provider tile service before heavy traffic.
- Replace the `wa.link` WhatsApp shortener with a direct `wa.me` link once the number is confirmed.
