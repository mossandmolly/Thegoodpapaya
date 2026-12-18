# Supabase schema recovery copy (structure only)

Source: Supabase project `fykqprogzqcfzrgwlrem` (Postgres 17). Captured 2026-12-18 with read-only catalog queries
(no pg_dump: no DB password). No row data, except the 5 storage bucket definitions.
Every large block (functions, tables, constraints, indexes, views, policies) was checked against the live database by MD5
of the generated text before it was written.

## Apply order on a fresh Supabase project

Run as `postgres` (SQL editor or psql), in this order:

| # | File | What | Objects |
|---|------|------|---------|
| 1 | `00_extensions.sql` | CREATE EXTENSION IF NOT EXISTS | 6 (pg_stat_statements, uuid-ossp, pgcrypto, supabase_vault, pg_cron, pg_net) |
| 2 | `01_schemas_types.sql` | schema `private` (+ `supabase_migrations`) | 2 schemas, 0 enum/composite/domain types (none exist) |
| 3 | `02_tables.sql` | sequences, tables, constraints, indexes, comments | 6 sequences, 60 tables (56 public, 4 private), 111 constraints (59 PK, 16 unique, 26 check, 10 FK), 53 non-constraint indexes, 4 comments |
| 4 | `03_views.sql` | views | 4 views, 0 materialized views |
| 5 | `04_functions.sql` | functions + non-default EXECUTE grants | 42 functions (39 public, 3 private), 14 with non-default EXECUTE ACLs |
| 6 | `05_triggers.sql` | triggers | 18 app triggers (all public); 11 Supabase-managed storage triggers listed commented out |
| 7 | `06_rls_grants.sql` | RLS enable, policies, grants | RLS on 56 tables, 76 policies (70 public, 6 storage.objects), grants for 60 tables + 4 views |
| 8 | `07_storage.sql` | storage.buckets rows | 5 buckets |
| 9 | `08_cron.sql` | pg_cron jobs + realtime publication | 9 jobs (1 inactive); realtime publication has 0 tables |
| - | `09_vault_secret_names.md` | Vault secret names | 0 (vault.secrets is empty) |

Function split: 39 in public, 3 in private (`call_accounts_recon`, `call_mark_order_paid`, `push_standing_orders`).

Before step 9, replace every `<REDACTED:...>` placeholder (better: move those values into Vault or Edge Function secrets).
Also re-insert the rows of `private.app_secrets` (names `mark_order_paid`, `price_push`), which the private `call_*`
functions and `check_*_secret` functions read; and Edge Function secrets, Zoho tokens (`public.zoho_token_cache`) and
singleton settings rows (`invoice_pricing_settings`, `recon_settings`, `packer_sequence_state`, `whatsapp_listener_status`)
are data and are not in this copy.

## Redacted (kind only, never the value)

| File | Object | Kind |
|------|--------|------|
| 04_functions.sql | private.call_mark_order_paid | Supabase anon JWT (Authorization Bearer) |
| 04_functions.sql | private.call_accounts_recon | Supabase anon JWT (Authorization Bearer) |
| 04_functions.sql | public.get_invoices_by_phone | hard-coded customer phone number (PII, 3 occurrences) |
| 08_cron.sql | reconcile-invoices-daily-noon | Supabase anon JWT |
| 08_cron.sql | sync-invoices-3hr | Supabase anon JWT |
| 08_cron.sql | snapshot-catalog-prices-noon-ist | anon JWT (Bearer) + service_role JWT (x-cron-secret header) |
| 08_cron.sql | auto-invoice-final-orders, compute-next-sequence, extract-delivery-windows | service_role JWT (Bearer) |
| 08_cron.sql | hourly-csv-export, daily-delivery-photo-purge, auto-invoice-final-orders, compute-next-sequence, extract-delivery-windows | shared x-cron-secret (64-char hex) |

No secrets were found in column defaults, comments, views or policies. `hourly-csv-export` and `daily-delivery-photo-purge`
literally contain the placeholder text `<SERVICE_ROLE_KEY_HERE>` in the live DB (not a real key, so those jobs likely
fail auth unless the function ignores the Bearer header).
SECURITY NOTE: service_role JWTs and the cron secret sit in plain text in `cron.job` on the live project; consider rotating
them and switching the jobs to read from Vault.

## Not captured / caveats

- **Schema drift during capture.** Another session was building an accounts-reconciliation feature while this ran:
  `private.call_accounts_recon`, `public.recon_payments`, `recon_runs`, `recon_settings` (migrations 20261218005521/005722)
  appeared mid-capture. They ARE included; a final recount (60 tables, 4 views, 42 functions, 18 triggers, 76 policies,
  9 cron jobs) matched these files. Anything created after 2026-12-18 ~early morning UTC is not here.
- Edge Functions (code and secrets), Auth settings/providers, auth.users, storage objects, Realtime settings and
  project settings are not in the database schema and are not captured.
- Supabase-managed schemas (auth, storage internals, realtime, vault, graphql, net, cron internals) were not dumped.
- Object owners are all `postgres`; ownership statements are omitted. Default privileges (ALTER DEFAULT PRIVILEGES) are not
  reproduced; a fresh Supabase project has the standard ones.
- Sequence current values are not set (structure only); serial/identity counters restart at 1.
- `reconcile-invoices-daily-noon` live URL is wrapped in angle brackets `<https://...>` (kept verbatim; looks like a bug).
- Foreign keys and function bodies use unqualified names relying on `search_path = public`; files set it.
- Unused functions with no trigger attached: `catalog_updated_at`, `order_items_auto_nobill`, `orders_set_community`,
  `orders_sync_communities`, `sync_communities` (included anyway).
- `private.link_sweep_1217` and `private.reminder_sweep_1217` look like one-off work tables from 17 Dec; included.
