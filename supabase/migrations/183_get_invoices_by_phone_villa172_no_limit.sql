-- Villa 172 (9818310952) was exempted from the Oct 27 date cutoff
-- (migration 182) so her October invoices would be eligible at all — but
-- the RPC also hard-limits everyone to their 10 MOST RECENT invoices
-- (migration 104), and now that every one of her historical invoices is
-- back in play, her October ones rank past the top 10 for a customer this
-- frequent and get cut off anyway. Switching from a flat `limit 10` to a
-- per-row rank lets this phone's limit be raised separately from
-- everyone else's, same scoped-exception approach as 182.
drop function if exists public.get_invoices_by_phone(text);
create or replace function public.get_invoices_by_phone(p_phone text)
returns table (
  id uuid, customer_name text, phone_number text, invoice_date date,
  invoice_number text, zoho_invoice_id text, item_name text,
  requested_quantity numeric, final_quantity numeric, item_price numeric,
  invoice_total numeric, payment_link text, payment_link_id text,
  payment_status text, pdf_url text, created_at timestamptz, updated_at timestamptz,
  balance numeric, amount_paid numeric, sales_order_id text,
  payment_collected_at timestamptz, discount_type text, discount_value numeric
)
language sql
stable
security definer
as $$
  with recent_invoices as (
    select ili.zoho_invoice_id
    from public.invoice_line_items ili
    where (ili.phone_number = p_phone
       or ili.phone_number = '+91' || p_phone
       or ili.phone_number = regexp_replace(p_phone, '^\+91', ''))
      and (ili.invoice_date >= date '2026-10-27' or ili.phone_number = '9818310952')
    group by ili.zoho_invoice_id, ili.invoice_date, ili.invoice_number
    order by ili.invoice_date desc, ili.invoice_number desc
    -- 9818310952 (Villa 172) is also exempt from the normal 10-invoice cap
    -- (migration 104) — same reasoning as the date-cutoff exception above:
    -- once her older invoices are back in play at all, a customer this
    -- frequent would otherwise have them immediately pushed back out by
    -- the flat limit.
    limit case when p_phone in ('9818310952', '+919818310952') then 9999 else 10 end
  )
  select
    ili.id, ili.customer_name, ili.phone_number, ili.invoice_date,
    ili.invoice_number, ili.zoho_invoice_id, ili.item_name,
    ili.requested_quantity, ili.final_quantity, ili.item_price,
    ili.invoice_total,
    o.razorpay_url                                     as payment_link,
    o.razorpay_link_id                                  as payment_link_id,
    case
      when o.balance_due <= 0  then 'paid'
      when o.amount_paid > 0   then 'partially_paid'
      else 'pending'
    end                                                  as payment_status,
    ili.pdf_url, ili.created_at, ili.updated_at,
    coalesce(o.balance_due, ili.balance)                 as balance,
    coalesce(o.amount_paid, ili.amount_paid)             as amount_paid,
    ili.sales_order_id,
    o.payment_collected_at,
    o.discount_type,
    o.discount_value
  from public.invoice_line_items ili
  left join public.orders o on o.sales_order_id = ili.sales_order_id
  where ili.zoho_invoice_id in (select zoho_invoice_id from recent_invoices)
  order by ili.invoice_date desc, ili.invoice_number desc;
$$;

grant execute on function public.get_invoices_by_phone(text) to anon;
