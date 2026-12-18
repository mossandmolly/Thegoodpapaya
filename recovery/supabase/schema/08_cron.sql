-- 08_cron.sql : pg_cron jobs (database postgres, user postgres) + realtime publication
-- Schedules are UTC (pg_cron default). Secrets in headers are redacted: replace each <REDACTED:...> before applying,
-- ideally by moving them to Vault (vault.decrypted_secrets) instead of inline literals.
-- Live job ids (not preserved by cron.schedule): 2,3,6,10,15,17,21,22,23

SELECT cron.schedule('reconcile-invoices-daily-noon', '30 6 * * *', $cmd$
    select net.http_post(
      url := '<https://fykqprogzqcfzrgwlrem.supabase.co/functions/v1/sync-invoices?mode=reconcile>',
      headers := '{"Authorization": "Bearer <REDACTED:supabase_jwt_anon>"}'::jsonb
    );
$cmd$);
-- NOTE: the live URL literal above really contains angle brackets '<...>' (looks like a bug in the live job; kept verbatim).

SELECT cron.schedule('hourly-csv-export', '0 * * * *', $cmd$
  select net.http_post(
    url     := 'https://fykqprogzqcfzrgwlrem.supabase.co/functions/v1/export-csv',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer <SERVICE_ROLE_KEY_HERE>',
      'x-cron-secret', '<REDACTED:x_cron_secret>'
    ),
    body    := '{}'::jsonb
  );
$cmd$);
-- NOTE: live job literally contains the placeholder text <SERVICE_ROLE_KEY_HERE> (not a real key).

SELECT cron.schedule('daily-delivery-photo-purge', '0 3 * * *', $cmd$
  select net.http_post(
    url     := 'https://fykqprogzqcfzrgwlrem.supabase.co/functions/v1/purge-delivery-photos',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer <SERVICE_ROLE_KEY_HERE>',
      'x-cron-secret', '<REDACTED:x_cron_secret>'
    ),
    body    := '{}'::jsonb
  );
$cmd$);

SELECT cron.schedule('auto-invoice-final-orders', '* * * * *', $cmd$
  select net.http_post(
    url     := 'https://fykqprogzqcfzrgwlrem.supabase.co/functions/v1/auto-invoice-final-orders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer <REDACTED:supabase_jwt_service_role>',
      'x-cron-secret', '<REDACTED:x_cron_secret>'
    ),
    body    := '{}'::jsonb
  );
$cmd$);

SELECT cron.schedule('sync-invoices-3hr', '*/5 * * * *', $cmd$
  select net.http_post(
    url     := 'https://fykqprogzqcfzrgwlrem.supabase.co/functions/v1/sync-invoices',
    headers := jsonb_build_object('Authorization', 'Bearer <REDACTED:supabase_jwt_anon>')
  );
$cmd$);
-- This job is INACTIVE in the live project:
SELECT cron.alter_job(job_id := (SELECT jobid FROM cron.job WHERE jobname = 'sync-invoices-3hr'), active := false);

SELECT cron.schedule('compute-next-sequence', '*/5 * * * *', $cmd$
  select net.http_post(
    url     := 'https://fykqprogzqcfzrgwlrem.supabase.co/functions/v1/compute-next-sequence',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer <REDACTED:supabase_jwt_service_role>',
      'x-cron-secret', '<REDACTED:x_cron_secret>'
    ),
    body    := '{}'::jsonb
  );
$cmd$);

SELECT cron.schedule('snapshot-catalog-prices-noon-ist', '30 6 * * *', $cmd$
  select net.http_post(
    url     := 'https://fykqprogzqcfzrgwlrem.supabase.co/functions/v1/snapshot-catalog-prices',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer <REDACTED:supabase_jwt_anon>',
      'x-cron-secret', '<REDACTED:supabase_jwt_service_role>'
    ),
    body    := '{}'::jsonb
  );
$cmd$);
-- NOTE: this job sends the anon JWT as Bearer and the service_role JWT as x-cron-secret.

SELECT cron.schedule('extract-delivery-windows', '*/20 * * * *', $cmd$
  select net.http_post(
    url     := 'https://fykqprogzqcfzrgwlrem.supabase.co/functions/v1/extract-delivery-windows',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer <REDACTED:supabase_jwt_service_role>',
      'x-cron-secret', '<REDACTED:x_cron_secret>'
    ),
    body    := '{}'::jsonb
  );
$cmd$);

-- 20:00 IST Sun-Fri: push standing daily orders for the next day
SELECT cron.schedule('standing-orders-daily', '30 14 * * 0-5', $cmd$select private.push_standing_orders((now() at time zone 'Asia/Kolkata')::date + 1)$cmd$);

-- ---------------------------------------------------------------------------
-- Realtime publication: supabase_realtime exists live (insert/update/delete, not FOR ALL TABLES)
-- but contains NO tables. Nothing to add. If needed later:
--   ALTER PUBLICATION supabase_realtime ADD TABLE public.<table>;
