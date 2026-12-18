# Vault secret names

Queried `vault.secrets` (name, description columns only) on 2026-12-18: **the table has no rows**. No secrets are stored in Supabase Vault in the live project.

Secrets the app does use are hard-coded elsewhere (cron job headers, one function body) and were redacted in these files; see README.md "Redacted". On a rebuild, recreate them as Edge Function secrets or Vault secrets rather than inline literals.
