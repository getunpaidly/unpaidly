# Competitors: invoice payment-chasing tools

Baseline and last completed watch: 8 Dec 2026 (Seat 2, competitor and pricing analyst). See section 11 for exactly what was re-confirmed. Prices are USD unless marked. "V" = read on the vendor's own page. "S" = secondary source only (a roundup, not re-checked), treat as unverified.

## 1. Direct competitors (small, freelancer-focused)

| Tool | Free plan | Paid | Channels | Pay link | Source |
|---|---|---|---|---|---|
| NudgeBill | 3 active invoices, 3 reminders each (day 0, 3, 7) | Pro: free 3 months, then $5/mo ("founding member"), unlimited invoices, 5 reminders | Email | Stripe "Pay Now" | V https://www.nudgebill.com/ |
| Nudge Billing (different company) | 5 invoices a month | Pro $9/mo | Email | not stated | V https://nudgebilling.com/ |
| PayChaser | 5 active invoices, basic reminders | $19/mo, 100 invoices, automation rules, WhatsApp reminders | Email, WhatsApp (paid) | Stripe, plus custom links | V https://trypaychaser.com/ |
| InvoiceRelief | none, 14-day trial | $9/mo, one plan | Email and WhatsApp, sequence day 1/7/15/30/45 | not stated | V https://www.invoicerelief.com/ |
| getpaychase | 30-day free trial | from $9/mo or INR 50/mo | WhatsApp, email, SMS drafts; "multi-language templates"; you approve each message | bank, PayPal, UPI, Razorpay | V https://www.getpaychase.com/ and /pricing |
| ChaseDue (India) | "Free forever" tier (limits not stated) | INR 299/mo and INR 599/mo | WhatsApp Business API, email | Razorpay, UPI | V https://www.chasedue.com/ |
| Nudgeflow (India) | not stated | not stated | Email, WhatsApp, SMS | Stripe or manual bank/PayPal | V https://www.nudgeflow.in/ |
| waslpay (Iraq) | not stated | not stated | WhatsApp, "Pay online" button | online pay | V https://waslpay.app/ |
| Riffit (India) | not verified | WhatsApp sending is a Pro feature | PDF by email, WhatsApp on Pro | UPI | V https://www.riffit.in/ |
| Babara | 3 invoices at a time | Solo $12/mo (15), Pro $29/mo (unlimited) | Email; reminders in English, German, French plus 5 AI-translated languages | pay page (card, bank, PayPal) | V https://babara.app/pricing |
| Uaryn | 3 invoices a month | Pro $9/mo | Email | Stripe | V https://uaryn.com/ ; plan prices S https://babara.app/compare/best-invoice-reminder-tools |
| Dunningly | 3 clients, 15 invoices, 50 sends a month | Starter EUR 9, Pro EUR 19 (early-launch prices) | Email | link | S (same roundup); site https://www.dunningly.app/ |
| Paidly (chasing-invoices.com) | free tier, GBP | not read | Email | not read | partial V https://chasing-invoices.com/pricing |

## 2. Invoicing suites with reminders built in

| Tool | Price | Source |
|---|---|---|
| Invoice Ninja | Free plan; Pro $14/mo or $140/yr | V https://invoiceninja.com/pricing-plans |
| Wave | Starter free; Pro $19/mo or $190/yr (late-payment reminders on Pro); card fee 2.9% + $0.60 | V https://www.waveapps.com/pricing |
| Zoho Invoice | Free, reminders included | S Babara roundup |
| FreshBooks | Lite $23, Plus $43 (US); reminders on all plans | S Babara roundup |
| Xero | from $27/mo (US) | S Babara roundup |

## 3. Credit-control platforms (not our buyer)

| Tool | Entry price | Source |
|---|---|---|
| InvoiceSherpa | $49/mo (14-day trial) | V https://www.invoicesherpa.com/pricing |
| Paidnice | $69/mo Essentials; SMS $0.10 each; email, SMS, WhatsApp | V https://www.paidnice.com/pricing |
| Chaser | from $259/mo (US Compact), GBP 199 monthly | S https://www.chaserhq.com/chaser-pricing (search excerpt), Capterra |
| Kolleno | Business Pay about $545-650/mo | S https://www.kolleno.com/pricing/ (search excerpt) |

## 4. What this means for Unpaidly

Facts:
- NudgeBill (the named competitor) is cheaper to enter than the plan we compare against: free tier is 3 invoices, Pro is $5/mo after a 3-month free period. Our Free (5 invoices) beats its free tier. Our proposed Pro $3.49/mo would be below $5, but the founding offer gives them 3 free months. Pro is not on sale on the live Unpaidly page.
- The "WhatsApp is open ground" assumption is no longer true. At least 7 small tools list WhatsApp reminders: PayChaser ($19, paid tier), InvoiceRelief ($9), getpaychase ($9, multi-language), ChaseDue, Nudgeflow, waslpay, Riffit. Most are India or Iraq targeted, or email-first with WhatsApp paid.
- I found no local-first, no-signup invoice tracker in this review. Several standalone generators do not require signup; see section 6.
- Our live page offers 5 languages (English, Arabic, Spanish, Portuguese, French). The brief says 6 including Hindi: Hindi is not live yet. https://khaledelsayedsoliman-ux.github.io/invoice-chaser/
- The live page says nothing is sent automatically. Some paid competitors automate sending, while getpaychase requires approval. Manual sending is both a tradeoff and part of the privacy pitch.
- The live page compares to "NudgeBill Pro $5/mo, Invoice Ninja Pro $14/mo, InvoiceSherpa from $49/mo". Those three match what I read, so the comparison line is accurate. It omits the cheaper rivals ($9 tier tools, Babara free).

Unverified, do not claim: that NudgeBill is "English/email only" (their page shows English and email reminders, I found no language list either way); languages of getpaychase beyond the named English and Hindi templates (section 9); ChaseDue free limits; prices marked S.

Gaps we can own (supported by the table): (1) no signup, data stays in the browser; (2) 5 to 6 languages inside the chasing flow (demand letters exist elsewhere, see section 6); (3) works with any payment link or method, not only Stripe or Razorpay; (4) lowest paid price in the set if Pro ships at $3.49 (next lowest: NudgeBill $5, then the $9 group).
Risks: manual sending versus competitors' automation; many tools now say WhatsApp; getpaychase already pitches multi-language and "approve before send".

## 6. Update 8 Dec 2026 (tiers, no-signup, demand letters)

ChaseDue (https://www.chasedue.com/help): Free plan is free forever, no card. It includes creating invoices, tracking payments and MANUAL WhatsApp reminders: "Chase Payment" opens a pre-written WhatsApp message with the invoice details and a payment link, sent from the user's own number. Pro INR 299/mo adds automated reminders and unlimited clients (so Free has a client cap, number not stated). Max INR 599/mo. Launch offer "first 10 customers, 3 months". Needs an account (dashboard). Tax invoices are India GST only. This is the same click-to-send WhatsApp wedge as ours, in India with INR and Razorpay/UPI.

getpaychase (https://www.getpaychase.com/pricing): no free plan, 30-day unlimited trial without card, then Monthly INR 50 or $9, Quarterly INR 100 or $19. Sign-up needed ("Sign up in under two minutes"). Tracks retainers, rent and vendor dues as well as invoices. "Multi-language" is claimed but no language list on the page I read.

No signup needed, tested by reading pages:
- NudgeBill free tools page: invoice generator and late-fee calculator, "No signup required" (https://www.nudgebill.com/tools). The reminder product itself needs an account.
- SnapBilly letter tool: 3 reminder letters a day, no account, no card, small watermark on the PDF (https://snapbilly.com/tools/payment-reminder-letter). Reminders in the app are Pro and automatic.
- GetInvoicePDF: invoice, late-fee and demand-letter generator, "No Account. No Email" (https://www.getinvoicepdf.com/).
- Babara demand-letter tool with US small-claims limits by state and a "case file PDF" for late invoices (https://babara.app/tools/demand-letter, https://babara.app/). Whether the tool needs signup: not verified.
No signup but they are one-off generators, not an invoice tracker with stages. I did not find a tracker plus WhatsApp plus no-signup combination.

Demand letters and small claims:
- Collect (https://www.usecollect.co/): four automatic stages ending in a demand letter, plus a small-claims prep kit for all 50 US states, free during beta. Needs an account (beta).
- Free generators: Babara, GetInvoicePDF, SaaS Lenz (https://saaslenz.com/tools/late-payment-demand-letter-generator), Demand Letter Kit (https://demandletterkit.com/demand-letter-generator/), Toolfyra (https://toolfyra.com/demand-letter-generator), MyFreelanceKit, Business-Opt (UK letter before action), a paid Gumroad kit.
- Verdict: a demand letter alone is not a differentiator. What may still differ: letter plus small-claims steps inside a local-first tracker, in 5 to 6 languages. Small-claims templates are jurisdiction specific; check what our template covers before claiming a country.

Revised positioning (facts only): our positioning is no-signup + local-first + any payment link + multi-language message ladder + WhatsApp click-to-send in one tool. Single pieces each exist elsewhere. Direct overlap to watch: ChaseDue (free manual WhatsApp), SnapBilly and GetInvoicePDF (no-signup letters), Collect (demand letter plus small-claims kit).

## 7. Language gap and search demand (8 Dec 2026)

Tracker or reminder tools: language support found
- Babara: reminders and pay page in 8 languages: English, German, French natively, 5 more machine-translated. The 5 are not named on the pages I read, so Arabic and Hindi are unconfirmed. https://babara.app/pricing
- getpaychase: "multi-language" only, no list.
- PayChaser, InvoiceRelief, NudgeBill, ChaseDue, Nudgeflow, Riffit: English only on the pages I read (ChaseDue and Riffit also INR/India). Not proof they have no other language, only that none is listed.
The getpaychase home page names English and Hindi (section 9). This sample did not confirm Arabic, Spanish or Portuguese as tracker message languages. Vendor marketing is not proof of absence.

Message templates in the six languages: crowded but static
Searching the same need in each language returns many free template pages and generators, so SEO competition is heavy and the template alone is not a moat.
- Arabic: https://soluvide.com/ar/tools/whatsapp-business-templates/payment-reminders , https://dndteams.com/ar/templates/payment-overdue/ , https://zakarani.com/ (Arabic payment-reminder app)
- Spanish: https://bebottech.com/herramientas/generador-mensajes-cobro , https://karrito.app/herramientas/generador-mensaje-cobro , https://recordarapp.com/es/blog/recordatorio-pago-whatsapp
- Portuguese: https://talqui.chat/modelos-de-mensagem/cobranca-fatura-vencida , https://www.neofin.com.br/blog/mensagem-de-cobranca , https://geracontratos.com.br/recursos/mensagem-de-cobranca
- Hindi: https://wbm.link/whatsapp-templates/payment-reminder , https://kamaiplus.com/hi/tools/udhar-reminder , https://www.meekhata.in/blog/whatsapp-payment-reminder-messages
- English: https://draftly.co.in/payment-reminder-whatsapp , https://inboxwa.online/templates/whatsapp-invoice-payment-reminder-template
These are mostly generic messages, not stage tracking with an invoice list. The gap is "tracker + stages + click-to-send in the user's language", not "a message in the user's language".

Search volume: not obtained. No free tool I can use gives real monthly volume. The only evidence is result density: each of the five queries returned 5 to 6 distinct specialised pages, which shows demand exists and supply is crowded. Do not cite numbers.

## 8. Teardown: ChaseDue (read 8 Dec 2026: home page and /help)
Sources: https://www.chasedue.com/ , https://www.chasedue.com/help

Flow: sign in, add client, new invoice (GST PDF), share a client-portal link with a Razorpay payment link, then reminders. Free plan: invoices, payment tracking, manual WhatsApp reminders ("Chase Payment" opens a pre-written wa.me message from the user's own number, count and time logged). Pro INR 299/mo: automated reminders, unlimited clients. Max INR 599/mo. Landing offer: first 10 customers, 3 months, "7 spots left". Target: Indian freelancers; GST, UPI, Razorpay with the user's own keys.
Copy: "68% paid after reminder 1, 89% after reminder 3", "50+ Indian freelancers recovered INR 15L this month", "no awkwardness". None of these has a source on the page.
Weaknesses seen (from its own help page):
- Message templates "coming in a future update": the Free user cannot edit the message.
- Home page says "automated WhatsApp reminders"; the free tier is manual only, automation is paid.
- Account needed (dashboard). India only in practice: GST invoices, INR, Razorpay/UPI. No other language shown.
- Free tier caps clients (number not stated). Social proof and scarcity claims are unverified.
- Automatic sending in a WhatsApp product usually needs the WhatsApp Business API; the page says it is integrated but does not say how it handles the user's own number. Not verified.

## 9. Teardown: getpaychase (read 8 Dec 2026: home page and /pricing)
Sources: https://www.getpaychase.com/ , https://www.getpaychase.com/pricing
Flow: create account, set chase rules (example: friendly WhatsApp day 7, SMS with details day 21), add clients and dues, a daily "Today" list ranks who to chase by risk score (days late, amount, history). You approve every message before it goes. Sequence shown: day 1 friendly, day 7 email, day 14 firm, day 21 SMS, day 30 final. Payment details (bank, PayPal, UPI) are pasted into the message, so no hosted pay page. Dispute pause stops chasing without deleting history. Tracks retainers, milestones, rent, vendor dues as well as invoices. Trial 30 days, no card, then $9/mo or INR 50/mo (quarterly $19 or INR 100). One-person product (footer credit, hello@paychase.app).
Copy: "Same playbook as £200/mo tools", "multi-language wording competitors rarely ship". The only languages named are English and Hindi ("EN + HI templates").
Weaknesses: no free plan after the trial; signup required; "multi-language" is two languages; message drafts and approval step means sending is still manual in practice; no demand letter or small-claims content seen; no Arabic, Spanish, Portuguese or French.
Ideas worth copying: approve-before-send, dispute pause, Today list sorted by risk, non-invoice dues.

## 10. Ten differentiator features, ranked by value for effort
Effort is my own estimate for one developer on a static, local-first app (S under 1 day, M 1 to 3 days, L over 3 days). Value is judged against the gaps above.

1. Hindi plus editable message templates with tokens (client, amount, date, link). S to M, high. Closes our 6th language, beats ChaseDue (no templates) and getpaychase (2 languages).
2. Correct WhatsApp number handling (country code, spaces, leading zeros, wa.me encoding) and a per-client language selector. S, high. Bad numbers break click-to-send, our core promise.
3. Payment instruction blocks with local presets (IBAN/SWIFT, PayPal.me, UPI, Pix, plus any URL) pasted into the message. S, high. Our "any payment method" claim made concrete.
4. CSV and JSON export and import plus a visible "back up your data" prompt. S to M, high. Local-first means one cleared browser wipes data; trust issue.
5. Today list: invoices sorted by days late and amount, next stage and one-tap send. S to M, high. Copies the best getpaychase idea without a server.
6. Calendar file (.ics) for each invoice's stage dates. S, medium to high. Gives scheduled nudges without a backend, answers "no auto-send".
7. Sent-message log per invoice (time, channel, text) and a printable case-file page. M, high for small-claims users. Babara offers a "case file PDF", so this is parity not a lead.
8. Dispute or promised-date status that pauses the stage clock. S, medium. Cheap, matches getpaychase.
9. Country-specific demand letter plus small-claims steps for 3 jurisdictions first (choose by audience: UAE, Egypt, US/UK), each with an official source link and a "not legal advice" line. L, high but risky: legal accuracy needs per-country sourcing. Do not claim countries not covered.
10. Late-fee or statutory-interest calculator per country. M, medium. NudgeBill and GetInvoicePDF already give a free calculator; parity.
Not recommended now: server-side auto-send or WhatsApp Business API (needs backend, cost, and violates local-first), hosted pay pages (needs a payment processor).
Suggested build order: 2, 3, 1, 4, 5, 6, 8, 7, 9, 10.

## 5. Next checks (open)
- Verify ChaseDue's exact free-tier client cap and NudgeBill's language support.
- Verify Chaser, Kolleno, Dunningly and Paidly prices directly; identify Babara's unnamed languages and verify demand-letter signup.
- Re-check the six core vendors weekly and log the result in section 11.

## 11. Weekly price watch log
Prices at 8 Dec 2026 (vendor pages): NudgeBill free 3 invoices, Pro $5/mo after 3 free months; getpaychase $9; InvoiceRelief $9; PayChaser $19. Log each weekly check below with date and any change, with the URL.
- 8 Dec 2026, 22:08 check: no change found vs baseline. getpaychase 30-day trial then $9/mo (https://getpaychase.com/pricing); PayChaser free plan 5 active invoices (https://trypaychaser.com); InvoiceRelief 14-day free trial (https://invoicerelief.com); Babara free 3 invoices, Solo $12, Pro $29 (https://babara.app/pricing); NudgeBill and ChaseDue pages show no price text in this read, so not re-confirmed.
