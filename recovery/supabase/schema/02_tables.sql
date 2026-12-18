-- 02_tables.sql : sequences, tables, constraints, indexes and comments for schemas public and private
-- Captured 2026-12-18 from project fykqprogzqcfzrgwlrem. Structure only, no rows.
-- 60 tables (public 56, private 4 as of capture; see README for schema drift during capture).
SET search_path = public, extensions;
SET check_function_bodies = false;

-- ---------------------------------------------------------------------------
-- Sequences (serial-style; identity sequences are created by the identity columns themselves)
CREATE SEQUENCE IF NOT EXISTS private.link_sweep_1217_n_seq AS integer INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1;
CREATE SEQUENCE IF NOT EXISTS public.operations_snapshots_id_seq AS bigint INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;
CREATE SEQUENCE IF NOT EXISTS public.price_change_log_id_seq AS bigint INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;
CREATE SEQUENCE IF NOT EXISTS public.purchase_change_log_id_seq AS bigint INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;
CREATE SEQUENCE IF NOT EXISTS public.recon_runs_id_seq AS bigint INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;
CREATE SEQUENCE IF NOT EXISTS public.reminder_log_id_seq AS bigint INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;

-- ---------------------------------------------------------------------------
-- Tables
CREATE TABLE private.app_secrets (
    name text NOT NULL,
    secret text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE private.link_sweep_1217 (
    n integer DEFAULT nextval('private.link_sweep_1217_n_seq'::regclass) NOT NULL,
    name text,
    invoice text,
    amount numeric,
    sales_order_id text,
    phone text,
    link text,
    status text DEFAULT 'todo'::text,
    note text
);

CREATE TABLE private.reminder_sweep_1217 (
    n integer NOT NULL,
    name text,
    amount numeric,
    link text,
    phone text,
    zoho numeric,
    status text,
    note text,
    req bigint
);

CREATE TABLE private.standing_orders (
    customer_name text NOT NULL,
    phone text,
    item_name text NOT NULL,
    qty numeric NOT NULL,
    description text,
    active boolean DEFAULT true,
    note text
);

CREATE TABLE public.adhoc_payment_links (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    phone text NOT NULL,
    amount numeric NOT NULL,
    description text,
    razorpay_link_id text NOT NULL,
    payment_url text NOT NULL,
    created_by text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.app_settings (
    key text NOT NULL,
    value text
);

CREATE TABLE public.buyer_app_settings (
    key text NOT NULL,
    value text NOT NULL
);

CREATE TABLE public.buyer_line_edits (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    line_id uuid,
    payment_id uuid,
    action text NOT NULL,
    before jsonb,
    after jsonb,
    edited_by text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.buyer_payments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    buyer_name text NOT NULL,
    seller_name text,
    market text,
    purchase_date date NOT NULL,
    method text NOT NULL,
    screenshot_path text,
    written_total numeric DEFAULT 0 NOT NULL,
    screenshot_amount numeric,
    check_status text DEFAULT 'pending'::text NOT NULL,
    check_note text,
    checked_at timestamp with time zone,
    is_late boolean DEFAULT false NOT NULL,
    late_reason text,
    client_ref text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.buyer_purchase_lines (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    payment_id uuid NOT NULL,
    catalog_id uuid,
    item_name text NOT NULL,
    qty numeric NOT NULL,
    unit text NOT NULL,
    cost numeric NOT NULL,
    purchase_date date NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    market text,
    edited_at timestamp with time zone,
    edit_note text
);

CREATE TABLE public.buyer_rate_sheets (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    buyer_name text NOT NULL,
    market text,
    sheet_date date NOT NULL,
    photo_path text NOT NULL,
    status text DEFAULT 'new'::text NOT NULL,
    rates jsonb,
    report jsonb,
    read_at timestamp with time zone,
    client_ref text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.catalog (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    item_name text NOT NULL,
    unit_price numeric(10,2) DEFAULT 0 NOT NULL,
    unit text DEFAULT 'kg'::text NOT NULL,
    active boolean DEFAULT true NOT NULL,
    zoho_item_id text,
    synced_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    weight_kg numeric,
    pcs_per_kg numeric,
    category text,
    image_url text,
    sold_by_piece boolean DEFAULT false NOT NULL,
    piece_approx_kg numeric,
    subsection text,
    out_of_stock boolean DEFAULT false NOT NULL,
    image_backfill_checked_at timestamp with time zone,
    sold_by_box boolean DEFAULT false NOT NULL,
    box_approx_kg numeric,
    default_unit text,
    todays_special boolean DEFAULT false NOT NULL,
    special_caption text
);

CREATE TABLE public.catalog_price_snapshots (
    date date NOT NULL,
    item_name text NOT NULL,
    unit_price numeric NOT NULL,
    snapshotted_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.communities (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    lat double precision,
    lng double precision,
    combinable_group text,
    stack_rank integer,
    no_later_than time without time zone,
    verified boolean DEFAULT false NOT NULL
);

CREATE TABLE public.community_combinable_group_members (
    group_id uuid NOT NULL,
    community_unique_id text NOT NULL
);

CREATE TABLE public.community_combinable_groups (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.community_locations (
    community_name text NOT NULL,
    lat double precision,
    lng double precision,
    geocoded_at timestamp with time zone
);

CREATE TABLE public.community_priority (
    unique_id text NOT NULL,
    display_name text NOT NULL,
    rank integer,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    default_deliver_by text
);

CREATE TABLE public.community_priority_keywords (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    community_unique_id text NOT NULL,
    keyword text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.customer_feedback (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    phone_number text,
    improvement_text text,
    recommend_score integer,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.customer_instructions (
    normalized_key text NOT NULL,
    display_name text NOT NULL,
    instructions text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    target text DEFAULT 'both'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.customer_phones (
    customer_name text NOT NULL,
    phone_number text NOT NULL,
    label text DEFAULT 'primary'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.customers (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    customer_name text NOT NULL,
    zoho_contact_id text,
    active boolean DEFAULT true NOT NULL,
    synced_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    normalized_key text GENERATED ALWAYS AS (lower(regexp_replace(customer_name, '[^a-zA-Z0-9]'::text, ''::text, 'g'::text))) STORED
);

CREATE TABLE public.daily_expenses (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    date date NOT NULL,
    category text NOT NULL,
    description text,
    amount numeric NOT NULL,
    created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.daily_fruit_packer_overrides (
    item_name text NOT NULL,
    override_date date NOT NULL,
    packer_id uuid NOT NULL,
    set_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.daily_sales (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    date date NOT NULL,
    item_name text NOT NULL,
    quantity_sold numeric NOT NULL,
    amount numeric NOT NULL,
    unit text,
    created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.invoice_line_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    customer_name text NOT NULL,
    phone_number text,
    invoice_date date NOT NULL,
    invoice_number text NOT NULL,
    zoho_invoice_id text NOT NULL,
    item_name text NOT NULL,
    requested_quantity numeric(10,3) NOT NULL,
    final_quantity numeric(10,3) NOT NULL,
    item_price numeric(12,2) NOT NULL,
    invoice_total numeric(12,2) NOT NULL,
    payment_link text,
    payment_link_id text,
    payment_status text DEFAULT 'pending'::text NOT NULL,
    pdf_url text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    balance numeric,
    amount_paid numeric,
    sales_order_id text,
    line_number integer NOT NULL
);

CREATE TABLE public.invoice_locks (
    sales_order_id text NOT NULL,
    locked_by text NOT NULL,
    locked_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.invoice_page_visits (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    phone_number text NOT NULL,
    customer_name text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.invoice_pricing_settings (
    id integer DEFAULT 1 NOT NULL,
    source text DEFAULT 'catalog'::text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_by text
);

CREATE TABLE public.invoice_queue (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    sales_order_id text NOT NULL,
    status text DEFAULT 'queued'::text NOT NULL,
    error_message text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.operations_snapshots (
    id bigint DEFAULT nextval('operations_snapshots_id_seq'::regclass) NOT NULL,
    snapshot_at timestamp with time zone NOT NULL,
    operation_id uuid NOT NULL,
    final_quantity numeric,
    status text
);

CREATE TABLE public.order_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    sales_order_id text NOT NULL,
    item_name text NOT NULL,
    description text,
    requested_quantity numeric NOT NULL,
    final_quantity numeric,
    status text DEFAULT 'open'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    carried_forward boolean DEFAULT false NOT NULL,
    delivery_instructions text,
    collected boolean DEFAULT false NOT NULL,
    packed_by text,
    packed_at timestamp with time zone,
    no_bill boolean DEFAULT false NOT NULL,
    pre_cancel_status text,
    pending_review boolean DEFAULT false NOT NULL,
    assigned_packer_id uuid,
    self_cancelled boolean DEFAULT false NOT NULL,
    self_cancelled_at timestamp with time zone
);

CREATE TABLE public.orders (
    sales_order_id text NOT NULL,
    customer_name text NOT NULL,
    community text,
    phone text,
    contact_name text,
    source text DEFAULT 'website'::text NOT NULL,
    payment_method text DEFAULT 'cod'::text NOT NULL,
    notes text,
    cart jsonb,
    invoice_status text DEFAULT 'pending'::text NOT NULL,
    zoho_invoice_id text,
    invoice_number text,
    invoice_date date,
    invoice_total numeric(10,2),
    amount_paid numeric(10,2) DEFAULT 0 NOT NULL,
    balance_due numeric(10,2),
    razorpay_link_id text,
    razorpay_url text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    status text DEFAULT 'active'::text NOT NULL,
    delivery_status text DEFAULT 'not_dispatched'::text NOT NULL,
    delivered_at timestamp with time zone,
    delivery_notes text,
    delivery_photo_path text,
    payment_collected boolean DEFAULT false NOT NULL,
    payment_collected_method text,
    payment_collected_at timestamp with time zone,
    delivery_photo_paths text[] DEFAULT '{}'::text[] NOT NULL,
    assigned_rider text,
    deliver_by time without time zone,
    admin_notes text,
    delivered_by text,
    trip_override text,
    deliver_after time without time zone,
    invoice_downloaded_at timestamp with time zone,
    dispatched_at timestamp with time zone,
    is_pickup boolean DEFAULT false NOT NULL,
    qr_code_id text,
    qr_image_url text,
    admin_action_needed boolean DEFAULT false NOT NULL,
    admin_action_reason text,
    qr_created_at timestamp with time zone,
    pre_cancel_invoice_status text,
    whatsapp_raw_text text,
    whatsapp_group_name text,
    society text,
    sequence_number numeric,
    sequenced_at timestamp with time zone,
    discount_type text,
    discount_value numeric,
    payment_refunded boolean DEFAULT false NOT NULL,
    refunded_at timestamp with time zone,
    refund_amount numeric,
    refund_reason text,
    payment_pending_verification boolean DEFAULT false NOT NULL,
    payment_claimed_method text,
    payment_claimed_at timestamp with time zone,
    payment_claimed_by text,
    delivery_window_checked_at timestamp with time zone
);

CREATE TABLE public.packer_assignments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    packer_id uuid NOT NULL,
    item_name text NOT NULL
);

CREATE TABLE public.packer_sequence_state (
    id integer DEFAULT 1 NOT NULL,
    recent_group_names text[] DEFAULT '{}'::text[] NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.packers (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    category text
);

CREATE TABLE public.phone_mapping_review_dismissals (
    phone_norm text NOT NULL,
    signature text NOT NULL,
    dismissed_by text,
    dismissed_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.price_change_log (
    id bigint DEFAULT nextval('price_change_log_id_seq'::regclass) NOT NULL,
    changed_at timestamp with time zone DEFAULT now() NOT NULL,
    batch_id text,
    item_name text NOT NULL,
    zoho_item_id text,
    old_price numeric,
    new_price numeric NOT NULL,
    zoho_status text,
    catalog_status text,
    error text
);

CREATE TABLE public.purchase_change_log (
    id bigint DEFAULT nextval('purchase_change_log_id_seq'::regclass) NOT NULL,
    at timestamp with time zone DEFAULT now() NOT NULL,
    table_name text NOT NULL,
    row_id uuid,
    action text NOT NULL,
    purchase_date date,
    item_name text,
    actor text,
    via text,
    db_role text,
    summary text,
    changed text[],
    before jsonb,
    after jsonb
);

CREATE TABLE public.razorpay_bulk_payment_links (
    razorpay_link_id text NOT NULL,
    phone text NOT NULL,
    breakdown jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    consumed_at timestamp with time zone,
    payment_url text
);

CREATE TABLE public.razorpay_payment_events (
    razorpay_payment_id text NOT NULL,
    sales_order_id text NOT NULL,
    amount numeric NOT NULL,
    event text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.razorpay_refund_events (
    razorpay_refund_id text NOT NULL,
    sales_order_id text NOT NULL,
    amount numeric NOT NULL,
    event text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.recon_payments (
    payment_id text NOT NULL,
    paid_at timestamp with time zone,
    amount numeric,
    vpa text,
    contact text,
    kind text,
    notes jsonb,
    outcome text,
    sales_order_ids text[],
    invoice_numbers text[],
    applied_amount numeric,
    note text,
    suggestion jsonb,
    first_run bigint,
    last_run bigint,
    resolved_by text,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.recon_runs (
    id bigint DEFAULT nextval('recon_runs_id_seq'::regclass) NOT NULL,
    started_at timestamp with time zone DEFAULT now() NOT NULL,
    finished_at timestamp with time zone,
    trigger text,
    live boolean,
    summary jsonb,
    error text
);

CREATE TABLE public.recon_settings (
    id integer DEFAULT 1 NOT NULL,
    live boolean DEFAULT false NOT NULL,
    panel_pin text DEFAULT substr(md5((random())::text), 1, 6) NOT NULL,
    owner_key text DEFAULT substr(md5((random())::text), 1, 12) NOT NULL,
    include_today boolean DEFAULT false NOT NULL,
    min_age_minutes integer DEFAULT 10 NOT NULL,
    first_run_days integer DEFAULT 3 NOT NULL,
    msg_template text DEFAULT 'Hello! Kindly view and pay your invoice of *₹{amount}* on thegoodpapaya.com. Here''s the payment link:
{link}'::text NOT NULL,
    last_payment_ts bigint,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.reminder_log (
    id bigint DEFAULT nextval('reminder_log_id_seq'::regclass) NOT NULL,
    customer_key text NOT NULL,
    customer_name text,
    action text NOT NULL,
    amount numeric,
    invoice_numbers text[],
    note text,
    by_name text,
    at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.reminder_skip (
    customer_key text NOT NULL,
    customer_name text,
    reason text,
    added_by text,
    added_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.rider_locations (
    rider_name text NOT NULL,
    lat double precision NOT NULL,
    lng double precision NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.stock_closing (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    item_name text NOT NULL,
    date date NOT NULL,
    closing_qty numeric NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.stock_opening (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    item_name text NOT NULL,
    date date NOT NULL,
    opening_qty numeric DEFAULT 0 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.stock_opening_history (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    item_name text NOT NULL,
    date date NOT NULL,
    old_qty numeric,
    new_qty numeric NOT NULL,
    changed_by text,
    changed_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.stock_purchases (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    item_name text NOT NULL,
    date date NOT NULL,
    qty numeric NOT NULL,
    source text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    cost numeric,
    bought_qty numeric,
    buyer_line_id uuid
);

CREATE TABLE public.stock_tracked_fruits (
    item_name text NOT NULL,
    added_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.storefront_events (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    device_id text NOT NULL,
    event_type text NOT NULL,
    item_name text,
    quantity numeric,
    phone text,
    society text,
    door_number text,
    sales_order_id text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.whatsapp_group_messages (
    id bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
    group_jid text NOT NULL,
    msg_id text NOT NULL,
    group_name text,
    sender_jid text,
    sender_phone text,
    sender_name text,
    sent_at timestamp with time zone,
    saved_at timestamp with time zone DEFAULT now() NOT NULL,
    msg_type text NOT NULL,
    body text,
    quoted_msg_id text,
    quoted_text text,
    target_msg_id text,
    media_mime text,
    media_path text,
    media_status text,
    parse_status text,
    parsed_sales_orders text[],
    parsed_row_count integer
);

CREATE TABLE public.whatsapp_listener_heartbeats (
    id bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
    at timestamp with time zone DEFAULT now() NOT NULL,
    status text NOT NULL,
    detail text
);

CREATE TABLE public.whatsapp_listener_status (
    id integer DEFAULT 1 NOT NULL,
    status text DEFAULT 'unknown'::text NOT NULL,
    detail text,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.whatsapp_parsed_orders (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    order_date date NOT NULL,
    group_name text,
    customer_name text NOT NULL,
    phone text,
    item_name text NOT NULL,
    description text,
    delivery_instructions text,
    deliver_by text,
    deliver_after text,
    quantity text,
    sales_order text,
    cleared boolean DEFAULT false NOT NULL,
    raw_text text
);

CREATE TABLE public.zoho_token_cache (
    id integer DEFAULT 1 NOT NULL,
    access_token text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    refresh_token text
);

ALTER SEQUENCE private.link_sweep_1217_n_seq OWNED BY private.link_sweep_1217.n;
ALTER SEQUENCE public.operations_snapshots_id_seq OWNED BY public.operations_snapshots.id;
ALTER SEQUENCE public.price_change_log_id_seq OWNED BY public.price_change_log.id;
ALTER SEQUENCE public.purchase_change_log_id_seq OWNED BY public.purchase_change_log.id;
ALTER SEQUENCE public.recon_runs_id_seq OWNED BY public.recon_runs.id;
ALTER SEQUENCE public.reminder_log_id_seq OWNED BY public.reminder_log.id;

-- ---------------------------------------------------------------------------
-- Constraints: primary keys, unique, check, then foreign keys
ALTER TABLE ONLY private.app_secrets ADD CONSTRAINT app_secrets_pkey PRIMARY KEY (name);
ALTER TABLE ONLY private.reminder_sweep_1217 ADD CONSTRAINT reminder_sweep_1217_pkey PRIMARY KEY (n);
ALTER TABLE ONLY private.standing_orders ADD CONSTRAINT standing_orders_pkey PRIMARY KEY (customer_name, item_name);
ALTER TABLE ONLY public.adhoc_payment_links ADD CONSTRAINT adhoc_payment_links_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.app_settings ADD CONSTRAINT app_settings_pkey PRIMARY KEY (key);
ALTER TABLE ONLY public.buyer_app_settings ADD CONSTRAINT buyer_app_settings_pkey PRIMARY KEY (key);
ALTER TABLE ONLY public.buyer_line_edits ADD CONSTRAINT buyer_line_edits_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.buyer_payments ADD CONSTRAINT buyer_payments_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.buyer_purchase_lines ADD CONSTRAINT buyer_purchase_lines_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.buyer_rate_sheets ADD CONSTRAINT buyer_rate_sheets_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.catalog ADD CONSTRAINT catalog_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.catalog_price_snapshots ADD CONSTRAINT catalog_price_snapshots_pkey PRIMARY KEY (date, item_name);
ALTER TABLE ONLY public.communities ADD CONSTRAINT communities_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.community_combinable_group_members ADD CONSTRAINT community_combinable_group_members_pkey PRIMARY KEY (group_id, community_unique_id);
ALTER TABLE ONLY public.community_combinable_groups ADD CONSTRAINT community_combinable_groups_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.community_locations ADD CONSTRAINT community_locations_pkey PRIMARY KEY (community_name);
ALTER TABLE ONLY public.community_priority ADD CONSTRAINT community_priority_pkey PRIMARY KEY (unique_id);
ALTER TABLE ONLY public.community_priority_keywords ADD CONSTRAINT community_priority_keywords_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.customer_feedback ADD CONSTRAINT customer_feedback_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.customer_instructions ADD CONSTRAINT customer_instructions_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.customer_phones ADD CONSTRAINT customer_phones_pkey PRIMARY KEY (customer_name, phone_number);
ALTER TABLE ONLY public.customers ADD CONSTRAINT customers_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.daily_expenses ADD CONSTRAINT daily_expenses_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.daily_fruit_packer_overrides ADD CONSTRAINT daily_fruit_packer_overrides_pkey PRIMARY KEY (item_name, override_date);
ALTER TABLE ONLY public.daily_sales ADD CONSTRAINT daily_sales_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.invoice_line_items ADD CONSTRAINT invoice_line_items_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.invoice_locks ADD CONSTRAINT invoice_locks_pkey PRIMARY KEY (sales_order_id);
ALTER TABLE ONLY public.invoice_page_visits ADD CONSTRAINT invoice_page_visits_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.invoice_pricing_settings ADD CONSTRAINT invoice_pricing_settings_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.invoice_queue ADD CONSTRAINT invoice_queue_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.operations_snapshots ADD CONSTRAINT operations_snapshots_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.order_items ADD CONSTRAINT order_items_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.orders ADD CONSTRAINT orders_pkey PRIMARY KEY (sales_order_id);
ALTER TABLE ONLY public.packer_assignments ADD CONSTRAINT packer_assignments_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.packer_sequence_state ADD CONSTRAINT packer_sequence_state_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.packers ADD CONSTRAINT packers_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.phone_mapping_review_dismissals ADD CONSTRAINT phone_mapping_review_dismissals_pkey PRIMARY KEY (phone_norm);
ALTER TABLE ONLY public.price_change_log ADD CONSTRAINT price_change_log_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.purchase_change_log ADD CONSTRAINT purchase_change_log_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.razorpay_bulk_payment_links ADD CONSTRAINT razorpay_bulk_payment_links_pkey PRIMARY KEY (razorpay_link_id);
ALTER TABLE ONLY public.razorpay_payment_events ADD CONSTRAINT razorpay_payment_events_pkey PRIMARY KEY (razorpay_payment_id);
ALTER TABLE ONLY public.razorpay_refund_events ADD CONSTRAINT razorpay_refund_events_pkey PRIMARY KEY (razorpay_refund_id);
ALTER TABLE ONLY public.recon_payments ADD CONSTRAINT recon_payments_pkey PRIMARY KEY (payment_id);
ALTER TABLE ONLY public.recon_runs ADD CONSTRAINT recon_runs_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.recon_settings ADD CONSTRAINT recon_settings_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.reminder_log ADD CONSTRAINT reminder_log_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.reminder_skip ADD CONSTRAINT reminder_skip_pkey PRIMARY KEY (customer_key);
ALTER TABLE ONLY public.rider_locations ADD CONSTRAINT rider_locations_pkey PRIMARY KEY (rider_name);
ALTER TABLE ONLY public.stock_closing ADD CONSTRAINT stock_closing_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.stock_opening ADD CONSTRAINT stock_opening_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.stock_opening_history ADD CONSTRAINT stock_opening_history_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.stock_purchases ADD CONSTRAINT stock_purchases_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.stock_tracked_fruits ADD CONSTRAINT stock_tracked_fruits_pkey PRIMARY KEY (item_name);
ALTER TABLE ONLY public.storefront_events ADD CONSTRAINT storefront_events_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.whatsapp_group_messages ADD CONSTRAINT whatsapp_group_messages_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.whatsapp_listener_heartbeats ADD CONSTRAINT whatsapp_listener_heartbeats_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.whatsapp_listener_status ADD CONSTRAINT whatsapp_listener_status_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.whatsapp_parsed_orders ADD CONSTRAINT whatsapp_parsed_orders_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.zoho_token_cache ADD CONSTRAINT zoho_token_cache_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.buyer_payments ADD CONSTRAINT buyer_payments_client_ref_key UNIQUE (client_ref);
ALTER TABLE ONLY public.buyer_rate_sheets ADD CONSTRAINT buyer_rate_sheets_client_ref_key UNIQUE (client_ref);
ALTER TABLE ONLY public.catalog ADD CONSTRAINT catalog_item_name_key UNIQUE (item_name);
ALTER TABLE ONLY public.catalog ADD CONSTRAINT catalog_zoho_item_id_key UNIQUE (zoho_item_id);
ALTER TABLE ONLY public.communities ADD CONSTRAINT communities_name_key UNIQUE (name);
ALTER TABLE ONLY public.community_combinable_groups ADD CONSTRAINT community_combinable_groups_name_key UNIQUE (name);
ALTER TABLE ONLY public.customers ADD CONSTRAINT customers_customer_name_key UNIQUE (customer_name);
ALTER TABLE ONLY public.customers ADD CONSTRAINT customers_normalized_key_unique UNIQUE (normalized_key);
ALTER TABLE ONLY public.customers ADD CONSTRAINT customers_zoho_contact_id_key UNIQUE (zoho_contact_id);
ALTER TABLE ONLY public.invoice_line_items ADD CONSTRAINT invoice_line_items_zoho_invoice_id_line_number_key UNIQUE (zoho_invoice_id, line_number);
ALTER TABLE ONLY public.invoice_queue ADD CONSTRAINT invoice_queue_sales_order_id_key UNIQUE (sales_order_id);
ALTER TABLE ONLY public.packer_assignments ADD CONSTRAINT packer_assignments_packer_id_item_name_key UNIQUE (packer_id, item_name);
ALTER TABLE ONLY public.packers ADD CONSTRAINT packers_name_key UNIQUE (name);
ALTER TABLE ONLY public.stock_closing ADD CONSTRAINT stock_closing_item_name_date_key UNIQUE (item_name, date);
ALTER TABLE ONLY public.stock_opening ADD CONSTRAINT stock_opening_item_name_date_key UNIQUE (item_name, date);
ALTER TABLE ONLY public.whatsapp_group_messages ADD CONSTRAINT whatsapp_group_messages_group_jid_msg_id_key UNIQUE (group_jid, msg_id);
ALTER TABLE ONLY public.buyer_payments ADD CONSTRAINT buyer_payments_check_status_check CHECK ((check_status = ANY (ARRAY['pending'::text, 'green'::text, 'red'::text, 'cash'::text])));
ALTER TABLE ONLY public.buyer_payments ADD CONSTRAINT buyer_payments_method_check CHECK ((method = ANY (ARRAY['upi'::text, 'cash'::text])));
ALTER TABLE ONLY public.catalog ADD CONSTRAINT catalog_default_unit_check CHECK ((default_unit = ANY (ARRAY['kg'::text, 'piece'::text, 'box'::text])));
ALTER TABLE ONLY public.customer_feedback ADD CONSTRAINT customer_feedback_recommend_score_check CHECK (((recommend_score >= 1) AND (recommend_score <= 5)));
ALTER TABLE ONLY public.customer_instructions ADD CONSTRAINT customer_instructions_target_check CHECK ((target = ANY (ARRAY['packer'::text, 'delivery'::text, 'both'::text])));
ALTER TABLE ONLY public.invoice_pricing_settings ADD CONSTRAINT invoice_pricing_settings_id_check CHECK ((id = 1));
ALTER TABLE ONLY public.invoice_pricing_settings ADD CONSTRAINT invoice_pricing_settings_source_check CHECK ((source = ANY (ARRAY['catalog'::text, 'zoho'::text])));
ALTER TABLE ONLY public.invoice_queue ADD CONSTRAINT invoice_queue_status_check CHECK ((status = ANY (ARRAY['queued'::text, 'processing'::text, 'done'::text, 'failed'::text])));
ALTER TABLE ONLY public.order_items ADD CONSTRAINT order_items_status_check CHECK ((status = ANY (ARRAY['open'::text, 'held'::text, 'packed'::text, 'final'::text, 'invoiced'::text, 'cancelled'::text])));
ALTER TABLE ONLY public.orders ADD CONSTRAINT orders_delivery_status_check CHECK ((delivery_status = ANY (ARRAY['not_dispatched'::text, 'ofd'::text, 'delivered'::text, 'partially_delivered'::text])));
ALTER TABLE ONLY public.orders ADD CONSTRAINT orders_discount_pair_check CHECK (((discount_type IS NULL) = (discount_value IS NULL)));
ALTER TABLE ONLY public.orders ADD CONSTRAINT orders_discount_type_check CHECK ((discount_type = ANY (ARRAY['flat'::text, 'percent'::text])));
ALTER TABLE ONLY public.orders ADD CONSTRAINT orders_discount_value_check CHECK ((discount_value >= (0)::numeric));
ALTER TABLE ONLY public.orders ADD CONSTRAINT orders_invoice_status_check CHECK ((invoice_status = ANY (ARRAY['pending'::text, 'queued'::text, 'processing'::text, 'done'::text, 'failed'::text, 'cancelled'::text])));
ALTER TABLE ONLY public.orders ADD CONSTRAINT orders_payment_claimed_method_check CHECK ((payment_claimed_method = ANY (ARRAY['cash'::text, 'online'::text])));
ALTER TABLE ONLY public.orders ADD CONSTRAINT orders_payment_collected_method_check CHECK ((payment_collected_method = ANY (ARRAY['cash'::text, 'online'::text])));
ALTER TABLE ONLY public.orders ADD CONSTRAINT orders_payment_method_check CHECK ((payment_method = ANY (ARRAY['cod'::text, 'online'::text])));
ALTER TABLE ONLY public.orders ADD CONSTRAINT orders_source_check CHECK ((source = ANY (ARRAY['website'::text, 'csv'::text, 'manual'::text])));
ALTER TABLE ONLY public.orders ADD CONSTRAINT orders_status_check CHECK ((status = ANY (ARRAY['active'::text, 'cancelled'::text])));
ALTER TABLE ONLY public.packer_sequence_state ADD CONSTRAINT packer_sequence_state_id_check CHECK ((id = 1));
ALTER TABLE ONLY public.packers ADD CONSTRAINT packers_category_check CHECK ((category = ANY (ARRAY['fruit'::text, 'vegetable'::text])));
ALTER TABLE ONLY public.recon_settings ADD CONSTRAINT recon_settings_id_check CHECK ((id = 1));
ALTER TABLE ONLY public.reminder_log ADD CONSTRAINT reminder_log_action_check CHECK ((action = ANY (ARRAY['sent'::text, 'hold'::text, 'unhold'::text, 'skip'::text, 'unskip'::text, 'link'::text])));
ALTER TABLE ONLY public.storefront_events ADD CONSTRAINT storefront_events_event_type_check CHECK ((event_type = ANY (ARRAY['catalog_viewed'::text, 'item_added'::text, 'item_removed'::text, 'checkout_viewed'::text, 'phone_entered'::text, 'society_entered'::text, 'order_placed'::text])));
ALTER TABLE ONLY public.whatsapp_listener_status ADD CONSTRAINT whatsapp_listener_status_singleton CHECK ((id = 1));
ALTER TABLE ONLY public.zoho_token_cache ADD CONSTRAINT zoho_token_cache_single_row CHECK ((id = 1));
ALTER TABLE ONLY public.buyer_purchase_lines ADD CONSTRAINT buyer_purchase_lines_payment_id_fkey FOREIGN KEY (payment_id) REFERENCES buyer_payments(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.community_combinable_group_members ADD CONSTRAINT community_combinable_group_members_community_unique_id_fkey FOREIGN KEY (community_unique_id) REFERENCES community_priority(unique_id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE ONLY public.community_combinable_group_members ADD CONSTRAINT community_combinable_group_members_group_id_fkey FOREIGN KEY (group_id) REFERENCES community_combinable_groups(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.community_priority_keywords ADD CONSTRAINT community_priority_keywords_community_unique_id_fkey FOREIGN KEY (community_unique_id) REFERENCES community_priority(unique_id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE ONLY public.customer_phones ADD CONSTRAINT customer_phones_customer_name_fkey FOREIGN KEY (customer_name) REFERENCES customers(customer_name) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE ONLY public.daily_fruit_packer_overrides ADD CONSTRAINT daily_fruit_packer_overrides_packer_id_fkey FOREIGN KEY (packer_id) REFERENCES packers(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.invoice_queue ADD CONSTRAINT invoice_queue_sales_order_id_fkey FOREIGN KEY (sales_order_id) REFERENCES orders(sales_order_id) ON DELETE CASCADE DEFERRABLE;
ALTER TABLE ONLY public.order_items ADD CONSTRAINT order_items_assigned_packer_id_fkey FOREIGN KEY (assigned_packer_id) REFERENCES packers(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.order_items ADD CONSTRAINT order_items_sales_order_id_fkey FOREIGN KEY (sales_order_id) REFERENCES orders(sales_order_id) ON DELETE CASCADE DEFERRABLE;
ALTER TABLE ONLY public.packer_assignments ADD CONSTRAINT packer_assignments_packer_id_fkey FOREIGN KEY (packer_id) REFERENCES packers(id) ON DELETE CASCADE;

-- ---------------------------------------------------------------------------
-- Indexes not backing a constraint
CREATE INDEX buyer_payments_date_idx ON public.buyer_payments USING btree (purchase_date);
CREATE INDEX buyer_purchase_lines_payment_idx ON public.buyer_purchase_lines USING btree (payment_id);
CREATE UNIQUE INDEX community_priority_keywords_unique_kw ON public.community_priority_keywords USING btree (lower(keyword));
CREATE INDEX idx_customer_feedback_created ON public.customer_feedback USING btree (created_at DESC);
CREATE INDEX idx_customer_instructions_normalized_key ON public.customer_instructions USING btree (normalized_key);
CREATE INDEX idx_customer_phones_name ON public.customer_phones USING btree (customer_name);
CREATE INDEX idx_customer_phones_phone_norm ON public.customer_phones USING btree ("right"(regexp_replace(phone_number, '\D'::text, ''::text, 'g'::text), 10), created_at DESC);
CREATE INDEX idx_customers_normalized_key ON public.customers USING btree (normalized_key);
CREATE INDEX idx_daily_sales_date ON public.daily_sales USING btree (date);
CREATE INDEX idx_ili_sales_order ON public.invoice_line_items USING btree (sales_order_id);
CREATE INDEX idx_line_items_customer ON public.invoice_line_items USING btree (customer_name);
CREATE INDEX idx_line_items_date ON public.invoice_line_items USING btree (invoice_date DESC);
CREATE INDEX idx_line_items_invoice_num ON public.invoice_line_items USING btree (invoice_number);
CREATE INDEX idx_line_items_phone ON public.invoice_line_items USING btree (phone_number);
CREATE INDEX idx_line_items_phone_norm ON public.invoice_line_items USING btree ("right"(regexp_replace(phone_number, '\D'::text, ''::text, 'g'::text), 10), created_at DESC) WHERE ((phone_number IS NOT NULL) AND (phone_number <> ''::text));
CREATE INDEX idx_line_items_zoho_id ON public.invoice_line_items USING btree (zoho_invoice_id);
CREATE INDEX idx_invoice_page_visits_created_at ON public.invoice_page_visits USING btree (created_at);
CREATE INDEX ops_snapshots_at_idx ON public.operations_snapshots USING btree (snapshot_at DESC);
CREATE INDEX ops_snapshots_op_idx ON public.operations_snapshots USING btree (operation_id);
CREATE INDEX idx_order_items_sales_order_id_pattern ON public.order_items USING btree (sales_order_id text_pattern_ops);
CREATE INDEX idx_order_items_self_cancelled_at ON public.order_items USING btree (self_cancelled_at) WHERE self_cancelled;
CREATE INDEX order_items_sales_order_id_idx ON public.order_items USING btree (sales_order_id);
CREATE INDEX idx_orders_assigned_rider ON public.orders USING btree (assigned_rider);
CREATE INDEX idx_orders_created ON public.orders USING btree (created_at DESC);
CREATE INDEX idx_orders_customer ON public.orders USING btree (customer_name);
CREATE INDEX idx_orders_delivered_at ON public.orders USING btree (delivered_at);
CREATE INDEX idx_orders_delivery_status ON public.orders USING btree (delivery_status);
CREATE INDEX idx_orders_invoice_status ON public.orders USING btree (invoice_status);
CREATE INDEX idx_orders_payment_pending_verification ON public.orders USING btree (payment_pending_verification) WHERE payment_pending_verification;
CREATE INDEX idx_orders_payment_refunded ON public.orders USING btree (payment_refunded) WHERE payment_refunded;
CREATE INDEX idx_orders_phone_norm ON public.orders USING btree ("right"(regexp_replace(phone, '\D'::text, ''::text, 'g'::text), 10), created_at DESC) WHERE ((phone IS NOT NULL) AND (phone <> ''::text));
CREATE INDEX idx_orders_sequence_number ON public.orders USING btree (sequence_number);
CREATE UNIQUE INDEX packer_assignments_item_name_unique ON public.packer_assignments USING btree (item_name);
CREATE INDEX price_change_log_changed_at_idx ON public.price_change_log USING btree (changed_at DESC);
CREATE INDEX purchase_change_log_at ON public.purchase_change_log USING btree (at);
CREATE INDEX purchase_change_log_row ON public.purchase_change_log USING btree (row_id);
CREATE INDEX recon_payments_outcome_idx ON public.recon_payments USING btree (outcome, paid_at DESC);
CREATE INDEX reminder_log_key_idx ON public.reminder_log USING btree (customer_key, at DESC);
CREATE INDEX idx_stock_closing_date ON public.stock_closing USING btree (date);
CREATE INDEX idx_stock_closing_item_date ON public.stock_closing USING btree (item_name, date DESC);
CREATE INDEX idx_stock_opening_date ON public.stock_opening USING btree (date);
CREATE INDEX idx_stock_opening_history_date_changed ON public.stock_opening_history USING btree (date, changed_at DESC);
CREATE INDEX idx_stock_opening_history_lookup ON public.stock_opening_history USING btree (item_name, date, changed_at DESC);
CREATE INDEX idx_stock_purchases_date ON public.stock_purchases USING btree (date);
CREATE INDEX idx_stock_purchases_date_item ON public.stock_purchases USING btree (date, item_name);
CREATE UNIQUE INDEX stock_purchases_buyer_line_id_key ON public.stock_purchases USING btree (buyer_line_id) WHERE (buyer_line_id IS NOT NULL);
CREATE INDEX idx_storefront_events_created_at ON public.storefront_events USING btree (created_at);
CREATE INDEX idx_storefront_events_device_id ON public.storefront_events USING btree (device_id);
CREATE INDEX idx_storefront_events_event_type ON public.storefront_events USING btree (event_type);
CREATE INDEX whatsapp_group_messages_group_idx ON public.whatsapp_group_messages USING btree (group_name, sent_at);
CREATE INDEX whatsapp_group_messages_sent_at_idx ON public.whatsapp_group_messages USING btree (sent_at);
CREATE INDEX whatsapp_listener_heartbeats_at_idx ON public.whatsapp_listener_heartbeats USING btree (at);
CREATE INDEX whatsapp_parsed_orders_cleared_idx ON public.whatsapp_parsed_orders USING btree (cleared, created_at);

-- ---------------------------------------------------------------------------
-- Comments
COMMENT ON COLUMN public.stock_purchases.bought_qty IS 'Quantity the buyer says they bought (buyer app). qty stays the stock that arrived.';
COMMENT ON COLUMN public.stock_purchases.buyer_line_id IS 'Set on rows created by the buyer app; links to buyer_purchase_lines.id.';
COMMENT ON COLUMN public.buyer_purchase_lines.market IS 'Source/market the buyer picked on this row (KR Market, Yeshwanthpur, Huskur, Local).';
COMMENT ON TABLE public.buyer_line_edits IS 'Record of buyer edits and deletions of saved buyer app lines. Written only by the buyer-app edge function.';
