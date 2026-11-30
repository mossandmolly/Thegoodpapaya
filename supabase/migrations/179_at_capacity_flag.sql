-- "At capacity" flag — staff flip this on from Order Overview when today's
-- deliveries are full, so the storefront can show a soft heads-up on the
-- order-confirmation page. Stored in the existing app_settings key/value
-- table (migration 042), same pattern as rider_capacity_kg, rather than a
-- new table for one boolean.
insert into public.app_settings (key, value)
values ('at_capacity', 'false')
on conflict (key) do nothing;

-- Narrow anon-readable function instead of widening app_settings' own
-- grant (authenticated-only since migration 042, and no reason to open
-- the whole key/value table to the public just for this one flag) — the
-- storefront only ever needs this one boolean.
create or replace function public.is_at_capacity()
returns boolean
security definer language sql as $$
  select coalesce((select value from public.app_settings where key = 'at_capacity'), 'false') = 'true';
$$;
revoke all on function public.is_at_capacity() from public;
grant execute on function public.is_at_capacity() to anon, authenticated;
