# Deploy runbook (free tiers, no card)

Deployment procedure vs verified deployment:
- 10 Dec 2026: Cloudflare Workers Builds is connected to this repo (production branch main, root directory backend, deploy command `npx wrangler deploy`). A push to main under backend/ deploys the Worker. Cron trigger is OFF in wrangler.toml. Deployment result is recorded in the PR #5 / issue thread, not here, until verified.
- Health check 9 Dec 2026 10:42 Dubai: https://unpaidly-api.unpaidly.workers.dev/api/health returned HTTP 200 {"ok":true}. That build is older than this branch (static CORS origin). Code version in production is otherwise unverified.
- Verified deployment of this branch head: NONE in this repo. No evidence (health-check output, dashboard screenshot without secrets) is attached yet. Treat the Worker and D1 as not deployed until section C is run and its output is posted on the PR.
- Unverified claim from the previous revision of this file: a Worker `unpaidly-api` and D1 `unpaidly-db` were created on the brand Cloudflare account. This was not checked by QA or the owner.
- Required config (the Worker refuses to send mail or serve opt-out links without it): `UNSUB_SECRET` (16+ random characters, no default) and `ALLOWED_ORIGIN` (exact origin of the app, for example https://getunpaidly.github.io; if unset, CORS sends no allow-origin header).
- Before ANY deploy, compare the live D1 schema with `schema.sql`: run `npx wrangler d1 execute unpaidly-db --remote --command "SELECT name, sql FROM sqlite_master WHERE type IN ('table','index') ORDER BY name"` and diff it against `schema.sql`. Not done yet (no live D1 read has been made). Reminder status now also uses the value `sending` (a TEXT column, no schema change).
- Optional config `PAY_LINK_HOSTS` (comma separated, for example `paypal.me`): reminder emails keep a pay link only if it is https and its host is the domain of the sender's sign-in email (or a subdomain) or is listed here. `GLOBAL_LOGIN_CAP_HOUR` (default 10) caps sign-in emails per hour. Cron runs handle 5 reminders; one sync call handles 12 invoices (the client sends chunks of 12). These keep each invocation under the D1 Free limit of 50 queries.
- Not done: Brevo (email sending). Do not enable Brevo, FROM_EMAIL, BREVO_API_KEY or the cron trigger until QA passes and the owner approves an external service.

Free limits checked 2026-12-08: Brevo Free = 300 email sends per day (https://help.brevo.com/hc/en-us/articles/208580669-FAQs-What-are-the-limits-of-the-Free-plan). Cloudflare D1 Workers Free = 5M rows read/day, 100k rows written/day, 5 GB storage (https://developers.cloudflare.com/d1/platform/pricing/); Workers Free = 100,000 requests/day (https://www.cloudflare.com/plans/developer-platform/). Re-check before relying on them.

## A. Brevo (email sending)
1. Sign up at brevo.com with the brand email, Free plan. Verify email and any SMS code.
2. Brevo > Senders: add the brand sender address and confirm it from the inbox. (A domain with SPF/DKIM delivers better; without one, mail may land in spam.)
3. Brevo > SMTP & API > API keys: create a key named unpaidly. Keep it in the vault, never in the repo.
4. Cloudflare > Workers > unpaidly-api > Settings: add variable FROM_EMAIL (the verified sender) and secret BREVO_API_KEY.

## B. Redeploy from the CLI (optional)
```
cd backend
npx wrangler login
npx wrangler d1 execute unpaidly-db --remote --file schema.sql
npx wrangler secret put BREVO_API_KEY
npx wrangler secret put UNSUB_SECRET    # any 32+ random chars
npx wrangler deploy
```

## C. Smoke test (no real clients)
1. `curl https://unpaidly-api.unpaidly.workers.dev/api/health` gives `{"ok":true}`.
2. POST /api/auth/request with the brand email, open the emailed link token, POST /api/auth/verify.
3. Sync one invoice whose clientEmail is a test inbox the team owns, schedule it, wait for the 15-minute cron, check the email and its opt-out link.
4. Click the opt-out link, confirm a second schedule gives `recipient_opted_out`.
5. DELETE /api/account, confirm D1 is empty (`wrangler d1 execute unpaidly-db --remote --command "select count(*) from users"`).

## D. Go live (after QA sign-off only)
Load sync.js in index.html with `window.UNPAIDLY_API` set, add the sign-in button. Rollback: remove the script tag (the app is local-first and unaffected), delete the Worker in the dashboard to stop the API.
