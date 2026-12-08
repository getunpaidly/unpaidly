# Unpaidly: acceptance criteria and Payhip kit outline (8 Dec 2026)

## A. Acceptance criteria (first four features in build order: 2, 3, 1, 4)

### F2. WhatsApp number handling and per-client language
1. Input "+971 50 123 4567", "00971501234567", "0501234567" (with country UAE chosen) and "(050) 123-4567" all open wa.me/971501234567.
2. Spaces, dashes, brackets and a leading + or 00 are stripped; a leading local 0 is dropped only when a country is set.
3. A number under 8 or over 15 digits shows an inline error and the send button stays disabled.
4. Message text is URL-encoded: Arabic, Hindi, emoji, line breaks and "&" arrive intact in WhatsApp.
5. Each client stores its own language; changing it re-renders the message in that language and survives a reload.

### F3. Payment instruction blocks
1. Presets exist for IBAN/SWIFT, PayPal.me, UPI, Pix and "any URL"; each shows only its own fields.
2. The block is inserted into the message at the {payment} token in all 6 languages, with labels translated.
3. A URL field accepts only http(s) links; anything else shows an error and is not inserted.
4. IBAN field strips spaces and fails a basic checksum with a clear message (warns, does not block send).
5. Saved blocks persist locally, can be reused across invoices and edited or deleted.

### F1. Hindi plus editable templates with tokens
1. Hindi appears in the language list with templates for all reminder stages; list total is 6.
2. Tokens {client}, {invoice}, {amount}, {date}, {link}, {payment} are replaced with live values; unknown tokens are left visible and flagged.
3. User can edit any template per language and stage; edits persist and "reset to default" restores the original.
4. Arabic renders right to left in preview and in the sent message; Hindi renders with no broken glyphs on Android, iOS and desktop.
5. Amount and date follow the language's locale format and the chosen currency code.

### F4. Export, import and backup prompt
1. Export gives CSV and JSON files containing every invoice, client, stage and sent date.
2. Importing an exported file into an empty browser restores identical data (round trip test).
3. A malformed file shows an error and changes nothing; importing a duplicate id asks merge or skip.
4. A backup banner shows after 5 invoices or 14 days without export, and clears after an export.
5. Everything works offline with no network calls; check the network tab shows no data upload.

## B. Payhip kit outline (draft)

Base: Seat 3's ladders (EN and PT read; other 4 languages assumed same structure). Stages: 1 Friendly nudge (day 1-3), 2 Firm follow-up (day 7), 3 Final notice (day 14), 4 Demand letter (day 21+, letter format). Each ladder has a "template, not legal advice" footer.
Decisions (from parent, 8 Dec): app tokens are {client} {invoice} {amount} {date} {link} {payment}; the kit documents may use readable placeholders (e.g. {client_name}, {payment_link}). Demand letter is Day +30, so stages are +1, +7, +14, +30 (update Seat 3's "21+" wording and the "(14 days from the date of this letter)" deadline stays).
Note: the F1 criterion token list should read {client} {invoice} {amount} {date} {link} {payment}.

Product name: "Freelancer Invoice Reminder Message Pack" (no debt wording; avoid "debt", "collection" in the title and copy).

Contents
1. Quick start (1 page): how to pick a stage, how to send via WhatsApp, email or SMS.
2. Reminder ladder, 4 to 5 stages, in Arabic, Spanish, Portuguese, Hindi, French, English: about 25 to 30 messages, each with readable placeholders. Short WhatsApp version and longer email version.
3. Payment instruction snippets in each language (bank transfer, PayPal, UPI, Pix, link).
4. Demand letter, formal, in all 6 languages, with fill-in fields and deadline wording.
5. Small-claims starter pages for 3 jurisdictions to begin (suggest UAE, Egypt, US/UK) with official source links and a "not legal advice" line. Ship only countries we have sourced.
6. Follow-up tracker sheet (CSV, opens in Excel or Sheets) and a "what to do if they go silent" one-pager.
7. Link to the free Unpaidly web tool (free 5 invoices) as the cross-sell.

Quality gates: native-speaker review per language before sale; no claims of customers, sales or legal outcomes; brand email and name only; no Khaled name.

Price test: 5 vs 9 USD
- Reference prices: getpaychase $9/mo, InvoiceRelief $9/mo, PayChaser $19/mo, Unpaidly Pro $3.49/mo. A one-time $5 to $9 pack sits under one month of rivals.
- Run two Payhip listings (or switch price after a fixed window) with the same copy. Do not mix visitors.
- Metric: sales per 100 unique product-page visits, plus revenue per 100 visits. Payhip fees (read payhip.com/pricing 8 Dec 2026): Free plan 5% transaction fee, Plus 2%, Pro none, plus PayPal/Stripe processing fees. At $5 the fees take a larger share, so compare net revenue, not gross.
- Decision rule set before starting: 9 wins if conversion at 9 is at least 55% of conversion at 5 (equal revenue per visitor). Need roughly 300 visits per arm before reading; with fewer, call it undecided.
- Tag traffic by source with UTM links so we know where visitors came from.
- Pricing page shows the 5 or 9 price honestly; no fake discounts or countdowns.
