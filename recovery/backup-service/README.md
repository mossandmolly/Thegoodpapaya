# Nightly backup: Supabase -> Railway bucket

Runs daily at 3:00 AM IST as a Railway cron service, then exits.
- Database: `pg_dump` (Postgres 17) of schemas public, private, auth, storage, cron, supabase_migrations, without the rows of the two log tables (cron.job_run_details, net._http_response). Saved as `db/daily/<date>.dump`; 30 kept, plus `db/monthly/<month>.dump` on the 1st, 12 kept.
- Files: copies every Storage file not already in the bucket to `files/<bucket>/<path>`, never deletes, and saves a list of what existed that day to `files/_manifests/<date>.json`.
- Restore guide: copies `recovery/RESTORE.md` from GitHub (branch claude/disaster-recovery) to `RESTORE.md` at the top of the bucket, so the instructions sit with the data. If GitHub can't be reached the backup still runs and `status` notes a warning.
- Result: `status/<date>.json` and `status/latest.json`. The service exits with an error if anything failed, so Railway shows the run as failed.

Reads only from Supabase. Writes only to the backup bucket.

## Railway variables
- SUPABASE_DB_URL: Supabase session pooler connection string (Dashboard > Connect), typed into Railway by the owner
- SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY: references to the WListener service's variables
- BACKUP_S3_ENDPOINT, BACKUP_S3_BUCKET, BACKUP_S3_ACCESS_KEY_ID, BACKUP_S3_SECRET_ACCESS_KEY, BACKUP_S3_REGION: references to the bucket's credentials
- Optional: RESTORE_GUIDE_URL (where to copy the guide from), RETAIN_DAILY (30), RETAIN_MONTHLY (12), FILE_CONCURRENCY (6)
