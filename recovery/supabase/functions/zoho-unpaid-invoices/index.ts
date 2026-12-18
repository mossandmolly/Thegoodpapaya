// zoho-unpaid-invoices — READ-ONLY. Lists unpaid invoices from Zoho and returns
// counts and totals. Writes nothing to Zoho. Auth: x-internal-secret (same
// secret as mark-order-paid) or a signed-in user's JWT.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

function env(k: string) { const v = Deno.env.get(k); if (!v) throw new Error(`Missing env: ${k}`); return v; }

async function requireAuth(req: Request) {
  const internal = (req.headers.get('x-internal-secret') || '').trim();
  if (internal) {
    const admin = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'));
    const { data, error } = await admin.rpc('check_mark_order_paid_secret', { p_secret: internal });
    if (error || data !== true) throw new Error('Not authenticated');
    return;
  }
  const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim();
  const res = await fetch(`${env('SUPABASE_URL')}/auth/v1/user`, { headers: { Authorization: `Bearer ${jwt}`, apikey: env('SUPABASE_SERVICE_ROLE_KEY') } });
  if (!res.ok) throw new Error('Not authenticated');
}

async function getZohoToken(supabase: any): Promise<string> {
  const { data: row } = await supabase.from('zoho_token_cache').select('access_token,expires_at,refresh_token').eq('id', 1).maybeSingle();
  if (row && new Date(row.expires_at).getTime() > Date.now() + 60_000) return row.access_token;
  const res = await fetch('https://accounts.zoho.in/oauth/v2/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'refresh_token', client_id: env('ZOHO_CLIENT_ID'), client_secret: env('ZOHO_CLIENT_SECRET'), refresh_token: row?.refresh_token || env('ZOHO_REFRESH_TOKEN') }),
  });
  const data = await res.json();
  if (!data.access_token) throw new Error(`Zoho OAuth failed: ${JSON.stringify(data)}`);
  const exp = Date.now() + (data.expires_in ?? 3600) * 1000;
  await supabase.from('zoho_token_cache').upsert({ id: 1, access_token: data.access_token, expires_at: new Date(exp).toISOString(), ...(data.refresh_token ? { refresh_token: data.refresh_token } : {}) });
  return data.access_token;
}

Deno.serve(async (req) => {
  try {
    await requireAuth(req);
    let body: any = {}; try { body = await req.json(); } catch {}
    const filter = body.filter_by || 'Status.Unpaid';
    const supabase = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'));
    const token = await getZohoToken(supabase);
    const orgId = env('ZOHO_ORGANIZATION_ID');
    const base = Deno.env.get('ZOHO_BASE_URL') ?? 'https://www.zohoapis.in/inventory/v1';
    const all: any[] = [];
    let page = 1, more = true;
    while (more && page <= 80) {
      const url = `${base}/invoices?organization_id=${orgId}&filter_by=${encodeURIComponent(filter)}&per_page=200&page=${page}`;
      const res = await fetch(url, { headers: { Authorization: `Zoho-oauthtoken ${token}` } });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message || `Zoho list failed (${res.status})`);
      for (const i of data.invoices || []) all.push(i);
      more = !!data.page_context?.has_more_page;
      page++;
    }
    const byStatus: Record<string, { n: number; balance: number }> = {};
    const byMonth: Record<string, { n: number; balance: number }> = {};
    let total = 0;
    for (const i of all) {
      const b = parseFloat(i.balance ?? '0');
      total += b;
      const s = i.status || 'unknown';
      byStatus[s] = byStatus[s] || { n: 0, balance: 0 }; byStatus[s].n++; byStatus[s].balance += b;
      const m = String(i.date || '').slice(0, 7);
      byMonth[m] = byMonth[m] || { n: 0, balance: 0 }; byMonth[m].n++; byMonth[m].balance += b;
    }
    const round = (o: any) => { for (const k in o) o[k].balance = Math.round(o[k].balance); return o; };
    return new Response(JSON.stringify({
      filter, count: all.length, balance_total: Math.round(total), pages: page - 1, truncated: more,
      by_status: round(byStatus), by_month: round(byMonth),
      invoices: body.include_list ? all.map((i) => ({ id: i.invoice_id, number: i.invoice_number, customer: i.customer_name, date: i.date, total: i.total, balance: i.balance, status: i.status })) : undefined,
    }), { headers: { 'Content-Type': 'application/json' } });
  } catch (e: any) {
    return new Response(JSON.stringify({ error: e.message }), { status: 400, headers: { 'Content-Type': 'application/json' } });
  }
});
