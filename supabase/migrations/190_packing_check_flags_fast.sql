-- Dec 21 2026: packing_check_flags (189) scanned every order and every
-- order_item on each call (~0.5 s alone, ~3 s under load, polled every
-- 30 s by every open dashboard), which slowed the whole panel. Same
-- result, but it now only reads today's orders, each of those customers'
-- last 5 orders (via an index on the normalized customer name) and the
-- last 10 days of items (only when the item rule is on).

create or replace function public.customer_key(p text)
returns text language sql immutable parallel safe
as $$ select lower(regexp_replace(coalesce(p,''),'[^a-zA-Z0-9]','','g')) $$;

create index if not exists idx_orders_customer_key_soid
  on public.orders (public.customer_key(customer_name), sales_order_id);
create index if not exists idx_orders_sales_order_id_pattern
  on public.orders (sales_order_id text_pattern_ops);

create or replace function public.packing_check_flags(p_date date, p_min_replacements int default 4)
returns table(
  order_item_id uuid, sales_order_id text, customer_name text, item_name text,
  status text, packed_at timestamptz, packed_by text,
  customer_flag boolean, customer_reason text,
  item_flag boolean, item_reason text,
  checked_by text, checked_at timestamptz)
language sql stable security invoker set search_path = public as $$
with today as (
  select o.sales_order_id, o.customer_name, public.customer_key(o.customer_name) as ck
  from orders o
  where o.sales_order_id like to_char(p_date,'YYYY-MM-DD') || '-%'
    and coalesce(o.status,'') <> 'cancelled'
),
keys as (select distinct ck from today where ck <> ''),
last5 as (
  select k.ck, x.sales_order_id
  from keys k
  cross join lateral (
    select o.sales_order_id
    from orders o
    where public.customer_key(o.customer_name) = k.ck
      and o.sales_order_id < to_char(p_date + 1,'YYYY-MM-DD')
      and o.sales_order_id ~ '^\d{4}-\d{2}-\d{2}'
      and coalesce(o.status,'') <> 'cancelled'
    order by o.sales_order_id desc
    limit 5
  ) x
),
cust as (
  select l.ck,
         string_agg(distinct oi.item_name || ' (' || to_char(left(l.sales_order_id,10)::date,'DD Mon') || ')', ', ') as reason
  from last5 l
  join order_items oi on oi.sales_order_id = l.sales_order_id
  where oi.status <> 'cancelled'
    and oi.description ~* '\m(replacement|replace|replaced|exchange)\M'
  group by l.ck
),
item_counts as (
  select oi.item_name, count(*) as n
  from order_items oi
  join orders o on o.sales_order_id = oi.sales_order_id
  where p_min_replacements < 100000
    and oi.sales_order_id >= to_char(p_date - 9,'YYYY-MM-DD')
    and oi.sales_order_id <  to_char(p_date + 1,'YYYY-MM-DD')
    and oi.status <> 'cancelled'
    and coalesce(o.status,'') <> 'cancelled'
    and oi.description ~* '\m(replacement|replace|replaced|exchange)\M'
  group by oi.item_name
),
top_items as (select item_name, n from item_counts where n >= p_min_replacements)
select oi.id, oi.sales_order_id, t.customer_name, oi.item_name,
       oi.status, oi.packed_at, oi.packed_by,
       (c.ck is not null), c.reason,
       (ti.item_name is not null),
       case when ti.item_name is not null then ti.n || ' replacements in last 10 days' end,
       a.checked_by, a.checked_at
from today t
join order_items oi on oi.sales_order_id = t.sales_order_id
left join cust c on c.ck = t.ck
left join top_items ti on ti.item_name = oi.item_name
left join packing_check_acks a on a.sales_order_id = t.sales_order_id
where oi.status <> 'cancelled'
  and (c.ck is not null or ti.item_name is not null);
$$;
revoke all on function public.packing_check_flags(date,int) from public, anon;
grant execute on function public.packing_check_flags(date,int) to authenticated;
