'use strict';
/* Roadmap: a read-only view of the product roadmap.
   Data lives in data/intent.enc.json (the plan, exported from the planning tool) and
   data/jira.enc.json (refreshed nightly by the GitHub workflow). Both are encrypted;
   the team passphrase opens them in the browser. Nothing here can change the data. */

/* ---------- helpers ---------- */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const NOW = new Date();
const TODAY = `${NOW.getFullYear()}-${pad(NOW.getMonth() + 1)}-${pad(NOW.getDate())}`;
const YEAR = NOW.getFullYear();
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dp = s => (s ? String(s).slice(0, 10) : '');
const okDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
const fmtD = s => { if (!okDate(s)) return ''; const [y, m, d] = s.split('-').map(Number); return `${d} ${MON[m - 1]}${y !== YEAR ? ' ' + y : ''}`; };
const fmtDT = s => { const d = new Date(s); if (isNaN(d)) return ''; return `${d.getDate()} ${MON[d.getMonth()]}, ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const addDays = (s, n) => { const d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const qk = (y, q) => y * 4 + (q - 1);
const qOfDate = s => qk(+s.slice(0, 4), Math.floor((+s.slice(5, 7) - 1) / 3) + 1);
const qName = k => `Q${(k % 4) + 1} ${Math.floor(k / 4)}`;
const CUR_Q = qOfDate(TODAY);
const plural = (n, a, b) => `${n} ${n === 1 ? a : (b || a + 's')}`;

const ICON = {
  logo: '<svg viewBox="0 0 24 24" fill="#fff"><g opacity=".95"><circle cx="12" cy="6.6" r="3.6"/><circle cx="17.1" cy="10.3" r="3.6"/><circle cx="15.2" cy="16.3" r="3.6"/><circle cx="8.8" cy="16.3" r="3.6"/><circle cx="6.9" cy="10.3" r="3.6"/></g><circle cx="12" cy="12" r="2.6" fill="#F7B8D2"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  back: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M15 18l-6-6 6-6"/></svg>',
};

/* ---------- labels ---------- */
const DEF_CATS = [
  { id: 'consumer', name: 'Consumer apps' }, { id: 'business', name: 'Business products' },
  { id: 'platform', name: 'Platform & APIs' }, { id: 'internal', name: 'Internal tools' }, { id: 'partner', name: 'Partner solutions' }];
const PSTATUS = { concept: 'Concept', planning: 'Planning', design: 'Design', dev: 'In development', testing: 'Testing', ready: 'Ready for release', live: 'Live', hold: 'On hold' };
const ISTATUS = { unscheduled: 'Not scheduled', planned: 'Planned', design: 'Design', dev: 'In development', testing: 'Testing', uat: 'UAT', done: 'Done', blocked: 'Blocked', hold: 'On hold', postponed: 'Postponed' };
const RSTATUS = { unscheduled: 'Not scheduled', planned: 'Planned', dev: 'In development', testing: 'Testing', uat: 'UAT', approval: 'Awaiting approval', ready: 'Ready for release', released: 'Released', delayed: 'Delayed', postponed: 'Postponed' };
const TYPE = { feature: 'New feature', enhancement: 'Enhancement', integration: 'Integration', technical: 'Technical', newProduct: 'New product', newSub: 'New module', milestone: 'Milestone' };
const BUCKET = { done: 'Done', progress: 'In progress', planned: 'Planned', paused: 'On hold' };
const bucketOf = st => st === 'done' ? 'done' : ['design', 'dev', 'testing', 'uat'].includes(st) ? 'progress' : ['blocked', 'hold', 'postponed'].includes(st) ? 'paused' : 'planned';

/* Jira status to plan status: the same rules the planning tool uses. */
function mapSt(st) {
  const n = String(st?.name || '').toLowerCase(), c = String(st?.statusCategory?.name || '').toLowerCase();
  if (c === 'done') return 'done';
  if (/uat/.test(n)) return 'uat';
  if (/test|review|qa/.test(n)) return 'testing';
  if (/design/.test(n)) return 'design';
  if (/block/.test(n)) return 'blocked';
  if (c.includes('progress')) return 'dev';
  return 'planned';
}

/* ---------- decryption ---------- */
const b64d = s => { const b = atob(s); const u = new Uint8Array(b.length); for (let k = 0; k < b.length; k++) u[k] = b.charCodeAt(k); return u; };
async function decJSON(txt, pass) {
  const e = typeof txt === 'string' ? JSON.parse(txt) : txt;
  if (!/^(bloom|roadmap)-enc-1$/.test(e.format || '')) throw new Error('Not a roadmap data file');
  const km = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b64d(e.salt), iterations: e.iter || 310000, hash: 'SHA-256' }, km, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64d(e.iv) }, key, b64d(e.ct));
  return JSON.parse(new TextDecoder().decode(pt));
}
const KEY_NAME = 'roadmap.k';
const store = {
  get() { try { return sessionStorage.getItem(KEY_NAME) || localStorage.getItem(KEY_NAME) || ''; } catch (e) { return ''; } },
  set(v, keep) { try { (keep ? localStorage : sessionStorage).setItem(KEY_NAME, v); } catch (e) { } },
  clear() { try { sessionStorage.removeItem(KEY_NAME); localStorage.removeItem(KEY_NAME); } catch (e) { } },
};

/* ---------- state ---------- */
const S = { P: new Map(), tops: [], subsOf: new Map(), items: [], rels: [], cats: DEF_CATS, jiraSite: '', at: {}, q: '', cat: 'all', sub: 'all', showDone: true, exp: new Set(), doneAll: false };

function prepare(d, J) {
  const P = new Map();
  for (const p of d.products || []) if (p && p.id && !p.archived) P.set(String(p.id), p);
  const byId = new Map();
  for (const i of d.items || []) if (i && i.id) byId.set(String(i.id), Object.assign({}, i));
  const cfg = d.config || {};

  // Jira overlay: delivery status, due dates, assignees and new stories under each product's epics.
  let jiraOk = null;
  if (J && Array.isArray(J.issues)) {
    jiraOk = J.ok !== false;
    const epic = {};
    for (const p of P.values()) for (const e of p.jira?.epics || []) epic[String(e).toUpperCase()] = p.parentId ? { pid: p.parentId, sid: p.id } : { pid: p.id, sid: '' };
    const byKey = new Map();
    for (const i of byId.values()) if (i.jiraKey) byKey.set(String(i.jiraKey).toUpperCase(), i);
    for (const it of J.issues) {
      const f = it.fields || {}, key = it.key, st = mapSt(f.status);
      const due = dp(f.duedate), res = dp(f.resolutiondate), cr = dp(f.created), asg = f.assignee?.displayName || '', par = f.parent?.key, m = epic[par];
      const ex = byId.get('jira-' + key) || byKey.get(String(key).toUpperCase());
      if (ex) {
        const kept = ['blocked', 'hold', 'postponed', 'cancelled'].includes(ex.status);
        if (st === 'done' && ex.status !== 'done') { ex.status = 'done'; if (!ex.actualEnd) ex.actualEnd = res || TODAY; }
        else if (st !== 'done' && !kept && ex.status !== st && ex.status !== 'done') ex.status = st;
        if (due && due !== ex.jiraDue) { if (!ex.end || ex.end === ex.jiraDue) ex.end = due; if (!ex.origEnd) ex.origEnd = ex.end || due; ex.jiraDue = due; }
        if (asg && (!ex.owner || ex.owner === ex.jiraAssignee)) { ex.owner = asg; ex.jiraAssignee = asg; }
        if (f.summary && ex.title === ex.jiraSummary && f.summary !== ex.title) { ex.title = f.summary; ex.jiraSummary = f.summary; }
        ex.jiraStatus = f.status?.name || ex.jiraStatus;
      } else if (m && P.has(m.pid)) {
        const isStory = /story/i.test(f.issuetype?.name || '');
        byId.set('jira-' + key, { id: 'jira-' + key, title: f.summary || key, type: 'feature', status: st, productId: m.pid, subId: m.sid, end: due, origEnd: due, actualEnd: st === 'done' ? (res || TODAY) : '', owner: asg, jiraKey: key, jiraStatus: f.status?.name || '', onRoadmap: !!(cfg.jira?.autoAdd && isStory) });
      }
    }
  }

  const rels = new Map((d.releases || []).filter(r => r && r.id).map(r => [String(r.id), r]));
  const topOf = id => { const p = P.get(String(id)); return p && p.parentId && P.has(String(p.parentId)) ? String(p.parentId) : (p ? String(p.id) : ''); };

  S.items = [...byId.values()].filter(i => i.onRoadmap !== false && !i.dismissed && !i.demo && i.status !== 'cancelled' && P.has(String(i.productId))).map(i => {
    const own = P.get(String(i.productId));
    const pid = topOf(i.productId);
    const sid = i.subId && P.has(String(i.subId)) ? String(i.subId) : (own.parentId ? String(own.id) : '');
    const b = bucketOf(i.status);
    const rel = rels.get(String(i.releaseId || ''));
    const end = okDate(i.end) ? i.end : '', done = okDate(i.actualEnd) ? i.actualEnd : '';
    const date = b === 'done' ? (done || end) : end;
    const late = b !== 'done' && !!end && end < TODAY && !['postponed', 'hold'].includes(i.status);
    let col = null;
    if (b === 'done') col = date ? qOfDate(date) : null;
    else if (late) col = CUR_Q;
    else if (end) col = qOfDate(end);
    else if (i.planYear) { const qn = +(String(i.planQuarter || '').match(/[1-4]/) || [0])[0]; col = qn ? qk(+i.planYear, qn) : (+i.planYear > YEAR ? 'later' : null); }
    const label = b === 'done' ? (rel && rel.status === 'released' ? 'Released' : 'Done') : (ISTATUS[i.status] || 'Planned');
    return { ...i, id: String(i.id), pid, sid, b, rel, date, late, col, label, slipped: b !== 'done' && okDate(i.origEnd) && end && end > i.origEnd };
  });

  S.rels = [...rels.values()].filter(r => !['cancelled'].includes(r.status) && P.has(String(r.productId))).map(r => ({ ...r, pid: topOf(r.productId), date: [r.actualDate, r.revDate, r.origDate].find(okDate) || '' }));

  S.P = P;
  S.tops = [...P.values()].filter(p => !p.parentId || !P.has(String(p.parentId))).sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || String(a.name).localeCompare(b.name));
  S.subsOf = new Map();
  for (const p of P.values()) if (p.parentId && P.has(String(p.parentId))) { const k = String(p.parentId); if (!S.subsOf.has(k)) S.subsOf.set(k, []); S.subsOf.get(k).push(p); }
  for (const l of S.subsOf.values()) l.sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || String(a.name).localeCompare(b.name));
  S.cats = Array.isArray(cfg.categories) && cfg.categories.length ? cfg.categories : DEF_CATS;
  S.jiraSite = String(cfg.jira?.site || '').replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  S.at = { plan: d.generatedAt || '', jira: J?.generatedAt || '', jiraOk, jiraErr: J?.error || '' };
}

/* ---------- derived ---------- */
const pName = id => S.P.get(String(id))?.name || '';
const itemsOf = pid => S.items.filter(i => i.pid === pid);
const match = (i, q) => !q || `${i.title} ${pName(i.pid)} ${pName(i.sid)} ${i.jiraKey || ''}`.toLowerCase().includes(q);
function counts(list) {
  const c = { done: 0, progress: 0, planned: 0, paused: 0, late: 0, recent: 0, total: list.length };
  const since = addDays(TODAY, -90);
  for (const i of list) { c[i.b]++; if (i.late) c.late++; if (i.b === 'done' && i.date >= since) c.recent++; }
  return c;
}
const dueText = i => i.b === 'done' ? (i.date ? fmtD(i.date) : '') : i.late ? `was due ${fmtD(i.date)}` : i.date ? fmtD(i.date) : (typeof i.col === 'number' ? qName(i.col) : i.col === 'later' ? 'Later' : 'No date');
const itemClass = i => `s-${i.b}${i.late ? ' late' : ''}`;

/* ---------- rendering ---------- */
const app = () => document.getElementById('app');
function route() { const h = decodeURIComponent(location.hash.replace(/^#/, '')); if (h.startsWith('p/')) return { v: 'product', id: h.slice(2) }; if (h === 'timeline') return { v: 'timeline' }; return { v: 'overview' }; }

function shell() {
  const r = route();
  const upd = S.at.plan ? `Plan ${fmtD(dp(S.at.plan))}` : '';
  const jira = S.at.jiraOk === false ? '<span class="warn" title="' + esc(S.at.jiraErr) + '">Jira refresh failed</span>' : S.at.jira ? `Jira ${fmtDT(S.at.jira)}` : '';
  app().innerHTML = `
  <header class="top"><div class="wrap top-in">
    <a class="brand" href="#"><span class="logo">${ICON.logo}</span>Roadmap</a>
    <nav class="tabs"><a href="#" data-tab="overview">Overview</a><a href="#timeline" data-tab="timeline">Timeline</a></nav>
    <label class="search">${ICON.search}<input id="q" type="search" placeholder="Search products and features" autocomplete="off" value="${esc(S.q)}"></label>
    <div class="meta"><span class="upd">${[upd, jira].filter(Boolean).join(' · ')}</span><button class="icon-btn" id="lockbtn" title="Lock">${ICON.lock}</button></div>
  </div></header>
  <main class="wrap" id="main"></main>
  <div class="scrim" id="scrim"></div><aside class="drawer" id="drawer" aria-hidden="true"></aside>`;
  document.getElementById('q').addEventListener('input', e => { S.q = e.target.value; renderMain(); });
  document.getElementById('lockbtn').addEventListener('click', () => { store.clear(); location.hash = ''; location.reload(); });
  document.getElementById('scrim').addEventListener('click', closeItem);
  renderMain();
}

function renderMain() {
  const r = route();
  document.querySelectorAll('.tabs a').forEach(a => a.classList.toggle('on', a.dataset.tab === r.v));
  const m = document.getElementById('main');
  if (!m) return;
  m.innerHTML = r.v === 'timeline' ? vTimeline() : r.v === 'product' ? vProduct(r.id) : vOverview();
  if (r.v !== 'product') S.sub = 'all';
}

function statTiles(c) {
  return `<div class="stats">
    <div class="stat t-progress${c.progress ? '' : ' zero'}"><div class="l"><span class="dot s-progress"></span>In progress</div><div class="n">${c.progress}</div></div>
    <div class="stat t-planned${c.planned ? '' : ' zero'}"><div class="l"><span class="dot s-planned"></span>Planned</div><div class="n">${c.planned}</div></div>
    <div class="stat t-done${c.recent ? '' : ' zero'}"><div class="l"><span class="dot s-done"></span>Done · last 90 days</div><div class="n">${c.recent}</div></div>
    <div class="stat t-late ${c.late ? 'is-late' : 'zero'}"><div class="l"><span class="dot s-late"></span>Late</div><div class="n">${c.late}</div></div>
  </div>`;
}
const itemRow = (i, withProduct = true) => `<button class="row" data-item="${esc(i.id)}"><span class="dot ${i.late ? 's-late' : 's-' + i.b}"></span><span class="t" dir="auto">${esc(i.title)}${withProduct ? `<small>${esc(pName(i.pid))}${i.sid ? ' · ' + esc(pName(i.sid)) : ''}</small>` : ''}</span><span class="d${i.late ? ' late' : ''}">${esc(dueText(i))}</span></button>`;

function vOverview() {
  const q = S.q.trim().toLowerCase();
  const all = S.items;
  const c = counts(all);
  const late = all.filter(i => i.late).sort((a, b) => a.date.localeCompare(b.date));
  const horizon = addDays(TODAY, 60);
  const soon = [
    ...all.filter(i => i.b !== 'done' && !i.late && i.date && i.date >= TODAY && i.date <= horizon).map(i => ({ k: 'i', d: i.date, i })),
    ...S.rels.filter(r => r.status !== 'released' && r.date && r.date >= TODAY && r.date <= horizon).map(r => ({ k: 'r', d: r.date, r })),
  ].sort((a, b) => a.d.localeCompare(b.d));
  const lateShow = S.lateAll ? late : late.slice(0, 7);

  const lateHtml = late.length ? lateShow.map(i => itemRow(i)).join('') + (late.length > 7 ? `<button class="more" data-act="late-all">${S.lateAll ? 'Show fewer' : `Show all ${late.length}`}</button>` : '') : '<div class="empty">Nothing is late.</div>';
  const soonHtml = soon.length ? soon.slice(0, 8).map(x => x.k === 'i' ? itemRow(x.i) : `<a class="row" href="#p/${encodeURIComponent(x.r.pid)}"><span class="dot s-progress"></span><span class="t">${esc(x.r.name || x.r.version)}<small>Release · ${esc(pName(x.r.pid))}</small></span><span class="d">${esc(fmtD(x.d))}</span></a>`).join('') : '<div class="empty">Nothing dated in the next 60 days.</div>';

  // products, grouped by category
  const prodMatch = p => !q || `${p.name} ${p.desc || ''} ${(S.subsOf.get(String(p.id)) || []).map(s => s.name).join(' ')}`.toLowerCase().includes(q) || itemsOf(String(p.id)).some(i => match(i, q));
  const tops = S.tops.filter(p => (S.cat === 'all' || p.category === S.cat) && prodMatch(p));
  const usedCats = S.cats.filter(ct => S.tops.some(p => p.category === ct.id));
  const groups = [...usedCats.map(ct => ({ ct, list: tops.filter(p => p.category === ct.id) })), { ct: { id: '', name: 'Other' }, list: tops.filter(p => !usedCats.some(ct => ct.id === p.category)) }].filter(g => g.list.length);

  const matches = q ? all.filter(i => match(i, q)).slice(0, 12) : [];

  return `
  <div class="page-h"><div><h1>Product roadmap</h1><p>${plural(S.tops.length, 'product')} · ${plural(all.filter(i => i.b !== 'done').length, 'open item')}</p></div></div>
  ${statTiles(c)}
  ${q ? `<section class="panel" style="margin-bottom:24px"><h2>Features matching “${esc(S.q)}” <span class="cnt">${matches.length}</span></h2>${matches.map(i => itemRow(i)).join('') || '<div class="empty">No features match.</div>'}</section>` : `
  <div class="two">
    <section class="panel"><h2><span class="dot s-late"></span>Late <span class="cnt">${late.length}</span></h2>${lateHtml}</section>
    <section class="panel"><h2>Coming up · next 60 days <span class="cnt">${soon.length}</span></h2>${soonHtml}</section>
  </div>`}
  <div class="sec-h"><h2>Products</h2><div class="seg"><button data-cat="all" class="${S.cat === 'all' ? 'on' : ''}">All</button>${usedCats.map(ct => `<button data-cat="${esc(ct.id)}" class="${S.cat === ct.id ? 'on' : ''}">${esc(ct.name)}</button>`).join('')}</div></div>
  ${groups.map(g => `<div class="cat-h">${esc(g.ct.name)}</div><div class="grid">${g.list.map(pcard).join('')}</div>`).join('') || '<div class="empty">No products match.</div>'}`;
}

function pcard(p) {
  const id = String(p.id), list = itemsOf(id), c = counts(list);
  const open = c.total - c.done;
  const pct = n => c.total ? (n / c.total * 100).toFixed(2) + '%' : '0';
  const now = list.find(i => i.b === 'progress');
  const next = list.filter(i => i.b !== 'done' && i.date && !i.late).sort((a, b) => a.date.localeCompare(b.date))[0] || list.find(i => i.b === 'planned');
  const st = PSTATUS[p.status];
  return `<a class="pcard${c.total ? '' : ' quiet'}" href="#p/${encodeURIComponent(id)}" style="--pc:${esc(p.color || '#CBD5E1')}">
    <div class="pc-h"><span class="pmark"></span><b dir="auto">${esc(p.name)}</b>${c.late ? `<span class="pill late">${c.late} late</span>` : st && st !== 'Live' ? `<span class="pill plain">${esc(st)}</span>` : ''}</div>
    <p class="pdesc" dir="auto">${esc(p.desc || '')}</p>
    ${c.total ? `<div class="bar"><i class="b-done" style="width:${pct(c.done)}"></i><i class="b-prog" style="width:${pct(c.progress)}"></i><i class="b-pause" style="width:${pct(c.paused)}"></i><i class="b-plan" style="width:${pct(c.planned)}"></i></div>
    <div class="pc-f"><span><span class="dot s-done"></span>${c.done} done</span><span><span class="dot s-progress"></span>${c.progress} in progress</span><span><span class="dot s-planned"></span>${c.planned + c.paused} planned</span></div>
    <div class="pc-next">${now ? `<span>Now:</span> ${esc(now.title)}` : next ? `<span>Next:</span> ${esc(next.title)}${next.date ? ` <span>· ${esc(fmtD(next.date))}</span>` : ''}` : open ? '<span>Open items are on hold</span>' : '<span>Nothing open</span>'}</div>` : '<div class="pc-next"><span>No roadmap items yet</span></div>'}
  </a>`;
}

function vTimeline() {
  const q = S.q.trim().toLowerCase();
  const cols = [CUR_Q - 1, CUR_Q, CUR_Q + 1, CUR_Q + 2];
  const last = cols[cols.length - 1];
  const place = i => i.col === 'later' || (typeof i.col === 'number' && i.col > last) ? 'later' : (typeof i.col === 'number' && i.col >= cols[0] ? i.col : (i.col === null && i.b !== 'done' ? 'none' : null));
  const tops = S.tops.filter(p => S.cat === 'all' || p.category === S.cat);
  const usedCats = S.cats.filter(ct => S.tops.some(p => p.category === ct.id));
  const rows = [];
  for (const p of tops) {
    const id = String(p.id);
    const list = itemsOf(id).filter(i => match(i, q) && (S.showDone || i.b !== 'done'));
    const cells = new Map();
    for (const i of list) { const k = place(i); if (k === null) continue; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(i); }
    const shown = [...cells.keys()].filter(k => k !== 'none');
    if (!shown.length && !(cells.get('none') || []).length) continue;
    rows.push({ p, id, cells });
  }
  const order = { progress: 0, paused: 1, planned: 2, done: 3 };
  const sortC = l => l.sort((a, b) => (b.late - a.late) || order[a.b] - order[b.b] || (a.date || '9').localeCompare(b.date || '9'));
  const chip = i => `<button class="chip ${itemClass(i)}${i.b === 'done' ? ' faded' : ''}" data-item="${esc(i.id)}" title="${esc(i.title)} · ${esc(i.label)}${i.date ? ' · ' + esc(dueText(i)) : ''}"><span class="dot"></span><span dir="auto">${esc(i.title)}</span></button>`;
  const cell = (row, k, cls = '') => {
    const l = sortC(row.cells.get(k) || []);
    const key = row.id + '|' + k, open = S.exp.has(key);
    const show = open ? l : l.slice(0, 5);
    return `<div class="c${cls}">${show.map(chip).join('')}${l.length > 5 ? `<button class="more" data-exp="${esc(key)}">${open ? 'Show fewer' : `+${l.length - 5} more`}</button>` : ''}</div>`;
  };
  const head = `<div class="h pn">Product</div>${cols.map(k => `<div class="h${k === CUR_Q ? ' now' : ''}">${qName(k)}${k === CUR_Q ? ' <em>Now</em>' : ''}</div>`).join('')}<div class="h">Later</div><div class="h">No date</div>`;
  const body = rows.map(r => `<div class="pn" style="--pc:${esc(r.p.color || '#CBD5E1')}"><span class="pmark"></span><a href="#p/${encodeURIComponent(r.id)}" dir="auto">${esc(r.p.name)}</a></div>${cols.map(k => cell(r, k, k === CUR_Q ? ' now' : '')).join('')}${cell(r, 'later')}<div class="c nd">${(r.cells.get('none') || []).length ? `<a class="cnt-link" href="#p/${encodeURIComponent(r.id)}">${(r.cells.get('none') || []).length} items</a>` : ''}</div>`).join('');
  return `
  <div class="page-h"><div><h1>Timeline</h1><p>By target quarter. Late items sit in the current quarter, marked in red.</p></div>
    <div class="tl-tools">
      <div class="legend"><span><span class="dot s-progress"></span>In progress</span><span><span class="dot s-planned"></span>Planned</span><span><span class="dot s-paused"></span>On hold</span><span><span class="dot s-done"></span>Done</span><span><span class="dot s-late"></span>Late</span></div>
      <label class="toggle"><input type="checkbox" id="showdone" ${S.showDone ? 'checked' : ''}>Show done</label>
    </div></div>
  <div class="sec-h"><div class="seg"><button data-cat="all" class="${S.cat === 'all' ? 'on' : ''}">All</button>${usedCats.map(ct => `<button data-cat="${esc(ct.id)}" class="${S.cat === ct.id ? 'on' : ''}">${esc(ct.name)}</button>`).join('')}</div></div>
  ${rows.length ? `<div class="tl-wrap"><div class="tl" style="grid-template-columns:200px repeat(${cols.length + 1},minmax(160px,1fr)) 92px">${head}${body}</div></div>` : '<div class="empty">Nothing to show for this filter.</div>'}`;
}

function vProduct(id) {
  const p = S.P.get(id);
  if (!p) return `<a class="back" href="#">${ICON.back}All products</a><div class="empty">This product isn’t on the roadmap.</div>`;
  const pid = String(p.parentId && S.P.has(String(p.parentId)) ? p.parentId : p.id);
  if (pid !== id) { S.sub = id; return vProduct(pid); }
  const q = S.q.trim().toLowerCase();
  const subs = S.subsOf.get(id) || [];
  const allItems = itemsOf(id);
  const list = allItems.filter(i => (S.sub === 'all' || i.sid === S.sub) && match(i, q));
  const c = counts(list);
  const cat = S.cats.find(ct => ct.id === p.category)?.name;
  const byDate = (a, b) => (b.late - a.late) || (a.date || '9999').localeCompare(b.date || '9999');
  const prog = list.filter(i => i.b === 'progress').sort(byDate);
  const next = list.filter(i => i.b === 'planned' || i.b === 'paused').sort(byDate);
  const done = list.filter(i => i.b === 'done').sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const doneShow = S.doneAll ? done : done.slice(0, 10);
  const card = i => `<button class="card ${itemClass(i)}" data-item="${esc(i.id)}">
      ${(i.sid || i.type) ? `<div class="c-top">${i.sid ? `<span class="tag">${esc(pName(i.sid))}</span>` : ''}${TYPE[i.type] ? `<span>${esc(TYPE[i.type])}</span>` : ''}</div>` : ''}
      <div class="c-title" dir="auto">${esc(i.title)}</div>
      <div class="c-foot"><span>${i.b === 'paused' ? `<span class="pill s-paused">${esc(i.label)}</span>` : (i.b === 'progress' || i.label === 'Released') ? esc(i.label) : ''}</span><span class="${i.late ? 'late' : ''}">${esc(dueText(i))}</span></div>
    </button>`;
  const colH = (b, title, n) => `<h3><span class="dot s-${b}"></span>${title}<span class="cnt">${n}</span></h3>`;
  const rels = S.rels.filter(r => r.pid === id).sort((a, b) => {
    const ra = a.status === 'released', rb = b.status === 'released';
    if (ra !== rb) return ra ? 1 : -1;
    return ra ? (b.date || '').localeCompare(a.date || '') : (a.date || '9999').localeCompare(b.date || '9999');
  }).slice(0, 8);
  const relCls = r => r.status === 'released' ? 's-done' : r.status === 'delayed' || (r.date && r.date < TODAY) ? 'late' : ['dev', 'testing', 'uat', 'approval', 'ready'].includes(r.status) ? 's-progress' : '';
  return `
  <a class="back" href="#">${ICON.back}All products</a>
  <div class="ph" style="--pc:${esc(p.color || '#CBD5E1')}"><span class="pmark"></span><div>
    <h1 dir="auto">${esc(p.name)}${PSTATUS[p.status] ? `<span class="pill plain">${esc(PSTATUS[p.status])}</span>` : ''}</h1>
    ${p.desc ? `<p dir="auto">${esc(p.desc)}</p>` : ''}
    <div class="sub-meta">${[cat, p.owner ? 'Owner: ' + p.owner : ''].filter(Boolean).map(esc).join(' · ')}</div>
  </div></div>
  ${subs.length ? `<div class="sec-h"><div class="seg"><button data-sub="all" class="${S.sub === 'all' ? 'on' : ''}">All <span style="opacity:.6">${allItems.length}</span></button>${subs.map(s => { const n = allItems.filter(i => i.sid === String(s.id)).length; return `<button data-sub="${esc(s.id)}" class="${S.sub === String(s.id) ? 'on' : ''}">${esc(s.name)} <span style="opacity:.6">${n}</span></button>`; }).join('')}</div></div>` : ''}
  ${statTiles(c)}
  <div class="board">
    <div class="col">${colH('progress', 'In progress', prog.length)}${prog.map(card).join('') || '<div class="empty">Nothing in progress.</div>'}</div>
    <div class="col">${colH('planned', 'Up next', next.length)}${next.map(card).join('') || '<div class="empty">Nothing planned yet.</div>'}</div>
    <div class="col">${colH('done', 'Done', done.length)}${doneShow.map(card).join('') || '<div class="empty">Nothing done yet.</div>'}${done.length > 10 ? `<button class="more" data-act="done-all">${S.doneAll ? 'Show fewer' : `Show all ${done.length}`}</button>` : ''}</div>
  </div>
  ${rels.length ? `<section class="rels"><div class="sec-h"><h2>Releases</h2></div><div class="rel-list">${rels.map(r => `<div class="rel"><b dir="auto">${esc(r.name || r.version)}${r.version && r.name && !String(r.name).includes(r.version) ? ` <span style="color:var(--muted);font-weight:500">${esc(r.version)}</span>` : ''}</b><span class="pill ${relCls(r)}">${esc(r.status === 'delayed' || (r.status !== 'released' && r.date && r.date < TODAY) ? 'Delayed' : RSTATUS[r.status] || r.status)}</span><span class="d">${esc(r.date ? fmtD(r.date) : 'No date')}</span></div>`).join('')}</div></section>` : ''}`;
}

/* ---------- item details ---------- */
function openItem(id) {
  const i = S.items.find(x => x.id === id);
  if (!i) return;
  const rows = [
    ['Status', `<span class="pill ${itemClass(i)}">${esc(i.label)}</span>${i.late ? ' <span class="pill late">Late</span>' : ''}`],
    ['Product', `<a href="#p/${encodeURIComponent(i.pid)}" data-close>${esc(pName(i.pid))}</a>${i.sid ? ' · ' + esc(pName(i.sid)) : ''}`],
    TYPE[i.type] ? ['Type', esc(TYPE[i.type])] : null,
    i.b === 'done' ? ['Done on', esc(fmtD(i.date) || '—')] : ['Target', `<span class="${i.late ? 'late' : ''}">${esc(i.date ? fmtD(i.date) : dueText(i))}</span>`],
    i.slipped ? ['First target', esc(fmtD(i.origEnd))] : null,
    i.rel ? ['Release', esc(i.rel.name || i.rel.version)] : null,
    i.owner ? ['Owner', esc(i.owner)] : null,
    i.jiraKey ? ['Jira', S.jiraSite ? `<a class="jira-link" href="https://${esc(S.jiraSite)}/browse/${esc(i.jiraKey)}" target="_blank" rel="noopener">${esc(i.jiraKey)}</a>${i.jiraStatus ? ' · ' + esc(i.jiraStatus) : ''}` : esc(i.jiraKey) + (i.jiraStatus ? ' · ' + esc(i.jiraStatus) : '')] : null,
  ].filter(Boolean);
  const d = document.getElementById('drawer');
  d.innerHTML = `<div class="dr-h"><h2 dir="auto">${esc(i.title)}</h2><button class="icon-btn" data-close title="Close">${ICON.x}</button></div>
    <div class="dr-b"><dl class="kv">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>${i.desc ? `<div class="desc" dir="auto">${esc(i.desc)}</div>` : ''}</div>`;
  d.classList.add('on'); d.setAttribute('aria-hidden', 'false');
  document.getElementById('scrim').classList.add('on');
}
function closeItem() {
  document.getElementById('drawer')?.classList.remove('on');
  document.getElementById('drawer')?.setAttribute('aria-hidden', 'true');
  document.getElementById('scrim')?.classList.remove('on');
}

/* ---------- events ---------- */
document.addEventListener('click', e => {
  const t = e.target.closest('[data-item],[data-cat],[data-sub],[data-exp],[data-act],[data-close]');
  if (!t) return;
  if (t.dataset.item) { openItem(t.dataset.item); return; }
  if (t.hasAttribute('data-close')) { closeItem(); return; }
  if (t.dataset.cat) S.cat = t.dataset.cat;
  else if (t.dataset.sub) S.sub = t.dataset.sub;
  else if (t.dataset.exp) { S.exp.has(t.dataset.exp) ? S.exp.delete(t.dataset.exp) : S.exp.add(t.dataset.exp); }
  else if (t.dataset.act === 'late-all') S.lateAll = !S.lateAll;
  else if (t.dataset.act === 'done-all') S.doneAll = !S.doneAll;
  renderMain();
});
document.addEventListener('change', e => { if (e.target.id === 'showdone') { S.showDone = e.target.checked; renderMain(); } });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeItem(); });
window.addEventListener('hashchange', () => { closeItem(); S.doneAll = false; S.sub = 'all'; renderMain(); window.scrollTo(0, 0); });

/* ---------- start ---------- */
async function start() {
  let intent, jira = null;
  try {
    const r = await fetch('data/intent.enc.json', { cache: 'no-store' });
    if (!r.ok) throw 0;
    intent = await r.text();
  } catch (e) { return lockScreen('No roadmap data has been uploaded yet.'); }
  try { const r = await fetch('data/jira.enc.json', { cache: 'no-store' }); if (r.ok) jira = await r.text(); } catch (e) { }
  const open = async pass => {
    const d = await decJSON(intent, pass);
    let J = null;
    if (jira) { try { J = await decJSON(jira, pass); } catch (e) { J = null; } }
    prepare(d, J);
    shell();
  };
  const saved = store.get();
  if (saved) { try { await open(saved); return; } catch (e) { store.clear(); } }
  lockScreen('', open);
}

function lockScreen(msg, open) {
  app().innerHTML = `<div class="lock"><div class="lock-card">
    <span class="logo">${ICON.logo}</span><h1>Roadmap</h1>
    ${open ? `<p>Enter the team passphrase to open.</p>
    <form id="lockform"><input type="password" name="p" placeholder="Passphrase" autocomplete="current-password" required autofocus>
      <label class="toggle"><input type="checkbox" name="keep">Remember on this device</label>
      <button class="btn" type="submit">Open</button><p class="err" id="lockerr"></p></form>` : `<p>${esc(msg)}</p>`}
  </div></div>`;
  if (!open) return;
  const f = document.getElementById('lockform');
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const pass = f.p.value, btn = f.querySelector('.btn'), err = document.getElementById('lockerr');
    btn.disabled = true; btn.textContent = 'Opening…'; err.textContent = '';
    try { await open(pass); store.set(pass, f.keep.checked); }
    catch (x) { btn.disabled = false; btn.textContent = 'Open'; err.textContent = 'That passphrase didn’t open the roadmap.'; f.p.select(); }
  });
}

start();
