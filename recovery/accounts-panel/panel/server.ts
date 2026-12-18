// Accounts panel: one page that calls the accounts-recon edge function.
// Run on Railway (Bun) like the buyer app. Routes: "/" panel, "/health".
const PAGE = String.raw`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Payment reminders · theGoodPapaya</title>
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
  .muted { color:var(--m); font-size:13px; }
  .warn { background:#fff4e0; border:1px solid #f0c27a; color:#6b4200; padding:8px 10px; border-radius:8px; margin:8px 0 0; }
  .dry { background:#eef3ff; border:1px solid #a9bdf5; color:#20306b; padding:8px 10px; border-radius:8px; margin:8px 0 0; }
  main { padding:10px 14px 60px; max-width:900px; margin:0 auto; }
  .card { background:#fff; border:1px solid var(--b); border-radius:12px; padding:10px 12px; margin:10px 0; }
  .top { display:flex; justify-content:space-between; gap:10px; align-items:baseline; }
  .name { font-weight:600; font-size:16px; }
  .amt { font-weight:700; font-size:16px; white-space:nowrap; }
  .inv { font-size:13px; color:#444; margin:4px 0; }
  .flag { display:inline-block; font-size:12px; border-radius:6px; padding:2px 6px; margin:4px 4px 0 0; }
  .f-a { background:#fff1d6; color:#7a4b00; } .f-g { background:#e3f4e8; color:#145c2b; } .f-r { background:#fde7e5; color:#8a1c14; } .f-m { background:#eee; color:#444; }
  textarea.msg { width:100%; min-height:74px; margin:6px 0; background:#fafafa; resize:vertical; }
  .acts { display:flex; gap:6px; flex-wrap:wrap; }
  #login { max-width:340px; margin:60px auto; background:#fff; border:1px solid var(--b); border-radius:12px; padding:18px; }
  #login input { width:100%; margin:6px 0 10px; }
  .err { color:var(--r); font-size:14px; min-height:18px; }
  table { border-collapse:collapse; width:100%; font-size:13px; }
  td, th { border-bottom:1px solid var(--b); padding:5px 4px; text-align:left; vertical-align:top; }
  .hide { display:none; }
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
  <h1>Payment reminders</h1>
  <div class="bar">
    <button class="p" id="refresh">Refresh</button>
    <span class="muted" id="stamp">Not refreshed yet</span>
  </div>
  <div id="drybox" class="dry hide">Test mode: payments are checked but nothing is written to Zoho, and pay links are not made yet.</div>
  <div id="stale" class="warn hide">The list is more than 30 minutes old. Press Refresh before you send, so anyone who paid drops off.</div>
  <div class="bar" style="margin-top:8px">
    <span class="tabs bar" id="tabs">
      <button data-t="send" class="on">To send</button>
      <button data-t="hold">Held</button>
      <button data-t="sent">Sent today</button>
      <button data-t="skip">Don't remind</button>
      <button data-t="all">All</button>
    </span>
    <input id="q" placeholder="Search name or invoice" style="flex:1;min-width:140px">
  </div>
  <div class="muted" id="sum" style="margin-top:6px"></div>
</header>
<main>
  <div id="rows"></div>
  <div class="card" id="unmatchedBox">
    <div class="top"><div class="name">Payments not matched to an invoice</div><button id="togU">Show</button></div>
    <div class="muted">Razorpay payments (last 14 days) that couldn't be tied to an unpaid Zoho invoice. A customer flagged "may have paid" above has one of these that fits.</div>
    <div id="unmatched" class="hide"></div>
  </div>
</main>
</div>

<script>
var API = "https://fykqprogzqcfzrgwlrem.supabase.co/functions/v1/accounts-recon";
var S = { pin: localStorage.getItem("gpa_pin") || "", key: "", who: localStorage.getItem("gpa_who") || "", role: "", live: false, data: null, at: 0, tab: "send", msgs: {} };
var qs = new URLSearchParams(location.search);
if (qs.get("key")) { S.key = qs.get("key"); history.replaceState(null, "", location.pathname); }
function $(id) { return document.getElementById(id); }
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
function rupee(n) { return "₹" + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 }); }
function istDay(iso) { return new Date(new Date(iso).getTime() + 19800000).toISOString().slice(0, 10); }
function istTime(iso) { var d = new Date(iso); return d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }); }
function todayIST() { return istDay(new Date().toISOString()); }
function daysAgo(day) { return Math.round((Date.parse(todayIST()) - Date.parse(day)) / 86400000); }

function api(body) {
  if (S.key) body.key = S.key; else body.pin = S.pin;
  body.by = S.who || (S.key ? "Owner" : "Panel");
  return fetch(API, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
    .then(function (r) { return r.json().then(function (j) { if (!r.ok) { var e = new Error(j.error || ("Error " + r.status)); e.status = r.status; throw e; } return j; }); });
}

function login() {
  S.pin = $("pin").value.trim() || S.pin; S.who = $("who").value.trim() || S.who;
  $("lerr").textContent = "";
  api({ action: "login" }).then(function (j) {
    S.role = j.role; S.live = j.live;
    if (!S.key) localStorage.setItem("gpa_pin", S.pin);
    if (S.who) localStorage.setItem("gpa_who", S.who);
    $("login").classList.add("hide"); $("app").classList.remove("hide");
    $("drybox").classList.toggle("hide", S.live);
    refresh();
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
  if (r.last_sent && istDay(r.last_sent.at) === todayIST()) return "sent";
  return "send";
}

function render() {
  var d = S.data; if (!d) return;
  var q = $("q").value.trim().toLowerCase();
  var counts = { send: 0, hold: 0, sent: 0, skip: 0, all: d.rows.length }, amt = { send: 0 };
  d.rows.forEach(function (r) { var s = state(r); counts[s]++; if (s === "send") amt.send += r.total; });
  Array.prototype.forEach.call($("tabs").children, function (b) {
    var t = b.getAttribute("data-t"); b.classList.toggle("on", t === S.tab);
    b.textContent = b.textContent.replace(/ \(\d+\)$/, "") + " (" + counts[t] + ")";
  });
  $("sum").textContent = counts.send + " to send, " + rupee(Math.round(amt.send)) + " due. Oldest invoices first.";
  var html = "";
  d.rows.forEach(function (r) {
    var s = state(r);
    if (S.tab !== "all" && s !== S.tab) return;
    if (q && (r.customer + " " + r.invoices.map(function (i) { return i.number; }).join(" ")).toLowerCase().indexOf(q) < 0) return;
    html += card(r, s);
  });
  $("rows").innerHTML = html || '<div class="card muted">Nothing here.</div>';
  renderUnmatched();
  $("stale").classList.toggle("hide", Date.now() - S.at < 30 * 60000);
}

function card(r, s) {
  var invs = r.invoices.map(function (i) { return esc(i.number) + " · " + i.date.slice(8, 10) + "/" + i.date.slice(5, 7) + " · " + rupee(i.balance); }).join("<br>");
  var flags = "";
  var age = daysAgo(r.oldest);
  flags += '<span class="flag f-m">' + age + (age === 1 ? " day" : " days") + " old</span>";
  r.maybe_paid.forEach(function (p) { flags += '<span class="flag f-a">May have paid: ' + rupee(p.amount) + " on " + esc(istTime(p.paid_at)) + (p.vpa ? " from " + esc(p.vpa) : "") + "</span>"; });
  if (r.hold) flags += '<span class="flag f-a">Held by ' + esc(r.hold.by) + (r.hold.note ? ": " + esc(r.hold.note) : "") + "</span>";
  if (r.last_sent) flags += '<span class="flag f-g">Sent ' + esc(istTime(r.last_sent.at)) + " by " + esc(r.last_sent.by) + "</span>";
  if (r.skip) flags += '<span class="flag f-m">Don\'t remind' + (r.skip.reason ? ": " + esc(r.skip.reason) : "") + "</span>";
  if (r.unlinked.length) flags += '<span class="flag f-r">No order for ' + esc(r.unlinked.join(", ")) + ": send by hand</span>";
  if (!r.phone) flags += '<span class="flag f-r">No phone on file</span>';
  var msg = S.msgs[r.key] || r.message;
  var k = esc(r.key);
  var acts = "";
  if (msg) {
    acts += '<button data-a="copy" data-k="' + k + '">Copy</button>';
    if (r.phone) acts += '<button data-a="wa" data-k="' + k + '">Open WhatsApp</button>';
  } else if (!r.unlinked.length && r.phone) {
    acts += '<button data-a="link" data-k="' + k + '">Make pay link</button>';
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
  var now = new Date().toISOString(), by = S.who || "Panel";
  if (mark === "sent") { r.last_sent = { at: now, by: by, amount: r.total }; r.hold = null; }
  if (mark === "hold") r.hold = { note: note, by: by, at: now };
  if (mark === "unhold") r.hold = null;
}

document.addEventListener("click", function (e) {
  var b = e.target.closest("button"); if (!b) return;
  var a = b.getAttribute("data-a"), k = b.getAttribute("data-k"), p = b.getAttribute("data-p");
  if (b.parentNode && b.parentNode.id === "tabs") { S.tab = b.getAttribute("data-t"); render(); return; }
  if (!a) return;
  var r = k ? row(k) : null, msg = r ? (S.msgs[r.key] || r.message) : "";
  if (a === "copy") { copy(msg).then(function () { b.textContent = "Copied"; setTimeout(function () { b.textContent = "Copy"; }, 1500); }); return; }
  if (a === "wa") { window.open("https://wa.me/91" + r.phone + "?text=" + encodeURIComponent(msg), "_blank", "noopener"); return; }
  b.disabled = true;
  var done = function () { render(); }, fail = function (err) { alert(err.message); b.disabled = false; };
  if (a === "link") {
    b.textContent = "Making link…";
    api({ action: "make_link", customer_key: r.key, customer: r.customer }).then(function (j) {
      if (j.error) throw new Error(j.error);
      S.msgs[r.key] = j.message; if (j.link) r.link = j.link; done();
    }).catch(fail);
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
    api({ action: "unskip", customer_key: r.key, customer: r.customer }).then(function () { r.skip = null; done(); }).catch(fail);
  } else if (a === "apply") {
    var sel = $("s_" + p); if (!confirm("Record this payment against " + sel.options[sel.selectedIndex].text + "?")) { b.disabled = false; return; }
    api({ action: "apply", payment_id: p, invoice_ids: [sel.value] }).then(function (j) { if (j.error) throw new Error(j.error); alert(j.dry_run ? "Test mode: would record " + rupee(j.applied) + " on " + j.invoices.join(", ") : "Recorded " + rupee(j.applied) + " on " + j.invoices.join(", ")); refresh(); }).catch(fail);
  } else if (a === "dismiss") {
    var why2 = prompt("Dismiss this payment? Note (e.g. already marked paid):"); if (why2 === null) { b.disabled = false; return; }
    api({ action: "dismiss", payment_id: p, note: why2 }).then(function () { S.data.unmatched = S.data.unmatched.filter(function (x) { return x.payment_id !== p; }); done(); }).catch(fail);
  }
});
$("go").onclick = login;
$("pin").onkeydown = function (e) { if (e.key === "Enter") login(); };
$("refresh").onclick = refresh;
$("q").oninput = render;
$("togU").onclick = function () { $("unmatched").classList.toggle("hide"); renderUnmatched(); };
setInterval(function () { if (S.at) $("stale").classList.toggle("hide", Date.now() - S.at < 30 * 60000); }, 60000);
$("who").value = S.who;
if (S.pin || S.key) login();
</script>
</body>
</html>
`;
const h = { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache", "X-Frame-Options": "DENY", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex" };
Bun.serve({
  port: Number(Bun.env.PORT || 3000),
  fetch(req) {
    const p = new URL(req.url).pathname.replace(/\/+$/, "");
    if (p === "" || p === "/accounts") return new Response(PAGE, { headers: h });
    if (p === "/health") return new Response("ok");
    return new Response("Not found", { status: 404 });
  },
});
