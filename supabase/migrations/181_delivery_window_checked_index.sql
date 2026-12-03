-- extract-delivery-windows' own query (orders where delivery_window_checked_at
-- is null, created_at within the last 48h) was doing a full scan of that
-- 48h window every run to find the handful still unchecked, now running
-- every 10 minutes (migration 180) instead of 20. A partial index on just
-- the unchecked rows lets Postgres jump straight to them regardless of
-- how many already-checked orders sit in the same window — same query,
-- same safety-net retry behavior for a persistently-failing order, just
-- fast.
create index if not exists idx_orders_delivery_window_unchecked
  on public.orders (created_at)
  where delivery_window_checked_at is null;
