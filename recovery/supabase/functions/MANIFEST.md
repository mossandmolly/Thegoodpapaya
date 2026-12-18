# Edge functions disaster-recovery copy

Source: Supabase project fykqprogzqcfzrgwlrem, read with get_edge_function on 2026-12-18 (read-only; nothing deployed or changed).
Compared with repo branch claude/order-structure-packaging-flow-dnv82z (last commit 13 Dec 2026), supabase/functions/.

54 live functions saved, one folder per slug. Files are exactly as returned by Supabase.

Note on comparison: Supabase returns files without a trailing newline; the repo copies end with one. That whitespace-only difference is ignored below ("yes" = identical apart from the final newline). Two functions (uncancel-order, whatsapp-create-order) are byte-identical.

| slug | name | live version | verify_jwt | in repo? | identical to repo? |
|---|---|---|---|---|---|
| push-order-to-queue | push-order-to-queue | 2 | true | no | n.a. |
| uncancel-order | uncancel-order | 12 | true | yes | yes |
| get-masters | get-masters | 17 | true | yes | yes |
| purge-delivery-photos | purge-delivery-photos | 25 | true | yes | yes |
| create-storefront-bulk-payment-link | create-storefront-bulk-payment-link | 3 | true | yes | yes |
| create-order | create-order | 36 | false | yes | yes |
| razorpay-webhook | razorpay-webhook | 39 | false | yes | yes |
| zoho-unpaid-invoices | zoho-unpaid-invoices | 1 | true | no | n.a. |
| cancel-order | cancel-order | 31 | true | yes | yes |
| sync-customers | sync-customers | 38 | true | yes | yes |
| upload-orders | upload-orders | 26 | false | yes | no: repo newer: repo adds order_date: uploadDate to order header rows |
| dispatch-order | dispatch-order | 27 | true | yes | yes |
| assign-rider | assign-rider | 20 | true | yes | yes |
| mark-delivered | mark-delivered | 34 | true | yes | yes |
| auto-invoice-final-orders | auto-invoice-final-orders | 20 | true | yes | no: live newer: treats generate-invoice in_progress/skipped (invoice lock) as skip, not failure |
| get-order-customers | get-order-customers | 21 | true | yes | yes |
| push-item-prices | push-item-prices | 1 | false | no | n.a. |
| snapshot-operations | snapshot-operations | 25 | true | yes | yes |
| check-stale-payments | check-stale-payments | 3 | true | yes | yes |
| create-payment-link | create-payment-link | 14 | true | yes | no: repo newer: repo notify call adds whatsapp: true |
| zoho-vegetable-sales-report | zoho-vegetable-sales-report | 3 | true | no | n.a. |
| update-order-notes | update-order-notes | 21 | true | yes | yes |
| download-invoice | download-invoice | 22 | true | yes | yes |
| create-order-payment-link | create-order-payment-link | 29 | true | yes | yes |
| rename-order-customer | rename-order-customer | 18 | true | yes | yes |
| compute-next-sequence | compute-next-sequence | 24 | true | yes | yes |
| create-adhoc-payment-link | create-adhoc-payment-link | 2 | true | yes | yes |
| add-orders | add-orders | 22 | true | yes | no: repo newer: repo adds allowMissingPhones and order_date on order headers |
| cancel-order-item | cancel-order-item | 5 | true | yes | yes |
| mark-order-paid | mark-order-paid | 6 | true | yes | no: live newer: adds x-internal-secret auth via check_mark_order_paid_secret RPC |
| reopen-order | reopen-order | 23 | true | yes | yes |
| export-csv | export-csv | 23 | true | yes | yes |
| set-order-phone | set-order-phone | 7 | true | yes | yes |
| smooth-action | parse-orders | 29 | true | no | n.a. (older copy of parse-orders: reads Zoho Books v3 items URL, no ZOHO_BASE_URL; lacks the Cape gooseberry / Sweet corn additions) |
| place-order | place-order | 48 | false | yes | yes |
| snapshot-catalog-prices | snapshot-catalog-prices | 2 | true | yes | yes |
| invalidate-order-invoice | invalidate-order-invoice | 28 | true | yes | yes |
| fix-invoice-item-casing | fix-invoice-item-casing | 23 | true | yes | yes |
| set-order-discount | set-order-discount | 2 | true | yes | yes |
| create-storefront-payment-link | create-storefront-payment-link | 4 | true | yes | yes |
| parse-orders | parse-orders | 15 | true | yes | no: live newer: adds Cape gooseberry and Sweet corn items, aliases and matching rules |
| somya-chat | somya-chat | 25 | true | yes | yes (live file is Somya-chat.ts, repo file is index.ts) |
| backfill-zoho-payments | backfill-zoho-payments | 17 | true | yes | yes |
| extract-delivery-windows | extract-delivery-windows | 4 | true | yes | yes |
| zoho-delete-invoices | zoho-delete-invoices | 1 | true | no | n.a. |
| buyer-app | buyer-app | 10 | false | no | n.a. |
| fix-phone-mapping | fix-phone-mapping | 2 | true | yes | yes |
| generate-invoice | generate-invoice | 60 | true | yes | no: live newer: per-order invoice lock (claim/release_invoice_lock RPCs), cron skip when nothing final |
| parse-buyer-purchase-text | parse-buyer-purchase-text | 4 | true | yes | yes |
| sync-catalog | sync-catalog | 35 | true | yes | yes |
| sync-invoices | sync-invoices | 82 | true | yes | no: repo newer: repo adds invoice-number lookup, stricter detail fetch, force on reconcile, backfill modes |
| unassign-rider | unassign-rider | 17 | true | yes | yes |
| backfill-compress-catalog-images | backfill-compress-catalog-images | 5 | true | yes | yes |
| whatsapp-create-order | whatsapp-create-order | 2 | true | yes | yes |

somya-chat: the live entrypoint is source/Somya-chat.ts, so it is saved as somya-chat/Somya-chat.ts. When redeploying, either keep that file name with a matching entrypoint or use the repo index.ts (same content).

smooth-action has the display name parse-orders. It is a separate, older deployment of the parse-orders code and is kept under its own slug.

No function returned shared files (no ../_shared imports), so there is no _shared folder.

## config.toml verify_jwt settings

The repo has no supabase/config.toml. These live functions have verify_jwt = false and must be deployed with --no-verify-jwt (or a [functions.<slug>] verify_jwt = false entry in config.toml):

- create-order
- razorpay-webhook
- upload-orders
- push-item-prices
- place-order
- buyer-app

All other functions have verify_jwt = true (the default).

Suggested config.toml block:
```toml
[functions.create-order]
verify_jwt = false

[functions.razorpay-webhook]
verify_jwt = false

[functions.upload-orders]
verify_jwt = false

[functions.push-item-prices]
verify_jwt = false

[functions.place-order]
verify_jwt = false

[functions.buyer-app]
verify_jwt = false

```

## Functions in the repo that are NOT live

- admin-missing-links
- fix-stale-payment-links
- reconcile-zoho-payments

## Live functions not in the repo

- push-order-to-queue
- zoho-unpaid-invoices
- push-item-prices
- zoho-vegetable-sales-report
- smooth-action
- zoho-delete-invoices
- buyer-app

## Redacted

None. Every saved file was searched for hard-coded secrets (Zoho client secrets/refresh tokens, Razorpay key secrets, WhatsApp/Meta tokens, JWTs including service_role, sb_secret_ keys, Anthropic/AWS keys, passwords, connection strings, webhook secrets, long random strings). None were found: all credentials are read from environment variables or from the database at runtime.

Notes for a public repo (not secrets, nothing changed):
- check-stale-payments and fix-phone-mapping hard-code an ALLOWED_EMAILS list of two staff work email addresses.
- backfill-compress-catalog-images ends with an example curl command that uses placeholders (<SERVICE_ROLE_KEY>, <CRON_SECRET>), not real values; it names the project URL.
- Some functions compare against secrets stored in the database rather than env vars: mark-order-paid, zoho-unpaid-invoices and zoho-delete-invoices call RPC check_mark_order_paid_secret (private.app_secrets); push-item-prices calls RPC check_price_push_secret; buyer-app reads buyer_pin / owner_key from a settings table. A recovery must restore those database rows too.

## Environment secrets the functions need

Names only (read via Deno.env.get or an env() wrapper). SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase automatically; the rest must be set with `supabase secrets set`.

- SUPABASE_URL
- SUPABASE_SERVICE_ROLE_KEY
- ADMIN_PASSWORD
- ANTHROPIC_API_KEY
- CRON_SECRET
- RAZORPAY_KEY_ID
- RAZORPAY_KEY_SECRET
- RAZORPAY_WEBHOOK_SECRET
- ZOHO_BASE_URL (optional; defaults to Zoho Inventory API)
- ZOHO_CLIENT_ID
- ZOHO_CLIENT_SECRET
- ZOHO_ORGANIZATION_ID
- ZOHO_ORG_ID
- ZOHO_REFRESH_TOKEN

## Added 18 Dec 2026
- accounts-recon (live version 2, verify_jwt = false): Rohit's accounts panel back end. Copied from `recovery/accounts-panel/supabase/functions/accounts-recon/`. Deploy with `--no-verify-jwt`. That makes 55 live functions; seven need `--no-verify-jwt`.
- accounts-invoice-dates (version 1, verify_jwt = false): read-only helper for the panel's Payments recorded tab. POST {pin|key, numbers[]} returns {dates:{number:"YYYY-MM-DD"}} from orders.invoice_date, falling back to invoice_line_items. Checks the PIN or owner key against recon_settings. Deploy with `--no-verify-jwt`. That makes 56 live functions; eight need `--no-verify-jwt`.
