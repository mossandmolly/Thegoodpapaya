-- 18 Dec 2026: "Payments recorded" tab.
-- recon_payments now keeps every payment the recon reads (already-paid ones too), with the customer name,
-- so the panel can list what was recorded for any date range.
alter table public.recon_payments add column if not exists customer text;
create index if not exists recon_payments_paid_at_idx on public.recon_payments (paid_at);

-- call_accounts_recon gained an optional p_extra jsonb (merged into the request body) and the 'recorded' action:
--   select private.call_accounts_recon('recorded');                                       -- today (runs a recon first)
--   select private.call_accounts_recon('recorded', '{"from":"2026-12-16","to":"2026-12-17"}');
-- As in 002, the live function carries the project's anon key in the Authorization header; it is left out here.
create or replace function private.call_accounts_recon(p_action text default 'refresh', p_extra jsonb default '{}'::jsonb)
returns bigint language plpgsql security definer set search_path to '' as $$
declare v_secret text; v_id bigint;
begin
  if p_action not in ('recon', 'refresh', 'list', 'recorded') then raise exception 'p_action must be recon, refresh, list or recorded'; end if;
  select secret into v_secret from private.app_secrets where name = 'mark_order_paid';
  select net.http_post(
    url := 'https://fykqprogzqcfzrgwlrem.supabase.co/functions/v1/accounts-recon',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer <anon key>', 'x-internal-secret', v_secret),
    body := coalesce(p_extra, '{}'::jsonb) || jsonb_build_object('action', p_action), timeout_milliseconds := 120000) into v_id;
  return v_id;
end $$;
revoke all on function private.call_accounts_recon(text, jsonb) from public, anon, authenticated;
