// zoho-delete-invoices — deletes Zoho invoices given as {items:[{id, number}]}.
// Safety: re-reads each invoice and deletes only if its number matches and nothing is paid
// (balance == total, no payments). Auth: x-internal-secret or user JWT.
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
  const res = await fetch('https://accounts.zoho.in/oauth/v2/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'refresh_token', client_id: env('ZOHO_CLIENT_ID'), client_secret: env('ZOHO_CLIENT_SECRET'), refresh_token: row?.refresh_token || env('ZOHO_REFRESH_TOKEN') }) });
  const data = await res.json();
  if (!data.access_token) throw new Error(`Zoho OAuth failed: ${JSON.stringify(data)}`);
  const exp = Date.now() + (data.expires_in ?? 3600) * 1000;
  await supabase.from('zoho_token_cache').upsert({ id: 1, access_token: data.access_token, expires_at: new Date(exp).toISOString(), ...(data.refresh_token ? { refresh_token: data.refresh_token } : {}) });
  return data.access_token;
}
Deno.serve(async (req) => {
  try {
    await requireAuth(req);
    const body = await req.json();
    const items: { id: string; number: string }[] = body.items || [];
    const commit = body.commit === true;
    const supabase = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'));
    const token = await getZohoToken(supabase);
    const orgId = env('ZOHO_ORGANIZATION_ID');
    const base = Deno.env.get('ZOHO_BASE_URL') ?? 'https://www.zohoapis.in/inventory/v1';
    const h = { Authorization: `Zoho-oauthtoken ${token}` };
    const results: any[] = [];
    for (const it of items) {
      const g = await fetch(`${base}/invoices/${it.id}?organization_id=${orgId}`, { headers: h });
      const gd = await g.json();
      const inv = gd.invoice;
      if (!g.ok || !inv) { results.push({ ...it, result: 'not_found', msg: gd?.message }); continue; }
      const paid = parseFloat(inv.total) - parseFloat(inv.balance);
      if (inv.invoice_number !== it.number) { results.push({ ...it, result: 'number_mismatch', found: inv.invoice_number }); continue; }
      if (paid > 0.001 || (inv.payments || []).length > 0 || inv.status === 'paid') { results.push({ ...it, result: 'skipped_paid', status: inv.status }); continue; }
      if (!commit) { results.push({ ...it, result: 'would_delete', total: inv.total, status: inv.status, customer: inv.customer_name, date: inv.date }); continue; }
      const d = await fetch(`${base}/invoices/${it.id}?organization_id=${orgId}`, { method: 'DELETE', headers: h });
      const dd = await d.json();
      results.push({ ...it, result: d.ok && dd.code === 0 ? 'deleted' : 'delete_failed', msg: dd?.message });
    }
    return new Response(JSON.stringify({ commit, results }), { headers: { 'Content-Type': 'application/json' } });
  } catch (e: any) {
    return new Response(JSON.stringify({ error: e.message }), { status: 400, headers: { 'Content-Type': 'application/json' } });
  }
});
