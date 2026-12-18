# recovery/

Snapshot of the live setup on 18 Dec 2026 (IST), so the repo can rebuild everything. Restore steps for every system (Supabase, Railway, Netlify, domain, outside services): RESTORE.md.

- `supabase/schema/` : full database structure from the live project (tables, functions, triggers, RLS, grants, cron jobs, buckets). Tested: applies cleanly to an empty Postgres and recreates 60 tables, 42 functions, 18 triggers, 76 policies, 9 cron jobs. Secrets are replaced with `<REDACTED:...>`.
- `supabase/functions/` : source of all 55 live edge functions, as deployed. MANIFEST.md lists which differ from `supabase/functions/` in the repo, and the env secrets they need (names only).
- `railway/wlistener/` : live WhatsApp listener code (taken from the running service on 16 Dec).
- `railway/buyer-app/` : live buyer app page (Railway function).
- `accounts-panel/` : Rohit's accounts panel (Railway page, Supabase function accounts-recon, its tables). Live since 18 Dec.
- `backup-service/` : the nightly backup job (Railway cron + bucket). Tested locally: dump, upload, retention, file copy, second run copies nothing new, restore round trip. Each run also copies RESTORE.md into the bucket.
