-- Speeds up the Feedback and Stock tabs. Additive indexes only: no data,
-- column or policy changes. (Applied to production 2026-12-13.)
--
-- Phone lookups by the last 10 digits, so admin_feedback_with_house() can
-- find each feedback phone's house directly instead of normalising and
-- sorting every phone row from the last 90 days (see 188).
create index if not exists idx_customer_phones_phone_norm on public.customer_phones (right(regexp_replace(phone_number, '\D', '', 'g'), 10), created_at desc);
create index if not exists idx_orders_phone_norm on public.orders (right(regexp_replace(phone, '\D', '', 'g'), 10), created_at desc) where phone is not null and phone <> '';
create index if not exists idx_line_items_phone_norm on public.invoice_line_items (right(regexp_replace(phone_number, '\D', '', 'g'), 10), created_at desc) where phone_number is not null and phone_number <> '';
-- Feedback unread badge (newest feedback row), polled every 2 minutes.
create index if not exists idx_customer_feedback_created on public.customer_feedback (created_at desc);
-- Stock tab: one day's opening-stock history, newest first.
create index if not exists idx_stock_opening_history_date_changed on public.stock_opening_history (date, changed_at desc);
