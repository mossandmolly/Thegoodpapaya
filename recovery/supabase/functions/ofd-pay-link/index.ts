// Supabase Edge Function — ofd-pay-link
//
// One Razorpay pay link per phone per delivery day (Somya, Dec 22: "2 links makes it very
// annoying for the customer"). dispatch-order (at OFD) and generate-invoice (re-invoice after
// OFD) call this before making an order's own link. public.ofd_link_plan decides:
//   fallback     : the only order on that phone that day (or nothing else owes money) —
//                  the caller makes the order's own link exactly as before.
//   wait         : another same-day order on that phone isn't OFD or invoiced yet. No link
//                  now; the last one to go OFD makes the single link for all of them.
//   total        : every same-day order is OFD and invoiced: cancel their own links and any
//                  open "pay all" link for the phone (refusing if money is on one), then make
//                  ONE link for every unpaid one. Razorpay texts it once.
//   single_other : only one other order still owes; make that order's own link here.
//   none/already : nothing owes, or another run already made this exact link.
// A second order that goes OFD after the first link went out gets a fresh total link the
// same way (the first link is cancelled first, unless money is on it).
//
// Input:  { sales_order_id, dry_run?: boolean }
// Output: { mode, link?, total?, ... }  (dry_run: the plan and each old link's state; nothing changes)
// Auth:   Authorization: Bearer <service role key> (dispatch-order, generate-invoice),
//         or x-internal-secret (same secret as mark-order-paid, for SQL dry runs).

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

function env(k: string) { const v = Deno.env.get(k); if (!v) throw new Error(`Missing env: ${k}`); return v; }
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });
const rzpAuth = () => 'Basic ' + btoa(`${env('RAZORPAY_KEY_ID')}:${env('RAZORPAY_KEY_SECRET')}`);

async function rzpLink(id: string) {
  const r = await fetch(`https://api.razorpay.com/v1/payment_links/${id}`, { headers: { Authorization: rzpAuth() } });
  const d = await r.json();
  if (!r.ok) throw new Error(d?.error?.description || `Razorpay link read failed (${r.status})`);
  return d;
}
async function rzpCancel(id: string) {
  await fetch(`https://api.razorpay.com/v1/payment_links/${id}/cancel`, { method: 'POST', headers: { Authorization: rzpAuth() } });
}
async function rzpCreate(body: Record<string, unknown>) {
  const r = await fetch('https://api.razorpay.com/v1/payment_links', {
    method: 'POST', headers: { Authorization: rzpAuth(), 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const d = await r.json();
  if (!r.ok) throw new Error(d?.error?.description || 'Razorpay error');
  return d as { id: string; short_url: string };
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  const s = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'));
  try {
    const bearer = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim();
    const internal = (req.headers.get('x-internal-secret') || '').trim();
    let ok = bearer && bearer === env('SUPABASE_SERVICE_ROLE_KEY');
    if (!ok && internal) {
      const { data } = await s.rpc('check_mark_order_paid_secret', { p_secret: internal });
      ok = data === true;
    }
    if (!ok) return json({ error: 'Not authenticated' }, 401);

    const { sales_order_id: so, dry_run } = await req.json();
    if (!so) throw new Error('Missing sales_order_id');
    const { data: plan, error: pe } = await s.rpc('ofd_link_plan', { p_so: so, p_claim: !dry_run });
    if (pe) throw new Error(pe.message);
    const mode: string = plan.mode;

    // Old links that could still take money for these orders.
    const old: { id: string; kind: 'order' | 'total'; so?: string }[] = [
      ...(plan.order_links || []).map((l: any) => ({ id: l.link, kind: 'order' as const, so: l.so })),
      ...(plan.open_total_links || []).map((id: string) => ({ id, kind: 'total' as const })),
    ];

    if (dry_run) {
      const states = [];
      for (const l of old) {
        try { const x = await rzpLink(l.id); states.push({ ...l, status: x.status, amount: x.amount / 100, paid: (x.amount_paid || 0) / 100 }); }
        catch (e) { states.push({ ...l, status: 'unknown', error: (e as Error).message }); }
      }
      return json({ dry_run: true, ...plan, old_links: states });
    }
    if (mode === 'fallback' || mode === 'wait' || mode === 'none' || mode === 'already') return json(plan);

    const drop = async () => { await s.rpc('ofd_link_claim_drop', { p_phone: plan.phone, p_day: plan.day, p_sig: plan.sig }); };
    const cover: { so: string; name: string; due: number }[] = plan.cover;

    if (mode === 'single_other') {
      // Only one other same-day order still owes: its own link, as dispatch-order would make it.
      const o = cover[0];
      const own = old.filter((l) => l.kind === 'order' && l.so === o.so);
      for (const l of own) await rzpCancel(l.id);
      const link = await rzpCreate({
        amount: Math.round(+o.due * 100), currency: 'INR', description: `The Good Papaya — order ${o.so}`,
        customer: { name: o.name, contact: `+91${plan.phone}` }, notify: { sms: true, whatsapp: true, email: false },
        reminder_enable: false, notes: { sales_order_id: o.so, source: 'ofd-pay-link' },
      }).catch(async (e) => { await drop(); throw e; });
      await s.from('orders').update({ razorpay_link_id: link.id, razorpay_url: link.short_url }).eq('sales_order_id', o.so);
      await s.rpc('ofd_link_claim_set', { p_phone: plan.phone, p_day: plan.day, p_sig: plan.sig, p_link: link.id });
      return json({ ...plan, link: link.short_url, link_id: link.id });
    }

    // mode === 'total'
    // Check every old link first; if money is on any, make nothing and let the caller
    // fall back to the order's own link (the payment will be recorded by the webhook/recon).
    for (const l of old) {
      let x: any;
      try { x = await rzpLink(l.id); } catch (e) { await drop(); return json({ ...plan, mode: 'fallback', reason: `couldn't read an old link: ${(e as Error).message}` }); }
      (l as any).status = x.status;
      if ((x.amount_paid || 0) > 0 || x.status === 'paid' || x.status === 'partially_paid') {
        await drop();
        return json({ ...plan, mode: 'fallback', reason: `money is already on an old ${l.kind} link` });
      }
    }
    for (const l of old) {
      if ((l as any).status !== 'created') continue;
      await rzpCancel(l.id);
      const after = await rzpLink(l.id).catch(() => null);
      if (!after || after.status !== 'cancelled') {
        await drop();
        return json({ ...plan, mode: 'fallback', reason: `an old ${l.kind} link didn't cancel` });
      }
    }
    // Old links are gone: clear them off the orders and the "pay all" table.
    const ordIds = old.filter((l) => l.kind === 'order').map((l) => l.so!);
    if (ordIds.length) await s.from('orders').update({ razorpay_link_id: null, razorpay_url: null }).in('sales_order_id', ordIds);
    const totIds = old.filter((l) => l.kind === 'total').map((l) => l.id);
    if (totIds.length) await s.from('razorpay_bulk_payment_links').delete().in('razorpay_link_id', totIds).is('consumed_at', null);

    const breakdown = cover.map((c) => ({ sales_order_id: c.so, amount: +c.due }));
    const names = [...new Set(cover.map((c) => c.name))];
    let link: { id: string; short_url: string };
    try {
      link = await rzpCreate({
        amount: Math.round(breakdown.reduce((t, b) => t + b.amount, 0) * 100), currency: 'INR',
        description: `The Good Papaya — ${breakdown.length} orders`,
        customer: { name: names.join(' + ').slice(0, 100), contact: `+91${plan.phone}` },
        notify: { sms: true, whatsapp: true, email: false }, reminder_enable: false,
        notes: { sales_order_ids: breakdown.map((b) => b.sales_order_id).join(','), phone: plan.phone, bulk: 'true', source: 'ofd-pay-link' },
      });
    } catch (e) {
      await drop();
      return json({ ...plan, mode: 'fallback', reason: `Razorpay refused the total link: ${(e as Error).message}` });
    }
    // razorpay-webhook splits a "pay all" payment by this row, so it must exist.
    const { error: ie } = await s.from('razorpay_bulk_payment_links').insert({ razorpay_link_id: link.id, phone: plan.phone, breakdown, payment_url: link.short_url });
    if (ie) {
      await rzpCancel(link.id); await drop();
      return json({ ...plan, mode: 'fallback', reason: `couldn't save the total link's breakdown: ${ie.message}` });
    }
    await s.rpc('ofd_link_claim_set', { p_phone: plan.phone, p_day: plan.day, p_sig: plan.sig, p_link: link.id });
    console.log(`[ofd-pay-link] ${so}: one link for ${breakdown.length} orders on ${plan.day}: ${link.short_url}`);
    return json({ ...plan, link: link.short_url, link_id: link.id });
  } catch (e) {
    console.error('[ofd-pay-link]', (e as Error).message);
    return json({ error: (e as Error).message }, 400);
  }
});
