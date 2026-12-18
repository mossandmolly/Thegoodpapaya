// Supabase Edge Function: push-item-prices
// Changes the selling rate of named items in Zoho Inventory, then the
// matching catalog.unit_price, and writes one public.price_change_log row
// per item. Zoho stays the source of truth, so the catalog only changes
// after Zoho has accepted the new rate (the next sync-catalog run would
// otherwise put the old Zoho rate back).
//
// POST { changes: [{ item_name, new_price, expected_old_price }], batch_id, dry_run }
//  - expected_old_price guards against pushing over a price that changed
//    since the from/to list was shown: if Zoho's current rate differs, the
//    item is skipped and nothing is written for it.
//  - dry_run: true only reads (catalog + Zoho GET) and returns what would change.
//
// Auth (the function body does its own, so verify_jwt is off):
//  - x-price-push-secret, checked in the database by
//    public.check_price_push_secret (secret kept in private.app_secrets,
//    never in code or pages), or
//  - a logged-in user's session JWT, checked against /auth/v1/user.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

function env(key: string) {
  const v = Deno.env.get(key);
  if (!v) throw new Error(`Missing env: ${key}`);
  return v;
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-price-push-secret, apikey',
};

type Sb = ReturnType<typeof createClient>;

async function requireAuth(req: Request, supabase: Sb): Promise<void> {
  const secret = req.headers.get('x-price-push-secret');
  if (secret) {
    const { data, error } = await supabase.rpc('check_price_push_secret', { p_secret: secret });
    if (error || data !== true) throw new Error('Not authorized');
    return;
  }
  const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim();
  if (!jwt) throw new Error('Not authenticated');
  const res = await fetch(`${env('SUPABASE_URL')}/auth/v1/user`, {
    headers: { Authorization: `Bearer ${jwt}`, apikey: env('SUPABASE_SERVICE_ROLE_KEY') },
  });
  if (!res.ok) throw new Error('Not authenticated');
  const u = await res.json();
  if (!u?.id) throw new Error('Not authenticated');
}

let cachedToken = '';
let tokenExpiry = 0;

// Same token handling as sync-catalog: shared zoho_token_cache row, and any
// rotated refresh_token is persisted.
async function zohoToken(supabase: Sb): Promise<string> {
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
      grant_type: 'refresh_token',
      client_id: env('ZOHO_CLIENT_ID'),
      client_secret: env('ZOHO_CLIENT_SECRET'),
      refresh_token: row?.refresh_token || env('ZOHO_REFRESH_TOKEN'),
    }),
  });
  const d = await res.json();
  if (!d.access_token) throw new Error(`Zoho OAuth failed: ${d.error ?? 'no access_token'}`);
  cachedToken = d.access_token;
  tokenExpiry = Date.now() + (d.expires_in ?? 3600) * 1000;
  const { error: cacheErr } = await supabase.from('zoho_token_cache').upsert({
    id: 1, access_token: cachedToken, expires_at: new Date(tokenExpiry).toISOString(),
    ...(d.refresh_token ? { refresh_token: d.refresh_token } : {}),
  });
  if (cacheErr) console.error('zoho_token_cache upsert failed:', cacheErr.message);
  return cachedToken;
}

function zohoBase(): string {
  return Deno.env.get('ZOHO_BASE_URL') ?? 'https://www.zohoapis.in/inventory/v1';
}

async function getOrgId(token: string): Promise<string> {
  const envOrgId = (Deno.env.get('ZOHO_ORGANIZATION_ID') || Deno.env.get('ZOHO_ORG_ID'))?.trim();
  if (envOrgId) return envOrgId;
  const res = await fetch(`${zohoBase()}/organizations`, { headers: { Authorization: `Zoho-oauthtoken ${token}` } });
  const d = await res.json();
  const org = d.organizations?.[0];
  if (!org) throw new Error('No Zoho organizations found');
  return org.organization_id;
}

async function getZohoItem(token: string, orgId: string, id: string) {
  const res = await fetch(`${zohoBase()}/items/${id}?organization_id=${orgId}`, {
    headers: { Authorization: `Zoho-oauthtoken ${token}` },
  });
  const d = await res.json();
  if (d.code !== 0 || !d.item) throw new Error(`Zoho read failed: ${d.message ?? res.status}`);
  return d.item;
}

async function setZohoRate(token: string, orgId: string, id: string, rate: number) {
  const url = `${zohoBase()}/items/${id}?organization_id=${orgId}`;
  let res = await fetch(url, {
    method: 'PUT',
    headers: { Authorization: `Zoho-oauthtoken ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ rate }),
  });
  let d = await res.json().catch(() => ({}));
  if (d.code !== 0) {
    // Older Zoho endpoints want the body as a JSONString form field.
    res = await fetch(url, {
      method: 'PUT',
      headers: { Authorization: `Zoho-oauthtoken ${token}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ JSONString: JSON.stringify({ rate }) }),
    });
    d = await res.json().catch(() => ({}));
  }
  if (d.code !== 0) throw new Error(`Zoho update failed: ${d.message ?? res.status}`);
  return d.item;
}

const num = (v: unknown) => (v === null || v === undefined || v === '' ? NaN : Number(v));

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

  try {
    const supabase = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'));
    await requireAuth(req, supabase);

    const body = await req.json().catch(() => ({}));
    const changes: any[] = Array.isArray(body.changes) ? body.changes : [];
    const dryRun = body.dry_run !== false; // safe default: read only unless dry_run is explicitly false
    const batchId = String(body.batch_id || new Date().toISOString());
    if (!changes.length) return json({ error: 'No changes given' }, 400);
    if (changes.length > 50) return json({ error: 'At most 50 changes per call' }, 400);

    const token = await zohoToken(supabase);
    const orgId = await getOrgId(token);
    const results: any[] = [];

    for (const c of changes) {
      const itemName = String(c.item_name || '').trim();
      const newPrice = num(c.new_price);
      const expected = num(c.expected_old_price);
      const r: any = { item_name: itemName, new_price: newPrice, expected_old_price: expected };
      results.push(r);

      if (!itemName || !(newPrice > 0) || newPrice > 100000) { r.status = 'skipped'; r.reason = 'bad item or price'; continue; }

      const { data: cat, error: catErr } = await supabase.from('catalog')
        .select('id,item_name,unit_price,unit,zoho_item_id').eq('item_name', itemName).maybeSingle();
      if (catErr || !cat) { r.status = 'skipped'; r.reason = 'not in catalog'; continue; }
      r.catalog_price = Number(cat.unit_price);
      r.unit = cat.unit;
      if (!cat.zoho_item_id) { r.status = 'skipped'; r.reason = 'no Zoho item linked'; continue; }
      r.zoho_item_id = cat.zoho_item_id;

      let zItem: any;
      try { zItem = await getZohoItem(token, orgId, cat.zoho_item_id); }
      catch (e: any) { r.status = 'skipped'; r.reason = e.message; continue; }
      r.zoho_price = Number(zItem.rate);
      r.zoho_name = zItem.name;

      if (!Number.isNaN(expected) && Math.abs(r.zoho_price - expected) > 0.001) {
        r.status = 'skipped'; r.reason = `Zoho price is now ${r.zoho_price}, not ${expected}`; continue;
      }
      if (Math.abs(r.zoho_price - newPrice) < 0.001) { r.status = 'unchanged'; continue; }
      if (dryRun) { r.status = 'would_change'; continue; }

      let zohoStatus = 'failed', catalogStatus = 'not_tried', error: string | null = null;
      try {
        const updated = await setZohoRate(token, orgId, cat.zoho_item_id, newPrice);
        zohoStatus = 'updated';
        r.zoho_price_after = Number(updated?.rate ?? newPrice);
        const { error: upErr } = await supabase.from('catalog')
          .update({ unit_price: newPrice, synced_at: new Date().toISOString() }).eq('id', cat.id);
        catalogStatus = upErr ? 'failed' : 'updated';
        if (upErr) error = `catalog: ${upErr.message}`;
      } catch (e: any) {
        error = e.message;
      }
      r.status = zohoStatus === 'updated' && catalogStatus === 'updated' ? 'pushed' : 'failed';
      r.zoho_status = zohoStatus; r.catalog_status = catalogStatus; if (error) r.error = error;

      const { error: logErr } = await supabase.from('price_change_log').insert({
        batch_id: batchId, item_name: itemName, zoho_item_id: cat.zoho_item_id,
        old_price: r.zoho_price, new_price: newPrice,
        zoho_status: zohoStatus, catalog_status: catalogStatus, error,
      });
      if (logErr) r.log_error = logErr.message;
    }

    return json({ batch_id: batchId, dry_run: dryRun, results });
  } catch (err: any) {
    return json({ error: err.message }, 400);
  }
});
