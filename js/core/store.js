/* VibeCut - state, history, project model */
const S = {
  project: null,
  media: {},         // id -> {id,name,kind,dur,w,h,size,thumbs,blob,url,buffer,peaks}
  sel: [],
  time: 0,
  playing: false,
  zoom: 90,          // px per second on timeline
  snap: true,
  magnet: true,
  loop: false,
  clipboard: [],
  showGrid: false,
  showSafe: false,
  masterVol: 1,
  previewQuality: 1,
  dirty: false,
};

const RATIOS = [
  { id: '16:9', w: 1920, h: 1080, label: '16:9 - YouTube' },
  { id: '9:16', w: 1080, h: 1920, label: '9:16 - TikTok / Reels' },
  { id: '1:1', w: 1080, h: 1080, label: '1:1 - Square' },
  { id: '4:5', w: 1080, h: 1350, label: '4:5 - Instagram' },
  { id: '4:3', w: 1440, h: 1080, label: '4:3 - Classic' },
  { id: '3:4', w: 1080, h: 1440, label: '3:4 - Portrait' },
  { id: '21:9', w: 2520, h: 1080, label: '21:9 - Cinema' },
  { id: '2.35:1', w: 2538, h: 1080, label: '2.35:1 - Scope' },
];

function newProject(name = 'Untitled') {
  return {
    id: uid('proj'), name, w: 1920, h: 1080, fps: 30, bg: '#000000', bgBlur: false,
    tracks: [{ id: uid('t'), kind: 'video', name: 'Main' }, { id: uid('t'), kind: 'audio', name: 'Audio' }],
    clips: [], markers: [],
  };
}

function defaultText() {
  return {
    content: 'Your text here', font: 'Arial', size: 96, color: '#ffffff', color2: '#ff3d81', grad: false,
    bold: true, italic: false, underline: false, upper: false, align: 'center', spacing: 0, lineH: 1.15, wrap: 0.8,
    stroke: { on: false, color: '#000000', w: 6 },
    shadow: { on: true, color: '#000000', blur: 12, x: 0, y: 4, a: 0.6 },
    bg: { on: false, color: '#000000', a: 0.6, pad: 24, radius: 16 },
  };
}

function newClip(type, props = {}) {
  const c = {
    id: uid('c'), type, track: null, name: '', start: 0, dur: 3, in: 0, speed: 1, mediaId: null,
    volume: 1, fadeIn: 0, fadeOut: 0, muted: false,
    x: 0, y: 0, scale: 1, rot: 0, opacity: 1, flipX: false, flipY: false, kf: {},
    crop: { l: 0, t: 0, r: 0, b: 0 }, radius: 0,
    mask: { shape: 'none', size: 0.8, invert: false },
    blend: 'source-over',
    filter: { preset: 'none', amt: 100, brightness: 0, contrast: 0, saturate: 0, hue: 0, blur: 0, sepia: 0, gray: 0, temp: 0 },
    fx: [],
    chroma: { on: false, color: '#00ff00', tol: 0.38, soft: 0.12 },
    shadow: { on: false, color: '#000000', blur: 24, x: 0, y: 12, a: 0.5 },
    border: { on: false, color: '#ffffff', w: 8 },
    animIn: { type: 'none', dur: 0.6 }, animOut: { type: 'none', dur: 0.6 }, animLoop: { type: 'none', speed: 1 },
    transition: { type: 'none', dur: 0.6 },
  };
  if (type === 'text') c.text = defaultText();
  if (type === 'sticker') c.sticker = { kind: 'emoji', value: 'ðŸ˜€', color: '#ffd400', stroke: '#ffffff', sw: 0 };
  return Object.assign(c, props);
}

/* ---------- accessors ---------- */
const P = () => S.project;
const getClip = (id) => S.project.clips.find(c => c.id === id);
const getTrack = (id) => S.project.tracks.find(t => t.id === id);
const clipsOf = (tid) => S.project.clips.filter(c => c.track === tid).sort((a, b) => a.start - b.start);
const clipEnd = (c) => c.start + c.dur;
const selClips = () => S.sel.map(getClip).filter(Boolean);
function projectDur() { let d = 0; for (const c of S.project.clips) d = Math.max(d, c.start + c.dur); return d; }
function mainTrack() { const v = S.project.tracks.filter(t => t.kind === 'video'); return v[v.length - 1]; }
function trackIndex(id) { return S.project.tracks.findIndex(t => t.id === id); }
function mediaOf(c) { return c.mediaId ? S.media[c.mediaId] : null; }
function mediaDur(c) { const m = mediaOf(c); return m && m.dur ? m.dur : Infinity; }
function isVisual(c) { return c.type !== 'audio'; }
function hasAudio(c) { return c.type === 'audio' || (c.type === 'video' && !c.muted); }
function sourceSpan(c) { return c.dur * c.speed; }

/* ---------- history ---------- */
const H = {
  undoS: [], redoS: [], lastKey: null, lastT: 0,
  snap() { return JSON.stringify(S.project); },
  rec(key) {
    const now = performance.now();
    if (key && key === this.lastKey && now - this.lastT < 900) { this.lastT = now; return; }
    this.undoS.push(this.snap()); if (this.undoS.length > 150) this.undoS.shift();
    this.redoS = []; this.lastKey = key || null; this.lastT = now;
  },
  undo() {
    if (!this.undoS.length) return toast('Nothing to undo');
    this.redoS.push(this.snap()); S.project = JSON.parse(this.undoS.pop()); this.after();
  },
  redo() {
    if (!this.redoS.length) return toast('Nothing to redo');
    this.undoS.push(this.snap()); S.project = JSON.parse(this.redoS.pop()); this.after();
  },
  after() { this.lastKey = null; S.sel = S.sel.filter(id => getClip(id)); Bus.emit('project'); },
  reset() { this.undoS = []; this.redoS = []; this.lastKey = null; },
};

/* commit: structural change finished */
function commit() {
  const P = S.project;
  // remove empty non-main video tracks and extra empty audio tracks
  const main = mainTrack();
  const audio = P.tracks.filter(t => t.kind === 'audio');
  P.tracks = P.tracks.filter(t => {
    if (P.clips.some(c => c.track === t.id)) return true;
    if (t.kind === 'video') return t === main;
    return t === audio[0];
  });
  if (!P.tracks.some(t => t.kind === 'video')) P.tracks.unshift({ id: uid('t'), kind: 'video', name: 'Main' });
  if (!P.tracks.some(t => t.kind === 'audio')) P.tracks.push({ id: uid('t'), kind: 'audio', name: 'Audio' });
  if (S.magnet) compactMain();
  S.dirty = true;
  Bus.emit('project');
}
function edit(key, fn) { H.rec(key); fn(); commit(); }

/* light change: values changed, no structure change */
function touch(key) { if (key !== false) H.rec(key || 'touch'); S.dirty = true; Bus.emit('edit'); }

function compactMain() {
  const m = mainTrack(); if (!m) return;
  let t = 0;
  clipsOf(m.id).forEach(c => { c.start = t; t += c.dur; });
}

function addTrack(kind, index) {
  const P = S.project;
  const t = { id: uid('t'), kind, name: kind === 'video' ? 'Overlay' : 'Audio' };
  if (index == null) { if (kind === 'audio') P.tracks.push(t); else P.tracks.unshift(t); }
  else P.tracks.splice(index, 0, t);
  return t;
}

function overlaps(tid, start, dur, ignore = []) {
  const e = start + dur;
  return S.project.clips.some(c => c.track === tid && !ignore.includes(c.id) && c.start < e - 1e-4 && c.start + c.dur > start + 1e-4);
}

/* choose a track for clip: prefer given, else any free, else create */
function placeClip(clip, prefTrack) {
  const P = S.project;
  const kind = clip.type === 'audio' ? 'audio' : 'video';
  const cands = [];
  const pref = prefTrack && getTrack(prefTrack);
  if (pref && pref.kind === kind) cands.push(pref);
  const same = P.tracks.filter(t => t.kind === kind);
  if (kind === 'video') { cands.push(...same.slice().reverse().filter(t => !cands.includes(t))); }
  else cands.push(...same.filter(t => !cands.includes(t)));
  let tr = (pref && S.magnet && kind === 'video' && pref.id === mainTrack().id && !pref.locked) ? pref : cands.find(t => !t.locked && !t.hidden && !overlaps(t.id, clip.start, clip.dur, [clip.id]));
  if (!tr) tr = addTrack(kind);
  if (tr.hidden) tr.hidden = false;
  clip.track = tr.id;
  if (!P.clips.includes(clip)) P.clips.push(clip);
  return clip;
}

/* append clip to the end of main track / audio track at playhead */
function addMediaClip(mediaId, opts = {}) {
  const m = S.media[mediaId]; if (!m) return null;
  const type = m.kind === 'audio' ? 'audio' : m.kind === 'image' ? 'image' : 'video';
  const dur = type === 'image' ? 4 : (m.dur || 5);
  const c = newClip(type, { mediaId, name: m.name, dur, in: 0 });
  H.rec('add');
  if (type === 'audio') {
    c.start = opts.start ?? S.time;
    placeClip(c, opts.track);
  } else {
    const main = mainTrack();
    if (opts.start != null) { c.start = opts.start; placeClip(c, opts.track); }
    else if (S.magnet || !opts.atPlayhead) {
      const cl = clipsOf(main.id); c.start = cl.length ? clipEnd(cl[cl.length - 1]) : 0; placeClip(c, main.id);
    } else { c.start = S.time; placeClip(c, main.id); }
  }
  commit(); select([c.id]);
  return c;
}

function addOverlayClip(clip, opts = {}) {
  clip.start = opts.start ?? S.time;
  H.rec('add');
  // new overlays always land on the TOP track (so they are never hidden behind another overlay).
  // Reuse the top track only if it is a free, visible, unlocked overlay track; otherwise make a new one.
  const top = P().tracks[0], main = mainTrack();
  let tr = (top && top.kind === 'video' && top.id !== main.id && !top.locked && !top.hidden && !overlaps(top.id, clip.start, clip.dur)) ? top : null;
  if (!tr) tr = addTrack('video', 0);
  clip.track = tr.id; P().clips.push(clip);
  commit(); select([clip.id]);
  return clip;
}

function splitClip(c, t) {
  if (t <= c.start + 0.05 || t >= clipEnd(c) - 0.05) return null;
  const d1 = t - c.start;
  const n = clone(c); n.id = uid('c');
  n.start = t; n.dur = c.dur - d1; n.in = c.in + d1 * c.speed;
  n.transition = { type: 'none', dur: 0.6 }; n.animIn = { type: 'none', dur: 0.6 };
  n.kf = shiftKf(c.kf, d1); c.kf = truncKf(c.kf, d1);
  c.dur = d1; c.fadeOut = 0; c.animOut = { type: 'none', dur: 0.6 }; n.fadeIn = 0;
  S.project.clips.push(n);
  return n;
}
function shiftKf(kf, d) { const o = {}; for (const k in kf) o[k] = kf[k].map(p => ({ ...p, t: p.t - d })).filter(p => p.t >= -1e-6 || false).map(p => ({ ...p, t: Math.max(0, p.t) })); return o; }
function truncKf(kf, d) { const o = {}; for (const k in kf) o[k] = kf[k].filter(p => p.t <= d + 1e-6); return o; }

function removeClips(ids, ripple) {
  const P = S.project;
  if (ripple) {
    ids.map(getClip).filter(Boolean).sort((a, b) => b.start - a.start).forEach(c => {
      P.clips.forEach(o => { if (o.track === c.track && o.id !== c.id && o.start >= clipEnd(c) - 1e-4 && !ids.includes(o.id)) o.start -= c.dur; });
    });
  }
  P.clips = P.clips.filter(c => !ids.includes(c.id));
  S.sel = S.sel.filter(id => !ids.includes(id));
}

function select(ids, add) {
  ids = Array.isArray(ids) ? ids : (ids ? [ids] : []);
  S.sel = add ? Array.from(new Set([...S.sel, ...ids])) : ids;
  Bus.emit('select');
}

function frameStep() { return 1 / (S.project.fps || 30); }

/* keyframes */
const KF_PROPS = ['x', 'y', 'scale', 'rot', 'opacity'];
function kfValue(clip, prop, lt) {
  const arr = clip.kf && clip.kf[prop];
  if (!arr || !arr.length) return clip[prop];
  if (lt <= arr[0].t) return arr[0].v;
  const last = arr[arr.length - 1];
  if (lt >= last.t) return last.v;
  for (let i = 0; i < arr.length - 1; i++) {
    const a = arr[i], b = arr[i + 1];
    if (lt >= a.t && lt <= b.t) {
      const k = (lt - a.t) / (b.t - a.t || 1);
      return lerp(a.v, b.v, (Ease[a.e] || Ease.linear)(k));
    }
  }
  return clip[prop];
}
function setKf(clip, prop, lt, v, ease) {
  lt = Math.round(lt * 1000) / 1000;
  const arr = clip.kf[prop] = clip.kf[prop] || [];
  const ex = arr.find(k => Math.abs(k.t - lt) < 0.02);
  if (ex) { ex.v = v; if (ease) ex.e = ease; }
  else { arr.push({ t: lt, v, e: ease || 'inOut' }); arr.sort((a, b) => a.t - b.t); }
}
function hasKfAt(clip, prop, lt) { const a = clip.kf && clip.kf[prop]; return !!(a && a.find(k => Math.abs(k.t - lt) < 0.02)); }

function setProp(c, prop, v) { const lt = S.time - c.start; if (c.kf[prop] && c.kf[prop].length) setKf(c, prop, lt, v); else c[prop] = v; }
function getProp(c, prop) { return kfValue(c, prop, S.time - c.start); }
