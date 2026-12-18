# theGoodPapaya: how to bring everything back after a disaster

Written so that Somya, a developer, or a Claude session can read this file alone and rebuild every system.
Snapshot of the setup: 18 Dec 2026. No secret values are in this file or anywhere in GitHub; secrets are named only.

Contents
1. What runs where (the map)
2. Work out what broke
3. What you need on hand
4. Restore order
5. Supabase (database, files, functions, scheduled jobs)
6. Railway (WhatsApp listener, buyer panel, Rohit's accounts panel, nightly backup)
7. Netlify (storefront website, operations dashboard)
8. Domain and outside services (thegoodpapaya.com, Razorpay, Zoho, WhatsApp)
9. If the Supabase address changes: every place to update
10. Check everything works
11. Notes for a Claude session doing the restore
12. Keeping this guide and the backups current

---

## 1. What runs where

| System | Who uses it | Hosted on | Live address | Code in this repo | How it is deployed |
|---|---|---|---|---|---|
| Database, logins, files, server functions, scheduled jobs | everything below | Supabase, project `fykqprogzqcfzrgwlrem`, Pro plan, Mumbai (ap-south-1), Postgres 17 | `https://fykqprogzqcfzrgwlrem.supabase.co` | `recovery/supabase/` (live copy). `supabase/` in the repo is older for some functions; use `recovery/`. | Supabase CLI or the Supabase connector |
| Storefront website | customers | Netlify site `goodpapaya-shop` | `https://thegoodpapaya.com` | `storefront/` | `./deploy-storefront.sh` (Netlify CLI, from a computer) |
| Operations dashboard (parser, funnel, P&L, purchases, stock) | Somya and team | Netlify site `goodpapaya-operations` | `https://goodpapaya-operations.netlify.app` (main page `parser.html`) | `ops-dashboard/` incl. `netlify/functions/parse.js` | `./deploy-ops-dashboard.sh` (Netlify CLI) |
| WhatsApp listener | reads the ~45 Fresh Fruits groups, saves orders | Railway project `WListener`, service `WListener` | no public page | `recovery/railway/wlistener/` (live copy; `whatsapp-listener/` in the repo is older) | Railway CLI upload (`railway up`) |
| Buyer panel (buyers log purchases) | buyers | Railway project `WListener`, service `buyer-app` | `https://buyer-app-production.up.railway.app` | `recovery/railway/buyer-app/index.ts` | Railway Bun function (image `ghcr.io/railwayapp/function-bun:1.4.4`) |
| Rohit's accounts panel (payment reminders, recon) | Rohit, Somya | Railway project `WListener`, service `accounts-panel` + Supabase function `accounts-recon` | `https://accounts-panel-production.up.railway.app` | `recovery/accounts-panel/` | Railway Bun function, same as buyer panel |
| Nightly backup | nobody; runs at 3 AM IST | Railway project `WListener`, cron service + bucket `goodpapaya-backups` | none | `recovery/backup-service/` | Railway, Dockerfile build (not switched on as of 18 Dec 2026) |

Not running anywhere (kept in the repo for history): `sync-service/` (old Zoho sync, replaced by Supabase functions and jobs), `shopify-theme/`.

Code branches on GitHub (`mossandmolly/thegoodpapaya`, public repo):
- `claude/order-structure-packaging-flow-dnv82z`: what the storefront and operations dashboard are deployed from.
- `claude/disaster-recovery`: this guide and the `recovery/` folder.

## 2. Work out what broke

| What you see | Most likely cause | Go to |
|---|---|---|
| Website, dashboard and panels all fail to load data | Supabase down or project lost | Check status.supabase.com first; if it is an outage, wait. If the project is gone, section 5B |
| Wrong or missing rows, less than 7 days ago | bad edit or bad script | 5A |
| Website or dashboard page itself won't open, data fine | Netlify | section 7 |
| Groups' orders stop arriving in the Live tab | WhatsApp listener | 6.1 |
| Buyer panel or Rohit's panel won't open | Railway | 6.2 / 6.3 |
| thegoodpapaya.com doesn't resolve, Netlify address works | domain / DNS | section 8 |
| Payments not marked paid | Razorpay webhook or Zoho token | section 8 |

## 3. What you need on hand

1. **This repo**, branch `claude/disaster-recovery`, folder `recovery/`.
2. **The backup bucket** on Railway (project `WListener`, bucket `goodpapaya-backups`, once the nightly backup is on):
   - `db/daily/<date>.dump` (last 30 days) and `db/monthly/<YYYY-MM>.dump` (last 12 months)
   - `files/<bucket>/<path>` (every Storage file; deleted files are kept)
   - `status/latest.json` (`"ok": true` means last night worked)
   - `RESTORE.md` (a copy of this guide)
3. **Logins** (Somya's password manager): GitHub (`mossandmolly`), Supabase, Railway, Netlify, the domain registrar for thegoodpapaya.com, Zoho Books, Razorpay, Anthropic console, the WhatsApp Business phone that runs the listener.
4. **Secret values**, by name. Values live only in Supabase, Railway, Netlify and the password manager:

| Name | Used by | Where it is set |
|---|---|---|
| Supabase DB password, `service_role` key, `anon` key | everything | Supabase dashboard > Project Settings (a new project gives new ones) |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | edge functions (automatic), WListener, backup | Railway variables |
| `ZOHO_CLIENT_ID`, `ZOHO_CLIENT_SECRET`, `ZOHO_REFRESH_TOKEN`, `ZOHO_ORGANIZATION_ID`, `ZOHO_ORG_ID`, `ZOHO_BASE_URL` | invoice, sync, payment functions | Supabase > Edge Functions > Secrets |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | payment link and webhook functions | Supabase secrets |
| `ANTHROPIC_API_KEY` | `parse-orders` etc. (Supabase secrets) and `parse.js` (Netlify, ops dashboard site) | both |
| `ADMIN_PASSWORD` | admin-only functions | Supabase secrets |
| `CRON_SECRET` | WListener and the scheduled jobs that call functions | Supabase secrets, Railway (WListener), and inside `08_cron.sql` jobs |
| `PAIRING_PHONE_NUMBER`, `GROUP_JIDS`, `PARSE_FUNCTION_URL`, `BATCH_WINDOW_MS` | WhatsApp listener | Railway (WListener) |
| `SUPABASE_DB_URL`, `BACKUP_S3_*` | nightly backup | Railway (backup service) |
| Panel PIN and owner key (accounts panel), buyer panel PINs, Zoho token cache, `private.app_secrets` | panels, Zoho | inside the database; they come back with the database restore |

## 4. Restore order

Each step needs the one before it. Skip any system that still works.

1. Supabase project and database (5B steps 1 to 3)
2. Supabase files (5B step 4)
3. Supabase functions and their secrets (5B step 5)
4. Supabase scheduled jobs (5B step 6)
5. If the Supabase address changed: update every place in section 9
6. Railway: WhatsApp listener, buyer panel, accounts panel, backup (section 6)
7. Netlify: storefront and operations dashboard (section 7)
8. Domain, Razorpay webhook, Zoho check (section 8)
9. Checks (section 10)

## 5. Supabase

### 5A. Project still exists, data damaged in the last 7 days
Supabase Pro keeps 7 daily backups: Dashboard > Database > Backups > Restore. This rewinds the whole database, so anything entered after that backup is lost; note what was entered today first.
Storage files are not part of these backups. To get a file back, copy it from `files/<bucket>/<path>` in the Railway bucket.

For a single damaged table, restore just that table from the nightly dump instead:
```
pg_restore --no-owner --data-only -t <table> -d "$DB_URL" <date>.dump
```
(empty the damaged table first, inside a transaction).

### 5B. Project lost: full rebuild (about half a day)

**Step 1. New project.** Supabase > New project, Pro plan, region `ap-south-1` (Mumbai), Postgres 17. Write down the new project ref, URL, anon key, service_role key and DB password.

**Step 2. Database.** On a computer with Postgres 17 client tools (`pg_restore --version` says 17):
```
# newest dump from the bucket (rclone, aws s3 cp, or Railway dashboard > bucket > download)
export NEW_DB_URL='<session pooler connection string from Supabase > Connect>'
psql "$NEW_DB_URL" -c "create extension if not exists pg_cron; create extension if not exists pg_net; create extension if not exists pgcrypto; create extension if not exists \"uuid-ossp\"; create schema if not exists private;"
pg_restore --no-owner -n public -n private -d "$NEW_DB_URL" goodpapaya.dump
pg_restore --no-owner --data-only -n auth -t users -t identities -d "$NEW_DB_URL" goodpapaya.dump
pg_restore --no-owner --data-only -n supabase_migrations -d "$NEW_DB_URL" goodpapaya.dump
```
This brings back every table, row, function, trigger, policy and grant in `public` and `private`, plus logins.
If there is no dump, `recovery/supabase/schema/00_extensions.sql` to `07_storage.sql` rebuild the structure with empty tables (apply in number order with `psql -v ON_ERROR_STOP=1 -f`); data then has to come from Zoho re-syncs.

**Step 3. Sequences.** `pg_restore` restores sequence values from the dump. If you used the schema files instead, set each sequence past the highest id: `select setval('<seq>', (select max(id) from <table>));` for the 6 sequences in `02_tables.sql`.

**Step 4. Storage files.**
- Create the 5 buckets with `recovery/supabase/schema/07_storage.sql`: `delivery-photos`, `exports`, `catalog-images` (public), `buyer-payment-proofs`, `whatsapp-media`, then the `storage.objects` policies at the end of `06_rls_grants.sql`.
- Copy everything under `files/<bucket>/` in the Railway bucket to the same bucket and path in Supabase. With rclone: set up one remote for the Railway bucket (S3, endpoint from the bucket's credentials) and one for Supabase Storage (S3, endpoint `https://<ref>.supabase.co/storage/v1/s3`, keys from Supabase > Storage > S3 access keys), then `rclone copy railway:goodpapaya-backups/files/<bucket> supabase:<bucket>` for each bucket. About 1.1 GB, 6,200 files.

**Step 5. Functions (55) and secrets.**
```
npm i -g supabase   # or brew install supabase/tap/supabase
supabase login
cd recovery/supabase        # live copies, one folder per function
supabase link --project-ref <new-ref>
supabase secrets set ZOHO_CLIENT_ID=... ZOHO_CLIENT_SECRET=... ZOHO_REFRESH_TOKEN=... ZOHO_ORGANIZATION_ID=... ZOHO_ORG_ID=... ZOHO_BASE_URL=... RAZORPAY_KEY_ID=... RAZORPAY_KEY_SECRET=... RAZORPAY_WEBHOOK_SECRET=... ANTHROPIC_API_KEY=... ADMIN_PASSWORD=... CRON_SECRET=...
for f in functions/*/; do n=$(basename "$f"); case "$n" in create-order|razorpay-webhook|upload-orders|push-item-prices|place-order|buyer-app|accounts-recon) supabase functions deploy "$n" --no-verify-jwt;; *) supabase functions deploy "$n";; esac; done
```
- Seven functions must be public (`--no-verify-jwt`): create-order, razorpay-webhook, upload-orders, push-item-prices, place-order, buyer-app, accounts-recon. They check their own secret, PIN or signature.
- `somya-chat` has its entry file named `Somya-chat.ts`; rename to `index.ts` before deploying if the CLI complains.
- `smooth-action` is an old copy of parse-orders that is still live; deploy it too so nothing that calls it breaks.
- `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are provided to functions automatically.
- Before deploying to a new project, do the address update in section 9: the function files contain the old project address.

**Step 6. Scheduled jobs (9).** Run `recovery/supabase/schema/08_cron.sql`, after replacing every `<REDACTED:...>`:
- `<REDACTED:service_role_jwt>` and `<REDACTED:anon_jwt>`: the new keys
- `<REDACTED:cron_secret>`: the `CRON_SECRET` value
- the old project address: the new one
Two jobs in the live database had a placeholder (`<SERVICE_ROLE_KEY_HERE>`) instead of a key, and one URL had angle brackets around it; fix those while you are there.
Jobs: auto-invoice-final-orders (every minute), compute-next-sequence and sync-invoices-3hr (every 5 min, the second one switched off), extract-delivery-windows (20 min), hourly-csv-export, reconcile-invoices-daily-noon and snapshot-catalog-prices-noon-ist (noon IST), daily-delivery-photo-purge (8:30 AM IST), standing-orders-daily (8 PM IST Sun to Fri).
Also update the two database functions that hold an anon key (`private.call_mark_order_paid`, `private.call_accounts_recon`, in `04_functions.sql`): a dump restore keeps the old key and old address, which stop working on a new project.

**Step 7. Auth settings.** Not in the backup. Supabase > Authentication > URL configuration: set Site URL to `https://thegoodpapaya.com` and add the operations dashboard address to the redirect list. Re-check any sign-in providers that were on.

## 6. Railway

All services sit in one Railway project, `WListener` (workspace "Somya Priyadarshini's Projects", Hobby plan, environment `production`). If the whole project is gone, create a new project and add the services below. When only a deploy broke, try Deployments > Redeploy first.

### 6.1 WhatsApp listener (service `WListener`)
- Code: `recovery/railway/wlistener/` (index.js, package.json, package-lock.json, .env.example).
- Deploy: from that folder, `railway link` (pick project WListener), then `railway up --service WListener`. Start command `node index.js`.
- Volume: 500 MB, mounted at `/app/auth`. It holds the WhatsApp login. If the volume is lost, the number must be paired again.
- Variables: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`, `GROUP_JIDS`, `PAIRING_PHONE_NUMBER`, `PARSE_FUNCTION_URL` (currently the operations dashboard's `/.netlify/functions/parse`), `BATCH_WINDOW_MS`.
- Pairing (only if the volume is lost): open the deploy logs, the listener prints a pairing code for `PAIRING_PHONE_NUMBER`; on that phone, WhatsApp > Linked devices > Link with phone number, enter the code. Only Somya (or whoever holds the phone) can do this.
- Check: the listener's heartbeat in the operations dashboard, and new group messages saved within a few minutes.

### 6.2 Buyer panel (service `buyer-app`)
- Code: `recovery/railway/buyer-app/index.ts` (one file, Bun; page and server in one).
- Deploy: new service from image `ghcr.io/railwayapp/function-bun:1.4.4`, start command `./run.sh <base64 of index.ts>` (that is how Railway functions store the code). Easiest: Railway dashboard > New > Function, paste `index.ts`, deploy. Or the Railway connector's create-function tool with the file's contents.
- Variables: none (it uses only `PORT`). It talks to the Supabase function `buyer-app`, whose address is written inside `index.ts`.
- Domain: Settings > Networking > Generate domain. If the name changes from `buyer-app-production.up.railway.app`, send buyers the new link.

### 6.3 Rohit's accounts panel (service `accounts-panel`)
- Code: `recovery/accounts-panel/panel/server.ts` (page and server in one, Bun). Back end: Supabase function `accounts-recon` (deployed in 5B step 5). Tables: `recon_settings`, `recon_runs`, `recon_payments`, `reminder_skip`, `reminder_log` (in the database dump; also `recovery/accounts-panel/sql/`).
- Deploy: same way as the buyer panel (Railway function, `ghcr.io/railwayapp/function-bun:1.4.4`).
- Variables: none. The PIN and owner key are in `public.recon_settings` (Supabase Table Editor); they come back with the database.
- Domain: `accounts-panel-production.up.railway.app`; if it changes, send Rohit the new link.
- `recon_settings.live` must be `true` for it to write to Zoho; it is restored with the data.

### 6.4 Nightly backup (cron service + bucket)
- Code: `recovery/backup-service/` (Dockerfile, backup.mjs, railway.toml; README has the details).
- Bucket: Railway > New > Bucket, name `goodpapaya-backups`.
- Service: New > GitHub repo `mossandmolly/thegoodpapaya`, branch `claude/disaster-recovery`, root directory `recovery/backup-service`. `railway.toml` sets the Dockerfile build, the schedule (`30 21 * * *` = 3 AM IST) and no restarts.
- Variables: `SUPABASE_DB_URL` (typed in by the owner; Supabase > Connect > session pooler), `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (reference WListener's), `BACKUP_S3_ENDPOINT`, `BACKUP_S3_BUCKET`, `BACKUP_S3_ACCESS_KEY_ID`, `BACKUP_S3_SECRET_ACCESS_KEY`, `BACKUP_S3_REGION` (reference the bucket's credentials).
- Each night it also copies this guide to `RESTORE.md` in the bucket.
- Cost: about $0.05 a month of storage plus a few minutes of compute, inside the Hobby plan's $5.

## 7. Netlify

Both sites are plain HTML deployed from a computer with the Netlify CLI (`npm i -g netlify-cli`, `netlify login`). They are not built by Netlify from GitHub, so a Netlify outage only needs a redeploy once Netlify is back.

### 7.1 Storefront (`thegoodpapaya.com`, Netlify site `goodpapaya-shop`)
- Code: `storefront/` on branch `claude/order-structure-packaging-flow-dnv82z`. Settings in `storefront/netlify.toml` (publish the folder as is; no build, no Netlify functions, no variables).
- Talks to Supabase straight from the browser: address and anon key in `storefront/config.js` (also written in `index.html`, `checkout.html`, `orders.html`, `invoices.html`).
- Deploy: `git checkout claude/order-structure-packaging-flow-dnv82z && ./deploy-storefront.sh`.
- If the Netlify site is lost: from `storefront/`, `netlify sites:create --name goodpapaya-shop` (or any free name), `netlify deploy --prod`, then Domain management > add `thegoodpapaya.com` and `www.thegoodpapaya.com`, then section 8 for DNS. Netlify issues the HTTPS certificate by itself once DNS points at it.

### 7.2 Operations dashboard (`goodpapaya-operations.netlify.app`)
- Code: `ops-dashboard/` on the same branch: `parser.html` (main dashboard), `funnel.html`, `pnl.html`, `_headers`, `static-upi-qr.jpg`, and the Netlify function `netlify/functions/parse.js` (order parsing for the WhatsApp listener).
- Settings: `ops-dashboard/netlify.toml` (functions folder `netlify/functions`, 26-second timeout).
- Variable on the Netlify site: `ANTHROPIC_API_KEY` (Site configuration > Environment variables).
- Supabase address and anon key are written in each `.html` file.
- Deploy: `./deploy-ops-dashboard.sh`.
- If the site is lost: from `ops-dashboard/`, `netlify sites:create --name goodpapaya-operations` (if the name is taken, pick another and change `PARSE_FUNCTION_URL` on the WhatsApp listener), set `ANTHROPIC_API_KEY`, then `netlify deploy --prod`.

## 8. Domain and outside services

- **thegoodpapaya.com**: registered with Somya's domain registrar. Whoever holds DNS (registrar or Netlify DNS) must point the domain at the Netlify storefront site: with Netlify DNS there is nothing to change; otherwise an `ALIAS`/`A` record for the bare domain and a `CNAME` for `www` to `<site-name>.netlify.app` (Netlify shows the exact values under Domain management). Keep the registrar account's email and payment current; an expired domain once locked the whole stack (July 2026).
- **Razorpay webhook**: Razorpay dashboard > Settings > Webhooks: URL `https://<ref>.supabase.co/functions/v1/razorpay-webhook`, secret = `RAZORPAY_WEBHOOK_SECRET`, same events as the existing webhook (payment captured, payment link paid). Only needed if the Supabase address changed.
- **Zoho Books**: no address to change on Zoho's side. If invoices stop syncing, `ZOHO_REFRESH_TOKEN` may need renewing (Zoho API console, India data centre, `accounts.zoho.in`), then `supabase secrets set ZOHO_REFRESH_TOKEN=...`. Test: run one invoice from the dashboard.
- **WhatsApp**: see 6.1 pairing.
- **Anthropic**: if the key was lost with the rest, make a new one at console.anthropic.com and set it in Supabase secrets and on the Netlify operations site.

## 9. If the Supabase address changes

A new project has a new address and new keys. Replace `fykqprogzqcfzrgwlrem` with the new ref, and the old anon key with the new one, in:
- `storefront/config.js`, `storefront/index.html`, `checkout.html`, `orders.html`, `invoices.html`
- `ops-dashboard/parser.html`, `funnel.html`, `pnl.html`
- `recovery/railway/buyer-app/index.ts`
- `recovery/accounts-panel/panel/server.ts` and `panel/accounts.html`
- `recovery/supabase/functions/*` (about 25 places)
- `recovery/supabase/schema/04_functions.sql` (`private.call_mark_order_paid`, `private.call_accounts_recon`) and `08_cron.sql`
- `shopify-theme/assets/checkout.js` (only if the Shopify theme is used again)
- Railway variable `SUPABASE_URL` on WListener (and the backup service)
- Razorpay webhook URL (section 8)

One command finds them all: `git grep -n fykqprogzqcfzrgwlrem`.
Then redeploy every function, the two Netlify sites and the two Railway panels.

## 10. Check everything works

1. Database: `select count(*) from orders;` and `select max(created_at) from orders;` look like the day of the dump. Logins work.
2. Files: open a delivery photo and a catalog image on the dashboard.
3. Storefront: open thegoodpapaya.com, see prices, place a test order, open My Orders and My Invoices.
4. Operations dashboard: open parser.html, see today's orders, generate one invoice (Zoho), make one payment link (Razorpay).
5. WhatsApp listener: a new group message shows in the Live tab within a few minutes.
6. Buyer panel: opens, PIN works, today's purchases show.
7. Accounts panel: opens, PIN works, Refresh runs.
8. Scheduled jobs: `select jobname, status, start_time from cron.job_run_details order by start_time desc limit 20;` shows succeeded runs.
9. Backup: next morning `status/latest.json` has `"ok": true`.

## 11. Notes for a Claude session doing the restore

- Read this file, then `recovery/README.md`, `recovery/supabase/functions/MANIFEST.md` and `recovery/backup-service/README.md`.
- Tools that help: the Supabase connector (run SQL, deploy functions, list functions), the Railway connector (services, variables, functions, buckets, redeploys), git with push access to `mossandmolly/thegoodpapaya`, a shell with Postgres 17 client tools and rclone.
- Never write secret values into the repo, this guide, memory or chat. The repo is public. Ask Somya to type secrets into Supabase, Railway or Netlify herself.
- Things only Somya can do or approve: logins to each service, creating paid resources (a new Supabase project, Railway services), DNS changes at the registrar, pairing WhatsApp on the phone, Razorpay and Zoho changes. Ask her once, with the cost, before each.
- Prefer the smallest fix: a redeploy or 5A before a full rebuild.
- After restoring, write down in this guide anything that was missing or wrong, and push it to `claude/disaster-recovery`.

## 12. Keeping this guide and the backups current

- The nightly backup copies the data and files; this guide is copied next to them as `RESTORE.md` in the bucket.
- The code copy in `recovery/` is a snapshot. After a function is deployed, a scheduled job changes, or a Railway service changes, refresh `recovery/` and push it to `claude/disaster-recovery`. Quick check for drift: compare the live function versions with `MANIFEST.md`.
- Known clean-ups (not urgent, not done): move the plain-text keys inside the scheduled jobs to Supabase Vault and rotate them; fix the two jobs with a placeholder key and the URL with angle brackets.
