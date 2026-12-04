// Supabase Edge Function — fix-stale-payment-links
//
// orders.razorpay_link_id/razorpay_url can go stale: sync-invoices cancels
// a payment link whenever an invoice's balance changes (reconcileOrderPayment),
// but creating a FRESH replacement is currently disabled there (see its own
// "TEMPORARILY DISABLED" comment) — so a cancelled/expired link can sit in
// orders indefinitely, still shown to the customer as if it were live,
// producing Razorpay's "This payment link is no longer active" the moment
// they actually try to pay it.
//
// This checks each candidate order's link against Razorpay's OWN live
// status (never assumes from local data) and classifies it:
//   - still 'created' (active)         → fine, left alone
//   - 'cancelled' or 'expired'         → stale; regenerated for the
//                                         order's current balance_due
//   - 'paid'                           → Razorpay says this was actually
//                                         PAID, but we still show a
//                                         balance — NOT auto-fixed here
//                                         (that needs the full payment-
//                                         recording pipeline: Zoho +
//                                         invoice_line_items + orders, not
//                                         just a link swap) — reported so
//                                         it can be handled deliberately
//                                         (mark-order-paid or similar).
//
// Two ways to pick which orders to check:
//   invoice_numbers: "INV-042329,INV-042330" — exact, immediate, for a
//     specific invoice someone just reported as broken.
//   (no invoice_numbers) — scans every order with balance_due > 0 and a
//     non-null razorpay_link_id, paginated (default 25/call) same as
//     check-stale-payments, so one call can't run long enough to time out.
//
// commit:false (default) — dry run, reports what WOULD change, writes
// nothing. commit:true — actually cancels+regenerates the stale ones.
//
// Input:  { commit?: boolean, invoice_numbers?: string[], offset?: number, limit?: number }
// Output: { totalChecked, offset, nextOffset, done, results: [{
//             sales_order_id, invoice_number, razorpay_status,
//             outcome: 'active'|'regenerated'|'needs_review'|'error',
//             new_payment_url?, error?
//           }] }
//
// Required env vars:
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
//   RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

function env(key: string) {
  const val = Deno.env.get(key);
  if (!val) throw new Error(`Missing env: ${key}`);
  return val;
}

const CORS = {
  'Access-Control-Allow-Origin':  '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, apikey',
};

const DEFAULT_LIMIT = 25;

async function fetchLinkStatus(linkId: string, auth: string): Promise<string> {
  const res = await fetch(`https://api.razorpay.com/v1/payment_links/${linkId}`, {
    headers: { Authorization: `Basic ${auth}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.description || `Razorpay fetch failed (${res.status})`);
  return data.status;
}

async function cancelPaymentLink(linkId: string, auth: string): Promise<void> {
  await fetch(`https://api.razorpay.com/v1/payment_links/${linkId}/cancel`, {
    method: 'POST', headers: { Authorization: `Basic ${auth}` },
  }).catch(() => {});
}

async function createPaymentLink(
  amountPaise: number, customerName: string, phone: string | null, salesOrderId: string, auth: string,
): Promise<{ id: string; short_url: string }> {
  const res = await fetch('https://api.razorpay.com/v1/payment_links', {
    method: 'POST',
    headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      amount: amountPaise, currency: 'INR',
      description: `The Good Papaya — order ${salesOrderId}`,
      ...(phone ? { customer: { name: customerName, contact: `+91${phone.replace(/^\+91/, '')}` } } : {}),
      notify: { sms: !!phone, whatsapp: !!phone, email: false },
      reminder_enable: false,
      notes: { sales_order_id: salesOrderId, source: 'fix-stale-payment-links' },
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.description || 'Razorpay link creation failed');
  return { id: data.id, short_url: data.short_url };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });

  try {
    const body = await req.json().catch(() => ({}));
    const commit: boolean = body?.commit === true;
    const invoiceNumbers: string[] | undefined = Array.isArray(body?.invoice_numbers) ? body.invoice_numbers : undefined;
    const offset: number = Number.isInteger(body?.offset) ? body.offset : 0;
    const limit: number = Number.isInteger(body?.limit) ? body.limit : DEFAULT_LIMIT;

    const supabase = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'));
    const auth = btoa(`${env('RAZORPAY_KEY_ID')}:${env('RAZORPAY_KEY_SECRET')}`);

    let query = supabase
      .from('orders')
      .select('sales_order_id, invoice_number, customer_name, phone, balance_due, razorpay_link_id', { count: 'exact' })
      .not('razorpay_link_id', 'is', null)
      .gt('balance_due', 0)
      .order('sales_order_id', { ascending: true });

    if (invoiceNumbers?.length) {
      query = query.in('invoice_number', invoiceNumbers);
    } else {
      query = query.range(offset, offset + limit - 1);
    }

    const { data: orders, error, count } = await query;
    if (error) throw new Error(error.message);

    const results: any[] = [];
    for (const order of orders ?? []) {
      try {
        const status = await fetchLinkStatus(order.razorpay_link_id, auth);

        if (status === 'created') {
          results.push({ sales_order_id: order.sales_order_id, invoice_number: order.invoice_number, razorpay_status: status, outcome: 'active' });
          continue;
        }

        if (status === 'paid') {
          // Razorpay says paid, we still show a balance — a real
          // reconciliation gap, not a stale-link problem. Deliberately not
          // auto-fixed: needs the full payment-recording pipeline (Zoho +
          // invoice_line_items), not just a link swap.
          results.push({ sales_order_id: order.sales_order_id, invoice_number: order.invoice_number, razorpay_status: status, outcome: 'needs_review' });
          continue;
        }

        // 'cancelled' or 'expired' — genuinely stale.
        if (!commit) {
          results.push({ sales_order_id: order.sales_order_id, invoice_number: order.invoice_number, razorpay_status: status, outcome: 'would_regenerate' });
          continue;
        }

        await cancelPaymentLink(order.razorpay_link_id, auth); // no-op if already cancelled/expired, harmless either way
        const amountPaise = Math.round(parseFloat(order.balance_due) * 100);
        const link = await createPaymentLink(amountPaise, order.customer_name, order.phone, order.sales_order_id, auth);
        await supabase.from('orders')
          .update({ razorpay_link_id: link.id, razorpay_url: link.short_url })
          .eq('sales_order_id', order.sales_order_id);

        results.push({ sales_order_id: order.sales_order_id, invoice_number: order.invoice_number, razorpay_status: status, outcome: 'regenerated', new_payment_url: link.short_url });
      } catch (e: any) {
        results.push({ sales_order_id: order.sales_order_id, invoice_number: order.invoice_number, outcome: 'error', error: e.message });
      }
    }

    const totalChecked = invoiceNumbers?.length ? results.length : (count ?? results.length);
    const nextOffset = offset + (orders?.length ?? 0);
    const done = invoiceNumbers?.length ? true : (orders?.length ?? 0) < limit;

    return new Response(
      JSON.stringify({ totalChecked, offset, nextOffset, done, results }),
      { headers: { ...CORS, 'Content-Type': 'application/json' } },
    );

  } catch (err: any) {
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 400, headers: { ...CORS, 'Content-Type': 'application/json' } },
    );
  }
});
