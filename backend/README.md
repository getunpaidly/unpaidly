# Unpaidly API (Cloudflare Worker + D1)

Optional accounts for the local-first app: magic-link sign-in, invoice sync, scheduled reminder emails.
No password, no card. Free plan: 5 invoices (server enforced). Pro flag is a column, set by hand until payments exist.

Routes: POST /api/auth/request, POST /api/auth/verify, GET /api/me, POST /api/invoices/sync,
POST /api/invoices/:id/schedule, DELETE /api/account, GET /api/health.
Cron (every 15 min) sends due reminders: Friendly +1, Firm +7, Final notice +14, Formal request +30 days after the due date. Overdue invoices get only the latest applicable stage at once.

Test: `npm test` (Node 22+, uses node:sqlite as a D1 stand-in).
Status: a Worker answers health checks at https://unpaidly-api.unpaidly.workers.dev (checked 9 Dec 2026); it is an older build than this branch. Email sending stays off until a Brevo sender is verified (no FROM_EMAIL / BREVO_API_KEY set). Nothing in index.html calls it yet. No live release before QA sign-off.

## Client (../sync.js)
Opt-in, not loaded by index.html until QA. `UnpaidlySync.signIn(email)`, `completeLoginFromUrl()` on page load, `syncNow()`, `autoSend(id)`, `signOut()`, `deleteAccount()`. Local-first: with no session nothing is sent. Sync times are in ms (server stores ms, newest write wins; deletes travel as tombstones).

## Local QA
`node --experimental-sqlite dev-server.mjs` runs the API on http://localhost:8787 with no accounts. Sign-in links and reminder emails print to the console, nothing is sent.
