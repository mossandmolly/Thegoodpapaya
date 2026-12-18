-- 00_extensions.sql : non-default extensions in the live project (fykqprogzqcfzrgwlrem, Postgres 17)
-- Captured 2026-12-18. On a fresh Supabase project most of these already exist; IF NOT EXISTS makes this safe.
-- Versions seen live: pg_stat_statements 1.11, uuid-ossp 1.1, pgcrypto 1.3, supabase_vault 0.3.1, pg_cron 1.6.4, pg_net 0.20.0
CREATE EXTENSION IF NOT EXISTS pg_stat_statements WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp"        WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pgcrypto           WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS supabase_vault     WITH SCHEMA vault;
CREATE EXTENSION IF NOT EXISTS pg_cron            WITH SCHEMA pg_catalog;   -- creates schema cron
CREATE EXTENSION IF NOT EXISTS pg_net             WITH SCHEMA extensions;   -- creates schema net
