// Supabase Edge Function — extract-delivery-windows
//
// Triggered every 20 minutes by pg_cron (see migration
// 163_extract_delivery_windows_cron.sql) — no logged-in-user session, just
// the shared x-cron-secret, same pattern as auto-invoice-final-orders.
//
// place-order saves a customer's checkout delivery note verbatim onto
// order_items.delivery_instructions, synchronously, with zero added
// latency. Turning that free text into (a) a structured deliver_by/
// deliver_after deadline and (b) any item-specific PACKING instruction
// buried in the same note ("send banana raw", "fruits should be semi
// ripe") needs an LLM call, which this cron does entirely off the
// checkout request's lifetime — nothing on the client side, and nothing
// tied to any individual request's lifetime (no EdgeRuntime.waitUntil) —
// it just sweeps for anything not yet looked at.
//
// Every non-empty note is sent to Claude, with no pre-filtering on
// whether it looks time- or packing-related — deliberately, so either
// kind of instruction phrased in a way a pre-filter wouldn't anticipate
// is never silently dropped.
//
// A packing instruction Claude finds gets APPENDED to the matching
// item(s)' order_items.description (never overwritten — a storefront
// order can already carry a mode prefix / per-item note there from
// checkout itself, see place-order). Claude is given the order's actual
// item names and told to only ever use one of those exact names, so a
// category reference ("fruits", "leafy greens") still resolves to real
// items on this specific order rather than inventing one.
//
// orders.delivery_window_checked_at (migration 162) marks an order as
// already looked at — set the moment a Claude call for it succeeds,
// whether or not it actually found anything, so a note with nothing
// extractable in it doesn't get re-sent to Claude every single run
// forever. Left null on a failed Claude call so that order is simply
// retried on the next run.
//
// Required env vars:
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, CRON_SECRET, ANTHROPIC_API_KEY

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

function env(key: string) {
  const val = Deno.env.get(key);
  if (!val) throw new Error(`Missing env: ${key}`);
  return val;
}

const CORS = {
  'Access-Control-Allow-Origin':  '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, x-cron-secret',
};

// An order still unchecked after this long is a backlog item, not
// something this cron should keep burning Claude calls scanning for on
// every single run forever — same bounding rule auto-invoice-final-orders
// applies to its own scan.
const LOOKBACK_HOURS = 48;

const DELIVERY_WINDOW_SYSTEM_PROMPT = `You read a customer's free-text delivery note for a grocery order and extract two kinds of things from it: any delivery deadline stated, and any item-specific PACKING instruction (how a specific item, or a category of items, should be selected/packed — ripeness, firmness, size, "no X", a substitution, etc).

You are also given the exact list of item names actually on this order. Only attach a packing instruction to a name from that list, copied EXACTLY as given — never invent or rename an item.

- Category reference ("fruits", "vegetables", "leafy greens") — apply to every item in the list that reasonably belongs to that category by ordinary grocery-store judgment (e.g. tomato/potato count as vegetables, not fruits, in this context).
- Closest match, not exact match — a customer writes casually, not from the catalog. Match confidently through a generic name missing its variety ("banana" → "Robusta Banana"), a shortened name ("gooseberry" → "Cape gooseberry"), an obvious spelling slip ("bananna", "tamato"), or a minor word-order/phrasing difference. Don't demand an exact or near-exact string match.
- Generic reference matching several items that are just different VARIETIES of the same essential produce ("banana" with both "Robusta Banana" and "Yelakki Banana" on the order) — apply it to ALL of them. The customer is referring to the thing by its common name, not choosing one variety over another.
- Generic reference that could just as plausibly mean two DIFFERENT, unrelated produce items that merely happen to share a common name or synonym — e.g. "gooseberry" with BOTH "Cape gooseberry" and "Amla" on the order (Amla's own common English name is "Indian gooseberry") — do not guess, and do not attach it to either one. This caution ONLY applies when both candidates are actually present on this order; if only one of them is in the list (e.g. "gooseberry" when the order has Cape gooseberry but no Amla), there is no ambiguity at all — match it normally, same as any other closest match above.

Return ONLY this JSON, no prose:
{"deliver_by":"HH:MM"|null,"deliver_after":"HH:MM"|null,"item_instructions":[{"item_name":"<exact name from the given list>","instruction":"<short packing instruction>"}]}

Rules for deliver_by/deliver_after:
- deliver_by is the LATEST time the order should arrive ("by 4pm", "before 6", "no later than 5:30").
- deliver_after is the EARLIEST time the order should arrive ("after 6pm", "not before 11am", "only after 2").
- "between X and Y" sets deliver_after to X and deliver_by to Y.
- Use 24-hour "HH:MM". Deliveries only happen between 8:00 and 19:00 (8am-7pm) — so when no am/pm is stated, there is no real ambiguity: resolve the hour to whichever of its two possible readings actually falls within 8:00-19:00. ("by 4" can only mean 16:00, since 4:00 is before delivery hours even start. "by 9" can only mean 09:00, since 21:00 is after delivery hours end.) "noon" is 12:00, "midnight" is 00:00.
- Vague time-of-day words with no actual clock time ("evening", "tonight", "morning", "ASAP", "soon") are NOT a deadline — only extract when a specific time is actually given.
- Never invent a time that isn't actually stated or clearly implied.

Rules for item_instructions:
- Only include an item when the note actually says something about how it should be selected/packed. General delivery/logistics notes ("ring the bell twice", "leave at the gate", a time) are NOT packing instructions and must never appear here.
- Keep each instruction short and specific (e.g. "pack raw/green, not ripe", "semi-ripe only", "firm, not soft", "skip if not fresh").
- If nothing packing-related is in the note, return an empty array.
- Never invent an instruction that isn't actually implied by the note.

If the text has neither a deadline nor a packing instruction at all (e.g. "no onions please" with no onion on this order, or pure chit-chat), return {"deliver_by":null,"deliver_after":null,"item_instructions":[]}.`;

function asHHMM(v: any): string | null {
  return typeof v === 'string' && /^\d{2}:\d{2}$/.test(v) ? v : null;
}

type ItemInstruction = { item_name: string; instruction: string };
type ExtractResult = { deliver_by: string | null; deliver_after: string | null; item_instructions: ItemInstruction[] };

async function extractDeliveryWindow(notes: string, itemNames: string[]): Promise<ExtractResult> {
  const anthropicRes = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': env('ANTHROPIC_API_KEY'), 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({
      model: 'claude-sonnet-4-6',
      max_tokens: 400,
      system: DELIVERY_WINDOW_SYSTEM_PROMPT,
      messages: [{ role: 'user', content: `Items on this order:\n${itemNames.map(n => `- ${n}`).join('\n')}\n\nDelivery note:\n"${notes.trim()}"` }],
    }),
  });
  const aiData = await anthropicRes.json();
  if (!anthropicRes.ok) throw new Error(aiData?.error?.message ?? `Anthropic error ${anthropicRes.status}`);

  const raw = aiData.content?.[0]?.text ?? '{}';
  let parsed: any;
  try { parsed = JSON.parse(raw); }
  catch (_) {
    const m = raw.match(/\{[\s\S]*\}/);
    parsed = m ? JSON.parse(m[0]) : {};
  }
  const itemNameSet = new Set(itemNames);
  const item_instructions: ItemInstruction[] = Array.isArray(parsed.item_instructions)
    ? parsed.item_instructions
        .filter((r: any) => r && typeof r.item_name === 'string' && typeof r.instruction === 'string' && r.instruction.trim() && itemNameSet.has(r.item_name))
        .map((r: any) => ({ item_name: r.item_name, instruction: r.instruction.trim() }))
    : [];
  return { deliver_by: asHHMM(parsed.deliver_by), deliver_after: asHHMM(parsed.deliver_after), item_instructions };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });

  try {
    const secret = req.headers.get('x-cron-secret') || '';
    if (secret !== env('CRON_SECRET')) throw new Error('Not authorized');

    const supabase = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'));

    const since = new Date(Date.now() - LOOKBACK_HOURS * 60 * 60 * 1000).toISOString();
    const { data: orders, error: ordersErr } = await supabase
      .from('orders').select('sales_order_id')
      .is('delivery_window_checked_at', null)
      .gte('created_at', since);
    if (ordersErr) throw new Error(ordersErr.message);

    const candidateIds = (orders ?? []).map(o => o.sales_order_id as string);
    if (!candidateIds.length) {
      return new Response(JSON.stringify({ checked: 0, updated: [], errors: [] }),
        { headers: { ...CORS, 'Content-Type': 'application/json' } });
    }

    // Fetches every item on each candidate order (not just the ones with a
    // note) — item_instructions needs the FULL item list to ground Claude's
    // category matching ("fruits" has to resolve against every item
    // actually on the order, not just the one row that happened to carry
    // the shared delivery_instructions text).
    const { data: items, error: itemsErr } = await supabase
      .from('order_items').select('id, sales_order_id, item_name, description, delivery_instructions')
      .in('sales_order_id', candidateIds);
    if (itemsErr) throw new Error(itemsErr.message);

    // Every item on one order shares the same checkout-level note (see
    // place-order) — one lookup per order is enough for the note itself;
    // the full row list per order is kept too, for item_instructions.
    const notesByOrder = new Map<string, string>();
    const itemRowsByOrder = new Map<string, { id: string; item_name: string; description: string | null }[]>();
    for (const row of items ?? []) {
      const id = row.sales_order_id as string;
      const text = ((row.delivery_instructions as string) || '').trim();
      if (text && !notesByOrder.has(id)) notesByOrder.set(id, text);
      if (!itemRowsByOrder.has(id)) itemRowsByOrder.set(id, []);
      itemRowsByOrder.get(id)!.push({ id: row.id as string, item_name: row.item_name as string, description: row.description as string | null });
    }

    // Orders with no delivery_instructions at all (nothing typed at
    // checkout) have nothing to extract — mark them checked right away
    // without spending a Claude call on them. Everything else goes to
    // Claude, even notes with no obvious time wording — no pre-filter.
    const toProcess = [...notesByOrder];
    const skip = candidateIds.filter(id => !notesByOrder.has(id));
    if (skip.length) {
      await supabase.from('orders')
        .update({ delivery_window_checked_at: new Date().toISOString() })
        .in('sales_order_id', skip);
    }

    const updated: string[] = [];
    const errors: Array<{ sales_order_id: string; error: string }> = [];

    for (const [salesOrderId, notes] of toProcess) {
      try {
        const rows = itemRowsByOrder.get(salesOrderId) ?? [];
        const itemNames = [...new Set(rows.map(r => r.item_name))];
        const { deliver_by, deliver_after, item_instructions } = await extractDeliveryWindow(notes, itemNames);

        // Appended, never overwritten — a storefront order's description
        // can already hold a mode prefix / the customer's own per-item
        // note from checkout (see place-order). Every row matching that
        // item name on this order gets it (almost always exactly one).
        for (const { item_name, instruction } of item_instructions) {
          for (const row of rows.filter(r => r.item_name === item_name)) {
            const newDescription = [row.description?.trim() || '', instruction].filter(Boolean).join(' · ');
            const { error: descErr } = await supabase.from('order_items')
              .update({ description: newDescription }).eq('id', row.id);
            if (descErr) throw new Error(descErr.message);
          }
        }

        const { error } = await supabase.from('orders')
          .update({ deliver_by, deliver_after, delivery_window_checked_at: new Date().toISOString() })
          .eq('sales_order_id', salesOrderId);
        if (error) throw new Error(error.message);
        if (deliver_by || deliver_after || item_instructions.length) updated.push(salesOrderId);
      } catch (e: any) {
        // Left un-checked on purpose — picked up again next run instead of
        // silently losing a real deadline to a transient Claude/DB error.
        errors.push({ sales_order_id: salesOrderId, error: e.message });
      }
    }

    return new Response(
      JSON.stringify({ checked: skip.length + toProcess.length, updated, errors }),
      { headers: { ...CORS, 'Content-Type': 'application/json' } },
    );

  } catch (err: any) {
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 400, headers: { ...CORS, 'Content-Type': 'application/json' } },
    );
  }
});
