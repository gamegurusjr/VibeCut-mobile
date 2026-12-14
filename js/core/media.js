/* VibeCut - media import, persistence, synthesized sounds, recording */
const DB = {
  db: null,
  open() {
    return new Promise((res, rej) => {
      const r = indexedDB.open('vibecut', 1);
      r.onupgradeneeded = () => { const d = r.result; ['media', 'projects', 'fonts'].forEach(n => d.createObjectStore(n, { keyPath: 'id' })); };
      r.onsuccess = () => { this.db = r.result; res(); };
      r.onerror = () => rej(r.error);
    });
  },
  req(store, mode, fn) {
    return new Promise((res, rej) => {
      if (!this.db) return res(null);
      const tx = this.db.transaction(store, mode), os = tx.objectStore(store), r = fn(os);
      tx.oncomplete = () => res(r && r.result); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error);
    });
  },
  put(s, v) { return this.req(s, 'readwrite', o => o.put(v)).catch(e => console.warn('idb put', e)); },
  get(s, k) { return this.req(s, 'readonly', o => o.get(k)); },
  del(s, k) { return this.req(s, 'readwrite', o => o.delete(k)); },
  all(s) { return this.req(s, 'readonly', o => o.getAll()); },
};

const Media = {
  kindOf(f) {
    const t = f.type || '', n = f.name.toLowerCase();
    if (t.startsWith('video/') || /\.(mp4|mov|webm|mkv|m4v|avi|ogv)$/.test(n)) return 'video';
    if (t.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|aac|flac|opus)$/.test(n)) return 'audio';
    if (t.startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp|svg|avif)$/.test(n)) return 'image';
    return null;
  },

  async importFiles(files) {
    const out = [];
    for (const f of files) {
      const n = f.name.toLowerCase();
      if (/\.(srt|vtt)$/.test(n)) { const txt = await f.text(); window.App && App.importSubtitles(txt); continue; }
      if (/\.(ttf|otf|woff2?)$/.test(n)) { await Fonts.addFile(f); continue; }
      if (/\.vibecut$|\.json$/.test(n)) { window.App && App.importProjectFile(f); continue; }
      const kind = this.kindOf(f);
      if (!kind) { toast('Unsupported file: ' + f.name); continue; }
      try { out.push(await this.add(f, kind, f.name)); } catch (e) { console.error(e); toast('Could not read ' + f.name); }
    }
    return out;
  },

  async add(blob, kind, name, extra = {}) {
    const id = extra.id || uid('m');
    const m = { id, name, kind, size: blob.size, dur: 0, w: 0, h: 0, thumbs: [], blob, url: URL.createObjectURL(blob), ...extra.meta };
    S.media[id] = m;
    await this.probe(m, extra.knownDur);
    Bus.emit('media');
    DB.put('media', { id, blob, name, kind });
    this.background(m);
    S.dirty = true;
    return m;
  },

  probe(m, knownDur) {
    return new Promise((res, rej) => {
      if (m.kind === 'image') {
        const i = new Image(); i.onload = () => { m.w = i.naturalWidth || 1080; m.h = i.naturalHeight || 1080; m.img = i; m.thumbs = [this.thumbOf(i, m.w, m.h)]; res(); };
        i.onerror = () => rej(new Error('image')); i.src = m.url; return;
      }
      const v = document.createElement(m.kind === 'video' ? 'video' : 'audio'); v.preload = 'metadata'; v.muted = true;
      const done = () => {
        m.dur = isFinite(v.duration) && v.duration > 0 ? v.duration : (knownDur || 0);
        if (m.kind === 'video') { m.w = v.videoWidth; m.h = v.videoHeight; }
        res();
      };
      v.onloadedmetadata = () => {
        if (v.duration === Infinity || isNaN(v.duration)) {
          v.currentTime = 1e7; v.ontimeupdate = () => { v.ontimeupdate = null; v.currentTime = 0; done(); };
          setTimeout(() => { if (!m.dur) done(); }, 2500);
        } else done();
      };
      v.onerror = () => rej(new Error('media'));
      v.src = m.url;
    });
  },

  thumbOf(src, sw, sh, h = 90) {
    const w = Math.max(16, Math.round(h * sw / sh)), c = document.createElement('canvas'); c.width = w; c.height = h;
    c.getContext('2d').drawImage(src, 0, 0, w, h); return c.toDataURL('image/jpeg', 0.6);
  },

  async background(m) {
    if (m.kind === 'video') await this.makeThumbs(m);
    if (m.kind !== 'image') await this.makeWave(m);
    Bus.emit('media'); Bus.emit('wave');
  },

  makeThumbs(m) {
    return new Promise(res => {
      const v = document.createElement('video'); v.muted = true; v.preload = 'auto'; v.src = m.url;
      const n = clamp(Math.ceil(m.dur / 2), 3, 36), out = []; let i = 0;
      const next = () => {
        if (i >= n) { m.thumbs = out; v.removeAttribute('src'); v.load(); return res(); }
        v.currentTime = Math.min(m.dur - 0.05, (i + .5) * m.dur / n);
      };
      v.onseeked = () => { try { out.push(this.thumbOf(v, v.videoWidth, v.videoHeight)); if (i === 0) { m.thumbs = [out[0]]; Bus.emit('media'); } } catch (_) { } i++; next(); };
      v.onerror = () => res(); v.onloadeddata = () => next();
      setTimeout(res, 60000);
    });
  },

  async makeWave(m) {
    if (m.buffer || !m.blob || m.blob.size > 300e6) return;
    try {
      const ab = await m.blob.arrayBuffer();
      const ac = Engine.ac();
      const buf = await ac.decodeAudioData(ab);
      m.buffer = buf; m.peaks = this.peaksOf(buf);
      if (!m.dur) m.dur = buf.duration;
    } catch (e) { m.noAudio = true; }
  },
  peaksOf(buf, pps = 200) {
    const n = Math.max(1, Math.ceil(buf.duration * pps)), p = new Float32Array(n), ch = buf.numberOfChannels, step = buf.length / n;
    const data = []; for (let c = 0; c < ch; c++) data.push(buf.getChannelData(c));
    for (let i = 0; i < n; i++) {
      let mx = 0; const a = Math.floor(i * step), b = Math.min(buf.length, Math.floor((i + 1) * step)), skip = Math.max(1, Math.floor((b - a) / 24));
      for (let c = 0; c < ch; c++) for (let j = a; j < b; j += skip) { const v = Math.abs(data[c][j]); if (v > mx) mx = v; }
      p[i] = mx;
    }
    return p;
  },

  meta() { return Object.values(S.media).map(m => ({ id: m.id, name: m.name, kind: m.kind, dur: m.dur, w: m.w, h: m.h, size: m.size, thumbs: m.thumbs, noAudio: m.noAudio })); },

  async restore(metaList, getBlob) {
    S.media = {};
    getBlob = getBlob || (async (id) => { const r = await DB.get('media', id); return r && r.blob; });
    for (const mm of metaList || []) {
      const blob = await getBlob(mm.id);
      const m = { ...mm, thumbs: mm.thumbs || [] };
      if (blob) { m.blob = blob; m.url = URL.createObjectURL(blob); m.size = blob.size; }
      else m.missing = true;
      S.media[m.id] = m;
    }
    Bus.emit('media');
    for (const m of Object.values(S.media)) if (m.blob) { if (m.kind === 'video' && (!m.thumbs || m.thumbs.length < 2)) this.makeThumbs(m).then(() => Bus.emit('media')); if (m.kind !== 'image') this.makeWave(m).then(() => Bus.emit('wave')); if (m.kind === 'image') imgPreload(m); }
  },

  remove(id) {
    const m = S.media[id]; if (!m) return;
    const used = S.project.clips.some(c => c.mediaId === id);
    if (used && !confirm('This media is used on the timeline. Remove it and its clips?')) return;
    H.rec('rmmedia');
    S.project.clips = S.project.clips.filter(c => c.mediaId !== id); S.sel = S.sel.filter(i => getClip(i));
    try { URL.revokeObjectURL(m.url); } catch (_) { }
    delete S.media[id]; DB.del('media', id); commit(); Bus.emit('media');
  },
};
function imgPreload(m) { const i = new Image(); i.onload = () => { m.img = i; Engine.renderSoon(); }; i.src = m.url; if (!m.thumbs.length) i.onload = () => { m.img = i; m.thumbs = [Media.thumbOf(i, i.naturalWidth, i.naturalHeight)]; Bus.emit('media'); Engine.renderSoon(); }; }

/* ---------- custom fonts ---------- */
const BASE_FONTS = ['Arial', 'Arial Black', 'Impact', 'Verdana', 'Tahoma', 'Trebuchet MS', 'Segoe UI', 'Georgia', 'Times New Roman', 'Palatino Linotype', 'Courier New', 'Consolas', 'Comic Sans MS', 'Brush Script MT', 'Lucida Console', 'Candara', 'Century Gothic', 'Franklin Gothic Medium', 'Gill Sans MT', 'Rockwell', 'Copperplate', 'Papyrus', 'Bahnschrift', 'Ink Free', 'Segoe Script', 'sans-serif', 'serif', 'monospace', 'cursive'];
const Fonts = {
  custom: [],
  async addFile(f, silent) {
    const name = f.name.replace(/\.[^.]+$/, '');
    try {
      const buf = await f.arrayBuffer(); const ff = new FontFace(name, buf); await ff.load(); document.fonts.add(ff);
      if (!this.custom.includes(name)) this.custom.push(name);
      if (!silent) { await DB.put('fonts', { id: name, buf }); toast('Font added: ' + name); }
      Bus.emit('fonts'); Engine.clearTextCache && Engine.clearTextCache(); Engine.renderSoon && Engine.renderSoon();
    } catch (e) { toast('Bad font file'); }
  },
  async restore() { const all = (await DB.all('fonts')) || []; for (const r of all) { try { const ff = new FontFace(r.id, r.buf); await ff.load(); document.fonts.add(ff); this.custom.push(r.id); } catch (_) { } } },
  all() { return [...this.custom, ...BASE_FONTS]; },
};

/* ---------- WAV ---------- */
function encodeWav(buf) {
  const ch = Math.min(2, buf.numberOfChannels), len = buf.length, sr = buf.sampleRate, bps = 2;
  const ab = new ArrayBuffer(44 + len * ch * bps), v = new DataView(ab);
  const ws = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  ws(0, 'RIFF'); v.setUint32(4, 36 + len * ch * bps, true); ws(8, 'WAVE'); ws(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * ch * bps, true); v.setUint16(32, ch * bps, true); v.setUint16(34, 16, true); ws(36, 'data'); v.setUint32(40, len * ch * bps, true);
  const d = []; for (let c = 0; c < ch; c++) d.push(buf.getChannelData(c));
  let o = 44; for (let i = 0; i < len; i++) for (let c = 0; c < ch; c++) { const s = clamp(d[c][i], -1, 1); v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true); o += 2; }
  return new Blob([ab], { type: 'audio/wav' });
}

/* ---------- synthesized sound effects & music ---------- */
const mtof = n => 440 * Math.pow(2, (n - 69) / 12);
function S_noise(o, dur) { const b = o.createBuffer(1, Math.ceil(o.sampleRate * dur), o.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = o.createBufferSource(); s.buffer = b; return s; }
function S_osc(o, type, f0, t0, dur, vol = .3, f1, attack = .005) {
  const os = o.createOscillator(), g = o.createGain(); os.type = type; os.frequency.setValueAtTime(f0, t0);
  if (f1) os.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
  g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + attack); g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
  os.connect(g); g.connect(o.destination); os.start(t0); os.stop(t0 + dur + .05); return g;
}
function S_filt(o, src, type, f0, f1, t0, dur, q = 1, vol = .5, env) {
  const f = o.createBiquadFilter(), g = o.createGain(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t0);
  if (f1) f.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
  g.gain.setValueAtTime(0, t0); (env || ((g, t0, dur, vol) => { g.gain.linearRampToValueAtTime(vol, t0 + dur * .3); g.gain.linearRampToValueAtTime(0, t0 + dur); }))(g.gain, t0, dur, vol);
  src.connect(f); f.connect(g); g.connect(o.destination); src.start(t0); src.stop(t0 + dur + .05);
}
const SFX = [
  { id: 'whoosh', name: 'Whoosh', icon: '💨', dur: 1.2, build: o => S_filt(o, S_noise(o, 1.2), 'bandpass', 300, 4000, 0, 1.1, 1.5, .8) },
  { id: 'swish', name: 'Swish', icon: '🌬️', dur: .6, build: o => S_filt(o, S_noise(o, .6), 'bandpass', 3500, 400, 0, .55, 2, .8) },
  { id: 'pop', name: 'Pop', icon: '🫧', dur: .25, build: o => { S_osc(o, 'sine', 700, 0, .12, .8, 160); S_filt(o, S_noise(o, .05), 'highpass', 2000, 0, 0, .04, 1, .3); } },
  { id: 'click', name: 'Click', icon: '🖱️', dur: .15, build: o => { S_osc(o, 'square', 1800, 0, .03, .3, 600); } },
  { id: 'ding', name: 'Ding', icon: '🔔', dur: 1.6, build: o => { S_osc(o, 'sine', 1318, 0, 1.5, .5); S_osc(o, 'sine', 2637, 0, .9, .15); S_osc(o, 'sine', 3951, 0, .5, .08); } },
  { id: 'notif', name: 'Notification', icon: '📳', dur: .8, build: o => { S_osc(o, 'sine', 880, 0, .25, .4); S_osc(o, 'sine', 1319, .12, .5, .4); } },
  { id: 'coin', name: 'Coin', icon: '🪙', dur: .6, build: o => { S_osc(o, 'square', 988, 0, .08, .2); S_osc(o, 'square', 1319, .08, .5, .2); } },
  { id: 'laser', name: 'Laser', icon: '🔫', dur: .5, build: o => { S_osc(o, 'sawtooth', 2400, 0, .4, .3, 120); } },
  { id: 'boom', name: 'Impact', icon: '💥', dur: 2.0, build: o => { S_osc(o, 'sine', 120, 0, 1.4, 1, 28); S_filt(o, S_noise(o, 1.5), 'lowpass', 2500, 80, 0, 1.4, 1, .9, (g, t0, d, v) => { g.linearRampToValueAtTime(v, t0 + .01); g.exponentialRampToValueAtTime(.001, t0 + d); }); } },
  { id: 'riser', name: 'Riser', icon: '📈', dur: 3.0, build: o => { S_filt(o, S_noise(o, 3), 'bandpass', 200, 7000, 0, 3, 3, .8, (g, t0, d, v) => { g.linearRampToValueAtTime(v, t0 + d * .95); g.linearRampToValueAtTime(0, t0 + d); }); S_osc(o, 'sawtooth', 80, 0, 3, .2, 800, 2.5); } },
  { id: 'drop', name: 'Bass Drop', icon: '📉', dur: 2.0, build: o => { S_osc(o, 'sine', 160, 0, 1.8, 1, 35); } },
  { id: 'error', name: 'Error', icon: '⛔', dur: .6, build: o => { S_osc(o, 'sawtooth', 160, 0, .25, .35); S_osc(o, 'sawtooth', 160, .3, .25, .35); } },
  { id: 'success', name: 'Success', icon: '✅', dur: 1.0, build: o => { [523, 659, 784, 1047].forEach((f, i) => S_osc(o, 'triangle', f, i * .1, .6, .3)); } },
  { id: 'shutter', name: 'Camera', icon: '📸', dur: .4, build: o => { S_filt(o, S_noise(o, .08), 'highpass', 1500, 0, 0, .06, 1, .6); S_filt(o, S_noise(o, .08), 'highpass', 800, 0, .1, .1, 1, .5); } },
  { id: 'heart', name: 'Heartbeat', icon: '❤️', dur: 1.4, build: o => { [0, .25, .9, 1.15].forEach(t => S_osc(o, 'sine', 70, t, .22, .9, 40)); } },
  { id: 'clap', name: 'Applause', icon: '👏', dur: 3.0, build: o => { for (let i = 0; i < 70; i++) { const t = Math.random() * 2.6; S_filt(o, S_noise(o, .07), 'bandpass', 1200 + Math.random() * 2000, 0, t, .06, 1, .25 + .3 * Math.sin(t / 2.6 * Math.PI)); } } },
  { id: 'type', name: 'Typing', icon: '⌨️', dur: 2.0, build: o => { for (let i = 0; i < 18; i++) S_osc(o, 'square', 900 + Math.random() * 400, i * .1 + Math.random() * .04, .03, .15, 300); } },
  { id: 'tape', name: 'Record Stop', icon: '💿', dur: 1.2, build: o => { S_osc(o, 'sawtooth', 600, 0, 1.1, .35, 30); } },
];
function drumHit(o, kind, t, vol = 1) {
  if (kind === 'k') { S_osc(o, 'sine', 150, t, .25, .9 * vol, 40); }
  else if (kind === 's') { S_filt(o, S_noise(o, .2), 'highpass', 1500, 0, t, .15, 1, .5 * vol, (g, t0, d, v) => { g.linearRampToValueAtTime(v, t0 + .005); g.exponentialRampToValueAtTime(.001, t0 + d); }); S_osc(o, 'triangle', 220, t, .1, .3 * vol, 140); }
  else { S_filt(o, S_noise(o, .06), 'highpass', 7000, 0, t, .05, 1, .18 * vol, (g, t0, d, v) => { g.linearRampToValueAtTime(v, t0 + .002); g.exponentialRampToValueAtTime(.001, t0 + d); }); }
}
function musicBed(o, { bpm, bars, chords, wave, bass, drums, lead, padVol = .09, swing = 0 }) {
  const beat = 60 / bpm, bar = beat * 4;
  for (let b = 0; b < bars; b++) {
    const ch = chords[b % chords.length], t0 = b * bar;
    ch.forEach(n => { const g = S_osc(o, wave, mtof(n), t0, bar * .98, padVol, null, .05); });
    if (bass) for (let i = 0; i < 4; i++) S_osc(o, 'sine', mtof(ch[0] - 24), t0 + i * beat, beat * .9, .35, null, .01);
    if (drums) for (let i = 0; i < 8; i++) { const t = t0 + i * beat / 2 + (i % 2 ? swing * beat : 0); if (drums === 'four') { if (i % 2 === 0) drumHit(o, 'k', t); if (i % 4 === 2) drumHit(o, 's', t); drumHit(o, 'h', t, i % 2 ? .6 : 1); } else { if (i === 0 || i === 5) drumHit(o, 'k', t); if (i === 4) drumHit(o, 's', t); if (i % 2 === 0) drumHit(o, 'h', t, .7); } }
    if (lead) for (let i = 0; i < 8; i++) { if (hash(b * 8 + i + lead) > .45) S_osc(o, lead % 2 ? 'square' : 'triangle', mtof(ch[(i * 7 + b) % ch.length] + 12), t0 + i * beat / 2, beat * .4, .09, null, .005); }
  }
}
const MUSIC = [
  { id: 'lofi', name: 'Lo-fi Chill', icon: '☕', dur: 32, build: o => musicBed(o, { bpm: 76, bars: 10, chords: [[57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 65], [52, 55, 59, 62]], wave: 'triangle', bass: true, drums: 'lofi', lead: 2, swing: .12 }) },
  { id: 'upbeat', name: 'Upbeat Pop', icon: '🎈', dur: 28, build: o => musicBed(o, { bpm: 124, bars: 14, chords: [[60, 64, 67], [67, 71, 74], [57, 60, 64], [65, 69, 72]], wave: 'sawtooth', bass: true, drums: 'four', lead: 3, padVol: .05 }) },
  { id: 'ambient', name: 'Ambient Drift', icon: '🌌', dur: 36, build: o => musicBed(o, { bpm: 48, bars: 7, chords: [[48, 55, 62, 67], [45, 52, 60, 64], [50, 57, 65, 69], [43, 50, 59, 62]], wave: 'sine', padVol: .14 }) },
  { id: 'chip', name: '8-bit Quest', icon: '👾', dur: 25, build: o => musicBed(o, { bpm: 140, bars: 12, chords: [[60, 64, 67], [58, 62, 65], [55, 59, 62], [57, 60, 64]], wave: 'square', bass: true, drums: 'four', lead: 5, padVol: .035 }) },
  { id: 'synth', name: 'Synthwave Night', icon: '🌆', dur: 30, build: o => musicBed(o, { bpm: 100, bars: 12, chords: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]], wave: 'sawtooth', bass: true, drums: 'four', lead: 4, padVol: .045 }) },
  { id: 'cine', name: 'Cinematic Tension', icon: '🎬', dur: 32, build: o => musicBed(o, { bpm: 60, bars: 8, chords: [[45, 52, 57, 60], [43, 50, 55, 59], [41, 48, 53, 57], [40, 47, 52, 56]], wave: 'sawtooth', padVol: .07, bass: true }) },
];
async function renderSynth(def) {
  const o = new OfflineAudioContext(2, Math.ceil(44100 * def.dur), 44100);
  const comp = o.createDynamicsCompressor(); comp.connect(o.destination);
  const proxy = new Proxy(o, { get(t, k) { if (k === 'destination') return comp; const v = t[k]; return typeof v === 'function' ? v.bind(t) : v; } });
  def.build(proxy);
  return await o.startRendering();
}
async function addSynthMedia(def, kind) {
  const buf = await renderSynth(def); const blob = encodeWav(buf);
  const m = await Media.add(blob, 'audio', def.name + (kind === 'music' ? '' : ' SFX') + '.wav', { meta: { generated: true } });
  return m;
}

/* ---------- generated backgrounds ---------- */
const BACKGROUNDS = [
  ['Black', ['#000', '#000']], ['White', ['#fff', '#fff']], ['Sunset', ['#ff512f', '#dd2476']], ['Ocean', ['#2193b0', '#6dd5ed']], ['Aurora', ['#00c9ff', '#92fe9d']],
  ['Grape', ['#7f00ff', '#e100ff']], ['Mint', ['#11998e', '#38ef7d']], ['Candy', ['#ff9a9e', '#fad0c4']], ['Midnight', ['#0f0c29', '#302b63']], ['Fire', ['#f12711', '#f5af19']],
  ['Steel', ['#232526', '#414345']], ['Peach', ['#ed4264', '#ffedbc']],
];
function makeBackground(name, cols, w = 1920, h = 1080) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, cols[0]); g.addColorStop(1, cols[1]); x.fillStyle = g; x.fillRect(0, 0, w, h);
  return new Promise(r => c.toBlob(b => r(b), 'image/png'));
}
async function addBackground(name, cols) { const b = await makeBackground(name, cols); return Media.add(b, 'image', name + ' BG.png', { meta: { generated: true } }); }

/* ---------- recording ---------- */
const Recorder = {
  async start(kind, opts = {}) {
    let stream;
    if (kind === 'screen') {
      stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      if (opts.mic) { try { const mic = await navigator.mediaDevices.getUserMedia({ audio: true }); mic.getAudioTracks().forEach(t => stream.addTrack(t)); } catch (_) { } }
    } else if (kind === 'cam') stream = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720 }, audio: true });
    else stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    const mime = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m));
    const amime = ['audio/webm;codecs=opus', 'audio/webm'].find(m => MediaRecorder.isTypeSupported(m));
    const rec = new MediaRecorder(stream, { mimeType: kind === 'mic' ? amime : mime });
    const chunks = []; rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    const t0 = performance.now();
    const ctl = {
      stream, rec, t0, captions: [], startTL: S.time,
      stop: () => new Promise(res => {
        rec.onstop = async () => {
          stream.getTracks().forEach(t => t.stop()); ctl.sr && ctl.sr.stop();
          const dur = (performance.now() - t0) / 1000;
          const blob = new Blob(chunks, { type: kind === 'mic' ? 'audio/webm' : 'video/webm' });
          const stamp = new Date().toLocaleTimeString().replace(/[: ]/g, '-');
          const nm = ({ cam: 'Camera', screen: 'Screen', mic: 'Voiceover' })[kind] + ' ' + stamp + '.webm';
          const m = await Media.add(blob, kind === 'mic' ? 'audio' : 'video', nm, { knownDur: dur });
          if (!m.dur) m.dur = dur; res({ media: m, ctl });
        };
        rec.stop();
      }),
    };
    if (kind === 'screen') stream.getVideoTracks()[0].addEventListener('ended', () => opts.onEnded && opts.onEnded());
    if (opts.live && (window.SpeechRecognition || window.webkitSpeechRecognition)) {
      try {
        const SR = window.SpeechRecognition || window.webkitSpeechRecognition, sr = new SR(); sr.continuous = true; sr.interimResults = false;
        let lastT = 0;
        sr.onresult = (e) => { for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) { const now = (performance.now() - t0) / 1000; ctl.captions.push({ start: lastT, end: now, text: e.results[i][0].transcript.trim() }); lastT = now; opts.onCaption && opts.onCaption(ctl.captions); } };
        sr.onend = () => { if (rec.state === 'recording') try { sr.start(); } catch (_) { } };
        sr.start(); ctl.sr = sr;
      } catch (_) { }
    }
    rec.start(500); return ctl;
  },
};
