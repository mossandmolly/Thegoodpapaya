// Supabase Edge Function — Zoho Inventory → Supabase invoice sync
// Modes:
//   POST /sync-invoices                    → 5-min sync (today's invoices + deletion check)
//   POST /sync-invoices?mode=reconcile     → daily noon run (D-1 to D-7)
//
// Changelog:
//   2026-04-14  Use invoice_date_start/end filter (last_modified_time not supported by Zoho Inventory)
//   2026-04-14  Daily reconciliation checks last 7 days (not 60)
//   2026-04-14  Razorpay link uses outstanding balance, recreated when balance changes
//   2026-04-14  Void invoices removed from Supabase + Razorpay link cancelled
//   2026-04-14  Tracks balance and amount_paid per invoice
//   2026-04-14  Zero external imports — uses Supabase REST API directly via fetch

// ── Supabase REST helpers ─────────────────────────────────────
function env(key: string, fallback = '') {
  return Deno.env.get(key) ?? fallback;
}

function sbHeaders() {
  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  return {
    'Authorization': `Bearer ${key}`,
    'apikey': key,
    'Content-Type': 'application/json',
  };
}

async function sbUpsert(table: string, rows: any[], onConflict: string) {
  const url = `${env('SUPABASE_URL')}/rest/v1/${table}?on_conflict=${encodeURIComponent(onConflict)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { ...sbHeaders(), 'Prefer': 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(Array.isArray(rows) ? rows : [rows]),
  });
  if (!res.ok) throw new Error(`Supabase upsert ${table}: ${await res.text()}`);
}

// A plain UPDATE, never capable of inserting a new row — unlike sbUpsert,
// which briefly caused a real crash: reconcileOrderPayment/
// closeOrderPaymentMechanisms look up an existing
// order first and only ever mean to patch it, but sbUpsert's
// merge-duplicates upsert falls back to a genuine INSERT whenever
// on_conflict doesn't find a match at write time (e.g. the row changed
// between the read and the write) — which then fails on orders' NOT NULL
// columns (customer_name etc.) since only a few fields are being patched.
// A no-op PATCH against a since-vanished sales_order_id is harmless; a
// failed INSERT of a garbage half-empty row is not.
async function sbUpdate(table: string, salesOrderId: string, patch: Record<string, unknown>) {
  const url = `${env('SUPABASE_URL')}/rest/v1/${table}?sales_order_id=eq.${encodeURIComponent(salesOrderId)}`;
  const res = await fetch(url, {
    method: 'PATCH',
    headers: { ...sbHeaders(), 'Prefer': 'return=minimal' },
    body: JSON.stringify(patch),
  });
  if (!res.ok) throw new Error(`Supabase update ${table}: ${await res.text()}`);
}

async function sbSelectOne(table: string, filter: string): Promise<any> {
  const url = `${env('SUPABASE_URL')}/rest/v1/${table}?${filter}&limit=1`;
  const res = await fetch(url, { headers: { ...sbHeaders(), 'Prefer': 'return=representation' } });
  if (!res.ok) {
    // Used to fail silently here (return null on any error, same as an
    // empty/not-found result) — that made a real outage indistinguishable
    // from "no row", which is exactly how fetchAlreadySyncedState's read
    // failing could go unnoticed and quietly disable the whole
    // already-synced skip check (see its own comment).
    console.error(`[sync] Supabase select ${table} failed (${res.status}): ${await res.text()}`);
    return null;
  }
  const data = await res.json();
  return Array.isArray(data) ? (data[0] ?? null) : null;
}

async function sbSelectMany(table: string, filter: string): Promise<any[]> {
  const url = `${env('SUPABASE_URL')}/rest/v1/${table}?${filter}`;
  const res = await fetch(url, { headers: { ...sbHeaders(), 'Prefer': 'return=representation' } });
  if (!res.ok) {
    console.error(`[sync] Supabase select ${table} failed (${res.status}): ${await res.text()}`);
    return [];
  }
  const data = await res.json();
  return Array.isArray(data) ? data : [];
}

async function sbDeleteWhere(table: string, filter: string) {
  const url = `${env('SUPABASE_URL')}/rest/v1/${table}?${filter}`;
  const res = await fetch(url, { method: 'DELETE', headers: sbHeaders() });
  if (!res.ok) throw new Error(`Supabase delete ${table}: ${await res.text()}`);
}

// Generic PATCH-by-filter — unlike sbUpdate (hardcoded to orders,
// filtered by sales_order_id), used where the filter column varies
// (invoice_line_items, filtered by zoho_invoice_id, in syncStalePaymentLinks).
async function sbPatchWhere(table: string, filter: string, patch: Record<string, unknown>) {
  const url = `${env('SUPABASE_URL')}/rest/v1/${table}?${filter}`;
  const res = await fetch(url, {
    method: 'PATCH',
    headers: { ...sbHeaders(), 'Prefer': 'return=minimal' },
    body: JSON.stringify(patch),
  });
  if (!res.ok) throw new Error(`Supabase patch ${table}: ${await res.text()}`);
}

// ── Zoho OAuth ────────────────────────────────────────────────
// Shared zoho_token_cache row every other Zoho-touching function uses (see
// cancel-order for the full rationale) — this used to be a private
// in-memory-only cache, which meant every cold start (this function runs on
// a per-minute cron, so cold starts are frequent) refreshed independently
// of, and far more often than, every other Zoho-touching function.
let cachedToken = '';
let tokenExpiry = 0;

async function getZohoToken(): Promise<string> {
  if (cachedToken && Date.now() < tokenExpiry - 60_000) return cachedToken;

  const row = await sbSelectOne('zoho_token_cache', 'id=eq.1&select=access_token,expires_at,refresh_token');
  if (row && new Date(row.expires_at).getTime() > Date.now() + 60_000) {
    cachedToken = row.access_token;
    tokenExpiry = new Date(row.expires_at).getTime();
    return cachedToken;
  }

  const res = await fetch('https://accounts.zoho.in/oauth/v2/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      // Zoho rotates refresh_token on (at least some) refresh calls and
      // invalidates the old one — prefer whatever the shared cache has
      // last persisted over the static env secret, which goes stale after
      // a rotation triggered by any function, not just this one.
      refresh_token: row?.refresh_token || env('ZOHO_REFRESH_TOKEN'),
      client_id:     env('ZOHO_CLIENT_ID'),
      client_secret: env('ZOHO_CLIENT_SECRET'),
      grant_type:    'refresh_token',
    }),
  });
  const raw = await res.text();
  let data: any;
  try { data = JSON.parse(raw); } catch { throw new Error(`Zoho token: non-JSON response`); }
  if (!data.access_token) throw new Error(`Zoho token failed: ${raw}`);
  cachedToken = data.access_token;
  tokenExpiry = Date.now() + data.expires_in * 1000;
  try {
    await sbUpsert('zoho_token_cache', [{
      id: 1, access_token: cachedToken, expires_at: new Date(tokenExpiry).toISOString(),
      ...(data.refresh_token ? { refresh_token: data.refresh_token } : {}),
    }], 'id');
  } catch (e) { console.error('zoho_token_cache upsert failed:', e); }
  return cachedToken;
}

function zohoHeaders(token: string) {
  return { Authorization: `Zoho-oauthtoken ${token}` };
}

function withOrg(url: string): string {
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}organization_id=${env('ZOHO_ORGANIZATION_ID')}`;
}

function zohoBase() {
  return env('ZOHO_BASE_URL', 'https://www.zohoapis.in/inventory/v1');
}

// ── Zoho API ──────────────────────────────────────────────────
// sales_order_id encodes its business date in IST (see the frontend's own
// CALENDAR_TODAY) — plain UTC "today" would be wrong for part of the day,
// since IST is 5.5hrs ahead.
function todayIST(): string {
  return new Date(Date.now() + 330 * 60 * 1000).toISOString().substring(0, 10);
}

async function fetchModifiedInvoices(dateStart: string, dateEnd: string): Promise<any[]> {
  const token = await getZohoToken();
  let page = 1;
  const invoices: any[] = [];
  while (true) {
    const url = withOrg(`${zohoBase()}/invoices?date_start=${dateStart}&date_end=${dateEnd}&page=${page}&per_page=200`);
    const res  = await fetch(url, { headers: zohoHeaders(token) });
    const raw  = await res.text();
    console.log('[debug] invoices response:', raw.substring(0, 300));
    let data: any;
    try { data = JSON.parse(raw); } catch { throw new Error(`Zoho invoices non-JSON (${res.status}): ${raw.substring(0, 200)}`); }
    if (!data.invoices?.length) break;
    invoices.push(...data.invoices);
    if (!data.page_context?.has_more_page) break;
    page++;
  }
  return invoices;
}

// Looks an invoice up by its human-readable number (INV-XXXXXX) directly
// against Zoho's own list endpoint, which supports invoice_number as a
// filter — no local `orders` row needed at all, so this works even for an
// invoice created straight in Zoho with no matching app order (exactly
// the case a date-based or orders-table lookup can't handle).
async function fetchInvoiceIdByNumber(invoiceNumber: string): Promise<string | null> {
  const token = await getZohoToken();
  const url = withOrg(`${zohoBase()}/invoices?invoice_number=${encodeURIComponent(invoiceNumber)}`);
  const res = await fetch(url, { headers: zohoHeaders(token) });
  const data = await res.json();
  return data.invoices?.[0]?.invoice_id ?? null;
}

async function fetchInvoiceDetail(invoiceId: string): Promise<any> {
  const token = await getZohoToken();
  const res = await fetch(withOrg(`${zohoBase()}/invoices/${invoiceId}`), { headers: zohoHeaders(token) });
  const data = await res.json();
  // Used to silently return undefined on any Zoho-side error (bad id,
  // auth issue, etc.) — processInvoice's own `if (!detail) return;` then
  // swallowed that as a no-op with nothing thrown and nothing logged, so
  // a malformed id (or any real Zoho error) looked identical to success
  // from the caller's side. Throwing here is what makes backfillByIds/
  // backfillByNumbers/backfillMissing's own try/catch actually have
  // something to catch and report.
  if (!res.ok || !data.invoice) throw new Error(data?.message || `Zoho invoice ${invoiceId} not found (${res.status})`);
  return data.invoice;
}

// Fetch all Zoho invoice IDs for a date range (for reconciliation).
// Uses date_start/date_end — the same param fetchModifiedInvoices uses and
// that's confirmed working (the daily 5-min sync reliably gets back just
// today's invoices with it). This function previously used
// invoice_date_start/invoice_date_end, which Zoho silently ignores instead
// of erroring on — so every call was returning the ENTIRE org's invoice
// history (~34,500 invoices, 173 pages) regardless of the range asked for,
// which alone was eating ~2 minutes of every reconcile run before it even
// got to reprocessing anything, independent of how narrow ?since=/?until=
// was scoped.
async function fetchZohoInvoiceIds(dateStart: string, dateEnd: string): Promise<Set<string>> {
  const token = await getZohoToken();
  let page = 1;
  const ids = new Set<string>();
  while (true) {
    const url = withOrg(`${zohoBase()}/invoices?date_start=${dateStart}&date_end=${dateEnd}&page=${page}&per_page=200`);
    const res  = await fetch(url, { headers: zohoHeaders(token) });
    const data = await res.json();
    if (!data.invoices?.length) break;
    for (const inv of data.invoices) ids.add(inv.invoice_id);
    if (!data.page_context?.has_more_page) break;
    page++;
  }
  return ids;
}


// ── Razorpay ──────────────────────────────────────────────────
async function cancelPaymentLink(linkId: string) {
  try {
    const auth = btoa(`${env('RAZORPAY_KEY_ID')}:${env('RAZORPAY_KEY_SECRET')}`);
    await fetch(`https://api.razorpay.com/v1/payment_links/${linkId}/cancel`, {
      method: 'POST',
      headers: { Authorization: `Basic ${auth}` },
    });
  } catch (_e) {} // best effort
}

async function closeQrCode(qrCodeId: string) {
  try {
    const auth = btoa(`${env('RAZORPAY_KEY_ID')}:${env('RAZORPAY_KEY_SECRET')}`);
    await fetch(`https://api.razorpay.com/v1/payments/qr_codes/${qrCodeId}/close`, {
      method: 'POST',
      headers: { Authorization: `Basic ${auth}` },
    });
  } catch (_e) {} // best effort
}

async function createOrderPaymentLink(amountPaise: number, customerName: string, phone: string, salesOrderId: string): Promise<{ id: string; short_url: string } | null> {
  const auth = btoa(`${env('RAZORPAY_KEY_ID')}:${env('RAZORPAY_KEY_SECRET')}`);
  const res = await fetch('https://api.razorpay.com/v1/payment_links', {
    method: 'POST',
    headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      amount: amountPaise, currency: 'INR',
      description: `The Good Papaya — order ${salesOrderId}`,
      customer: { name: customerName, contact: `+91${phone.replace(/^\+91/, '')}` },
      notify: { sms: true, whatsapp: true, email: false },
      reminder_enable: false,
      notes: { sales_order_id: salesOrderId, source: 'ops-dashboard' },
    }),
  });
  const data = await res.json();
  if (!res.ok) { console.error('[sync] Payment link creation failed:', data?.error?.description); return null; }
  return { id: data.id, short_url: data.short_url };
}

// ── Orders reconciliation (Delivery panel / Order Overview surfaces) ──
// Separate from the invoice_line_items tracking above. orders.
// razorpay_link_id and orders.qr_code_id/qr_image_url are what the
// ops-dashboard's Delivery panel and Order Overview actually display —
// until now nothing kept those in sync with Zoho directly (only the
// Razorpay webhook did, and only for payments actually made through
// Razorpay; a payment recorded directly in Zoho, or a manual discount,
// left a stale, still-payable link/QR behind). Runs every 5 minutes
// alongside the invoice_line_items sync above, keyed by the same Zoho
// invoice's reference_number (== sales_order_id).
// Returns the order's payment link as it stands after reconciliation
// (null if none active, or not an ops-dashboard order at all) — the
// invoice_line_items rows below (what the customer-facing invoices site
// actually reads) mirror whatever's true on `orders` right now, so the
// "Pay Now" button there reflects a link created any way: auto-generated
// here, by generate-invoice, or manually from Order Overview.
async function reconcileOrderPayment(
  salesOrderId: string, customerName: string, phone: string | null,
  invoiceBalance: number, amountPaid: number,
): Promise<{ url: string | null; id: string | null }> {
  const order = await sbSelectOne('orders',
    `sales_order_id=eq.${encodeURIComponent(salesOrderId)}&select=razorpay_link_id,razorpay_url,qr_code_id,balance_due,payment_collected,delivery_status`
  );
  if (!order) return { url: null, id: null }; // not an ops-dashboard order (e.g. shop/website order) — nothing to reconcile

  const balanceUnchanged = order.balance_due != null &&
    Math.round(parseFloat(order.balance_due) * 100) === Math.round(invoiceBalance * 100);

  // Always keep the numbers themselves current, even when nothing else
  // changes — this is what covers a cash payment or manual discount
  // recorded only in Zoho, with no Razorpay payment to trigger the webhook.
  const updates: Record<string, unknown> = { amount_paid: amountPaid, balance_due: invoiceBalance };

  // Fallback for whatever the webhook might have missed (a payment
  // recorded directly in Zoho, a failed webhook delivery, etc.) — only
  // flips false→true, never re-stamps payment_collected_at on a cycle
  // where nothing actually changed.
  if (invoiceBalance <= 0 && !order.payment_collected) {
    updates.payment_collected = true;
    updates.payment_collected_method = 'online';
    updates.payment_collected_at = new Date().toISOString();
  }

  if (!balanceUnchanged) {
    if (order.qr_code_id)        { await closeQrCode(order.qr_code_id);       updates.qr_code_id = null;      updates.qr_image_url = null; updates.qr_created_at = null; }
    if (order.razorpay_link_id)  { await cancelPaymentLink(order.razorpay_link_id); updates.razorpay_link_id = null; updates.razorpay_url = null; }

    // TEMPORARILY DISABLED — Razorpay link regeneration turned off while
    // debugging sync-invoices/invoice_line_items. The close-above still
    // runs (clears a stale-amount link), this just stops a new one from
    // being created in its place. Re-enable by uncommenting below once the
    // sync issue is resolved. (Dynamic QR regeneration removed for good —
    // see dispatch-order for why — not just disabled here.)
    //
    // // Regenerating only ever makes sense for a live, still-OFD order from
    // // TODAY — closing a stale-amount link above is always correct
    // // regardless of date, but creating a fresh one for an order from a
    // // previous business day (or one that's already delivered/not yet
    // // dispatched) would just be spending real Razorpay API calls on an
    // // order nobody's actively delivering right now.
    // const canRegenerate = order.delivery_status === 'ofd' && salesOrderId.startsWith(todayIST());
    //
    // if (invoiceBalance > 0 && canRegenerate && order.razorpay_link_id && phone) {
    //   const link = await createOrderPaymentLink(Math.round(invoiceBalance * 100), customerName, phone, salesOrderId);
    //   if (link) { updates.razorpay_link_id = link.id; updates.razorpay_url = link.short_url; }
    // }
  }

  await sbUpdate('orders', salesOrderId, updates);

  // 'razorpay_url' in updates (even set to null, e.g. just-cancelled above)
  // means this cycle changed it — that's the authoritative post-update
  // value; otherwise nothing changed this cycle, so whatever was already
  // on the order stands.
  const finalUrl = 'razorpay_url' in updates ? (updates.razorpay_url as string | null) : (order.razorpay_url ?? null);
  const finalId  = 'razorpay_link_id' in updates ? (updates.razorpay_link_id as string | null) : (order.razorpay_link_id ?? null);
  return { url: finalUrl, id: finalId };
}

// Called when the Zoho invoice behind an order disappears (voided) — closes
// whatever was active on the order without recreating anything, since
// there's no invoice left to bill against.
async function closeOrderPaymentMechanisms(salesOrderId: string) {
  const order = await sbSelectOne('orders',
    `sales_order_id=eq.${encodeURIComponent(salesOrderId)}&select=qr_code_id,razorpay_link_id`
  );
  if (!order || (!order.qr_code_id && !order.razorpay_link_id)) return;

  const updates: Record<string, unknown> = {};
  if (order.qr_code_id)       { await closeQrCode(order.qr_code_id);       updates.qr_code_id = null; updates.qr_image_url = null; updates.qr_created_at = null; }
  if (order.razorpay_link_id) { await cancelPaymentLink(order.razorpay_link_id); updates.razorpay_link_id = null; updates.razorpay_url = null; }
  await sbUpdate('orders', salesOrderId, updates);
}

// ── Remove invoice from Supabase + cancel payment link ────────
async function removeInvoice(zohoInvoiceId: string, invoiceNumber: string, reason: string) {
  const row = await sbSelectOne('invoice_line_items',
    `zoho_invoice_id=eq.${zohoInvoiceId}&payment_link_id=not.is.null&select=payment_link_id`
  );
  if (row?.payment_link_id) await cancelPaymentLink(row.payment_link_id);
  await sbDeleteWhere('invoice_line_items', `zoho_invoice_id=eq.${encodeURIComponent(zohoInvoiceId)}`);
  console.log(`[sync] Removed ${invoiceNumber} (${reason})`);
}

// ── Customer sync ─────────────────────────────────────────────
// Best-effort end to end — this enriches the `customers` record and reads
// back whatever phone is already on file in `customer_phones`, never
// essential to the actual balance/payment reconciliation processInvoice
// goes on to do.
//
// Zoho's own spelling of a customer's name often isn't byte-identical to
// however it's spelled in `orders`/`customer_phones` (different spacing or
// casing — "espana m401" vs "espanam401") even though they're the same real
// customer. `customers.normalized_key` (migration 061) exists precisely to
// treat those as equivalent, so this resolves to whichever customer_name is
// ALREADY canonical for that normalized_key first, before doing anything
// else — both the customers upsert and the customer_phones lookup use that
// resolved name, not Zoho's raw one. Without this: the upsert would insert a
// new row whose customer_name doesn't match any existing one but whose
// normalized_key collides with an existing row's — unique_violation, not a
// graceful "already exists, do nothing" (ON CONFLICT here only targets
// customer_name, a different column) — and the phone lookup would search
// for a customer_phones row keyed by Zoho's spelling, never finding the one
// actually saved under the canonical spelling. Only a genuinely new
// customer (no existing normalized_key match at all) still gets inserted
// under Zoho's own spelling, same as before.
//
// Zoho contacts don't carry phone numbers in this org, so this never writes
// to customer_phones — only reads whatever's already there (saved via
// set-order-phone, create-order-payment-link, WhatsApp resolution, etc.).
async function resolveAndSyncCustomer(customerName: string): Promise<string | null> {
  const normalizedKey = customerName.toLowerCase().replace(/[^a-z0-9]/g, '');
  let canonicalName = customerName;
  try {
    const existing = await sbSelectOne('customers', `normalized_key=eq.${encodeURIComponent(normalizedKey)}&select=customer_name`);
    if (existing?.customer_name) {
      canonicalName = existing.customer_name;
    } else {
      await sbUpsert('customers', [{ customer_name: customerName }], 'customer_name');
    }
  } catch (e: any) {
    console.error(`[sync] customers resolve/upsert failed for "${customerName}" (continuing without it):`, e.message);
  }
  try {
    const row = await sbSelectOne('customer_phones', `customer_name=eq.${encodeURIComponent(canonicalName)}&select=phone_number`);
    return row?.phone_number ?? null;
  } catch (e: any) {
    console.error(`[sync] phone lookup failed for "${canonicalName}" (continuing without it):`, e.message);
    return null;
  }
}

// ── Process a single invoice ──────────────────────────────────
async function processInvoice(summary: any) {
  const detail = await fetchInvoiceDetail(summary.invoice_id);
  if (!detail) return;

  // Voided invoice → remove from Supabase, and close whatever payment
  // mechanism was active on the order (previously left dangling — the
  // invoice backing it is gone, so it should never be payable anymore).
  if (detail.status === 'void') {
    await removeInvoice(detail.invoice_id, detail.invoice_number, 'voided in Zoho');
    if (detail.reference_number) {
      try { await closeOrderPaymentMechanisms(detail.reference_number); }
      catch (e: any) { console.error(`[sync] Void cleanup failed for ${detail.reference_number}:`, e.message); }
    }
    return;
  }

  const customerName  = detail.customer_name;
  const phone: string | null = await resolveAndSyncCustomer(customerName);

  if (!phone) console.warn(`[sync] No phone for "${customerName}" — syncing without Razorpay link`);

  const invoiceDate   = detail.date;
  const invoiceNumber = detail.invoice_number;
  const zohoInvoiceId = detail.invoice_id;
  const invoiceTotal  = parseFloat(detail.total ?? '0');
  // balance = outstanding amount; fall back to total if not present
  const invoiceBalance = parseFloat(detail.balance ?? detail.total ?? '0');
  const amountPaid    = parseFloat(detail.payment_made ?? detail.total_payments_made ?? '0');

  const paymentStatus =
    detail.status === 'paid'           ? 'paid' :
    detail.status === 'partially_paid' ? 'partially_paid' : 'pending';

  // Best-effort, independent of the invoice_line_items sync below — a
  // failure here shouldn't stop that from completing. paymentLink stays
  // {url:null,id:null} for a non-ops-dashboard order (no reference_number
  // at all, e.g. a shop/website order) or if reconciliation itself throws —
  // invoice_line_items below just won't carry a link in that case, same as
  // today.
  let paymentLink: { url: string | null; id: string | null } = { url: null, id: null };
  if (detail.reference_number) {
    try {
      paymentLink = await reconcileOrderPayment(detail.reference_number, customerName, phone, invoiceBalance, amountPaid);
    } catch (e: any) {
      console.error(`[sync] Order reconcile failed for ${detail.reference_number}:`, e.message);
    }
  }

  // ── Upsert line items ─────────────────────────────────────────
  // Mirror of what's actually on the Zoho invoice, plus whatever payment
  // link is currently live on the order (from reconcileOrderPayment just
  // above) — payment_link/payment_link_id are what the customer-facing
  // invoices website's "Pay Now" button actually reads (get_invoices_by_
  // phone, migration 032), so this is the only place that column gets
  // written; it used to just sit unpopulated forever.
  const rows = (detail.line_items ?? []).map((li: any) => {
    const finalQty     = parseFloat(li.quantity);
    const requestedQty = li.custom_fields?.find((cf: any) => cf.api_name === 'cf_requested_quantity')?.value ?? finalQty;
    return {
      customer_name:      customerName,
      phone_number:       phone,
      invoice_date:       invoiceDate,
      invoice_number:     invoiceNumber,
      zoho_invoice_id:    zohoInvoiceId,
      item_name:          li.name ?? li.item_name,
      requested_quantity: parseFloat(requestedQty),
      final_quantity:     finalQty,
      item_price:         parseFloat(li.rate),
      invoice_total:      invoiceTotal,
      balance:            invoiceBalance,
      amount_paid:        amountPaid,
      payment_status:     paymentStatus,
      payment_link:       paymentLink.url,
      payment_link_id:    paymentLink.id,
      sales_order_id:     detail.reference_number || null,
      pdf_url:            `https://inventory.zoho.in/app#/invoices/${zohoInvoiceId}`,
    };
  });

  if (rows.length === 0) { console.warn(`[sync] No line items for ${invoiceNumber}`); return; }

  // Delete existing line items for this invoice then insert fresh set
  // (handles removed line items — upsert alone won't delete orphaned rows)
  await sbDeleteWhere('invoice_line_items', `zoho_invoice_id=eq.${encodeURIComponent(zohoInvoiceId)}`);
  await sbUpsert('invoice_line_items', rows, 'zoho_invoice_id,item_name');
  console.log(`[sync] Upserted ${rows.length} row(s) for ${invoiceNumber} (${paymentStatus}, balance ₹${invoiceBalance})`);
}

// ── Today's deletion detection ────────────────────────────────
// Compares today's Zoho invoice IDs with what's in Supabase for today.
// Takes zohoIds as a param instead of re-fetching — syncInvoices() already
// pulled today's full invoice list a moment ago via fetchModifiedInvoices;
// re-listing the same day again here was a second full Zoho call every
// single run for no reason.
async function reconcileTodayDeletions(zohoIds: Set<string>) {
  const today = todayIST();

  const sbRows = await sbSelectMany('invoice_line_items',
    `invoice_date=eq.${today}&select=zoho_invoice_id,invoice_number`
  );
  const sbInvoices = new Map<string, string>();
  for (const r of sbRows) sbInvoices.set(r.zoho_invoice_id, r.invoice_number);

  for (const [id, number] of sbInvoices) {
    if (!zohoIds.has(id)) {
      await removeInvoice(id, number, 'deleted from Zoho today');
    }
  }
}

// ── 5-minute sync job ─────────────────────────────────────────
// fetchModifiedInvoices always returns EVERY invoice dated today (Zoho
// Inventory's list endpoint has no real "changed since X" filter — see its
// own comment), so without this check every 3-minute cycle was calling
// fetchInvoiceDetail (a Zoho API call) for every single one of today's
// invoices, all over again, all day — the exact thing that was exhausting
// the Inventory API's daily rate limit within a couple hours. Zoho's list
// response already includes balance/status per invoice at no extra cost;
// skip the expensive per-invoice detail call (and the resulting
// invoice_line_items rewrite) entirely for any
// invoice whose balance and status already match what's on file — nothing
// about it could have changed in a way this sync cares about. Always
// processes an invoice Supabase hasn't seen yet at all (first time either
// today or ever), so nothing new is ever silently skipped.
type SyncedState = { balance: number; status: string; salesOrderId: string | null; paymentLinkId: string | null };

async function fetchAlreadySyncedState(today: string): Promise<Map<string, SyncedState>> {
  const rows = await sbSelectMany('invoice_line_items',
    `invoice_date=eq.${today}&select=zoho_invoice_id,balance,payment_status,sales_order_id,payment_link_id`
  );
  const map = new Map<string, SyncedState>();
  for (const r of rows) if (!map.has(r.zoho_invoice_id)) map.set(r.zoho_invoice_id, {
    balance: parseFloat(r.balance) || 0, status: r.payment_status,
    salesOrderId: r.sales_order_id || null, paymentLinkId: r.payment_link_id || null,
  });
  // Diagnostic: if this comes back 0 on a day that clearly has synced
  // invoices, the skip check below is about to do nothing all run — either
  // the sbSelectMany call above just logged its own error, or `today`
  // doesn't match what's actually stored in invoice_date.
  console.log(`[sync] Already-synced state: ${map.size} invoice(s) on file for ${today}`);
  return map;
}

// A payment link changing (created/regenerated/cancelled from Order
// Overview or mark-delivered's auto-link) never touches the Zoho invoice
// itself — no balance/status change — so invoiceUnchanged below has no way
// to see it, and an invoice sitting "unchanged" would otherwise never get
// its payment_link/_id refreshed until something else about it changes.
// Runs only against invoices this cycle already decided to skip (Zoho
// calls unaffected) — purely Supabase reads/writes, one order lookup per
// skipped invoice that actually has a sales_order_id on file.
async function syncStalePaymentLinks(skipped: any[], alreadySynced: Map<string, SyncedState>) {
  for (const summary of skipped) {
    const existing = alreadySynced.get(summary.invoice_id);
    if (!existing?.salesOrderId) continue;
    const order = await sbSelectOne('orders',
      `sales_order_id=eq.${encodeURIComponent(existing.salesOrderId)}&select=razorpay_link_id,razorpay_url`
    );
    if (!order) continue;
    const currentLinkId = order.razorpay_link_id || null;
    if (currentLinkId === existing.paymentLinkId) continue; // nothing changed
    try {
      await sbPatchWhere('invoice_line_items', `zoho_invoice_id=eq.${encodeURIComponent(summary.invoice_id)}`, {
        payment_link: order.razorpay_url || null, payment_link_id: currentLinkId,
      });
      console.log(`[sync] Payment link refreshed for invoice ${summary.invoice_id} (order ${existing.salesOrderId})`);
    } catch (e: any) {
      console.error(`[sync] Payment link refresh failed for ${summary.invoice_id}:`, e.message);
    }
  }
}

let loggedMissingSummaryFields = false;

function invoiceUnchanged(summary: any, existing: SyncedState | undefined): boolean {
  if (!existing) return false; // never synced (today) — always process
  // Missing fields on the list summary (shouldn't happen, but Zoho's exact
  // list-response shape isn't something this sandbox can verify live) —
  // fail open to "process it" rather than risk silently skipping a real
  // change we can't actually see. Logged once per run (not once per
  // invoice) so a systematic shape mismatch — which would silently disable
  // this skip check for every invoice, every run — actually shows up in
  // the logs instead of just looking like "lots of things changed".
  if (summary.balance === undefined || summary.status === undefined) {
    if (!loggedMissingSummaryFields) {
      loggedMissingSummaryFields = true;
      console.error(`[sync] Zoho list summary missing balance/status — got keys: ${Object.keys(summary).join(',')}`);
    }
    return false;
  }
  const summaryBalance = Math.round((parseFloat(summary.balance) || 0) * 100);
  const existingBalance = Math.round(existing.balance * 100);
  const summaryStatus =
    summary.status === 'paid' ? 'paid' :
    summary.status === 'partially_paid' ? 'partially_paid' : 'pending';
  return summaryBalance === existingBalance && summaryStatus === existing.status;
}

async function syncInvoices() {
  loggedMissingSummaryFields = false;
  const today = todayIST();

  console.log(`[sync] Fetching today's (${today}) invoices from Zoho`);
  const summaries = await fetchModifiedInvoices(today, today);
  const alreadySynced = await fetchAlreadySyncedState(today);
  const toProcess = summaries.filter(s => !invoiceUnchanged(s, alreadySynced.get(s.invoice_id)));
  const skipped   = summaries.filter(s => invoiceUnchanged(s, alreadySynced.get(s.invoice_id)));
  console.log(`[sync] ${summaries.length} invoice(s) today, ${toProcess.length} actually changed since last sync`);

  for (const summary of toProcess) {
    try { await processInvoice(summary); }
    catch (e: any) { console.error(`[sync] Error on ${summary.invoice_id}:`, e.message); }
  }

  // Zoho-side unchanged doesn't mean payment-link-unchanged — see
  // syncStalePaymentLinks' own comment. Supabase-only, no Zoho calls.
  try { await syncStalePaymentLinks(skipped, alreadySynced); }
  catch (e: any) { console.error(`[sync] Stale payment link sync error:`, e.message); }

  // Also check for deletions in today's invoices — reuses the list we just
  // fetched above instead of asking Zoho for the same day all over again.
  try { await reconcileTodayDeletions(new Set(summaries.map((s: any) => s.invoice_id))); }
  catch (e: any) { console.error(`[sync] Today reconcile error:`, e.message); }

  // QR refresh sweep moved to its own mode=qr-sweep cron (see Deno.serve
  // below) — it's Razorpay-only, no Zoho calls, so it runs on its own tight
  // interval instead of being stretched out to whatever this sync's Zoho
  // API budget allows.

  console.log('[sync] Done.');
}

// ── Daily reconciliation (D-1 and earlier, runs at noon) ──────
// sinceOverride: optional one-off wider start date (e.g. ?mode=reconcile&
// since=2026-10-27), for manually pulling a real Zoho status for a backlog
// of older invoices in one shot — e.g. ones paid directly in Zoho that
// never had a Razorpay event to trigger razorpay-webhook, and fell outside
// the normal 7-day window below.
// untilOverride: optional end date (?until=2026-10-30), to bound a manual
// run to a small window instead of always running up to yesterday — a wide
// since..yesterday run processes every changed invoice across the whole
// range in one go with no batching, so a large backlog (lots of invoices
// that actually differ from Zoho) can run long enough to risk the function
// timing out partway through, silently leaving everything after that point
// unprocessed. Scoping to a few days at a time keeps each run small and
// fast, and can just be repeated across the full backlog in slices.
// The scheduled cron passes neither, so its regular day-to-day behavior
// (always exactly D-7..D-1) is unchanged.
async function reconcileOldInvoices(sinceOverride?: string, untilOverride?: string, force = false) {
  const today     = todayIST();
  const since7    = sinceOverride || new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().substring(0, 10);
  // yesterday (D-1), unless a narrower end date was given for a manual run
  const yesterday = untilOverride || new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().substring(0, 10);

  console.log(`[reconcile] Checking ${since7} to ${yesterday}`);

  // 1. Fetch all Zoho invoice IDs from last 7 days (excluding today)
  const zohoIds = await fetchZohoInvoiceIds(since7, yesterday);
  console.log(`[reconcile] ${zohoIds.size} active Zoho invoice(s) found`);

  // 2. Fetch all Supabase invoice IDs for same period (excluding today)
  const sbRows = await sbSelectMany('invoice_line_items',
    `invoice_date=lt.${today}&invoice_date=gte.${since7}&select=zoho_invoice_id,invoice_number`
  );
  const sbInvoices = new Map<string, string>();
  for (const r of sbRows) sbInvoices.set(r.zoho_invoice_id, r.invoice_number);

  // 3. Delete orphaned Supabase entries (invoices no longer in Zoho)
  for (const [id, number] of sbInvoices) {
    if (!zohoIds.has(id)) {
      try { await removeInvoice(id, number, 'not found in Zoho (reconcile)'); }
      catch (e: any) { console.error(`[reconcile] Remove error for ${number}:`, e.message); }
    }
  }

  // 4. Process changed invoices for D-1 through D-7.
  // fetchModifiedInvoices used to ignore whatever range was passed to it
  // and always fetch only today's invoices internally — meaning this step
  // silently never found anything to process at all (filtering "today"
  // results down to "date < today" is always empty). Fixed to actually
  // query the D-7..D-1 range. That fix alone would mean EVERY invoice in
  // the last 7 days gets a full detail+contact refetch every single day
  // this runs, unconditionally — the same kind of unbounded fan-out that
  // caused the original rate-limit incident, just on a weekly-volume scale
  // instead of daily. So this now applies the same already-synced skip
  // check syncInvoices uses, scoped to this date range, rather than
  // reprocessing everything every time.
  const oldSummaries = await fetchModifiedInvoices(since7, yesterday);
  const oldAlreadySynced = await sbSelectMany('invoice_line_items',
    `invoice_date=gte.${since7}&invoice_date=lt.${today}&select=zoho_invoice_id,balance,payment_status`
  ).then(rows => {
    const map = new Map<string, { balance: number; status: string }>();
    for (const r of rows) if (!map.has(r.zoho_invoice_id)) map.set(r.zoho_invoice_id, { balance: parseFloat(r.balance) || 0, status: r.payment_status });
    return map;
  });
  // force=true bypasses the unchanged-skip entirely — balance/status
  // matching doesn't mean phone_number does too (that's resolved fresh via
  // customer_phones on every processInvoice call, independent of whatever
  // changed on the Zoho side), so a "the phone number needs refreshing on
  // invoices already on file" request needs every invoice in range
  // actually reprocessed, not just the ones that look changed.
  const oldModified = force ? oldSummaries : oldSummaries.filter(s => !invoiceUnchanged(s, oldAlreadySynced.get(s.invoice_id) as SyncedState | undefined));
  console.log(`[reconcile] ${oldSummaries.length} invoice(s) dated ${since7} to ${yesterday}, ${oldModified.length} ${force ? '(forced)' : 'actually changed'}`);

  for (const summary of oldModified) {
    try { await processInvoice(summary); }
    catch (e: any) { console.error(`[reconcile] Error on ${summary.invoice_id}:`, e.message); }
  }

  console.log('[reconcile] Done.');
}

// Finds every Zoho invoice in a date range that has NO row at all yet in
// invoice_line_items, and processes only those — anything already present
// locally is never touched, whatever its balance/status/payment_status
// currently says (including a manual patch that doesn't yet match Zoho).
// This is the actually-safe version of "pull in anything missing without
// resetting payment status" — unlike mode=reconcile (even with force),
// which reprocesses every invoice in range and so can revert a local-only
// fix back to whatever Zoho still says.
async function backfillMissing(dateStart: string, dateEnd: string) {
  const zohoIds = await fetchZohoInvoiceIds(dateStart, dateEnd);
  const sbRows = await sbSelectMany('invoice_line_items',
    `invoice_date=gte.${dateStart}&invoice_date=lte.${dateEnd}&select=zoho_invoice_id`
  );
  const existingIds = new Set(sbRows.map(r => r.zoho_invoice_id as string));
  const missingIds = [...zohoIds].filter(id => !existingIds.has(id));

  console.log(`[backfill-missing] ${zohoIds.size} Zoho invoice(s) in range, ${existingIds.size} already on file, ${missingIds.length} missing`);
  for (const id of missingIds) {
    try { await processInvoice({ invoice_id: id }); }
    catch (e: any) { console.error(`[backfill-missing] Error on ${id}:`, e.message); }
  }
  console.log('[backfill-missing] Done.');
  return { zohoCount: zohoIds.size, existingCount: existingIds.size, missingIds };
}

// Processes ONLY the exact Zoho invoice IDs given — no date-range scan, no
// orphan-deletion sweep, nothing else touched. For the one-off "these two
// specific old invoices need to be in invoice_line_items" case, where
// mode=reconcile's whole-window sweep (including its voided-invoice
// cleanup) would be a much bigger blast radius than actually wanted.
async function backfillByIds(ids: string[]) {
  console.log(`[backfill] Processing ${ids.length} explicit invoice ID(s): ${ids.join(', ')}`);
  const results: any[] = [];
  for (const id of ids) {
    try { await processInvoice({ invoice_id: id }); results.push({ id, outcome: 'ok' }); }
    catch (e: any) { console.error(`[backfill] Error on ${id}:`, e.message); results.push({ id, outcome: 'error', error: e.message }); }
  }
  console.log('[backfill] Done.');
  return results;
}

// Same scoped, nothing-else-touched behavior as backfillByIds, just
// resolving each human-readable invoice number to its Zoho ID first —
// no orders row, no date range, needed from the caller at all.
async function backfillByNumbers(numbers: string[]) {
  console.log(`[backfill] Resolving ${numbers.length} invoice number(s): ${numbers.join(', ')}`);
  const results: any[] = [];
  for (const number of numbers) {
    try {
      const id = await fetchInvoiceIdByNumber(number);
      if (!id) { results.push({ number, outcome: 'not_found_in_zoho' }); continue; }
      await processInvoice({ invoice_id: id });
      results.push({ number, zoho_invoice_id: id, outcome: 'ok' });
    } catch (e: any) {
      console.error(`[backfill] Error on ${number}:`, e.message);
      results.push({ number, outcome: 'error', error: e.message });
    }
  }
  console.log('[backfill] Done.');
  return results;
}

// Read-only — lists every Zoho invoice in a date range for one customer
// (substring match against Zoho's own customer_name), straight from Zoho,
// not from whatever's (or isn't) already synced locally. Never writes
// anything; for answering "which of this customer's invoices exist in
// Zoho at all in this window" before deciding what (if anything) needs
// backfill-ids.
async function listInvoicesForCustomer(customerSubstring: string, dateStart: string, dateEnd: string) {
  const all = await fetchModifiedInvoices(dateStart, dateEnd);
  const needle = customerSubstring.toLowerCase();
  return all
    .filter(inv => (inv.customer_name || '').toLowerCase().includes(needle))
    .map(inv => ({
      invoice_number: inv.invoice_number, invoice_id: inv.invoice_id,
      date: inv.date, status: inv.status, balance: inv.balance, total: inv.total,
    }));
}

// ── Edge Function handler ─────────────────────────────────────
Deno.serve(async (req) => {
  try {
    const mode = new URL(req.url).searchParams.get('mode') ?? 'sync';
    if (mode === 'list-by-customer') {
      const params = new URL(req.url).searchParams;
      const customer = params.get('customer') ?? '';
      const since = params.get('since') ?? '';
      const until = params.get('until') ?? todayIST();
      if (!customer || !since) throw new Error('mode=list-by-customer needs ?customer=<name>&since=YYYY-MM-DD[&until=YYYY-MM-DD]');
      const invoices = await listInvoicesForCustomer(customer, since, until);
      return new Response(JSON.stringify({ ok: true, mode, count: invoices.length, invoices }), { headers: { 'Content-Type': 'application/json' } });
    } else if (mode === 'backfill-ids') {
      const ids = (new URL(req.url).searchParams.get('ids') ?? '').split(',').map(s => s.trim()).filter(Boolean);
      if (!ids.length) throw new Error('mode=backfill-ids needs ?ids=<zoho_invoice_id>[,<zoho_invoice_id>...]');
      const results = await backfillByIds(ids);
      return new Response(JSON.stringify({ ok: true, mode, results }), { headers: { 'Content-Type': 'application/json' } });
    } else if (mode === 'backfill-numbers') {
      const numbers = (new URL(req.url).searchParams.get('numbers') ?? '').split(',').map(s => s.trim()).filter(Boolean);
      if (!numbers.length) throw new Error('mode=backfill-numbers needs ?numbers=<INV-XXXXXX>[,<INV-XXXXXX>...]');
      const results = await backfillByNumbers(numbers);
      return new Response(JSON.stringify({ ok: true, mode, results }), { headers: { 'Content-Type': 'application/json' } });
    } else if (mode === 'backfill-missing') {
      const params = new URL(req.url).searchParams;
      const since = params.get('since') ?? '';
      const until = params.get('until') ?? todayIST();
      if (!since) throw new Error('mode=backfill-missing needs ?since=YYYY-MM-DD[&until=YYYY-MM-DD]');
      const result = await backfillMissing(since, until);
      return new Response(JSON.stringify({ ok: true, mode, ...result }), { headers: { 'Content-Type': 'application/json' } });
    } else if (mode === 'reconcile') {
      const params = new URL(req.url).searchParams;
      const since = params.get('since') ?? undefined;
      const until = params.get('until') ?? undefined;
      const force = params.get('force') === 'true';
      await reconcileOldInvoices(since, until, force);
    } else if (mode === 'qr-sweep') {
      // Dynamic QR removed entirely (see dispatch-order) — nothing left to
      // sweep. Kept as a recognized, harmless no-op mode rather than an
      // error, since its pg_cron schedule still calls this on its old
      // interval until that schedule is removed too.
    } else {
      await syncInvoices();
    }
    return new Response(JSON.stringify({ ok: true, mode }), { headers: { 'Content-Type': 'application/json' } });
  } catch (e: any) {
    console.error('[sync] Fatal:', e.message);
    return new Response(JSON.stringify({ ok: false, error: e.message }), { status: 500, headers: { 'Content-Type': 'application/json' } });
  }
});

// ── pg_cron schedules ──────────────────────────────────────────
// See supabase/migrations/100_sync_invoices_hourly_cron.sql — hourly, not
// every 3-5 min (that cadence hit Zoho's rate limit). Do not re-schedule a
// tighter interval here without updating that migration to match.
//
// Daily noon reconciliation:
// select cron.schedule('reconcile-invoices-daily-noon', '0 6 * * *', $$
//   select net.http_post(
//     url := 'https://fykqprogzqcfzrgwlrem.supabase.co/functions/v1/sync-invoices?mode=reconcile',
//     headers := '{"Authorization": "Bearer YOUR_ANON_KEY"}'::jsonb
//   );
// $$);
// Note: cron runs in UTC. 0 6 * * * = 11:30 AM IST
