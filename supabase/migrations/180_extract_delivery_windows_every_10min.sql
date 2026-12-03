-- Reschedules extract-delivery-windows from every 20 minutes to every 10 —
-- cron.schedule with the same job name re-defines the existing job in
-- place rather than creating a second one alongside it.
select cron.schedule(
  'extract-delivery-windows',
  '*/10 * * * *', -- every 10 minutes
  $$
  select net.http_post(
    url     := 'https://fykqprogzqcfzrgwlrem.supabase.co/functions/v1/extract-delivery-windows',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer <SERVICE_ROLE_KEY_HERE>',
      'x-cron-secret', '<CRON_SECRET_HERE>'
    ),
    body    := '{}'::jsonb
  );
  $$
);

-- To check it's running: select * from cron.job_run_details where jobid = (select jobid from cron.job where jobname = 'extract-delivery-windows') order by start_time desc limit 10;
-- To put it back to 20 minutes: rerun migration 163 (or cron.schedule with '*/20 * * * *').
