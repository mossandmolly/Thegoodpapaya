-- 05_triggers.sql : non-internal triggers. Apply after 04_functions.sql.
-- All app triggers are enabled (tgenabled = 'O').
SET search_path = public, extensions;

-- public (18 app triggers)
CREATE TRIGGER trg_pcl_fill AFTER INSERT ON public.buyer_line_edits FOR EACH ROW EXECUTE FUNCTION pcl_fill_actor();
CREATE TRIGGER trg_pcl_pay AFTER INSERT OR DELETE OR UPDATE ON public.buyer_payments FOR EACH ROW EXECUTE FUNCTION log_purchase_change();
CREATE TRIGGER trg_pcl_lines AFTER INSERT OR DELETE OR UPDATE ON public.buyer_purchase_lines FOR EACH ROW EXECUTE FUNCTION log_purchase_change();
CREATE TRIGGER customer_instructions_updated_at BEFORE UPDATE ON public.customer_instructions FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_pcl_exp AFTER INSERT OR DELETE OR UPDATE ON public.daily_expenses FOR EACH ROW EXECUTE FUNCTION log_purchase_change();
CREATE TRIGGER invoice_line_items_updated_at BEFORE UPDATE ON public.invoice_line_items FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER invoice_queue_updated_at BEFORE UPDATE ON public.invoice_queue FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER order_items_standing_instructions BEFORE INSERT ON public.order_items FOR EACH ROW EXECUTE FUNCTION order_items_apply_standing_instructions();
CREATE TRIGGER trg_packer_unit_note BEFORE INSERT OR UPDATE OF item_name, description ON public.order_items FOR EACH ROW EXECUTE FUNCTION add_packer_unit_note();
CREATE TRIGGER orders_canonicalize_customer_name BEFORE INSERT OR UPDATE OF customer_name ON public.orders FOR EACH ROW EXECUTE FUNCTION orders_canonicalize_customer_name();
CREATE TRIGGER orders_ensure_customer AFTER INSERT ON public.orders FOR EACH ROW EXECUTE FUNCTION orders_ensure_customer();
CREATE TRIGGER orders_fill_phone_from_customer BEFORE INSERT ON public.orders FOR EACH ROW EXECUTE FUNCTION orders_fill_phone_from_customer();
CREATE TRIGGER orders_updated_at BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER rider_locations_updated_at BEFORE UPDATE ON public.rider_locations FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER stock_closing_updated_at BEFORE UPDATE ON public.stock_closing FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER stock_opening_updated_at BEFORE UPDATE ON public.stock_opening FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_pcl_stock AFTER INSERT OR DELETE OR UPDATE ON public.stock_purchases FOR EACH ROW EXECUTE FUNCTION log_purchase_change();
CREATE TRIGGER zoho_token_cache_updated_at BEFORE UPDATE ON public.zoho_token_cache FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- private: no triggers. auth: no non-internal triggers.

-- storage: the 11 triggers below are Supabase-managed (they call storage.* platform functions) and
-- already exist on a fresh project. Listed for reference only; do NOT apply.
-- CREATE TRIGGER enforce_bucket_name_length_trigger BEFORE INSERT OR UPDATE OF name ON storage.buckets FOR EACH ROW EXECUTE FUNCTION storage.enforce_bucket_name_length();
-- CREATE TRIGGER enforce_versioning_status_transition BEFORE UPDATE OF versioning_status ON storage.buckets FOR EACH ROW EXECUTE FUNCTION storage.enforce_versioning_status_transition();
-- CREATE TRIGGER protect_active_lifecycle_states BEFORE DELETE ON storage.buckets FOR EACH ROW EXECUTE FUNCTION storage.protect_active_lifecycle_states();
-- CREATE TRIGGER protect_bucket_control_insert BEFORE INSERT ON storage.buckets FOR EACH ROW EXECUTE FUNCTION storage.protect_bucket_control_columns('service_role');
-- CREATE TRIGGER protect_bucket_control_update BEFORE UPDATE OF lifecycle_configuration, lifecycle_configuration_generation ON storage.buckets FOR EACH ROW EXECUTE FUNCTION storage.protect_bucket_control_columns();
-- CREATE TRIGGER protect_bucket_control_update_role AFTER UPDATE OF lifecycle_configuration, lifecycle_configuration_generation ON storage.buckets FOR EACH ROW EXECUTE FUNCTION storage.enforce_bucket_lifecycle_service_role('service_role');
-- CREATE TRIGGER protect_buckets_delete BEFORE DELETE ON storage.buckets FOR EACH STATEMENT EXECUTE FUNCTION storage.protect_delete();
-- CREATE TRIGGER wake_lifecycle_on_policy_write AFTER INSERT OR UPDATE OF lifecycle_configuration_generation ON storage.buckets FOR EACH ROW EXECUTE FUNCTION storage.wake_lifecycle_state();
-- CREATE TRIGGER wake_lifecycle_on_versioning_enable AFTER UPDATE OF versioning_status ON storage.buckets FOR EACH ROW WHEN ((new.lifecycle_configuration IS NOT NULL)) EXECUTE FUNCTION storage.wake_lifecycle_state();
-- CREATE TRIGGER protect_objects_delete BEFORE DELETE ON storage.objects FOR EACH STATEMENT EXECUTE FUNCTION storage.protect_delete();
-- CREATE TRIGGER update_objects_updated_at BEFORE UPDATE ON storage.objects FOR EACH ROW EXECUTE FUNCTION storage.update_updated_at_column();
