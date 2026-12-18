# Accounts recon + reminder panel

Built 18 Dec 2026. Runs entirely on Supabase + a tiny Railway page. No Claude credits per run.

## Pieces
- `supabase/functions/accounts-recon/index.ts`: edge function (deployed, verify_jwt off, checks its own PIN/key/secret).
  1. Reads Razorpay payments since the last run (first run: last 3 days; skips the newest 10 min so the webhook goes first).
  2. Link and "pay all" payments: if Zoho still shows the invoice unpaid, records the payment in Zoho and updates orders.
     Skips an invoice remade after the payment (flags it "check by hand").
  3. QR payments: phone from the UPI id; records only when exactly one unpaid invoice for that phone matches the amount
     (within ₹1), or all of them add up to it. Everything else is listed for the owner to Apply or Dismiss.
  4. Reads Zoho unpaid + partly paid invoices (before today), one row per customer, oldest first, with the message.
- `panel/accounts.html` + `panel/server.ts`: the page Rohit uses (Bun, like the buyer app). Refresh = steps 1-4.
  Copy / Open WhatsApp / Mark sent / Hold / Don't remind. "Make pay link" makes a total link for customers with
  several invoices (live only; note Razorpay itself texts the customer when that link is made).
  Owner opens the page with `?key=<owner_key>` to Apply or Dismiss unmatched payments.
- `sql/001_tables.sql`: recon_settings, recon_runs, recon_payments, reminder_skip, reminder_log (applied).
- `sql/002_call_accounts_recon.sql`: `private.call_accounts_recon('refresh')` to run it from SQL (applied).

## Test mode
`recon_settings.live = false` (now): nothing is written to Zoho or orders and no links are made.
PIN and owner key: Supabase Table Editor > recon_settings.

## Go live (only on Somya's yes)
1. `update public.recon_settings set live = true where id = 1;`
2. Deploy `panel/server.ts` as a Railway function service (like buyer-app) and give Rohit the URL + PIN.
3. Optional: hourly pg_cron (see 002 file).

## Run from Supabase SQL
select private.call_accounts_recon('refresh');  -- then ~30 s later:
select content::jsonb->'recon' from net._http_response where id = <returned id>;

## Live (18 Dec 2026)
- recon_settings.live = true: each Refresh now records matched Razorpay payments in Zoho and makes real pay links.
- Panel online at https://accounts-panel-production.up.railway.app (Railway project WListener, service accounts-panel, id 19703643-5015-45c2-88da-868a2a4ad683). Source: panel/server.ts.
- First live recon: 511 captured payments checked, 473 already paid in Zoho, 0 new to record, 24 unmatched.

## 18 Dec 2026 update
- Reminders view is now a split pane: a sortable list on the left (customer, oldest invoice, amount due; click a header to sort, the choice is remembered), and the selected customer's message, link and buttons on the right. On a phone, tapping a name opens the details and "Back to list" returns.
- New "Payments recorded" view: every Razorpay payment for a date range (default today), with customer, time, amount, invoice and how it reached Zoho (recorded by the recon, already paid in Zoho, or by hand). Sort by name, time or amount; search by name or invoice; tick "Include payments not recorded" to see unmatched ones too. When the range includes today it runs a recon first.
- Edge function: new `recorded` action; the recon now stores already-paid payments with the customer name. SQL in sql/003_recorded_tab.sql.
- Mark paid per invoice (accounts-recon v4, action `mark_paid`): the panel first reads Zoho (commit false) and shows the balance; on confirm it records a Zoho customer payment for the live balance (cash or online), updates the order like mark-order-paid (balance 0, link/QR cancelled), sets invoice_line_items to paid so the website shows it, and logs a `recon_payments` row (kind manual, outcome marked_paid, resolved_by = who) that shows in Payments recorded. `private.call_accounts_recon` does not allow mark_paid on purpose.
- Old links collapse (accounts-recon v5): when an invoice is marked paid, every unpaid Razorpay link that covers it is cancelled (its own per-order link and any unused "pay all" link whose breakdown includes it; the bulk row is deleted so the site makes a fresh one). Each link is re-read just before cancel and must have nothing paid. If money was already paid on one, mark_paid refuses and asks for Refresh instead. The confirm box lists the links it will cancel; afterwards Make pay link shows for what's left.
- Pay link errors (accounts-recon v6, Dec 18): the website and create-storefront-bulk-payment-link find invoices by the exact phone text on invoice_line_items (10 digits or +91 + 10 digits). A phone saved with spaces ("+91 83780 97493") made Make pay link fail with a bare "Could not make a link". make_link now rewrites such phones to 10 digits on that customer's line items and orders before asking for the link, and returns the real reason when a link fails (no unpaid invoice under that phone, link maker refused, or a total that differs from Zoho with the orders still counted unpaid). The panel shows that reason in a pop-up and on the customer card. Making a link still texts the customer (Razorpay notify sms + whatsapp).
- Payments recorded tab has < and > buttons that move the date range back or forward by its own length (never past today).
- One Unpaid list (accounts-recon v7, Dec 18): includes today's invoices; yellow = invoice dated on/after NEW_FROM (2026-12-18) whose first link has not been marked sent (stays across days); blue "Reminder sent" = Mark sent today (IST), clears next day. Summary shows customers · invoices · ₹ due. Payments recorded tab shows every payment with "How recorded" (Pay link (website), Auto recon – link/QR, Manual update by <who>, Not matched) and a type filter.
- Message for new invoices (accounts-recon v8, Dec 18): today's and new unsent invoices get "Your order is on its way! kindly view and pay your invoice here (detailed invoice available on thegoodpapaya.com)" + blank line + link, no amount. Older invoices keep the "Hello! Kindly view and pay your invoice of *₹X*..." wording.
- May have paid (accounts-recon v9, Dec 18): a payment only points at invoices dated on or before its IST payment date (phone match, or amount equal to the total of those invoices).
- Invoice breakdown (accounts-recon v10, Dec 18): both reminder messages list each invoice (number, date, items with qty and amount, total) before the link, plus a total due for several invoices. Lines come from invoice_line_items when they add up to Zoho's total, otherwise from the Zoho invoice itself (up to 10 per run).
- Age filters (panel, Dec 18): All unpaid / Older than 2 days / Older than 4 days, by invoice date; each button shows customers · invoices · ₹ for the Unpaid tab. A customer with only some old invoices shows "₹Y older than N days".
- Navigation (panel, Dec 18): Reminders / Payments recorded / New orders are large buttons at the top centre of the panel. New orders shows a red count badge (orders waiting to be pushed, pasted DMs included). The panel checks `orders_pending` (read-only, no refresh stamp) every 60 s while the tab is visible, and on the New orders tab brings new group orders in by itself unless an unpushed card has been edited.
- Who sent it (panel, Dec 18): the blue tag reads "Reminder sent · <name> · <time IST>" in the list and on the card (older ones "Last sent · <name> · <date, time>"). Data is public.reminder_log (one row per Mark sent / Hold / link made / skip: customer_key, customer_name, action, amount, invoice_numbers, note, by_name, at). by_name is "Somya" whenever the owner key is used; with the shared PIN it is the name typed at login, which is now required. Names show in title case.
- Invoice date (panel, Dec 18): Payments recorded has an "Invoice date" column after Invoice. A payment that covered one invoice shows that invoice's date (DD/MM); one that covered several shows "Multiple". Dates come from the edge function accounts-invoice-dates (read-only, same PIN or owner key), called once per load for the single-invoice rows.
