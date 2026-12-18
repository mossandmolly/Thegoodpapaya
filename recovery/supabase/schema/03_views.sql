-- 03_views.sql : views in public/private (4). No materialized views exist.
-- Apply after 02_tables.sql. buyer_weight_check uses security_invoker=true; the other three run with owner (postgres) rights.
SET search_path = public, extensions;

CREATE OR REPLACE VIEW public.buyer_weight_check WITH (security_invoker=true) AS
 WITH bought AS (
         SELECT l.purchase_date AS date,
            COALESCE(c.item_name, l.item_name) AS item_name,
            sum(l.qty) FILTER (WHERE true) AS bought_qty_raw,
            string_agg(DISTINCT l.unit, ', '::text) AS bought_units,
            sum(
                CASE
                    WHEN l.unit = 'kg'::text THEN l.qty
                    WHEN l.unit = 'pc'::text AND c.piece_approx_kg IS NOT NULL THEN l.qty * c.piece_approx_kg
                    WHEN l.unit = 'box'::text AND c.box_approx_kg IS NOT NULL THEN l.qty * c.box_approx_kg
                    ELSE NULL::numeric
                END) AS bought_kg,
            bool_or(l.unit <> 'kg'::text) AS approx,
            bool_and(
                CASE
                    WHEN l.unit = 'kg'::text THEN true
                    WHEN l.unit = 'pc'::text AND c.piece_approx_kg IS NOT NULL THEN true
                    WHEN l.unit = 'box'::text AND c.box_approx_kg IS NOT NULL THEN true
                    ELSE false
                END) AS convertible,
            sum(l.cost) AS bought_cost,
            string_agg(DISTINCT p.buyer_name, ', '::text) AS buyers
           FROM buyer_purchase_lines l
             JOIN buyer_payments p ON p.id = l.payment_id
             LEFT JOIN catalog c ON c.id = l.catalog_id OR l.catalog_id IS NULL AND lower(c.item_name) = lower(l.item_name)
          GROUP BY l.purchase_date, (COALESCE(c.item_name, l.item_name))
        ), received AS (
         SELECT stock_purchases.date,
            lower(stock_purchases.item_name) AS k,
            sum(stock_purchases.qty) AS received_qty
           FROM stock_purchases
          GROUP BY stock_purchases.date, (lower(stock_purchases.item_name))
        )
 SELECT b.date,
    b.item_name,
    b.bought_qty_raw,
    b.bought_units,
    round(b.bought_kg, 2) AS bought_kg,
    b.approx,
    b.bought_cost,
    b.buyers,
    round(r.received_qty, 2) AS received_kg,
        CASE
            WHEN r.received_qty IS NULL THEN 'waiting'::text
            WHEN NOT b.convertible OR b.bought_kg IS NULL THEN 'cannot_compare'::text
            WHEN abs(r.received_qty - b.bought_kg) <= GREATEST(0.25, b.bought_kg *
            CASE
                WHEN b.approx THEN 0.10
                ELSE 0.03
            END) THEN 'green'::text
            ELSE 'red'::text
        END AS weight_status,
    round(r.received_qty - b.bought_kg, 2) AS diff_kg
   FROM bought b
     LEFT JOIN received r ON r.date = b.date AND r.k = lower(b.item_name);

CREATE OR REPLACE VIEW public.buyer_weight_check2 AS
 WITH bought AS (
         SELECT l.purchase_date AS date,
            COALESCE(c.item_name, l.item_name) AS item_name,
            sum(l.qty) AS bought_qty_raw,
            string_agg(DISTINCT l.unit, ', '::text) AS bought_units,
            sum(
                CASE
                    WHEN l.unit = 'kg'::text THEN l.qty
                    WHEN l.unit = 'pc'::text AND c.piece_approx_kg IS NOT NULL THEN l.qty * c.piece_approx_kg
                    WHEN l.unit = 'box'::text AND c.box_approx_kg IS NOT NULL THEN l.qty * c.box_approx_kg
                    ELSE NULL::numeric
                END) AS bought_kg,
            bool_or(l.unit <> 'kg'::text) AS approx,
            bool_and(
                CASE
                    WHEN l.unit = 'kg'::text THEN true
                    WHEN l.unit = 'pc'::text AND c.piece_approx_kg IS NOT NULL THEN true
                    WHEN l.unit = 'box'::text AND c.box_approx_kg IS NOT NULL THEN true
                    ELSE false
                END) AS convertible,
            sum(l.cost) AS bought_cost,
            string_agg(DISTINCT p.buyer_name, ', '::text) AS buyers
           FROM buyer_purchase_lines l
             JOIN buyer_payments p ON p.id = l.payment_id
             LEFT JOIN catalog c ON c.id = l.catalog_id OR l.catalog_id IS NULL AND lower(c.item_name) = lower(l.item_name)
          GROUP BY l.purchase_date, (COALESCE(c.item_name, l.item_name))
        ), received AS (
         SELECT stock_purchases.date,
            lower(stock_purchases.item_name) AS k,
            sum(stock_purchases.qty) AS received_qty
           FROM stock_purchases
          WHERE stock_purchases.buyer_line_id IS NULL
          GROUP BY stock_purchases.date, (lower(stock_purchases.item_name))
        )
 SELECT b.date,
    b.item_name,
    b.bought_qty_raw,
    b.bought_units,
    round(b.bought_kg, 2) AS bought_kg,
    b.approx,
    b.bought_cost,
    b.buyers,
    round(r.received_qty, 2) AS received_kg,
        CASE
            WHEN r.received_qty IS NULL THEN 'yellow'::text
            WHEN NOT b.convertible OR b.bought_kg IS NULL THEN 'yellow'::text
            WHEN abs(r.received_qty - b.bought_kg) <= GREATEST(0.25, b.bought_kg *
            CASE
                WHEN b.approx THEN 0.10
                ELSE 0.03
            END) THEN 'green'::text
            ELSE 'red'::text
        END AS weight_status,
        CASE
            WHEN r.received_qty IS NULL THEN 'No stock entry yet'::text
            WHEN NOT b.convertible OR b.bought_kg IS NULL THEN 'No kg weight for this unit'::text
            ELSE NULL::text
        END AS weight_note,
    round(r.received_qty - b.bought_kg, 2) AS diff_kg
   FROM bought b
     LEFT JOIN received r ON r.date = b.date AND r.k = lower(b.item_name);

CREATE OR REPLACE VIEW public.order_customer_lookup AS
 SELECT sales_order_id,
    customer_name,
    phone,
    razorpay_url,
    invoice_status,
    status,
    delivery_status,
    delivered_at,
    delivery_notes,
    delivery_photo_path,
    invoice_total,
    payment_collected,
    payment_collected_method,
    payment_collected_at,
    delivery_photo_paths,
    assigned_rider,
    deliver_by,
    admin_notes,
    delivered_by,
    trip_override,
    deliver_after,
    invoice_downloaded_at,
    dispatched_at,
    is_pickup,
    qr_image_url,
    admin_action_needed,
    admin_action_reason,
    whatsapp_raw_text,
    whatsapp_group_name,
    society,
    created_at,
    sequence_number,
    sequenced_at,
    discount_type,
    discount_value,
    payment_refunded,
    refunded_at,
    refund_amount,
    refund_reason,
    payment_pending_verification,
    payment_claimed_method,
    payment_claimed_at,
    payment_claimed_by,
    source
   FROM orders;

CREATE OR REPLACE VIEW public.purchase_changes AS
 SELECT id,
    to_char((at AT TIME ZONE 'Asia/Kolkata'::text), 'DD Mon HH24:MI'::text) AS at_ist,
    at,
    COALESCE(actor, 'Unknown'::text) AS who,
    via,
        CASE table_name
            WHEN 'buyer_purchase_lines'::text THEN 'Buyer line'::text
            WHEN 'stock_purchases'::text THEN 'Purchases tab'::text
            WHEN 'daily_expenses'::text THEN 'Expense'::text
            WHEN 'buyer_payments'::text THEN 'Buyer payment'::text
            ELSE table_name
        END AS what,
    action,
    purchase_date,
    item_name,
    summary,
    row_id
   FROM purchase_change_log;
