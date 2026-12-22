-- One pay link per phone per delivery day (Somya, Dec 22).
-- dispatch-order and generate-invoice ask ofd-pay-link before making an order's link at OFD.
-- This function says what to do: 'fallback' (one order that day: make that order's own link,
-- as before), 'wait' (another same-day order on this phone isn't OFD or invoiced yet),
-- 'total' (all are OFD: one link for every unpaid one), 'single_other' (only one other
-- order still needs a link), 'none' or 'already' (another run already made this exact link).
create table if not exists private.ofd_link_claims (
  phone text not null,
  day text not null,
  sig text not null,
  link_id text,
  created_at timestamptz not null default now(),
  primary key (phone, day, sig)
);
revoke all on private.ofd_link_claims from public, anon, authenticated;

create or replace function public.ofd_link_plan(p_so text, p_claim boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public, private
as $$
declare
  x record;
  ph text;
  d text;
  members jsonb;
  waiting jsonb;
  cover jsonb;
  n_members int;
  n_cover int;
  tot numeric;
  sig text;
  got int;
  mode text;
  bulk jsonb;
  olinks jsonb;
begin
  select sales_order_id, phone into x from orders where sales_order_id = p_so;
  if not found then return jsonb_build_object('mode', 'fallback', 'reason', 'order not found'); end if;
  ph := right(regexp_replace(coalesce(x.phone, ''), '\D', '', 'g'), 10);
  if length(ph) < 10 or p_so !~ '^\d{4}-\d{2}-\d{2}-' then
    return jsonb_build_object('mode', 'fallback', 'reason', 'no phone or no date in order id');
  end if;
  d := left(p_so, 10);
  -- Two orders on one phone can go OFD seconds apart: one run at a time per phone and day.
  perform pg_advisory_xact_lock(hashtext('ofd_link:' || ph || ':' || d));

  with g as (
    select o.sales_order_id so, o.customer_name nm, o.delivery_status ds, o.invoice_status inv,
           coalesce(o.balance_due, o.invoice_total) bal, coalesce(o.payment_collected, false) paid, o.razorpay_link_id lk
    from orders o
    where o.phone is not null and o.phone <> ''
      and right(regexp_replace(o.phone, '\D', '', 'g'), 10) = ph
      and o.sales_order_id like d || '-%'
      and o.status <> 'cancelled'
  )
  select
    coalesce(jsonb_agg(jsonb_build_object('so', so, 'name', nm, 'delivery', ds, 'invoice', inv, 'due', bal, 'paid', paid, 'has_link', lk is not null) order by so), '[]'),
    coalesce(jsonb_agg(so order by so) filter (where not paid and (coalesce(ds, 'not_dispatched') = 'not_dispatched' or coalesce(inv, '') <> 'done')), '[]'),
    coalesce(jsonb_agg(jsonb_build_object('so', so, 'name', nm, 'due', bal) order by so) filter (where inv = 'done' and bal > 0 and not paid), '[]'),
    coalesce(jsonb_agg(jsonb_build_object('so', so, 'link', lk)) filter (where lk is not null and inv = 'done' and bal > 0 and not paid), '[]'),
    count(*),
    count(*) filter (where inv = 'done' and bal > 0 and not paid),
    coalesce(sum(bal) filter (where inv = 'done' and bal > 0 and not paid), 0),
    string_agg(so || '=' || bal::text, ',' order by so) filter (where inv = 'done' and bal > 0 and not paid)
  into members, waiting, cover, olinks, n_members, n_cover, tot, sig
  from g;

  select coalesce(jsonb_agg(razorpay_link_id), '[]') into bulk
  from razorpay_bulk_payment_links where phone = ph and consumed_at is null;

  if n_members <= 1 then mode := 'fallback';
  elsif jsonb_array_length(waiting) > 0 then mode := 'wait';
  elsif n_cover = 0 then mode := 'none';
  elsif n_cover = 1 and cover->0->>'so' = p_so then mode := 'fallback';
  elsif n_cover = 1 then mode := 'single_other';
  else mode := 'total';
  end if;

  if p_claim and mode in ('total', 'single_other') then
    insert into private.ofd_link_claims (phone, day, sig) values (ph, d, sig) on conflict do nothing;
    get diagnostics got = row_count;
    if got = 0 then mode := 'already'; end if;
  end if;

  return jsonb_build_object('mode', mode, 'phone', ph, 'day', d, 'sig', sig, 'total', tot,
    'members', members, 'waiting', waiting, 'cover', cover, 'order_links', olinks, 'open_total_links', bulk);
end;
$$;
revoke all on function public.ofd_link_plan(text, boolean) from public, anon, authenticated;
grant execute on function public.ofd_link_plan(text, boolean) to service_role;

create or replace function public.ofd_link_claim_set(p_phone text, p_day text, p_sig text, p_link text)
returns void language sql security definer set search_path = public, private as $$
  update private.ofd_link_claims set link_id = p_link where phone = p_phone and day = p_day and sig = p_sig;
$$;
create or replace function public.ofd_link_claim_drop(p_phone text, p_day text, p_sig text)
returns void language sql security definer set search_path = public, private as $$
  delete from private.ofd_link_claims where phone = p_phone and day = p_day and sig = p_sig and link_id is null;
$$;
revoke all on function public.ofd_link_claim_set(text, text, text, text) from public, anon, authenticated;
revoke all on function public.ofd_link_claim_drop(text, text, text) from public, anon, authenticated;
grant execute on function public.ofd_link_claim_set(text, text, text, text) to service_role;
grant execute on function public.ofd_link_claim_drop(text, text, text) to service_role;
