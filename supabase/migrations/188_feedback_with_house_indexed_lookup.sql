-- admin_feedback_with_house(): same columns, same rows, same order as 185,
-- and the same rule for picking a house (most recent customer_phones /
-- orders / invoice_line_items row in the last 90 days whose last 10 digits
-- match the feedback phone). Instead of normalising and sorting ~34k phone
-- rows to then match ~60 feedback rows, it looks each feedback phone up
-- through the indexes from 187. ~90 ms -> ~6 ms in testing.
create or replace function public.admin_feedback_with_house()
returns table (
  id uuid, phone_number text, improvement_text text, recommend_score int,
  created_at timestamptz, house_name text
)
language sql
stable
security definer
as $$
  with f as (
    select cf.*, right(regexp_replace(coalesce(cf.phone_number,''), '\D', '', 'g'), 10) as fnorm
    from public.customer_feedback cf
  )
  select f.id, f.phone_number, f.improvement_text, f.recommend_score, f.created_at, h.customer_name as house_name
  from f
  left join lateral (
    select s.customer_name from (
      (select cp.customer_name, cp.created_at from public.customer_phones cp
        where right(regexp_replace(cp.phone_number, '\D', '', 'g'), 10) = f.fnorm
          and cp.created_at >= now() - interval '90 days'
        order by cp.created_at desc limit 1)
      union all
      (select o.customer_name, o.created_at from public.orders o
        where o.phone is not null and o.phone <> ''
          and right(regexp_replace(o.phone, '\D', '', 'g'), 10) = f.fnorm
          and o.created_at >= now() - interval '90 days'
        order by o.created_at desc limit 1)
      union all
      (select li.customer_name, li.created_at from public.invoice_line_items li
        where li.phone_number is not null and li.phone_number <> ''
          and right(regexp_replace(li.phone_number, '\D', '', 'g'), 10) = f.fnorm
          and li.created_at >= now() - interval '90 days'
        order by li.created_at desc limit 1)
    ) s order by s.created_at desc limit 1
  ) h on f.fnorm <> ''
  order by f.created_at desc;
$$;

grant execute on function public.admin_feedback_with_house() to authenticated;
