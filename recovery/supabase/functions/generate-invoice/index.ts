// Supabase Edge Function — generate-invoice
//
// Input:  { sales_order_id: string, rate_overrides?: { [item_name: string]: string } }
// Output (success):          { invoice_id, invoice_number, sales_order_id, free_items, payment_link }
// Output (needs resolution): { needs_resolution: true, unresolved: [{ item_name, suggestions }] }
// Output (already running):  HTTP 400 { in_progress: true, sales_order_id, error } — same error shape as any other failure
// Output (cron, nothing new): { skipped: true, sales_order_id, reason }
//
// Per-order lock (invoice_locks, claim_invoice_lock / release_invoice_lock,
// added 17 Dec 2026): two runs for the same order at the same moment — the
// every-minute auto-invoice-final-orders cron and a person's "Generate
// invoice" click, or a double click — used to BOTH create a Zoho invoice,
// leaving one orphaned (duplicate invoices). Now the second run gets an error
// and does nothing. The lock is released in a finally; a lock left behind by
// a run that was killed outright expires after 2 minutes.
//
// Fast path (no prior Zoho invoice):  create only (~600ms)
// Slow path (prior invoice exists):   fetch payments → unapply → delete → create → reapply (~2-3s)
//
// Reads line items from order_items (status='final' only) — every item must
// be packed and marked final before this is called; the frontend only shows
// the "generate invoice" action once that's true for the whole order.
//
// Rate comes from the local `catalog` table (see fetchCatalogItems below),
// matched to item_name case-insensitively — NOT a live Zoho /items call per
// invoice, which used to be the single biggest driver of this function's
// Zoho API usage and contributed to hitting the daily rate limit. catalog
// is kept fresh by sync-catalog, hourly via pg_cron (migration 118), so
// staleness is bounded to ~1 hour instead of eliminated outright.
// Items whose description contains "replacement", "free", or "free sample"
// are billed at ₹0 regardless of the catalog rate — reported back in
// free_items so the frontend can show it in the confirmation summary.
// If a non-free item's name doesn't match any catalog item at all, the
// request comes back with needs_resolution + closest-name suggestions
// instead of failing outright; resubmit with
// rate_overrides = { item_name: zoho_item_name } once the caller has picked
// the right one, and it'll use that item's catalog rate.
//
// Sets cf_requested_quantity custom field per line item.
// Applies orders.discount_type/discount_value (set from Order Overview, see
// set-order-discount) as a whole-invoice discount if present — migration
// 140. Zoho computes the discounted total itself; invoice_total below
// already reflects it.
// Updates orders.invoice_status, zoho_invoice_id, invoice_number, invoice_total, balance_due.
// Marks the order_items 'invoiced' on success.
// Does NOT reset amount_paid — cumulative across regenerations.
//
// Also (re)generates the Razorpay payment link, best-effort, if orders.phone
// is set — cancels any prior link first so a stale/wrong-amount link can't be
// paid. If there's no phone on file, payment_link comes back null and the
// dashboard shows a manual "Generate Payment Link" action instead
// (see create-order-payment-link). Unrelated to create-payment-link, which
// serves the public shop checkout.
//
// Required env vars:
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
//   ZOHO_CLIENT_ID, ZOHO_CLIENT_SECRET, ZOHO_REFRESH_TOKEN, ZOHO_ORGANIZATION_ID
//   CRON_SECRET (only read when a request sends x-cron-secret)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

// Mirrors ops-dashboard/parser.html's own FREE_ITEM_RE — keep both in
// sync. no_bill (order_items column, migration 049) is the explicit
// "don't bill" override — either it or the keyword is enough to zero-bill.
const FREE_ITEM_RE = /\b(replacement|exchange|free sample|free)\b/i;
function isFreeItem(i: { description?: string | null; no_bill?: boolean }): boolean {
  return FREE_ITEM_RE.test(i.description ?? '') || !!i.no_bill;
}

// Some items bill at a different, higher Zoho rate when the order's
// description calls out a bigger size — the order itself still stays under
// the plain item name (that's what parsing extracts; there's no separate
// "Blueberry jumbo"/"Avocado big" order item), only the PRICE lookup
// changes. Keyed on the order's own item_name, lowercased.
const SIZE_VARIANT_RULES: Record<string, { keywords: string[]; variantName: string }> = {
  'blueberry': { keywords: ['jumbo'], variantName: 'blueberry jumbo' },
  'avocado':   { keywords: ['big', 'large'], variantName: 'avocado big' },
};

// Returns the variant catalog name (lowercased) when the description calls
// for one, else the plain item name (lowercased) — just picks which name to
// look the RATE up under; the caller still falls back to the plain name if
// the variant isn't actually in Zoho's catalog yet.
function sizeVariantLookupKey(itemName: string, description: string | null | undefined): string {
  const nameLower = itemName.toLowerCase();
  const rule = SIZE_VARIANT_RULES[nameLower];
  if (!rule) return nameLower;
  const descLower = (description ?? '').toLowerCase();
  return rule.keywords.some(kw => descLower.includes(kw)) ? rule.variantName : nameLower;
}

// Small edit-distance so a typo'd or aliased item name ("Papaya Ripe" vs
// "Ripe Papaya") still surfaces the right catalog row instead of just failing.
function levenshtein(a: string, b: string): number {
  const m = a.length, n = b.length;
  const dp = Array.from({ length: m + 1 }, (_, i) => [i, ...new Array(n).fill(0)]);
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] = a[i - 1] === b[j - 1]
        ? dp[i - 1][j - 1]
        : 1 + Math.min(dp[i - 1][j - 1], dp[i - 1][j], dp[i][j - 1]);
    }
  }
  return dp[m][n];
}

function closestCatalogNames(name: string, catalogNames: string[], n = 3): string[] {
  return [...catalogNames]
    .map(c => ({ c, d: levenshtein(name.toLowerCase(), c.toLowerCase()) }))
    .sort((x, y) => x.d - y.d)
    .slice(0, n)
    .map(x => x.c);
}

// ── Razorpay payment link (best-effort, only if a phone is on file) ────────
// A regenerated invoice can have a different total, so any existing link is
// cancelled and a fresh one created — never blocks invoice generation itself.
async function razorpayCancelLink(linkId: string, auth: string): Promise<void> {
  await fetch(`https://api.razorpay.com/v1/payment_links/${linkId}/cancel`, {
    method: 'POST',
    headers: { Authorization: `Basic ${auth}` },
  });
}

async function razorpayCreateLink(
  amountPaise: number, customerName: string, phone: string, salesOrderId: string, auth: string,
): Promise<{ id: string; short_url: string }> {
  const res = await fetch('https://api.razorpay.com/v1/payment_links', {
    method: 'POST',
    headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      amount:   amountPaise,
      currency: 'INR',
      description: `The Good Papaya — order ${salesOrderId}`,
      customer: { name: customerName, contact: `+91${phone.replace(/^\+91/, '')}` },
      notify:          { sms: true, whatsapp: true, email: false },
      reminder_enable: false,
      notes: { sales_order_id: salesOrderId, source: 'ops-dashboard' },
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.description || 'Razorpay error');
  return { id: data.id, short_url: data.short_url };
}

function env(key: string) {
  const val = Deno.env.get(key);
  if (!val) throw new Error(`Missing env: ${key}`);
  return val;
}

// One pay link per phone per delivery day (Somya, Dec 22): ask ofd-pay-link first. It makes
// one link for all of the phone's same-day orders once they are all OFD, waits while one
// isn't, and answers 'fallback' when this order should get its own link exactly as before.
// Any error also falls back to the order's own link, so a customer is never left without one.
async function ofdPayLink(salesOrderId: string): Promise<{ handled: boolean; link: string | null; mode: string }> {
  try {
    const res = await fetch(`${env('SUPABASE_URL')}/functions/v1/ofd-pay-link`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env('SUPABASE_SERVICE_ROLE_KEY')}` },
      body: JSON.stringify({ sales_order_id: salesOrderId }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok || !d.mode || d.mode === 'fallback') {
      if (!res.ok || d.reason) console.warn(`[ofd-pay-link] ${salesOrderId}: own link (${d.error || d.reason || d.mode || res.status})`);
      return { handled: false, link: null, mode: d.mode || 'error' };
    }
    console.log(`[ofd-pay-link] ${salesOrderId}: ${d.mode}${d.link ? ' ' + d.link : ''}`);
    return { handled: true, link: d.link ?? null, mode: d.mode };
  } catch (e: any) {
    console.error(`[ofd-pay-link] ${salesOrderId}: ${e.message} — making its own link`);
    return { handled: false, link: null, mode: 'error' };
  }
}

// This function uses the service role internally, so it bypasses RLS
// regardless of who calls it — the anon key alone is enough to invoke it at
// the platform level. Requiring a real logged-in user session here is what
// actually restricts this to signed-in ops staff (it also touches real Zoho
// invoices and Razorpay payment links, so this matters more than most).
//
// x-cron-secret is the one exception — auto-invoice-final-orders (see
// migration 055) calls this on a schedule with no user session to send, the
// same shared-secret pattern export-csv/purge-delivery-photos already use.
async function requireAuth(req: Request): Promise<void> {
  const cronSecret = req.headers.get('x-cron-secret');
  if (cronSecret) {
    if (cronSecret !== env('CRON_SECRET')) throw new Error('Not authorized');
    return;
  }
  const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim();
  if (!jwt) throw new Error('Not authenticated');
  const res = await fetch(`${env('SUPABASE_URL')}/auth/v1/user`, {
    headers: { Authorization: `Bearer ${jwt}`, apikey: env('SUPABASE_SERVICE_ROLE_KEY') },
  });
  if (!res.ok) throw new Error('Not authenticated');
}

const CORS = {
  'Access-Control-Allow-Origin':  '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-cron-secret',
};

// ── Zoho OAuth ────────────────────────────────────────────────────────────────
// Two-tier cache: an in-memory one (fast path within a warm isolate) backed
// by a shared `zoho_token_cache` row in Postgres. The in-memory cache alone
// isn't enough — generate-invoice, cancel-order, and download-invoice each
// run as separate functions with their OWN isolates, so switching between
// actions (e.g. downloading invoices, then generating more) used to mean
// each function fetched its own fresh token from Zoho, working against the
// very rate limit the cache was meant to avoid ("You have made too many
// requests continuously"). The DB row lets every function reuse the same
// token and refresh it only once across the whole system.
let cachedToken = '';
let tokenExpiry = 0;

async function getZohoToken(supabase: ReturnType<typeof createClient>): Promise<string> {
  if (cachedToken && Date.now() < tokenExpiry - 60_000) return cachedToken;

  const { data: row } = await supabase
    .from('zoho_token_cache').select('access_token,expires_at,refresh_token').eq('id', 1).maybeSingle();
  if (row && new Date(row.expires_at).getTime() > Date.now() + 60_000) {
    cachedToken = row.access_token;
    tokenExpiry = new Date(row.expires_at).getTime();
    return cachedToken;
  }

  const res = await fetch('https://accounts.zoho.in/oauth/v2/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type:    'refresh_token',
      client_id:     env('ZOHO_CLIENT_ID'),
      client_secret: env('ZOHO_CLIENT_SECRET'),
      refresh_token: row?.refresh_token || env('ZOHO_REFRESH_TOKEN'),
    }),
  });
  const data = await res.json();
  if (!data.access_token) throw new Error(`Zoho OAuth failed: ${JSON.stringify(data)}`);
  cachedToken = data.access_token;
  tokenExpiry = Date.now() + (data.expires_in ?? 3600) * 1000;
  // Zoho rotates refresh_token on (at least some) refresh calls and
  // invalidates the old one — persist whatever it returns so every
  // function keeps reading a live one instead of the static env secret.
  const { error: cacheErr } = await supabase.from('zoho_token_cache').upsert({
    id: 1, access_token: cachedToken, expires_at: new Date(tokenExpiry).toISOString(),
    ...(data.refresh_token ? { refresh_token: data.refresh_token } : {}),
  });
  if (cacheErr) console.error('zoho_token_cache upsert failed:', cacheErr.message);
  return cachedToken;
}

function zohoUrl(path: string, orgId: string): string {
  const sep = path.includes('?') ? '&' : '?';
  // Switched from Zoho Books to Zoho Inventory's API (higher rate limit,
  // same org/contacts/items/invoices data) — override via ZOHO_BASE_URL
  // if this ever needs to roll back to Books without a redeploy.
  const base = Deno.env.get('ZOHO_BASE_URL') ?? 'https://www.zohoapis.in/inventory/v1';
  return `${base}${path}${sep}organization_id=${orgId}`;
}

function zohoHeaders(token: string): HeadersInit {
  return { Authorization: `Zoho-oauthtoken ${token}`, 'Content-Type': 'application/json' };
}

// ── Item rates ────────────────────────────────────────────────────────────────
// Reads from the local `catalog` table (kept fresh by sync-catalog, run
// hourly via pg_cron — see migration 118 — plus a manual "Sync Catalog"
// click whenever a price/item is known to have changed) rather than
// fetching live from Zoho on every single invoice. This used to fetch live
// specifically to avoid a stale-mirror bug — a price changed directly in
// Zoho could sit un-synced indefinitely since sync-catalog only ran when
// someone remembered to click it — but the live fetch was also the single
// biggest driver of this function's Zoho API usage (one full catalog page
// fetch per invoice, including every auto-invoice-final-orders cron tick),
// which was hitting Zoho's daily rate limit. The hourly cron bounds the old
// staleness risk to at most ~1 hour instead of "indefinitely"; there's no
// live-fetch fallback for an item catalog doesn't recognize yet (a
// deliberate scope decision — see the discussion this was built from).
async function fetchCatalogItems(
  supabase: ReturnType<typeof createClient>,
): Promise<Array<{ name: string; rate: number; item_id: string; unit: string }>> {
  const { data, error } = await supabase
    .from('catalog').select('item_name,unit_price,zoho_item_id,unit').eq('active', true);
  if (error) throw new Error(`Catalog fetch failed: ${error.message}`);
  return (data ?? []).map((c: any) => ({
    name: c.item_name as string, rate: c.unit_price ?? 0, item_id: c.zoho_item_id as string, unit: c.unit || 'kg',
  }));
}

// Same identity rule as the frontend's canonicalCustomerKey — case AND
// punctuation/spacing insensitive — so "Assetz 12-098" and "Assetz 12098"
// match the same Zoho contact instead of the old plain-lowercase compare
// (which only caught case differences) creating a duplicate for the latter.
function canonicalKey(name: string): string {
  return name.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
}

// ── Find or create a Zoho contact ────────────────────────────────────────────
// Backfills customers.zoho_contact_id here, best-effort, the moment a
// contact_id is resolved — previously this only ever got written by the
// separate sync-customers function, which someone has to trigger manually.
// A customer's very first invoice would create/find their Zoho contact fine
// (invoicing itself never depended on the local row), but left
// customers.zoho_contact_id null until the next manual sync — silently
// breaking razorpay-webhook's recordZohoPayment lookup (keyed on this same
// column) for every payment in between. Keyed on customer_name, same as
// order.customer_name that razorpay-webhook looks up by.
async function getOrCreateContact(
  name: string, phone: string | null, token: string, orgId: string,
  supabase: ReturnType<typeof createClient>,
): Promise<string> {
  const search = await fetch(
    zohoUrl(`/contacts?contact_name=${encodeURIComponent(name)}`, orgId),
    { headers: { Authorization: `Zoho-oauthtoken ${token}` } },
  );
  const sd = await search.json();
  const targetKey = canonicalKey(name);
  const existing = sd.contacts?.find(
    (c: any) => canonicalKey(c.contact_name) === targetKey,
  );

  let contactId: string;
  if (existing) {
    contactId = existing.contact_id;
  } else {
    const body: any = { contact_name: name, contact_type: 'customer' };
    if (phone) body.contact_persons = [{ phone }];
    const create = await fetch(zohoUrl('/contacts', orgId), {
      method: 'POST',
      headers: zohoHeaders(token),
      body: JSON.stringify(body),
    });
    const cd = await create.json();
    if (cd.code !== 0) throw new Error(`Zoho create contact failed: ${cd.message}`);
    contactId = cd.contact.contact_id;
  }

  supabase.from('customers').upsert(
    { customer_name: name, zoho_contact_id: contactId, active: true },
    { onConflict: 'customer_name' },
  ).then(({ error }) => { if (error) console.error('customers.zoho_contact_id backfill failed:', error.message); });

  return contactId;
}

// ── Payments applied to a Zoho invoice ───────────────────────────────────────
async function fetchAppliedPayments(
  invoiceId: string, token: string, orgId: string,
): Promise<Array<{ payment_id: string; amount_applied: number }>> {
  const res  = await fetch(zohoUrl(`/invoices/${invoiceId}/payments`, orgId), {
    headers: { Authorization: `Zoho-oauthtoken ${token}` },
  });
  const data = await res.json();
  return (data.payments ?? []).map((p: any) => ({
    payment_id:     p.payment_id as string,
    amount_applied: parseFloat(p.amount_applied ?? p.amount ?? 0),
  }));
}

async function unapplyPayment(
  invoiceId: string, paymentId: string, token: string, orgId: string,
): Promise<void> {
  await fetch(zohoUrl(`/invoices/${invoiceId}/payments/${paymentId}`, orgId), {
    method: 'DELETE',
    headers: { Authorization: `Zoho-oauthtoken ${token}` },
  });
}

async function deleteZohoInvoice(invoiceId: string, token: string, orgId: string): Promise<void> {
  const res  = await fetch(zohoUrl(`/invoices/${invoiceId}`, orgId), {
    method: 'DELETE',
    headers: { Authorization: `Zoho-oauthtoken ${token}` },
  });
  const data = await res.json();
  // code 0 = success; 5/1002 = not found — already gone (e.g. someone deleted
  // it directly in Zoho), which is exactly as good as this call having
  // deleted it itself, so regeneration should proceed rather than fail.
  if (data.code !== 0 && data.code !== 5 && data.code !== 1002) {
    throw new Error(`Zoho delete invoice failed (${data.code}): ${data.message}`);
  }
}

// GST place of supply is the customer's delivery location, not where we
// source fruit from (wholesale origin is irrelevant to GST) — every
// delivery today is a Bangalore-area residential address, so this is
// Karnataka on every invoice. Named here as a single source of truth
// rather than a literal in the request body, since the day a delivery
// goes outside Karnataka this needs to become per-order, not a constant.
const PLACE_OF_SUPPLY = 'KA';

// ── Create Zoho Books invoice ─────────────────────────────────────────────────
async function createZohoInvoice(
  contactId: string,
  salesOrderId: string,
  date: string,
  lineItems: Array<{ name: string; requested_qty: number; qty: number; rate: number; description?: string; item_id?: string }>,
  token: string,
  orgId: string,
  discount?: { type: 'flat' | 'percent'; value: number },
): Promise<{ invoice_id: string; invoice_number: string; invoice_total: number }> {
  const body = {
    customer_id:      contactId,
    reference_number: salesOrderId,
    date,
    place_of_supply:  PLACE_OF_SUPPLY,
    // item_id, when known, is what actually links this line to the right
    // Zoho catalog item — name alone is Zoho's case-sensitive fallback,
    // exactly what created "ghost" unlinked items before (see the comment
    // where lineItems gets built).
    line_items: lineItems.map(i => ({
      ...(i.item_id ? { item_id: i.item_id } : {}),
      name:        i.name,
      description: i.description || '',
      quantity:    i.qty,
      rate:        i.rate,
      custom_fields: [{ api_name: 'cf_requested_quantity', value: i.requested_qty }],
    })),
    // Whole-invoice discount, not per-line — orders.discount_type/_value,
    // set from Order Overview. Zoho's `discount` field takes a plain number
    // for a flat amount, or a "N%" string for a percentage; which one
    // applies is otherwise ambiguous, hence discount_type. entity_level
    // (vs item_level) is what makes this apply to the invoice as a whole.
    ...(discount ? {
      discount: discount.type === 'percent' ? `${discount.value}%` : discount.value,
      discount_type: 'entity_level',
      is_discount_before_tax: true,
    } : {}),
  };
  const res  = await fetch(zohoUrl('/invoices', orgId), {
    method: 'POST',
    headers: zohoHeaders(token),
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (data.code !== 0) throw new Error(`Zoho create invoice failed: ${data.message}`);
  const inv  = data.invoice;
  return {
    invoice_id:    inv.invoice_id,
    invoice_number: inv.invoice_number,
    invoice_total: parseFloat(inv.total ?? '0'),
  };
}

// Zoho creates every invoice as 'draft' by default — a draft invoice can't
// have a payment properly recorded/reflected against it (Zoho's own
// customerpayments API and balance tracking expect a real, issued
// invoice), which is why payments coming in via Razorpay were failing to
// show as paid anywhere downstream. Marking it sent immediately after
// creation is what actually makes it a live, payable invoice. Best-effort
// — a failure here shouldn't fail invoice generation itself, though it
// does mean this specific invoice would need a manual "mark as sent" in
// Zoho to unblock payment tracking.
async function markZohoInvoiceSent(invoiceId: string, token: string, orgId: string): Promise<void> {
  try {
    await fetch(zohoUrl(`/invoices/${invoiceId}/status/sent`, orgId), {
      method: 'POST',
      headers: zohoHeaders(token),
    });
  } catch (_e) {} // best effort
}

async function applyPaymentToInvoice(
  invoiceId: string, paymentId: string, amount: number, token: string, orgId: string,
): Promise<void> {
  const res  = await fetch(zohoUrl(`/invoices/${invoiceId}/payments`, orgId), {
    method: 'POST',
    headers: zohoHeaders(token),
    body: JSON.stringify({ payments: [{ payment_id: paymentId, amount_applied: amount }] }),
  });
  const data = await res.json();
  if (data.code !== 0) console.warn(`Payment reapply warning: ${data.message}`);
}

// ── Main handler ──────────────────────────────────────────────────────────────
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });

  try {
    await requireAuth(req);
    const { sales_order_id, rate_overrides, remake, skip_pay_link } = await req.json();
    if (!sales_order_id) throw new Error('Missing sales_order_id');
    const overrides: Record<string, string> = rate_overrides ?? {};
    const isCron = !!req.headers.get('x-cron-secret');
    // Internal re-make (Somya, Dec 22): with the cron secret only, `remake` re-creates the
    // Zoho invoice even when every item is already invoiced (e.g. the Zoho invoice was
    // deleted), and `skip_pay_link` makes no Razorpay link (wallet customers).
    const opts = { remake: isCron && remake === true, skipPayLink: isCron && skip_pay_link === true };

    const supabase = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'));

    // Per-order lock — taken BEFORE the order is read, so a second run that
    // waits for it sees the first run's zoho_invoice_id instead of a stale one.
    const lockOwner = crypto.randomUUID();
    const { data: gotLock, error: lockErr } = await supabase.rpc('claim_invoice_lock', {
      p_sales_order_id: sales_order_id, p_owner: lockOwner,
    });
    if (lockErr) throw new Error(`Invoice lock failed: ${lockErr.message}`);
    if (!gotLock) {
      console.log(`[generate-invoice] ${sales_order_id}: another run holds the lock — skipped`);
      return new Response(
        JSON.stringify({
          in_progress: true, sales_order_id,
          error: 'Invoice for this order is already being generated. Refresh in a few seconds.',
        }),
        { status: 400, headers: { ...CORS, 'Content-Type': 'application/json' } },
      );
    }

    try {
      return await generateInvoice(supabase, sales_order_id, overrides, isCron, opts);
    } finally {
      const { error: relErr } = await supabase.rpc('release_invoice_lock', {
        p_sales_order_id: sales_order_id, p_owner: lockOwner,
      });
      if (relErr) console.error(`[generate-invoice] ${sales_order_id}: lock release failed (expires in 2 min): ${relErr.message}`);
    }

  } catch (err: any) {
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 400, headers: { ...CORS, 'Content-Type': 'application/json' } },
    );
  }
});

async function generateInvoice(
  supabase: ReturnType<typeof createClient>,
  sales_order_id: string,
  overrides: Record<string, string>,
  isCron: boolean,
  opts: { remake: boolean; skipPayLink: boolean } = { remake: false, skipPayLink: false },
): Promise<Response> {
    const token    = await getZohoToken(supabase);
    const orgId    = env('ZOHO_ORGANIZATION_ID');

    // Load order header and its billable order_items in parallel. 'invoiced'
    // items are included alongside 'final' ones — otherwise regenerating (see
    // the slow path below, which deletes the existing Zoho invoice first)
    // would only pull newly-final items and drop everything billed by a prior
    // run, since generate-invoice itself is what flips final -> invoiced.
    const [{ data: order, error: orderErr }, { data: items, error: itemsErr }] = await Promise.all([
      supabase.from('orders').select('*').eq('sales_order_id', sales_order_id).single(),
      supabase.from('order_items').select('*').eq('sales_order_id', sales_order_id).in('status', ['final', 'invoiced']),
    ]);
    if (orderErr || !order) throw new Error(`Order ${sales_order_id} not found`);
    if (itemsErr) throw new Error(itemsErr.message);
    if (!items?.length) throw new Error(`No final items for ${sales_order_id} — pack and mark every item final first`);

    // The cron only ever means "invoice newly-final items". If a manual run
    // finished invoicing this order a moment ago (so nothing is 'final' any
    // more), don't delete and recreate that fresh invoice — just skip.
    if (isCron && !opts.remake && !items.some((i: any) => i.status === 'final')) {
      return new Response(
        JSON.stringify({ skipped: true, sales_order_id, reason: 'already invoiced' }),
        { headers: { ...CORS, 'Content-Type': 'application/json' } },
      );
    }

    const missing = items.filter((i: any) => i.final_quantity == null);
    if (missing.length) {
      throw new Error(`Missing final qty: ${missing.map((i: any) => i.item_name).join(', ')}`);
    }

    const zohoItems = await fetchCatalogItems(supabase);
    const catalogNames = zohoItems.map(i => i.name);
    const rateByLowerName = new Map(zohoItems.map(i => [i.name.toLowerCase(), i.rate]));
    // The actual fix for "ghost items" (see fix-invoice-item-casing, the
    // one-off batch correction already run for historical invoices): Zoho
    // was never told which catalog item a line is, only its name — so any
    // casing mismatch between order_items.item_name and Zoho's own item
    // name (e.g. an AI-parsed "Kiwi Green" vs the catalog's "Kiwi green")
    // makes Zoho create a brand new unlinked item instead of matching the
    // existing one. Sending item_id explicitly (looked up case-
    // insensitively, same as rate already is) makes the match exact and
    // casing-proof — the name field becomes informational only once an id
    // is present.
    const itemIdByLowerName = new Map(zohoItems.map(i => [i.name.toLowerCase(), i.item_id]));

    // No catalog write-back here anymore — catalog is now the SOURCE this
    // function reads from (fetchCatalogItems above), not something it
    // refreshes as a side effect of a live Zoho fetch. Keeping it current
    // is sync-catalog's job now (hourly cron + manual trigger).

    // Re-make keeps the prices the order was first billed at (its own invoice_line_items),
    // so a later catalog price change doesn't change an old bill.
    const oldRate = new Map<string, number>();
    if (opts.remake) {
      const { data: old } = await supabase.from('invoice_line_items').select('item_name,item_price').eq('sales_order_id', sales_order_id);
      for (const r of old ?? []) oldRate.set(String(r.item_name).toLowerCase(), Number(r.item_price));
    }

    const freeItems: string[] = [];
    const unresolved: Array<{ item_name: string; suggestions: string[] }> = [];
    const lineItems: Array<{ name: string; requested_qty: number; qty: number; rate: number; description?: string; item_id?: string }> = [];

    for (const i of items) {
      const isFree = isFreeItem(i);
      if (isFree) {
        freeItems.push(i.item_name);
        lineItems.push({
          name: i.item_name, requested_qty: i.requested_quantity ?? 0,
          qty: i.final_quantity ?? 0, rate: 0, description: i.description || undefined,
          item_id: itemIdByLowerName.get((i.item_name as string).toLowerCase()),
        });
        continue;
      }

      const plainKey = (i.item_name as string).toLowerCase();
      let lookupKey = sizeVariantLookupKey(i.item_name as string, i.description);
      let rate = rateByLowerName.get(lookupKey);
      if (rate === undefined && lookupKey !== plainKey) {
        // Description called for a size variant (e.g. "jumbo") but that
        // variant isn't in Zoho's catalog yet — bill at the plain item's
        // rate rather than failing the whole invoice over a naming gap.
        lookupKey = plainKey;
        rate = rateByLowerName.get(lookupKey);
      }
      if (rate === undefined && overrides[i.item_name]) {
        lookupKey = overrides[i.item_name].toLowerCase();
        rate = rateByLowerName.get(lookupKey);
      }
      if (opts.remake && oldRate.has(plainKey)) rate = oldRate.get(plainKey);
      if (rate === undefined) {
        unresolved.push({ item_name: i.item_name, suggestions: closestCatalogNames(i.item_name, catalogNames) });
        continue;
      }

      // When a caller resolved this item via rate_overrides, use the
      // picked catalog name on the actual invoice line too — previously
      // only the rate and item_id were resolved from the override, so the
      // invoice (and invoice_line_items, and therefore the customer-facing
      // invoices page) kept showing the original unmatched name even
      // though it billed and linked correctly under the hood.
      lineItems.push({
        name: overrides[i.item_name] || i.item_name, requested_qty: i.requested_quantity ?? 0,
        qty: i.final_quantity ?? 0, rate, description: i.description || undefined,
        item_id: itemIdByLowerName.get(lookupKey),
      });
    }

    if (unresolved.length) {
      return new Response(
        JSON.stringify({ needs_resolution: true, unresolved }),
        { headers: { ...CORS, 'Content-Type': 'application/json' } },
      );
    }

    const contactId = await getOrCreateContact(
      order.customer_name,
      order.phone ? `+91${order.phone.replace(/^\+91/, '')}` : null,
      token, orgId, supabase,
    );

    // Slow path: existing invoice — unapply payments, delete, recreate, reapply
    let priorPayments: Array<{ payment_id: string; amount_applied: number }> = [];
    if (order.zoho_invoice_id) {
      priorPayments = await fetchAppliedPayments(order.zoho_invoice_id, token, orgId);
      await Promise.all(
        priorPayments.map(p => unapplyPayment(order.zoho_invoice_id, p.payment_id, token, orgId)),
      );
      await deleteZohoInvoice(order.zoho_invoice_id, token, orgId);
    }

    const invoiceDate = order.invoice_date ?? new Date().toISOString().split('T')[0];
    const discount = order.discount_type && order.discount_value != null
      ? { type: order.discount_type as 'flat' | 'percent', value: Number(order.discount_value) }
      : undefined;
    const { invoice_id, invoice_number, invoice_total } = await createZohoInvoice(
      contactId, sales_order_id, invoiceDate, lineItems, token, orgId, discount,
    );
    await markZohoInvoiceSent(invoice_id, token, orgId);

    // Reapply prior payments to new invoice
    for (const p of priorPayments) {
      await applyPaymentToInvoice(invoice_id, p.payment_id, p.amount_applied, token, orgId);
    }

    const amountPaid = order.amount_paid ?? 0;
    const balanceDue = Math.max(0, invoice_total - amountPaid);

    await supabase.from('orders').update({
      zoho_invoice_id: invoice_id,
      invoice_number,
      invoice_date:    invoiceDate,
      invoice_total,
      balance_due:     balanceDue,
      invoice_status:  'done',
    }).eq('sales_order_id', sales_order_id);

    await supabase.from('order_items')
      .update({ status: 'invoiced' })
      .in('id', items.map((i: any) => i.id));

    // Payment link creation moved to dispatch-order (OFD time), not here —
    // per Somya: an order can get re-invoiced several times before it ever
    // goes OFD (weight/bag corrections during packing), and creating a
    // fresh Razorpay link on every one of those sent the customer multiple
    // confusing payment links for what's still the same order. Generating
    // it only once, at OFD, means the customer gets exactly one link for
    // the (by then) final amount.
    //
    // Exception: an order that's ALREADY ofd/delivered when its invoice
    // gets regenerated (an item cancelled/returned/exchanged post-dispatch)
    // — there's no second OFD event coming to trigger a fresh link off of,
    // so this is the one place left that still needs to create one, same
    // best-effort logic dispatch-order now also uses.
    //
    // Same phone, same day (Somya, Dec 22): ofd-pay-link is asked first, so a
    // re-invoice inside a shared link makes a fresh shared link for the new
    // total (the old one is cancelled first) instead of a second, separate link.
    //
    // A pickup order, or any other order that skips OFD entirely, needs
    // its payment link generated manually — see the ops dashboard's
    // existing "Generate Payment Link" bulk action (create-order-payment-link).
    let paymentLink: string | null = null;
    if (!opts.skipPayLink && (order.delivery_status === 'ofd' || order.delivery_status === 'delivered')) {
      const shared = order.phone ? await ofdPayLink(sales_order_id) : { handled: false, link: null, mode: 'no phone' };
      if (shared.handled) {
        paymentLink = shared.link;
        // Waiting for another same-day order to go OFD: this order's own link (if it had one)
        // is for the old amount now, so cancel it; the shared link will cover the new amount.
        if (shared.mode === 'wait' && order.razorpay_link_id) {
          try {
            const keyId = Deno.env.get('RAZORPAY_KEY_ID'), keySecret = Deno.env.get('RAZORPAY_KEY_SECRET');
            if (keyId && keySecret) await razorpayCancelLink(order.razorpay_link_id, btoa(`${keyId}:${keySecret}`));
            await supabase.from('orders').update({ razorpay_link_id: null, razorpay_url: null }).eq('sales_order_id', sales_order_id);
          } catch (e: any) {
            console.error(`[generate-invoice] ${sales_order_id}: couldn't cancel the old link while waiting: ${e.message}`);
          }
        }
      } else try {
        const keyId     = Deno.env.get('RAZORPAY_KEY_ID');
        const keySecret = Deno.env.get('RAZORPAY_KEY_SECRET');
        if (!keyId || !keySecret) {
          console.warn(`[generate-invoice] ${sales_order_id}: RAZORPAY_KEY_ID/SECRET not set — skipping pay link`);
        } else {
          const auth = btoa(`${keyId}:${keySecret}`);
          if (order.phone) {
            if (order.razorpay_link_id) {
              await razorpayCancelLink(order.razorpay_link_id, auth);
            }
            const link = await razorpayCreateLink(
              Math.round(invoice_total * 100), order.customer_name, order.phone, sales_order_id, auth,
            );
            await supabase.from('orders').update({
              razorpay_link_id: link.id,
              razorpay_url:     link.short_url,
            }).eq('sales_order_id', sales_order_id);
            paymentLink = link.short_url;
            console.log(`[generate-invoice] ${sales_order_id}: Razorpay link (re)created post-OFD invoice regeneration: ${link.short_url}`);
          } else {
            console.warn(`[generate-invoice] ${sales_order_id}: no phone on file — skipping pay link`);
          }
        }
      } catch (e: any) {
        // Logged (not load-bearing — the Zoho invoice above already
        // succeeded regardless) so a real Razorpay failure is distinguishable
        // from the "no phone on file" case above, instead of both looking
        // identical from the outside.
        console.error(`[generate-invoice] ${sales_order_id}: Razorpay pay link creation failed: ${e.message}`);
      }
    }

    // ── Write invoice_line_items directly, right now ─────────────────────
    // This used to be the customer-facing invoices website's ONLY path to
    // ever see a new invoice — sync-invoices was the sole writer, so a new
    // invoice stayed invisible there until its next run (throttled to
    // hours at a time this session, more than once, for Zoho rate-limit
    // reasons unrelated to this website at all). Writing it here too means
    // a customer can see an invoice the moment it's generated, regardless
    // of sync-invoices' cadence or health — sync-invoices still runs and
    // still owns ongoing reconciliation (payments, edits made directly in
    // Zoho, deletions), it's just no longer the only way in.
    //
    // Re-reads the order fresh rather than tracking razorpay_link_id/_url
    // through every branch above (QR path, link path, neither, a swallowed
    // failure mid-branch) — one more cheap Supabase read, but guaranteed to
    // reflect whatever's actually true on the order right now.
    try {
      const { data: freshOrder } = await supabase
        .from('orders').select('razorpay_link_id, razorpay_url')
        .eq('sales_order_id', sales_order_id).maybeSingle();
      const paymentStatus = balanceDue <= 0 ? 'paid' : (amountPaid > 0 ? 'partially_paid' : 'pending');
      // line_number = position within THIS invoice's own line items, not
      // the item name — invoice_line_items' uniqueness is keyed on
      // (zoho_invoice_id, line_number) (migration 166), specifically so
      // two lines that happen to share an item name (a real, legitimate
      // case — see the DUPLICATE/held flow) don't collide and silently
      // fail the whole insert the way keying on item_name used to.
      const iliRows = lineItems.map((li, line_number) => ({
        customer_name:      order.customer_name,
        phone_number:       order.phone || null,
        invoice_date:       invoiceDate,
        invoice_number,
        zoho_invoice_id:    invoice_id,
        line_number,
        item_name:          li.name,
        requested_quantity: li.requested_qty,
        final_quantity:     li.qty,
        item_price:         li.rate,
        invoice_total,
        balance:            balanceDue,
        amount_paid:        amountPaid,
        payment_status:     paymentStatus,
        payment_link:       freshOrder?.razorpay_url ?? null,
        payment_link_id:    freshOrder?.razorpay_link_id ?? null,
        sales_order_id,
        pdf_url:            `https://inventory.zoho.in/app#/invoices/${invoice_id}`,
      }));
      // By sales_order_id, not zoho_invoice_id — invoice_id here is the
      // BRAND-NEW invoice just created above, which has never had any rows
      // under it, so deleting by it was always a no-op. On a regenerate,
      // the actual stale rows sit under the OLD zoho_invoice_id (just
      // deleted from Zoho a few lines up), and never got cleaned up —
      // surfacing as a phantom duplicate "invoice" on the storefront next
      // to the real, current one. sales_order_id is stable across
      // regenerations and this order only ever has one real invoice at a
      // time, so clearing everything under it first is always correct.
      await supabase.from('invoice_line_items').delete().eq('sales_order_id', sales_order_id);
      const { error: iliError } = await supabase.from('invoice_line_items').insert(iliRows);
      if (iliError) console.error(`invoice_line_items write failed for ${invoice_id}:`, iliError.message);
    } catch (e: any) {
      // Best-effort — the Zoho invoice and orders update above already
      // succeeded. This app doesn't run sync-invoices, so this write is
      // the ONLY path that ever populates invoice_line_items — a failure
      // here means the customer-facing invoices page won't show this
      // invoice until generate-invoice runs again for this order
      // (regenerating), not until some other job picks it up.
      console.error(`invoice_line_items write failed for ${invoice_id}:`, e.message);
    }

    return new Response(
      JSON.stringify({ invoice_id, invoice_number, sales_order_id, free_items: freeItems, payment_link: paymentLink }),
      { headers: { ...CORS, 'Content-Type': 'application/json' } },
    );
}
