-- Security fix: several RLS policies were written years ago for the ops
-- dashboard, back when its own anon-key calls were the only thing using
-- that key ("ops dashboard (anon key) reads orders" — migration 011).
-- None of them have a `to` clause, so they apply to EVERY role including
-- anon — and the storefront (fully public, no login) uses that exact same
-- anon key. Net effect before this migration: anyone on the internet could
-- read every order ever placed via a direct REST call (no phone number,
-- no login needed), and could write/delete catalog, communities and
-- clusters rows the same way, bypassing every app UI entirely.
--
-- The ops dashboard logs staff in with real Supabase accounts
-- (sb.auth.signInWithPassword — parser.html) and therefore runs as
-- `authenticated`, not `anon`. Scoping these policies to `authenticated`
-- removes nothing from ops staff and closes the gap for anon.

-- ── orders: was open to anon, should be ops-dashboard-only ───────────────
drop policy if exists "orders_read" on public.orders;
create policy "orders_read" on public.orders for select to authenticated using (true);

-- ── order_customer_lookup: same issue one level up — a view over orders,
-- granted straight to anon with no filter. order-confirmed.html is the
-- only anon-side caller, and only ever needs one column (deliver_by) for
-- the single sales_order_id the customer was just handed at checkout —
-- replacing the open view grant with a narrow RPC for that one case.
revoke select on public.order_customer_lookup from anon;

create or replace function public.get_order_deliver_by(p_sales_order_id text)
returns table (deliver_by time)
security definer language sql as $$
  select deliver_by from public.order_customer_lookup where sales_order_id = p_sales_order_id;
$$;
revoke all on function public.get_order_deliver_by(text) from public;
grant execute on function public.get_order_deliver_by(text) to anon, authenticated;

-- ── catalog: anon could INSERT/UPDATE/DELETE any row directly. Anon
-- SELECT is untouched and intentional — the storefront legitimately reads
-- catalog to show the public menu.
drop policy if exists "anon insert" on public.catalog;
drop policy if exists "anon update" on public.catalog;
drop policy if exists "anon delete" on public.catalog;
create policy "authenticated insert" on public.catalog for insert to authenticated with check (true);
create policy "authenticated update" on public.catalog for update to authenticated using (true) with check (true);
create policy "authenticated delete" on public.catalog for delete to authenticated using (true);

-- ── communities: same issue. Anon SELECT untouched — checkout's society
-- dropdown needs it.
drop policy if exists "communities_write" on public.communities;
drop policy if exists "communities_update" on public.communities;
drop policy if exists "communities_delete" on public.communities;
create policy "communities_write" on public.communities for insert to authenticated with check (true);
create policy "communities_update" on public.communities for update to authenticated using (true) with check (true);
create policy "communities_delete" on public.communities for delete to authenticated using (true);

-- ── clusters: same open-write pattern (migration 054). The storefront
-- never touches this table, but it was exploitable the same way via a
-- direct REST call with the public anon key — fixed alongside the others
-- since it's the identical root cause.
drop policy if exists "clusters_write" on public.clusters;
drop policy if exists "clusters_update" on public.clusters;
drop policy if exists "clusters_delete" on public.clusters;
create policy "clusters_write" on public.clusters for insert to authenticated with check (true);
create policy "clusters_update" on public.clusters for update to authenticated using (true) with check (true);
create policy "clusters_delete" on public.clusters for delete to authenticated using (true);
