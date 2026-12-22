// accounts-recon — Razorpay → Zoho payment recon + unpaid-invoice reminder list.
//
// One function, several actions (POST JSON):
//   recon      : read Razorpay payments since the last run, apply any that Zoho
//                still shows unpaid (link, "pay all" bulk link, or QR matched by
//                phone + amount). Webhook already covers most; this catches the
//                rest (static QR, failed Zoho writes).
//   refresh    : recon, then read Zoho unpaid invoices and return the reminder
//                list (one row per customer) + payments we could not place.
//   list       : the reminder list only (no recon).
//   make_link  : make/refresh the "pay all" link for one customer (on Copy).
//   mark       : sent | hold | unhold for one customer (Rohit's marks).
//   skip/unskip: edit the never-remind list.
//   apply      : owner only — apply one unmatched payment to chosen invoices.
//   dismiss    : owner only — clear an unmatched payment (already handled by hand).
//   recorded   : payments for a date range (IST, default today), with how each was
//                recorded in Zoho; runs a recon first when the range includes today.
//   Cards are one per phone (Somya, Dec 22), like the storefront's My Invoices page: every
//   unpaid invoice whose order has that phone, whatever its Zoho name. No phone = by name.
//   mark_paid  : one invoice paid by hand. commit false = read Zoho's live balance for
//                the confirm; commit true = record it in Zoho, set the order and line
//                items paid, cancel every unpaid link that covers it (its own and any
//                "pay all" link), and log who and when (shows in the recorded tab).
//                Refuses if money was already paid on one of those links.
//
// Safety: recon_settings.live = false (default) is a dry run — no Zoho write,
// no orders write, no Razorpay link made or cancelled. Only reminder_log /
// reminder_skip / recon_payments / recon_runs are written.
//
// Auth: x-internal-secret header (same secret as mark-order-paid, for SQL /
// pg_cron), or body.pin (panel PIN, staff), or body.key (owner key).
//
// Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, RAZORPAY_KEY_ID,
//      RAZORPAY_KEY_SECRET, ZOHO_CLIENT_ID, ZOHO_CLIENT_SECRET,
//      ZOHO_REFRESH_TOKEN, ZOHO_ORGANIZATION_ID (ZOHO_BASE_URL optional)
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import * as NewOrders from './orders.ts';

function env(k: string) { const v = Deno.env.get(k); if (!v) throw new Error(`Missing env: ${k}`); return v; }
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, apikey, x-internal-secret',
};
const json = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const db = () => createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'));
type DB = ReturnType<typeof db>;

const r2 = (n: number) => Math.round(n * 100) / 100;
const keyOf = (s: string) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const phone10 = (s: string | null | undefined) => {
  const d = String(s || '').replace(/\D/g, '');
  return d.length >= 10 ? d.slice(-10) : '';
};
const istDate = (unixSec: number) => new Date((unixSec + 19800) * 1000).toISOString().slice(0, 10);
const todayIST = () => istDate(Math.floor(Date.now() / 1000));
const inr = (n: number) => n.toLocaleString('en-IN', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });

// ── Zoho ────────────────────────────────────────────────────────────────
async function zohoToken(s: DB): Promise<string> {
  const { data: row } = await s.from('zoho_token_cache').select('access_token,expires_at,refresh_token').eq('id', 1).maybeSingle();
  if (row && new Date(row.expires_at).getTime() > Date.now() + 60_000) return row.access_token;
  const res = await fetch('https://accounts.zoho.in/oauth/v2/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'refresh_token', client_id: env('ZOHO_CLIENT_ID'), client_secret: env('ZOHO_CLIENT_SECRET'), refresh_token: row?.refresh_token || env('ZOHO_REFRESH_TOKEN') }),
  });
  const d = await res.json();
  if (!d.access_token) throw new Error(`Zoho OAuth failed: ${JSON.stringify(d)}`);
  const exp = Date.now() + (d.expires_in ?? 3600) * 1000;
  await s.from('zoho_token_cache').upsert({ id: 1, access_token: d.access_token, expires_at: new Date(exp).toISOString(), ...(d.refresh_token ? { refresh_token: d.refresh_token } : {}) });
  return d.access_token;
}
const zBase = () => Deno.env.get('ZOHO_BASE_URL') ?? 'https://www.zohoapis.in/inventory/v1';
const zUrl = (path: string) => `${zBase()}${path}${path.includes('?') ? '&' : '?'}organization_id=${env('ZOHO_ORGANIZATION_ID')}`;

type ZInv = { id: string; number: string; customer_id: string; customer: string; date: string; created: number; total: number; balance: number; status: string };

async function zohoUnpaid(token: string): Promise<{ list: ZInv[]; calls: number }> {
  const seen = new Map<string, ZInv>();
  let calls = 0;
  for (const filter of ['Status.Unpaid', 'Status.PartiallyPaid']) {
    let page = 1, more = true;
    while (more && page <= 40) {
      const res = await fetch(zUrl(`/invoices?filter_by=${encodeURIComponent(filter)}&per_page=200&page=${page}`), { headers: { Authorization: `Zoho-oauthtoken ${token}` } });
      calls++;
      const d = await res.json();
      if (!res.ok) throw new Error(d?.message || `Zoho list failed (${res.status})`);
      for (const i of d.invoices || []) {
        const bal = parseFloat(i.balance ?? '0');
        if (bal <= 0 || i.status === 'void' || i.status === 'draft') continue;
        seen.set(i.invoice_id, { id: i.invoice_id, number: i.invoice_number, customer_id: i.customer_id, customer: i.customer_name, date: i.date, created: i.created_time ? Math.floor(new Date(i.created_time).getTime() / 1000) : 0, total: parseFloat(i.total ?? '0'), balance: bal, status: i.status });
      }
      more = !!d.page_context?.has_more_page;
      page++;
    }
  }
  return { list: [...seen.values()], calls };
}

async function zohoInvoice(token: string, id: string): Promise<any> {
  const res = await fetch(zUrl(`/invoices/${id}`), { headers: { Authorization: `Zoho-oauthtoken ${token}` } });
  const d = await res.json();
  if (!res.ok || !d.invoice) throw new Error(d?.message || `Zoho invoice fetch failed (${res.status})`);
  return d.invoice;
}

async function zohoRecordPayment(token: string, inv: ZInv, amount: number, payId: string, payDate: string) {
  const res = await fetch(zUrl('/customerpayments'), {
    method: 'POST',
    headers: { Authorization: `Zoho-oauthtoken ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      customer_id: inv.customer_id, payment_mode: 'onlinepayment', amount, date: payDate,
      reference_number: `Razorpay recon — ${payId}`,
      invoices: [{ invoice_id: inv.id, amount_applied: amount }],
    }),
  });
  const d = await res.json();
  if (!res.ok) throw new Error(d?.message || `Zoho payment failed (${res.status})`);
}

// ── Razorpay ────────────────────────────────────────────────────────────
const rzpAuth = () => 'Basic ' + btoa(`${env('RAZORPAY_KEY_ID')}:${env('RAZORPAY_KEY_SECRET')}`);
async function rzpPayments(from: number, to: number): Promise<{ items: any[]; calls: number }> {
  const out: any[] = []; let skip = 0, calls = 0;
  while (calls < 30) {
    const res = await fetch(`https://api.razorpay.com/v1/payments?from=${from}&to=${to}&count=100&skip=${skip}`, { headers: { Authorization: rzpAuth() } });
    calls++;
    const d = await res.json();
    if (!res.ok) throw new Error(d?.error?.description || `Razorpay list failed (${res.status})`);
    out.push(...(d.items || []));
    if ((d.items || []).length < 100) break;
    skip += 100;
  }
  return { items: out, calls };
}
async function rzpCancelLink(id: string) { await fetch(`https://api.razorpay.com/v1/payment_links/${id}/cancel`, { method: 'POST', headers: { Authorization: rzpAuth() } }); }
async function rzpLink(id: string): Promise<any> {
  const r = await fetch(`https://api.razorpay.com/v1/payment_links/${id}`, { headers: { Authorization: rzpAuth() } });
  const d = await r.json();
  if (!r.ok) throw new Error(d?.error?.description || `Razorpay link read failed (${r.status})`);
  return d;
}
async function rzpCloseQr(id: string) { await fetch(`https://api.razorpay.com/v1/payments/qr_codes/${id}/close`, { method: 'POST', headers: { Authorization: rzpAuth() } }); }

// ── auth ────────────────────────────────────────────────────────────────
async function whoIs(s: DB, req: Request, body: any, settings: any): Promise<'system' | 'owner' | 'staff'> {
  const internal = (req.headers.get('x-internal-secret') || '').trim();
  if (internal) {
    const { data, error } = await s.rpc('check_mark_order_paid_secret', { p_secret: internal });
    if (!error && data === true) return 'system';
    throw new Error('Not authenticated');
  }
  if (body.key && body.key === settings.owner_key) return 'owner';
  if (body.pin && String(body.pin) === String(settings.panel_pin)) return 'staff';
  throw new Error('Wrong PIN');
}

// ── orders lookup ───────────────────────────────────────────────────────
type Ord = { sales_order_id: string; customer_name: string; phone: string | null; zoho_invoice_id: string | null; invoice_number: string | null; invoice_date: string | null; amount_paid: number | null; invoice_total: number | null; balance_due: number | null; razorpay_link_id: string | null; razorpay_url: string | null; qr_code_id: string | null; status: string | null; delivery_status: string | null };
const ORD_COLS = 'sales_order_id,customer_name,phone,zoho_invoice_id,invoice_number,invoice_date,amount_paid,invoice_total,balance_due,razorpay_link_id,razorpay_url,qr_code_id,status,delivery_status';

async function ordersBy(s: DB, col: string, vals: string[]): Promise<Ord[]> {
  const out: Ord[] = [];
  const uniq = [...new Set(vals.filter(Boolean))];
  for (let i = 0; i < uniq.length; i += 150) {
    const { data, error } = await s.from('orders').select(ORD_COLS).in(col, uniq.slice(i, i + 150));
    if (error) throw new Error(error.message);
    out.push(...((data ?? []) as Ord[]));
  }
  return out;
}

// ── apply one slice of a payment to one invoice ─────────────────────────
async function applySlice(ctx: Ctx, pay: any, inv: ZInv, amount: number, ord: Ord | undefined) {
  amount = r2(Math.min(amount, inv.balance));
  if (amount <= 0) return 0;
  if (ctx.live) {
    await zohoRecordPayment(ctx.token!, inv, amount, pay.id, istDate(pay.created_at));
    ctx.zohoCalls++;
    if (ord) {
      const newPaid = r2((+(ord.amount_paid ?? 0)) + amount);
      const newBal = r2(Math.max(0, inv.balance - amount));
      const upd: Record<string, unknown> = { amount_paid: newPaid, balance_due: newBal };
      if (newBal <= 0) {
        Object.assign(upd, { payment_collected: true, payment_collected_method: 'online', payment_collected_at: new Date().toISOString(),
          razorpay_link_id: null, razorpay_url: null, qr_code_id: null, qr_image_url: null, qr_created_at: null });
        // Money came in some other way: close any live link/QR so it can't be paid twice.
        try { if (ord.razorpay_link_id) await rzpCancelLink(ord.razorpay_link_id); if (ord.qr_code_id) await rzpCloseQr(ord.qr_code_id); } catch (_) { /* best effort */ }
      }
      await ctx.s.from('orders').update(upd).eq('sales_order_id', ord.sales_order_id);
    }
  }
  inv.balance = r2(inv.balance - amount);   // keep the in-memory picture current for the list
  return amount;
}

type Ctx = { s: DB; live: boolean; token?: string; zohoCalls: number; runId: number };

// ── recon ───────────────────────────────────────────────────────────────
async function recon(ctx: Ctx, settings: any, unpaid: Map<string, ZInv>) {
  const s = ctx.s;
  const now = Math.floor(Date.now() / 1000);
  const to = now - (settings.min_age_minutes ?? 10) * 60;
  const from = ctx.live && settings.last_payment_ts
    ? Number(settings.last_payment_ts) - 3600                 // 1 h overlap; outcomes make re-reads harmless
    : now - (settings.first_run_days ?? 3) * 86400;
  const { items, calls } = await rzpPayments(from, to);
  const captured = items.filter((p) => p.status === 'captured' && !(p.amount_refunded > 0));

  // Already settled in an earlier run: don't touch again.
  const ids = captured.map((p) => p.id);
  const prior = new Map<string, any>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await s.from('recon_payments').select('payment_id,outcome').in('payment_id', ids.slice(i, i + 200));
    for (const r of data ?? []) prior.set(r.payment_id, r);
  }
  // Re-try payments we couldn't place before (last 14 days) — a phone may have been saved since.
  const { data: older } = await s.from('recon_payments').select('payment_id,paid_at,amount,vpa,contact,kind,notes')
    .in('outcome', ['unmatched', 'would_apply', 'error']).gte('paid_at', new Date(Date.now() - 14 * 86400e3).toISOString());
  const work: any[] = captured.filter((p) => !['applied', 'already_paid', 'partly_applied', 'resolved', 'no_due'].includes(prior.get(p.id)?.outcome));
  for (const o of older ?? []) {
    if (work.some((w) => w.id === o.payment_id)) continue;
    work.push({ id: o.payment_id, created_at: Math.floor(new Date(o.paid_at).getTime() / 1000), amount: Math.round(+o.amount * 100), vpa: o.vpa, contact: o.contact, notes: o.notes, _old: true });
  }

  // Orders for link/bulk payments.
  const soIds: string[] = [];
  const notesOf = (p: any) => (p.notes && !Array.isArray(p.notes) ? p.notes : {});
  for (const p of work) {
    const n = notesOf(p);
    if (n.sales_order_id) soIds.push(n.sales_order_id);
    if (n.sales_order_ids) soIds.push(...String(n.sales_order_ids).split(','));
  }
  const ordBySo = new Map((await ordersBy(s, 'sales_order_id', soIds)).map((o) => [o.sales_order_id, o]));

  // QR phone matching: unpaid invoices → orders → phone.
  const ordByInv = new Map((await ordersBy(s, 'zoho_invoice_id', [...unpaid.keys()])).map((o) => [o.zoho_invoice_id!, o]));
  const invByPhone = new Map<string, ZInv[]>();
  for (const inv of unpaid.values()) {
    const ph = phone10(ordByInv.get(inv.id)?.phone);
    if (!ph) continue;
    if (!invByPhone.has(ph)) invByPhone.set(ph, []);
    invByPhone.get(ph)!.push(inv);
  }

  const counts: Record<string, number> = {};
  const rows: any[] = [];
  for (const p of work.sort((a, b) => a.created_at - b.created_at)) {
    const amt = r2(p.amount / 100);
    const n = notesOf(p);
    const kind = n.bulk === 'true' || n.sales_order_ids ? 'bulk' : n.sales_order_id ? 'link' : (p.description === 'QRv2 Payment' || !Object.keys(n).length) ? 'qr' : 'other';
    const payDate = istDate(p.created_at);
    let outcome = 'unmatched', applied = 0, note = '', suggestion: any = null;
    const sos: string[] = [], nums: string[] = [];
    let customer = '';
    try {
      if (kind === 'link' || kind === 'bulk') {
        const list = kind === 'link' ? [n.sales_order_id] : String(n.sales_order_ids).split(',');
        let left = amt, anyUnpaid = false, remade = false;
        for (const so of list) {
          const ord = ordBySo.get(so); sos.push(so);
          if (ord?.customer_name && !customer) customer = ord.customer_name;
          const inv = ord?.zoho_invoice_id ? unpaid.get(ord.zoho_invoice_id) : undefined;
          if (!inv) continue;
          anyUnpaid = true;
          // Invoice remade after the payment: the payment sat on the old invoice. Don't apply twice.
          if (inv.created && inv.created > p.created_at) { note = `${inv.number} was made after this payment; check by hand`; remade = true; continue; }
          const got = await applySlice(ctx, p, inv, left, ord);
          if (got > 0) { nums.push(inv.number); applied = r2(applied + got); left = r2(left - got); }
          if (left <= 0) break;
        }
        outcome = !anyUnpaid ? 'already_paid' : applied > 0 ? (ctx.live ? 'applied' : 'would_apply') : remade ? 'error' : 'already_paid';
        if (outcome === 'already_paid' && !nums.length) nums.push(...list.map((so: string) => ordBySo.get(so)?.invoice_number).filter(Boolean) as string[]);
        if (applied > 0) note = `Zoho still showed ₹${inr(applied)} due on ${nums.join(', ')}` + (remade ? `; ${note}` : '');
      } else {
        // QR / no notes: phone from the UPI id (e.g. 9910250975@pthdfc) or the contact.
        const ph = phone10(String(p.vpa || '').split(/[@-]/)[0]) || (phone10(p.contact) !== '9999999999' ? phone10(p.contact) : '');
        const cands = (invByPhone.get(ph) || []).filter((i) => i.balance > 0 && i.date <= payDate && !(i.created && i.created > p.created_at)).sort((a, b) => a.date.localeCompare(b.date));
        const one = cands.filter((i) => Math.abs(i.balance - amt) <= 1);
        const sum = r2(cands.reduce((t, i) => t + i.balance, 0));
        let pick: ZInv[] = [];
        if (one.length === 1) pick = one;
        else if (cands.length > 1 && Math.abs(sum - amt) <= 1) pick = cands;
        if (ph && pick.length) {
          let left = amt;
          customer = pick[0].customer;
          for (const inv of pick) {
            const ord = ordByInv.get(inv.id);
            if (ord) sos.push(ord.sales_order_id);
            const got = await applySlice(ctx, p, inv, left, ord);
            nums.push(inv.number); applied = r2(applied + got); left = r2(left - got);
          }
          outcome = ctx.live ? 'applied' : 'would_apply';
          note = `Phone ${ph} + amount match`;
        } else {
          // Suggestions only (never applied on their own): same phone, or same amount.
          const sameAmt = [...unpaid.values()].filter((i) => Math.abs(i.balance - amt) <= 1 && i.date <= payDate).slice(0, 5);
          suggestion = {
            phone: ph || null,
            same_phone: cands.map((i) => ({ id: i.id, number: i.number, customer: i.customer, date: i.date, balance: i.balance })),
            same_amount: sameAmt.map((i) => ({ id: i.id, number: i.number, customer: i.customer, date: i.date, balance: i.balance })),
          };
          note = ph ? (cands.length ? `Phone ${ph} has ₹${inr(sum)} due; amount doesn't match` : `No unpaid invoice for phone ${ph}`) : 'No phone in the UPI id';
          // Known phone with nothing due: almost always marked paid by hand already. Keep for the record, don't list it.
          outcome = ph && !(invByPhone.get(ph) || []).length ? 'no_due' : 'unmatched';
        }
      }
    } catch (e: any) { outcome = 'error'; note = e.message; }
    counts[outcome] = (counts[outcome] || 0) + 1;
    rows.push({
      payment_id: p.id, paid_at: new Date(p.created_at * 1000).toISOString(), amount: amt, vpa: p.vpa || null, contact: p.contact || null,
      kind, notes: Object.keys(n).length ? n : null, customer: customer || null, outcome, sales_order_ids: sos, invoice_numbers: nums, applied_amount: applied,
      note, suggestion, last_run: ctx.runId, updated_at: new Date().toISOString(),
    });
  }
  // Store every payment we looked at, "already paid" ones too, so the Recorded tab can show
  // what happened in the background (who, how much, which invoice, when).
  const keep = rows;
  for (let i = 0; i < keep.length; i += 200) await s.from('recon_payments').upsert(keep.slice(i, i + 200));

  if (ctx.live) {
    const maxTs = captured.reduce((m, p) => Math.max(m, p.created_at), Number(settings.last_payment_ts || 0));
    await s.from('recon_settings').update({ last_payment_ts: maxTs || to, updated_at: new Date().toISOString() }).eq('id', 1);
  }
  return { window: { from: new Date(from * 1000).toISOString(), to: new Date(to * 1000).toISOString() }, razorpay_calls: calls, payments_read: items.length, captured: captured.length, checked: work.length, counts };
}

// Invoices dated from this day on are "new": their first link is sent once (yellow until
// marked sent). Older unpaid invoices are reminders (blue for the day a reminder is sent).
const NEW_FROM = '2026-12-18';

// Message for a new invoice's first link (Somya's words, Dec 17 and Dec 18; opening changed to
// "Your order is dispatched!" on Dec 22): no amount.
const NEW_MSG = 'Your order is dispatched! kindly view and pay your invoice here (detailed invoice available on thegoodpapaya.com)\n\n{link}';
// When a new invoice's order isn't marked out for delivery (or we can't tell), the message
// must not say "dispatched" (Somya, Dec 18).
const NOT_OFD_MSG = 'Kindly view and pay your invoice here (detailed invoice available on thegoodpapaya.com)\n\n{link}';
// OFD from the order's delivery_status: true = out for delivery or delivered, false = not
// dispatched, null = no order or no status.
function ofdOf(o: Ord | undefined): boolean | null {
  const d = (o?.delivery_status || '').toLowerCase();
  if (!d) return null;
  if (d === 'ofd' || d.includes('deliver')) return true;
  return false;
}
// The item breakdown goes between the opening line and the link (Somya, Dec 18:
// "customers want invoice breakdown in the reminder message itself").
function msgFor(settings: any, isNew: boolean, total: number, link: string, breakdown = '', notOfd = false) {
  const tpl: string = isNew ? (notOfd ? NOT_OFD_MSG : NEW_MSG) : settings.msg_template.replace('{amount}', inr(total));
  if (!breakdown) return tpl.replace('{link}', link);
  const lead = "Here's the payment link:";
  const at = tpl.indexOf(lead);
  if (at > 0 && at < tpl.indexOf('{link}')) return (tpl.slice(0, at).trimEnd() + '\n\n' + breakdown + '\n\n' + tpl.slice(at)).replace('{link}', link);
  return tpl.replace(/\s*\{link\}/, '\n\n' + breakdown + '\n\n' + link);
}

// ── invoice breakdown for the message ──────────────────────────────────
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dayMon = (d: string) => `${+d.slice(8, 10)} ${MON[+d.slice(5, 7) - 1]}`;
const rs = (n: number) => '₹' + r2(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
function qtyText(q: number, unit: string) {
  const n = (x: number, dp: number) => String(+x.toFixed(dp));
  const u = (unit || '').toLowerCase();
  if (u === 'kg') return q < 1 ? `${Math.round(q * 1000)} g` : `${n(q, 3)} kg`;
  if (u === 'box') return `${n(q, 2)} ${q === 1 ? 'box' : 'boxes'}`;
  if (u === 'pcs' || u === 'pc' || u === 'piece' || u === 'pieces') return `${n(q, 2)} pc${q === 1 ? '' : 's'}`;
  return u ? `${n(q, 3)} ${u}` : n(q, 3);
}
type BLine = { name: string; qty: string; amt: number };
// Lines per Zoho invoice id. Uses invoice_line_items when they add up to Zoho's total;
// otherwise reads the invoice from Zoho (discounts, delivery or edits made in Zoho).
async function invoiceLines(ctx: Ctx, invs: ZInv[], zohoBudget = 10): Promise<Map<string, BLine[]>> {
  const s = ctx.s, out = new Map<string, BLine[]>();
  if (!invs.length) return out;
  const ids = invs.map((i) => i.id);
  const rows: any[] = [];
  for (let k = 0; k < ids.length; k += 100) {
    for (let from = 0; ; from += 1000) {
      const { data } = await s.from('invoice_line_items').select('zoho_invoice_id,line_number,item_name,final_quantity,item_price').in('zoho_invoice_id', ids.slice(k, k + 100)).order('zoho_invoice_id').order('line_number').range(from, from + 999);
      rows.push(...(data ?? []));
      if (!data || data.length < 1000) break;
    }
  }
  const { data: cat } = await s.from('catalog').select('item_name,unit');
  const unitOf = new Map((cat ?? []).map((c: any) => [String(c.item_name).toLowerCase(), c.unit]));
  const byInv = new Map<string, any[]>();
  for (const r of rows) { if (!byInv.has(r.zoho_invoice_id)) byInv.set(r.zoho_invoice_id, []); byInv.get(r.zoho_invoice_id)!.push(r); }
  for (const inv of invs) {
    const ls = (byInv.get(inv.id) ?? []).map((r: any) => {
      const q = +(r.final_quantity ?? 0), amt = r2(q * +(r.item_price ?? 0));
      return { name: r.item_name, qty: qtyText(q, unitOf.get(String(r.item_name).toLowerCase()) ?? ''), amt };
    }).filter((l) => l.amt > 0);
    if (ls.length && Math.abs(ls.reduce((t, l) => t + l.amt, 0) - inv.total) <= 1) { out.set(inv.id, ls); continue; }
    if (zohoBudget <= 0 || !ctx.token) continue;
    zohoBudget--;
    try {
      const z = await zohoInvoice(ctx.token, inv.id); ctx.zohoCalls++;
      const zl: BLine[] = (z.line_items ?? []).map((li: any) => ({ name: li.name || li.description || 'Item', qty: qtyText(+(li.quantity ?? 0), li.unit ?? unitOf.get(String(li.name).toLowerCase()) ?? ''), amt: r2(+(li.item_total ?? 0)) })).filter((l: BLine) => l.amt !== 0);
      if (!zl.length) continue;
      let sum = r2(zl.reduce((t, l) => t + l.amt, 0));
      const extra = (name: string, v: number) => { v = r2(v); if (Math.abs(v) >= 0.01) { zl.push({ name, qty: '', amt: v }); sum = r2(sum + v); } };
      extra('Discount', -Math.abs(+(z.discount_total ?? z.discount_amount ?? 0)));
      extra('Delivery', +(z.shipping_charge ?? 0));
      extra(z.adjustment_description || 'Adjustment', +(z.adjustment ?? 0));
      extra('Adjustment', inv.total - sum);
      out.set(inv.id, zl);
    } catch { /* no breakdown for this one; the message still goes out */ }
  }
  return out;
}
// WhatsApp layout (Somya, Dec 18: "nicely bullet them... so that they can clearly see price for each"):
// one bullet per item, a bold header and total per invoice, a blank line between invoices.
// Header (Somya, Dec 18): invoice date first in bold, invoice number after it in brackets, italic (WhatsApp has no small font).
const rp = (n: number) => '₹' + r2(n).toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(r2(n)) ? 0 : 2, maximumFractionDigits: 2 });
function breakdownText(invs: ZInv[], lines: Map<string, BLine[]>) {
  if (!invs.length || invs.some((i) => !lines.get(i.id))) return '';
  const blocks = invs.map((i) => {
    const out = [`*${dayMon(i.date)}* _(${i.number})_`];
    for (const [n, l] of lines.get(i.id)!.entries()) out.push(`${n + 1}. ${l.name}${l.qty ? ' · ' + l.qty : ''} · ${l.amt < 0 ? '−' + rp(-l.amt) : rp(l.amt)}`);
    if (i.balance < i.total - 0.01) out.push(`Invoice total: ${rp(i.total)}, already paid: ${rp(i.total - i.balance)}`, `*Due: ${rp(i.balance)}*`);
    else out.push(`*Invoice total: ${rp(i.total)}*`);
    return out.join('\n');
  });
  if (invs.length > 1) blocks.push(`*Total due: ${rp(invs.reduce((t, i) => t + i.balance, 0))}*`);
  return blocks.join('\n\n');
}
// Invoice numbers whose first link was marked sent (any "sent" mark that listed them).
async function sentInvoices(s: any) {
  const out = new Set<string>();
  const { data: sl } = await s.from('reminder_log').select('invoice_numbers').eq('action', 'sent').gte('at', `${NEW_FROM}T00:00:00+05:30`);
  for (const l of sl ?? []) for (const n of (l.invoice_numbers || [])) out.add(String(n));
  return out;
}
// A row gets the "dispatched" message when it has today's invoice or a new one not yet sent.
function isNewInv(i: ZInv, sentInvs: Set<string>, today: string) {
  return i.date === today || (i.date >= NEW_FROM && !sentInvs.has(i.number));
}
function hasNew(invs: ZInv[], sentInvs: Set<string>, today: string) {
  return invs.some((i) => isNewInv(i, sentInvs, today));
}
// True when any new invoice in the group isn't known to be out for delivery.
function newNotOfd(invs: ZInv[], sentInvs: Set<string>, today: string, ordOf: (id: string) => Ord | undefined) {
  return invs.some((i) => isNewInv(i, sentInvs, today) && ofdOf(ordOf(i.id)) !== true);
}

// ── one card per phone ──────────────────────────────────────────────────
// Somya, Dec 22: group by phone, like the storefront's My Invoices page, so one customer
// under two Zoho names (Villa 788 / Villa 788-1) gets one card and one total link.
// An invoice's phone is its order's phone, else the latest order phone saved under its
// Zoho name. Invoices with no phone either way stay grouped by name.
type Grp = { key: string; customer: string; names: string[]; name_keys: string[]; phone: string; invoices: ZInv[] };
async function groupUnpaid(s: DB, invs: ZInv[], ordByInv: Map<string, Ord>) {
  const noPhone = [...new Set(invs.filter((i) => !phone10(ordByInv.get(i.id)?.phone)).map((i) => i.customer))];
  const namePhone = new Map<string, string>();
  for (let k = 0; k < noPhone.length; k += 150) {
    const { data } = await s.from('orders').select('customer_name,phone,created_at').in('customer_name', noPhone.slice(k, k + 150)).not('phone', 'is', null).order('created_at', { ascending: false });
    for (const o of data ?? []) { const nk = keyOf(o.customer_name); if (!namePhone.has(nk) && phone10(o.phone)) namePhone.set(nk, phone10(o.phone)); }
  }
  const groups = new Map<string, Grp>();
  for (const i of invs) {
    const ph = phone10(ordByInv.get(i.id)?.phone) || namePhone.get(keyOf(i.customer)) || '';
    const k = ph ? `ph${ph}` : keyOf(i.customer);
    if (!groups.has(k)) groups.set(k, { key: k, customer: '', names: [], name_keys: [], phone: ph, invoices: [] });
    const g = groups.get(k)!;
    g.invoices.push(i);
    if (!g.names.includes(i.customer)) { g.names.push(i.customer); g.name_keys.push(keyOf(i.customer)); }
  }
  for (const g of groups.values()) g.customer = g.names.join(' + ');
  return { groups };
}

// ── reminder list ───────────────────────────────────────────────────────
async function buildList(ctx: Ctx, settings: any, unpaid: Map<string, ZInv>) {
  const s = ctx.s;
  const today = todayIST();
  // Every unpaid invoice, today's included (Somya, Dec 18: one list of all unpaid).
  const invs = [...unpaid.values()].filter((i) => i.balance > 0);
  const ordByInv = new Map((await ordersBy(s, 'zoho_invoice_id', invs.map((i) => i.id))).map((o) => [o.zoho_invoice_id!, o]));

  const { groups } = await groupUnpaid(s, invs, ordByInv);
  const { data: skips } = await s.from('reminder_skip').select('*');
  const skipMap = new Map((skips ?? []).map((r: any) => [r.customer_key, r]));
  // Marks made before cards were per phone are under the Zoho name's key: read both.
  const keysOf = (g: Grp) => [g.key, ...g.name_keys];
  const { data: logs } = await s.from('reminder_log').select('customer_key,action,note,by_name,at,amount').gte('at', new Date(Date.now() - 30 * 86400e3).toISOString()).order('at', { ascending: false });
  const lastLog = new Map<string, any>(); const lastSent = new Map<string, any>();
  for (const l of logs ?? []) {
    if (['sent', 'hold', 'unhold'].includes(l.action) && !lastLog.has(l.customer_key)) lastLog.set(l.customer_key, l);
    if (l.action === 'sent' && !lastSent.has(l.customer_key)) lastSent.set(l.customer_key, l);
  }
  // Invoices whose first link was sent: any "sent" mark that listed the invoice number.
  // A new invoice (dated NEW_FROM or later) stays "not sent yet" (yellow) until then.
  const sentInvs = await sentInvoices(s);
  // Payments we couldn't place: flag rows whose phone or total matches one.
  const { data: open } = await s.from('recon_payments').select('payment_id,paid_at,amount,vpa,note,suggestion').eq('outcome', 'unmatched').gte('paid_at', new Date(Date.now() - 14 * 86400e3).toISOString());

  // Item lines for every invoice (for the breakdown in the message).
  const lines = await invoiceLines(ctx, invs);
  const rows = [];
  for (const g of groups.values()) {
    g.invoices.sort((a, b) => a.date.localeCompare(b.date));
    const total = r2(g.invoices.reduce((t, i) => t + i.balance, 0));
    const ph = g.phone;
    // Ready link only when one invoice and its order already has a live link for the full Zoho balance.
    let link: string | null = null;
    if (g.invoices.length === 1) {
      const o = ordByInv.get(g.invoices[0].id);
      if (o?.razorpay_url && Math.abs(+(o.balance_due ?? -1) - g.invoices[0].balance) <= 1) link = o.razorpay_url;
    }
    const unlinked = g.invoices.filter((i) => !ordByInv.get(i.id)).map((i) => i.number);
    // A payment can only point at invoices dated on or before the day it was paid (IST).
    // Match on phone, or on the total of those invoices (Somya, Dec 18).
    const maybePaid = (open ?? []).filter((p: any) => {
      const payD = istDate(Math.floor(new Date(p.paid_at).getTime() / 1000));
      const elig = g.invoices.filter((i) => i.date <= payD);
      if (!elig.length) return false;
      const eligTotal = r2(elig.reduce((t, i) => t + i.balance, 0));
      return (ph && p.suggestion?.phone === ph) || Math.abs(+p.amount - eligTotal) <= 1;
    }).map((p: any) => ({ payment_id: p.payment_id, amount: +p.amount, paid_at: p.paid_at, vpa: p.vpa }));
    const newest = (m: Map<string, any>) => keysOf(g).map((k) => m.get(k)).filter(Boolean).sort((a: any, b: any) => String(b.at).localeCompare(String(a.at)))[0];
    const st = newest(lastLog);
    const sent = newest(lastSent);
    const sk = keysOf(g).map((k) => skipMap.get(k)).find(Boolean);
    rows.push({
      key: g.key, customer: g.customer, names: g.names, name_keys: g.name_keys, phone: ph || null, total,
      invoices: g.invoices.map((i) => ({ id: i.id, number: i.number, customer: i.customer, date: i.date, balance: i.balance, total: i.total, sales_order_id: ordByInv.get(i.id)?.sales_order_id ?? null,
        is_new: i.date >= NEW_FROM, sent: sentInvs.has(i.number), ofd: ofdOf(ordByInv.get(i.id)),
        delivery_status: ordByInv.get(i.id)?.delivery_status ?? null })),
      oldest: g.invoices[0].date, link, unlinked,
      message: link ? msgFor(settings, hasNew(g.invoices, sentInvs, today), total, link, breakdownText(g.invoices, lines),
        newNotOfd(g.invoices, sentInvs, today, (id) => ordByInv.get(id))) : null,
      skip: sk ? { reason: sk.reason, by: sk.added_by } : null,
      hold: st && st.action === 'hold' ? { note: st.note, by: st.by_name, at: st.at } : null,
      last_sent: sent ? { at: sent.at, by: sent.by_name, amount: sent.amount } : null,
      maybe_paid: maybePaid,
    });
  }
  rows.sort((a, b) => a.oldest.localeCompare(b.oldest) || b.total - a.total);
  return {
    today, rows,
    unmatched: (open ?? []).map((p: any) => ({ payment_id: p.payment_id, paid_at: p.paid_at, amount: +p.amount, vpa: p.vpa, note: p.note, suggestion: p.suggestion })),
    totals: { customers: rows.length, amount: r2(rows.reduce((t, r) => t + (r.skip ? 0 : r.total), 0)), skipped: rows.filter((r) => r.skip).length },
  };
}

// ── make the "pay all" link for one customer (on Copy) ─────────────────
async function makeLink(ctx: Ctx, settings: any, unpaid: Map<string, ZInv>, key: string) {
  const s = ctx.s;
  // Same grouping as the list: one link for every unpaid invoice on this card's phone.
  const all = [...unpaid.values()].filter((i) => i.balance > 0);
  const allOrd = new Map((await ordersBy(s, 'zoho_invoice_id', all.map((i) => i.id))).map((o) => [o.zoho_invoice_id!, o]));
  const { groups } = await groupUnpaid(s, all, allOrd);
  const grp = groups.get(key) || [...groups.values()].find((g) => g.name_keys.includes(key));
  const invs = grp ? grp.invoices : [];
  if (!invs.length) return { error: 'Nothing unpaid for this customer in Zoho now' };
  const total = r2(invs.reduce((t, i) => t + i.balance, 0));
  const sentInvs = await sentInvoices(s);
  const isNew = hasNew(invs, sentInvs, todayIST());
  const ords = await ordersBy(s, 'zoho_invoice_id', invs.map((i) => i.id));
  const notOfd = newNotOfd(invs, sentInvs, todayIST(), (id) => ords.find((o) => o.zoho_invoice_id === id));
  const ph = ords.map((o) => phone10(o.phone)).find(Boolean);
  if (!ph) return { error: 'No phone on file for this customer' };
  if (ords.length < invs.length) return { error: `Invoices ${invs.filter((i) => !ords.find((o) => o.zoho_invoice_id === i.id)).map((i) => i.number).join(', ')} have no order, so a link can't cover them`, total };
  invs.sort((a, b) => a.date.localeCompare(b.date));
  const bd = breakdownText(invs, await invoiceLines(ctx, invs));
  if (!ctx.live) return { dry_run: true, total, phone: ph, message: msgFor(settings, isNew, total, '(link is made here once the panel is live)', bd, notOfd) };

  // The website finds invoices by the exact phone text on their line items. A phone saved
  // as "+91 83780 97493" (spaces) is missed, so write these invoices' phones as 10 digits.
  const invIds = invs.map((i) => i.id);
  const { data: lines } = await s.from('invoice_line_items').select('id,phone_number').in('zoho_invoice_id', invIds);
  const odd = (lines ?? []).filter((l: any) => phone10(l.phone_number) === ph && l.phone_number !== ph && l.phone_number !== `+91${ph}`).map((l: any) => l.id);
  if (odd.length) await s.from('invoice_line_items').update({ phone_number: ph }).in('id', odd);
  const oddOrd = ords.filter((o) => phone10(o.phone) === ph && o.phone !== ph && o.phone !== `+91${ph}`).map((o) => o.sales_order_id);
  if (oddOrd.length) await s.from('orders').update({ phone: ph }).in('sales_order_id', oddOrd);
  const noPh = (lines ?? []).filter((l: any) => !phone10(l.phone_number)).length;

  // Sync this phone's orders with Zoho first, so the link charges exactly what Zoho says is due.
  const { data: phoneOrds } = await s.from('orders').select(ORD_COLS).or(`phone.eq.${ph},phone.eq.+91${ph}`).gt('balance_due', 0).not('zoho_invoice_id', 'is', null).gte('invoice_date', '2026-10-27');
  for (const o of (phoneOrds ?? []) as Ord[]) {
    const z = unpaid.get(o.zoho_invoice_id!);
    let bal: number;
    if (z) bal = z.balance;
    else { const inv = await zohoInvoice(ctx.token!, o.zoho_invoice_id!); ctx.zohoCalls++; bal = parseFloat(inv.balance ?? '0'); }
    if (Math.abs(bal - +(o.balance_due ?? 0)) > 0.01) {
      const upd: Record<string, unknown> = { balance_due: bal };
      if (bal <= 0) Object.assign(upd, { payment_collected: true, payment_collected_method: 'online', payment_collected_at: new Date().toISOString(), amount_paid: o.invoice_total });
      await s.from('orders').update(upd).eq('sales_order_id', o.sales_order_id);
    }
  }
  let res: Response, d: any;
  try {
    res = await fetch(`${env('SUPABASE_URL')}/functions/v1/create-storefront-bulk-payment-link`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env('SUPABASE_SERVICE_ROLE_KEY')}`, apikey: env('SUPABASE_SERVICE_ROLE_KEY') },
      body: JSON.stringify({ phone: ph }),
    });
    d = await res.json();
  } catch (e) { return { error: `The link maker didn't answer (${(e as Error).message}). Try again in a minute.`, total }; }
  if (!res.ok) return { error: `Razorpay or the link maker refused: ${d?.error || 'error ' + res.status}`, total };
  if (!d.bulk) return { error: `The website finds no unpaid invoice under phone ${ph}` + (noPh ? ' (the invoice has no phone saved on its lines)' : '') + `, so no link was made. Zoho shows ₹${inr(total)} due on ${invs.map((i) => i.number).join(', ')}.`, total };
  if (Math.abs(+d.amount - total) > 1) {
    const extra = (d.sales_order_ids || []).filter((so: string) => !ords.find((o) => o.sales_order_id === so));
    return { error: `The link came out ₹${inr(+d.amount)} but Zoho says ₹${inr(total)} is due, so it isn't shown here.` + (extra.length ? ` The website still counts ${extra.join(', ')} as unpaid; mark those paid first if Zoho shows them paid.` : '') + ' Press Make pay link again after that.', total, link_amount: d.amount };
  }
  return { link: d.payment_url, total, message: msgFor(settings, isNew, total, d.payment_url, bd, notOfd) };
}

// ── apply an unmatched payment by hand (owner) ─────────────────────────
async function applyManual(ctx: Ctx, unpaid: Map<string, ZInv>, paymentId: string, invoiceIds: string[]) {
  const s = ctx.s;
  const { data: rp } = await s.from('recon_payments').select('*').eq('payment_id', paymentId).maybeSingle();
  if (!rp) return { error: 'Payment not found' };
  if (['applied', 'resolved'].includes(rp.outcome)) return { error: 'Already applied' };
  let left = +rp.amount, applied = 0, cust = ''; const nums: string[] = []; const sos: string[] = [];
  const ords = await ordersBy(s, 'zoho_invoice_id', invoiceIds);
  const p = { id: paymentId, created_at: Math.floor(new Date(rp.paid_at).getTime() / 1000) };
  for (const id of invoiceIds) {
    const inv = unpaid.get(id); if (!inv) continue;
    const ord = ords.find((o) => o.zoho_invoice_id === id);
    const got = await applySlice(ctx, p, inv, left, ord);
    if (got > 0) { applied = r2(applied + got); left = r2(left - got); nums.push(inv.number); if (ord) sos.push(ord.sales_order_id); cust = cust || inv.customer; }
    if (left <= 0) break;
  }
  if (!applied) return { error: 'Those invoices are not unpaid in Zoho now' };
  await s.from('recon_payments').update({ outcome: ctx.live ? 'resolved' : rp.outcome, customer: cust || rp.customer || null, applied_amount: applied, invoice_numbers: nums, sales_order_ids: sos, resolved_by: 'owner', note: (ctx.live ? 'Applied by hand' : 'Dry run: would apply by hand') + ` to ${nums.join(', ')}`, updated_at: new Date().toISOString() }).eq('payment_id', paymentId);
  return { dry_run: !ctx.live, applied, invoices: nums, left_over: left };
}

// ── mark one invoice paid by hand (panel button, after a confirm) ───────
// Same steps as mark-order-paid's commit: re-read Zoho's live balance, record a
// payment for exactly that, set the order paid and close its link/QR. Also sets
// the invoice's line items paid (the site falls back to them for invoices with
// no order), and logs who marked it and when in recon_payments (outcome
// 'marked_paid'), so it shows in the Payments recorded tab.
// Every open pay link that covers this order: its own link and any unused
// "pay all" link whose breakdown includes it. Each is read from Razorpay so we
// know whether anyone has paid on it.
async function openLinks(s: DB, ord: Ord | undefined) {
  if (!ord) return [];
  const out: { id: string; kind: 'order' | 'total'; status: string; paid: number; amount: number }[] = [];
  const ids: { id: string; kind: 'order' | 'total' }[] = [];
  if (ord.razorpay_link_id) ids.push({ id: ord.razorpay_link_id, kind: 'order' });
  const { data: bulk } = await s.from('razorpay_bulk_payment_links').select('razorpay_link_id')
    .is('consumed_at', null).filter('breakdown', 'cs', JSON.stringify([{ sales_order_id: ord.sales_order_id }]));
  for (const b of bulk ?? []) if (!ids.find((x) => x.id === b.razorpay_link_id)) ids.push({ id: b.razorpay_link_id, kind: 'total' });
  for (const x of ids) {
    try {
      const l = await rzpLink(x.id);
      out.push({ ...x, status: l.status, paid: r2((+l.amount_paid || 0) / 100), amount: r2((+l.amount || 0) / 100) });
    } catch (e) { out.push({ ...x, status: 'unknown', paid: 0, amount: 0 }); }
  }
  return out;
}

async function markPaid(ctx: Ctx, body: any, by: string) {
  const s = ctx.s;
  const id = String(body.invoice_id || '');
  if (!/^\d+$/.test(id)) return { error: 'Missing invoice' };
  ctx.token = ctx.token || await zohoToken(s);
  const inv = await zohoInvoice(ctx.token, id); ctx.zohoCalls++;
  const bal = r2(parseFloat(inv.balance ?? '0')), total = r2(parseFloat(inv.total ?? '0'));
  const ord = (await ordersBy(s, 'zoho_invoice_id', [id]))[0];
  const links = await openLinks(s, ord);
  const paidOn = links.filter((l) => l.paid > 0 || l.status === 'paid' || l.status === 'partially_paid');
  const toCancel = links.filter((l) => l.status === 'created' && l.paid === 0);
  const info = {
    invoice_id: id, number: inv.invoice_number, customer: inv.customer_name, date: inv.date, zoho_balance: bal, zoho_total: total, zoho_status: inv.status, has_order: !!ord,
    open_links: toCancel.map((l) => ({ kind: l.kind, amount: l.amount })),
    paid_links: paidOn.map((l) => ({ kind: l.kind, amount: l.amount, paid: l.paid })),
  };
  if (!body.commit) return { live: ctx.live, ...info };
  // Someone already paid on a link that covers this invoice: the recon should record that payment, not a hand mark.
  if (paidOn.length) return { error: `A pay link for ${inv.invoice_number} already has ₹${inr(paidOn[0].paid)} paid on it. Press Refresh so it is recorded, instead of marking it by hand.` };
  if (!ctx.live) return { dry_run: true, ...info };
  const method = body.method === 'cash' ? 'cash' : 'online';
  if (bal > 0) {
    const res = await fetch(zUrl('/customerpayments'), {
      method: 'POST',
      headers: { Authorization: `Zoho-oauthtoken ${ctx.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customer_id: inv.customer_id, payment_mode: method === 'cash' ? 'cash' : 'onlinepayment', amount: bal, date: todayIST(),
        reference_number: `Panel ${method} - ${by}`.slice(0, 50),
        invoices: [{ invoice_id: id, amount_applied: bal }],
      }),
    });
    ctx.zohoCalls++;
    const d = await res.json();
    if (!res.ok) throw new Error(d?.message || `Zoho payment failed (${res.status})`);
  }
  const now = new Date().toISOString();
  if (ord) {
    const { error } = await s.from('orders').update({
      balance_due: 0, amount_paid: bal > 0 ? r2(+(ord.amount_paid ?? 0) + bal) : total,
      payment_collected: true, payment_collected_method: method, payment_collected_at: now,
      qr_code_id: null, qr_image_url: null, qr_created_at: null, razorpay_link_id: null, razorpay_url: null,
      payment_pending_verification: false, payment_claimed_method: null, payment_claimed_at: null, payment_claimed_by: null,
    }).eq('sales_order_id', ord.sales_order_id);
    if (error) throw new Error(`Zoho is paid, but the order didn't update: ${error.message}`);
    try { if (ord.qr_code_id) await rzpCloseQr(ord.qr_code_id); } catch (_) { /* best effort */ }
  }
  // Cancel every unpaid link that still covers this invoice (its own and any "pay all"
  // link), re-checking each just before, so a customer can't pay a stale total.
  let cancelled = 0; const notCancelled: string[] = links.filter((l) => l.status === 'unknown').map((l) => `${l.kind} link couldn't be read`);
  for (const l of toCancel) {
    try {
      const fresh = await rzpLink(l.id);
      if (fresh.status !== 'created' || (+fresh.amount_paid || 0) > 0) { notCancelled.push(`${l.kind} link is ${fresh.status}`); continue; }
      await rzpCancelLink(l.id);
      const after = await rzpLink(l.id);
      if (after.status !== 'cancelled') { notCancelled.push(`${l.kind} link is still ${after.status}`); continue; }
      cancelled++;
      if (l.kind === 'total') await s.from('razorpay_bulk_payment_links').delete().eq('razorpay_link_id', l.id).is('consumed_at', null);
    } catch (e) { notCancelled.push(`${l.kind} link: ${(e as Error).message}`); }
  }
  await s.from('invoice_line_items').update({ payment_status: 'paid', balance: 0, amount_paid: total, updated_at: now }).eq('zoho_invoice_id', id);
  const note = (bal > 0 ? `Marked paid by ${by} (${method})` : `Marked paid by ${by}; Zoho already showed it paid`) +
    (cancelled ? `; cancelled ${cancelled} pay link${cancelled > 1 ? 's' : ''}` : '') + (body.note ? `: ${String(body.note).slice(0, 200)}` : '');
  await s.from('recon_payments').insert({
    payment_id: `manual_${id}_${Date.now()}`, paid_at: now, amount: bal > 0 ? bal : total, kind: 'manual', customer: inv.customer_name,
    outcome: 'marked_paid', invoice_numbers: [inv.invoice_number], sales_order_ids: ord ? [ord.sales_order_id] : [], applied_amount: bal,
    resolved_by: by, note, updated_at: now,
  });
  return { ok: true, recorded: bal, cancelled_links: cancelled, not_cancelled: notCancelled, ...info };
}

// ── main ────────────────────────────────────────────────────────────────
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  const s = db();
  let runId = 0;
  try {
    let body: any = {}; try { body = await req.json(); } catch { /* empty */ }
    const { data: settings, error: se } = await s.from('recon_settings').select('*').eq('id', 1).single();
    if (se || !settings) throw new Error('recon_settings missing');
    const role = await whoIs(s, req, body, settings);
    const action = body.action || 'refresh';
    const by = String(body.by || (role === 'system' ? 'system' : role)).slice(0, 40);
    const ctx: Ctx = { s, live: !!settings.live, zohoCalls: 0, runId: 0 };

    if (action === 'login') return json({ ok: true, role, live: ctx.live });

    if (action === 'mark') {
      if (!['sent', 'hold', 'unhold'].includes(body.mark)) throw new Error('mark must be sent, hold or unhold');
      await s.from('reminder_log').insert({ customer_key: body.customer_key, customer_name: body.customer, action: body.mark, amount: body.amount ?? null, invoice_numbers: body.invoice_numbers ?? null, note: (body.note || '').slice(0, 300) || null, by_name: by });
      return json({ ok: true });
    }
    if (action === 'skip' || action === 'unskip') {
      if (action === 'skip') await s.from('reminder_skip').upsert({ customer_key: body.customer_key, customer_name: body.customer, reason: (body.note || '').slice(0, 200) || null, added_by: by });
      else await s.from('reminder_skip').delete().in('customer_key', [body.customer_key, ...((body.alt_keys || []) as any[]).map(String)]);
      await s.from('reminder_log').insert({ customer_key: body.customer_key, customer_name: body.customer, action, note: body.note || null, by_name: by });
      return json({ ok: true });
    }

    if (action === 'dismiss') {
      if (role === 'staff') throw new Error('Only the owner key can dismiss a payment');
      const { data: rp } = await s.from('recon_payments').select('note').eq('payment_id', body.payment_id).maybeSingle();
      if (!rp) throw new Error('Payment not found');
      await s.from('recon_payments').update({ outcome: 'resolved', resolved_by: by, note: `Dismissed by ${by}${body.note ? ': ' + String(body.note).slice(0, 200) : ''} (was: ${rp.note || ''})`, updated_at: new Date().toISOString() }).eq('payment_id', body.payment_id);
      return json({ ok: true });
    }

    if (action === 'mark_paid') {
      const out = await markPaid(ctx, body, by);
      return json(out);
    }
    if (action === 'recorded') {
      // Payments for a date range (IST days, default today). Runs a recon first when the range
      // includes today, so the list shows what has happened up to now.
      const today = todayIST();
      const from = /^\d{4}-\d{2}-\d{2}$/.test(body.from || '') ? body.from : today;
      const to = /^\d{4}-\d{2}-\d{2}$/.test(body.to || '') ? body.to : from;
      let recon_run: any = null;
      if (to >= today && body.no_recon !== true) {
        const { data: run } = await s.from('recon_runs').insert({ trigger: `recorded:${role}`, live: ctx.live }).select('id').single();
        runId = run?.id ?? 0; ctx.runId = runId;
        ctx.token = await zohoToken(s);
        const z = await zohoUnpaid(ctx.token); ctx.zohoCalls += z.calls;
        recon_run = await recon(ctx, settings, new Map(z.list.map((i) => [i.id, i])));
        await s.from('recon_runs').update({ finished_at: new Date().toISOString(), summary: { recon: recon_run, zoho_calls: ctx.zohoCalls } }).eq('id', runId);
      }
      const start = new Date(`${from}T00:00:00+05:30`).toISOString();
      const end = new Date(new Date(`${to}T00:00:00+05:30`).getTime() + 86400e3).toISOString();
      const rows: any[] = [];
      for (let off = 0; off < 5000; off += 1000) {
        const { data, error } = await s.from('recon_payments').select('payment_id,paid_at,amount,vpa,kind,customer,outcome,invoice_numbers,applied_amount,note,resolved_by,updated_at')
          .gte('paid_at', start).lt('paid_at', end).order('paid_at', { ascending: false }).range(off, off + 999);
        if (error) throw new Error(error.message);
        rows.push(...(data ?? []));
        if ((data ?? []).length < 1000) break;
      }
      const { data: st } = await s.from('recon_settings').select('last_payment_ts').eq('id', 1).single();
      return json({ live: ctx.live, from, to, rows, checked_up_to: st?.last_payment_ts ? new Date(+st.last_payment_ts * 1000).toISOString() : null, recon: recon_run });
    }

    // New orders tab (no Zoho). Push and skip run only on Rohit's press in the panel.
    if (action === 'orders_pending') {
      if (body.refresh) await NewOrders.markRefreshed(s, by);
      return json(await NewOrders.pending(s));
    }
    if (action === 'orders_parse') return json(await NewOrders.parseDM(s, body.text, body.name));
    if (action === 'orders_customers') return json({ names: await NewOrders.customers(s, body.q) });
    if (action === 'orders_push') return json(await NewOrders.pushOrder(s, body, by));
    if (action === 'orders_skip') return json(await NewOrders.skipRows(s, body, by));

    // Everything below reads Zoho.
    const { data: run } = await s.from('recon_runs').insert({ trigger: `${action}:${role}`, live: ctx.live }).select('id').single();
    runId = run?.id ?? 0; ctx.runId = runId;
    ctx.token = await zohoToken(s);
    const z = await zohoUnpaid(ctx.token); ctx.zohoCalls += z.calls;
    const unpaid = new Map(z.list.map((i) => [i.id, i]));
    let out: any = { live: ctx.live };

    if (action === 'recon' || action === 'refresh') out.recon = await recon(ctx, settings, unpaid);
    if (action === 'refresh' || action === 'list') out.list = await buildList(ctx, settings, unpaid);
    if (action === 'make_link') {
      out = { live: ctx.live, ...(await makeLink(ctx, settings, unpaid, body.customer_key)) };
      if (out.link) await s.from('reminder_log').insert({ customer_key: body.customer_key, customer_name: body.customer, action: 'link', amount: out.total, note: out.link, by_name: by });
    }
    if (action === 'apply') {
      if (role === 'staff') throw new Error('Only the owner key can apply a payment by hand');
      out = { live: ctx.live, ...(await applyManual(ctx, unpaid, body.payment_id, body.invoice_ids || [])) };
    }
    out.zoho_calls = ctx.zohoCalls;
    await s.from('recon_runs').update({ finished_at: new Date().toISOString(), summary: { recon: out.recon ?? null, zoho_calls: ctx.zohoCalls, rows: out.list?.rows?.length ?? null } }).eq('id', runId);
    return json(out);
  } catch (e: any) {
    if (runId) await s.from('recon_runs').update({ finished_at: new Date().toISOString(), error: e.message }).eq('id', runId);
    const status = /PIN|authenticated/.test(e.message) ? 401 : 400;
    return json({ error: e.message }, status);
  }
});
