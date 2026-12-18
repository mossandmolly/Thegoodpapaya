const BUYER = String.raw`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<meta name="theme-color" content="#f26b1d">
<title>theGoodPapaya buying</title>
<style>
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:#fdf8f3;color:#2b2320;font-size:15px}
header{background:#f26b1d;color:#fff;padding:10px 12px;position:sticky;top:0;z-index:6;display:flex;justify-content:space-between;align-items:center;gap:8px}
header b{font-size:17px}
header input[type=date]{font-size:14px;padding:5px 6px;border:0;border-radius:8px}
.dnav{display:flex;align-items:center;gap:4px}
.dnav button{background:#fff;color:#a54510;padding:5px 11px;font-size:17px;line-height:1;border-radius:8px}
.dnav button:disabled{opacity:.4}
main{padding:8px;max-width:760px;margin:0 auto 190px}
.card{background:#fff;border-radius:12px;padding:12px;margin-bottom:10px;box-shadow:0 1px 3px rgba(0,0,0,.07)}
h2{font-size:15px;margin:0 0 8px;color:#a54510}
.sec>summary{list-style:none;cursor:pointer;display:flex;align-items:center;gap:6px}.sec>summary::-webkit-details-marker{display:none}
.sec>summary h2{margin:0;flex:1}.sec>summary:after{content:"▸";color:#a54510;font-size:14px}.sec[open]>summary:after{content:"▾"}
.sec[open]>summary{margin-bottom:8px}
.banner{padding:8px 10px;border-radius:8px;margin-bottom:8px;font-size:14px}
.warn{background:#fff3cd;color:#7a5b00}.late{background:#fde2e1;color:#9b1c1c}
.muted{color:#8a7a6a;font-size:13px}
input,select{font-family:inherit}
.search{width:100%;font-size:16px;padding:10px;border:1px solid #eee0d0;border-radius:10px;background:#fff}
.pills{display:flex;gap:6px;overflow-x:auto;padding:8px 0 4px;-webkit-overflow-scrolling:touch}
.pill{flex:none;padding:6px 12px;border-radius:16px;background:#fdf3e7;border:1px solid #f0dcc0;font-size:13px;color:#5c4f42}
.pill.on{background:#f26b1d;border-color:#f26b1d;color:#fff;font-weight:600}
table{width:100%;border-collapse:collapse}
th{text-align:left;color:#8a7a6a;font-weight:600;font-size:12px;padding:6px 4px;border-bottom:1px solid #eee0d0;position:sticky;top:50px;background:#fdf8f3;z-index:2}
td{padding:6px 4px;border-bottom:1px solid #f1e9df;vertical-align:middle;font-size:14px}
td.name{max-width:120px;word-break:break-word;line-height:1.2;background:#fdf0e1;font-weight:600;color:#5a3412}
tr.bought td.name{background:#fbe2c6}tr.paid td.name{background:#dcefe0;color:#1d4d2b}
td.name small{display:block;color:#a99}
tr.bought{background:#fff7ef}
tr.paid{background:#eef8f0}
.tg{display:inline-flex;border:1px solid #eee0d0;border-radius:8px;overflow:hidden}
.tg span{padding:6px 9px;font-size:13px;color:#8a7a6a;background:#fff}
.tg span.on.y{background:#22a046;color:#fff;font-weight:700}
.tg span.on.n{background:#eee;color:#555;font-weight:600}
.num{width:58px;font-size:15px;padding:6px 5px;border:1px solid #eee0d0;border-radius:6px;background:#fff}
.num:disabled{background:#f6f2ee;color:#bbb}
.unit{font-size:12px;color:#a54510;padding:4px 2px;border:0;background:none;text-decoration:underline}
.pick{width:24px;height:24px}
.addl{display:block;margin-top:5px;padding:4px 9px;border:1.5px solid #f26b1d;border-radius:12px;color:#a54510;background:#fff;font-size:12px;font-weight:700}
.src{display:block;margin-top:3px;font-size:13px;padding:4px;border:1px solid #eee0d0;border-radius:6px;background:#fff;max-width:118px}
.src.need{border-color:#f26b1d;color:#a54510}
.src:disabled{background:#f6f2ee;color:#bbb;border-color:#eee}
.paidtag{font-size:11px;font-weight:700;color:#1d6b33}
.bar{position:fixed;left:0;right:0;bottom:0;background:#fff;box-shadow:0 -2px 8px rgba(0,0,0,.12);padding:10px 12px;z-index:7}
.bar .row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;max-width:760px;margin:0 auto}
.bar .tot{font-weight:700;font-size:16px;flex:1;min-width:150px}
.chip{padding:7px 12px;border-radius:16px;background:#f3ede8;font-size:14px;border:1.5px solid transparent}
.chip.on{background:#ffe3d1;border-color:#f26b1d;color:#a54510;font-weight:600}
.filebtn{display:inline-block;padding:9px 12px;border:2px dashed #f26b1d;border-radius:10px;color:#a54510;font-weight:600;font-size:14px}
.filebtn input{display:none}
button{font-size:15px;border:0;border-radius:10px;padding:11px 14px;font-weight:600}
.primary{background:#f26b1d;color:#fff}
.primary:disabled{background:#f5b48c}
.ghost{background:#f3ede8;color:#333}
#thumb{height:40px;border-radius:6px;display:none}
.hist div{padding:6px 0;border-bottom:1px solid #f2f2f2;font-size:14px}
.srct{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px}
.srct span{background:#fff;border:1px solid #f0dcc0;border-radius:14px;padding:5px 10px;font-size:13px}
.srct b{color:#a54510}
.srct span{cursor:pointer}.srct span.on{background:#f26b1d;border-color:#f26b1d;color:#fff}.srct span.on b{color:#fff}
.sl{padding:7px 0;border-bottom:1px solid #f1e9df}tr.sv .sl{padding:0;border:0}tr.sv .sl .sn{font-size:13px;padding:4px 6px;font-weight:400}
.sl .sn{width:100%;font-size:15px;padding:6px;border:1px solid #f0c99c;border-radius:6px;margin-bottom:4px;background:#fdf0e1;font-weight:600;color:#5a3412}
.sl .pt{font-size:11px;color:#8a7a6a;margin:0 0 3px}
.stk td:first-child{background:#fdf0e1;font-weight:600;color:#5a3412}
.slr{display:flex;gap:5px;align-items:center;flex-wrap:wrap}
.slr .src{display:inline-block;margin:0;max-width:none;width:auto}
.sbtn{padding:6px 10px;font-size:13px}
.sbtn:disabled{opacity:.45}
.sph{background:#fdf3e7;padding:6px 8px;border-radius:8px;margin-top:8px;font-size:13px}
.st.green{color:#1d6b33}.st.red{color:#c33}.st.yellow,.st.pending{color:#b08800}
.sl small{display:block;margin-top:3px;color:#b06a00}
.expf{display:flex;gap:6px;margin-bottom:6px}.expf select,.expf input{flex:1;min-width:0;font-size:16px;padding:9px;border:1px solid #ddd;border-radius:8px;background:#fff}.exl{display:flex;gap:8px;align-items:center;padding:6px 0;border-top:1px solid #f1ebe4;font-size:14px}.exl span{flex:1}.exl small{color:#a99}.exl b{white-space:nowrap}.exl button{background:none;color:#c33;padding:2px 6px;font-size:18px}
.stk td{font-size:14px;padding:5px 4px}.stk td small{display:block;color:#a99}.stk td.r{text-align:right;white-space:nowrap}
#toast{position:fixed;left:12px;right:12px;bottom:120px;background:#222;color:#fff;padding:12px;border-radius:12px;display:none;z-index:9;text-align:center}
.hidden{display:none}
#login{max-width:420px;margin:30px auto}
#login input{width:100%;font-size:18px;padding:12px;border:1.5px solid #ddd;border-radius:10px;margin:4px 0 10px}
</style>
</head>
<body>
<header><b>theGoodPapaya buying</b><span class="dnav"><button id="prevD" title="Previous day">&lt;</button><input type="date" id="day"><button id="nextD" title="Next day">&gt;</button> <small id="who"></small></span></header>
<main>

<div id="login" class="card hidden">
  <h2>Sign in once</h2>
  <div class="muted">Your name</div><input id="lname" autocomplete="name" placeholder="e.g. Ramesh">
  <div class="muted">PIN</div><input id="lpin" inputmode="numeric" type="password" placeholder="4-digit PIN">
  <button class="primary" id="lgo" style="width:100%">Start</button>
  <p id="lerr" class="muted"></p>
</div>

<div id="app" class="hidden">
  <div id="timeBanner" class="banner warn"></div>
  <div id="queueBanner" class="banner warn hidden"></div>
  <div id="srcTotals" class="srct"></div>
  <details class="card sec" id="secPay">
    <summary><h2 id="savedTitle">Payments for this day</h2></summary>
    <div id="saved"><p class="muted">Loading…</p></div>
  </details>
  <datalist id="catNames"></datalist>
  <details class="card sec" id="secItems" style="padding:8px" open>
    <summary><h2 id="itemsTitle">Items</h2></summary>
    <div style="display:flex;gap:6px"><input class="search" id="q" placeholder="Search item… e.g. pap" autocomplete="off"><select id="srcF" class="search" style="width:auto;flex:none" title="Show rows of one source"></select><select id="sortF" class="search" style="width:auto;flex:none" title="Sort items"></select></div>
    <div class="pills" id="cats"></div>
    <table>
      <thead><tr><th>Item</th><th>Bought?</th><th>Qty</th><th>₹ paid</th></tr></thead>
      <tbody id="rows"></tbody>
    </table>
    <div style="padding:8px 0"><button class="ghost" id="addOther">+ Item not in list</button></div>
  </details>

  <details class="card sec" id="expCard" open>
    <summary><h2 id="expTitle">Other expenses</h2></summary>
    <div class="muted" style="margin-bottom:8px">Auto, paper bags, cleaning and the like. These go to the expenses list, not the item list.</div>
    <div class="expf"><select id="expCat"></select><input id="expAmt" inputmode="decimal" placeholder="₹ amount"></div>
    <input id="expNote" class="search" placeholder="What for? e.g. KR auto, 10 paper bags" maxlength="120" autocomplete="off">
    <button class="primary" id="expBtn" style="margin-top:8px">Save expense</button>
    <div id="expList" style="margin-top:10px"></div>
  </details>

  <details class="card sec" id="secRate">
    <summary><h2>Market rate sheet</h2></summary>
    <div class="muted" style="margin-bottom:8px">Wrote today's rates on paper? Send a photo.</div>
    <select id="rateMk" class="src" style="display:inline-block;max-width:none;margin:0 0 8px"></select><br><label class="filebtn"><span id="rateTxt">Add rate sheet photo</span><input id="ratePhoto" type="file" accept="image/*"></label>
    <button class="primary" id="rateBtn" disabled>Send</button>
  </details>

  <details class="card sec" id="secHist">
    <summary><h2>Payments saved on this phone</h2></summary>
    <div class="hist" id="hist"><p class="muted">Nothing yet.</p></div>
  </details>
  <p class="muted" style="text-align:center"><a href="#" id="logout" style="color:#999">Not you? Change name</a></p>
</div>
</main>

<div class="bar hidden" id="bar">
  <div class="row">
    <span class="tot" id="selInfo">Mark items you bought as Yes</span>
    <span class="chip on" data-m="upi">UPI</span><span class="chip" data-m="cash">Cash</span>
  </div>
  <div class="row" style="margin-top:8px">
    <label class="filebtn"><span id="shotTxt">Add screenshot</span><input id="shot" type="file" accept="image/*"></label>
    <img id="thumb" alt="">
    <span style="flex:1"></span>
    <button class="primary" id="payBtn" disabled>Save payment</button>
  </div>
</div>
<div id="toast"></div>

<script>
var API = "https://fykqprogzqcfzrgwlrem.supabase.co/functions/v1/buyer-app";
var UNITS = ["kg","pc","box","bunch","pkt"];
var S = {
  get: function(k, d){ try { var v = localStorage.getItem("gpb_"+k); return v ? JSON.parse(v) : d; } catch(e){ return d; } },
  set: function(k, v){ localStorage.setItem("gpb_"+k, JSON.stringify(v)); }
};
var catalog = S.get("catalog", []);
var queue = S.get("queue", []);
var hist = S.get("hist", []);
var SOURCES = ["KR Market","Yeshwanthpur","Huskur","Local"];
var srcF = S.get("srcF", "");
var sortF = S.get("sortF", "az");
var EUNITS = ["kg","pc","box","bunch","pkt","bag","crate"];
var dayData = null;
var mkF = ""; /* market pill filter */
var day, rows = {}, cat = "All", method = "upi", shot = null, rateShot = null;

function $(id){ return document.getElementById(id); }
function toast(t, ms){ var e=$("toast"); e.textContent=t; e.style.display="block"; clearTimeout(e._t); e._t=setTimeout(function(){e.style.display="none";}, ms||2500); }
function ist(){ var d=new Date(Date.now()+330*60000); return {date:d.toISOString().slice(0,10), h:d.getUTCHours()}; }
function rupee(n){ return "₹" + (Math.round(n*100)/100).toLocaleString("en-IN"); }
function uid(){ return Date.now().toString(36)+Math.random().toString(36).slice(2,10); }
function esc(s){ return String(s).replace(/[&<>"]/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); }
function api(body){
  return fetch(API, {method:"POST", headers:{"content-type":"application/json"}, body:JSON.stringify(body)})
    .then(function(r){ return r.json().then(function(j){ if(!r.ok) { var e=new Error(j.error||("Error "+r.status)); e.status=r.status; throw e; } return j; }); });
}

/* rows for a day: key -> {key, catalog_id, name, unit, bought, qty, cost, pick, paid} */
function loadDay(d){ day=d; rows = S.get("day_"+d, {}); dayData=null; $("nextD").disabled = d>=ist().date; renderAll(); renderExp(); loadSaved(); }
function shiftDay(n){ var t=new Date(day+"T00:00:00Z"); t.setUTCDate(t.getUTCDate()+n); var s=t.toISOString().slice(0,10); if(n>0 && s>ist().date) return; $("day").value=s; loadDay(s); }
function saveDay(){ S.set("day_"+day, rows); }
function rowFor(c){ var k = c.id ? "c"+c.id : c.key; if(!rows[k]) rows[k] = {key:k, catalog_id:c.id||null, name:c.name, unit:UNITS.indexOf(c.unit)>=0?c.unit:"kg", bought:false, qty:"", cost:"", src:"", pick:false, paid:null}; return rows[k]; }
function ready(r){ return r.bought && !r.paid && !!r.src && Number(r.qty)>0 && r.cost!=="" && Number(r.cost)>=0; }

function showApp(){
  $("login").classList.add("hidden"); $("app").classList.remove("hidden"); $("bar").classList.remove("hidden");
  $("who").textContent = S.get("name","");
  $("day").value = ist().date; loadDay(ist().date);
  renderTime(); renderQueue(); renderHist();
  api({action:"catalog", pin:S.get("pin","")}).then(function(j){ catalog=j.items; S.set("catalog", catalog); renderAll(); })
  .catch(function(e){ if(e.status===401){ logout(); toast("PIN changed. Please sign in again."); } });
  flushQueue();
}
$("srcF").innerHTML='<option value="">All sources</option>'+SOURCES.map(function(m){ return '<option>'+m+'</option>'; }).join("");
$("srcF").value=srcF; $("srcF").onchange=function(){ srcF=this.value; S.set("srcF",srcF); resort(); renderRows(); };
$("sortF").innerHTML='<option value="az">A to Z</option><option value="new">Newest added</option><option value="old">Oldest added</option>';
$("sortF").value=sortF; $("sortF").onchange=function(){ sortF=this.value; S.set("sortF",sortF); renderRows(); };
$("rateMk").innerHTML='<option value="">Which market?</option>'+SOURCES.map(function(m){ return '<option>'+m+'</option>'; }).join("");
$("day").onchange=function(){ if(this.value) loadDay(this.value); };
$("prevD").onclick=function(){ shiftDay(-1); };
$("nextD").onclick=function(){ shiftDay(1); };

$("lgo").onclick = function(){
  var n=$("lname").value.trim(), p=$("lpin").value.trim();
  if(!n){ $("lerr").textContent="Please type your name."; return; }
  $("lgo").disabled=true; $("lerr").textContent="Checking…";
  api({action:"login", pin:p}).then(function(){ S.set("name",n); S.set("pin",p); showApp(); })
  .catch(function(e){ $("lerr").textContent = e.status===401 ? "Wrong PIN." : "No network. Try again."; })
  .then(function(){ $("lgo").disabled=false; });
};
function logout(){ S.set("pin",""); $("app").classList.add("hidden"); $("bar").classList.add("hidden"); $("login").classList.remove("hidden"); $("lname").value=S.get("name",""); }
$("logout").onclick=function(e){ e.preventDefault(); logout(); };

function renderTime(){
  var t=ist(), b=$("timeBanner");
  if(t.h>=18){ b.className="banner late"; b.textContent="It's after 6 PM. Payments saved now are marked late."; }
  else { b.className="banner warn"; b.textContent="Save every payment today before 6 PM."; }
}
setInterval(renderTime, 60000);

function renderCats(){
  var cs=["All","Purchased"]; catalog.forEach(function(c){ if(c.category && cs.indexOf(c.category)<0) cs.push(c.category); });
  $("cats").innerHTML = cs.map(function(c){ return '<span class="pill'+(c===cat?' on':'')+'" data-c="'+esc(c)+'">'+esc(c)+'</span>'; }).join("");
}
$("cats").onclick=function(e){ var c=e.target.getAttribute("data-c"); if(!c) return; cat=c; renderAll(); };
$("q").oninput=function(){ resort(); renderRows(); };

var GROUPS={};
function nkey(n){ return String(n||"").trim().toLowerCase(); }
function buildGroups(){
  var g={}, byName={};
  catalog.forEach(function(c){ var k="c"+c.id; g[k]={key:k, id:c.id, name:c.name, unit:c.unit, cat:c.category||"Other", active:c.active, saved:[], stock:[], local:[]}; byName[nkey(c.name)]=k; });
  function gFor(id, name, cat, unit){
    var k=(id && g["c"+id]) ? "c"+id : byName[nkey(name)];
    if(!k){ k="n:"+nkey(name); g[k]={key:k, id:null, name:name, unit:unit||"kg", cat:cat||"Other", saved:[], stock:[], local:[]}; byName[nkey(name)]=k; }
    return g[k];
  }
  ((dayData&&dayData.payments)||[]).forEach(function(p){
    p.lines.forEach(function(l){
      var t=new Date(l.created_at||p.at).getTime(), tm=new Date(t+330*60000).toISOString().slice(11,16);
      var tag=tm+' · '+(p.buyer_name||"")+' · '+(p.method==="upi"?"UPI":"Cash");
      gFor(l.catalog_id, l.item_name, null, l.unit).saved.push({l:l, tag:tag, mk:lineMk(l,p), t:t});
    });
  });
  ((dayData&&dayData.stock)||[]).forEach(function(r){ gFor(null, r.item_name).stock.push(r); });
  Object.keys(rows).forEach(function(k){ var r=rows[k];
    if(k.indexOf("c")===0 && g[k]) g[k].local.push(k);
    else gFor(r.catalog_id, r.name, r.cat, r.unit).local.push(k);
  });
  GROUPS=g; return g;
}
function gLocal(x){ return x.local.filter(function(k){ return rows[k] && (rows[k].bought||rows[k].paid); }); }
function listGroups(){
  var g=buildGroups(), q=nkey($("q").value), words=q?q.split(/\s+/):[], m=mkF||srcF, out=[];
  Object.keys(g).forEach(function(k){ var x=g[k], n=nkey(x.name);
    if(words.length && !words.every(function(w){ return n.indexOf(w)>=0; })) return;
    var sv=x.saved, st=x.stock, lc=gLocal(x);
    if(m && !words.length){
      sv=sv.filter(function(s){ return s.mk===m; }); st=st.filter(function(r){ return stockMk(r.source)===m; }); lc=lc.filter(function(k2){ return rows[k2].src===m; });
      if(!sv.length && !st.length && !lc.length) return;
    }
    var has=sv.length+st.length+lc.length;
    if(cat==="Purchased" && !has) return;
    if(cat!=="All" && cat!=="Purchased" && x.cat!==cat) return;
    if(!q && cat==="All" && x.active===false && !has) return;
    out.push({g:x, sv:sv, st:st, lc:lc, has:has});
  });
  function az(a,b){ return a.g.name.localeCompare(b.g.name,"en",{sensitivity:"base"}) || (a.g.key<b.g.key?-1:1); }
  if(sortF==="new" || sortF==="old"){
    var dir=sortF==="new"?-1:1;
    out.forEach(function(x){ x.sv=x.sv.slice().sort(function(a,b){ return dir*(a.t-b.t); }); x.t=x.sv.length ? x.sv[0].t : null; });
    out.sort(function(a,b){ if(a.t==null && b.t==null) return az(a,b); if(a.t==null) return 1; if(b.t==null) return -1; return dir*(a.t-b.t) || az(a,b); });
  } else out.sort(az);
  return out;
}
function addLine(o){
  var nk="x_"+uid(); rows[nk]={key:nk, catalog_id:o.catalog_id||null, name:o.name, unit:o.unit||"kg", cat:o.cat||"Other", bought:true, qty:"", cost:"", src:srcF||mkF||"", pick:false, paid:null};
  saveDay(); renderAll(); toast("Added another "+o.name+" line. Pick its source, qty and ₹.");
  var ni=document.querySelector('[data-src="'+nk+'"]'); if(ni){ if(ni.scrollIntoView) ni.scrollIntoView({block:"center"}); ni.focus(); }
}
function resort(){}
function localRow(g, k, btn){
  var r = rows[k] || {bought:false, qty:"", cost:"", unit:UNITS.indexOf(g.unit)>=0?g.unit:"kg"};
  var dis = (!r.bought || r.paid) ? " disabled" : "";
  var last = r.paid ? '<br><span class="paidtag">'+(r.paid.m==="upi"?"UPI":"Cash")+' ✓ sending'+(r.paid.shot?'':' · <span style="color:#b08800">no proof</span>')+'</span>' : '';
  return '<tr class="'+(r.paid?'paid':(r.bought?'bought':''))+'" data-k="'+k+'">'+
    '<td class="name">'+esc(r.name||g.name)+(k.indexOf("x_")===0?' <small style="display:inline;color:#a54510">another line</small>':'')+srcSel(k, r, dis)+btn+'</td>'+
    '<td><span class="tg" data-tg="'+k+'"><span class="y'+(r.bought?' on':'')+'" data-v="1">Yes</span><span class="n'+(r.bought?'':' on')+'" data-v="0">No</span></span></td>'+
    '<td><input class="num" inputmode="decimal" data-f="qty" data-k="'+k+'" value="'+esc(r.qty)+'"'+dis+'><br><button class="unit" data-u="'+k+'"'+dis+'>'+esc(r.unit)+'</button></td>'+
    '<td><input class="num" inputmode="decimal" data-f="cost" data-k="'+k+'" value="'+esc(r.cost)+'"'+dis+' style="width:66px">'+last+'</td></tr>';
}
function renderRows(){
  var items=listGroups();
  var pc=Object.keys(GROUPS).filter(function(k){ var x=GROUPS[k]; return x.saved.length||x.stock.length||gLocal(x).length; }).length;
  if($("itemsTitle")) $("itemsTitle").textContent="Items for "+fmtD(day)+(pc?" · "+pc+" purchased":"");
  if(!items.length){ $("rows").innerHTML='<tr><td colspan="4" class="muted">'+(cat==="Purchased"||mkF?'Nothing purchased'+(mkF?' from '+esc(mkF):'')+' for '+fmtD(day)+' yet.':'No items match.')+'</td></tr>'; return; }
  $("rows").innerHTML = items.map(function(x){
    var g=x.g, out=[];
    x.sv.forEach(function(s){ out.push(function(btn){ return '<tr class="paid sv"><td class="name">'+esc(s.l.item_name)+'<small>'+esc(s.tag)+'</small>'+btn+'</td><td colspan="3">'+lineHtml(s.l)+'</td></tr>'; }); });
    x.st.forEach(function(r){ out.push(function(btn){ return '<tr class="paid"><td class="name">'+esc(g.name)+'<small>Stock tab'+(r.source?' · '+esc(r.source):'')+'</small>'+btn+'</td><td colspan="3" class="muted">'+(r.qty==null?'-':esc(r.qty))+' · '+(r.cost==null?'<span style="color:#b08800">no price</span>':rupee(r.cost))+' · fix in the stock tab</td></tr>'; }); });
    var lc=x.has ? x.lc : [g.key.indexOf("c")===0 ? g.key : g.local[0]].filter(Boolean);
    lc.forEach(function(k){ out.push(function(btn){ return localRow(g, k, btn); }); });
    var btn='<button class="addl" data-dup="'+esc(g.key)+'">+ another line</button>';
    return out.map(function(f,i){ return f(i===out.length-1?btn:''); }).join("");
  }).join("");
}
function srcSel(k, r, dis){
  if(r.paid) return r.src ? '<small>'+esc(r.src)+'</small>' : '';
  return '<select class="src'+(r.bought&&!r.src?' need':'')+'" data-src="'+k+'"'+dis+'><option value="">Source?</option>'+SOURCES.map(function(m){ return '<option'+(r.src===m?' selected':'')+'>'+m+'</option>'; }).join("")+'</select>';
}
function itemByKey(k){ if(k.indexOf("c")===0){ var id=k.slice(1); return catalog.filter(function(c){ return String(c.id)===id; })[0]; } return rows[k] ? {key:k, name:rows[k].name, unit:rows[k].unit} : null; }

$("rows").onclick=function(e){
  var t=e.target, tg=t.closest("[data-tg]");
  if(t.closest(".sl")){ savedClick(e); return; }
  if(tg && t.getAttribute("data-v")!==null){
    var k=tg.getAttribute("data-tg"), c=itemByKey(k); if(!c) return;
    var r=rowFor(c);
    if(r.paid){ toast("Already paid. It can't be changed here."); return; }
    r.bought = t.getAttribute("data-v")==="1"; if(!r.bought) r.pick=false;
    if(!r.bought && k.indexOf("x_")===0){ delete rows[k]; saveDay(); renderAll(); return; }
    saveDay(); renderRows(); renderBar();
    if(r.bought){ var inp=document.querySelector('input[data-f="qty"][data-k="'+k+'"]'); if(inp) inp.focus(); }
    return;
  }
  var dk=t.getAttribute("data-dup");
  if(dk){ var gg=GROUPS[dk]; if(!gg) return;
    addLine({catalog_id:gg.id, name:gg.name, unit:UNITS.indexOf(gg.unit)>=0?gg.unit:"kg", cat:gg.cat}); return; }
  var u=t.getAttribute("data-u");
  if(u){ var rr=rows[u]; if(!rr) return; rr.unit=UNITS[(UNITS.indexOf(rr.unit)+1)%UNITS.length]; saveDay(); t.textContent=rr.unit; return; }
};
$("rows").oninput=function(e){
  if(e.target.closest(".sl")) return;
  var f=e.target.getAttribute("data-f"), k=e.target.getAttribute("data-k"); if(!f||!rows[k]) return;
  rows[k][f]=e.target.value.trim(); saveDay();
  renderBar();
};
$("rows").onchange=function(e){
  if(e.target.closest(".sl")) return;
  var k=e.target.getAttribute("data-src"); if(!k||!rows[k]) return;
  rows[k].src=e.target.value; saveDay();
  e.target.classList.toggle("need", !rows[k].src);
  renderBar();
};
$("addOther").onclick=function(){
  var n=prompt("Item name"); if(!n||!n.trim()) return;
  var k="o_"+uid(); rows[k]={key:k, catalog_id:null, name:n.trim(), unit:"kg", bought:true, qty:"", cost:"", src:srcF, pick:false, paid:null};
  saveDay(); $("q").value=""; cat="All"; renderAll(); window.scrollTo(0,0);
};

function mkList(p){ var m=[]; p.forEach(function(r){ if(r.src && m.indexOf(r.src)<0) m.push(r.src); }); return m.join(", "); }
function picked(){ return Object.keys(rows).map(function(k){ return rows[k]; }).filter(function(r){ return ready(r); }); }
function renderBar(){
  var p=picked(), tot=p.reduce(function(a,r){ return a+Number(r.cost); },0);
  var open=Object.keys(rows).filter(function(k){ var r=rows[k]; return r.bought && !r.paid; }).length;
  var noSrc=Object.keys(rows).filter(function(k){ var r=rows[k]; return r.bought && !r.paid && !r.src; }).length;
  $("selInfo").textContent = p.length ? p.length+" row(s) to save · "+rupee(tot)+(noSrc?" · "+noSrc+" need a source":"") : (noSrc ? noSrc+" row(s) need a source" : open ? open+" row(s) need qty and ₹" : "Mark items you bought as Yes");
  $("payBtn").disabled = !p.length;
  $("payBtn").textContent = p.length ? "Save "+(method==="upi"?"UPI":"cash")+" "+rupee(tot) : "Save payment";
}
function renderAll(){ resort(); renderCats(); renderRows(); renderBar(); fillNames(); }

document.querySelectorAll(".bar .chip").forEach(function(ch){ ch.onclick=function(){
  method=ch.getAttribute("data-m");
  document.querySelectorAll(".bar .chip").forEach(function(c){ c.classList.toggle("on", c===ch); });
  $("shotTxt").textContent = shot ? "Change photo" : (method==="upi" ? "Add screenshot" : "Bill photo (optional)");
  renderBar();
}; });

function compress(file){
  return new Promise(function(res){
    var fr=new FileReader();
    fr.onload=function(){
      var img=new Image();
      img.onload=function(){
        var max=1400, w=img.width, h=img.height, k=Math.min(1, max/Math.max(w,h));
        var cv=document.createElement("canvas"); cv.width=Math.round(w*k); cv.height=Math.round(h*k);
        cv.getContext("2d").drawImage(img,0,0,cv.width,cv.height);
        res({b64:cv.toDataURL("image/jpeg",0.75), type:"image/jpeg"});
      };
      img.onerror=function(){ res({b64:fr.result, type:file.type||"image/jpeg"}); };
      img.src=fr.result;
    };
    fr.readAsDataURL(file);
  });
}
$("shot").onchange=function(){
  var f=this.files[0]; if(!f) return;
  $("shotTxt").textContent="Preparing…";
  compress(f).then(function(r){ shot=r; $("thumb").src=r.b64; $("thumb").style.display="inline-block"; $("shotTxt").textContent="Change photo"; });
};

$("payBtn").onclick=function(){
  var p=picked(); if(!p.length) return;
  var tot=p.reduce(function(a,r){ return a+Number(r.cost); },0);
  var warn = (method==="upi" && !shot) ? "\n\nNo screenshot added. It will be marked as missing proof." : "";
  if(!confirm("Save "+(method==="upi"?"UPI":"cash")+" payment of "+rupee(tot)+" for "+p.length+" item(s)?\n"+p.map(function(r){ return "• "+r.name+" ("+r.src+") "+r.qty+" "+r.unit+" "+rupee(Number(r.cost)); }).join("\n")+warn)) return;
  var ref=uid();
  var body = {
    action:"submit", client_ref:ref, buyer_name:S.get("name",""), seller_name:"",
    market:mkList(p), purchase_date:day, method:method,
    lines: p.map(function(r){ return {catalog_id:r.catalog_id, item_name:r.name, qty:Number(r.qty), unit:r.unit, cost:Number(r.cost), market:r.src}; }),
    total: tot
  };
  if(shot){ if(method==="upi") body.screenshot_b64=shot.b64; else body.bill_b64=shot.b64; body.screenshot_type=shot.type; }
  queue.push(body);
  try { S.set("queue",queue); } catch(e){ toast("Phone storage full. Keep this page open until it sends."); }
  p.forEach(function(r){ r.pick=false; r.paid={m:method, ref:ref, shot:!!shot}; });
  saveDay();
  shot=null; $("shot").value=""; $("thumb").style.display="none";
  $("shotTxt").textContent = method==="upi" ? "Add screenshot" : "Bill photo (optional)";
  renderRows(); renderBar(); renderQueue(); flushQueue();
};

$("ratePhoto").onchange=function(){
  var f=this.files[0]; if(!f) return;
  $("rateTxt").textContent="Preparing…";
  compress(f).then(function(r){ rateShot=r; $("rateTxt").textContent="Photo ready"; $("rateBtn").disabled=false; });
};
$("rateBtn").onclick=function(){
  if(!rateShot) return;
  queue.push({action:"rate_sheet", client_ref:uid(), buyer_name:S.get("name",""), market:$("rateMk").value||srcF, sheet_date:day, photo_b64:rateShot.b64, photo_type:rateShot.type});
  try { S.set("queue",queue); } catch(e){ toast("Phone storage full. Keep this page open until it sends."); }
  rateShot=null; $("ratePhoto").value=""; $("rateTxt").textContent="Add rate sheet photo"; $("rateBtn").disabled=true;
  renderQueue(); flushQueue();
};

var flushing=false;
function renderQueue(){
  var b=$("queueBanner");
  if(queue.length){ b.classList.remove("hidden"); b.textContent="Waiting to send "+queue.length+" entr"+(queue.length===1?"y":"ies")+". It sends by itself when the network is back."; }
  else b.classList.add("hidden");
}
function flushQueue(){
  if(flushing || !queue.length) return;
  flushing=true;
  var p=queue[0]; p.pin=S.get("pin","");
  api(p).then(function(j){
    queue.shift(); S.set("queue",queue);
    if(p.action==="rate_sheet") hist.unshift({t:new Date().toISOString(), rate:true});
    else { var by={}; p.lines.forEach(function(l){ var k=l.market||p.market||"Other"; by[k]=(by[k]||0)+Number(l.cost); });
      hist.unshift({t:new Date().toISOString(), d:p.purchase_date, total:p.total, n:p.lines.length, m:p.method, mk:p.market, by:by, late:j.late}); }
    hist=hist.slice(0,40); S.set("hist",hist);
    toast(j.late ? "Saved, but marked late." : "Saved ✓");
    if(p.purchase_date===day){ if(editing()) reloadLater=true; else loadSaved(); }
  }).catch(function(e){
    if(e.status===400){ queue.shift(); S.set("queue",queue); alert("Could not save: "+e.message+". Please enter those items again."); unpay(p.client_ref, p.purchase_date); }
    else if(e.status===401){ logout(); toast("PIN changed. Sign in again; your payment is kept."); }
  }).then(function(){ flushing=false; renderQueue(); renderHist(); if(queue.length) setTimeout(flushQueue, 8000); });
}
function unpay(ref, date){
  var d = date===day ? rows : S.get("day_"+date,{});
  Object.keys(d).forEach(function(k){ if(d[k].paid && d[k].paid.ref===ref) d[k].paid=null; });
  S.set("day_"+date, d); if(date===day){ renderRows(); renderBar(); }
}
window.addEventListener("online", flushQueue);
setInterval(flushQueue, 30000);

/* Entries already saved on the server for the chosen day, editable in place */
var reloadLater=false, namesFor="";
function fmtD(d){ try { return new Date(d+"T00:00:00Z").toLocaleDateString("en-IN",{day:"numeric",month:"short",timeZone:"UTC"}); } catch(e){ return d; } }
function fillNames(){ var key=catalog.length+":"+(catalog[0]&&catalog[0].id); if(key===namesFor) return; namesFor=key; $("catNames").innerHTML=catalog.map(function(c){ return '<option value="'+esc(c.name)+'">'; }).join(""); }
function editing(){ var a=document.activeElement; return !!(a && a.closest && a.closest("#rows") && /INPUT|SELECT/.test(a.tagName)); }
function loadSaved(){
  var d=day; if(!S.get("pin","")) return;
  $("savedTitle").textContent="Saved for "+fmtD(d);
  if(!dayData) $("saved").innerHTML='<p class="muted">Loading…</p>';
  api({action:"day", pin:S.get("pin",""), date:d}).then(function(j){ if(d!==day) return; j.payments=j.payments||[]; dayData=j; reloadLater=false; clearSynced(); renderSaved(); renderHist(); renderExp(); })
  .catch(function(e){ if(d!==day) return; if(e.status===401){ logout(); toast("PIN changed. Please sign in again."); return; }
    $("saved").innerHTML='<p class="muted">Could not load saved entries. Check the network. <a href="#" data-retry="1">Try again</a></p>'; });
}
function clearSynced(){
  var refs={}, ch=false; dayData.payments.forEach(function(p){ if(p.client_ref) refs[p.client_ref]=1; });
  Object.keys(rows).forEach(function(k){ var r=rows[k]; if(r.paid && refs[r.paid.ref]){ delete rows[k]; ch=true; } });
  if(ch){ saveDay(); renderAll(); }
}
function opts(list, v){ if(v && list.indexOf(v)<0) list=list.concat([v]); return list.map(function(x){ return '<option'+(x===v?' selected':'')+'>'+esc(x)+'</option>'; }).join(""); }
function lineHtml(l){
  return '<div class="sl" data-id="'+esc(l.id)+'" data-nm="'+esc(l.item_name)+'" data-q="'+esc(Number(l.qty)+" "+(l.unit||"kg"))+'" data-c="'+esc(Number(l.cost))+'">'+
    '<div class="slr"><span style="flex:1">'+esc(l.market||"Source not set")+' · '+esc(Number(l.qty))+' '+esc(l.unit||"kg")+' · <b>'+rupee(Number(l.cost))+'</b></span>'+
    '<button class="ghost sbtn" data-del="1" title="Remove this row">✕ Remove</button></div>'+
    (l.edit_note?'<small>'+esc(l.edit_note)+'</small>':'')+'</div>';
}
function stockMk(s){ var k=String(s||"").trim().toLowerCase(); if(k==="kr"||k==="kr market") return "KR Market"; if(k==="huskur") return "Huskur"; if(k==="local"||k==="local vendor") return "Local"; if(k==="yeshwanthpur") return "Yeshwanthpur"; return "Market not set"; }
function lineMk(l,p){ return l.market||p.market||"Other"; }
function renderSaved(){
  renderRows();
  var ps=(dayData&&dayData.payments)||[], rs=(dayData&&dayData.rate_sheets)||0, stk=(dayData&&dayData.stock)||[];
  if(mkF){
    ps=ps.filter(function(p){ return p.lines.some(function(l){ return lineMk(l,p)===mkF; }); });
    stk=stk.filter(function(r){ return stockMk(r.source)===mkF; }); rs=0;
  }
  var n=ps.reduce(function(a,p){ return a+p.lines.filter(function(l){ return !mkF || lineMk(l,p)===mkF; }).length; },0)+stk.length;
  var ptot=ps.reduce(function(a,p){ return a+Number(p.total||0); },0)+stk.reduce(function(a,r){ return a+(r.cost||0); },0);
  $("savedTitle").textContent="Saved for "+fmtD(day)+(mkF?" · "+mkF:"")+(n?" · "+n+" row(s) · "+rupee(ptot):"");
  var rsTxt = rs ? '<p class="muted">'+rs+' rate sheet photo(s) sent for this day.</p>' : '';
  var fTxt = mkF ? '<p class="muted">Showing '+esc(mkF)+' only. <a href="#" data-all="1">Show all</a></p>' : '';
  if(!ps.length && !stk.length){ $("saved").innerHTML=fTxt+'<p class="muted">'+(mkF?'Nothing from '+esc(mkF)+' on this day.':'Nothing saved for this day yet.')+'</p>'+rsTxt; return; }
  var heads = ps.map(function(p){
    var tm=new Date(new Date(p.at).getTime()+330*60000).toISOString().slice(11,16);
    var st = p.method==="cash" ? (p.proof?"bill photo":"cash") : (!p.proof ? "no screenshot" : p.status==="green" ? "proof matches" : p.status==="red" ? "proof doesn't match" : "proof sent");
    return '<div class="sph">'+tm+' · '+esc(p.buyer_name||"")+' · '+(p.method==="upi"?"UPI":"Cash")+' · <b>'+rupee(p.total)+'</b> · <span class="st '+esc(p.proof?(p.status||""):"yellow")+'">'+st+'</span>'+(p.late?' · <span style="color:#c33">late</span>':'')+(p.lines.length?' · '+p.lines.length+' row(s)':' · all rows removed')+'</div>';
  }).join("");
  if(stk.length){ var stt=stk.reduce(function(a,r){ return a+(r.cost||0); },0); heads+='<div class="sph">From stock tab · '+stk.length+' row(s) · <b>'+rupee(stt)+'</b></div>'; }
  $("saved").innerHTML = fTxt + heads + '<p class="muted" style="margin:8px 0 0">'+n+' row(s) sit with their items in the list below. <a href="#" data-purch="1">Show purchased only</a></p>' + rsTxt;
}
$("saved").onclick=function(e){
  var t=e.target;
  if(t.getAttribute("data-retry")){ e.preventDefault(); loadSaved(); return; }
  if(t.getAttribute("data-all")){ e.preventDefault(); mkF=""; renderSaved(); renderHist(); return; }
  if(t.getAttribute("data-purch")){ e.preventDefault(); cat="Purchased"; $("secItems").open=true; renderAll(); var c=$("cats"); if(c.scrollIntoView) c.scrollIntoView({block:"start"}); return; }
};
function savedClick(e){
  var t=e.target, sl=t.closest(".sl"); if(!sl) return;
  if(!t.getAttribute("data-del")) return;
  var id=sl.getAttribute("data-id");
  if(!confirm("Remove "+sl.getAttribute("data-nm")+" ("+sl.getAttribute("data-q")+", ₹"+sl.getAttribute("data-c")+")? To fix it, add it again with + another line.")) return;
  t.disabled=true;
  api({action:"delete_line", pin:S.get("pin",""), buyer_name:S.get("name",""), line_id:id})
    .then(function(){ toast("Removed ✓"); loadSaved(); })
    .catch(function(err){ t.disabled=false; toast("Not removed: "+err.message); });
}
setInterval(function(){ if(reloadLater && !editing()) loadSaved(); }, 5000);

var EXP_CATS=["Transport","Packaging","Housekeeping","Other"];
function renderExp(){
  var cats=(dayData&&dayData.expense_cats&&dayData.expense_cats.length)?dayData.expense_cats:EXP_CATS, cur=$("expCat").value;
  $("expCat").innerHTML='<option value="">Type</option>'+cats.map(function(c){ return '<option'+(c===cur?' selected':'')+'>'+esc(c)+'</option>'; }).join("");
  $("expTitle").textContent="Other expenses · "+fmtD(day);
  if(!dayData){ $("expList").innerHTML='<p class="muted">Loading…</p>'; return; }
  var ex=dayData.expenses||[];
  if(!ex.length){ $("expList").innerHTML='<p class="muted">No expenses for '+fmtD(day)+' yet.</p>'; return; }
  var tot=ex.reduce(function(a,x){ return a+Number(x.amount||0); },0);
  $("expList").innerHTML=ex.map(function(x){
    var d=String(x.description||""); if(x.mine) d=d.slice(0,d.length-" · buyer app".length);
    return '<div class="exl"><span>'+esc(x.category)+(d?' <small>'+esc(d)+'</small>':'')+'</span><b>'+rupee(Number(x.amount))+'</b>'+(x.mine?'<button data-exdel="'+esc(x.id)+'" title="Remove">×</button>':'')+'</div>';
  }).join("")+'<div class="exl"><span><b>Total</b></span><b>'+rupee(tot)+'</b></div>';
}
$("expBtn").onclick=function(){
  var cat=$("expCat").value, amt=Number(String($("expAmt").value).replace(/[₹,\s]/g,"")), note=$("expNote").value.trim(), d=day;
  if(!cat){ toast("Pick a type: Transport, Packaging…"); return; }
  if(!(amt>0)){ toast("Type the amount"); return; }
  var b=$("expBtn"); b.disabled=true; b.textContent="Saving…";
  api({action:"add_expense", pin:S.get("pin",""), buyer_name:S.get("name",""), date:d, category:cat, amount:amt, note:note})
  .then(function(){ $("expAmt").value=""; $("expNote").value=""; toast("Expense saved"); if(d===day) loadSaved(); })
  .catch(function(e){ if(e.status===401){ logout(); toast("PIN changed. Please sign in again."); return; } toast(e.status ? e.message : "No network. Not saved, try again.", 4000); })
  .then(function(){ b.disabled=false; b.textContent="Save expense"; });
};
$("expList").onclick=function(e){
  var t=e.target.closest("[data-exdel]"); if(!t) return;
  if(!confirm("Remove this expense?")) return;
  t.disabled=true;
  api({action:"delete_expense", pin:S.get("pin",""), id:t.getAttribute("data-exdel")})
  .then(function(){ toast("Removed"); loadSaved(); })
  .catch(function(e){ t.disabled=false; toast(e.status ? e.message : "No network. Try again.", 4000); });
};
function renderSrcTotals(h){
  var by={}, order=[];
  h.forEach(function(x){ if(x.rate) return; var parts=x.by||{}; if(!x.by) parts[x.mk||"Other"]=x.total||0;
    Object.keys(parts).forEach(function(k){ if(!(k in by)){ by[k]=0; order.push(k); } by[k]+=parts[k]; }); });
  var ei=order.indexOf("Expenses"); if(ei>=0){ order.splice(ei,1); order.push("Expenses"); }
  var all=order.reduce(function(a,k){ return a+by[k]; },0);
  $("srcTotals").innerHTML = order.length ? '<span data-mk=""'+(mkF?'':' class="on"')+'>'+(day===ist().date?'Today':fmtD(day))+' <b>'+rupee(all)+'</b></span>'+order.map(function(k){ return '<span data-mk="'+esc(k)+'"'+(mkF===k?' class="on"':'')+'>'+esc(k)+' <b>'+rupee(by[k])+'</b></span>'; }).join("") : "";
}
function serverTotals(){
  var h=[];
  dayData.payments.forEach(function(p){ var by={}; p.lines.forEach(function(l){ var k=l.market||p.market||"Other"; by[k]=(by[k]||0)+Number(l.cost); }); h.push({total:p.total, by:by}); });
  var st=dayData.stock||[]; if(st.length){ var sb={}, stt=0; st.forEach(function(r){ var k=stockMk(r.source); sb[k]=(sb[k]||0)+(r.cost||0); stt+=(r.cost||0); }); h.push({total:stt, by:sb}); }
  var ex=dayData.expenses||[], ext=ex.reduce(function(a2,x){ return a2+Number(x.amount||0); },0); if(ex.length) h.push({total:ext, by:{"Expenses":ext}});
  queue.forEach(function(q){ if(q.action==="submit" && q.purchase_date===day){ var by={}; q.lines.forEach(function(l){ var k=l.market||q.market||"Other"; by[k]=(by[k]||0)+Number(l.cost); }); h.push({total:q.total, by:by}); } });
  return h;
}
$("srcTotals").onclick=function(e){ var s=e.target.closest("[data-mk]"); if(!s) return; var k=s.getAttribute("data-mk");
  if(k==="Expenses"){ var ec=$("expCard"); ec.open=true; if(ec.scrollIntoView) ec.scrollIntoView({block:"start"}); return; }
  mkF=(!k||k===mkF)?"":k; renderHist(); if(dayData) renderSaved(); };
function renderHist(){
  var today=ist().date, h=hist.filter(function(x){ return x.t && new Date(new Date(x.t).getTime()+330*60000).toISOString().slice(0,10)===today; });
  renderSrcTotals(dayData ? serverTotals() : h);
  if(!h.length){ $("hist").innerHTML='<p class="muted">Nothing yet today.</p>'; return; }
  var tot=h.reduce(function(a,x){return a+(x.total||0);},0);
  $("hist").innerHTML = h.map(function(x){
    var tm=new Date(new Date(x.t).getTime()+330*60000).toISOString().slice(11,16);
    if(x.rate) return '<div>'+tm+' · Rate sheet photo sent</div>';
    return '<div>'+tm+' · '+(x.mk?esc(x.mk)+' · ':'')+(x.m==="upi"?"UPI":"Cash")+' · '+x.n+' item(s) · <b>'+rupee(x.total)+'</b>'+(x.late?' <span style="color:#c33">late</span>':'')+'</div>';
  }).join("") + '<div><b>Total today '+rupee(tot)+'</b></div>';
}

document.querySelectorAll("details.sec").forEach(function(d){
  var o=S.get("open_"+d.id, null); if(o!==null) d.open=!!o;
  d.addEventListener("toggle", function(){ S.set("open_"+d.id, d.open); });
});
if(S.get("pin","")) showApp(); else { $("login").classList.remove("hidden"); $("lname").value=S.get("name",""); }
</script>
</body>
</html>
`;
const REVIEW = String.raw`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Buyer payments check</title>
<style>
*{box-sizing:border-box}
body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:#f7f5f2;color:#222;font-size:14px}
header{background:#f26b1d;color:#fff;padding:10px 14px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;position:sticky;top:0;z-index:5}
header b{font-size:16px;flex:1}
header input{font-size:14px;padding:5px 7px;border-radius:8px;border:0}
main{padding:10px}
.bar{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px}
.chip{padding:5px 11px;border-radius:14px;background:#fff;border:1px solid #e6ddd3;cursor:pointer;font-size:13px}
.chip.on{background:#f26b1d;color:#fff;border-color:#f26b1d;font-weight:600}
.counts{color:#555;font-size:13px}
.wrap{background:#fff;border-radius:10px;box-shadow:0 1px 2px rgba(0,0,0,.06);overflow-x:auto}
table{border-collapse:collapse;width:100%;min-width:900px}
th{text-align:left;font-size:12px;color:#777;font-weight:600;padding:7px 8px;border-bottom:1px solid #e9e3dc;background:#faf7f3;position:sticky;top:0}
td{padding:6px 8px;border-bottom:1px solid #f1ece6;vertical-align:top}
td.r,th.r{text-align:right}
tr.pay-first td{border-top:2px solid #e9e3dc}
.s{display:inline-block;padding:2px 7px;border-radius:9px;font-size:12px;font-weight:700;white-space:nowrap}
.s-green{background:#dff5e3;color:#1d6b33}.s-red{background:#fde2e1;color:#9b1c1c}.s-yellow{background:#fff3b0;color:#6b5600}.s-pending{background:#eee;color:#555}.s-late{background:#9b1c1c;color:#fff}
td.c-red{background:#fff4f3}td.c-yellow{background:#fffbe6}
.note{display:block;color:#666;font-size:12px;margin-top:2px;max-width:260px}
.chk{margin-top:4px;display:flex;gap:4px;flex-wrap:wrap;align-items:center}
.chk input{width:80px;padding:4px;font-size:13px;border:1px solid #ccc;border-radius:6px}
.chk button{padding:4px 8px;border:0;border-radius:6px;background:#f26b1d;color:#fff;font-size:12px;font-weight:600;cursor:pointer}
.chk button.np{background:#9b1c1c}
a{color:#a54510}
.srct{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px}
.srct span{background:#fff;border:1px solid #e6ddd3;border-radius:14px;padding:5px 11px;font-size:13px}
.srct b{color:#a54510}
h2{font-size:15px;margin:18px 0 8px}
.f-offer{color:#1d6b33;font-weight:700}.f-red{color:#9b1c1c;font-weight:700}
.muted{color:#888}
#login{max-width:360px;margin:40px auto;background:#fff;padding:20px;border-radius:12px}
#login input{width:100%;padding:10px;font-size:16px;margin:8px 0;border:1px solid #ccc;border-radius:8px}
#login button{width:100%;padding:12px;border:0;border-radius:8px;background:#f26b1d;color:#fff;font-weight:600;font-size:16px}
</style>
</head>
<body>
<header><b>Buyer payments check</b>
  <label>From <input type="date" id="from"></label>
  <label>To <input type="date" id="to"></label>
</header>
<div id="login" style="display:none">
  <b>Owner key</b>
  <input id="key" type="password" placeholder="Owner key">
  <button id="go">Open</button>
  <p id="err" class="muted"></p>
</div>
<main id="main" style="display:none">
  <div class="bar">
    <span class="chip on" data-f="all">All</span>
    <span class="chip" data-f="issues">Issues only</span>
    <span class="counts" id="counts"></span>
  </div>
  <div class="srct" id="srcTotals"></div>
  <div class="wrap"><table>
    <thead><tr><th>Date</th><th>Entered by buyer</th><th>Buyer</th><th>Item</th><th class="r">Qty</th><th class="r">₹ paid</th><th class="r">Rate</th><th>Payment</th><th>Screenshot check</th><th>Weight (bought vs received)</th></tr></thead>
    <tbody id="rows"></tbody>
  </table></div>
  <h2>Market rate sheets</h2>
  <div class="wrap"><table>
    <thead><tr><th>Date</th><th>Buyer · market</th><th>Item</th><th class="r">Rate today</th><th class="r">Earlier (7 days)</th><th class="r">Change</th><th class="r">Our price</th><th class="r">Margin after wastage</th><th class="r">Suggested</th><th>Flag</th><th>Photo</th></tr></thead>
    <tbody id="rates"></tbody>
  </table></div>
</main>
<script>
var API = "https://fykqprogzqcfzrgwlrem.supabase.co/functions/v1/buyer-app";
function $(i){return document.getElementById(i);}
function esc(s){ return String(s==null?"":s).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c];}); }
function rupee(n){ return "₹"+(Math.round(Number(n)*100)/100).toLocaleString("en-IN"); }
function ist(){ return new Date(Date.now()+330*60000).toISOString().slice(0,10); }
function istTime(t){ return new Date(new Date(t).getTime()+330*60000).toISOString().slice(11,16); }
var MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function istDT(t){ var d=new Date(new Date(t).getTime()+330*60000); var h=d.getUTCHours(), m=d.getUTCMinutes(); return d.getUTCDate()+' '+MON[d.getUTCMonth()]+', '+((h%12)||12)+':'+(m<10?'0':'')+m+(h<12?' AM':' PM'); }
function rate(l){ var q=Number(l.qty), c=Number(l.cost); if(!(q>0)) return '-'; return rupee(Math.round(c/q*100)/100)+'/'+esc(l.unit); }
function api(b){ return fetch(API,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(b)}).then(function(r){return r.json().then(function(j){ if(!r.ok){var e=new Error(j.error||r.status); e.status=r.status; throw e;} return j;});}); }
var key = localStorage.getItem("gpr_key")||"";
var data = null, filter = "all";
$("from").value=$("to").value=ist();
$("from").onchange=$("to").onchange=load;
$("go").onclick=function(){ key=$("key").value.trim(); load(); };
document.querySelectorAll(".chip").forEach(function(c){ c.onclick=function(){ filter=c.getAttribute("data-f"); document.querySelectorAll(".chip").forEach(function(x){ x.classList.toggle("on", x===c); }); render(); }; });
var PLABEL={green:"Matches",red:"Mismatch",yellow:"Proof missing",pending:"Not checked yet",cash:"Cash"};
var WLABEL={green:"Matches",red:"Mismatch",yellow:"Missing info"};
var RANK={red:0,yellow:1,pending:2,cash:3,green:4};

function load(){
  if(!key){ $("login").style.display="block"; return; }
  api({action:"review", key:key, date_from:$("from").value, date_to:$("to").value}).then(function(j){
    localStorage.setItem("gpr_key", key);
    $("login").style.display="none"; $("main").style.display="block";
    data=j; render(); renderRates(j.rate_sheets||[]);
  }).catch(function(e){
    if(e.status===401){ key=""; localStorage.removeItem("gpr_key"); $("login").style.display="block"; $("err").textContent="Wrong key."; }
    else alert("Could not load: "+e.message);
  });
}

function render(){
  var ps=data.payments||[], ws=data.weights||[];
  var wmap={}; ws.forEach(function(w){ wmap[w.date+"|"+String(w.item_name).toLowerCase()]=w; });
  var groups=ps.map(function(p){
    var st=p.display_status||p.check_status;
    var lines=(p.buyer_purchase_lines||[]).map(function(l){ var w=wmap[l.purchase_date+"|"+String(l.item_name).toLowerCase()]; return {l:l, w:w, ws:w?w.weight_status:"yellow"}; });
    var worst=RANK[st]; lines.forEach(function(x){ if(RANK[x.ws]<worst) worst=RANK[x.ws]; });
    if(p.is_late && worst>0) worst=0.5;
    return {p:p, st:st, lines:lines, worst:worst, issue:(st==="red"||st==="yellow"||st==="pending"||p.is_late||lines.some(function(x){return x.ws!=="green";}))};
  });
  var c={red:0,yellow:0,pending:0,green:0,late:0,wred:0,wyel:0}, tot=0;
  groups.forEach(function(g){ c[g.st]=(c[g.st]||0)+1; if(g.p.is_late) c.late++; tot+=Number(g.p.written_total); g.lines.forEach(function(x){ if(x.ws==="red") c.wred++; if(x.ws==="yellow") c.wyel++; }); });
  $("counts").innerHTML=groups.length+" payments · "+rupee(tot)+" · <b style='color:#9b1c1c'>"+c.red+" mismatch</b> · <b style='color:#8a6d00'>"+c.yellow+" proof missing</b> · "+c.pending+" not checked · "+c.late+" late · weight: "+c.wred+" mismatch, "+c.wyel+" missing info";
  var by={}, order=[];
  groups.forEach(function(g){
    var seen={}, ls=g.p.buyer_purchase_lines||[];
    if(!ls.length) ls=[{market:g.p.market, cost:g.p.written_total}];
    ls.forEach(function(l){ var k=l.market||g.p.market||"Not set"; if(!(k in by)){ by[k]={t:0,n:0}; order.push(k); } by[k].t+=Number(l.cost)||0; if(!seen[k]){ seen[k]=1; by[k].n++; } });
  });
  order.sort(function(a,b){ return by[b].t-by[a].t; });
  $("srcTotals").innerHTML=order.map(function(k){ return '<span>'+esc(k)+' <b>'+rupee(by[k].t)+'</b> · '+by[k].n+' payment'+(by[k].n===1?'':'s')+'</span>'; }).join("");
  groups.sort(function(a,b){ return a.worst-b.worst || (b.p.created_at>a.p.created_at?1:-1); });
  if(filter==="issues") groups=groups.filter(function(g){ return g.issue; });
  if(!groups.length){ $("rows").innerHTML='<tr><td colspan="10" class="muted">'+(filter==="issues"?"No issues for these dates.":"No payments recorded for these dates.")+'</td></tr>'; return; }
  var html="";
  groups.forEach(function(g){
    var p=g.p, n=Math.max(1,g.lines.length), st=g.st;
    var payCell='<td rowspan="'+n+'">'+(p.method==="upi"?"UPI":"Cash")+' · <b>'+rupee(p.written_total)+'</b>'+(p.market?'<span class="note">'+esc(p.market)+'</span>':'')+
      (p.is_late?'<span class="s s-late">Late</span><span class="note">'+esc(p.late_reason||'')+'</span>':'')+'</td>';
    var proof='<span class="s s-'+st+'">'+PLABEL[st]+'</span>';
    if(p.screenshot_amount!=null) proof+='<span class="note">On screenshot '+rupee(p.screenshot_amount)+'</span>';
    if(p.check_note) proof+='<span class="note">'+esc(p.check_note)+'</span>';
    if(p.screenshot_url) proof+='<span class="note"><a href="'+esc(p.screenshot_url)+'" target="_blank" rel="noopener">View screenshot</a></span>'+
      '<div class="chk"><input inputmode="decimal" id="a_'+p.id+'" placeholder="Amount ₹" value="'+(p.screenshot_amount!=null?p.screenshot_amount:'')+'"><button data-id="'+p.id+'">Save</button><button class="np" data-np="'+p.id+'">No proof</button></div>';
    var proofCell='<td rowspan="'+n+'" class="'+(st==="red"?"c-red":st==="yellow"?"c-yellow":"")+'">'+proof+'</td>';
    if(!g.lines.length){ html+='<tr class="pay-first"><td>'+p.purchase_date+'</td><td>'+istDT(p.created_at)+'</td><td>'+esc(p.buyer_name)+'</td><td class="muted">No items</td><td></td><td></td><td></td>'+payCell+proofCell+'<td></td></tr>'; return; }
    g.lines.forEach(function(x,i){
      var l=x.l, w=x.w;
      var wt='<span class="s s-'+x.ws+'">'+(WLABEL[x.ws]||"")+'</span>';
      if(w){ wt+='<span class="note">'+(w.bought_kg==null?'-':w.bought_kg+' kg'+(w.approx?' (approx)':''))+' vs '+(w.received_kg==null?'-':w.received_kg+' kg')+(w.diff_kg!=null?' · diff '+w.diff_kg:'')+'</span>'; if(w.weight_note) wt+='<span class="note">'+esc(w.weight_note)+'</span>'; }
      else wt+='<span class="note">No stock entry yet</span>';
      html+='<tr'+(i===0?' class="pay-first"':'')+'><td>'+l.purchase_date+'</td><td>'+istDT(l.created_at||p.created_at)+'</td><td>'+esc(p.buyer_name)+'</td><td>'+esc(l.item_name)+(l.market?'<span class="note">'+esc(l.market)+'</span>':'')+(l.edit_note?'<span class="note" style="color:#b06a00">'+esc(l.edit_note)+(l.edited_at?' ('+istDT(l.edited_at)+')':'')+'</span>':'')+'</td><td class="r">'+l.qty+' '+esc(l.unit)+'</td><td class="r">'+rupee(l.cost)+'</td><td class="r">'+rate(l)+'</td>'+
        (i===0?payCell+proofCell:'')+'<td class="'+(x.ws==="red"?"c-red":x.ws==="yellow"?"c-yellow":"")+'">'+wt+'</td></tr>';
    });
  });
  $("rows").innerHTML=html;
}

function renderRates(rs){
  var html="";
  rs.forEach(function(r){
    var rep=r.report||[], who=esc(r.buyer_name)+(r.market?' · '+esc(r.market):''), ph='<a href="'+esc(r.photo_url||'#')+'" target="_blank" rel="noopener">View</a>';
    if(!rep.length){ html+='<tr><td>'+r.sheet_date+'</td><td>'+who+'</td><td colspan="8" class="muted">Not read yet</td><td>'+ph+'</td></tr>'; return; }
    rep.forEach(function(x){
      var cls=x.flag==="offer chance"?"f-offer":(x.flag==="margin red"?"f-red":"");
      html+='<tr><td>'+r.sheet_date+'</td><td>'+who+'</td><td>'+esc(x.item_name)+'</td><td class="r">'+(x.rate_per_kg!=null?rupee(x.rate_per_kg):'-')+'</td><td class="r">'+(x.earlier_rate_per_kg!=null?rupee(x.earlier_rate_per_kg):'-')+'</td><td class="r">'+(x.change_pct!=null?x.change_pct+'%':'-')+'</td><td class="r">'+(x.our_price_per_kg!=null?rupee(x.our_price_per_kg):'-')+'</td><td class="r">'+(x.margin_pct!=null?x.margin_pct+'%':'-')+'</td><td class="r">'+(x.suggested_price!=null?rupee(x.suggested_price):'-')+'</td><td class="'+cls+'">'+esc(x.flag||'')+(x.note?' · '+esc(x.note):'')+'</td><td>'+ph+'</td></tr>';
    });
  });
  $("rates").innerHTML=html||'<tr><td colspan="11" class="muted">No rate sheet photos for these dates.</td></tr>';
}

$("rows").onclick=function(e){
  var id=e.target.getAttribute("data-id"), np=e.target.getAttribute("data-np");
  if(!id && !np) return;
  var body={action:"set_check", key:key, payment_id:id||np};
  if(np){ body.no_proof=true; }
  else { var v=$("a_"+id).value.trim(); body.screenshot_amount=v===""?null:Number(v); }
  e.target.disabled=true;
  api(body).then(load).catch(function(err){ alert(err.message); e.target.disabled=false; });
};
load();
</script>
</body>
</html>
`;
const h = { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache", "X-Frame-Options": "DENY", "Referrer-Policy": "no-referrer" };
Bun.serve({
  port: Number(Bun.env.PORT || 3000),
  fetch(req) {
    const p = new URL(req.url).pathname.replace(/\/+$/, "");
    if (p === "" || p === "/buy") return new Response(BUYER, { headers: h });
    if (p === "/review") return new Response(REVIEW, { headers: { ...h, "X-Robots-Tag": "noindex" } });
    if (p === "/health") return new Response("ok");
    return new Response("Not found", { status: 404 });
  },
});
