// Supabase Edge Function — dispatch-order
//
// Advances an order from 'not_dispatched' to 'ofd' (out for delivery) once
// every one of its non-cancelled items has been checked off as physically
// collected into the rider's bag — the frontend calls this the moment that
// condition becomes true, right after the last item's collected checkbox
// is ticked. orders' RLS locks writes to service-role only, so this is the
// write path (order_items.collected itself is a direct, unrestricted write
// from the frontend since order_items isn't locked the same way).
//
// Idempotent/guarded: only actually updates if the order is currently
// 'not_dispatched' — calling it again on an already-dispatched (or
// delivered) order is a harmless no-op rather than clobbering later state.
//
// An order should never end up OFD without a named rider attached — if
// `rider` is passed and the order isn't already assigned to someone, this
// claims it for that rider as part of the same dispatch, same "no
// unassigned deliveries" rule assign-rider enforces on its own path.
// Never overwrites an existing assignment.
//
// No longer generates a Razorpay Dynamic QR Code here — a dynamic QR can
// still accept a scan after Razorpay has closed it (e.g. refreshed by a
// later regeneration while a rider is still showing the old image), and
// Razorpay then auto-refunds the customer with no signal back to us,
// leaving an order wrongly marked paid. The Delivery panel now shows one
// fixed static QR image instead (never expires, never gets closed), so
// there's nothing to create or refresh per order any more.
//
// Does create the Razorpay payment LINK now, though (moved here from
// generate-invoice) — per Somya: an order can be re-invoiced several
// times before OFD (weight/bag corrections during packing), and a fresh
// link on every one of those confused customers with multiple links for
// the same order. OFD is the point the amount is actually final, so this
// is the one time a link gets created automatically. Only fires once per
// dispatch (the `if (data)` branch below — a no-op re-call on an already-
// dispatched order never re-runs this). If the invoice gets regenerated
// again AFTER this (an item cancelled/returned post-dispatch), generate-
// invoice itself creates the replacement link in that one case, since
// there's no second OFD event coming. An order that skips OFD entirely
// (pickup, or any other edge case) needs its link generated manually —
// the ops dashboard's existing "Generate Payment Link" bulk action
// (create-order-payment-link) already covers that.
//
// Same phone, same day (Somya, Dec 22): before making the link this asks
// ofd-pay-link. When the phone has other orders that day it waits until all
// of them are OFD and then makes ONE link for all of them (cancelling their
// own links first); a one-order day gets its own link exactly as before.
//
// Input:  { sales_order_id: string, rider?: string }
// Output: { sales_order_id, delivery_status, dispatched: boolean }
//
// Required env vars:
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
//   RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET (optional — link creation is best-effort)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

function env(key: string) {
  const val = Deno.env.get(key);
  if (!val) throw new Error(`Missing env: ${key}`);
  return val;
}

async function cancelPaymentLink(linkId: string, auth: string): Promise<void> {
  await fetch(`https://api.razorpay.com/v1/payment_links/${linkId}/cancel`, {
    method: 'POST', headers: { Authorization: `Basic ${auth}` },
  }).catch(() => {});
}

async function createPaymentLink(
  amountPaise: number, customerName: string, phone: string, salesOrderId: string, auth: string,
): Promise<{ id: string; short_url: string }> {
  const res = await fetch('https://api.razorpay.com/v1/payment_links', {
    method: 'POST',
    headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      amount: amountPaise, currency: 'INR',
      description: `The Good Papaya — order ${salesOrderId}`,
      customer: { name: customerName, contact: `+91${phone.replace(/^\+91/, '')}` },
      notify: { sms: true, whatsapp: true, email: false },
      reminder_enable: false,
      notes: { sales_order_id: salesOrderId, source: 'dispatch-order' },
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.description || 'Razorpay error');
  return { id: data.id, short_url: data.short_url };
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

async function requireAuth(req: Request): Promise<void> {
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
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });

  try {
    await requireAuth(req);
    const { sales_order_id, rider } = await req.json();
    if (!sales_order_id) throw new Error('Missing sales_order_id');

    const supabase = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'));

    const update: Record<string, unknown> = { delivery_status: 'ofd', dispatched_at: new Date().toISOString() };
    if (rider) {
      const { data: existing } = await supabase
        .from('orders').select('assigned_rider').eq('sales_order_id', sales_order_id).maybeSingle();
      if (!existing?.assigned_rider) update.assigned_rider = rider;
    }

    const { data, error } = await supabase
      .from('orders')
      .update(update)
      .eq('sales_order_id', sales_order_id)
      .eq('delivery_status', 'not_dispatched')
      .select('sales_order_id, delivery_status, invoice_status, invoice_total, customer_name, phone, razorpay_link_id')
      .maybeSingle();
    if (error) throw new Error(error.message);

    if (data) {
      // Best-effort payment link, only on an order that's actually already
      // invoiced (the normal case — packing/invoicing happens before
      // dispatch) and has a phone on file. Never load-bearing: a Razorpay
      // failure here doesn't undo the dispatch itself, same as generate-
      // invoice's own pay-link step used to treat it.
      if (data.invoice_status === 'done' && data.invoice_total && data.phone) {
        const shared = await ofdPayLink(sales_order_id);
        if (!shared.handled) try {
          const keyId = Deno.env.get('RAZORPAY_KEY_ID'), keySecret = Deno.env.get('RAZORPAY_KEY_SECRET');
          if (keyId && keySecret) {
            const auth = btoa(`${keyId}:${keySecret}`);
            if (data.razorpay_link_id) await cancelPaymentLink(data.razorpay_link_id, auth);
            const link = await createPaymentLink(
              Math.round(data.invoice_total * 100), data.customer_name, data.phone, sales_order_id, auth,
            );
            await supabase.from('orders').update({
              razorpay_link_id: link.id, razorpay_url: link.short_url,
            }).eq('sales_order_id', sales_order_id);
            console.log(`[dispatch-order] ${sales_order_id}: Razorpay link created at OFD: ${link.short_url}`);
          }
        } catch (e: any) {
          console.error(`[dispatch-order] ${sales_order_id}: Razorpay pay link creation failed: ${e.message}`);
        }
      }
      return new Response(
        JSON.stringify({ sales_order_id: data.sales_order_id, delivery_status: data.delivery_status, dispatched: true }),
        { headers: { ...CORS, 'Content-Type': 'application/json' } },
      );
    }
    // Already past not_dispatched (or the row doesn't exist) — report the
    // current state rather than erroring, since a caller racing another
    // rider's checkbox tap shouldn't see this as a failure.
    const { data: current } = await supabase
      .from('orders').select('sales_order_id, delivery_status')
      .eq('sales_order_id', sales_order_id).maybeSingle();
    return new Response(
      JSON.stringify({ ...(current || { sales_order_id, delivery_status: null }), dispatched: false }),
      { headers: { ...CORS, 'Content-Type': 'application/json' } },
    );

  } catch (err: any) {
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 400, headers: { ...CORS, 'Content-Type': 'application/json' } },
    );
  }
});
