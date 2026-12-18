-- As pg_dump does: do not validate SQL function bodies at create time (public.get_orders_by_phone refers to orders.sales_id, which no longer exists on the live database either).
SET check_function_bodies = off;

-- 04_functions.sql : all functions in schemas public and private (42), from pg_get_functiondef, owner postgres.
-- Apply AFTER 02_tables.sql and 03_views.sql (several are LANGUAGE sql and are validated against tables at create time).
-- private.call_* functions read a shared secret from table private.app_secrets (row data NOT included here; re-insert it on rebuild).
-- Redactions: inline Supabase anon JWTs in private.call_accounts_recon and private.call_mark_order_paid; a hard-coded phone number in public.get_invoices_by_phone.

CREATE OR REPLACE FUNCTION private.call_accounts_recon(p_action text DEFAULT 'refresh'::text)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_secret text; v_id bigint;
begin
  if p_action not in ('recon', 'refresh', 'list') then
    raise exception 'p_action must be recon, refresh or list';
  end if;
  select secret into v_secret from private.app_secrets where name = 'mark_order_paid';
  select net.http_post(
    url := 'https://fykqprogzqcfzrgwlrem.supabase.co/functions/v1/accounts-recon',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer <REDACTED:supabase_jwt_anon>',
      'x-internal-secret', v_secret),
    body := jsonb_build_object('action', p_action),
    timeout_milliseconds := 120000
  ) into v_id;
  return v_id;
end $function$
;

CREATE OR REPLACE FUNCTION private.call_mark_order_paid(p_sales_order_id text, p_commit boolean DEFAULT false, p_method text DEFAULT 'online'::text, p_marked_by text DEFAULT 'claude'::text)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_secret text; v_id bigint;
begin
  -- orders.payment_collected_method only allows 'cash' or 'online'
  if p_method not in ('cash', 'online') then
    raise exception 'p_method must be cash or online';
  end if;
  select secret into v_secret from private.app_secrets where name = 'mark_order_paid';
  select net.http_post(
    url := 'https://fykqprogzqcfzrgwlrem.supabase.co/functions/v1/mark-order-paid',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer <REDACTED:supabase_jwt_anon>',
      'x-internal-secret', v_secret),
    body := jsonb_build_object('sales_order_id', p_sales_order_id, 'commit', p_commit,
                               'method', p_method, 'marked_by', p_marked_by),
    timeout_milliseconds := 30000
  ) into v_id;
  return v_id;
end $function$
;

CREATE OR REPLACE FUNCTION private.push_standing_orders(d date)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
declare r record; oid text; n int := 0;
begin
  if extract(dow from d) = 0 then return 'sunday, skipped'; end if;
  for r in select * from private.standing_orders where active loop
    oid := to_char(d,'YYYY-MM-DD') || '-' || lower(regexp_replace(r.customer_name,'[^A-Za-z0-9]','','g'));
    if not exists (select 1 from public.orders where sales_order_id = oid) then
      insert into public.orders (sales_order_id,customer_name,contact_name,phone,source,status,invoice_status,delivery_status,payment_method)
      values (oid,r.customer_name,r.customer_name,r.phone,'manual','active','pending','not_dispatched','cod');
    end if;
    if not exists (select 1 from public.order_items where sales_order_id = oid and item_name = r.item_name) then
      insert into public.order_items (sales_order_id,item_name,description,requested_quantity,status)
      values (oid,r.item_name,r.description,r.qty,'open');
      n := n + 1;
    end if;
  end loop;
  return n || ' lines added for ' || d;
end $function$
;

CREATE OR REPLACE FUNCTION public.add_packer_unit_note()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  if new.item_name ilike 'cherry tomato%' then
    if coalesce(new.description,'') not ilike '%WEIGHT ONLY%' then
      new.description := coalesce(nullif(new.description,''), new.item_name) || ' | ENTER WEIGHT ONLY';
    end if;
  elsif (exists (select 1 from public.catalog c where c.item_name = new.item_name and c.unit = 'box')
         or new.item_name ilike '%coconut%' or new.item_name ilike '%white dragon%' or new.item_name ilike '%pomelo%')
     and coalesce(new.description,'') not ilike '%BOXES/UNITS%' then
    new.description := coalesce(nullif(new.description,''), new.item_name) || ' | ENTER NUMBER OF BOXES/UNITS, NOT WEIGHT';
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.admin_feedback_with_house()
 RETURNS TABLE(id uuid, phone_number text, improvement_text text, recommend_score integer, created_at timestamp with time zone, house_name text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
AS $function$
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
$function$
;

CREATE OR REPLACE FUNCTION public.admin_houses_for_phone(p_phone text)
 RETURNS TABLE(customer_name text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
AS $function$
  with phone_owners as (
    select phone_number as phone, customer_name from public.customer_phones
    union
    select phone, customer_name from public.orders where phone is not null and phone <> ''
    union
    select phone_number, customer_name from public.invoice_line_items where phone_number is not null and phone_number <> ''
  )
  select distinct customer_name
  from phone_owners
  where right(regexp_replace(phone, '\D', '', 'g'), 10)
      = right(regexp_replace(p_phone, '\D', '', 'g'), 10)
  order by customer_name;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_invoices_for_customer_name(p_name text)
 RETURNS TABLE(id uuid, customer_name text, phone_number text, invoice_date date, invoice_number text, zoho_invoice_id text, item_name text, requested_quantity numeric, final_quantity numeric, item_price numeric, invoice_total numeric, payment_link text, payment_link_id text, payment_status text, pdf_url text, created_at timestamp with time zone, updated_at timestamp with time zone, balance numeric, amount_paid numeric, sales_order_id text, payment_collected_at timestamp with time zone, discount_type text, discount_value numeric)
 LANGUAGE sql
 STABLE SECURITY DEFINER
AS $function$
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
  where ili.customer_name ilike '%' || p_name || '%'
    and ili.invoice_date >= date '2026-10-27'
  order by ili.invoice_date desc, ili.invoice_number desc;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_invoices_for_phone(p_phone text)
 RETURNS TABLE(id uuid, customer_name text, phone_number text, invoice_date date, invoice_number text, zoho_invoice_id text, item_name text, requested_quantity numeric, final_quantity numeric, item_price numeric, invoice_total numeric, payment_link text, payment_link_id text, payment_status text, pdf_url text, created_at timestamp with time zone, updated_at timestamp with time zone, balance numeric, amount_paid numeric, sales_order_id text, payment_collected_at timestamp with time zone, discount_type text, discount_value numeric)
 LANGUAGE sql
 STABLE SECURITY DEFINER
AS $function$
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
  where (ili.phone_number = p_phone
     or ili.phone_number = '+91' || p_phone
     or ili.phone_number = regexp_replace(p_phone, '^\+91', ''))
    and ili.invoice_date >= date '2026-10-27'
  order by ili.invoice_date desc, ili.invoice_number desc;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_multi_house_numbers()
 RETURNS TABLE(phone text, house_count integer, houses text[])
 LANGUAGE sql
 STABLE SECURITY DEFINER
AS $function$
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
$function$
;

CREATE OR REPLACE FUNCTION public.admin_phone_mapping_signature(p_phone text)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
AS $function$
  with phone_owners as (
    select phone_number as phone, customer_name from public.customer_phones
    union all
    select phone, customer_name from public.orders where phone is not null and phone <> ''
    union all
    select phone_number, customer_name from public.invoice_line_items where phone_number is not null and phone_number <> ''
  ),
  normalized as (
    select
      customer_name,
      coalesce(substring(customer_name from '(\d+)(?!.*\d)'), lower(trim(customer_name))) as door_key
    from phone_owners
    where right(regexp_replace(phone, '\D', '', 'g'), 10)
        = right(regexp_replace(p_phone, '\D', '', 'g'), 10)
  )
  select array_to_string(array_agg(distinct door_key order by door_key), ',')
  from normalized;
$function$
;

CREATE OR REPLACE FUNCTION public.buyer_rate_compare(p_rates jsonb, p_date date DEFAULT CURRENT_DATE)
 RETURNS TABLE(item_name text, matched boolean, rate_per_kg numeric, earlier_rate_per_kg numeric, change_pct numeric, our_price_per_kg numeric, wastage_pct numeric, margin_pct numeric, floor_price_per_kg numeric, flag text)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  with r as (
    select x->>'item_name' as name, (x->>'rate_per_kg')::numeric as rate
    from jsonb_array_elements(p_rates) x
  ),
  m as (
    select r.name, r.rate, c.item_name as cat_name, c.unit, c.unit_price, c.piece_approx_kg, c.box_approx_kg, c.subsection, c.category
    from r left join lateral (
      select * from catalog c where lower(c.item_name) = lower(r.name)
      union all
      select * from catalog c where c.item_name ilike '%' || r.name || '%' and not exists (select 1 from catalog c2 where lower(c2.item_name)=lower(r.name))
      limit 1) c on true
  ),
  e as (
    select m.*,
      (select sum(s.cost) / nullif(sum(s.qty), 0) from stock_purchases s
        where lower(s.item_name) = lower(m.cat_name) and s.date >= p_date - 7 and s.date < p_date and s.cost is not null and s.qty > 0) as earlier,
      case when m.unit = 'piece' and m.piece_approx_kg > 0 then m.unit_price / m.piece_approx_kg
           when m.unit = 'box' and m.box_approx_kg > 0 then m.unit_price / m.box_approx_kg
           else m.unit_price end as price_kg,
      case when m.subsection = 'Leafy Greens' then 20 when m.category = 'vegetable' then 10 else 12 end as w
    from m
  )
  select coalesce(cat_name, name), cat_name is not null, rate, round(earlier, 2),
         round((rate - earlier) / nullif(earlier, 0) * 100, 1),
         round(price_kg, 2), w,
         round((price_kg - rate / (1 - w / 100.0)) / nullif(price_kg, 0) * 100, 1),
         ceil(rate / (1 - w / 100.0) / 0.75),
         case when cat_name is null then 'not in catalog'
              when price_kg > 0 and (price_kg - rate / (1 - w / 100.0)) / price_kg < 0.25 then 'margin red'
              when earlier > 0 and (rate - earlier) / earlier <= -0.05 then 'offer chance'
              when earlier > 0 and (rate - earlier) / earlier >= 0.05 then 'rate up'
              else 'steady' end
  from e;
$function$
;

CREATE OR REPLACE FUNCTION public.catalog_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN NEW.updated_at := now(); RETURN NEW; END;
$function$
;

CREATE OR REPLACE FUNCTION public.check_mark_order_paid_secret(p_secret text)
 RETURNS boolean
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from private.app_secrets where name = 'mark_order_paid' and secret = p_secret);
$function$
;

CREATE OR REPLACE FUNCTION public.check_price_push_secret(p_secret text)
 RETURNS boolean
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from private.app_secrets where name = 'price_push' and secret = p_secret);
$function$
;

CREATE OR REPLACE FUNCTION public.claim_invoice_lock(p_sales_order_id text, p_owner text)
 RETURNS boolean
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with ins as (
    insert into public.invoice_locks (sales_order_id, locked_by, locked_at)
    values (p_sales_order_id, p_owner, now())
    on conflict (sales_order_id) do update
      set locked_by = excluded.locked_by, locked_at = now()
      where public.invoice_locks.locked_at < now() - interval '2 minutes'
    returning 1
  )
  select exists (select 1 from ins);
$function$
;

CREATE OR REPLACE FUNCTION public.extract_community(customer_name text)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
AS $function$
declare
  parts text[];
  i int;
begin
  parts := string_to_array(trim(customer_name), ' ');
  -- Walk from the end, find last token with a digit = door number
  for i in reverse array_length(parts, 1)..1 loop
    if parts[i] ~ '\d' then
      -- Everything before this token is the community
      if i = 1 then return null; end if;
      return array_to_string(parts[1:i-1], ' ');
    end if;
  end loop;
  return customer_name; -- fallback
end;
$function$
;

CREATE OR REPLACE FUNCTION public.get_invoices_by_customer(p_name text)
 RETURNS TABLE(id uuid, customer_name text, phone_number text, invoice_date date, invoice_number text, zoho_invoice_id text, item_name text, requested_quantity numeric, final_quantity numeric, item_price numeric, invoice_total numeric, payment_link text, payment_link_id text, payment_status text, pdf_url text, created_at timestamp with time zone, updated_at timestamp with time zone, balance numeric, amount_paid numeric, sales_order_id text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
AS $function$
  select
    id, customer_name, phone_number, invoice_date,
    invoice_number, zoho_invoice_id, item_name,
    requested_quantity, final_quantity, item_price,
    invoice_total, payment_link, payment_link_id,
    payment_status, pdf_url, created_at, updated_at,
    balance, amount_paid, sales_order_id
  from public.invoice_line_items
  where lower(customer_name) = lower(p_name)
  order by invoice_date desc, invoice_number desc;
$function$
;

CREATE OR REPLACE FUNCTION public.get_invoices_by_phone(p_phone text)
 RETURNS TABLE(id uuid, customer_name text, phone_number text, invoice_date date, invoice_number text, zoho_invoice_id text, item_name text, requested_quantity numeric, final_quantity numeric, item_price numeric, invoice_total numeric, payment_link text, payment_link_id text, payment_status text, pdf_url text, created_at timestamp with time zone, updated_at timestamp with time zone, balance numeric, amount_paid numeric, sales_order_id text, payment_collected_at timestamp with time zone, discount_type text, discount_value numeric)
 LANGUAGE sql
 STABLE SECURITY DEFINER
AS $function$
  with recent_invoices as (
    select ili.zoho_invoice_id
    from public.invoice_line_items ili
    where (ili.phone_number = p_phone
       or ili.phone_number = '+91' || p_phone
       or ili.phone_number = regexp_replace(p_phone, '^\+91', ''))
      and (
        ili.invoice_date >= date '2026-10-27'
        or (ili.phone_number = '<REDACTED:phone_number>' and ili.invoice_date >= date '2026-10-01')
      )
    group by ili.zoho_invoice_id, ili.invoice_date, ili.invoice_number
    order by ili.invoice_date desc, ili.invoice_number desc
    limit case when p_phone in ('<REDACTED:phone_number>', '+91<REDACTED:phone_number>') then 9999 else 10 end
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
$function$
;

CREATE OR REPLACE FUNCTION public.get_open_orders_by_phone(p_phone text)
 RETURNS TABLE(sales_order_id text, customer_name text, created_at timestamp with time zone, item_id uuid, item_name text, description text, requested_quantity numeric, item_status text, unit_price numeric, unit text, sold_by_piece boolean, piece_approx_kg numeric, box_approx_kg numeric, subsection text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
AS $function$
  select
    o.sales_order_id, o.customer_name, o.created_at,
    oi.id, oi.item_name, oi.description, oi.requested_quantity, oi.status as item_status,
    c.unit_price, c.unit, c.sold_by_piece, c.piece_approx_kg, c.box_approx_kg, c.subsection
  from public.orders o
  join public.order_items oi on oi.sales_order_id = o.sales_order_id
  left join public.catalog c on c.item_name = oi.item_name
  where (o.phone = p_phone or o.phone = '+91' || p_phone or o.phone = regexp_replace(p_phone, '^\+91', ''))
    and coalesce(o.invoice_status, 'pending') != 'done'
    and coalesce(o.status, 'open') != 'cancelled'
    and coalesce(oi.status, 'open') != 'cancelled'
    and o.created_at >= now() - interval '14 days'
  order by o.created_at desc, oi.item_name;
$function$
;

CREATE OR REPLACE FUNCTION public.get_order_deliver_by(p_sales_order_id text)
 RETURNS TABLE(deliver_by time without time zone)
 LANGUAGE sql
 SECURITY DEFINER
AS $function$
  select deliver_by from public.order_customer_lookup where sales_order_id = p_sales_order_id;
$function$
;

CREATE OR REPLACE FUNCTION public.get_orders_by_phone(p_phone text)
 RETURNS TABLE(sales_id text, order_date date, contact_name text, customer_name text, community text, cart jsonb, total numeric, payment_method text, status text, created_at timestamp with time zone)
 LANGUAGE sql
 SECURITY DEFINER
AS $function$
  select
    sales_id,
    created_at::date as order_date,
    contact_name,
    customer_name,
    community,
    cart,
    total,
    payment_method,
    status,
    created_at
  from orders
  where phone = regexp_replace(p_phone, '^\+91', '')
     or phone = p_phone
  order by created_at desc;
$function$
;

CREATE OR REPLACE FUNCTION public.log_purchase_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  claims jsonb; r text; who text; via text; o jsonb; n jsonb; chg text[]; summ text; k text;
  skip text[] := array['edited_at','edit_note','checked_at','check_status','check_note','screenshot_amount','written_total','market','is_late','late_reason'];
begin
  begin claims := nullif(current_setting('request.jwt.claims', true), '')::jsonb; exception when others then claims := null; end;
  r := coalesce(claims->>'role', current_user::text);
  o := case when TG_OP in ('UPDATE','DELETE') then to_jsonb(OLD) end;
  n := case when TG_OP in ('INSERT','UPDATE') then to_jsonb(NEW) end;

  -- The buyer app's own copies in the Purchases table are logged through buyer_purchase_lines.
  if TG_TABLE_NAME = 'stock_purchases' and r = 'service_role'
     and coalesce(n->>'buyer_line_id', o->>'buyer_line_id') is not null then
    return null;
  end if;

  if TG_OP = 'UPDATE' then
    select array_agg(key order by key) into chg from jsonb_object_keys(n) key
      where n->key is distinct from o->key
        and not (TG_TABLE_NAME = 'buyer_payments' and key = any(skip))
        and not (TG_TABLE_NAME <> 'buyer_payments' and key in ('edited_at','edit_note'));
    if chg is null then return null; end if;
    summ := (select string_agg(key || ': ' || coalesce(o->>key,'-') || ' → ' || coalesce(n->>key,'-'), '; ' order by key) from unnest(chg) key);
    summ := pcl_desc(TG_TABLE_NAME, o) || ' | ' || summ;
  else
    summ := pcl_desc(TG_TABLE_NAME, coalesce(n, o));
  end if;

  who := nullif(current_setting('app.actor', true), '');
  if r = 'service_role' then
    via := 'Buyer app';
    if who is null and TG_OP = 'INSERT' then
      if TG_TABLE_NAME = 'buyer_purchase_lines' then
        select buyer_name into who from buyer_payments where id = (n->>'payment_id')::uuid;
      elsif TG_TABLE_NAME = 'buyer_payments' then
        who := n->>'buyer_name';
      elsif TG_TABLE_NAME = 'daily_expenses' and (n->>'description') like '% · buyer app' then
        who := regexp_replace(regexp_replace(n->>'description', ' · buyer app$', ''), '^.* · ', '');
      end if;
    end if;
  elsif r = 'authenticated' then
    via := 'Ops dashboard (signed in)';
    who := coalesce(who, claims->>'email', claims->>'sub');
  elsif r = 'anon' then
    via := 'Ops dashboard / web, not signed in';
  else
    via := 'Direct SQL (Claude or Supabase SQL editor)';
    who := coalesce(who, 'Claude / direct SQL');
  end if;

  insert into purchase_change_log(table_name, row_id, action, purchase_date, item_name, actor, via, db_role, summary, changed, before, after)
  values (TG_TABLE_NAME, coalesce(n->>'id', o->>'id')::uuid, lower(TG_OP),
    coalesce(n->>'purchase_date', o->>'purchase_date', n->>'date', o->>'date')::date,
    coalesce(n->>'item_name', o->>'item_name', n->>'category', o->>'category', n->>'buyer_name', o->>'buyer_name'),
    who, via, r, summ, chg, o, n);
  return null;
end $function$
;

CREATE OR REPLACE FUNCTION public.match_community_priority(p_text text)
 RETURNS TABLE(unique_id text, rank integer, matched_keyword text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
AS $function$
  select cp.unique_id, cp.rank, k.keyword
  from public.community_priority_keywords k
  join public.community_priority cp on cp.unique_id = k.community_unique_id
  where p_text is not null and strpos(lower(p_text), lower(k.keyword)) > 0
  order by length(k.keyword) desc   -- longest/most-specific keyword wins on overlap
  limit 1;
$function$
;

CREATE OR REPLACE FUNCTION public.move_orders_to_sequence(p_sales_order_ids text[], p_sequence_number numeric)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  update public.orders
     set sequence_number = p_sequence_number
   where sales_order_id = any(p_sales_order_ids);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.order_items_apply_standing_instructions()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  cust_name text; norm_key text; packer_text text; delivery_text text;
begin
  select customer_name into cust_name from public.orders where sales_order_id = new.sales_order_id;
  if cust_name is null then return new; end if;
  norm_key := lower(regexp_replace(cust_name, '[^a-zA-Z0-9]', '', 'g'));
  if norm_key = '' then return new; end if;
  select string_agg(instructions, '; ' order by created_at) into packer_text
    from public.customer_instructions where normalized_key = norm_key and target in ('packer','both');
  select string_agg(instructions, '; ' order by created_at) into delivery_text
    from public.customer_instructions where normalized_key = norm_key and target in ('delivery','both');
  if packer_text is not null and (new.description is null or new.description !~ '\[(Standing|SI):') then
    new.description := nullif(trim(both ' ' from coalesce(new.description,'') || ' [SI: ' || packer_text || ']'), '');
  end if;
  if delivery_text is not null and (new.delivery_instructions is null or new.delivery_instructions !~ '\[(Standing|SI):') then
    new.delivery_instructions := nullif(trim(both ' ' from coalesce(new.delivery_instructions,'') || ' [SI: ' || delivery_text || ']'), '');
  end if;
  return new;
end; $function$
;

CREATE OR REPLACE FUNCTION public.order_items_auto_nobill()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  IF NEW.item_status IS NULL AND NEW.description IS NOT NULL AND (
    LOWER(NEW.description) LIKE '%replacement%' OR
    LOWER(NEW.description) LIKE '%exchange%'    OR
    LOWER(NEW.description) LIKE '%sample%'
  ) THEN
    NEW.item_status := 'NOBILL';
  END IF;
  RETURN NEW;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.orders_canonicalize_customer_name()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  norm_key  text;
  canonical text;
begin
  norm_key := lower(regexp_replace(new.customer_name, '[^a-zA-Z0-9]', '', 'g'));
  if norm_key = '' then
    return new;
  end if;

  -- If customers already has more than one row for this key (a
  -- pre-existing duplicate from before this migration, or before the
  -- sync-customers dedup fix), the choice can't be arbitrary — that would
  -- just reintroduce the exact "which spelling wins" inconsistency this
  -- migration exists to remove. Prefer a Zoho-verified row over one only
  -- ever auto-created from an order (zoho_contact_id is null for those —
  -- see orders_ensure_customer, migration 019/020), then whichever
  -- synced most recently, then alphabetical as a last, purely-for-
  -- determinism tiebreak. This is a safety net for the transition, not a
  -- fix for the underlying duplicate — see this migration's diagnostic
  -- query up top.
  select customer_name into canonical
    from public.customers
   where normalized_key = norm_key
   order by (zoho_contact_id is not null) desc, synced_at desc nulls last, customer_name asc
   limit 1;

  if canonical is not null then
    -- A known customer — always use the spelling already on file,
    -- whatever this particular order happened to be typed/parsed as.
    new.customer_name := canonical;
  else
    -- First order ever for this customer — nothing to match against yet,
    -- so THIS order's spelling becomes the canonical one going forward
    -- (via orders_ensure_customer, migration 019/020). Title-case it
    -- properly rather than locking in whatever raw casing came in
    -- ("VILLA 60", "villa signature 60") as that customer's name forever.
    new.customer_name := initcap(trim(regexp_replace(new.customer_name, '\s+', ' ', 'g')));
  end if;

  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.orders_ensure_customer()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  if lower(regexp_replace(new.customer_name, '[^a-zA-Z0-9]', '', 'g')) = '' then
    return new;
  end if;

  insert into public.customers (customer_name)
  values (new.customer_name)
  on conflict (customer_name) do nothing;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.orders_fill_phone_from_customer()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.phone is null or new.phone = '' then
    select phone_number into new.phone
      from public.customer_phones
     where customer_name = new.customer_name
     order by created_at desc
     limit 1;
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.orders_set_community()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  if new.community is null or trim(new.community) = '' then
    new.community := extract_community(new.customer_name);
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.orders_sync_communities()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  if new.community is not null then
    insert into communities(name) values (new.community)
    on conflict (name) do nothing;
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.pcl_desc(t text, r jsonb)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select case t
    when 'buyer_purchase_lines' then concat_ws(' · ', r->>'item_name', nullif(concat_ws(' ', r->>'qty', r->>'unit'),''), '₹'||(r->>'cost'), r->>'market')
    when 'stock_purchases' then concat_ws(' · ', r->>'item_name', case when r->>'bought_qty' is not null then 'bought '||(r->>'bought_qty') end, 'received '||coalesce(r->>'qty','-'), case when r->>'cost' is not null then '₹'||(r->>'cost') end, r->>'source')
    when 'daily_expenses' then concat_ws(' · ', r->>'category', r->>'description', '₹'||(r->>'amount'))
    when 'buyer_payments' then concat_ws(' · ', r->>'buyer_name', r->>'method', '₹'||(r->>'written_total'), r->>'market')
    else r::text end
$function$
;

CREATE OR REPLACE FUNCTION public.pcl_fill_actor()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  update purchase_change_log set actor = NEW.edited_by
   where id = (select id from purchase_change_log
                where table_name = 'buyer_purchase_lines' and row_id = NEW.line_id
                  and action = case NEW.action when 'delete' then 'delete' else 'update' end
                  and actor is null and at > now() - interval '5 minutes'
                order by id desc limit 1);
  return null;
end $function$
;

CREATE OR REPLACE FUNCTION public.purchase_changes_between(p_from timestamp with time zone, p_to timestamp with time zone DEFAULT now())
 RETURNS TABLE(who text, via text, changes bigint, inserts bigint, updates bigint, deletes bigint, first_at text, last_at text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(actor,'Unknown'), via, count(*),
    count(*) filter (where action='insert'), count(*) filter (where action='update'), count(*) filter (where action='delete'),
    to_char(min(at) at time zone 'Asia/Kolkata','DD Mon HH24:MI'), to_char(max(at) at time zone 'Asia/Kolkata','DD Mon HH24:MI')
  from purchase_change_log where at >= p_from and at < p_to
  group by 1,2 order by 3 desc
$function$
;

CREATE OR REPLACE FUNCTION public.release_invoice_lock(p_sales_order_id text, p_owner text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  delete from public.invoice_locks where sales_order_id = p_sales_order_id and locked_by = p_owner;
$function$
;

CREATE OR REPLACE FUNCTION public.rename_order_customer(p_old_sales_order_id text, p_new_customer_name text, p_new_sales_order_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  t record;
begin
  if not exists (select 1 from public.orders where sales_order_id = p_old_sales_order_id) then
    raise exception 'Order % not found', p_old_sales_order_id;
  end if;
  if p_old_sales_order_id <> p_new_sales_order_id
     and exists (select 1 from public.orders where sales_order_id = p_new_sales_order_id) then
    raise exception 'An order already exists for % — pick a different name or merge manually', p_new_sales_order_id;
  end if;

  set constraints all deferred;

  -- information_schema.columns also lists VIEWS (order_customer_lookup
  -- exposes sales_order_id) — a simple single-table view like that one is
  -- auto-updatable in Postgres, so an UPDATE against it silently rewrites
  -- the underlying orders row's sales_order_id *by itself*, before the
  -- explicit orders update below runs — which then matches zero rows
  -- (nothing has the old id anymore) and silently no-ops, leaving
  -- customer_name unchanged. Restrict to base tables only (pg_class
  -- relkind 'r') so the loop can never again touch orders except through
  -- the one explicit statement that sets both columns together.
  for t in
    select c.table_name
    from information_schema.columns c
    join pg_class pc on pc.relname = c.table_name and pc.relkind = 'r'
    join pg_namespace pn on pn.oid = pc.relnamespace and pn.nspname = c.table_schema
    where c.table_schema = 'public' and c.column_name = 'sales_order_id' and c.table_name <> 'orders'
  loop
    execute format(
      'update public.%I set sales_order_id = $1 where sales_order_id = $2',
      t.table_name
    ) using p_new_sales_order_id, p_old_sales_order_id;
  end loop;

  update public.orders
     set sales_order_id = p_new_sales_order_id,
         customer_name  = p_new_customer_name
   where sales_order_id = p_old_sales_order_id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.set_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  new.updated_at = now();
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.sync_communities()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  if new.community is not null then
    insert into communities(name) values (new.community)
    on conflict (name) do nothing;
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.update_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin new.updated_at = now(); return new; end;
$function$
;

CREATE OR REPLACE FUNCTION public.wa_item_words()
 RETURNS TABLE(w text)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select distinct t from catalog c,
    lateral regexp_split_to_table(lower(c.item_name), '[^a-z]+') t
  where coalesce(c.active, true) and length(t) >= 4
    and t not in ('green','yellow','white','black','pink','gold','large','small','medium','organic','striped','local','sweet',
                  'seedless','globe','royal','lady','water','baby','long','round','bottle','spring','imported','english','indian',
                  'leaves','flash','basket','transport','fruit','apple','jumbo','bundle')
  union select 'apple' union select 'apples';
$function$
;

CREATE OR REPLACE FUNCTION public.wa_listener_gaps(p_from timestamp with time zone, p_to timestamp with time zone DEFAULT now())
 RETURNS TABLE(gap_start timestamp with time zone, gap_end timestamp with time zone, minutes integer)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  with hb as (
    select at from whatsapp_listener_heartbeats
    where status = 'connected' and at between p_from - interval '10 minutes' and p_to
    union all select p_from union all select p_to
  ), o as (
    select at, lead(at) over (order by at) nxt from hb
  )
  select at, nxt, (extract(epoch from nxt - at) / 60)::int
  from o where nxt is not null and nxt - at > interval '7 minutes'
  order by at;
$function$
;

CREATE OR REPLACE FUNCTION public.wa_messages_review(p_from timestamp with time zone, p_to timestamp with time zone DEFAULT now())
 RETURNS TABLE(sent_ist text, group_name text, sender text, msg_type text, body text, has_media boolean, media_path text, parsed_lines text, unmatched_words text, maybe_missed_order boolean, msg_id text)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  with m as (
    select * from whatsapp_group_messages g
    where g.sent_at >= p_from and g.sent_at < p_to
      and g.msg_type not in ('reaction', 'protocol', 'sticker')
      and not (
        g.msg_type = 'text' and (
          g.body ~* '^\s*(ok+|okay|okk+|k|kk|thanks?|thank\s*you|thanku|thx|ty|tq|noted|sure|done|yes|no|received|got\s*it|great|nice|good|welcome|fine|cool|hmm+|alright|ji|haan|ha|theek\s*hai|thik\s*hai)[\s.!🙏👍😊🙂❤️]*$'
          or g.body !~ '[[:alnum:]]'
        )
      )
  ), iw as (select w from wa_item_words()),
  rows as (
    select m.id mid,
      string_agg(p.item_name || ' ' || coalesce(p.quantity, '?') || coalesce(' (' || nullif(p.description, '') || ')', ''), '; ' order by p.created_at) lines,
      lower(string_agg(coalesce(p.item_name, '') || ' ' || coalesce(p.description, '') || ' ' || coalesce(p.customer_name, ''), ' ')) blob
    from m join whatsapp_parsed_orders p
      on p.group_name = m.group_name
     and m.body is not null and length(m.body) > 0
     and strpos(p.raw_text, m.body) > 0
     and p.created_at between m.saved_at - interval '2 minutes' and m.saved_at + interval '30 minutes'
    group by m.id
  ), words as (
    select m.id mid, string_agg(distinct w, ' ') uw
    from m join rows r on r.mid = m.id,
      lateral regexp_split_to_table(lower(m.body), '[^a-z'']+') w
    where length(w) >= 3
      and strpos(r.blob, w) = 0
      and strpos(lower(coalesce(m.group_name, '')), w) = 0
      and w not in ('kg','kgs','gm','gms','gram','grams','pcs','piece','pieces','box','boxes','packet','packets','pack','nos','dozen','half','quarter',
        'and','the','for','please','pls','plz','also','add','send','need','want','tomorrow','today','morning','evening','afternoon','night','tmrw','tmr',
        'thanks','thank','you','hai','bhi','dena','aur','one','two','three','four','five','six','seven','eight','nine','ten','flat','villa','tower','block',
        'order','orders','can','get','with','from','this','that','will','sir','mam','maam','madam','bhaiya','hello','good','not','any','some','more','each',
        'deliver','delivery','before','after','are','was','have','has','had','its','it''s','our','your','yours','mine','what','when','which','who','how',
        'should','would','could','them','they','there','here','all','just','only','same','fresh','ripe','sweet','big','small','medium','large','per',
        'like','let','know','okay','yes','wing','floor','apt','apartment','urgent','asap','early','late','sending','pick','again','well')
    group by m.id
  )
  select to_char(m.sent_at at time zone 'Asia/Kolkata', 'DD Mon HH12:MI AM'),
    m.group_name, coalesce(m.sender_name, m.sender_phone), m.msg_type, m.body,
    m.media_path is not null or m.msg_type in ('image','video','audio','voice','document'),
    m.media_path, r.lines, wd.uw,
    (r.lines is null and m.body is not null and (
       m.body ~* '\d+\s*(kg|kgs|g|gm|gms|grams?|pcs?|pieces?|box(es)?|nos|dozen)\M'
       or exists (select 1 from iw where lower(m.body) ~ ('\m' || iw.w))
    )),
    m.msg_id
  from m left join rows r on r.mid = m.id left join words wd on wd.mid = m.id
  order by m.sent_at;
$function$
;

-- ---------------------------------------------------------------------------
-- EXECUTE privileges that differ from the Supabase default
-- (default = PUBLIC, anon, authenticated, service_role all have EXECUTE).
-- Functions not listed below keep the default.
REVOKE ALL ON FUNCTION private.call_accounts_recon(text) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION private.call_mark_order_paid(text, boolean, text, text) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION private.push_standing_orders(date) FROM PUBLIC, anon, authenticated, service_role;
-- service_role only:
REVOKE ALL ON FUNCTION public.check_mark_order_paid_secret(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_mark_order_paid_secret(text) TO service_role;
REVOKE ALL ON FUNCTION public.check_price_push_secret(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_price_push_secret(text) TO service_role;
REVOKE ALL ON FUNCTION public.claim_invoice_lock(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_invoice_lock(text, text) TO service_role;
REVOKE ALL ON FUNCTION public.release_invoice_lock(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_invoice_lock(text, text) TO service_role;
REVOKE ALL ON FUNCTION public.purchase_changes_between(timestamp with time zone, timestamp with time zone) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purchase_changes_between(timestamp with time zone, timestamp with time zone) TO service_role;
REVOKE ALL ON FUNCTION public.rename_order_customer(text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rename_order_customer(text, text, text) TO service_role;
REVOKE ALL ON FUNCTION public.wa_item_words() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wa_item_words() TO service_role;
REVOKE ALL ON FUNCTION public.wa_listener_gaps(timestamp with time zone, timestamp with time zone) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wa_listener_gaps(timestamp with time zone, timestamp with time zone) TO service_role;
REVOKE ALL ON FUNCTION public.wa_messages_review(timestamp with time zone, timestamp with time zone) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wa_messages_review(timestamp with time zone, timestamp with time zone) TO service_role;
-- authenticated + service_role (no PUBLIC/anon):
REVOKE ALL ON FUNCTION public.move_orders_to_sequence(text[], numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.move_orders_to_sequence(text[], numeric) TO authenticated, service_role;
-- anon + authenticated + service_role (no PUBLIC):
REVOKE ALL ON FUNCTION public.get_order_deliver_by(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_order_deliver_by(text) TO anon, authenticated, service_role;
