-- Run the recon from SQL (or pg_cron). Same secret as mark-order-paid. Applied 18 Dec 2026.
-- Usage:  select private.call_accounts_recon('refresh');   -- returns a pg_net id
--         -- ~30 s later:
--         select status_code, content::jsonb->'recon' from net._http_response where id = <id>;
-- The real function has the project's anon key in the Authorization header (see live DB);
-- it is left out here.
create or replace function private.call_accounts_recon(p_action text default 'refresh')
returns bigint language plpgsql security definer set search_path to '' as $$
declare v_secret text; v_id bigint;
begin
  if p_action not in ('recon', 'refresh', 'list') then raise exception 'p_action must be recon, refresh or list'; end if;
  select secret into v_secret from private.app_secrets where name = 'mark_order_paid';
  select net.http_post(
    url := 'https://fykqprogzqcfzrgwlrem.supabase.co/functions/v1/accounts-recon',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer <anon key>', 'x-internal-secret', v_secret),
    body := jsonb_build_object('action', p_action), timeout_milliseconds := 120000) into v_id;
  return v_id;
end $$;
revoke all on function private.call_accounts_recon(text) from public, anon, authenticated;

-- Optional schedule (NOT set up; only on Somya's yes):
-- select cron.schedule('accounts-recon-hourly', '5 3-16 * * 1-6', $$select private.call_accounts_recon('recon')$$);  -- 8:35 AM-9:35 PM IST, Mon-Sat
