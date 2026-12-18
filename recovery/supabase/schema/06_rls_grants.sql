-- 06_rls_grants.sql : row level security, policies and table grants. Apply after 02-05.
-- RLS is ENABLED on every public table (56) and on no private table; FORCE RLS is not set anywhere.
-- NOTE: many live policies are wide open (USING (true) for role public). They are reproduced as-is; review before reuse.
SET search_path = public, extensions;

-- ---------------------------------------------------------------------------
-- Enable RLS
ALTER TABLE public.adhoc_payment_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.buyer_app_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.buyer_line_edits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.buyer_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.buyer_purchase_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.buyer_rate_sheets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.catalog_price_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.communities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_combinable_group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_combinable_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_priority ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_priority_keywords ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_instructions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_phones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_fruit_packer_overrides ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_line_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_locks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_page_visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_pricing_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.operations_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.packer_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.packer_sequence_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.packers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.phone_mapping_review_dismissals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.price_change_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_change_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.razorpay_bulk_payment_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.razorpay_payment_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.razorpay_refund_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recon_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recon_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recon_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reminder_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reminder_skip ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rider_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_closing ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_opening ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_opening_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_tracked_fruits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.storefront_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_group_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_listener_heartbeats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_listener_status ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_parsed_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.zoho_token_cache ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- Policies (76: public 70, storage.objects 6; private has none)
CREATE POLICY adhoc_payment_links_all ON public.adhoc_payment_links AS PERMISSIVE FOR ALL TO public USING (true) WITH CHECK (true);
CREATE POLICY app_settings_authenticated_all ON public.app_settings AS PERMISSIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "authenticated delete" ON public.catalog AS PERMISSIVE FOR DELETE TO authenticated USING (true);
CREATE POLICY "authenticated insert" ON public.catalog AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "authenticated update" ON public.catalog AS PERMISSIVE FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY catalog_anon_read ON public.catalog AS PERMISSIVE FOR SELECT TO anon USING (true);
CREATE POLICY catalog_read ON public.catalog AS PERMISSIVE FOR SELECT TO public USING (true);
CREATE POLICY catalog_write ON public.catalog AS PERMISSIVE FOR ALL TO public USING (true) WITH CHECK (true);
CREATE POLICY "authenticated read" ON public.catalog_price_snapshots AS PERMISSIVE FOR SELECT TO authenticated USING (true);
CREATE POLICY communities_anon_read ON public.communities AS PERMISSIVE FOR SELECT TO public USING (true);
CREATE POLICY communities_delete ON public.communities AS PERMISSIVE FOR DELETE TO authenticated USING (true);
CREATE POLICY communities_read ON public.communities AS PERMISSIVE FOR SELECT TO public USING (true);
CREATE POLICY communities_update ON public.communities AS PERMISSIVE FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY communities_write ON public.communities AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY community_combinable_group_members_all ON public.community_combinable_group_members AS PERMISSIVE FOR ALL TO public USING (true) WITH CHECK (true);
CREATE POLICY community_combinable_groups_all ON public.community_combinable_groups AS PERMISSIVE FOR ALL TO public USING (true) WITH CHECK (true);
CREATE POLICY community_locations_read ON public.community_locations AS PERMISSIVE FOR SELECT TO public USING (true);
CREATE POLICY community_locations_write ON public.community_locations AS PERMISSIVE FOR ALL TO public USING (true);
CREATE POLICY community_priority_all ON public.community_priority AS PERMISSIVE FOR ALL TO public USING (true) WITH CHECK (true);
CREATE POLICY community_priority_keywords_all ON public.community_priority_keywords AS PERMISSIVE FOR ALL TO public USING (true) WITH CHECK (true);
CREATE POLICY "anon insert" ON public.customer_feedback AS PERMISSIVE FOR INSERT TO anon WITH CHECK (true);
CREATE POLICY "authenticated read" ON public.customer_feedback AS PERMISSIVE FOR SELECT TO authenticated USING (true);
CREATE POLICY customer_instructions_delete ON public.customer_instructions AS PERMISSIVE FOR DELETE TO public USING (true);
CREATE POLICY customer_instructions_read ON public.customer_instructions AS PERMISSIVE FOR SELECT TO public USING (true);
CREATE POLICY customer_instructions_update ON public.customer_instructions AS PERMISSIVE FOR UPDATE TO public USING (true) WITH CHECK (true);
CREATE POLICY customer_instructions_write ON public.customer_instructions AS PERMISSIVE FOR INSERT TO public WITH CHECK (true);
CREATE POLICY customer_phones_read ON public.customer_phones AS PERMISSIVE FOR SELECT TO public USING (true);
CREATE POLICY customer_phones_write ON public.customer_phones AS PERMISSIVE FOR ALL TO public USING (true) WITH CHECK (true);
CREATE POLICY customers_anon_insert ON public.customers AS PERMISSIVE FOR INSERT TO anon WITH CHECK (true);
CREATE POLICY customers_read ON public.customers AS PERMISSIVE FOR SELECT TO public USING (true);
CREATE POLICY customers_write ON public.customers AS PERMISSIVE FOR ALL TO public USING (true) WITH CHECK (true);
CREATE POLICY "allow all" ON public.daily_expenses AS PERMISSIVE FOR ALL TO public USING (true) WITH CHECK (true);
CREATE POLICY daily_fruit_packer_overrides_all ON public.daily_fruit_packer_overrides AS PERMISSIVE FOR ALL TO public USING (true) WITH CHECK (true);
CREATE POLICY "allow all" ON public.daily_sales AS PERMISSIVE FOR ALL TO public USING (true) WITH CHECK (true);
CREATE POLICY daily_sales_read ON public.daily_sales AS PERMISSIVE FOR SELECT TO public USING (true);
CREATE POLICY daily_sales_write ON public.daily_sales AS PERMISSIVE FOR ALL TO public USING (true);
CREATE POLICY "authenticated read" ON public.invoice_line_items AS PERMISSIVE FOR SELECT TO authenticated USING (true);
CREATE POLICY "customer sees own invoices" ON public.invoice_line_items AS PERMISSIVE FOR SELECT TO public USING ((phone_number = ( SELECT users.phone
   FROM auth.users
  WHERE (users.id = auth.uid()))));
CREATE POLICY "anon insert" ON public.invoice_page_visits AS PERMISSIVE FOR INSERT TO anon WITH CHECK (true);
CREATE POLICY "authenticated read" ON public.invoice_page_visits AS PERMISSIVE FOR SELECT TO authenticated USING (true);
CREATE POLICY invoice_pricing_settings_read ON public.invoice_pricing_settings AS PERMISSIVE FOR SELECT TO authenticated USING (true);
CREATE POLICY invoice_pricing_settings_update ON public.invoice_pricing_settings AS PERMISSIVE FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY snapshots_read ON public.operations_snapshots AS PERMISSIVE FOR SELECT TO public USING (true);
CREATE POLICY order_items_authenticated_all ON public.order_items AS PERMISSIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY orders_read ON public.orders AS PERMISSIVE FOR SELECT TO authenticated USING (true);
CREATE POLICY assignments_read ON public.packer_assignments AS PERMISSIVE FOR SELECT TO public USING (true);
CREATE POLICY assignments_write ON public.packer_assignments AS PERMISSIVE FOR ALL TO public USING (true);
CREATE POLICY packer_sequence_state_all ON public.packer_sequence_state AS PERMISSIVE FOR ALL TO public USING (true) WITH CHECK (true);
CREATE POLICY packers_read ON public.packers AS PERMISSIVE FOR SELECT TO public USING (true);
CREATE POLICY packers_write ON public.packers AS PERMISSIVE FOR ALL TO public USING (true);
CREATE POLICY "authenticated all" ON public.phone_mapping_review_dismissals AS PERMISSIVE FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY rider_locations_read ON public.rider_locations AS PERMISSIVE FOR SELECT TO public USING (true);
CREATE POLICY rider_locations_write ON public.rider_locations AS PERMISSIVE FOR ALL TO public USING (true);
CREATE POLICY stock_closing_read ON public.stock_closing AS PERMISSIVE FOR SELECT TO public USING (true);
CREATE POLICY stock_closing_write ON public.stock_closing AS PERMISSIVE FOR ALL TO public USING (true);
CREATE POLICY stock_opening_read ON public.stock_opening AS PERMISSIVE FOR SELECT TO public USING (true);
CREATE POLICY stock_opening_write ON public.stock_opening AS PERMISSIVE FOR ALL TO public USING (true);
CREATE POLICY stock_opening_history_insert ON public.stock_opening_history AS PERMISSIVE FOR INSERT TO public WITH CHECK (true);
CREATE POLICY stock_opening_history_read ON public.stock_opening_history AS PERMISSIVE FOR SELECT TO public USING (true);
CREATE POLICY stock_purchases_read ON public.stock_purchases AS PERMISSIVE FOR SELECT TO public USING (true);
CREATE POLICY stock_purchases_write ON public.stock_purchases AS PERMISSIVE FOR ALL TO public USING (true);
CREATE POLICY stock_tracked_fruits_read ON public.stock_tracked_fruits AS PERMISSIVE FOR SELECT TO public USING (true);
CREATE POLICY stock_tracked_fruits_write ON public.stock_tracked_fruits AS PERMISSIVE FOR ALL TO public USING (true);
CREATE POLICY "anon insert" ON public.storefront_events AS PERMISSIVE FOR INSERT TO anon WITH CHECK (true);
CREATE POLICY "authenticated read" ON public.storefront_events AS PERMISSIVE FOR SELECT TO authenticated USING (true);
CREATE POLICY "public read" ON public.whatsapp_listener_status AS PERMISSIVE FOR SELECT TO public USING (true);
CREATE POLICY "anon delete" ON public.whatsapp_parsed_orders AS PERMISSIVE FOR DELETE TO public USING (true);
CREATE POLICY "anon insert" ON public.whatsapp_parsed_orders AS PERMISSIVE FOR INSERT TO public WITH CHECK (true);
CREATE POLICY "anon update" ON public.whatsapp_parsed_orders AS PERMISSIVE FOR UPDATE TO public USING (true);
CREATE POLICY "public read" ON public.whatsapp_parsed_orders AS PERMISSIVE FOR SELECT TO public USING (true);
CREATE POLICY catalog_images_authenticated_delete ON storage.objects AS PERMISSIVE FOR DELETE TO authenticated USING ((bucket_id = 'catalog-images'::text));
CREATE POLICY catalog_images_authenticated_insert ON storage.objects AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((bucket_id = 'catalog-images'::text));
CREATE POLICY catalog_images_authenticated_update ON storage.objects AS PERMISSIVE FOR UPDATE TO authenticated USING ((bucket_id = 'catalog-images'::text));
CREATE POLICY catalog_images_public_select ON storage.objects AS PERMISSIVE FOR SELECT TO anon, authenticated USING ((bucket_id = 'catalog-images'::text));
CREATE POLICY delivery_photos_authenticated_insert ON storage.objects AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((bucket_id = 'delivery-photos'::text));
CREATE POLICY delivery_photos_authenticated_select ON storage.objects AS PERMISSIVE FOR SELECT TO authenticated USING ((bucket_id = 'delivery-photos'::text));

-- ---------------------------------------------------------------------------
-- Table/view grants to anon, authenticated, service_role (from information_schema.role_table_grants).
-- 'ALL' = SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER (the full set was granted in every case below).
-- A fresh Supabase project grants ALL on new public tables to all three roles by default privileges;
-- the REVOKEs below reproduce the live exceptions.
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
-- schema private: USAGE for postgres only (no grants to anon/authenticated/service_role); its 4 tables have no grants to these roles.
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated, service_role;

GRANT ALL ON TABLE public.adhoc_payment_links TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.app_settings TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.buyer_app_settings TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.buyer_line_edits TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.buyer_payments TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.buyer_purchase_lines TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.buyer_rate_sheets TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.catalog TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.catalog_price_snapshots TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.communities TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.community_combinable_group_members TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.community_combinable_groups TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.community_locations TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.community_priority TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.community_priority_keywords TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.customer_feedback TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.customer_instructions TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.customer_phones TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.customers TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.daily_expenses TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.daily_fruit_packer_overrides TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.daily_sales TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.invoice_line_items TO anon, authenticated, service_role;
REVOKE ALL ON TABLE public.invoice_locks FROM anon, authenticated; GRANT ALL ON TABLE public.invoice_locks TO service_role;
GRANT ALL ON TABLE public.invoice_page_visits TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.invoice_pricing_settings TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.invoice_queue TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.operations_snapshots TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.order_items TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.orders TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.packer_assignments TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.packer_sequence_state TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.packers TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.phone_mapping_review_dismissals TO anon, authenticated, service_role;
REVOKE ALL ON TABLE public.price_change_log FROM anon, authenticated; GRANT ALL ON TABLE public.price_change_log TO service_role;
REVOKE ALL ON TABLE public.purchase_change_log FROM anon, authenticated; GRANT ALL ON TABLE public.purchase_change_log TO service_role;
GRANT ALL ON TABLE public.razorpay_bulk_payment_links TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.razorpay_payment_events TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.razorpay_refund_events TO anon, authenticated, service_role;
REVOKE ALL ON TABLE public.recon_payments FROM anon, authenticated; GRANT ALL ON TABLE public.recon_payments TO service_role;
REVOKE ALL ON TABLE public.recon_runs FROM anon, authenticated; GRANT ALL ON TABLE public.recon_runs TO service_role;
REVOKE ALL ON TABLE public.recon_settings FROM anon, authenticated; GRANT ALL ON TABLE public.recon_settings TO service_role;
REVOKE ALL ON TABLE public.reminder_log FROM anon, authenticated; GRANT ALL ON TABLE public.reminder_log TO service_role;
REVOKE ALL ON TABLE public.reminder_skip FROM anon, authenticated; GRANT ALL ON TABLE public.reminder_skip TO service_role;
GRANT ALL ON TABLE public.rider_locations TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.stock_closing TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.stock_opening TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.stock_opening_history TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.stock_purchases TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.stock_tracked_fruits TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.storefront_events TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.whatsapp_group_messages TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.whatsapp_listener_heartbeats TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.whatsapp_listener_status TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.whatsapp_parsed_orders TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.zoho_token_cache TO anon, authenticated, service_role;

-- views
GRANT ALL ON TABLE public.buyer_weight_check TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.buyer_weight_check2 TO anon, authenticated, service_role;
-- order_customer_lookup: anon has everything EXCEPT SELECT
GRANT ALL ON TABLE public.order_customer_lookup TO authenticated, service_role;
REVOKE ALL ON TABLE public.order_customer_lookup FROM anon; GRANT INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.order_customer_lookup TO anon;
REVOKE ALL ON TABLE public.purchase_changes FROM anon, authenticated; GRANT ALL ON TABLE public.purchase_changes TO service_role;

-- private tables: no grants to API roles
REVOKE ALL ON ALL TABLES IN SCHEMA private FROM PUBLIC, anon, authenticated, service_role;

-- sequences in public: USAGE for the three API roles (Supabase default)
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;
