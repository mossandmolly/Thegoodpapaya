-- admin_multi_house_numbers() and admin_feedback_with_house() both scan
-- EVERY row, ever, across customer_phones/orders/invoice_line_items with
-- no date bound at all, then run a regexp_replace() on every one of them
-- before being able to group/join -- nothing indexable, since everything
-- is wrapped in a function call. At current data volume (tens of
-- thousands of rows), this is a genuinely expensive full-dataset scan on
-- every single tab-open, not just something disk IO throttling makes
-- feel slow. Both features exist to catch a CURRENT phone-mapping
-- mistake or read RECENT feedback -- a 90-day window serves that purpose
-- fully; a mismapping or feedback entry from a year ago isn't what
-- either tab is actually for. Bounding both cuts the scanned row count
-- dramatically.
create or replace function public.admin_multi_house_numbers()
returns table (phone text, house_count int, houses text[])
language sql
stable
security definer
as $$
  with phone_owners as (
    select phone_number as phone, customer_name from public.customer_phones
      where created_at >= now() - interval '90 days'
    union all
    select phone, customer_name from public.orders
      where phone is not null and phone <> '' and created_at >= now() - interval '90 days'
    union all
    select phone_number, customer_name from public.invoice_line_items
      where phone_number is not null and phone_number <> '' and created_at >= now() - interval '90 days'
  ),
  normalized as (
    select
      right(regexp_replace(phone, '\D', '', 'g'), 10) as phone_norm,
      customer_name
    from phone_owners
    where regexp_replace(phone, '\D', '', 'g') <> ''
  )
  select
    phone_norm,
    count(distinct customer_name)::int,
    array_agg(distinct customer_name order by customer_name)
  from normalized
  group by phone_norm
  having count(distinct customer_name) > 1
  order by count(distinct customer_name) desc, phone_norm;
$$;

grant execute on function public.admin_multi_house_numbers() to authenticated;

create or replace function public.admin_feedback_with_house()
returns table (
  id uuid, phone_number text, improvement_text text, recommend_score int,
  created_at timestamptz, house_name text
)
language sql
stable
security definer
as $$
  with phone_owners as (
    select phone_number as phone, customer_name, created_at as src_created_at from public.customer_phones
      where created_at >= now() - interval '90 days'
    union all
    select phone, customer_name, created_at from public.orders
      where phone is not null and phone <> '' and created_at >= now() - interval '90 days'
    union all
    select phone_number, customer_name, created_at from public.invoice_line_items
      where phone_number is not null and phone_number <> '' and created_at >= now() - interval '90 days'
  ),
  normalized as (
    select
      right(regexp_replace(phone, '\D', '', 'g'), 10) as phone_norm,
      customer_name,
      src_created_at
    from phone_owners
    where regexp_replace(phone, '\D', '', 'g') <> ''
  ),
  best as (
    select distinct on (phone_norm) phone_norm, customer_name
    from normalized
    order by phone_norm, src_created_at desc
  )
  select
    f.id, f.phone_number, f.improvement_text, f.recommend_score, f.created_at,
    b.customer_name as house_name
  from public.customer_feedback f
  left join best b on b.phone_norm = right(regexp_replace(coalesce(f.phone_number,''), '\D', '', 'g'), 10)
  order by f.created_at desc;
$$;

grant execute on function public.admin_feedback_with_house() to authenticated;
