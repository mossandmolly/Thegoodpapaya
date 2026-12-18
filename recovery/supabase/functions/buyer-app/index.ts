import { createClient } from "npm:@supabase/supabase-js@2";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const BUCKET = "buyer-payment-proofs";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, authorization, apikey, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

let settingsCache: Record<string, string> | null = null;
let settingsAt = 0;
async function settings() {
  if (settingsCache && Date.now() - settingsAt < 60000) return settingsCache;
  settingsAt = Date.now();
  const { data } = await sb.from("buyer_app_settings").select("key,value");
  settingsCache = Object.fromEntries((data ?? []).map((r: any) => [r.key, r.value]));
  return settingsCache;
}
function istNow() {
  const d = new Date(Date.now() + 330 * 60000);
  return { date: d.toISOString().slice(0, 10), hour: d.getUTCHours(), min: d.getUTCMinutes() };
}
const round2 = (n: number) => Math.round(n * 100) / 100;
// Purchases tab source tags are KR, Huskur and Local.
function srcFor(m: unknown) {
  const t = String(m || "").trim();
  if (/^kr\b/i.test(t)) return "KR";
  if (/^huskur/i.test(t)) return "Huskur";
  if (/^local/i.test(t)) return "Local";
  return t || "Buyer app";
}
function statusFor(_method: string, hasShot: boolean, written: number, shotAmt: number | null) {
  if (!hasShot) return "pending";
  if (shotAmt === null || shotAmt === undefined) return "pending";
  return Math.abs(Number(shotAmt) - written) <= 1 ? "green" : "red";
}

const EXP_TAG = " · buyer app";
const EXP_DEFAULT = ["Transport", "Packaging", "Housekeeping", "Other"];
async function expenseCats(): Promise<string[]> {
  const { data } = await sb.from("daily_expenses").select("category").order("date", { ascending: false }).limit(3000);
  const n: Record<string, number> = {};
  (data ?? []).forEach((r: any) => { const c = String(r.category || "").trim(); if (c) n[c] = (n[c] || 0) + 1; });
  EXP_DEFAULT.forEach(c => { if (!(c in n)) n[c] = 0; });
  return Object.keys(n).sort((a, b) => (a === "Other" ? 1 : 0) - (b === "Other" ? 1 : 0) || n[b] - n[a]);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  let body: any;
  try { body = await req.json(); } catch { return json({ error: "bad json" }, 400); }
  const s = await settings();
  const action = body.action;

  const isBuyer = body.pin && String(body.pin) === s.buyer_pin;
  const isOwner = body.key && String(body.key) === s.owner_key;

  if (action === "login") {
    if (!isBuyer) { await new Promise(r => setTimeout(r, 1500)); return json({ error: "Wrong PIN" }, 401); }
    return json({ ok: true });
  }

  if (action === "catalog") {
    if (!isBuyer && !isOwner) { await new Promise(r => setTimeout(r, 1500)); return json({ error: "Wrong PIN" }, 401); }
    const { data, error } = await sb.from("catalog")
      .select("id,item_name,unit,default_unit,sold_by_piece,sold_by_box,category,active")
      .order("item_name");
    if (error) return json({ error: error.message }, 500);
    const items = (data ?? []).map((c: any) => ({
      id: c.id, name: c.item_name, category: c.category, active: c.active,
      unit: c.sold_by_box ? "box" : (c.default_unit || c.unit || "kg") === "piece" ? "pc" : (c.default_unit || c.unit || "kg"),
    }));
    return json({ items });
  }

  if (action === "submit") {
    if (!isBuyer) { await new Promise(r => setTimeout(r, 1500)); return json({ error: "Wrong PIN" }, 401); }
    const buyer = String(body.buyer_name || "").trim();
    const method = body.method === "cash" ? "cash" : "upi";
    const lines = Array.isArray(body.lines) ? body.lines : [];
    if (!buyer) return json({ error: "Buyer name missing" }, 400);
    if (!lines.length) return json({ error: "No items" }, 400);
    for (const l of lines) {
      if (!String(l.item_name || "").trim() || !(Number(l.qty) > 0) || !(Number(l.cost) >= 0) || !l.unit)
        return json({ error: "Each item needs a name, quantity, unit and cost" }, 400);
    }

    if (body.client_ref) {
      const { data: ex } = await sb.from("buyer_payments").select("id").eq("client_ref", body.client_ref).maybeSingle();
      if (ex) return json({ ok: true, id: ex.id, duplicate: true });
    }

    const now = istNow();
    const pdate = /^\d{4}-\d{2}-\d{2}$/.test(body.purchase_date || "") ? body.purchase_date : now.date;
    const reasons: string[] = [];
    if (pdate < now.date) reasons.push(`recorded on ${now.date} for ${pdate}`);
    if (now.hour >= 18) reasons.push(`recorded after 6 PM (${String(now.hour).padStart(2,"0")}:${String(now.min).padStart(2,"0")})`);
    const written = round2(lines.reduce((a: number, l: any) => a + Number(l.cost), 0));

    let shotPath: string | null = null;
    const proof = body.screenshot_b64 || body.bill_b64;
    if (proof) {
      const type = String(body.screenshot_type || "image/jpeg");
      const ext = type.includes("png") ? "png" : type.includes("webp") ? "webp" : "jpg";
      const bytes = Uint8Array.from(atob(String(proof).replace(/^data:[^,]+,/, "")), c => c.charCodeAt(0));
      shotPath = `${pdate}/${crypto.randomUUID()}.${ext}`;
      const up = await sb.storage.from(BUCKET).upload(shotPath, bytes, { contentType: type, upsert: false });
      if (up.error) return json({ error: "Screenshot upload failed: " + up.error.message }, 500);
    }

    const lineMk = (l: any) => String(l.market || body.market || "").trim() || null;
    const mks = [...new Set(lines.map(lineMk).filter(Boolean))];
    const payMarket = mks.length ? mks.join(", ") : null;
    const { data: pay, error: pe } = await sb.from("buyer_payments").insert({
      buyer_name: buyer,
      seller_name: (body.seller_name || "").trim() || null,
      market: payMarket,
      purchase_date: pdate, method, screenshot_path: shotPath, written_total: written,
      check_status: statusFor(method, !!shotPath, written, null),
      check_note: !shotPath ? (method === "upi" ? "No screenshot" : "No bill photo") : null,
      is_late: reasons.length > 0, late_reason: reasons.join("; ") || null,
      client_ref: body.client_ref || null,
    }).select("id").single();
    if (pe) return json({ error: pe.message }, 500);

    const rows = lines.map((l: any) => ({
      payment_id: pay.id, catalog_id: l.catalog_id || null, item_name: String(l.item_name).trim(),
      qty: Number(l.qty), unit: String(l.unit), cost: round2(Number(l.cost)), purchase_date: pdate,
      market: lineMk(l),
    }));
    const { data: saved, error: le } = await sb.from("buyer_purchase_lines").insert(rows).select("id,catalog_id,item_name,qty,unit,cost,purchase_date,market");
    if (le) { await sb.from("buyer_payments").delete().eq("id", pay.id); return json({ error: le.message }, 500); }

    // Same purchases table the Purchases tab uses (stock_purchases). The buyer's quantity goes in
    // bought_qty; qty (stock that arrived) stays 0, so Stock tab totals don't change.
    let purchasesSaved = true;
    try {
      const ids = [...new Set((saved ?? []).map((l: any) => l.catalog_id).filter(Boolean))];
      const cat: Record<string, any> = {};
      if (ids.length) {
        const { data: cs } = await sb.from("catalog").select("id,item_name,piece_approx_kg,box_approx_kg").in("id", ids);
        (cs ?? []).forEach((c: any) => { cat[c.id] = c; });
      }
      const sp = (saved ?? []).map((l: any) => {
        const c = l.catalog_id ? cat[l.catalog_id] : null;
        const q = Number(l.qty);
        let bq = q;
        if (l.unit === "pc" && c?.piece_approx_kg) bq = q * Number(c.piece_approx_kg);
        else if (l.unit === "box" && c?.box_approx_kg) bq = q * Number(c.box_approx_kg);
        return {
          item_name: c?.item_name || l.item_name, date: l.purchase_date, qty: 0,
          bought_qty: Math.round(bq * 1000) / 1000, cost: l.cost,
          source: srcFor(l.market || body.market), buyer_line_id: l.id,
        };
      });
      const { error: se } = await sb.from("stock_purchases").insert(sp);
      if (se) { purchasesSaved = false; console.error("stock_purchases insert failed", se.message); }
    } catch (e) { purchasesSaved = false; console.error("stock_purchases insert failed", String(e)); }
    return json({ ok: true, id: pay.id, late: reasons.length > 0, late_reason: reasons.join("; "), purchases_saved: purchasesSaved });
  }

  if (action === "rate_sheet") {
    if (!isBuyer) { await new Promise(r => setTimeout(r, 1500)); return json({ error: "Wrong PIN" }, 401); }
    const buyer = String(body.buyer_name || "").trim();
    if (!buyer || !body.photo_b64) return json({ error: "Name and photo needed" }, 400);
    if (body.client_ref) {
      const { data: ex } = await sb.from("buyer_rate_sheets").select("id").eq("client_ref", body.client_ref).maybeSingle();
      if (ex) return json({ ok: true, id: ex.id, duplicate: true });
    }
    const now = istNow();
    const d = /^\d{4}-\d{2}-\d{2}$/.test(body.sheet_date || "") ? body.sheet_date : now.date;
    const type = String(body.photo_type || "image/jpeg");
    const ext = type.includes("png") ? "png" : type.includes("webp") ? "webp" : "jpg";
    const bytes = Uint8Array.from(atob(String(body.photo_b64).replace(/^data:[^,]+,/, "")), c => c.charCodeAt(0));
    const path = `rates/${d}/${crypto.randomUUID()}.${ext}`;
    const up = await sb.storage.from(BUCKET).upload(path, bytes, { contentType: type, upsert: false });
    if (up.error) return json({ error: "Photo upload failed: " + up.error.message }, 500);
    const { data, error } = await sb.from("buyer_rate_sheets").insert({
      buyer_name: buyer, market: (body.market || "").trim() || null, sheet_date: d, photo_path: path, client_ref: body.client_ref || null,
    }).select("id").single();
    if (error) return json({ error: error.message }, 500);
    return json({ ok: true, id: data.id });
  }

  if (action === "day") {
    if (!isBuyer) { await new Promise(r => setTimeout(r, 1500)); return json({ error: "Wrong PIN" }, 401); }
    const d = /^\d{4}-\d{2}-\d{2}$/.test(body.date || "") ? body.date : istNow().date;
    const { data: pays, error } = await sb.from("buyer_payments")
      .select("id,client_ref,buyer_name,market,method,written_total,screenshot_path,check_status,is_late,created_at,buyer_purchase_lines(id,catalog_id,item_name,qty,unit,cost,market,edited_at,edit_note,created_at)")
      .eq("purchase_date", d).order("created_at", { ascending: true });
    if (error) return json({ error: error.message }, 500);
    const { count } = await sb.from("buyer_rate_sheets").select("id", { count: "exact", head: true }).eq("sheet_date", d);
    const out = (pays ?? []).map((p: any) => ({
      id: p.id, client_ref: p.client_ref, buyer_name: p.buyer_name, market: p.market, method: p.method, total: Number(p.written_total),
      proof: !!p.screenshot_path, status: p.screenshot_path ? p.check_status : "yellow", late: p.is_late, at: p.created_at,
      lines: (p.buyer_purchase_lines ?? []).sort((a: any, b: any) => a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : String(a.id) < String(b.id) ? -1 : 1),
    }));
    const { data: stk } = await sb.from("stock_purchases").select("id,item_name,qty,cost,source")
      .eq("date", d).is("buyer_line_id", null).order("item_name", { ascending: true }).limit(1000);
    const stock = (stk ?? []).map((r: any) => ({ id: r.id, item_name: r.item_name, qty: r.qty == null ? null : Number(r.qty), cost: r.cost == null ? null : Number(r.cost), source: r.source || "" }));
    const { data: exs } = await sb.from("daily_expenses").select("id,category,description,amount,created_at")
      .eq("date", d).order("created_at", { ascending: true }).limit(500);
    const expenses = (exs ?? []).map((r: any) => ({ id: r.id, category: r.category, description: r.description || "", amount: Number(r.amount), mine: String(r.description || "").endsWith(EXP_TAG) }));
    return json({ date: d, payments: out, rate_sheets: count ?? 0, stock, expenses, expense_cats: await expenseCats() });
  }

  if (action === "add_expense") {
    if (!isBuyer) { await new Promise(r => setTimeout(r, 1500)); return json({ error: "Wrong PIN" }, 401); }
    const d = String(body.date || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d > istNow().date) return json({ error: "Pick a day up to today" }, 400);
    const cats = await expenseCats();
    const cat = cats.find(c => c.toLowerCase() === String(body.category || "").trim().toLowerCase());
    if (!cat) return json({ error: "Pick a type from the list" }, 400);
    const amount = round2(Number(body.amount));
    if (!(amount > 0) || amount > 100000) return json({ error: "Type the amount in rupees" }, 400);
    const who = String(body.buyer_name || "").trim().slice(0, 40) || "Buyer";
    const note = String(body.note || "").trim().slice(0, 120);
    const description = (note ? note + " · " : "") + who + EXP_TAG;
    const since = new Date(Date.now() - 2 * 60000).toISOString();
    const { data: dup } = await sb.from("daily_expenses").select("id").eq("date", d).eq("category", cat)
      .eq("description", description).eq("amount", amount).gte("created_at", since).limit(1);
    if (dup && dup.length) return json({ ok: true, id: dup[0].id, duplicate: true });
    const { data, error } = await sb.from("daily_expenses").insert({ date: d, category: cat, description, amount }).select("id").single();
    if (error) return json({ error: error.message }, 500);
    return json({ ok: true, id: data.id });
  }

  if (action === "delete_expense") {
    if (!isBuyer) { await new Promise(r => setTimeout(r, 1500)); return json({ error: "Wrong PIN" }, 401); }
    const { data: old } = await sb.from("daily_expenses").select("id,description").eq("id", body.id).maybeSingle();
    if (!old) return json({ error: "That expense was not found. Refresh the page." }, 404);
    if (!String(old.description || "").endsWith(EXP_TAG)) return json({ error: "Only expenses added on this page can be removed here" }, 403);
    const { error } = await sb.from("daily_expenses").delete().eq("id", old.id);
    if (error) return json({ error: error.message }, 500);
    return json({ ok: true });
  }

  if (action === "edit_line" || action === "delete_line") {
    if (!isBuyer) { await new Promise(r => setTimeout(r, 1500)); return json({ error: "Wrong PIN" }, 401); }
    const who = String(body.buyer_name || "").trim() || "Buyer";
    const { data: old } = await sb.from("buyer_purchase_lines").select("*").eq("id", body.line_id).maybeSingle();
    if (!old) return json({ error: "That row was not found. Refresh the page." }, 404);
    const before = { item_name: old.item_name, qty: Number(old.qty), unit: old.unit, cost: Number(old.cost), market: old.market };
    if (action === "delete_line") {
      await sb.from("stock_purchases").delete().eq("buyer_line_id", old.id);
      const { error: de } = await sb.from("buyer_purchase_lines").delete().eq("id", old.id);
      if (de) return json({ error: de.message }, 500);
      await sb.from("buyer_line_edits").insert({ line_id: old.id, payment_id: old.payment_id, action: "delete", before, after: null, edited_by: who });
    } else {
      const item = String(body.item_name || "").trim(), qty = Number(body.qty), cost = Number(body.cost), unit = String(body.unit || "").trim();
      const market = String(body.market || "").trim() || null;
      if (!item || !(qty > 0) || !(cost >= 0) || !unit) return json({ error: "Each item needs a name, quantity, unit and cost" }, 400);
      let catId = body.catalog_id || null;
      if (!catId) {
        const { data: m } = await sb.from("catalog").select("id").ilike("item_name", item).limit(1);
        catId = m && m[0] ? m[0].id : null;
      }
      const after = { item_name: item, qty, unit, cost: round2(cost), market };
      const changed = Object.keys(after).filter(k => String((before as any)[k] ?? "") !== String((after as any)[k] ?? ""));
      if (!changed.length) return json({ ok: true, unchanged: true });
      const note = "Edited by " + who + ". Was " + before.item_name + " " + before.qty + " " + before.unit + " ₹" + before.cost + (before.market ? " · " + before.market : "");
      const { error: ue } = await sb.from("buyer_purchase_lines").update({
        item_name: item, catalog_id: catId, qty, unit, cost: round2(cost), market, edited_at: new Date().toISOString(),
        edit_note: old.edit_note ? note + " (earlier: " + String(old.edit_note).replace(/^Edited by [^.]*\. /, "") + ")" : note,
      }).eq("id", old.id);
      if (ue) return json({ error: ue.message }, 500);
      let c: any = null;
      if (catId) { const { data: cs } = await sb.from("catalog").select("item_name,piece_approx_kg,box_approx_kg").eq("id", catId).maybeSingle(); c = cs; }
      let bq = qty;
      if (unit === "pc" && c?.piece_approx_kg) bq = qty * Number(c.piece_approx_kg);
      else if (unit === "box" && c?.box_approx_kg) bq = qty * Number(c.box_approx_kg);
      const spRow = { item_name: c?.item_name || item, bought_qty: Math.round(bq * 1000) / 1000, cost: round2(cost), source: srcFor(market) };
      const { data: ex } = await sb.from("stock_purchases").select("id").eq("buyer_line_id", old.id).maybeSingle();
      if (ex) await sb.from("stock_purchases").update(spRow).eq("id", ex.id);
      else await sb.from("stock_purchases").insert({ ...spRow, date: old.purchase_date, qty: 0, buyer_line_id: old.id });
      await sb.from("buyer_line_edits").insert({ line_id: old.id, payment_id: old.payment_id, action: "edit", before, after, edited_by: who });
    }
    // Keep the payment's total, markets and screenshot check in step with its rows.
    const { data: pay } = await sb.from("buyer_payments").select("*").eq("id", old.payment_id).maybeSingle();
    const { data: rest } = await sb.from("buyer_purchase_lines").select("cost,market").eq("payment_id", old.payment_id);
    if (pay && rest && rest.length) {
      const tot = round2(rest.reduce((a: number, l: any) => a + Number(l.cost), 0));
      const mks = [...new Set(rest.map((l: any) => l.market).filter(Boolean))];
      const upd: any = { written_total: tot, market: mks.length ? mks.join(", ") : pay.market };
      if (pay.screenshot_amount !== null && pay.screenshot_amount !== undefined) {
        upd.check_status = statusFor(pay.method, !!pay.screenshot_path, tot, Number(pay.screenshot_amount));
        if (upd.check_status === "red") upd.check_note = `Screenshot ₹${pay.screenshot_amount} vs written ₹${tot}`;
        else upd.check_note = null;
      }
      await sb.from("buyer_payments").update(upd).eq("id", pay.id);
    } else if (pay && rest && !rest.length) {
      await sb.from("buyer_payments").update({ written_total: 0, check_note: "All rows deleted by " + who }).eq("id", pay.id);
    }
    return json({ ok: true });
  }

  if (action === "review") {
    if (!isOwner) { await new Promise(r => setTimeout(r, 1500)); return json({ error: "Wrong key" }, 401); }
    const from = body.date_from || istNow().date, to = body.date_to || from;
    const { data: pays, error } = await sb.from("buyer_payments")
      .select("*, buyer_purchase_lines(*)").gte("purchase_date", from).lte("purchase_date", to)
      .order("created_at", { ascending: false });
    if (error) return json({ error: error.message }, 500);
    const out = [];
    for (const p of pays ?? []) {
      let url = null;
      if (p.screenshot_path) {
        const { data } = await sb.storage.from(BUCKET).createSignedUrl(p.screenshot_path, 3600);
        url = data?.signedUrl ?? null;
      }
      out.push({ ...p, screenshot_url: url, display_status: p.screenshot_path ? p.check_status : "yellow" });
    }
    const { data: weights } = await sb.from("buyer_weight_check2").select("*").gte("date", from).lte("date", to).order("item_name");
    const { data: sheets } = await sb.from("buyer_rate_sheets").select("*").gte("sheet_date", from).lte("sheet_date", to).order("created_at", { ascending: false });
    const rs = [];
    for (const r of sheets ?? []) {
      const { data } = await sb.storage.from(BUCKET).createSignedUrl(r.photo_path, 3600);
      rs.push({ ...r, photo_url: data?.signedUrl ?? null });
    }
    return json({ payments: out, weights: weights ?? [], rate_sheets: rs });
  }

  if (action === "set_check") {
    if (!isOwner) { await new Promise(r => setTimeout(r, 1500)); return json({ error: "Wrong key" }, 401); }
    const { data: p } = await sb.from("buyer_payments").select("*").eq("id", body.payment_id).maybeSingle();
    if (!p) return json({ error: "Not found" }, 404);
    const noProof = body.no_proof === true;
    const amt = noProof || body.screenshot_amount === null || body.screenshot_amount === undefined || body.screenshot_amount === "" ? null : Number(body.screenshot_amount);
    const st = noProof ? "red" : statusFor(p.method, !!p.screenshot_path, Number(p.written_total), amt);
    const note = noProof ? (body.note ?? "The attached screenshot does not show payment proof for these amounts")
      : (body.note ?? (st === "red" && amt !== null ? `Screenshot ₹${amt} vs written ₹${p.written_total}` : null));
    const { error } = await sb.from("buyer_payments").update({
      screenshot_amount: amt, check_status: st, check_note: note, checked_at: new Date().toISOString(),
    }).eq("id", p.id);
    if (error) return json({ error: error.message }, 500);
    return json({ ok: true, check_status: st });
  }

  return json({ error: "unknown action" }, 400);
});
