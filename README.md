# Ananta Vihara

English and Tamil temple discovery, pilgrimage planning and accommodation for Thirukolur. English pages live at the root. Tamil pages use /ta. Staff sign in at /admin/login.

## Local setup

Use Node 22 and npm. Run `npm ci`, copy .env.example to .env.local only when no local environment exists, then run `npm run dev`. Open http://localhost:3000. The first request creates an embedded PostgreSQL database under .data/pglite. Development includes fictional records. Never point development at the production database or expose development sign-in to the internet.

For an isolated session set PGLITE_DIR=:memory: and leave DATABASE_URL unset. Restarting discards that session. Preserve any existing .data folder. The production build needs access to Google Fonts.

## Checks

Run `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build`. Install a Chromium runtime with `npx playwright install chromium` and run `npm run e2e`. Playwright starts a separate production build on loopback port 3487 with development fixtures and an in-memory database. Never reuse a running production server for these tests.

## Project map

- src/app/[lang] contains server-rendered public routes. next.config.ts maps unprefixed English sections. Add new public sections there.
- src/app/admin contains protected pages. src/app/api/v1 contains HTTP handlers. Review privileges in src/lib/domain/rbac.ts.
- src/server/services contains inventory, pricing, booking, editorial and reporting logic. Money is stored in paise. Stay dates use Asia/Kolkata and exclude the checkout night.
- db/migrations contains ordered PostgreSQL migrations. db/local and db/seed are development-only.
- [Deployment](DEPLOYMENT.md), [staff operations](OPERATIONS.md), [editorial workflow](DISCOVERY.md) and [launch decisions](LAUNCH.md) cover handover. [Design and motion](CINEMATIC.md) explains the design tokens, motion system and Cinematic Media Studio.
