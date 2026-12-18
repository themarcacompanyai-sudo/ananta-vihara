# Security audit

Date: 18 December 2026.

## 1. Old management portal — Critical, client action required

ananta-vihara-app.vercel.app/login publicly shows:

> Quick-fill demo accounts · Administrator **[username / password redacted]** · Front Desk **[username / password redacted]** · Only visible because DEMO_MODE is on.

(The credentials are redacted in this public repository; they are visible on the old portal's login page itself.)

Its source code is not in this repository, so it cannot be fixed here. The credentials were **not** tried. Do this now:

1. Unset `DEMO_MODE` in the Vercel project (or Settings → General) and redeploy.
2. Change both passwords, and any other account using them.
3. Check sign-in and change history for unknown activity; if it holds real guest data, treat this as a possible data exposure.
4. Once the new admin is live, export what is needed and shut the old app down (or put it behind Vercel password protection).
5. Do **not** migrate its accounts or passwords. New staff accounts are invitation-only (below).

## 2. New platform — results

| Area | Check | Result |
|---|---|---|
| Admin APIs | Unauthenticated GET/POST/PATCH/PUT/DELETE on all 44 admin routes (220 requests) | All refused (401/403/405), except sign-in, password reset, password change and two-factor setup, which must accept anonymous requests. Password change and two-factor setup check for a signed-in user before acting (code reviewed; locally they stop earlier with "not configured", because Supabase Auth is not set up) |
| CSRF | Cross-origin write to an admin API | 403 (same-origin check on every admin write) |
| Roles | Pages and APIs as each of 6 roles | Each role reaches exactly its permitted pages; receptionist gets 403 on payments, rates, finance reports and staff; content editor gets 403 on bookings and guests |
| Guest data | Booking API, invoice and booking page without the secret token | 404 (no hint that the booking exists) |
| Demo accounts | Dev sign-in with `APP_ENV=staging` or `production` | Refused at start-up ("AUTH_PROVIDER=dev is not allowed outside development") |
| Demo data | Seed loading | Only into the local embedded database in development; never into `DATABASE_URL` |
| Database | Row Level Security | Enabled on all 47 tables. Public read policies only for published rooms, verified temples/festivals, published articles, verified reviews. No policies on guests, bookings, payments, staff: unreachable with the public key |
| Secrets | Hard-coded keys in source, SQL, scripts | None found; `.env*` and `.data/` are git-ignored |
| Headers | Production response | HSTS (2 years, preload), CSP, X-Frame-Options SAMEORIGIN, nosniff, Referrer-Policy, Permissions-Policy; no X-Powered-By |
| Payments | Razorpay signature checks | Checkout and webhook HMACs verified; tampered or wrong-amount events rejected; webhook processing idempotent (tests) |
| Rate limits | Admin sign-in | 10 attempts / 15 min per IP, stored in Postgres (hit during testing) |
| Staff accounts | Registration | No public registration; invite-only; only a Super Admin can grant Super Admin or Administrator; at least one active Super Admin always remains; nobody can change their own roles |
| MFA | Two-factor | Supported (Supabase TOTP); can be required per staff account |
| Audit trail | Staff changes | Every write is recorded with actor, IP, before and after |
| Uploads | Media library | Type checked from file bytes (JPEG/PNG/WebP only), 8 MB limit, random names |
| Errors | Malformed ids | Return 404, not 500 (fixed) |

## 3. Open items

| Item | Severity | Action |
|---|---|---|
| CSP permits `'unsafe-inline'` scripts | Medium | Move to nonce-based CSP |
| Supabase Auth, Storage and MFA not tested against a real project | High | Run the staff sign-in, password reset and MFA steps on staging |
| Backups and restore not rehearsed | High | Enable Supabase PITR; do one restore to a scratch project |
| No version control or CI | High | Create the repository; require lint, typecheck, tests and e2e on pull requests |
| Analytics consent and data retention | Medium | Decide and document before enabling GA4 |
| Old portal | Critical | Section 1 |
