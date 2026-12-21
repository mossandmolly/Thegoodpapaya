// New orders tab for the accounts panel: group orders the WhatsApp listener saved,
// plus DM orders Rohit pastes. Everything here only reads, except pushOrder/skipRows,
// which run only when Rohit presses Push or Skip in the panel.
// The parser is deterministic (no AI call): catalog names, aliases, units, flats.

type S = any;
const keyOf = (s: string) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const r2 = (n: number) => Math.round(n * 100) / 100;
const LISTENER_FROM = '2026-12-16T13:30:00Z'; // rows before the listener was re-linked are history

export type Cat = { name: string; unit: string; piece: number | null; box: number | null; oos: boolean; byPiece: boolean; cat: string };
export type Line = { item: string | null; options?: string[]; qty: number | null; desc: string; text: string; flags: string[]; include: boolean; from: 'text' | 'listener' };
export type Card = {
  id: string; source: 'group' | 'dm'; group: string | null; sender: string | null; at: string | null;
  name: string; flat: string; suggestions: { name: string; last: string | null; match: boolean }[];
  sender_history: string[]; raw: string[]; row_ids: string[]; lines: Line[];
  deliver_by: string | null; deliver_after: string | null; flags: string[]; same_day: string | null; recent: string[];
};

// ── word lists ──────────────────────────────────────────────────────────
const LEAFY = new Set(['Amaranthus', 'Coriander', 'Fenugreek', 'Spinach', 'Spring onion', 'Mint', 'Moringa leaves', 'Mustard Sarson leaves', 'Dill leaves', 'Lettuce']);
const ALIASES: Record<string, string> = {
  kundru: 'Coccinia', tindora: 'Coccinia', tondli: 'Coccinia', 'ivy gourd': 'Coccinia',
  parval: 'Parwal', 'pointed gourd': 'Parwal',
  methi: 'Fenugreek', 'methi leaves': 'Fenugreek', palak: 'Spinach', pudina: 'Mint', 'mint leaves': 'Mint',
  dhaniya: 'Coriander', dhania: 'Coriander', cilantro: 'Coriander', kothimbir: 'Coriander', 'coriander leaves': 'Coriander',
  bhindi: "Lady's finger", okra: "Lady's finger", ladyfinger: "Lady's finger", 'lady finger': "Lady's finger", 'ladies finger': "Lady's finger",
  karela: 'Bitter gourd', lauki: 'Bottle gourd', dudhi: 'Bottle gourd', aloo: 'Potato', alu: 'Potato',
  pyaz: 'Onion', pyaaz: 'Onion', kanda: 'Onion', tamatar: 'Tomato', gajar: 'Carrot', adrak: 'Ginger', lehsun: 'Garlic', lahsun: 'Garlic',
  mooli: 'Radish', shakarkandi: 'Sweet potato', matar: 'Green peas', mutter: 'Green peas', peas: 'Green peas', pea: 'Green peas',
  'french beans': 'Beans', gavar: 'Cluster Beans', guar: 'Cluster Beans', 'drumstick leaves': 'Moringa leaves', 'murungai keerai': 'Moringa leaves',
  moringa: 'Drumstick', sarson: 'Mustard Sarson leaves', 'mustard leaves': 'Mustard Sarson leaves', 'sarson saag': 'Mustard Sarson leaves',
  dill: 'Dill leaves', suva: 'Dill leaves', shepu: 'Dill leaves', 'curry leaf': 'Curry leaves', 'kadi patta': 'Curry leaves', karipatta: 'Curry leaves',
  chayote: 'Chow chow', apple: 'Gala apple', banana: 'Yelakki banana', bananas: 'Yelakki banana', elaichi: 'Yelakki banana', yelakki: 'Yelakki banana', elakki: 'Yelakki banana',
  orange: 'Nagpur orange', mandarin: 'Nagpur orange', nagpur: 'Nagpur orange', guava: 'Guava', 'guava white': 'Guava', 'white guava': 'Guava', 'thai guava': 'Guava',
  kiwi: 'Kiwi green', 'green kiwi': 'Kiwi green', 'kiwi golden': 'Kiwi gold', 'golden kiwi': 'Kiwi gold', 'gold kiwi': 'Kiwi gold',
  pomegranate: 'Pomegranate medium', anar: 'Pomegranate medium', 'sweet lime': 'Mosambi', mausambi: 'Mosambi', mosambi: 'Mosambi',
  chikoo: 'Sapota', chiku: 'Sapota', nimbu: 'Lemon', lime: 'Lemon', fig: 'Figs', anjeer: 'Figs', corn: 'Sweet corn', sweetcorn: 'Sweet corn', bhutta: 'Sweet corn',
  babycorn: 'Baby corn', nariyal: 'Coconut', 'tender coconut': 'Coconut', singhara: 'Water chestnut', ber: 'Apple ber', gooseberry: 'Amla',
  chaulai: 'Amaranthus', harive: 'Amaranthus', 'red amaranth': 'Amaranthus', 'green onion': 'Spring onion', scallion: 'Spring onion',
  kharbuja: 'Muskmelon', 'musk melon': 'Muskmelon', 'water melon': 'Watermelon', tarbooz: 'Watermelon', nashpati: 'Pear', ananas: 'Pineapple',
  'patta gobi': 'Cabbage', gobi: 'Cauliflower', 'phool gobi': 'Cauliflower', cauli: 'Cauliflower', turai: 'Ridge gourd', tori: 'Ridge gourd', tinda: 'Round gourd',
  arbi: 'Arvi', colocasia: 'Arvi', 'small onion': 'Sambar onion', shallot: 'Sambar onion', plantain: 'Raw banana', robusta: 'Robusta banana',
  'black grape': 'Black seedless grapes', 'red grape': 'Red seedless grapes', haldi: 'Turmeric', avarekai: 'Broad beans', sitaphal: 'Custard apple', seetaphal: 'Custard apple',
  'red carrot': 'Carrot red', 'delhi carrot': 'Carrot red', 'english cucumber': 'Cucumber English', 'european cucumber': 'Cucumber English',
  'madras cucumber': 'Mangalore cucumber', iceberg: 'Lettuce', 'green chilli': 'Chilli green', chilli: 'Chilli green', chili: 'Chilli green', mirchi: 'Chilli green', 'hari mirch': 'Chilli green',
  'chilli bhajji': 'Chilli (bhajji)', 'bhajji chilli': 'Chilli (bhajji)', 'bajji chilli': 'Chilli (bhajji)', 'bajji mirchi': 'Chilli (bhajji)', bhajji: 'Chilli (bhajji)', bajji: 'Chilli (bhajji)',
  'big strawberry': 'Strawberry large', 'large strawberry': 'Strawberry large', capsicum: 'Capsicum green', 'shimla mirch': 'Capsicum green',
  zucchini: 'Zucchini green', 'dragon fruit': 'Dragon red', 'red dragon': 'Dragon red', 'white dragon fruit': 'White dragon', papita: 'Papaya',
};
const AMBIG: Record<string, string[]> = {
  brinjal: ['Brinjal small', 'Brinjal bottle'], baingan: ['Brinjal small', 'Brinjal bottle'], eggplant: ['Brinjal small', 'Brinjal bottle'],
  grape: ['Black seedless grapes', 'Red seedless grapes', 'Imported grapes', 'Red globe grapes'], dragon: ['Dragon red', 'White dragon'],
  'green grape': ['Imported grapes', 'Black seedless grapes', 'Red seedless grapes'],
};
const FILLER = new Set(['please', 'pls', 'plz', 'kindly', 'need', 'needed', 'want', 'send', 'deliver', 'also', 'and', 'the', 'a', 'an', 'x', 'of', 'each', 'some', 'add', 'more', 'to', 'me', 'i', 'my', 'order', 'qty', 'quantity', 'fresh', 'hi', 'hello', 'today', 'tomorrow', 'item', 'items']);
// Society prefix used when the customer is new (from earlier pushed orders).
const PREFIX: Record<string, string> = {
  '77 degrees fresh fruits group': '77degree', 'adarsh lakefront fresh fruits group': 'Lakefront', 'ahad euphoria fresh fruits group': 'Ahad',
  'akme harmony fresh fruits group': 'Akme', 'apr fresh fruits delivery': 'Apr', 'ascentia fresh fruits group': 'Ascentia', 'assetz east fresh fruits group': 'Assetz',
  'bhuvi amsha fresh fruits group': 'Bhuvi', 'bren zahara edgewater fresh fruits group': 'Brenzahara', 'dnr arista fresh fruits group': 'Arista',
  'dsr parkway fresh fruits group': 'Dsr Parkway', 'embassy pristine fresh fruits group': 'Pristine', 'embassy pristine fresh fruits vegetables group': 'Pristine',
  'espana fresh fruits group': 'Espana', 'iksha fresh fruits group': 'Iksha', 'indioresidency fresh fruits group': 'Indioresidency', 'ivy terraces fresh fruits group': 'Ivy',
  'keerthi regalia fresh fruits group': 'Regalia', 'kethana eternal blossom fresh fruits group': 'Kethana', 'krishvi dhavala fresh fruits group': 'Dhavala',
  'krishvi gavakshi fresh fruits group': 'Krishvigavakshi', 'meda heights fresh fruits group': 'Meda', 'prestige ferns fresh fruits group': 'Ferns',
  'prestige green gables fresh fruits veggies group': 'Greengables', 'prestige silversun fresh fruits group': 'Silversun', 'purva skydale fresh fruits group': 'Purvaskydale',
  'rainbow residency fresh fruits veggies group': 'Rainbow', 'rohan jharoka fresh fruits group': 'Rohan', 'saroj dynasty fresh fruits group': 'Saroj',
  'silverdale fresh fruits group': 'Silverdale', 'sjr redwood fresh fruits group': 'Sjr Redwood', 'snn raj etternia fresh fruits group': 'Snnraj Eternia',
  'sobha eternia fresh fruits group': 'Sobha Eternia', 'sobha iris fresh fruits group': 'Iris', 'sobha palladian fresh fruits group': 'Palladian',
  'sobha royal pavilion fresh fruits group': 'Sobha Royal Pavilion', 'summerfield fresh fruits group': 'Summerfield', 'suncity gloria fresh fruits group': 'Suncity',
  'sunnyside oak fresh fruits group': 'Sunnyside', 'sunshine signature fresh fruits group': 'Sunshinesignature', 'uber verdant fresh fruits group': 'Uber',
  'vajram esteva fresh fruits group': 'Vajram', 'vars parkwood fresh fruits group': 'Vars',
};
const PIECE_FALLBACK: Record<string, number> = { 'Yelakki banana': 0.1 }; // no catalog weight yet
const GROUP_STOP = new Set(['fresh', 'fruits', 'fruit', 'group', 'delivery', 'veggies', 'vegetables', 'and', 'prestige', 'sobha', 'embassy']);

// ── text helpers ────────────────────────────────────────────────────────
function sing(w: string) {
  w = w.replace(/'s$/, '').replace(/'/g, '');
  if (w.length > 4 && w.endsWith('oes')) return w.slice(0, -2);
  if (w.length > 4 && w.endsWith('ies')) return w.slice(0, -3) + 'y';
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
}
const toks = (s: string) => s.toLowerCase().replace(/[()]/g, ' ').split(/[^a-z0-9']+/).filter(Boolean).map(sing);
function lev(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

type Idx = { phrases: Map<string, string | string[]>; flat: Map<string, string | string[]>; cat: Map<string, Cat> };
export function buildIndex(cat: Cat[]): Idx {
  const byLower = new Map(cat.map((c) => [c.name.toLowerCase(), c]));
  const phrases = new Map<string, string | string[]>();
  const put = (p: string, v: string | string[]) => { const k = toks(p).join(' '); if (k && !phrases.has(k)) phrases.set(k, v); };
  for (const c of cat) put(c.name, c.name);
  for (const [a, n] of Object.entries(ALIASES)) if (byLower.has(n.toLowerCase())) put(a, byLower.get(n.toLowerCase())!.name);
  for (const [a, opts] of Object.entries(AMBIG)) put(a, opts.filter((o) => byLower.has(o.toLowerCase())));
  for (const c of cat) { const t = toks(c.name); if (t.length === 2) put(`${t[1]} ${t[0]}`, c.name); }
  const flat = new Map<string, string | string[]>();
  for (const [k, v] of phrases) { const f = k.replace(/ /g, ''); if (!flat.has(f)) flat.set(f, v); }
  return { phrases, flat, cat: new Map(cat.map((c) => [c.name, c])) };
}

const UNIT_RE = /(\d+(?:\.\d+)?)\s*(kgs?|kilos?|kilograms?|k\.g\.?|gms?|grams?|grms?|g|gm\.|pcs?|pieces?|nos?\.?|numbers?|bunch(?:es)?|bundles?|dozens?|dz|box(?:es)?|packs?|packets?|pkts?|punnets?)(?![a-z])/gi;
type Q = { kg?: number; count?: number; cu?: 'pcs' | 'bunch' | 'dozen' | 'box' | 'bare'; said: string };
function readQty(line: string): { q: Q | null; rest: string } {
  let s = ' ' + line + ' ';
  s = s.replace(/½/g, ' 0.5 ').replace(/¼/g, ' 0.25 ').replace(/¾/g, ' 0.75 ')
    .replace(/(\d+)\s*\/\s*(\d+)/g, (_m, a, b) => String(r2(+a / +b)))
    .replace(/\bhalf\b/gi, ' 0.5 ').replace(/\bquarter\b/gi, ' 0.25 ')
    .replace(/\b(one)\b/gi, ' 1 ').replace(/\b(two)\b/gi, ' 2 ').replace(/\b(three)\b/gi, ' 3 ').replace(/\b(four)\b/gi, ' 4 ').replace(/\b(five)\b/gi, ' 5 ');
  s = s.replace(/\b(bunch(?:es)?|box(?:es)?|pcs?|pieces?|kgs?|gms?|dozens?)\s*[-:x]?\s*(\d+(?:\.\d+)?)\b/gi, ' $2 $1 ');
  let q: Q | null = null;
  const found: Q[] = [];
  s = s.replace(UNIT_RE, (m, n, u) => {
    const v = parseFloat(n); u = u.toLowerCase();
    if (/^k/.test(u)) found.push({ kg: v, said: m.trim() });
    else if (/^g/.test(u)) found.push({ kg: v / 1000, said: m.trim() });
    else if (/^(bunch|bundle)/.test(u)) found.push({ count: v, cu: 'bunch', said: m.trim() });
    else if (/^(dozen|dz)/.test(u)) found.push({ count: v, cu: 'dozen', said: m.trim() });
    else if (/^(box|pack|packet|pkt|punnet)/.test(u)) found.push({ count: v, cu: 'box', said: m.trim() });
    else found.push({ count: v, cu: 'pcs', said: m.trim() });
    return ' ';
  });
  s = s.replace(/\b(kgs?|gms?|grams?|pcs?|pieces?|bunch(?:es)?|box(?:es)?|dozens?)\b/gi, (m) => { found.push({ count: 1, cu: /^b/i.test(m) ? (/^bo/i.test(m) ? 'box' : 'bunch') : /^d/i.test(m) ? 'dozen' : /^p/i.test(m) ? 'pcs' : 'bare', said: m }); return ' '; });
  const w = found.find((f) => f.kg != null);
  const c = found.find((f) => f.count != null && f.cu !== 'bare');
  if (w && c) q = { ...w, count: c.count, cu: c.cu, said: `${c.said} (${w.said})` };
  else q = w || c || null;
  if (!q) {
    const bare = s.match(/(?:^|\s)(\d+(?:\.\d+)?)(?=\s|$)/);
    if (bare) { q = { count: parseFloat(bare[1]), cu: 'bare', said: bare[1] }; s = s.replace(bare[0], ' '); }
  }
  return { q, rest: s.replace(/[-–—:=*•·]+/g, ' ').replace(/\s+/g, ' ').trim() };
}

function matchItem(idx: Idx, rest: string): { item: string | null; options?: string[]; left: string[]; fuzzy?: boolean } {
  const t = toks(rest);
  for (let n = Math.min(4, t.length); n >= 1; n--) for (let i = 0; i + n <= t.length; i++) {
    const p = t.slice(i, i + n).join(' ');
    const v = idx.phrases.get(p) ?? idx.flat.get(p.replace(/ /g, ''));
    if (v) {
      const left = [...t.slice(0, i), ...t.slice(i + n)];
      return Array.isArray(v) ? { item: v[0] ?? null, options: v, left } : { item: v, left };
    }
  }
  let best: { d: number; v: string | string[]; i: number; n: number } | null = null;
  for (let n = Math.min(3, t.length); n >= 1; n--) for (let i = 0; i + n <= t.length; i++) {
    const p = t.slice(i, i + n).join('');
    if (p.length < 5 || /\d/.test(p)) continue;
    const max = p.length >= 8 ? 2 : 1;
    for (const [k, v] of idx.flat) {
      const d = lev(p, k);
      if (d <= max && (!best || d < best.d)) best = { d, v, i, n };
    }
  }
  if (best) {
    const left = [...t.slice(0, best.i), ...t.slice(best.i + best.n)];
    return Array.isArray(best.v) ? { item: best.v[0] ?? null, options: best.v, left, fuzzy: true } : { item: best.v, left, fuzzy: true };
  }
  return { item: null, left: t };
}

function convert(c: Cat, q: Q | null): { qty: number | null; desc: string; flags: string[] } {
  const flags: string[] = [];
  const leafy = LEAFY.has(c.name);
  const pieceDesc = (n: number) => `${n} ${c.name === 'Curry leaves' ? 'bunch' : n === 1 ? 'pc' : 'pcs'}`;
  if (c.unit === 'pcs') {
    if (!q) return { qty: 1, desc: '', flags: ['unclear qty'] };
    if (q.count != null) return { qty: q.cu === 'dozen' ? q.count * 12 : q.count, desc: q.cu === 'dozen' ? q.said : '', flags };
    if (q.kg != null && c.piece) return { qty: Math.max(1, Math.round(q.kg / c.piece)), desc: q.said, flags: ['unclear qty'] };
    return { qty: null, desc: q.said, flags: ['unclear qty'] };
  }
  if (c.unit === 'box') {
    if (!q) return { qty: 1, desc: '', flags: ['unclear qty'] };
    if (q.count != null && q.cu !== 'dozen') return { qty: q.count, desc: '', flags };
    if (q.kg != null && c.box) return { qty: Math.max(1, Math.round(q.kg / c.box)), desc: q.said, flags: ['unclear qty'] };
    return { qty: null, desc: q.said, flags: ['unclear qty'] };
  }
  // catalog unit kg
  if (!q) {
    if (leafy && c.piece) return { qty: r2(c.piece), desc: '1 bunch', flags };
    if (c.byPiece && c.piece) return { qty: r2(c.piece), desc: '1 pc', flags: ['unclear qty'] };
    return { qty: null, desc: '', flags: ['unclear qty'] };
  }
  if (q.kg != null) return { qty: r2(q.kg) || q.kg, desc: q.count != null && q.cu !== 'bare' ? (q.cu === 'pcs' ? pieceDesc(q.count) : `${q.count} ${q.cu}`) : '', flags };
  const n = q.count!;
  if (q.cu === 'bunch' || (q.cu === 'bare' && leafy)) {
    if (c.piece) return { qty: r2(n * c.piece), desc: `${n} bunch`, flags };
    return { qty: null, desc: `${n} bunch`, flags: ['unclear qty'] };
  }
  if (q.cu === 'box') {
    const b = c.box ?? (c.name === 'Cherry tomato' ? 0.25 : null);
    if (b) return { qty: r2(n * b), desc: `${n} box`, flags };
    return { qty: null, desc: `${n} box`, flags: ['unclear qty'] };
  }
  if (q.cu === 'pcs' || q.cu === 'dozen') {
    const pcs = q.cu === 'dozen' ? n * 12 : n;
    if (c.piece) return { qty: r2(pcs * c.piece), desc: pieceDesc(pcs), flags };
    return { qty: null, desc: pieceDesc(pcs), flags: ['unclear qty'] };
  }
  // a bare number on a kg item
  if (c.byPiece && c.piece && Number.isInteger(n) && n <= 12) return { qty: r2(n * c.piece), desc: pieceDesc(n), flags: ['unclear qty'] };
  return { qty: n, desc: '', flags: ['unclear qty'] };
}

// ── one message → flat + lines ─────────────────────────────────────────
const FLAT_WORDS = /\b(flat\s*no\.?|flat\s*number|flatno|flat|house\s*no\.?|house|apt|apartment|address|door\s*no\.?)\b/gi;
function looksFlat(line: string) {
  const s = line.replace(FLAT_WORDS, ' ').replace(/[:#.,]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!/\d/.test(s) || s.length > 22) return null;
  if (/\b(kgs?|gms?|g|pcs?|box|bunch|dozen)\b/i.test(s)) return null;
  if (/^(villa|tower|wing|block|plot)\b/i.test(s) && s.split(' ').length <= 4) return s;
  const c = s.replace(/[\s-]/g, '');
  if (/^[a-z]{0,3}\d{1,2}[a-z]?\d{0,4}[a-z]?$/i.test(c) && /\d{3,}|[a-z]\d/i.test(c)) return s;
  return null;
}
export function flatDisplay(raw: string, group: string | null) {
  let s = raw.replace(FLAT_WORDS, ' ').replace(/[:#.,]/g, ' ').replace(/\s+/g, ' ').trim();
  const villa = s.match(/^villa\s*-?\s*(\d+[a-z]?)$/i);
  if (villa) return `Villa ${villa[1].toUpperCase()}`;
  const tw = s.match(/^(?:t|tower)\s*-?\s*(\d)\s*-?\s*([a-z])\s*-?\s*(\d{2,4})$/i);
  if (tw) return `T${tw[1]} ${tw[2].toUpperCase()}${tw[3]}`;
  s = s.replace(/^([a-z]{1,3})\s*-?\s*(\d)/i, (_m, a, d) => a.toUpperCase() + d).replace(/(\d)\s*-\s*(\d)/g, '$1$2');
  return s.split(' ').map((w) => /\d/.test(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1).toLowerCase()).join(' ');
}
function cleanText(raw: string) {
  const sender = raw.match(/^\[([^|\]]+)\|/)?.[1]?.trim() || null;
  let t = raw.replace(/^\[[^\]]*\]\s*/, '');
  t = t.replace(/^\(replying to: "[\s\S]*?"\):\s*/, '').replace(/^:\s*/, '');
  return { sender, text: t };
}
function timeMinusHour(h: number, m: number) { const t = h * 60 + m - 60; return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; }
function readTimes(text: string) {
  const t = text.toLowerCase();
  let by: string | null = null, after: string | null = null;
  const b = t.match(/\b(?:by|before|till|until|latest)\s*(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?/);
  if (b) { let h = +b[1]; const m = +(b[2] || 0); if (b[3] === 'pm' && h < 12) h += 12; if (!b[3] && h <= 7) h += 12; if (h >= 6 && h <= 22) by = timeMinusHour(h, m); }
  if (!by && /\bmorning\b/.test(t)) by = '10:30';
  const a = t.match(/\bafter\s*(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?/);
  if (a) { let h = +a[1]; const m = +(a[2] || 0); if (a[3] === 'pm' && h < 12) h += 12; if (!a[3] && h <= 7) h += 12; if (h >= 6 && h <= 22) after = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`; }
  return { by, after };
}

// "250 gm. Radish": when a line starts with its weight, a full stop after the unit is
// part of the unit, so drop it before splitting (else the weight and the item land on
// separate lines). "Potato 2kg. Onion 1kg." keeps its full stops: there they end an item.
// "Ooty carrot..small 1watermelon": a number stuck to a word in the middle of a line
// starts a new item, so put a line break before it (units like "1kg" are left alone).
const UNIT_WORD = '(?:kgs?|kilos?|kilograms?|gms?|grams?|grms?|gm|g|pcs?|pieces?|nos?|numbers?|bunch(?:es)?|bundles?|dozens?|dz|box(?:es)?|packs?|packets?|pkts?|punnets?)';
const UNIT_DOT_RE = new RegExp('^(\\s*(?:[-*•·]+\\s*)?\\d+(?:\\.\\d+)?\\s*' + UNIT_WORD + ')\\.(?=\\s)', 'gim');
const GLUED_RE = new RegExp('(\\S)[ \\t]+(\\d+(?:\\.\\d+)?)(?!' + UNIT_WORD + '(?![a-z]))(?=[a-z]{3,})', 'gi');
export function splitPrep(text: string) {
  return text.replace(UNIT_DOT_RE, '$1').replace(GLUED_RE, '$1\n$2 ');
}
export function parseMessage(idx: Idx, raw: string) {
  const { sender, text } = cleanText(raw);
  const lines: Line[] = []; const flats: string[] = []; const skipped: string[] = [];
  const parts = splitPrep(text).split(/\n|,|;|\+|\s&\s|\.\s+(?=[a-z])/i).map((l) => l.replace(/^\s*(\d{1,2}[.)]\s+(?=[a-z])|[-*•·]+\s*)/i, '').trim()).filter(Boolean);
  for (const p of parts) {
    const f = looksFlat(p);
    const { q, rest } = readQty(p);
    const m = rest ? matchItem(idx, rest) : { item: null, left: [] as string[] };
    if (!m.item) {
      if (f) { flats.push(f); continue; }
      if (/[a-z]{3,}/i.test(rest) || q) skipped.push(p);
      continue;
    }
    const c = idx.cat.get(m.item)!;
    const cv = convert(c, q);
    const left = m.left.filter((w) => !FILLER.has(w) && !/^\d/.test(w));
    const desc = [left.join(' '), cv.desc].filter(Boolean).join(', ');
    const flags = [...cv.flags];
    if (m.options) flags.push('check type');
    if (m.fuzzy) flags.push('check item');
    if (c.oos) flags.push('out of stock');
    lines.push({ item: m.item, options: m.options, qty: cv.qty, desc, text: p, flags, include: true, from: 'text' });
  }
  const times = readTimes(text);
  return { sender, text, lines, flat: flats[0] || null, skipped, ...times };
}

// ── loading data ───────────────────────────────────────────────────────
export async function loadCatalog(s: S): Promise<Cat[]> {
  const { data, error } = await s.from('catalog').select('item_name,unit,piece_approx_kg,box_approx_kg,out_of_stock,sold_by_piece,category').eq('active', true);
  if (error) throw new Error(error.message);
  return (data ?? []).map((c: any) => ({ name: c.item_name, unit: c.unit, piece: c.piece_approx_kg ? +c.piece_approx_kg : (PIECE_FALLBACK[c.item_name] ?? null), box: c.box_approx_kg ? +c.box_approx_kg : null, oos: !!c.out_of_stock, byPiece: !!c.sold_by_piece, cat: c.category }));
}
function groupTokens(group: string | null) {
  if (!group) return [];
  const g = group.toLowerCase();
  const t = g.split(/[^a-z0-9]+/).filter((w) => w.length >= 2 && !GROUP_STOP.has(w));
  if (/^apr\b/.test(g)) t.push('apr', 'villa', 'tower', 't1', 't2', 't3', 't4', 't5', 't6', 't7');
  if (/uber/.test(g)) t.push('uberphase');
  const p = PREFIX[g]; if (p) t.push(keyOf(p));
  return [...new Set(t.map(keyOf))];
}
async function suggest(s: S, flatKey: string, tokens: string[]) {
  if (flatKey.length < 3) return [];
  const { data } = await s.from('customers').select('customer_name,normalized_key').like('normalized_key', `%${flatKey}`).limit(60);
  const names = (data ?? []).filter((c: any) => {
    const k = c.normalized_key as string; const before = k.slice(0, k.length - flatKey.length).slice(-1);
    return !(/^\d/.test(flatKey) && /\d/.test(before)); // 1603 is not 11603
  }).map((c: any) => c.customer_name as string);
  if (!names.length) return [];
  const { data: od } = await s.from('orders').select('customer_name,created_at').in('customer_name', names).gte('created_at', new Date(Date.now() - 120 * 864e5).toISOString()).order('created_at', { ascending: false }).limit(300);
  const last = new Map<string, string>();
  for (const o of od ?? []) if (!last.has(o.customer_name)) last.set(o.customer_name, o.created_at);
  return names.map((n: string) => ({ name: n, last: last.get(n) ?? null, match: tokens.some((t) => keyOf(n).includes(t)) }))
    .sort((a: any, b: any) => (+b.match - +a.match) || ((b.last || '').localeCompare(a.last || '')))
    .slice(0, 6);
}

export function deliveryDate(now = new Date()) {
  const ist = new Date(now.getTime() + 19800e3);
  if (ist.getUTCHours() >= 19) ist.setUTCDate(ist.getUTCDate() + 1);
  if (ist.getUTCDay() === 0) ist.setUTCDate(ist.getUTCDate() + 1);
  return ist.toISOString().slice(0, 10);
}

async function recentOrders(s: S) {
  const since = new Date(Date.now() - 3 * 864e5).toISOString();
  const { data: os } = await s.from('orders').select('sales_order_id,customer_name,invoice_status,created_at').eq('status', 'active').gte('created_at', since).limit(2000);
  const ids = (os ?? []).map((o: any) => o.sales_order_id);
  const items: any[] = [];
  for (let i = 0; i < ids.length; i += 150) {
    const { data } = await s.from('order_items').select('sales_order_id,item_name,requested_quantity,status').in('sales_order_id', ids.slice(i, i + 150)).neq('status', 'cancelled');
    items.push(...(data ?? []));
  }
  const byOrder = new Map<string, any[]>();
  for (const it of items) { if (!byOrder.has(it.sales_order_id)) byOrder.set(it.sales_order_id, []); byOrder.get(it.sales_order_id)!.push(it); }
  return (os ?? []).map((o: any) => ({ ...o, key: keyOf(o.customer_name), items: byOrder.get(o.sales_order_id) ?? [] }));
}

function finishCard(card: Card, recent: any[], date: string) {
  const fk = keyOf(card.flat);
  const nk = keyOf(card.name);
  const tokens = groupTokens(card.group);
  const same = recent.filter((o) => (nk && o.key === nk) || (fk.length >= 3 && o.key.endsWith(fk) && (!tokens.length || tokens.some((t) => o.key.includes(t)))));
  card.recent = same.map((o) => o.sales_order_id);
  const open = same.find((o) => o.key === nk && o.invoice_status === 'pending' && o.sales_order_id.startsWith(date + '-'));
  card.same_day = open ? open.sales_order_id : null;
  for (const l of card.lines) {
    if (!l.item) continue;
    const hit = same.flatMap((o) => o.items.filter((i: any) => i.item_name.toLowerCase() === l.item!.toLowerCase()).map((i: any) => `${o.sales_order_id} (${+i.requested_quantity})`));
    if (hit.length) l.flags.push('possible duplicate: ' + hit.slice(0, 2).join(', '));
  }
  card.flags = [];
  if (!/\d/.test(card.name)) card.flags.push('missing flat');
  if (!card.lines.some((l) => l.include)) card.flags.push('nothing to push');
}

// ── actions ─────────────────────────────────────────────────────────────
export async function pending(s: S) {
  const cat = await loadCatalog(s); const idx = buildIndex(cat);
  const { data: rows, error } = await s.from('whatsapp_parsed_orders').select('id,created_at,group_name,customer_name,item_name,quantity,description,deliver_by,deliver_after,raw_text')
    .eq('cleared', false).gte('created_at', LISTENER_FROM).order('created_at').limit(1500);
  if (error) throw new Error(error.message);
  // one entry per WhatsApp message
  const msgs = new Map<string, any>();
  for (const r of rows ?? []) {
    const k = `${r.group_name}|${r.created_at}|${r.raw_text}`;
    if (!msgs.has(k)) msgs.set(k, { group: r.group_name, at: r.created_at, raw: r.raw_text || '', name: r.customer_name, by: r.deliver_by, after: r.deliver_after, rows: [] });
    msgs.get(k).rows.push(r);
  }
  const date = deliveryDate();
  const recent = await recentOrders(s);
  const cards = new Map<string, Card>();
  const lookups = new Map<string, Promise<any>>();
  for (const m of msgs.values()) {
    const p = parseMessage(idx, m.raw);
    const lname = String(m.name || '');
    const flatRaw = p.flat || (/\d/.test(lname) ? lname.replace(new RegExp('^' + (PREFIX[String(m.group).toLowerCase()] || '§'), 'i'), '').split(' ').filter((w: string) => /\d/.test(w)).join(' ') : '');
    const flat = flatRaw ? flatDisplay(flatRaw, m.group) : '';
    // listener lines that the text read did not produce
    const lines = [...p.lines];
    for (const r of m.rows) {
      const li = matchItem(idx, String(r.item_name || '')).item || r.item_name;
      if (lines.some((l) => l.item && li && l.item.toLowerCase() === String(li).toLowerCase())) continue;
      const known = cat.some((c) => c.name.toLowerCase() === String(li).toLowerCase());
      lines.push({ item: known ? li : null, qty: parseFloat(r.quantity) || null, desc: r.description || '', text: `${r.item_name} ${r.quantity ?? ''}`.trim(), flags: [known ? 'only the listener read this, not in the text' : 'not in catalog: ' + r.item_name], include: false, from: 'listener' });
    }
    if (p.lines.length && m.rows.length) for (const l of p.lines) {
      const got = m.rows.some((r: any) => (matchItem(idx, String(r.item_name || '')).item || '').toLowerCase() === (l.item || '').toLowerCase());
      if (!got) l.flags.push('listener missed this');
    }
    const ck = `${m.group}|${keyOf(flat) || 'nf:' + (p.sender || m.at)}`;
    let card = cards.get(ck);
    if (!card) {
      card = { id: ck, source: 'group', group: m.group, sender: p.sender, at: m.at, name: '', flat, suggestions: [], sender_history: [], raw: [], row_ids: [], lines: [], deliver_by: null, deliver_after: null, flags: [], same_day: null, recent: [] };
      cards.set(ck, card);
      const fk = keyOf(flat);
      if (fk) lookups.set(ck, suggest(s, fk, groupTokens(m.group)));
    }
    card.raw.push(p.text);
    card.row_ids.push(...m.rows.map((r: any) => r.id));
    card.lines.push(...lines);
    card.deliver_by = minTime(card.deliver_by, p.by || (m.by && /^\d{1,2}:\d{2}/.test(m.by) ? m.by.slice(0, 5) : null));
    card.deliver_after = card.deliver_after || p.after || (m.after && /^\d{1,2}:\d{2}/.test(m.after) ? m.after.slice(0, 5) : null);
    if (p.skipped.length) card.lines.push(...p.skipped.map((t) => ({ item: null, qty: null, desc: '', text: t, flags: ['not read as an item'], include: false, from: 'text' as const })));
  }
  for (const [ck, card] of cards) {
    const sug = lookups.has(ck) ? await lookups.get(ck)! : [];
    card.suggestions = sug;
    const pre = PREFIX[String(card.group).toLowerCase()];
    const built = card.flat ? (pre === 'Apr' && /^Villa/.test(card.flat) ? card.flat : `${pre ? pre + ' ' : ''}${card.flat}`) : '';
    card.name = sug.find((x: any) => x.match)?.name || built;
    if (!card.flat && card.sender) card.sender_history = await senderHistory(s, card.group, card.sender);
    finishCard(card, recent, date);
  }
  const { data: st } = await s.from('recon_settings').select('orders_refreshed_at,orders_refreshed_by').eq('id', 1).single();
  const { data: log } = await s.from('panel_order_log').select('at,by_name,action,sales_order_id,customer_name,source,lines,note').gte('at', new Date(Date.now() - 864e5).toISOString()).order('at', { ascending: false }).limit(60);
  return {
    date, refreshed_at: st?.orders_refreshed_at ?? null, refreshed_by: st?.orders_refreshed_by ?? null,
    cards: [...cards.values()].sort((a, b) => (a.at || '').localeCompare(b.at || '')),
    catalog: cat.map((c) => ({ name: c.name, unit: c.unit, oos: c.oos })).sort((a, b) => a.name.localeCompare(b.name)),
    log: log ?? [],
  };
}
function minTime(a: string | null, b: string | null) { if (!a) return b; if (!b) return a; return a < b ? a : b; }
async function senderHistory(s: S, group: string | null, sender: string) {
  const { data } = await s.from('whatsapp_parsed_orders').select('sales_order').eq('group_name', group).eq('cleared', true)
    .like('raw_text', `[${sender.replace(/[%_]/g, '')} |%`).not('sales_order', 'is', null).not('sales_order', 'like', 'SKIPPED%').order('created_at', { ascending: false }).limit(40);
  const ids = [...new Set((data ?? []).map((r: any) => r.sales_order))].slice(0, 10);
  if (!ids.length) return [];
  const { data: os } = await s.from('orders').select('customer_name').in('sales_order_id', ids);
  return [...new Set((os ?? []).map((o: any) => o.customer_name))].slice(0, 3) as string[];
}

export async function parseDM(s: S, text: string, name: string) {
  const cat = await loadCatalog(s); const idx = buildIndex(cat);
  const p = parseMessage(idx, String(text || '').slice(0, 4000));
  const date = deliveryDate();
  const flat = p.flat ? flatDisplay(p.flat, null) : '';
  const card: Card = { id: 'dm|' + Date.now(), source: 'dm', group: null, sender: null, at: new Date().toISOString(), name: String(name || '').trim(), flat, suggestions: [], sender_history: [], raw: [p.text], row_ids: [], lines: p.lines, deliver_by: p.by, deliver_after: p.after, flags: [], same_day: null, recent: [] };
  if (p.skipped.length) card.lines.push(...p.skipped.map((t) => ({ item: null, qty: null, desc: '', text: t, flags: ['not read as an item'], include: false, from: 'text' as const })));
  const fk = keyOf(card.name.match(/\S*\d\S*$/)?.[0] || flat);
  if (fk) card.suggestions = await suggest(s, fk, card.name ? [keyOf(card.name.split(' ')[0])] : []);
  if (!card.name) card.name = card.suggestions.length === 1 ? card.suggestions[0].name : '';
  finishCard(card, await recentOrders(s), date);
  return { date, card, not_an_order: !p.lines.length };
}

export async function customers(s: S, q: string) {
  const k = keyOf(q);
  if (k.length < 2) return [];
  const { data } = await s.from('customers').select('customer_name').like('normalized_key', `%${k}%`).limit(20);
  return (data ?? []).map((c: any) => c.customer_name);
}

export async function pushOrder(s: S, body: any, by: string) {
  const c = body.card || {};
  const lines = (c.lines || []).filter((l: any) => l && l.include !== false && l.item).map((l: any) => ({ item: String(l.item), qty: Number(l.qty), desc: String(l.desc || '').slice(0, 200) }));
  const { data, error } = await s.rpc('panel_push_order', { p: {
    date: body.date, name: c.name, deliver_by: c.deliver_by || null, deliver_after: c.deliver_after || null,
    instructions: String(c.instructions || '').replace(/\s+/g, ' ').trim().slice(0, 300) || null,
    notes: c.source === 'dm' ? `WhatsApp DM, pushed from accounts panel by ${by}` : `WhatsApp ${c.group || 'group'}, pushed from accounts panel by ${by}`,
    group: c.group || null, raw: (c.raw || []).join('\n---\n').slice(0, 4000), row_ids: c.row_ids || [], lines, by, source: c.source || 'group',
  } });
  if (error) throw new Error(error.message);
  return data;
}

export async function skipRows(s: S, body: any, by: string) {
  const ids: string[] = (body.row_ids || []).filter(Boolean);
  if (!ids.length) throw new Error('Nothing to skip');
  const reason = String(body.reason || 'not an order').slice(0, 120);
  const { error } = await s.from('whatsapp_parsed_orders').update({ cleared: true, sales_order: `SKIPPED: ${reason} (by ${by})` }).in('id', ids);
  if (error) throw new Error(error.message);
  await s.from('panel_order_log').insert({ by_name: by, action: 'skip', customer_name: body.name || null, source: 'group', row_ids: ids, note: reason });
  return { ok: true, skipped: ids.length };
}

export async function markRefreshed(s: S, by: string) {
  await s.from('recon_settings').update({ orders_refreshed_at: new Date().toISOString(), orders_refreshed_by: by }).eq('id', 1);
}
