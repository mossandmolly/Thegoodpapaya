# theGoodPapaya: how to restore after a disaster

One page. Restore in this order; each step needs the one before it.

## What you need on hand
1. **This repo** (code for storefront, ops dashboard, edge functions, listener, buyer app) plus the `recovery/` folder in it.
2. **The backup bucket on Railway** (project WListener, bucket `goodpapaya-backups`): `db/daily/<date>.dump` (last 30 days), `db/monthly/<month>.dump` (last 12 months), `files/<bucket>/...` (every Storage file), `status/latest.json` (did last night's backup work).
3. **Your password manager**, holding these secrets by name (values never go in GitHub):
   - Supabase: database password, service_role key (new project gives new keys)
   - Zoho: ZOHO_CLIENT_ID, ZOHO_CLIENT_SECRET, ZOHO_REFRESH_TOKEN, ZOHO_ORGANIZATION_ID / ZOHO_ORG_ID
   - Razorpay: RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET
   - ANTHROPIC_API_KEY (edge functions and the Netlify parse function), ADMIN_PASSWORD, CRON_SECRET
   - Railway WListener: PAIRING_PHONE_NUMBER, GROUP_JIDS, PARSE_FUNCTION_URL, BATCH_WINDOW_MS
   - Logins: Supabase, Railway, Netlify, GitHub, domain registrar (thegoodpapaya.com), Zoho, Razorpay
   - Secrets kept inside the database (private.app_secrets, buyer app PIN/owner key, Zoho token cache) come back with the database restore.

## Option A: Supabase project still exists, data is damaged
Supabase Pro keeps daily backups for 7 days: Dashboard > Database > Backups > Restore. Use this first if the damage is under a week old. Storage files are not in those backups; copy them back from `files/` in the Railway bucket (step 4 below).

## Option B: Supabase project lost (full rebuild, about half a day)
1. **New Supabase project** (Pro, region ap-south-1 Mumbai). Note the new URL, anon key, service_role key, DB password.
2. **Database**: from a computer with Postgres 17 tools, download the newest `db/daily/*.dump` from the bucket, then:
   ```
   psql "$NEW_DB_URL" -c "create extension if not exists pg_cron; create extension if not exists pg_net; create schema if not exists private;"
   pg_restore --no-owner -n public -n private -d "$NEW_DB_URL" goodpapaya.dump
   pg_restore --no-owner --data-only -n auth -t users -t identities -d "$NEW_DB_URL" goodpapaya.dump
   ```
   That brings back every table, row, function, trigger, policy and grant in public and private. If the dump is missing, `recovery/supabase/schema/00_...09` rebuild the structure (empty tables); apply them in number order.
3. **Cron jobs and storage rules**: run `recovery/supabase/schema/08_cron.sql`, `07_storage.sql` and the storage.objects policies at the end of `06_rls_grants.sql`. Put real values back where the files say `<REDACTED:...>` (new service_role key, CRON_SECRET, new project URL).
4. **Storage files**: create the 5 buckets (07_storage.sql), then upload everything under `files/<bucket>/` back to the same bucket and path (any S3 tool, e.g. `rclone copy` from the Railway bucket to Supabase's S3 endpoint).
5. **Edge functions**: `supabase functions deploy <name>` for each folder in `supabase/functions/` (54). Deploy the six marked verify_jwt = false in `MANIFEST.md` with `--no-verify-jwt`. Set the secrets: `supabase secrets set ZOHO_CLIENT_ID=... ` (names in step 0).
6. **Netlify** (storefront and ops dashboard): update the Supabase URL and anon key in `storefront/config.js` and the `ops-dashboard/*.html` files, then `./deploy-storefront.sh` and `./deploy-ops-dashboard.sh`. If Netlify itself is lost, create two sites, connect thegoodpapaya.com and the operations site name, and set ANTHROPIC_API_KEY on the ops dashboard site.
7. **Railway**: update SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY on WListener and the backup service. If WListener is lost, deploy `whatsapp-listener/` (live copy in `recovery/railway/wlistener/`) with a 500 MB volume at `/app/auth`, then pair the WhatsApp number again (the session lives only on that volume). Buyer app: create a Railway function from `recovery/railway/buyer-app/index.ts`.
8. **Outside services**: point the Razorpay webhook to the new `razorpay-webhook` function URL; check Zoho sync with one test invoice.

## Check it worked
- `select count(*) from orders` matches the row count in the dump's day.
- Open the storefront, place a test order, open the ops dashboard, run one invoice.

## Keeping this current
- The nightly backup writes `status/latest.json`; "ok": true means the database and files were saved.
- After any change made straight on the database or a function deploy, refresh `recovery/` and commit it, so the repo can rebuild the latest setup.
