# Unpaidly API contract (v1)

Base: the Worker URL (`API_URL`). JSON in, JSON out. CORS allows only `ALLOWED_ORIGIN`. Auth: `Authorization: Bearer <session>`.
Times are milliseconds since epoch. Errors: `{ "error": "<code>" }`.

| Route | Auth | Body | Reply |
|---|---|---|---|
| GET /api/health | no | | `{ok:true}` |
| POST /api/auth/request | no | `{email}` | `{ok:true}` always (no account probing). 400 `bad_email`, 429 `rate_limited` (5 per hour per email) |
| POST /api/auth/verify | no | `{token}` | `{session, plan, email}`. 401 `invalid_or_expired`. Token: single use, 15 min. Session: 30 days |
| GET /api/me | yes | | `{email, plan}` |
| POST /api/invoices/sync | yes | `{invoices:[{id, client, clientEmail, phone, num, amt, cur, due, link, me, lang, paid, updatedAt, deleted}]}` max 500 | `{invoices:[...all, with updatedAt, deleted], rejected:[ids], limit}`. Newest `updatedAt` wins per id. Free plan: 5 open (unpaid) invoices, extra new ones come back in `rejected` |
| POST /api/invoices/:id/schedule | yes | none | `{scheduled:n}`. 400 `no_client_email`, `already_paid`, `recipient_opted_out`. 404 `not_found` |
| DELETE /api/account | yes | | `{deleted:true}` removes user, invoices, reminders, sessions, send log |
| GET /u?e=&s= | no | | Recipient opt-out (signed link in every reminder). Adds the address to the suppression list and cancels its pending reminders |

Reminder ladder: Friendly +1, Firm +7, Final notice +14, Formal request +30 days after the due date (see the table below). An already-overdue invoice gets only the latest applicable stage now.
Marking an invoice paid or deleting it cancels pending reminders.

## Abuse limits (all server side)
- Per user: 20 reminder emails per 24h (free), 200 (pro).
- Per recipient address: 2 per 24h across all users.
- Global: 200 reminder emails per 24h (Brevo free allows 300 sends/day in total, the rest is kept for sign-in emails).
- Over a cap the reminder waits and is retried hourly, it is not dropped.
- Every reminder carries a signed opt-out link. Opted-out addresses are never emailed and cannot be scheduled.
- Sign-in emails: 5 per hour per address. Same reply whether or not the address exists.
- Failed sends retry 3 times, then `failed`.


Security notes: CORS uses an exact allow-list (`ALLOWED_ORIGIN`, comma separated) and fails closed when it is unset. `UNSUB_SECRET` is required (16+ chars); without it no reminder is sent and /u returns 503. Opt-out cancels pending reminders only for the invoices (same user_id and invoice id) addressed to that email. Invoices over 8000 bytes of JSON or with an invalid due date or updatedAt are listed in `rejected` and never stored truncated.

## Reminder stages (same ladder as the app)

| Stage | Name | Sent at | Text |
|---|---|---|---|
| 1 | Friendly | due date + 1 day | friendly reminder |
| 2 | Firm | due date + 7 days | firm follow-up |
| 3 | Final notice | due date + 14 days | final notice, payment within 7 days |
| 4 | Formal request | due date + 30 days | "Formal payment request: invoice N", pay within 14 days |

This matches `index.html` (Day +1 Friendly, +7 Firm, +14 Final notice, +30 Formal request). A test reads `index.html` and fails if the two drift apart.
Re-scheduling an invoice never creates or sends a stage that was already sent; only unsent stages are rescheduled.
Templates only, not legal advice. A Worker answers at https://unpaidly-api.unpaidly.workers.dev/api/health (checked 9 Dec 2026 10:42 Dubai), but it is an older build than this branch and is not called by the app. Email sending is off.
