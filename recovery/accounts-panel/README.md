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
