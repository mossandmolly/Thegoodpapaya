// Accounts panel: one page that calls the accounts-recon edge function.
// Run on Railway (Bun) like the buyer app. Routes: "/" panel, "/health".
const PAGE = String.raw`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Payment reminders &middot; theGoodPapaya</title>
<style>
  :root { --g:#1f7a3a; --a:#b26a00; --r:#b3261e; --m:#666; --b:#e3e3e3; --bg:#f7f7f5; }
  * { box-sizing: border-box; }
  body { margin:0; font:15px/1.4 -apple-system, system-ui, Segoe UI, Roboto, sans-serif; background:var(--bg); color:#222; }
  header { position:sticky; top:0; z-index:5; background:#fff; border-bottom:1px solid var(--b); padding:10px 14px; }
  h1 { font-size:18px; margin:0 0 6px; }
  .bar { display:flex; gap:8px; flex-wrap:wrap; align-items:center; }
  button { font:inherit; border:1px solid #bbb; background:#fff; border-radius:8px; padding:6px 10px; cursor:pointer; }
  button.p { background:var(--g); color:#fff; border-color:var(--g); }
  button:disabled { opacity:.5; cursor:default; }
  input, select, textarea { font:inherit; border:1px solid #bbb; border-radius:8px; padding:6px 8px; }
  .tabs button.on { background:#222; color:#fff; border-color:#222; }
  .ages button { text-align:left; line-height:1.25; }
  .ages button small { display:block; font-size:11px; opacity:.8; }
  .muted { color:var(--m); font-size:13px; }
  .warn { background:#fff4e0; border:1px solid #f0c27a; color:#6b4200; padding:8px 10px; border-radius:8px; margin:8px 0 0; }
  .dry { background:#eef3ff; border:1px solid #a9bdf5; color:#20306b; padding:8px 10px; border-radius:8px; margin:8px 0 0; }
  main { padding:10px 14px 60px; max-width:1300px; margin:0 auto; }
  .split { display:grid; grid-template-columns:minmax(320px, 2fr) 3fr; gap:14px; align-items:start; margin-top:10px; }
  #listWrap { background:#fff; border:1px solid var(--b); border-radius:12px; overflow:hidden; }
  #list { font-size:14px; }
  #list th { background:#fafafa; position:sticky; top:0; }
  #list th button { border:0; background:none; padding:0; font-weight:600; font-size:13px; }
  #list td, #list th { padding:7px 8px; }
  #list .num { text-align:right; white-space:nowrap; }
  #list tr.row { cursor:pointer; }
  #list tr.row:hover { background:#f3f3f0; }
  #list tr.sel, #list tr.sel:hover { background:#ececea; }
  #list tr.cy, #list tr.cy:hover { background:#fff3c4; }
  #list tr.cb, #list tr.cb:hover { background:#dde9fb; }
  #list tr.sel td:first-child { box-shadow:inset 4px 0 0 #222; }
  #list .nm { font-weight:600; }
  .dot { display:inline-block; font-size:11px; border-radius:5px; padding:0 5px; margin:2px 3px 0 0; }
  #detail { position:sticky; overflow:auto; }
  #detail .card { margin-top:0; }
  .back { display:none; margin-bottom:8px; }
  @media (max-width:760px) {
    .split { display:block; }
    body.open #listWrap { display:none; }
    body:not(.open) #detail { display:none; }
    #detail { position:static; max-height:none !important; }
    .back { display:inline-block; }
  }
  .card { background:#fff; border:1px solid var(--b); border-radius:12px; padding:10px 12px; margin:10px 0; }
  .top { display:flex; justify-content:space-between; gap:10px; align-items:baseline; }
  .name { font-weight:600; font-size:16px; }
  .amt { font-weight:700; font-size:16px; white-space:nowrap; }
  .inv { font-size:13px; color:#444; margin:4px 0; }
  .iv { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:3px 0; border-bottom:1px dashed #eee; }
  .iv button { font-size:12px; padding:3px 8px; }
  .ofd-no { display:block; margin:4px 0 6px; padding:6px 8px; border-radius:6px; background:#fde7e5; color:#b3140a; border:2px solid #d93025; font-weight:800; font-size:15px; letter-spacing:.3px; }
  .ofd-no small { display:block; font-weight:600; font-size:12px; letter-spacing:0; color:#8a1c14; }
  .ofd-ok { display:inline-block; margin-left:6px; padding:1px 6px; border-radius:6px; background:#e3f4e8; color:#145c2b; font-weight:700; font-size:12px; }
  .mpa table { border-collapse:collapse; width:100%; margin:6px 0; } .mpa td { padding:2px 4px; border-bottom:1px dashed #e2e2e2; } .mpa .bad { color:#8a1c14; } .mpa .ok { color:#145c2b; }
  .mp { background:#f6f8f4; border:1px solid #dfe6d8; border-radius:6px; padding:8px; margin:4px 0 8px; font-size:13px; }
  .mp select, .mp input { font-size:13px; padding:4px; margin:4px 4px 4px 0; }
  .mp input { width:60%; }
  .flag { display:inline-block; font-size:12px; border-radius:6px; padding:2px 6px; margin:4px 4px 0 0; }
  .f-a { background:#fff1d6; color:#7a4b00; } .f-g { background:#e3f4e8; color:#145c2b; } .f-r { background:#fde7e5; color:#8a1c14; } .f-m { background:#eee; color:#444; } .f-y { background:#fff3c4; color:#6b5200; } .f-b { background:#dde9fb; color:#1a3f7a; }
  textarea.msg { width:100%; min-height:74px; margin:6px 0; background:#fafafa; resize:vertical; }
  .acts { display:flex; gap:6px; flex-wrap:wrap; }
  label.instr { display:flex; flex-direction:column; gap:3px; margin-top:8px; }
  label.instr input { width:100%; box-sizing:border-box; padding:7px 8px; font-size:14px; }
  #login { max-width:340px; margin:60px auto; background:#fff; border:1px solid var(--b); border-radius:12px; padding:18px; }
  #login input { width:100%; margin:6px 0 10px; }
  .err { color:var(--r); font-size:14px; min-height:18px; }
  table { border-collapse:collapse; width:100%; font-size:13px; }
  td, th { border-bottom:1px solid var(--b); padding:5px 4px; text-align:left; vertical-align:top; }
  .hide { display:none; }
  .views { margin-bottom:8px; }
  #recWrap { background:#fff; border:1px solid var(--b); border-radius:12px; overflow:auto; margin-top:10px; }
  #rec { font-size:14px; }
  #rec th { background:#fafafa; }
  #rec th button { border:0; background:none; padding:0; font-weight:600; font-size:13px; }
  #rec td, #rec th { padding:7px 8px; }
  #rec .num { text-align:right; white-space:nowrap; }
  input[type=date] { padding:5px 6px; }
  .hrow { display:grid; grid-template-columns:1fr auto 1fr; align-items:center; gap:8px; margin-bottom:8px; }
  .hrow h1 { margin:0; font-size:16px; color:#555; }
  .hrow .views { margin-bottom:0; justify-content:center; flex-wrap:nowrap; }
  .views button { font-size:16px; font-weight:600; padding:9px 18px; border-radius:10px; position:relative; }
  .badge { position:absolute; top:-8px; right:-8px; min-width:22px; height:22px; padding:0 6px; border-radius:11px; background:#e41e3f; color:#fff; font-size:12px; font-weight:700; line-height:22px; text-align:center; border:2px solid #fff; }
  @media (max-width:760px) { .hrow { grid-template-columns:1fr; justify-items:center; } .hrow h1 { display:none; } .views button { font-size:14px; padding:8px 11px; } }
  button.mini { font-size:12px; padding:2px 7px; margin:2px 2px 0 0; }
  .ocname { font-weight:600; font-size:16px; width:300px; max-width:100%; }
  .oc .ocgrid { display:grid; grid-template-columns:minmax(200px,1fr) 2fr; gap:10px; margin-top:8px; align-items:start; }
  .raw { white-space:pre-wrap; background:#fafafa; border:1px solid #eee; border-radius:8px; padding:8px; font-size:13px; }
  .raw hr { border:0; border-top:1px dashed #ccc; margin:6px 0; }
  .ol td, .ol th { border-bottom:0; padding:3px 4px; }
  .ol tr.lf td { border-bottom:1px dashed #eee; padding-top:0; font-size:12px; color:#666; }
  .ol input { font-size:13px; padding:3px 5px; width:100%; }
  .ol input[type=checkbox] { width:auto; }
  .ol input.q { width:72px; }
  .ol tr.off { opacity:.45; }
  .nw { white-space:nowrap; }
  #dmText { width:100%; min-height:90px; margin:6px 0; }
  @media (max-width:760px) { .oc .ocgrid { display:block; } .raw { margin-bottom:8px; } }
  .sm { display:none; }
  details.rawd > summary { cursor:pointer; font-size:13px; color:#555; margin-bottom:4px; }
  .ricon { display:none; }
  /* Phone layout (Somya, Dec 18): compact header, chips that scroll sideways, list rows as full-width cards. */
  @media (max-width:760px) {
    html, body { max-width:100%; overflow-x:hidden; }
    .lg { display:none; } .sm { display:inline; }
    header { position:static; padding:8px 10px; }
    main { padding:8px 10px 60px; }
    .hrow { margin-bottom:6px; }
    .hrow .views { width:100%; display:grid; grid-template-columns:1fr 1fr 1fr; gap:6px; }
    .views button { font-size:14px; padding:8px 4px; border-radius:9px; }
    .badge { top:-7px; right:-5px; min-width:20px; height:20px; line-height:20px; font-size:11px; }
    input, select, textarea { font-size:16px; } /* stops the phone zooming in on tap */
    #remHead .rrow { flex-wrap:nowrap; }
    #stamp { font-size:12px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; flex:1; min-width:0; }
    #refresh { padding:5px 10px; font-size:14px; }
    #remHead .rtop { margin-top:6px !important; }
    #remHead .rtop .tabs { flex-wrap:nowrap; gap:5px; width:100%; }
    #remHead .rtop .tabs button { flex:1; padding:6px 4px; font-size:13px; white-space:nowrap; }
    #q { flex:1 1 100% !important; padding:7px 9px; }
    #remHead .agerow { margin-top:6px !important; }
    .agerow .ages { width:100%; min-width:0; }
    .ages { flex-wrap:nowrap !important; overflow-x:auto; -webkit-overflow-scrolling:touch; padding-bottom:4px; scrollbar-width:none; }
    .ages::-webkit-scrollbar { display:none; }
    .ages button { flex:0 0 auto; padding:5px 9px; font-size:13px; border-radius:16px; white-space:nowrap; }
    .ages button small { font-size:11px; }
    #sum { font-size:12px; margin-top:4px !important; }
    #listWrap { border-radius:10px; }
    #list, #list tbody { display:block; }
    #list tr { display:grid; grid-template-columns:1fr auto; column-gap:10px; border-bottom:1px solid var(--b); padding:8px 10px; }
    #list tr:first-child { display:flex; gap:14px; padding:6px 10px; background:#fafafa; }
    #list td, #list th { display:block; border:0; padding:0; }
    #list tr.row td:first-child { grid-column:1 / -1; margin-bottom:3px; }
    #list tr.row td:nth-child(2) { color:#444; font-size:13px; }
    #list tr.row td:nth-child(2) .muted { display:inline; margin-left:4px; }
    #list tr.row td.num { text-align:right; font-weight:700; font-size:15px; }
    #list tr.row td.num .muted { font-weight:400; font-size:12px; }
    #list tr.sel td:first-child { box-shadow:none; }
    #list .nm { font-size:15px; }
    .card { padding:10px; }
    .acts { gap:8px; }
    .acts button { flex:1 1 auto; padding:10px 12px; font-size:15px; }
    .iv button { padding:6px 10px; font-size:13px; }
    .mp select, .mp input { font-size:16px; } .mp input { width:100%; }
    .back { padding:8px 12px; }
    #recHead .bar { gap:6px; }
    #recHead input[type=date] { width:9.5em; }
    #rec { font-size:13px; }
    #newHead .bar { gap:6px; }
    .ocname { width:100%; font-size:16px; }
    .ol, .ol tbody { display:block; }
    .ol tr:first-child { display:none; }
    .ol tr.li { display:grid; grid-template-columns:26px 1fr 112px; gap:4px; align-items:center; padding-top:6px; }
    .ol tr.li td:nth-child(4) { grid-column:2 / -1; }
    .ol tr.li td { padding:0; }
    .ol tr.lf { display:block; padding:2px 0 6px 30px; }
    .ol tr.lf td { display:inline; padding:0; }
    .ol input { font-size:16px; padding:6px 7px; }
    .ol input.q { width:64px; }
    .oc .acts { margin-top:10px !important; }
    .oc .acts button.p { flex:1 1 100%; padding:13px; font-size:16px; }
    #dmName { min-width:0 !important; }
    #dmRead { flex:1 1 100%; padding:11px; }
  }
</style>
</head>
<body>
<div id="login">
  <h1>Payment reminders</h1>
  <div class="muted">Enter the panel PIN.</div>
  <input id="pin" type="password" inputmode="text" autocomplete="current-password" placeholder="PIN">
  <input id="who" placeholder="Your name (e.g. Rohit)">
  <button class="p" id="go">Open</button>
  <div class="err" id="lerr"></div>
</div>

<div id="app" class="hide">
<header>
  <div class="hrow">
  <h1 id="htitle">Payment reminders</h1>
  <span class="tabs bar views" id="views">
    <button data-v="rem" class="on">Reminders</button>
    <button data-v="rec">Payments<span class="lg"> recorded</span></button>
    <button data-v="new">New orders<span class="badge hide" id="nbadge"></span></button>
  </span>
  <span></span>
  </div>
  <div id="newHead" class="hide">
    <div class="bar">
      <button class="p" id="nrefresh">Refresh now</button>
      <span class="muted" id="nstamp">Not refreshed yet</span>
    </div>
    <div class="bar" style="margin-top:8px">
      <label class="muted">Delivery date for all <input type="date" id="ndate"></label>
      <button id="npushall" disabled>Push all ready</button>
    </div>
    <div class="muted" id="nsum" style="margin-top:6px"></div>
    <div id="nmsg" style="margin-top:4px;color:var(--g);font-size:13px"></div>
  </div>
  <div id="recHead" class="hide">
    <div class="bar">
      <button id="rprev" title="Previous day">&lt;</button>
      <label class="muted">From <input type="date" id="rfrom"></label>
      <label class="muted">To <input type="date" id="rto"></label>
      <button id="rnext" title="Next day">&gt;</button>
      <button class="p" id="rgo">Show</button>
      <button id="rtoday">Today</button>
      <label class="muted">Show <select id="rtype"><option value="all">All payments</option><option value="site">Pay link (website)</option><option value="recon">Auto recon</option><option value="hand">Manual update</option><option value="none">Not matched</option></select></label>
    </div>
    <div class="bar" style="margin-top:8px"><input id="rq" placeholder="Search name or invoice" style="flex:1;min-width:140px"></div>
    <div class="muted" id="rsum" style="margin-top:6px"></div>
  </div>
  <div id="remHead">
  <div class="bar rrow">
    <button class="p" id="refresh">Refresh</button>
    <span class="muted" id="stamp">Not refreshed yet</span>
  </div>
  <div id="drybox" class="dry hide">Test mode: payments are checked but nothing is written to Zoho, and pay links are not made yet.</div>
  <div id="stale" class="warn hide">The list is more than 30 minutes old. Press Refresh before you send, so anyone who paid drops off.</div>
  <div class="bar rtop" style="margin-top:8px">
    <span class="tabs bar" id="tabs">
      <button data-t="open" class="on">Unpaid</button>
      <button data-t="hold">Held</button>
      <button data-t="skip">Don't remind</button>
    </span>
    <input id="q" placeholder="Search name or invoice" style="flex:1;min-width:140px">
  </div>
  <div class="bar agerow" style="margin-top:8px">
    <span class="tabs bar ages" id="ages">
      <button data-age="0" class="on">All</button>
      <button data-age="10">Today</button>
      <button data-age="1">Pending less than 2 days</button>
      <button data-age="2">Pending 2&ndash;4 days</button>
      <button data-age="4">Pending more than 4 days</button>
    </span>
  </div>
  <div class="muted" id="sum" style="margin-top:6px"></div>
  </div>
</header>
<main>
  <div id="newMain" class="hide">
    <div class="card">
      <div class="name">Paste a DM order</div>
      <textarea id="dmText" placeholder="Paste the customer's WhatsApp message here"></textarea>
      <div class="bar"><input id="dmName" list="sg_dm" placeholder="Customer name with flat, e.g. Apr T6 G603" style="flex:1;min-width:180px"><datalist id="sg_dm"></datalist><button class="p" id="dmRead">Read order</button></div>
      <div class="muted" style="margin-top:6px">Nothing goes in until you press Push order on its card.</div>
    </div>
    <datalist id="catList"></datalist>
    <div id="newList"></div>
    <div class="card"><div class="name">Pushed and cleared (last 24 hours)</div><div id="nlog" style="overflow:auto"></div></div>
  </div>
  <div id="recMain" class="hide"><div id="recWrap"><table id="rec"></table></div></div>
  <div id="remMain">
  <div class="split">
    <div id="listWrap"><table id="list"></table></div>
    <div id="detail"></div>
  </div>
  <div class="card" id="unmatchedBox">
    <div class="top"><div class="name">Payments not matched to an invoice</div><button id="togU">Show</button></div>
    <div class="muted">Razorpay payments (last 14 days) that couldn't be tied to an unpaid Zoho invoice. A customer flagged "may have paid" above has one of these that fits.</div>
    <div id="unmatched" class="hide"></div>
  </div>
  </div>
</main>
</div>

<script>
var API = "https://fykqprogzqcfzrgwlrem.supabase.co/functions/v1/accounts-recon";
var S = { sort: JSON.parse(localStorage.getItem("gpa_sort") || "null") || { k: "old", d: 1 }, sel: null, selIdx: 0, vis: [], pin: localStorage.getItem("gpa_pin") || "", key: "", who: localStorage.getItem("gpa_who") || "", role: "", live: false, data: null, at: 0, tab: "open", age: 0, msgs: {}, mp: {}, mpa: {}, view: "rem", rec: null, rsort: JSON.parse(localStorage.getItem("gpa_rsort") || "null") || { k: "time", d: -1 } };
var qs = new URLSearchParams(location.search);
if (qs.get("key")) { S.key = qs.get("key"); history.replaceState(null, "", location.pathname); }
function $(id) { return document.getElementById(id); }
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
function rupee(n) { return "₹" + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 }); }
function istDay(iso) { return new Date(new Date(iso).getTime() + 19800000).toISOString().slice(0, 10); }
function clock(iso) { return new Date(iso).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" }); }
function nameOf(n) { return String(n || "").toLowerCase().replace(/(^|\s)\S/g, function (c) { return c.toUpperCase(); }); }
function istTime(iso) { var d = new Date(iso); return d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }); }
function todayIST() { return istDay(new Date().toISOString()); }
function daysAgo(day) { return Math.round((Date.parse(todayIST()) - Date.parse(day)) / 86400000); }

function api(body) {
  if (S.key) body.key = S.key; else body.pin = S.pin;
  body.by = S.key ? "Somya" : nameOf(S.who) || "Panel"; // owner key is always Somya; the shared PIN needs a typed name
  return fetch(API, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
    .then(function (r) { return r.json().then(function (j) { if (!r.ok) { var e = new Error(j.error || ("Error " + r.status)); e.status = r.status; throw e; } return j; }); });
}

function login() {
  S.pin = $("pin").value.trim() || S.pin; S.who = $("who").value.trim() || S.who;
  $("lerr").textContent = "";
  if (!S.key && !S.who) { $("login").classList.remove("hide"); $("app").classList.add("hide"); $("lerr").textContent = "Type your name, so the panel can show who sent each reminder."; return; }
  api({ action: "login" }).then(function (j) {
    S.role = j.role; S.live = j.live;
    if (!S.key) localStorage.setItem("gpa_pin", S.pin);
    if (S.who) localStorage.setItem("gpa_who", S.who);
    $("login").classList.add("hide"); $("app").classList.remove("hide");
    $("drybox").classList.toggle("hide", S.live);
    refresh(); pollNew();
  }).catch(function (e) {
    localStorage.removeItem("gpa_pin");
    $("login").classList.remove("hide"); $("app").classList.add("hide");
    $("lerr").textContent = e.status === 401 ? "Wrong PIN." : e.message;
  });
}

function refresh() {
  var b = $("refresh"); b.disabled = true; b.textContent = "Checking Razorpay and Zoho…";
  api({ action: "refresh" }).then(function (j) {
    S.data = j.list; S.at = Date.now(); S.live = j.live; S.msgs = {};
    var rc = j.recon || {}, c = rc.counts || {};
    var newly = (c.applied || 0) + (c.would_apply || 0);
    $("stamp").textContent = "Refreshed " + new Date().toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }) +
      (newly ? " · " + newly + " payment" + (newly > 1 ? "s" : "") + (S.live ? " recorded in Zoho" : " would be recorded in Zoho") : "");
    render();
  }).catch(function (e) { alert("Refresh failed: " + e.message); })
    .then(function () { b.disabled = false; b.textContent = "Refresh"; });
}

function state(r) {
  if (r.skip) return "skip";
  if (r.hold) return "hold";
  return "open";
}
// Yellow: a new invoice whose first link hasn't been marked sent (stays across days).
function newUnsent(r) { return r.invoices.some(function (i) { return i.is_new && !i.sent; }); }
// Today's invoice, or a new one whose first link isn't sent yet: its message says "on its way" only when OFD is done.
function firstSend(i) { return i.date === todayIST() || (i.is_new && !i.sent); }
function needsOfdCheck(r) { return r.invoices.some(function (i) { return firstSend(i) && i.ofd !== true; }); }
// Blue: a reminder was marked sent today (IST); gone the next day.
function sentToday(r) { return !!(r.last_sent && istDay(r.last_sent.at) === todayIST()); }
function tint(r) { return state(r) !== "open" ? "" : newUnsent(r) ? "y" : sentToday(r) ? "b" : ""; }

function sortRows(rows) {
  var k = S.sort.k, d = S.sort.d;
  return rows.slice().sort(function (a, b) {
    var x;
    if (k === "name") x = a.customer.localeCompare(b.customer, "en", { sensitivity: "base", numeric: true });
    else if (k === "amt") x = a.total - b.total;
    else x = a.oldest < b.oldest ? -1 : a.oldest > b.oldest ? 1 : 0;
    if (!x) x = a.customer.localeCompare(b.customer, "en", { numeric: true });
    return d * x;
  });
}

// Age filter (Somya, Dec 18): buckets by invoice date. 2 = pending 2 to 4 days, 4 = pending more than 4 days.
// 10 = today, 1 = yesterday (less than 2 days), 2 = 2 to 4 days, 4 = more than 4 days. No overlap.
function inBucket(day, n) { var a = daysAgo(day); return n === 10 ? a <= 0 : n === 1 ? a === 1 : n === 2 ? (a >= 2 && a <= 4) : n === 4 ? a > 4 : true; }
var AGE_LABEL = { 0: "All unpaid", 10: "Today", 1: "Pending less than 2 days", 2: "Pending 2\u20134 days", 4: "Pending more than 4 days" };
var AGE_SHORT = { 0: "All", 10: "Today", 1: "Under 2 days", 2: "2\u20134 days", 4: "Over 4 days" };
function kRupee(n) { n = Math.round(n); return n >= 1000 ? "₹" + (Math.round(n / 100) / 10).toLocaleString("en-IN") + "k" : "₹" + n; }
function oldInv(r, n) { return n ? r.invoices.filter(function (i) { return inBucket(i.date, n); }) : r.invoices; }
function ageStats(rows, n) {
  var c = 0, ni = 0, amt = 0;
  rows.forEach(function (r) { var o = oldInv(r, n); if (o.length) { c++; ni += o.length; o.forEach(function (i) { amt += i.balance; }); } });
  return { c: c, i: ni, amt: amt };
}

function dm(day) { return day.slice(8, 10) + "/" + day.slice(5, 7); }

function render() {
  var d = S.data; if (!d) return;
  var q = $("q").value.trim().toLowerCase();
  var counts = { open: 0, hold: 0, skip: 0 }, amt = { open: 0 }, ninv = 0, ny = 0, nb = 0;
  d.rows.forEach(function (r) { var s = state(r); counts[s]++; if (s === "open") { amt.open += r.total; ninv += r.invoices.length; var c = tint(r); if (c === "y") ny++; if (c === "b") nb++; } });
  Array.prototype.forEach.call($("tabs").children, function (b) {
    var t = b.getAttribute("data-t"); b.classList.toggle("on", t === S.tab);
    b.textContent = b.textContent.replace(/ \(\d+\)$/, "") + " (" + counts[t] + ")";
  });
  var openRows = d.rows.filter(function (r) { return state(r) === "open"; });
  Array.prototype.forEach.call($("ages").children, function (b) {
    var n = +b.getAttribute("data-age"), st = ageStats(openRows, n);
    b.classList.toggle("on", n === S.age);
    b.innerHTML = '<span class="lg">' + AGE_LABEL[n] + "<small>" + st.c + (st.c === 1 ? " customer · " : " customers · ") + st.i + (st.i === 1 ? " invoice · " : " invoices · ") + rupee(Math.round(st.amt)) + "</small></span>" +
      '<span class="sm">' + AGE_SHORT[n] + "<small>" + st.c + (st.c === 1 ? " customer · " : " customers · ") + st.i + (st.i === 1 ? " invoice · " : " invoices · ") + kRupee(st.amt) + "</small></span>";
  });
  $("sum").innerHTML = '<span class="lg">' + esc(counts.open + (counts.open === 1 ? " customer · " : " customers · ") + ninv + (ninv === 1 ? " invoice · " : " invoices · ") + rupee(Math.round(amt.open)) + " due. " +
    ny + " new to send (yellow), " + nb + " reminder" + (nb === 1 ? "" : "s") + " sent today (blue). Tab counts are customers.") + "</span>" +
    '<span class="sm">' + esc(counts.open + (counts.open === 1 ? " customer · " : " customers · ") + ninv + (ninv === 1 ? " invoice · " : " invoices · ") + rupee(Math.round(amt.open)) + " due · " + ny + " new to send · " + nb + " sent today") + "</span>";
  var vis = sortRows(d.rows.filter(function (r) {
    var s = state(r);
    if (s !== S.tab) return false;
    if (S.age && !oldInv(r, S.age).length) return false;
    if (q && (r.customer + " " + r.invoices.map(function (i) { return i.number; }).join(" ")).toLowerCase().indexOf(q) < 0) return false;
    return true;
  }));
  var idx = -1;
  vis.forEach(function (r, i) { if (r.key === S.sel) idx = i; });
  if (idx < 0) { idx = vis.length ? Math.min(S.selIdx, vis.length - 1) : -1; S.sel = idx >= 0 ? vis[idx].key : null; }
  S.selIdx = Math.max(idx, 0); S.vis = vis;
  function th(k, label, cls) {
    var on = S.sort.k === k;
    return '<th' + (cls ? ' class="' + cls + '"' : "") + '><button data-sort="' + k + '">' + label + (on ? (S.sort.d > 0 ? " ▲" : " ▼") : "") + "</button></th>";
  }
  var html = "<tr>" + th("name", "Customer") + th("old", "Oldest") + th("amt", "Due", "num") + "</tr>";
  vis.forEach(function (r) {
    var s = state(r), age = daysAgo(r.oldest), k = esc(r.key), marks = "", c = tint(r);
    if (c === "y") marks += '<span class="dot f-y">new: send link</span>';
    if (c === "b") marks += '<span class="dot f-b">Reminder sent · ' + esc(nameOf(r.last_sent.by)) + " · " + esc(clock(r.last_sent.at)) + "</span>";
    if (s === "open" && needsOfdCheck(r)) marks += '<span class="dot f-r"><b>check OFD</b></span>';
    if (r.maybe_paid.length) marks += '<span class="dot f-a">may have paid</span>';
    if (s === "hold") marks += '<span class="dot f-a">held</span>';
    if (s === "skip") marks += '<span class="dot f-m">don\'t remind</span>';
    if (!r.phone) marks += '<span class="dot f-r">no phone</span>';
    html += '<tr class="row' + (r.key === S.sel ? " sel" : "") + (c ? " c" + c : "") + '" data-row="' + k + '"><td><div class="nm">' + esc(r.customer) + "</div>" + marks +
      "</td><td>" + dm(r.oldest) + '<div class="muted"><span class="sm">&middot; </span>' + age + (age === 1 ? " day" : " days") + '</div></td><td class="num">' + rupee(r.total) +
      (r.invoices.length > 1 ? '<div class="muted">' + r.invoices.length + " invoices</div>" : "") +
      (S.age && oldInv(r, S.age).length < r.invoices.length ? '<div class="muted">' + rupee(oldInv(r, S.age).reduce(function (t, i) { return t + i.balance; }, 0)) + " " + AGE_LABEL[S.age].toLowerCase() + "</div>" : "") + "</td></tr>";
  });
  if (!vis.length) html += '<tr><td colspan="3" class="muted">Nothing here.</td></tr>';
  $("list").innerHTML = html;
  var sel = S.sel ? row(S.sel) : null;
  $("detail").innerHTML = '<button class="back" data-a="back">← Back to list</button>' +
    (sel ? card(sel, state(sel)) : '<div class="card muted">Pick a customer on the left.</div>');
  var top = document.querySelector("header").offsetHeight + 10;
  $("detail").style.top = top + "px";
  $("detail").style.maxHeight = "calc(100vh - " + (top + 10) + "px)";
  renderUnmatched();
  $("stale").classList.toggle("hide", Date.now() - S.at < 30 * 60000);
}

function mpBox(r, i, m) {
  var k = esc(r.key), id = esc(i.id);
  if (m.loading) return '<div class="mp">Checking Zoho…</div>';
  if (m.err) return '<div class="mp">' + esc(m.err) + ' <button data-a="ipaidx" data-i="' + id + '">Close</button></div>';
  var z = m.z, head = z.zoho_balance > 0
    ? "Zoho shows " + rupee(z.zoho_balance) + " due on " + esc(z.number) + ". Marking it paid records " + rupee(z.zoho_balance) + " in Zoho and shows the invoice as paid on the website."
    : "Zoho already shows " + esc(z.number) + " as paid. This updates the order and the website to match.";
  if (z.paid_links && z.paid_links.length) {
    var pl = z.paid_links[0];
    return '<div class="mp">' + rupee(pl.paid) + " was already paid on " + (pl.kind === "total" ? "the total pay link" : "the pay link") + " that covers " + esc(z.number) +
      ". Press Refresh so that payment is recorded, instead of marking it by hand. " +
      '<button data-a="ipaidx" data-i="' + id + '">Close</button></div>';
  }
  var ol = z.open_links || [], lk = "";
  if (ol.length) {
    var tot = ol.filter(function (l) { return l.kind === "total"; }).length, own = ol.length - tot;
    lk = " It also cancels " + (tot ? "the open total pay link" + (tot > 1 ? "s" : "") : "") + (tot && own ? " and " : "") + (own ? "this invoice's own pay link" : "") + ", so nobody pays the old amount.";
  }
  return '<div class="mp">' + head + lk + (S.live ? "" : " (Test mode: nothing will be written.)") + "<br>" +
    (z.zoho_balance > 0 ? 'Paid by <select id="pm_' + id + '"><option value="online">UPI / bank transfer</option><option value="cash">Cash</option></select>' : "") +
    '<input id="pn_' + id + '" placeholder="Note (e.g. GPay screenshot 18 Dec)"><br>' +
    '<button class="p" data-a="ipaidgo" data-k="' + k + '" data-i="' + id + '">' + (z.zoho_balance > 0 ? "Mark " + rupee(z.zoho_balance) + " paid" : "Mark paid") + "</button> " +
    '<button data-a="ipaidx" data-i="' + id + '">Cancel</button></div>';
}

function mpaBox(r, m) {
  var k = esc(r.key);
  if (m.loading) return '<div class="mp mpa">Checking Zoho for ' + r.invoices.length + ' invoices…</div>';
  var rows = "", tot = 0, n = 0;
  m.items.forEach(function (it) {
    var i = it.inv, d = i.date.slice(8, 10) + "/" + i.date.slice(5, 7), st = "";
    if (it.res) st = it.res.ok ? '<span class="ok">Done</span>' : '<span class="bad">Failed: ' + esc(it.res.err) + "</span>";
    else if (it.err) st = '<span class="bad">Couldn\'t read Zoho: ' + esc(it.err) + "</span>";
    else if (it.skip) st = '<span class="bad">' + esc(it.skip) + "</span>";
    else { st = it.z.zoho_balance > 0 ? rupee(it.z.zoho_balance) : "Already paid in Zoho"; tot += it.z.zoho_balance > 0 ? it.z.zoho_balance : 0; n++; }
    rows += "<tr><td>" + d + "</td><td>" + esc((it.z && it.z.number) || i.number) + "</td><td>" + st + "</td></tr>";
  });
  tot = Math.round(tot * 100) / 100;
  var head = m.done ? (m.failed ? m.failed + " failed. The rest are marked paid." : "All marked paid.") :
    "These invoices will be marked paid one by one, the same way as Mark paid on each: recorded in Zoho, the order and website updated, and old pay links cancelled. Zoho due:";
  var body = '<div class="mp mpa">' + head + "<table><tr><td><b>Date</b></td><td><b>Invoice</b></td><td><b>Zoho due</b></td></tr>" + rows +
    (m.done ? "" : '<tr><td></td><td><b>Total</b></td><td><b>' + rupee(tot) + "</b></td></tr>") + "</table>";
  if (m.done || m.running) return body + (m.running ? "Marking… " + m.running + "</div>" : '<button data-a="apaidx" data-k="' + k + '">Close</button></div>');
  if (!n) return body + 'Nothing here can be marked. <button data-a="apaidx" data-k="' + k + '">Close</button></div>';
  return body + (S.live ? "" : "(Test mode: nothing will be written.)<br>") +
    (tot > 0 ? 'Paid by <select id="apm_' + k + '"><option value="online">UPI / bank transfer</option><option value="cash">Cash</option></select>' : "") +
    '<input id="apn_' + k + '" placeholder="Note (e.g. GPay screenshot 18 Dec)"><br>' +
    '<button class="p" data-a="apaidgo" data-k="' + k + '">Mark all ' + n + " paid" + (tot > 0 ? " (" + rupee(tot) + ")" : "") + "</button> " +
    '<button data-a="apaidx" data-k="' + k + '">Cancel</button></div>';
}

function card(r, s) {
  var invs = r.invoices.map(function (i) {
    var id = esc(i.id), m = S.mp[i.id];
    var fs = firstSend(i);
    var h = '<div class="iv"><span>' + (r.names && r.names.length > 1 ? "<b>" + esc(i.customer) + "</b> · " : "") + esc(i.number) + " · " + i.date.slice(8, 10) + "/" + i.date.slice(5, 7) + " · " + rupee(i.balance) +
      (fs && i.ofd === true ? '<span class="ofd-ok">OFD done</span>' : "") + "</span>" +
      (m ? "" : '<button data-a="ipaid" data-k="' + esc(r.key) + '" data-i="' + id + '">Mark paid</button>') + "</div>";
    if (fs && i.ofd !== true) h += '<div class="ofd-no">CHECK IF OFD DONE<small>' +
      (i.ofd === false ? "Not marked out for delivery yet" : "Can't see the delivery status") +
      ". The message doesn't say \"on its way\". You can still send it.</small></div>";
    if (m) h += mpBox(r, i, m);
    return h;
  }).join("");
  var ma = S.mpa[r.key];
  if (ma) invs += mpaBox(r, ma);
  else if (r.invoices.length > 1) invs += '<div class="iv"><span class="muted">' + r.invoices.length + ' unpaid invoices</span><button data-a="apaid" data-k="' + esc(r.key) + '">Mark all paid</button></div>';
  var flags = "";
  var age = daysAgo(r.oldest);
  flags += '<span class="flag f-m">' + age + (age === 1 ? " day" : " days") + " old</span>";
  r.maybe_paid.forEach(function (p) { flags += '<span class="flag f-a">May have paid: ' + rupee(p.amount) + " on " + esc(istTime(p.paid_at)) + (p.vpa ? " from " + esc(p.vpa) : "") + "</span>"; });
  if (r.hold) flags += '<span class="flag f-a">Held by ' + esc(nameOf(r.hold.by)) + (r.hold.note ? ": " + esc(r.hold.note) : "") + "</span>";
  if (s === "open" && newUnsent(r)) flags += '<span class="flag f-y">New invoice: send the first link, then Mark sent</span>';
  if (r.last_sent) flags += sentToday(r) ? '<span class="flag f-b">Reminder sent · ' + esc(nameOf(r.last_sent.by)) + " · " + esc(clock(r.last_sent.at)) + "</span>"
    : '<span class="flag f-m">Last sent · ' + esc(nameOf(r.last_sent.by)) + " · " + esc(istTime(r.last_sent.at)) + "</span>";
  if (r.skip) flags += '<span class="flag f-m">Don\'t remind' + (r.skip.reason ? ": " + esc(r.skip.reason) : "") + "</span>";
  if (r.unlinked.length) flags += '<span class="flag f-r">No order for ' + esc(r.unlinked.join(", ")) + ": send by hand</span>";
  if (!r.phone) flags += '<span class="flag f-r">No phone on file</span>';
  if (r.linkErr) flags += '<div class="flag f-r">Couldn\'t make the pay link: ' + esc(r.linkErr) + "</div>";
  var msg = S.msgs[r.key] || r.message;
  var k = esc(r.key);
  var acts = "";
  if (msg) {
    acts += '<button data-a="copy" data-k="' + k + '">Copy</button>';
    if (r.phone) acts += '<button data-a="wa" data-k="' + k + '">Open WhatsApp</button>';
  } else if (!r.unlinked.length && r.phone) {
    acts += '<button data-a="link" data-k="' + k + '">Make pay link</button>';
    if (needsOfdCheck(r)) flags += '<span class="flag f-r">No pay link yet: check OFD, then press Make pay link</span>';
  }
  if (s !== "skip") {
    acts += '<button class="p" data-a="sent" data-k="' + k + '">Mark sent</button>';
    acts += s === "hold" ? '<button data-a="unhold" data-k="' + k + '">Release hold</button>' : '<button data-a="hold" data-k="' + k + '">Hold</button>';
    acts += '<button data-a="skip" data-k="' + k + '">Don\'t remind</button>';
  } else acts += '<button data-a="unskip" data-k="' + k + '">Remind again</button>';
  return '<div class="card"><div class="top"><div><div class="name">' + esc(r.customer) + '</div><div class="muted">' + (r.phone ? esc(r.phone) : "") +
    '</div></div><div class="amt">' + rupee(r.total) + '</div></div><div class="inv">' + invs + "</div><div>" + flags + "</div>" +
    (msg ? '<textarea class="msg" readonly id="m_' + k + '">' + esc(msg) + "</textarea>" : "") +
    '<div class="acts">' + acts + "</div></div>";
}

function renderUnmatched() {
  var u = (S.data && S.data.unmatched) || [];
  var owner = S.role !== "staff";
  var html = "<table><tr><th>When</th><th>Amount</th><th>Paid from</th><th>Why not matched</th>" + (owner ? "<th></th>" : "") + "</tr>";
  u.forEach(function (p) {
    var sug = (p.suggestion && (p.suggestion.same_phone || []).concat(p.suggestion.same_amount || [])) || [];
    var seen = {}, opts = sug.filter(function (i) { if (seen[i.id]) return false; seen[i.id] = 1; return true; })
      .map(function (i) { return '<option value="' + esc(i.id) + '">' + esc(i.customer + " · " + i.number + " · " + rupee(i.balance)) + "</option>"; }).join("");
    html += "<tr><td>" + esc(istTime(p.paid_at)) + "</td><td>" + rupee(p.amount) + "</td><td>" + esc(p.vpa || "") + "</td><td>" + esc(p.note || "") + "</td>" +
      (owner ? '<td>' + (opts ? '<select id="s_' + esc(p.payment_id) + '">' + opts + '</select> <button data-a="apply" data-p="' + esc(p.payment_id) + '">Apply</button> ' : "") +
        '<button data-a="dismiss" data-p="' + esc(p.payment_id) + '">Dismiss</button></td>' : "") + "</tr>";
  });
  $("unmatched").innerHTML = u.length ? html + "</table>" : '<div class="muted">None.</div>';
  $("togU").textContent = ($("unmatched").classList.contains("hide") ? "Show" : "Hide") + " (" + u.length + ")";
}

function row(k) { return S.data.rows.filter(function (r) { return r.key === k; })[0]; }
function copy(text) {
  if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
  var t = document.createElement("textarea"); t.value = text; document.body.appendChild(t); t.select(); document.execCommand("copy"); t.remove(); return Promise.resolve();
}
function logMark(r, mark, note) {
  return api({ action: "mark", mark: mark, customer_key: r.key, customer: r.customer, amount: r.total, invoice_numbers: r.invoices.map(function (i) { return i.number; }), note: note || "" });
}
function localLog(r, mark, note) {
  var now = new Date().toISOString(), by = S.key ? "Somya" : (S.who || "Panel");
  if (mark === "sent") { r.last_sent = { at: now, by: by, amount: r.total }; r.hold = null; r.invoices.forEach(function (i) { i.sent = true; }); }
  if (mark === "hold") r.hold = { note: note, by: by, at: now };
  if (mark === "unhold") r.hold = null;
}

var KIND = { link: "Pay link", bulk: "Pay-all link", qr: "QR", other: "Other", manual: "Marked in panel" };
var RTYPE = { applied: "recon", partly_applied: "recon", would_apply: "recon", already_paid: "site", no_due: "site", marked_paid: "hand", resolved: "hand", unmatched: "none", error: "none" };
function rtype(p) { return RTYPE[p.outcome] || "none"; }
// How each payment got recorded, in Somya's words.
function howLabel(p) {
  var t = rtype(p), qr = p.kind === "qr", by = p.resolved_by && p.resolved_by !== "owner" ? " by " + p.resolved_by : "";
  if (t === "site") return p.outcome === "no_due" ? ["QR, nothing was due (paid earlier)", "f-b"] : qr ? ["QR, already paid in Zoho", "f-b"] : ["Pay link (website)", "f-b"];
  if (t === "recon") return [(p.outcome === "would_apply" ? "Would record (test mode): " : p.outcome === "partly_applied" ? "Partly recorded: " : "") + (qr ? "Auto recon – QR" : (p.kind === "link" || p.kind === "bulk") ? "Auto recon – link" : "Auto recon"), p.outcome === "applied" ? "f-g" : "f-a"];
  if (t === "hand") return ["Manual update" + by, "f-m"];
  return [p.outcome === "error" ? "Needs a look" : "Not matched", "f-r"];
}
function setView(v) {
  S.view = v;
  Array.prototype.forEach.call($("views").children, function (b) { b.classList.toggle("on", b.getAttribute("data-v") === v); });
  ["recHead", "recMain"].forEach(function (id) { $(id).classList.toggle("hide", v !== "rec"); });
  ["remHead", "remMain"].forEach(function (id) { $(id).classList.toggle("hide", v !== "rem"); });
  ["newHead", "newMain"].forEach(function (id) { $(id).classList.toggle("hide", v !== "new"); });
  $("htitle").textContent = v === "new" ? "New orders" : v === "rec" ? "Payments recorded" : "Payment reminders";
  if (v === "new") { if (!NO.d) loadNew(); else pollNew(); }
  if (v === "rec" && (!S.rec || (S.rec.to >= todayIST()))) loadRec();
  if (v === "rem") render();
}
function loadRec() {
  var f = $("rfrom").value || todayIST(), t = $("rto").value || f;
  if (t < f) { var x = f; f = t; t = x; $("rfrom").value = f; $("rto").value = t; }
  var b = $("rgo"); b.disabled = true; b.textContent = "Checking…";
  $("rsum").textContent = t >= todayIST() ? "Checking Razorpay and Zoho for new payments…" : "Loading…";
  api({ action: "recorded", from: f, to: t }).then(function (j) {
    S.rec = j; renderRec(); stepBtns(); loadInvDates(j);
  }).catch(function (e) { $("rsum").textContent = "Could not load: " + e.message; })
    .then(function () { b.disabled = false; b.textContent = "Show"; });
}
// Invoice dates for Payments recorded: one invoice shows its date, several show "Multiple".
var INVD = {};
function loadInvDates(j) {
  var want = [];
  (j.rows || []).forEach(function (p) { var n = p.invoice_numbers || []; if (n.length === 1 && !(n[0] in INVD)) want.push(n[0]); });
  if (!want.length) return;
  var b = { numbers: want }; if (S.key) b.key = S.key; else b.pin = S.pin;
  fetch(API.replace("accounts-recon", "accounts-invoice-dates"), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) })
    .then(function (r) { return r.json(); })
    .then(function (d) { if (!d || !d.dates) return; want.forEach(function (n) { INVD[n] = d.dates[n] || ""; }); if (S.rec === j) renderRec(); })
    .catch(function () {});
}
function invDate(p) {
  var n = p.invoice_numbers || [];
  if (n.length > 1) return "Multiple";
  if (n.length === 1) return INVD[n[0]] ? dm(INVD[n[0]]) : "";
  return "";
}
function addDays(day, n) { return new Date(Date.parse(day + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10); }
function stepRec(dir) {
  var f = $("rfrom").value || todayIST(), t = $("rto").value || f;
  if (t < f) { var x = f; f = t; t = x; }
  var span = Math.round((Date.parse(t) - Date.parse(f)) / 86400000) + 1;
  f = addDays(f, dir * span); t = addDays(t, dir * span);
  if (t > todayIST()) return;
  $("rfrom").value = f; $("rto").value = t; loadRec();
}
function stepBtns() { var t = $("rto").value || todayIST(); $("rnext").disabled = t >= todayIST(); }
function recName(p) { return p.customer || (p.vpa ? p.vpa : "Unknown payer"); }
function renderRec() {
  var j = S.rec; if (!j) return;
  var q = $("rq").value.trim().toLowerCase(), want = $("rtype").value;
  var rows = j.rows.filter(function (p) {
    if (want !== "all" && rtype(p) !== want) return false;
    if (q && (recName(p) + " " + (p.invoice_numbers || []).join(" ")).toLowerCase().indexOf(q) < 0) return false;
    return true;
  });
  var k = S.rsort.k, d = S.rsort.d;
  rows.sort(function (a, b) {
    var c = k === "name" ? recName(a).localeCompare(recName(b), "en", { sensitivity: "base", numeric: true })
      : k === "amt" ? a.amount - b.amount : a.paid_at.localeCompare(b.paid_at);
    return c * d || b.paid_at.localeCompare(a.paid_at);
  });
  var cnt = { recon: 0, site: 0, hand: 0, none: 0 };
  j.rows.forEach(function (p) { cnt[rtype(p)]++; });
  var sumAmt = j.rows.reduce(function (t, p) { return t + Number(p.amount); }, 0);
  var span = j.from === j.to ? (j.from === todayIST() ? "today" : dm(j.from)) : dm(j.from) + " to " + dm(j.to);
  $("rsum").textContent = j.rows.length + (j.rows.length === 1 ? " payment" : " payments") + " received " + span + ", " + rupee(Math.round(sumAmt)) + ": " +
    cnt.site + " pay link (website), " + cnt.recon + " auto recon, " + cnt.hand + " manual update, " + cnt.none + " not matched." +
    (j.checked_up_to ? " Razorpay checked up to " + istTime(j.checked_up_to) + "; a payment shows about 10 minutes after it is made." : "");
  function th(key, label, cls) {
    var on = S.rsort.k === key;
    return '<th' + (cls ? ' class="' + cls + '"' : "") + '><button data-rsort="' + key + '">' + label + (on ? (S.rsort.d > 0 ? " ▲" : " ▼") : "") + "</button></th>";
  }
  var html = "<tr>" + th("name", "Customer") + th("time", "Paid") + th("amt", "Amount", "num") + "<th>Invoice</th><th>Invoice date</th><th>How recorded</th></tr>";
  rows.forEach(function (p) {
    var h = howLabel(p);
    html += '<tr><td><div class="nm">' + esc(recName(p)) + "</div>" + (p.customer && p.vpa ? '<div class="muted">' + esc(p.vpa) + "</div>" : "") +
      "</td><td>" + esc(istTime(p.paid_at)) + '<div class="muted">' + esc(KIND[p.kind] || p.kind || "") + '</div></td><td class="num">' + rupee(p.amount) +
      "</td><td>" + esc((p.invoice_numbers || []).join(", ") || "") + "</td><td>" + esc(invDate(p)) + '</td><td><span class="dot ' + h[1] + '">' + esc(h[0]) + "</span>" +
      ((p.outcome === "applied" || p.outcome === "resolved" || p.outcome === "marked_paid" || p.outcome === "unmatched" || p.outcome === "error") && p.note ? '<div class="muted">' + esc(p.note || "") + "</div>" : "") + "</td></tr>";
  });
  if (!rows.length) html += '<tr><td colspan="6" class="muted">Nothing here.</td></tr>';
  $("rec").innerHTML = html;
}

document.addEventListener("click", function (e) {
  var tr = e.target.closest("tr[data-row]");
  if (tr) { S.sel = tr.getAttribute("data-row"); document.body.classList.add("open"); render(); if (window.innerWidth <= 760) window.scrollTo(0, 0); return; }
  var b = e.target.closest("button"); if (!b) return;
  if (b.closest("#newMain")) return; // New orders has its own handler
  var a = b.getAttribute("data-a"), k = b.getAttribute("data-k"), p = b.getAttribute("data-p");
  if (b.parentNode && b.parentNode.id === "tabs") { S.tab = b.getAttribute("data-t"); S.sel = null; S.selIdx = 0; document.body.classList.remove("open"); render(); return; }
  if (b.parentNode && b.parentNode.id === "ages") { S.age = +b.getAttribute("data-age"); S.sel = null; S.selIdx = 0; document.body.classList.remove("open"); render(); return; }
  if (b.parentNode && b.parentNode.id === "views") { setView(b.getAttribute("data-v")); return; }
  var rk = b.getAttribute("data-rsort");
  if (rk) { S.rsort = S.rsort.k === rk ? { k: rk, d: -S.rsort.d } : { k: rk, d: rk === "name" ? 1 : -1 }; localStorage.setItem("gpa_rsort", JSON.stringify(S.rsort)); renderRec(); return; }
  var sk = b.getAttribute("data-sort");
  if (sk) { S.sort = S.sort.k === sk ? { k: sk, d: -S.sort.d } : { k: sk, d: sk === "amt" ? -1 : 1 }; localStorage.setItem("gpa_sort", JSON.stringify(S.sort)); render(); return; }
  if (!a) return;
  if (a === "back") { document.body.classList.remove("open"); render(); return; }
  var r = k ? row(k) : null, msg = r ? (S.msgs[r.key] || r.message) : "";
  if (a === "copy") { copy(msg).then(function () { b.textContent = "Copied"; setTimeout(function () { b.textContent = "Copy"; }, 1500); }); return; }
  var iid = b.getAttribute("data-i");
  if (a === "ipaidx") { delete S.mp[iid]; render(); return; }
  if (a === "apaidx") { delete S.mpa[k]; render(); return; }
  if (a === "apaid") {
    var ivs = r.invoices.slice();
    S.mpa[k] = { loading: 1 }; render();
    Promise.all(ivs.map(function (i) {
      return api({ action: "mark_paid", invoice_id: i.id, commit: false }).then(function (j) {
        if (j.error) throw new Error(j.error);
        var it = { inv: i, z: j };
        if (j.paid_links && j.paid_links.length) it.skip = rupee(j.paid_links[0].paid) + " already paid on a pay link: press Refresh instead";
        return it;
      }).catch(function (err) { return { inv: i, err: err.message }; });
    })).then(function (items) { S.mpa[k] = { items: items }; render(); });
    return;
  }
  if (a === "apaidgo") {
    var ma = S.mpa[k]; if (!ma || !ma.items || ma.running) return;
    var apm = $("apm_" + k), apn = $("apn_" + k);
    var amethod = apm ? apm.value : "online", anote = apn ? apn.value.trim() : "";
    var todo = ma.items.filter(function (it) { return it.z && !it.skip && !it.err; });
    var okIds = [], recorded = 0, cxl = 0, ncx = [], step = 0;
    ma.running = "0 of " + todo.length; render();
    todo.reduce(function (pr, it) {
      return pr.then(function () {
        return api({ action: "mark_paid", invoice_id: it.inv.id, commit: true, method: amethod, note: anote }).then(function (j) {
          if (j.error) throw new Error(j.error);
          it.res = { ok: true };
          if (!j.dry_run) { okIds.push(it.inv.id); recorded += j.recorded > 0 ? j.recorded : 0; cxl += j.cancelled_links || 0; ncx = ncx.concat(j.not_cancelled || []); }
        }).catch(function (err) { it.res = { ok: false, err: err.message }; })
          .then(function () { step++; ma.running = step + " of " + todo.length; render(); });
      });
    }, Promise.resolve()).then(function () {
      ma.running = null; ma.done = true;
      ma.failed = todo.filter(function (it) { return !it.res.ok; }).length;
      if (!S.live) { alert("Test mode: would mark " + todo.length + " invoices paid."); delete S.mpa[k]; render(); return; }
      r.invoices = r.invoices.filter(function (x) { return okIds.indexOf(x.id) < 0; });
      r.total = Math.round(r.invoices.reduce(function (t, x) { return t + x.balance; }, 0) * 100) / 100;
      if (okIds.length) { delete S.msgs[r.key]; r.message = null; r.link = null; S.rec = null; }
      if (!r.invoices.length) { S.data.rows = S.data.rows.filter(function (x) { return x.key !== r.key; }); S.sel = null; delete S.mpa[k]; document.body.classList.remove("open"); }
      else { r.oldest = r.invoices[0].date; if (!ma.failed) delete S.mpa[k]; }
      $("stamp").textContent = r.customer + ": " + okIds.length + " invoice" + (okIds.length === 1 ? "" : "s") + " marked paid" +
        (recorded > 0 ? " (" + rupee(Math.round(recorded * 100) / 100) + " recorded in Zoho)" : "") +
        (cxl ? ", old pay links cancelled" : "") + (ma.failed ? ". " + ma.failed + " failed, see the card." : ".") +
        (r.invoices.length ? " Make a new pay link before sending." : "") +
        (ncx.length ? " Couldn't cancel: " + ncx.join("; ") + "." : "");
      render();
    });
    return;
  }
  if (a === "ipaid") {
    S.mp[iid] = { loading: 1 }; render();
    api({ action: "mark_paid", invoice_id: iid, commit: false }).then(function (j) {
      if (j.error) throw new Error(j.error);
      S.mp[iid] = { z: j }; render();
    }).catch(function (err) { S.mp[iid] = { err: "Couldn't read Zoho: " + err.message }; render(); });
    return;
  }
  if (a === "ipaidgo") {
    var m = S.mp[iid]; if (!m || !m.z) return;
    var pm = $("pm_" + iid), pn = $("pn_" + iid);
    var method = pm ? pm.value : "online", note = pn ? pn.value.trim() : "";
    b.disabled = true; b.textContent = "Marking…";
    api({ action: "mark_paid", invoice_id: iid, commit: true, method: method, note: note }).then(function (j) {
      if (j.error) throw new Error(j.error);
      delete S.mp[iid];
      if (j.dry_run) { alert("Test mode: would mark " + j.number + " paid."); render(); return; }
      r.invoices = r.invoices.filter(function (x) { return x.id !== iid; });
      r.total = Math.round(r.invoices.reduce(function (t, x) { return t + x.balance; }, 0) * 100) / 100;
      delete S.msgs[r.key]; r.message = null; r.link = null;
      if (!r.invoices.length) { S.data.rows = S.data.rows.filter(function (x) { return x.key !== r.key; }); S.sel = null; document.body.classList.remove("open"); }
      else r.oldest = r.invoices[0].date;
      S.rec = null;
      var cx = j.cancelled_links || 0, nc = j.not_cancelled || [];
      $("stamp").textContent = j.number + " marked paid" + (j.recorded > 0 ? " (" + rupee(j.recorded) + " recorded in Zoho)" : "") +
        (cx ? ", old pay link" + (cx > 1 ? "s" : "") + " cancelled" : "") +
        (r.invoices.length ? ". Make a new pay link before sending." : ".") +
        (nc.length ? " Couldn't cancel: " + nc.join("; ") + "." : "");
      render();
    }).catch(function (err) { alert(err.message); b.disabled = false; b.textContent = "Try again"; });
    return;
  }
  if (a === "wa") { window.open("https://wa.me/91" + r.phone + "?text=" + encodeURIComponent(msg), "_blank", "noopener"); return; }
  b.disabled = true;
  var done = function () { render(); }, fail = function (err) { alert(err.message); b.disabled = false; };
  if (a === "link") {
    b.textContent = "Making link…";
    api({ action: "make_link", customer_key: r.key, customer: r.customer }).then(function (j) {
      if (j.error) throw new Error(j.error);
      S.msgs[r.key] = j.message; if (j.link) r.link = j.link; r.linkErr = null; done();
    }).catch(function (err) { r.linkErr = err.message; render(); alert("Couldn't make the pay link.\n\n" + err.message); });
  } else if (a === "sent") {
    if (r.maybe_paid.length && !confirm(r.customer + " may already have paid. Mark as sent anyway?")) { b.disabled = false; return; }
    logMark(r, "sent").then(function () { localLog(r, "sent"); done(); }).catch(fail);
  } else if (a === "hold") {
    var n = prompt("Why hold? (e.g. paid by GPay, checking)"); if (n === null) { b.disabled = false; return; }
    logMark(r, "hold", n).then(function () { localLog(r, "hold", n); done(); }).catch(fail);
  } else if (a === "unhold") {
    logMark(r, "unhold").then(function () { localLog(r, "unhold"); done(); }).catch(fail);
  } else if (a === "skip") {
    var why = prompt("Never remind " + r.customer + "? Reason:"); if (why === null) { b.disabled = false; return; }
    api({ action: "skip", customer_key: r.key, customer: r.customer, note: why }).then(function () { r.skip = { reason: why, by: S.who }; done(); }).catch(fail);
  } else if (a === "unskip") {
    api({ action: "unskip", customer_key: r.key, customer: r.customer, alt_keys: r.name_keys || [] }).then(function () { r.skip = null; done(); }).catch(fail);
  } else if (a === "apply") {
    var sel = $("s_" + p); if (!confirm("Record this payment against " + sel.options[sel.selectedIndex].text + "?")) { b.disabled = false; return; }
    api({ action: "apply", payment_id: p, invoice_ids: [sel.value] }).then(function (j) { if (j.error) throw new Error(j.error); alert(j.dry_run ? "Test mode: would record " + rupee(j.applied) + " on " + j.invoices.join(", ") : "Recorded " + rupee(j.applied) + " on " + j.invoices.join(", ")); refresh(); }).catch(fail);
  } else if (a === "dismiss") {
    var why2 = prompt("Dismiss this payment? Note (e.g. already marked paid):"); if (why2 === null) { b.disabled = false; return; }
    api({ action: "dismiss", payment_id: p, note: why2 }).then(function () { S.data.unmatched = S.data.unmatched.filter(function (x) { return x.payment_id !== p; }); done(); }).catch(fail);
  }
});
// ── New orders: group orders from the listener and pasted DMs. Nothing goes in until Rohit presses Push. ──
var NO = { d: null, cat: {}, nameT: null, dateSet: false };
var SOFT_OK = { "listener missed this": 1 };
function noCat(it) { return it ? NO.cat[String(it).trim().toLowerCase()] : null; }
function noUnit(it) { var c = noCat(it); return c ? c.unit : ""; }
function noFix(it) { var c = noCat(it); return c ? c.name : it; }
function blocking(f) { return !SOFT_OK[f] && f.indexOf("not in catalog") !== 0; }
function badQty(l) { var q = Number(l.qty); return l.qty == null || l.qty === "" || !(q > 0) || q > 100; }
function hardIssues(c) {
  var out = [];
  if (!/\d/.test(c.name || "")) out.push("needs a name with flat number");
  if (isSunday(cardDate(c))) out.push("no deliveries on Sunday");
  var inc = c.lines.filter(function (l) { return l.include; });
  if (!inc.length) out.push("no lines ticked");
  inc.forEach(function (l) {
    if (!noCat(l.item)) out.push(l.item ? "not in catalog: " + l.item : "a ticked line has no item");
    else if (badQty(l)) out.push("check qty for " + l.item);
  });
  return out;
}
function cardIssues(c) {
  var out = hardIssues(c);
  c.lines.forEach(function (l) {
    if (l.include && !l.ok) (l.flags || []).forEach(function (f) { if (blocking(f) && out.indexOf(f) < 0) out.push(f); });
    if (l.include && !l.ok && noCat(l.item) && noCat(l.item).oos && out.indexOf("out of stock") < 0) out.push("out of stock");
  });
  return out;
}
function loadNew() {
  var touched = NO.d ? NO.d.cards.filter(function (c) { return c.touched && c.source === "group"; }).length : 0;
  if (touched && !confirm("Refreshing resets your edits on " + touched + " group order" + (touched > 1 ? "s" : "") + " you haven't pushed yet. Refresh anyway?")) return;
  var b = $("nrefresh"); b.disabled = true; b.textContent = "Refreshing…";
  api({ action: "orders_pending", refresh: true }).then(function (j) {
    var dms = NO.d ? NO.d.cards.filter(function (c) { return c.source === "dm"; }) : [];
    NO.cat = {};
    j.catalog.forEach(function (c) { NO.cat[c.name.toLowerCase()] = c; });
    $("catList").innerHTML = j.catalog.map(function (c) { return '<option value="' + esc(c.name) + '">' + esc(c.oos ? "out of stock" : c.unit) + '</option>'; }).join("");
    j.cards = dms.concat(j.cards);
    NO.d = j;
    if (!NO.dateSet) $("ndate").value = j.date;
    $("nmsg").textContent = "";
    renderNew();
  }).catch(function (e) { alert("Could not load new orders: " + e.message); })
    .then(function () { b.disabled = false; b.textContent = "Refresh now"; });
}
function renderNew() {
  var d = NO.d; if (!d) return;
  $("nstamp").textContent = d.refreshed_at ? "Last refreshed " + istTime(d.refreshed_at) + (d.refreshed_by ? " by " + d.refreshed_by : "") : "Not refreshed yet";
  $("newList").innerHTML = d.cards.length ? d.cards.map(cardHtml).join("") : '<div class="card muted">No group orders waiting. Press Refresh now to check again, or paste a DM above.</div>';
  noSummary(); renderLog(); setBadge(d.cards.length);
}
function noSummary() {
  var d = NO.d; if (!d) return;
  var ready = d.cards.filter(function (c) { return !cardIssues(c).length; }).length;
  $("nsum").textContent = d.cards.length + " waiting · " + ready + " ready to push · " + (d.cards.length - ready) + " need a look";
  $("npushall").textContent = "Push all ready (" + ready + ")"; $("npushall").disabled = !ready;
  d.cards.forEach(function (c, i) {
    var el = $("st_" + i); if (!el) return;
    var iss = cardIssues(c);
    el.className = "flag " + (iss.length ? "f-a" : "f-g"); el.textContent = iss.length ? "Needs a look" : "Ready";
    var w = $("why_" + i); if (w) w.textContent = iss.length ? "Check: " + iss.join(" · ") : "";
  });
}
function cardDate(c) { return c.date || $("ndate").value; }
function dayName(d) { return d ? new Date(d + "T00:00:00Z").toLocaleDateString("en-IN", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }) : ""; }
function isSunday(d) { return d && new Date(d + "T00:00:00Z").getUTCDay() === 0; }
// Open order for this name on the picked day (from the last 3 days of orders); the push adds to it if it isn't invoiced yet.
function openOn(c, d) {
  var k = String(c.name || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!k || !d) return null;
  if (c.same_day && c.same_day.indexOf(d + "-") === 0) return c.same_day;
  return (c.recent || []).filter(function (id) { var t = String(id).toLowerCase(); var r = t.slice(11); return t.indexOf(d + "-") === 0 && (r === k || (r.indexOf(k + "-") === 0 && /^\d+$/.test(r.slice(k.length + 1)))); })[0] || null;
}
function dayNote(c) {
  var d = cardDate(c), o = openOn(c, d);
  if (isSunday(d)) return "No deliveries on Sunday: pick another day";
  return (o ? "Order already open for " + dayName(d) + ": " + o + " (lines get added to it if it isn't invoiced yet)" : "Makes a new order for " + dayName(d));
}
function narrow() { return window.matchMedia("(max-width:760px)").matches; }
function pickBtns(names) { return names.map(function (n) { return '<button class="mini" data-a="pick" data-n="' + esc(n) + '">' + esc(n) + '</button>'; }).join(""); }
function cardHtml(c, i) {
  var sug = (c.suggestions || []).map(function (s) { return s.name; });
  var hist = c.sender_history || [];
  var src = c.source === "dm" ? "Pasted DM" : esc(c.group || "") + (c.sender ? " · " + esc(c.sender) : "");
  var h = '<div class="card oc" data-c="' + i + '">';
  h += '<div class="top"><div style="flex:1;min-width:0"><input class="ocname" data-f="name" list="sg_' + i + '" value="' + esc(c.name) + '" placeholder="Name with flat, e.g. Apr T6 G603">';
  h += '<datalist id="sg_' + i + '">' + sug.concat(hist).map(function (n) { return '<option value="' + esc(n) + '">'; }).join("") + '</datalist>';
  h += '<div class="muted">' + src + (c.at ? " · " + esc(istTime(c.at)) : "") + '</div></div><span class="flag" id="st_' + i + '"></span></div>';
  if (c.source === "group" && !c.flat) h += '<div class="muted">No flat number in the message.' + (hist.length ? " " + esc(c.sender || "This sender") + " ordered before as: " + pickBtns(hist) : " Ask the customer, or type the name above.") + '</div>';
  else if (sug.length > 1) h += '<div class="muted">Saved names: ' + pickBtns(sug) + '</div>';
  h += '<div class="muted"><span id="dn_' + i + '">' + esc(dayNote(c)) + '</span>' + (c.recent && c.recent.length ? " · Orders in the last 3 days: " + c.recent.map(esc).join(", ") : "") + '</div>';
  h += '<div class="ocgrid"><details class="rawd"' + (narrow() ? "" : " open") + '><summary>Customer\'s message</summary><div class="raw">' + (c.raw || []).map(esc).join("<hr>") + '</div></details><div><table class="ol">';
  h += '<tr><th></th><th>Item</th><th>Qty</th><th>Description</th></tr>';
  c.lines.forEach(function (l, j) {
    var off = l.include ? "" : " off";
    h += '<tr data-l="' + j + '" class="li' + off + '"><td><input type="checkbox" data-f="inc"' + (l.include ? " checked" : "") + '></td>';
    h += '<td><input data-f="item" list="catList" value="' + esc(l.item || "") + '" placeholder="Pick an item"></td>';
    h += '<td class="nw"><input class="q" data-f="qty" type="number" step="any" min="0" value="' + (l.qty == null ? "" : esc(l.qty)) + '"> <span class="u">' + esc(noUnit(l.item)) + '</span></td>';
    h += '<td><input data-f="desc" value="' + esc(l.desc || "") + '"></td></tr>';
    var fl = (l.flags || []).slice(), oc = noCat(l.item);
    if (oc && oc.oos && fl.indexOf("out of stock") < 0) fl.push("out of stock");
    var opts = (l.options || []).filter(function (o) { return o !== l.item; });
    if (l.text || fl.length || opts.length) {
      h += '<tr class="lf' + off + '"><td></td><td colspan="3">' + (l.text ? 'Read from "' + esc(l.text) + '"' + (l.from === "listener" ? " (listener)" : "") : "");
      h += fl.map(function (f) { return ' <span class="flag ' + (!blocking(f) && f.indexOf("not in catalog") !== 0 ? "f-m" : l.ok ? "f-g" : "f-a") + '">' + esc(f) + '</span>'; }).join("");
      if (opts.length) h += ' Other types: ' + opts.map(function (o) { return '<button class="mini" data-a="opt" data-l="' + j + '" data-n="' + esc(o) + '">' + esc(o) + '</button>'; }).join("");
      if (!l.ok && fl.some(blocking)) h += ' <button class="mini" data-a="okline" data-l="' + j + '">Checked, OK</button>';
      h += '</td></tr>';
    }
  });
  h += '</table><button class="mini" data-a="addline">Add a line</button></div></div>';
  h += '<div class="bar" style="margin-top:8px"><label class="muted">Delivery date <input type="date" data-f="date" min="' + esc(todayIST()) + '" value="' + esc(cardDate(c)) + '"></label><label class="muted">Deliver by <input type="time" data-f="by" value="' + esc((c.deliver_by || "").slice(0, 5)) + '"></label><label class="muted">Not before <input type="time" data-f="after" value="' + esc((c.deliver_after || "").slice(0, 5)) + '"></label></div>';
  h += '<label class="muted instr">Delivery instructions <input data-f="instr" maxlength="300" placeholder="For the rider, e.g. leave at the door, call on arrival" value="' + esc(c.instructions || "") + '"></label>';
  h += '<div class="muted" id="why_' + i + '" style="margin-top:6px"></div>';
  h += '<div class="acts" style="margin-top:8px"><button class="p" data-a="push">Push order</button>' + (c.source === "dm" ? '<button data-a="drop">Remove</button>' : '<button data-a="skip">Not an order</button>') + '</div></div>';
  return h;
}
function rerenderCard(i) {
  var el = document.querySelector('#newList [data-c="' + i + '"]'); if (!el) return;
  var tmp = document.createElement("div"); tmp.innerHTML = cardHtml(NO.d.cards[i], i);
  el.parentNode.replaceChild(tmp.firstChild, el); noSummary();
}
function noEdit(e) {
  var t = e.target, f = t.getAttribute("data-f"); if (!f || !NO.d) return;
  var ce = t.closest("[data-c]"); if (!ce) return;
  var i = ce.getAttribute("data-c"), c = NO.d.cards[+i]; if (!c) return;
  c.touched = true;
  if (f === "name") { c.name = t.value; var dn0 = $("dn_" + i); if (dn0) dn0.textContent = dayNote(c); if (e.type === "input") nameLookup(t, i); }
  else if (f === "date") { c.date = t.value || null; var dn = $("dn_" + i); if (dn) dn.textContent = dayNote(c); }
  else if (f === "by") c.deliver_by = t.value || null;
  else if (f === "after") c.deliver_after = t.value || null;
  else if (f === "instr") c.instructions = t.value;
  else {
    var tr = t.closest("[data-l]"), l = c.lines[+tr.getAttribute("data-l")];
    if (f === "inc") {
      l.include = t.checked; tr.classList.toggle("off", !l.include);
      var nx = tr.nextElementSibling; if (nx && nx.classList.contains("lf")) nx.classList.toggle("off", !l.include);
    } else if (f === "item") { l.item = noFix(t.value.trim()) || null; l.ok = true; tr.querySelector(".u").textContent = noUnit(l.item); }
    else if (f === "qty") { l.qty = t.value === "" ? null : Number(t.value); l.ok = true; }
    else if (f === "desc") l.desc = t.value;
  }
  noSummary();
}
function nameLookup(input, i) {
  clearTimeout(NO.nameT);
  var q = input.value.trim(); if (q.length < 3) return;
  NO.nameT = setTimeout(function () {
    api({ action: "orders_customers", q: q }).then(function (j) {
      var dl = $(input.getAttribute("list")); if (!dl) return;
      var c = NO.d && NO.d.cards[+i], seen = {};
      var base = c ? (c.suggestions || []).map(function (s) { return s.name; }).concat(c.sender_history || []) : [];
      dl.innerHTML = base.concat(j.names || []).filter(function (n) { if (seen[n]) return false; seen[n] = 1; return true; })
        .map(function (n) { return '<option value="' + esc(n) + '">'; }).join("");
    }).catch(function () {});
  }, 350);
}
function cardPayload(c) {
  return { name: (c.name || "").trim(), deliver_by: c.deliver_by || null, deliver_after: c.deliver_after || null, instructions: (c.instructions || "").trim(), source: c.source, group: c.group, raw: c.raw, row_ids: c.row_ids,
    lines: c.lines.filter(function (l) { return l.include && l.item; }).map(function (l) { return { item: noFix(l.item), qty: Number(l.qty), desc: l.desc || "", include: true }; }) };
}
function lineList(c) {
  return c.lines.filter(function (l) { return l.include; }).map(function (l) { return "• " + noFix(l.item) + " " + l.qty + " " + noUnit(l.item) + (l.desc ? " (" + l.desc + ")" : ""); }).join("\n");
}
function logPush(c, j) {
  NO.d.log.unshift({ at: new Date().toISOString(), by_name: S.key ? "Somya" : nameOf(S.who), action: "push", sales_order_id: j.sales_order_id, customer_name: j.customer_name, lines: cardPayload(c).lines, note: j["new"] ? "new order" : "added to open order" });
}
function pushCard(i, b) {
  var c = NO.d.cards[i], hard = hardIssues(c);
  if (hard.length) { alert("Fix this first: " + hard.join(", ")); return; }
  var soft = cardIssues(c).filter(function (x) { return hard.indexOf(x) < 0; });
  var date = cardDate(c);
  if (!date) { alert("Pick a delivery date first."); return; }
  if (isSunday(date)) { alert("No deliveries on Sunday. Pick another day."); return; }
  if (!confirm("Push this order for " + c.name + ", delivery " + dayName(date) + "?\n\n" + lineList(c) + ((c.instructions || "").trim() ? "\n\nDelivery instructions: " + c.instructions.trim() : "") + (soft.length ? "\n\nNot checked yet: " + soft.join(", ") : "") + (c.source === "group" ? "\n\nIts WhatsApp rows will be cleared from this list." : ""))) return;
  b.disabled = true; b.textContent = "Pushing…";
  api({ action: "orders_push", date: date, card: cardPayload(c) }).then(function (j) {
    logPush(c, j);
    NO.d.cards.splice(NO.d.cards.indexOf(c), 1);
    renderNew();
    $("nmsg").textContent = "Pushed " + j.customer_name + " to " + j.sales_order_id + (j["new"] ? " (new order)" : " (added to the open order)") + ".";
  }).catch(function (e) { alert("Push failed: " + e.message); b.disabled = false; b.textContent = "Push order"; });
}
function pushAll() {
  if (!NO.d) return;
  var list = NO.d.cards.filter(function (c) { return !cardIssues(c).length; });
  if (!list.length) return;
  if (list.some(function (c) { return !cardDate(c); })) { alert("Pick a delivery date first."); return; }
  if (!confirm("Push " + list.length + " ready order" + (list.length > 1 ? "s" : "") + "?\n\n" + list.map(function (c) { return c.name + " · " + dayName(cardDate(c)) + ": " + c.lines.filter(function (l) { return l.include; }).length + " line(s)" + ((c.instructions || "").trim() ? " · note: " + c.instructions.trim() : ""); }).join("\n"))) return;
  var b = $("npushall"); b.disabled = true; b.textContent = "Pushing…";
  var done = [], fails = [];
  list.reduce(function (p, c) {
    return p.then(function () {
      return api({ action: "orders_push", date: cardDate(c), card: cardPayload(c) }).then(function (j) {
        done.push(j); logPush(c, j); NO.d.cards.splice(NO.d.cards.indexOf(c), 1);
      }).catch(function (e) { fails.push(c.name + ": " + e.message); });
    });
  }, Promise.resolve()).then(function () {
    renderNew();
    $("nmsg").textContent = "Pushed " + done.length + " order" + (done.length === 1 ? "" : "s") + (done.length ? ": " + done.map(function (j) { return j.sales_order_id; }).join(", ") : "") + ".";
    if (fails.length) alert("These didn't go in:\n" + fails.join("\n"));
  });
}
function skipCard(i, b) {
  var c = NO.d.cards[i];
  var why = prompt("Clear this from the list without pushing? Reason:", "not an order"); if (why === null) return;
  b.disabled = true;
  api({ action: "orders_skip", row_ids: c.row_ids, reason: why || "not an order", name: c.name || c.sender || c.group }).then(function () {
    NO.d.log.unshift({ at: new Date().toISOString(), by_name: S.key ? "Somya" : nameOf(S.who), action: "skip", customer_name: c.name || c.sender || c.group, note: why || "not an order" });
    NO.d.cards.splice(NO.d.cards.indexOf(c), 1); renderNew();
  }).catch(function (e) { alert("Could not clear: " + e.message); b.disabled = false; });
}
function renderLog() {
  var L = (NO.d && NO.d.log) || [];
  $("nlog").innerHTML = L.length ? '<table><tr><th>Time</th><th>By</th><th>What</th><th>Customer</th><th>Order</th><th>Lines</th></tr>' + L.map(function (r) {
    var ls = Array.isArray(r.lines) ? r.lines.map(function (l) { return l.item + " " + l.qty; }).join(", ") : "";
    return '<tr><td class="nw">' + esc(istTime(r.at)) + '</td><td>' + esc(nameOf(r.by_name)) + '</td><td>' + (r.action === "push" ? "Pushed" + (r.note ? " (" + esc(r.note) + ")" : "") : "Cleared: " + esc(r.note || "")) + '</td><td>' + esc(r.customer_name || "") + '</td><td>' + esc(r.sales_order_id || "") + '</td><td>' + esc(ls) + '</td></tr>';
  }).join("") + '</table>' : '<div class="muted">Nothing pushed or cleared in the last 24 hours.</div>';
}
$("newList").addEventListener("input", noEdit);
$("newList").addEventListener("change", noEdit);
$("newList").addEventListener("click", function (e) {
  var b = e.target.closest("button[data-a]"); if (!b) return;
  var ce = b.closest("[data-c]"); if (!ce) return;
  var i = +ce.getAttribute("data-c"), c = NO.d.cards[i], a = b.getAttribute("data-a");
  if (a === "pick") { c.name = b.getAttribute("data-n"); c.touched = true; ce.querySelector(".ocname").value = c.name; noSummary(); }
  else if (a === "okline") { c.lines[+b.getAttribute("data-l")].ok = true; c.touched = true; rerenderCard(i); }
  else if (a === "opt") { var l = c.lines[+b.getAttribute("data-l")]; l.item = b.getAttribute("data-n"); l.ok = true; c.touched = true; rerenderCard(i); }
  else if (a === "addline") { c.lines.push({ item: null, qty: null, desc: "", text: "", flags: [], include: true, ok: true, from: "text" }); c.touched = true; rerenderCard(i); }
  else if (a === "push") pushCard(i, b);
  else if (a === "skip") skipCard(i, b);
  else if (a === "drop") { if (confirm("Remove this pasted DM? Nothing has been saved.")) { NO.d.cards.splice(i, 1); renderNew(); } }
});
$("nrefresh").onclick = loadNew;
$("npushall").onclick = pushAll;
$("ndate").onchange = function () { NO.dateSet = true; if (NO.d) renderNew(); };
$("ndate").min = todayIST();
$("dmName").oninput = function () { nameLookup(this, "dm"); };
$("dmRead").onclick = function () {
  var t = $("dmText").value.trim(), b = this;
  if (!t) { alert("Paste the DM text first."); return; }
  if (!NO.d) { alert("Wait for the list to load, then try again."); return; }
  b.disabled = true; b.textContent = "Reading…";
  api({ action: "orders_parse", text: t, name: $("dmName").value.trim() }).then(function (j) {
    if (j.not_an_order) alert("I couldn't find any items in that text. The card is added so you can type the lines in, or press Remove.");
    j.card.touched = true;
    NO.d.cards.unshift(j.card);
    $("dmText").value = ""; $("dmName").value = "";
    renderNew(); window.scrollTo(0, $("newList").offsetTop - 160);
  }).catch(function (e) { alert("Could not read it: " + e.message); })
    .then(function () { b.disabled = false; b.textContent = "Read order"; });
};

// Red count on New orders: orders waiting to be pushed. Checks every minute on its own (reads only; never pushes).
function setBadge(n) { var e = $("nbadge"); e.textContent = n > 99 ? "99+" : String(n); e.classList.toggle("hide", !n); }
function pollNew() {
  if (!S.role || document.hidden) return;
  api({ action: "orders_pending" }).then(function (j) {
    var dms = NO.d ? NO.d.cards.filter(function (c) { return c.source === "dm"; }).length : 0;
    setBadge(j.cards.length + dms);
    var touched = NO.d ? NO.d.cards.some(function (c) { return c.touched; }) : false;
    // On the New orders tab, bring in new group orders quietly unless Rohit is editing one.
    if (S.view === "new" && NO.d && !touched && j.cards.length !== NO.d.cards.length - dms) {
      j.cards = NO.d.cards.filter(function (c) { return c.source === "dm"; }).concat(j.cards);
      j.refreshed_at = NO.d.refreshed_at; j.refreshed_by = NO.d.refreshed_by; NO.d = j; renderNew();
    }
  }).catch(function () {});
}
setInterval(pollNew, 60000);
document.addEventListener("visibilitychange", function () { if (!document.hidden) pollNew(); });
$("go").onclick = login;
$("pin").onkeydown = function (e) { if (e.key === "Enter") login(); };
$("refresh").onclick = refresh;
$("q").oninput = render;
$("togU").onclick = function () { $("unmatched").classList.toggle("hide"); renderUnmatched(); };
setInterval(function () { if (S.at) $("stale").classList.toggle("hide", Date.now() - S.at < 30 * 60000); }, 60000);
$("rfrom").value = $("rto").value = todayIST();
$("rgo").onclick = loadRec;
$("rprev").onclick = function () { stepRec(-1); };
$("rnext").onclick = function () { stepRec(1); };
$("rto").onchange = stepBtns;
$("rtoday").onclick = function () { $("rfrom").value = $("rto").value = todayIST(); loadRec(); };
$("rq").oninput = renderRec;
$("rtype").onchange = renderRec;
$("who").value = S.who;
if (S.pin || S.key) login();
</script>
</body>
</html>
`;
const h = { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache", "X-Frame-Options": "DENY", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex" };
// Phone preview with made-up data (no PIN, never calls the API): /phone-preview shows the page at 390px wide.
const STUB = String.raw`<script>
(function () {
  var mem = { gpa_pin: "preview", gpa_who: "Rohit" };
  Storage.prototype.getItem = function (k) { return k in mem ? mem[k] : null; };
  Storage.prototype.setItem = function (k, v) { mem[k] = String(v); };
  Storage.prototype.removeItem = function (k) { delete mem[k]; };
  var T = new Date(Date.now() + 19800000).toISOString().slice(0, 10);
  function ago(n) { return new Date(Date.parse(T) - n * 86400000).toISOString().slice(0, 10); }
  var now = new Date().toISOString();
  function inv(id, d, amt, o) { var x = { id: "i" + id, number: "INV-0" + (45000 + id), date: d, balance: amt, is_new: d === T, sent: false, ofd: true }; for (var k in (o || {})) x[k] = o[k]; return x; }
  function row(k, name, invs, o) { var x = { key: k, customer: name, phone: "+9190000000" + k.length, invoices: invs, total: invs.reduce(function (t, i) { return t + i.balance; }, 0), oldest: invs.map(function (i) { return i.date; }).sort()[0], maybe_paid: [], hold: null, skip: null, last_sent: null, unlinked: [], message: null }; for (var j in (o || {})) x[j] = o[j]; return x; }
  var rows = [
    row("a", "Sample Palm Villa 6", [inv(1, T, 412.5), inv(2, T, 384.43)], { last_sent: { by: "rohith", at: now } }),
    row("b", "Demo Degrees A710", [inv(3, T, 651.56)], { last_sent: { by: "rohith", at: now } }),
    row("c", "Demo Degrees B1604", [inv(4, T, 799.44, { ofd: false })]),
    row("d", "Example Towers T3 C1104", [inv(5, ago(1), 693.96)]),
    row("e", "Sample Greens 4071", [inv(6, ago(3), 1175.46), inv(7, ago(6), 820), inv(8, ago(9), 310.2)]),
    row("f", "Demo Heights Q601", [inv(9, ago(2), 288.75)], { maybe_paid: [{ amount: 288.75, paid_at: now, vpa: "demo@upi" }] }),
    row("g", "Example Lakeview J703", [inv(10, ago(5), 2135.8)]),
    row("h", "Sample Court 2093", [inv(11, ago(1), 145)], { hold: { by: "somya", note: "credit chat" } }),
    row("ph9000055555", "Example Villa 88 + Example Villa 88-1", [inv(12, T, 434.38, { customer: "Example Villa 88" }), inv(13, T, 73.78, { customer: "Example Villa 88-1" })], { names: ["Example Villa 88", "Example Villa 88-1"], name_keys: ["examplevilla88", "examplevilla881"] })
  ];
  var cards = [
    { source: "group", group: "Demo Fresh Fruits", sender: "Neha", at: now, name: "Demo Heights B703", flat: "B703", suggestions: [], sender_history: [], same_day: null, recent: [],
      raw: ["Hi, please send 1 kg pomegranate, 2 bunch coriander and 6 bananas for tomorrow morning"], deliver_by: "10:30", row_ids: [1],
      lines: [
        { item: "Pomegranate large", qty: 1, desc: "", text: "1 kg pomegranate", flags: [], include: true, ok: true, from: "listener", options: ["Pomegranate medium", "Pomegranate small"] },
        { item: "Coriander", qty: 0.5, desc: "2 bunch", text: "2 bunch coriander", flags: [], include: true, ok: true, from: "listener" },
        { item: "Yelakki banana", qty: 6, desc: "6 pcs", text: "6 bananas", flags: ["check pieces"], include: true, ok: false, from: "listener" }] },
    { source: "group", group: "Example Villas", sender: "+91 9xxxx", at: now, name: "Example Villa 127", flat: "127", suggestions: [], sender_history: [], same_day: T + "-examplevilla127", recent: [ago(1) + "-examplevilla127", T + "-examplevilla127", ago(-1) + "-examplevilla127"],
      raw: ["Add 500g green peas please"], row_ids: [2],
      lines: [{ item: "Green peas", qty: 0.5, desc: "", text: "500g green peas", flags: [], include: true, ok: true, from: "listener" }] }
  ];
  var catalog = [{ name: "Pomegranate large", unit: "kg" }, { name: "Coriander", unit: "kg" }, { name: "Yelakki banana", unit: "pcs" }, { name: "Green peas", unit: "kg" }];
  function reply(b) {
    var a = b.action;
    if (a === "login") return { role: "staff", live: true };
    if (a === "refresh") return { list: { rows: rows, unmatched: [] }, recon: { counts: {} }, live: true };
    if (a === "orders_pending") return { cards: JSON.parse(JSON.stringify(cards)), catalog: catalog, date: T, log: [], refreshed_at: now, refreshed_by: "Rohit" };
    if (a === "recorded") return { rows: [], from: b.from, to: b.to };
    if (b.numbers) return { dates: {} };
    return { error: "Preview only" };
  }
  window.fetch = function (u, o) {
    var b = {}; try { b = JSON.parse((o && o.body) || "{}"); } catch (e) {}
    var j = reply(b);
    return Promise.resolve(new Response(JSON.stringify(j), { status: j.error ? 400 : 200, headers: { "content-type": "application/json" } }));
  };
  window.confirm = function () { return false; }; window.alert = function () {};
  var v = new URLSearchParams(location.search).get("v");
  if (v) window.addEventListener("load", function () { setTimeout(function () { var b = document.querySelector('[data-v="' + v + '"]'); if (b) b.click(); }, 300); });
})();
</script>`;
const PREVIEW_APP = PAGE.replace("<script>\nvar API", STUB + "\n<script>\nvar API").replace("<title>", '<meta name="preview" content="1"><title>');
const PREVIEW = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>Phone preview</title><style>body{margin:0;background:#ddd;font:14px system-ui;display:flex;gap:20px;padding:16px;flex-wrap:wrap}figure{margin:0}iframe{width:390px;height:844px;border:0;background:#fff;border-radius:18px;box-shadow:0 2px 12px #0003}</style></head><body>' +
  '<figure><figcaption>Reminders (made-up data)</figcaption><iframe src="/phone-preview/app?v=rem"></iframe></figure>' +
  '<figure><figcaption>New orders (made-up data)</figcaption><iframe src="/phone-preview/app?v=new"></iframe></figure></body></html>';
const hp = { ...h, "X-Frame-Options": "SAMEORIGIN" };
Bun.serve({
  port: Number(Bun.env.PORT || 3000),
  fetch(req) {
    const p = new URL(req.url).pathname.replace(/\/+$/, "");
    if (p === "" || p === "/accounts") return new Response(PAGE, { headers: h });
    if (p === "/phone-preview") return new Response(PREVIEW, { headers: hp });
    if (p === "/phone-preview/app") return new Response(PREVIEW_APP, { headers: hp });
    if (p === "/health") return new Response("ok");
    return new Response("Not found", { status: 404 });
  },
});

