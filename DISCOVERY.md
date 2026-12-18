# Discovery publishing

Apply migrations 0004 and 0005 in order to an existing PostgreSQL installation. Embedded PGlite runs pending migrations automatically. Migration 0005 adds three unpublished drafts. Existing articles need an approval identity and a verified source to remain public. Existing festivals need a verification timestamp and an official URL or verified official reference. Audit older records before rollout.

Use APP_URL for the public origin. Only APP_ENV=production permits crawling. Check /robots.txt and /sitemap.xml after deployment. English lives at the root and Tamil under /ta. The categories pilgrimage-guides, travel-tips and local-experiences own the pilgrimage-guides, travel-guides and destinations URLs respectively. Other categories use journal.

## Review

In /admin/articles enter a topic, HTTPS sources, checked facts and image notes. AI drafting uses ANTHROPIC_API_KEY and AI_MODEL and sends the topic and notes to Anthropic. It does not fetch or independently authenticate URLs. Compare every claim and translation against source material. Reject to revise. Approval and publication are separate administrator actions. Withdraw before editing a live article.

Use /admin/temples and /admin/festivals as an administrator. Verify source authority, translation, coordinates and opening periods manually. Keep the same festival slug when replacing last year's dates with the next official announcement. No date forecasting or automatic rollover occurs. Review rights for local images before launch.

## Measurement

Set GOOGLE_SITE_VERIFICATION and NEXT_PUBLIC_GA_ID for site ownership and GA4. Rebuild after changing public variables. For /admin/analytics set GSC_SITE to the exact Search Console property (including the trailing slash for a URL property) and GSC_ACCESS_TOKEN to a server-only OAuth token with read access. Provide token renewal externally. The report shows up to 25,000 query/page pairs before filtering. Missing data is not treated as zero demand.

First-party conversion events count successful stay-related contact submissions and reservations created in the browser. They do not reconcile payments. Search referrals are estimates based on landing referrer or organic campaign medium. Returning visits use a browser storage flag and a new tab session. Review analytics consent requirements and retention before enabling production collection.

## AI blog drafts

Open /admin/ai-studio with article management and AI generation permissions. Pick Spiritual Travel for a /journal URL or choose a guide category. Check the generated slug and provide verified facts, recommendations and HTTPS references. Add image notes only when you have a photo. Claude sees the topic, category and notes. Source URLs are stored with the draft and are not fetched or supplied to the model. Check each claim, the Tamil text and suggested links before submitting for review.

For hosted generation set ANTHROPIC_API_KEY and AI_MODEL to a model enabled for the account. For local development only, BLOG_CLAUDE_BIN can point to a signed-in Claude Code executable supporting restricted mode. This uses that local account's quota. The API key takes priority. Run development on loopback only with `npm run dev -- -H 127.0.0.1`. Never expose development sign-in to a network. If VS Code updates the extension, update the binary path. Remove BLOG_CLAUDE_BIN to turn off local CLI use. The studio limits each staff account to ten generation attempts per hour.
