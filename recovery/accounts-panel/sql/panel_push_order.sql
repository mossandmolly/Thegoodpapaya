-- panel_push_order: push one New orders card from the accounts panel.
-- Dec 21: delivery instructions (p.instructions) go to order_items.delivery_instructions,
-- the field the ops dashboard, packers and riders read. Adding to an open order also adds
-- the note to that order's existing lines, and the new lines carry the order's combined note.
CREATE OR REPLACE FUNCTION public.panel_push_order(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_date date := (p->>'date')::date;
  v_name text := trim(regexp_replace(coalesce(p->>'name',''), '\s+', ' ', 'g'));
  v_key text := lower(regexp_replace(coalesce(p->>'name',''), '[^a-zA-Z0-9]', '', 'g'));
  v_by time := nullif(p->>'deliver_by','')::time;
  v_after time := nullif(p->>'deliver_after','')::time;
  v_instr text := nullif(left(trim(regexp_replace(coalesce(p->>'instructions',''), '\s+', ' ', 'g')), 300), '');
  v_line_instr text;
  v_lines jsonb := coalesce(p->'lines','[]'::jsonb);
  v_rows uuid[] := coalesce((select array_agg(x::uuid) from jsonb_array_elements_text(coalesce(p->'row_ids','[]'::jsonb)) x), '{}');
  v_id text; v_base text; v_try text; v_n int := 1; v_new boolean := false;
  v_bad text; v_out jsonb;
begin
  if v_date is null then raise exception 'Pick a delivery date'; end if;
  if extract(isodow from v_date) = 7 then raise exception 'No deliveries on Sunday'; end if;
  if v_name !~ '[0-9]' then raise exception 'The name needs a flat number'; end if;
  if jsonb_array_length(v_lines) = 0 then raise exception 'No lines to push'; end if;
  select string_agg(l->>'item', ', ') into v_bad from jsonb_array_elements(v_lines) l
   where not exists (select 1 from catalog c where c.active and lower(c.item_name) = lower(l->>'item'))
      or coalesce(nullif(l->>'qty','')::numeric, 0) <= 0 or (l->>'qty')::numeric > 100;
  if v_bad is not null then raise exception 'Check item or quantity: %', v_bad; end if;

  -- an open (not invoiced) order for this customer on that day takes the lines
  select sales_order_id into v_id from orders
   where status = 'active' and invoice_status = 'pending'
     and lower(regexp_replace(customer_name, '[^a-zA-Z0-9]', '', 'g')) = v_key
     and sales_order_id like v_date::text || '-%'
   order by created_at limit 1 for update;

  v_line_instr := v_instr;
  if v_id is null then
    v_base := v_date::text || '-' || v_key; v_try := v_base;
    while exists (select 1 from orders where sales_order_id = v_try) loop
      v_n := v_n + 1; v_try := v_base || '-' || v_n;
    end loop;
    insert into orders (sales_order_id, customer_name, contact_name, phone, source, status, invoice_status,
                        delivery_status, payment_method, deliver_by, deliver_after, notes, whatsapp_raw_text, whatsapp_group_name)
    values (v_try, v_name, v_name,
            (select o.phone from orders o where lower(regexp_replace(o.customer_name, '[^a-zA-Z0-9]', '', 'g')) = v_key
               and coalesce(o.phone,'') <> '' order by o.created_at desc limit 1),
            'manual', 'active', 'pending', 'not_dispatched', 'cod', v_by, v_after,
            nullif(p->>'notes',''), nullif(p->>'raw',''), nullif(p->>'group',''))
    returning sales_order_id into v_id;
    update orders set contact_name = customer_name where sales_order_id = v_id;
    v_new := true;
  else
    update orders set deliver_by = case when v_by is null then deliver_by when deliver_by is null then v_by else least(deliver_by, v_by) end,
                      deliver_after = coalesce(deliver_after, v_after)
     where sales_order_id = v_id;
    if v_instr is not null then
      -- the order's existing lines carry the new note too, so riders see it whichever line they read
      update order_items
         set delivery_instructions = case when coalesce(delivery_instructions,'') = '' then v_instr
                                          else delivery_instructions || ' · ' || v_instr end
       where sales_order_id = v_id
         and position(lower(v_instr) in lower(coalesce(delivery_instructions,''))) = 0;
      select coalesce(nullif(delivery_instructions,''), v_instr) into v_line_instr
        from order_items where sales_order_id = v_id order by created_at limit 1;
      v_line_instr := coalesce(v_line_instr, v_instr);
    end if;
  end if;

  insert into order_items (sales_order_id, item_name, description, requested_quantity, status, delivery_instructions)
  select v_id, c.item_name, nullif(trim(l->>'desc'),''), round((l->>'qty')::numeric, 4), 'open', v_line_instr
    from jsonb_array_elements(v_lines) l
    join lateral (select item_name from catalog c where c.active and lower(c.item_name) = lower(l->>'item') limit 1) c on true;

  if array_length(v_rows, 1) > 0 then
    update whatsapp_parsed_orders set cleared = true, sales_order = v_id where id = any(v_rows);
  end if;

  insert into panel_order_log (by_name, action, sales_order_id, customer_name, source, lines, row_ids, note)
  values (nullif(p->>'by',''), 'push', v_id, (select customer_name from orders where sales_order_id = v_id),
          nullif(p->>'source',''), v_lines, v_rows,
          (case when v_new then 'new order' else 'added to open order' end) || coalesce('; delivery instructions: ' || v_instr, ''));

  select jsonb_build_object('sales_order_id', v_id, 'customer_name', o.customer_name, 'new', v_new,
                            'lines', jsonb_array_length(v_lines), 'deliver_by', o.deliver_by, 'instructions', v_instr)
    into v_out from orders o where o.sales_order_id = v_id;
  return v_out;
end $function$;
