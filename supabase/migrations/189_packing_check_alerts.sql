-- Bag check alert on Order overview (Dec 21 2026, Somya's ask).
-- A store manager double checks a bag by hand; nothing is blocked
-- (packing, invoicing and OFD carry on as before). An item is flagged when:
--  (a) its customer got a replacement in any of their last 5 orders
--      (orders up to and including the day being packed), or
--  (b) the item got p_min_replacements (default 4) or more replacements in
--      the last 10 days (Dec 21: Nagpur orange 6, custard apple 4).
-- A replacement = a non-cancelled order_items line whose description says
-- replacement / replace / replaced / exchange (same words staff already use).
-- Customers are matched on customer_name with spaces and punctuation removed.

create table if not exists public.packing_check_acks(
  sales_order_id text primary key references public.orders(sales_order_id) on delete cascade,
  checked_by text,
  checked_at timestamptz not null default now()
);
alter table public.packing_check_acks enable row level security;
create policy packing_check_acks_authenticated_all on public.packing_check_acks
  for all to authenticated using (true) with check (true);
grant select, insert, update, delete on public.packing_check_acks to authenticated;

create or replace function public.packing_check_flags(p_date date, p_min_replacements int default 4)
returns table(
  order_item_id uuid, sales_order_id text, customer_name text, item_name text,
  status text, packed_at timestamptz, packed_by text,
  customer_flag boolean, customer_reason text,
  item_flag boolean, item_reason text,
  checked_by text, checked_at timestamptz)
language sql stable security invoker set search_path = public as $$
with o as (
  select o.sales_order_id, o.customer_name, left(o.sales_order_id,10) as d,
         lower(regexp_replace(coalesce(o.customer_name,''),'[^a-zA-Z0-9]','','g')) as ck
  from orders o
  where coalesce(o.status,'') <> 'cancelled'
    and o.sales_order_id ~ '^\d{4}-\d{2}-\d{2}'
    and left(o.sales_order_id,10) <= to_char(p_date,'YYYY-MM-DD')
),
rep as (
  select oi.sales_order_id, oi.item_name
  from order_items oi
  where oi.status <> 'cancelled'
    and oi.description ~* '\m(replacement|replace|replaced|exchange)\M'
),
today as (select distinct ck from o where d = to_char(p_date,'YYYY-MM-DD') and ck <> ''),
ranked as (
  select o.*, row_number() over (partition by o.ck order by o.d desc, o.sales_order_id desc) rn
  from o join today t using (ck)
),
cust as (
  select r.ck,
         string_agg(distinct rep.item_name || ' (' || to_char(r.d::date,'DD Mon') || ')', ', ') as reason
  from ranked r join rep using (sales_order_id)
  where r.rn <= 5
  group by r.ck
),
item_counts as (
  select rep.item_name, count(*) as n
  from rep join o using (sales_order_id)
  where o.d > to_char(p_date - 10,'YYYY-MM-DD')
  group by rep.item_name
),
top_items as (
  select item_name, n from item_counts where n >= p_min_replacements
)
select oi.id, oi.sales_order_id, o.customer_name, oi.item_name,
       oi.status, oi.packed_at, oi.packed_by,
       (c.ck is not null), c.reason,
       (ti.item_name is not null),
       case when ti.item_name is not null then ti.n || ' replacements in last 10 days' end,
       a.checked_by, a.checked_at
from order_items oi
join o on o.sales_order_id = oi.sales_order_id
left join cust c on c.ck = o.ck
left join top_items ti on ti.item_name = oi.item_name
left join packing_check_acks a on a.sales_order_id = oi.sales_order_id
where o.d = to_char(p_date,'YYYY-MM-DD')
  and oi.status <> 'cancelled'
  and (c.ck is not null or ti.item_name is not null);
$$;
revoke all on function public.packing_check_flags(date,int) from public, anon;
grant execute on function public.packing_check_flags(date,int) to authenticated;
