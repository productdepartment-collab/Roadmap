'use strict';
/* Product updates for departments: what the product team is working on and where each request stands.
   The data (data/board.enc.json) is prepared every workday and is encrypted; the team passphrase opens it.
   This page only reads. */

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const NOW = new Date();
const YEAR = NOW.getFullYear();
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const okDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
const fmtD = s => { if (!okDate(s)) return ''; const [y, m, d] = s.split('-').map(Number); return `${d} ${MON[m - 1]}${y !== YEAR ? ' ' + y : ''}`; };
const fmtDT = s => { const d = new Date(s); if (isNaN(d)) return ''; return `${d.getDate()} ${MON[d.getMonth()]}, ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const plural = (n, a, b) => `${n} ${n === 1 ? a : (b || a + 's')}`;

const I = (d, cls = '') => `<svg class="ico ${cls}" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICON = {
  search: I('<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4-4"/>'),
  lock: I('<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>'),
  arrow: I('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  now: I('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  next: I('<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M9 3.5v4M15 3.5v4"/>'),
  done: I('<circle cx="12" cy="12" r="8.5"/><path d="m8.5 12.2 2.4 2.4 4.6-4.8"/>'),
  check: I('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
  layers: I('<path d="m12 4 8.5 4.5L12 13 3.5 8.5z"/><path d="m3.5 12.5 8.5 4.5 8.5-4.5"/><path d="m3.5 16.5 8.5 4.5 8.5-4.5"/>'),
  inbox: I('<path d="M4 13.5 6.2 6a2 2 0 0 1 1.9-1.5h7.8A2 2 0 0 1 17.8 6l2.2 7.5V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="M4 13.5h4.5l1.5 2.5h4l1.5-2.5H20"/>'),
  spark: I('<path d="M12 3.5v4M12 16.5v4M3.5 12h4M16.5 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18"/>'),
};
const MARK = '<svg class="mark" viewBox="0 0 30 30" aria-hidden="true"><rect width="30" height="30" rx="8" fill="#16131F"/><path d="M8.5 21.5c4.5 0 3.5-12 9-12" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/><circle cx="8.5" cy="21.5" r="2.2" fill="#fff"/><circle cx="21.5" cy="9.5" r="3" fill="#D9779E"/></svg>';

/* Flat illustrations: one palette, no gradients, gentle motion. */
const C = { ink: '#16131F', rose: '#B8406F', rose2: '#D9779E', roseT: '#FAEDF2', rose3: '#F2D3E0', plum: '#4E4385', lav: '#CBC3E6', lavT: '#EEEBF7', line: '#E5E1EA', skin: '#E9B99C', sand: '#F5ECE4', white: '#fff' };
const ART = {
  hero: () => `<svg viewBox="0 0 520 420" role="img" aria-label="A roadmap path with milestones">
    <circle cx="300" cy="205" r="178" fill="${C.roseT}"/>
    <circle cx="112" cy="96" r="44" fill="${C.lavT}"/>
    <path d="M30 360h460" stroke="${C.line}" stroke-width="2" stroke-linecap="round"/>
    <path d="M56 340C140 340 150 262 232 262S318 200 352 168 420 96 468 92" fill="none" stroke="${C.rose3}" stroke-width="10" stroke-linecap="round"/>
    <path class="draw" d="M56 340C140 340 150 262 232 262S318 200 352 168 420 96 468 92" fill="none" stroke="${C.rose}" stroke-width="2.5" stroke-linecap="round"/>
    <g><circle cx="98" cy="335" r="13" fill="${C.plum}"/><path d="m92 335 4 4 7-8" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></g>
    <g><circle cx="232" cy="262" r="13" fill="${C.plum}"/><path d="m226 262 4 4 7-8" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></g>
    <circle class="pulse" cx="352" cy="168" r="13" fill="${C.rose}"/>
    <circle cx="352" cy="168" r="13" fill="${C.rose}"/><circle cx="352" cy="168" r="5" fill="#fff"/>
    <circle cx="468" cy="92" r="12" fill="#fff" stroke="${C.lav}" stroke-width="3"/>
    <path d="M468 80V34" stroke="${C.ink}" stroke-width="2.5" stroke-linecap="round"/><path d="M468 36h30l-8 10 8 10h-30z" fill="${C.rose2}"/>
    <g class="float"><rect x="58" y="150" width="150" height="88" rx="10" fill="#fff" stroke="${C.line}" stroke-width="1.5"/>
      <rect x="74" y="166" width="60" height="7" rx="3.5" fill="${C.ink}"/><rect x="74" y="182" width="96" height="6" rx="3" fill="${C.line}"/>
      <rect x="74" y="208" width="118" height="8" rx="4" fill="${C.lavT}"/><rect x="74" y="208" width="78" height="8" rx="4" fill="${C.plum}"/></g>
    <g class="float d2"><rect x="372" y="236" width="112" height="98" rx="10" fill="#fff" stroke="${C.line}" stroke-width="1.5"/>
      <rect x="372" y="236" width="112" height="24" rx="10" fill="${C.rose3}"/><rect x="372" y="250" width="112" height="10" fill="${C.rose3}"/>
      ${[0, 1, 2, 3].map(r => [0, 1, 2, 3].map(c => `<rect x="${386 + c * 23}" y="${272 + r * 14}" width="12" height="7" rx="2" fill="${r === 1 && c === 2 ? C.rose : C.line}"/>`).join('')).join('')}</g>
    <g transform="translate(286 196)">
      <path d="M14 152 20 96h22l6 56" fill="${C.ink}"/><rect x="10" y="150" width="16" height="6" rx="3" fill="${C.ink}"/><rect x="36" y="150" width="16" height="6" rx="3" fill="${C.ink}"/>
      <path d="M12 102c0-26 6-46 19-46s19 20 19 46z" fill="${C.plum}"/>
      <rect x="25" y="40" width="12" height="16" rx="5" fill="${C.skin}"/><circle cx="31" cy="30" r="14" fill="${C.skin}"/>
      <path d="M17 28c0-10 6-16 14-16s15 5 15 13c-6 0-12-2-16-6-2 5-7 8-13 9z" fill="${C.ink}"/>
      <path d="M44 66l20 14" stroke="${C.plum}" stroke-width="9" stroke-linecap="round"/>
      <rect x="58" y="64" width="26" height="34" rx="4" fill="#fff" stroke="${C.ink}" stroke-width="2" transform="rotate(14 71 81)"/>
      <path d="M63 76h14M63 83h10" stroke="${C.rose2}" stroke-width="2.4" stroke-linecap="round" transform="rotate(14 71 81)"/>
    </g>
    <g class="float d3"><circle cx="196" cy="84" r="18" fill="#fff" stroke="${C.line}" stroke-width="1.5"/><path d="m188 84 5.5 5.5L204 78" fill="none" stroke="${C.rose}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></g>
  </svg>`,
  projects: () => `<svg viewBox="0 0 280 200" role="img" aria-label="Work grouped on a board">
    <circle cx="170" cy="96" r="88" fill="${C.lavT}"/>
    <rect x="28" y="30" width="224" height="146" rx="12" fill="#fff" stroke="${C.line}" stroke-width="1.5"/>
    <circle cx="46" cy="47" r="3.5" fill="${C.rose2}"/><circle cx="58" cy="47" r="3.5" fill="${C.lav}"/><circle cx="70" cy="47" r="3.5" fill="${C.line}"/>
    ${[0, 1, 2].map(c => `<rect x="${44 + c * 66}" y="64" width="56" height="98" rx="7" fill="#FAF9FB"/><rect x="${52 + c * 66}" y="72" width="26" height="5" rx="2.5" fill="${[C.plum, C.rose2, C.lav][c]}"/>`).join('')}
    <rect x="52" y="88" width="40" height="16" rx="4" fill="#fff" stroke="${C.line}"/><rect x="52" y="110" width="40" height="16" rx="4" fill="#fff" stroke="${C.line}"/>
    <rect x="118" y="88" width="40" height="16" rx="4" fill="#fff" stroke="${C.line}"/>
    <rect x="184" y="88" width="40" height="16" rx="4" fill="${C.lavT}"/><rect x="184" y="110" width="40" height="16" rx="4" fill="${C.lavT}"/><rect x="184" y="132" width="40" height="16" rx="4" fill="${C.lavT}"/>
    <g class="slide"><rect x="52" y="132" width="40" height="16" rx="4" fill="${C.rose}"/><rect x="58" y="138" width="20" height="4" rx="2" fill="#fff"/></g>
  </svg>`,
  requests: () => `<svg viewBox="0 0 280 200" role="img" aria-label="A request travelling to done">
    <circle cx="150" cy="100" r="86" fill="${C.roseT}"/>
    <rect x="34" y="52" width="88" height="112" rx="10" fill="#fff" stroke="${C.line}" stroke-width="1.5"/>
    <rect x="48" y="68" width="44" height="7" rx="3.5" fill="${C.ink}"/>
    <rect x="48" y="86" width="60" height="5" rx="2.5" fill="${C.line}"/><rect x="48" y="98" width="52" height="5" rx="2.5" fill="${C.line}"/><rect x="48" y="110" width="58" height="5" rx="2.5" fill="${C.line}"/>
    <rect x="48" y="132" width="34" height="16" rx="5" fill="${C.plum}"/>
    <path class="draw" d="M118 74c30-30 70-28 96-8" fill="none" stroke="${C.rose2}" stroke-width="2" stroke-linecap="round"/>
    <g class="float"><path d="m206 46 40 14-40 16 8-15z" fill="${C.rose}"/><path d="m214 61-8 15 18-11z" fill="#8E2F55"/></g>
    <path d="M150 150h96" stroke="${C.line}" stroke-width="3" stroke-linecap="round"/><path d="M150 150h52" stroke="${C.rose}" stroke-width="3" stroke-linecap="round"/>
    <circle cx="150" cy="150" r="6" fill="${C.rose}"/><circle cx="182" cy="150" r="6" fill="${C.rose}"/><circle class="pulse" cx="214" cy="150" r="6" fill="${C.rose}"/><circle cx="214" cy="150" r="6" fill="#fff" stroke="${C.rose}" stroke-width="2.5"/>
    <circle cx="246" cy="150" r="9" fill="${C.lavT}"/><path d="m241.5 150 3 3 5.5-6" fill="none" stroke="${C.plum}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,
  lock: () => `<svg viewBox="0 0 440 380" role="img" aria-label="A protected document">
    <circle cx="220" cy="190" r="150" fill="${C.roseT}"/><circle cx="96" cy="86" r="34" fill="${C.lavT}"/>
    <g class="float d2"><rect x="70" y="182" width="104" height="128" rx="10" fill="#fff" stroke="${C.line}" stroke-width="1.5"/>
      <rect x="86" y="200" width="50" height="7" rx="3.5" fill="${C.ink}"/><rect x="86" y="218" width="70" height="5" rx="2.5" fill="${C.line}"/><rect x="86" y="230" width="62" height="5" rx="2.5" fill="${C.line}"/>
      <rect x="86" y="252" width="72" height="8" rx="4" fill="${C.lavT}"/><rect x="86" y="252" width="44" height="8" rx="4" fill="${C.plum}"/></g>
    <path d="M226 74 302 102v62c0 52-32 86-76 104-44-18-76-52-76-104v-62z" fill="#fff" stroke="${C.ink}" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M226 96 284 117v47c0 40-24 66-58 81-34-15-58-41-58-81v-47z" fill="${C.plum}"/>
    <circle cx="226" cy="158" r="14" fill="#fff"/><path d="M220 166h12l4 28h-20z" fill="#fff"/>
    <g class="float"><rect x="300" y="210" width="86" height="58" rx="10" fill="#fff" stroke="${C.line}" stroke-width="1.5"/>
      ${[0, 1, 2, 3].map(i => `<circle cx="${320 + i * 15}" cy="239" r="4.5" fill="${C.ink}"/>`).join('')}</g>
    <g class="float d3"><circle cx="330" cy="92" r="20" fill="#fff" stroke="${C.line}" stroke-width="1.5"/><path d="m321 92 6 6 12-13" fill="none" stroke="${C.rose}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></g>
    <path d="M60 340h320" stroke="${C.line}" stroke-width="2" stroke-linecap="round"/>
  </svg>`,
  empty: () => `<svg viewBox="0 0 120 90" aria-hidden="true"><circle cx="60" cy="45" r="36" fill="${C.lavT}"/><circle cx="54" cy="40" r="15" fill="#fff" stroke="${C.plum}" stroke-width="2.5"/><path d="m65 51 12 12" stroke="${C.plum}" stroke-width="3" stroke-linecap="round"/></svg>`,
};
const PSTATUS = { in_progress: 'In progress', up_next: 'Up next', done: 'Completed', paused: 'On hold' };
const PCLASS = { in_progress: 's-progress', up_next: 's-planned', done: 's-done', paused: 's-paused' };
const RSTEPS = [['received', 'Received'], ['in_progress', 'In progress'], ['testing', 'Testing'], ['done', 'Done']];
const RSTATUS = { received: 'Received', in_progress: 'In progress', testing: 'Testing', done: 'Done', on_hold: 'On hold' };
const RCLASS = { received: 's-planned', in_progress: 's-progress', testing: 's-progress', done: 's-done', on_hold: 's-paused' };

/* ---------- decryption ---------- */
const b64d = s => { const b = atob(s); const u = new Uint8Array(b.length); for (let k = 0; k < b.length; k++) u[k] = b.charCodeAt(k); return u; };
async function decJSON(txt, pass) {
  const e = typeof txt === 'string' ? JSON.parse(txt) : txt;
  if (e.format !== 'roadmap-enc-1') throw new Error('Not a data file');
  const km = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b64d(e.salt), iterations: e.iter || 310000, hash: 'SHA-256' }, km, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64d(e.iv) }, key, b64d(e.ct));
  return JSON.parse(new TextDecoder().decode(pt));
}
const KEY_NAME = 'updates.k';
const store = {
  get() { try { return sessionStorage.getItem(KEY_NAME) || localStorage.getItem(KEY_NAME) || ''; } catch (e) { return ''; } },
  set(v, keep) { try { (keep ? localStorage : sessionStorage).setItem(KEY_NAME, v); } catch (e) { } },
  clear() { try { sessionStorage.removeItem(KEY_NAME); localStorage.removeItem(KEY_NAME); } catch (e) { } },
};

/* ---------- state ---------- */
const S = { B: null, q: '', pst: 'all', area: 'all', dept: 'all', rst: 'open' };
const arr = a => Array.isArray(a) ? a : [];
function prepare(b) {
  b.projects = arr(b.projects).filter(p => p && p.name).map(p => ({ ...p, status: PSTATUS[p.status] ? p.status : 'up_next', now: arr(p.now), next: arr(p.next), done: arr(p.done) }));
  b.requests = arr(b.requests).filter(r => r && r.title).map(r => ({ ...r, status: RSTATUS[r.status] ? r.status : 'received', department: r.department || 'Not specified' }));
  S.B = b;
}
const depts = () => [...new Set(S.B.requests.map(r => r.department))].sort((a, b) => (a === 'Not specified') - (b === 'Not specified') || a.localeCompare(b));
const areas = () => [...new Set(S.B.projects.map(p => p.area).filter(Boolean))];

/* ---------- shell ---------- */
const app = () => document.getElementById('app');
const route = () => { const h = location.hash.replace(/^#/, ''); return ['projects', 'requests'].includes(h) ? h : 'overview'; };
S.anim = true;
function shell() {
  app().innerHTML = `
  <header class="top"><div class="wrap top-in">
    <a class="brand" href="#">${MARK}Roadmap</a>
    <nav class="tabs"><a href="#" data-tab="overview">Overview</a><a href="#projects" data-tab="projects">Projects</a><a href="#requests" data-tab="requests">Requests</a></nav>
    <label class="search">${ICON.search}<input id="q" type="search" placeholder="Search projects and requests" autocomplete="off" aria-label="Search"></label>
    <div class="meta"><span class="upd">${S.B.generatedAt ? 'Updated ' + esc(fmtDT(S.B.generatedAt)) : ''}</span><button class="icon-btn" id="lockbtn" title="Lock" aria-label="Lock">${ICON.lock}</button></div>
  </div></header>
  <main class="wrap" id="main"></main>`;
  document.getElementById('q').addEventListener('input', e => { S.q = e.target.value; renderMain(); });
  document.getElementById('lockbtn').addEventListener('click', () => { store.clear(); location.hash = ''; location.reload(); });
  renderMain();
}
function renderMain() {
  const r = route();
  document.querySelectorAll('.tabs a').forEach(a => a.classList.toggle('on', a.dataset.tab === r));
  const m = document.getElementById('main');
  m.className = 'wrap' + (S.anim ? ' fade' : '');
  S.anim = false;
  m.innerHTML = r === 'projects' ? vProjects() : r === 'requests' ? vRequests() : vOverview();
}
const q = () => S.q.trim().toLowerCase();
const pMatch = p => !q() || `${p.name} ${p.area} ${p.summary} ${p.now.join(' ')} ${p.next.join(' ')} ${p.done.join(' ')}`.toLowerCase().includes(q());
const rMatch = r => !q() || `${r.title} ${r.department} ${r.type} ${r.key || ''}`.toLowerCase().includes(q());
const status = st => `<span class="status ${PCLASS[st]}">${PSTATUS[st]}</span>`;
const empty = msg => `<div class="empty">${ART.empty()}<span>${esc(msg)}</span></div>`;
const meta = p => `<div class="p-meta">${p.open ? `<span>${plural(p.open, 'open item')}</span>` : ''}${p.done.length ? `<span class="ok">${p.done.length} completed recently</span>` : ''}${p.target ? `<span>Target ${esc(okDate(p.target) ? fmtD(p.target) : p.target)}</span>` : ''}</div>`;

/* ---------- views ---------- */
function vOverview() {
  const P = S.B.projects.filter(pMatch), R = S.B.requests.filter(rMatch);
  const active = P.filter(p => p.status === 'in_progress');
  const nextUp = P.filter(p => p.status === 'up_next');
  const openR = R.filter(r => r.status !== 'done'), doneR = R.filter(r => r.status === 'done');
  const recent = P.flatMap(p => p.done.map(t => ({ t, p: p.name })));
  const D = depts().map(d => ({ d, open: openR.filter(r => r.department === d).length, done: doneR.filter(r => r.department === d).length })).filter(x => x.open + x.done);
  const maxD = Math.max(1, ...D.map(x => x.open + x.done));
  const pitem = p => `<article class="pitem">
      <div class="p-top"><h3 dir="auto">${esc(p.name)}</h3>${status(p.status)}</div>
      ${p.area ? `<div class="p-area">${esc(p.area)}</div>` : ''}
      <p class="p-sum" dir="auto">${esc(p.summary || '')}</p>
      ${p.now.length ? `<div class="p-now">${ICON.now}<span><b>Now:</b> ${p.now.slice(0, 2).map(esc).join(' · ')}</span></div>` : ''}
      ${meta(p)}
    </article>`;
  return `
  <section class="hero">
    <div>
      <span class="eyebrow">Product team${S.B.generatedAt ? ' · ' + esc(fmtD(String(S.B.generatedAt).slice(0, 10))) : ''}</span>
      <h1>What we’re working on</h1>
      <p class="lead" dir="auto">${esc(q() ? `Showing results for “${S.q.trim()}”.` : (S.B.headline || 'The big picture from the product team, updated every workday.'))}</p>
      <div class="figs">
        <a class="fig" href="#projects"><div class="n">${active.length}</div><div class="l">Projects in progress</div></a>
        <a class="fig" href="#projects"><div class="n">${nextUp.length}</div><div class="l">Coming next</div></a>
        <a class="fig" href="#requests"><div class="n">${openR.length}</div><div class="l">Open requests</div></a>
        <a class="fig" href="#requests"><div class="n">${doneR.length}</div><div class="l">Requests done recently</div></a>
      </div>
    </div>
    <div class="art">${ART.hero()}</div>
  </section>
  <section>
    <div class="sec-h"><div><h2>In progress</h2><p>Work is grouped by project. Detailed tasks stay with the team.</p></div><a class="link" href="#projects">All projects ${ICON.arrow}</a></div>
    ${active.length ? `<div class="plist">${active.map(pitem).join('')}</div>` : empty('No projects match.')}
  </section>
  <div class="cols">
    <section><div class="col-h">${ICON.done}Completed recently<span class="c">${recent.length}</span></div>
      ${recent.slice(0, 8).map(x => `<div class="li"><span class="chk">${ICON.check}</span><span class="t" dir="auto">${esc(x.t)}<small>${esc(x.p)}</small></span></div>`).join('') || empty('Nothing yet.')}</section>
    <section><div class="col-h">${ICON.inbox}Requests by department<span class="c">${openR.length + doneR.length}</span></div>
      ${D.map(x => `<button class="li" data-dept="${esc(x.d)}"><span class="t">${esc(x.d)}</span><span class="dbar" style="width:${Math.max(24, Math.round((x.open + x.done) / maxD * 120))}px"><i class="o" style="width:${x.open / (x.open + x.done) * 100}%"></i><i class="d" style="width:${x.done / (x.open + x.done) * 100}%"></i></span><span class="n2">${x.open} open · ${x.done} done</span></button>`).join('') || empty('No requests.')}
      ${D.length ? '<div class="legend"><span><i style="background:var(--plum)"></i>Open</span><span><i style="background:var(--rose-2)"></i>Done</span></div>' : ''}</section>
  </div>
  ${nextUp.length ? `<section class="sec"><div class="sec-h"><div><h2>Coming next</h2><p>Planned projects that haven’t started yet.</p></div></div>
    <div class="nlist">${nextUp.map(p => `<div class="nitem"><h3 dir="auto">${esc(p.name)}</h3><p dir="auto">${esc(p.summary || '')}</p></div>`).join('')}</div></section>` : ''}`;
}

function vProjects() {
  const P = S.B.projects.filter(p => pMatch(p) && (S.pst === 'all' || p.status === S.pst) && (S.area === 'all' || p.area === S.area));
  const order = { in_progress: 0, up_next: 1, paused: 2, done: 3 };
  P.sort((a, b) => order[a.status] - order[b.status]);
  const chip = (k, v, label, cur) => `<button data-${k}="${esc(v)}" class="${cur === v ? 'on' : ''}">${esc(label)}</button>`;
  const blk = (cls, icon, title, items, emptyText) => `<div class="blk ${cls}"><h4>${icon}${title}</h4>${items.length ? `<ul>${items.map(x => `<li dir="auto">${esc(x)}</li>`).join('')}</ul>` : `<div class="none">${emptyText}</div>`}</div>`;
  return `
  <section class="ph"><div><span class="eyebrow">Projects</span><h1>Every project, at a glance</h1><p>What each project is for, what the team is doing now and what comes next.</p></div><div class="art">${ART.projects()}</div></section>
  <div class="filters"><div class="seg">${chip('pst', 'all', 'All', S.pst)}${Object.entries(PSTATUS).filter(([k]) => S.B.projects.some(p => p.status === k)).map(([k, v]) => chip('pst', k, v, S.pst)).join('')}</div>
  <div class="seg">${chip('area', 'all', 'All areas', S.area)}${areas().map(a => chip('area', a, a, S.area)).join('')}</div></div>
  ${P.map(p => `<article class="prow">
      <div class="pinfo"><div class="p-top"><h3 dir="auto">${esc(p.name)}</h3>${status(p.status)}</div>${p.area ? `<div class="p-area" style="margin-top:6px">${esc(p.area)}</div>` : ''}<p class="p-sum" style="margin-top:10px" dir="auto">${esc(p.summary || '')}</p><div style="margin-top:12px">${meta(p)}</div></div>
      <div>${blk('now', ICON.now, 'Working on now', p.now, 'Nothing in progress')}</div>
      <div>${blk('next', ICON.next, 'Coming next', p.next, 'Nothing planned yet')}${p.done.length ? blk('done', ICON.done, 'Completed recently', p.done, '') : ''}</div>
    </article>`).join('') || empty('No projects match.')}`;
}

function steps(st) {
  if (st === 'on_hold') return `<div class="hold">On hold</div>`;
  const at = RSTEPS.findIndex(s => s[0] === st);
  return `<div class="steps${st === 'done' ? ' is-done' : ''}" aria-label="${esc(RSTATUS[st])}">${RSTEPS.map(([k, label], i) => `<div class="st${i < at ? ' past' : ''}${i === at ? ' cur' : ''}"><i></i><span>${label}</span></div>`).join('')}</div>`;
}
function vRequests() {
  const all = S.B.requests.filter(rMatch);
  const inDept = all.filter(r => S.dept === 'all' || r.department === S.dept);
  const R = inDept.filter(r => S.rst === 'all' || (S.rst === 'open' ? r.status !== 'done' : r.status === 'done'));
  const chip = (k, v, label, cur) => `<button data-${k}="${esc(v)}" class="${cur === v ? 'on' : ''}">${label}</button>`;
  const row = r => {
    const when = r.status === 'done' ? (r.closed ? `Done ${fmtD(r.closed)}` : 'Done') : r.expected ? `Expected ${fmtD(r.expected)}` : '';
    return `<article class="rrow">
      <div><div class="rr-t" dir="auto">${esc(r.title)}</div><div class="rr-m"><span>${esc(r.type || 'Request')}</span>${r.received ? `<span>Received ${esc(fmtD(r.received))}</span>` : ''}${when ? `<span class="${r.status === 'done' ? 'ok' : ''}">${esc(when)}</span>` : ''}<span class="mobile-dept">${esc(r.department)}</span></div></div>
      <div class="rr-d">${esc(r.department)}</div>
      ${steps(r.status)}
    </article>`;
  };
  return `
  <section class="ph"><div><span class="eyebrow">Requests</span><h1>Where your request stands</h1><p>Requests sent to the product team through the Jira forms, from received to done.</p></div><div class="art">${ART.requests()}</div></section>
  <div class="filters"><div class="seg">${chip('dept', 'all', `All departments<span class="c">${all.length}</span>`, S.dept)}${depts().map(d => chip('dept', d, `${esc(d)}<span class="c">${all.filter(r => r.department === d).length}</span>`, S.dept)).join('')}</div>
  <div class="seg">${chip('rst', 'open', `Open<span class="c">${inDept.filter(r => r.status !== 'done').length}</span>`, S.rst)}${chip('rst', 'done', `Done<span class="c">${inDept.filter(r => r.status === 'done').length}</span>`, S.rst)}${chip('rst', 'all', 'All', S.rst)}</div></div>
  ${R.length ? `<div class="rhead"><span>Request</span><span class="hd">Department</span><span>Progress</span></div>${R.map(row).join('')}` : empty('No requests here.')}`;
}

/* ---------- events ---------- */
document.addEventListener('click', e => {
  const t = e.target.closest('[data-pst],[data-area],[data-dept],[data-rst]');
  if (!t) return;
  if (t.dataset.pst) S.pst = t.dataset.pst;
  if (t.dataset.area) S.area = t.dataset.area;
  if (t.dataset.rst) S.rst = t.dataset.rst;
  if (t.dataset.dept) { S.dept = t.dataset.dept; if (route() !== 'requests') { location.hash = 'requests'; return; } }
  renderMain();
});
window.addEventListener('hashchange', () => { S.anim = true; renderMain(); window.scrollTo(0, 0); });

/* ---------- start ---------- */
async function start() {
  let txt;
  try { const r = await fetch('data/board.enc.json', { cache: 'no-store' }); if (!r.ok) throw 0; txt = await r.text(); }
  catch (e) { return lockScreen('The first update hasn’t been published yet.'); }
  const open = async pass => { prepare(await decJSON(txt, pass)); shell(); };
  const saved = store.get();
  if (saved) { try { await open(saved); return; } catch (e) { store.clear(); } }
  lockScreen('', open);
}
function lockScreen(msg, open) {
  app().innerHTML = `<div class="lock">
    <div class="lock-art">${ART.lock()}</div>
    <div class="lock-side fade">
      <span class="brand">${MARK}Roadmap</span>
      <h1>Product updates for every department</h1>
      ${open ? `<p>See what the product team is working on and where your requests stand. Enter the team passphrase to continue.</p>
      <form id="lockform"><label class="fld" for="pp">Passphrase</label><input id="pp" type="password" name="p" autocomplete="current-password" required autofocus>
        <label class="toggle"><input type="checkbox" name="keep">Remember on this device</label>
        <button class="btn" type="submit"><span>Open</span>${ICON.arrow}</button><p class="err" id="lockerr"></p></form>` : `<p>${esc(msg)}</p>`}
    </div></div>`;
  if (!open) return;
  const f = document.getElementById('lockform');
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const pass = f.p.value, btn = f.querySelector('.btn'), label = btn.querySelector('span'), err = document.getElementById('lockerr');
    btn.disabled = true; label.textContent = 'Opening…'; err.textContent = '';
    try { await open(pass); store.set(pass, f.keep.checked); S.anim = true; }
    catch (x) { btn.disabled = false; label.textContent = 'Open'; err.textContent = 'That passphrase didn’t open it.'; f.p.select(); }
  });
}
start();
