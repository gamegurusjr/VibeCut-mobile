/* VibeCut - utilities */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  if (props) {
    for (const k in props) {
      const v = props[k];
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
      else if (k === 'html') e.innerHTML = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'dataset') Object.assign(e.dataset, v);
      else if (k in e && k !== 'list') { try { e[k] = v; } catch (_) { e.setAttribute(k, v); } }
      else e.setAttribute(k, v === true ? '' : v);
    }
  }
  const add = (k) => {
    if (k == null || k === false) return;
    if (Array.isArray(k)) return k.forEach(add);
    e.append(k.nodeType ? k : document.createTextNode(String(k)));
  };
  kids.forEach(add);
  return e;
}

let _uid = 0;
const uid = (p = 'id') => p + '_' + Date.now().toString(36) + (_uid++).toString(36) + Math.floor(Math.random() * 1e4).toString(36);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a || 1e-9), 0, 1); return t * t * (3 - 2 * t); };
const rad = (d) => d * Math.PI / 180;
const clone = (o) => JSON.parse(JSON.stringify(o));
const pad2 = (n) => String(Math.floor(n)).padStart(2, '0');

function fmtTC(t, fps = 30) {
  t = Math.max(0, t);
  const hh = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = Math.floor(t % 60), f = Math.floor((t % 1) * fps);
  return pad2(hh) + ':' + pad2(m) + ':' + pad2(s) + ':' + pad2(f);
}
function fmtDur(t) {
  t = Math.max(0, t);
  const m = Math.floor(t / 60), s = t % 60;
  return pad2(m) + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
}
function fmtBytes(b) {
  if (b < 1024) return b + ' B';
  if (b < 1048576) return (b / 1024).toFixed(1) + ' KB';
  if (b < 1073741824) return (b / 1048576).toFixed(1) + ' MB';
  return (b / 1073741824).toFixed(2) + ' GB';
}
function hexToRgb(hex) {
  hex = (hex || '#000').replace('#', '');
  if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
  const n = parseInt(hex, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

// seeded random
function hash(n) { n = Math.sin(n * 127.1 + 311.7) * 43758.5453; return n - Math.floor(n); }

const Ease = {
  linear: t => t,
  in: t => t * t * t,
  out: t => 1 - Math.pow(1 - t, 3),
  inOut: t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2,
  back: t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
  elastic: t => t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - .75) * (2 * Math.PI) / 3) + 1,
  bounce: t => { const n1 = 7.5625, d1 = 2.75; if (t < 1 / d1) return n1 * t * t; if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + .75; if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + .9375; return n1 * (t -= 2.625 / d1) * t + .984375; },
  hold: t => t >= 1 ? 1 : 0,
};

function toast(msg, ms = 2600) {
  let box = $('#toasts');
  if (!box) { box = h('div', { id: 'toasts' }); document.body.append(box); }
  const t = h('div', { class: 'toast' }, msg);
  box.append(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, ms);
}

function download(blob, name) {
  const a = h('a', { href: URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}

function modal(title, body, buttons = [], opts = {}) {
  const close = () => { ov.remove(); opts.onClose && opts.onClose(); };
  const ov = h('div', { class: 'modal-ov', onmousedown: e => { if (e.target === ov && !opts.sticky) close(); } },
    h('div', { class: 'modal' + (opts.wide ? ' wide' : '') },
      h('div', { class: 'modal-h' }, h('span', null, title), h('button', { class: 'ibtn', onclick: close }, icon('close'))),
      h('div', { class: 'modal-b' }, body),
      buttons.length ? h('div', { class: 'modal-f' }, buttons.map(b => h('button', { class: 'btn ' + (b.primary ? 'primary' : ''), onclick: () => { if (b.onclick && b.onclick(close) === false) return; if (!b.keep) close(); } }, b.label))) : null));
  document.body.append(ov);
  return { close, el: ov };
}

function ctxMenu(x, y, items) {
  $$('.ctxmenu').forEach(m => m.remove());
  const m = h('div', { class: 'ctxmenu' });
  items.forEach(it => {
    if (it === '-') return m.append(h('div', { class: 'sep' }));
    m.append(h('div', { class: 'mi' + (it.disabled ? ' dis' : ''), onclick: () => { m.remove(); !it.disabled && it.fn && it.fn(); } },
      h('span', null, it.label), it.key ? h('em', null, it.key) : null));
  });
  document.body.append(m);
  const r = m.getBoundingClientRect();
  m.style.left = Math.min(x, innerWidth - r.width - 6) + 'px';
  m.style.top = Math.min(y, innerHeight - r.height - 6) + 'px';
  const off = (e) => { if (!m.contains(e.target)) { m.remove(); removeEventListener('mousedown', off, true); } };
  setTimeout(() => addEventListener('mousedown', off, true), 0);
}

const Bus = {
  m: {},
  on(e, f) { (this.m[e] = this.m[e] || []).push(f); },
  emit(e, d) { (this.m[e] || []).forEach(f => { try { f(d); } catch (err) { console.error('[bus ' + e + ']', err); } }); },
};

function dragPointer(e, onMove, onUp) {
  const mv = (ev) => onMove(ev);
  const up = (ev) => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); onUp && onUp(ev); };
  addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
}

function icon(name, cls) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('class', 'ic' + (cls ? ' ' + cls : ''));
  const u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); u.setAttribute('href', '#i-' + name); s.append(u); return s;
}
function paintRange(r) { const mn = +r.min || 0, mx = +r.max || 100; r.style.setProperty('--p', (((+r.value - mn) / (mx - mn || 1)) * 100) + '%'); }
