// accounts-invoice-dates — invoice dates for the accounts panel's "Payments recorded" tab.
// POST { pin | key, numbers: ["INV-044123", ...] } → { dates: { "INV-044123": "2026-12-17", ... } }
// Same PIN / owner key as accounts-recon (recon_settings). Read only.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, apikey',
};
const json = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const body = await req.json().catch(() => ({}));
    const s = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: st, error: se } = await s.from('recon_settings').select('owner_key,panel_pin').eq('id', 1).single();
    if (se || !st) throw new Error('Settings missing');
    const ok = (body.key && body.key === st.owner_key) || (body.pin && String(body.pin) === String(st.panel_pin));
    if (!ok) return json({ error: 'Wrong PIN' }, 401);
    const nums = [...new Set((Array.isArray(body.numbers) ? body.numbers : []).map((n: unknown) => String(n)).filter(Boolean))].slice(0, 2000);
    const dates: Record<string, string> = {};
    for (let i = 0; i < nums.length; i += 200) {
      const part = nums.slice(i, i + 200);
      const { data, error } = await s.from('orders').select('invoice_number,invoice_date').in('invoice_number', part);
      if (error) throw new Error(error.message);
      for (const r of data ?? []) if (r.invoice_date && (!dates[r.invoice_number] || r.invoice_date < dates[r.invoice_number])) dates[r.invoice_number] = String(r.invoice_date).slice(0, 10);
      const miss = part.filter((n) => !dates[n]);
      if (miss.length) {
        const { data: li, error: le } = await s.from('invoice_line_items').select('invoice_number,invoice_date').in('invoice_number', miss);
        if (le) throw new Error(le.message);
        for (const r of li ?? []) if (r.invoice_date && !dates[r.invoice_number]) dates[r.invoice_number] = String(r.invoice_date).slice(0, 10);
      }
    }
    return json({ dates });
  } catch (e) {
    return json({ error: (e as Error).message }, 400);
  }
});
