-- 07_storage.sql : storage bucket definitions only (no objects). Storage policies are in 06_rls_grants.sql.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types) VALUES ('delivery-photos', 'delivery-photos', false, NULL, NULL) ON CONFLICT (id) DO NOTHING;
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types) VALUES ('exports', 'exports', false, NULL, NULL) ON CONFLICT (id) DO NOTHING;
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types) VALUES ('catalog-images', 'catalog-images', true, NULL, NULL) ON CONFLICT (id) DO NOTHING;
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types) VALUES ('buyer-payment-proofs', 'buyer-payment-proofs', false, 8388608, '{image/jpeg,image/png,image/webp,image/heic}'::text[]) ON CONFLICT (id) DO NOTHING;
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types) VALUES ('whatsapp-media', 'whatsapp-media', false, 16777216, NULL) ON CONFLICT (id) DO NOTHING;
