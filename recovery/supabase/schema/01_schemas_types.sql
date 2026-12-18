-- 01_schemas_types.sql : app-made schemas and user-defined types
-- Live project has no enum, composite or domain types in public or private.
CREATE SCHEMA IF NOT EXISTS private AUTHORIZATION postgres;
-- supabase_migrations (owner postgres) is created by the Supabase CLI / migration tooling; 19 migrations recorded live at capture end, latest 20261218005722 accounts_recon_sql_wrapper.
CREATE SCHEMA IF NOT EXISTS supabase_migrations AUTHORIZATION postgres;
