/* VibeCut - editing actions */
const TEXT_PRESETS = [
  { name: 'Classic', o: {} },
  { name: 'Big Title', o: { size: 150, upper: true, stroke: { on: true, color: '#000000', w: 8 }, spacing: 4 } },
  { name: 'Subtitle', y: 0.36, o: { size: 58, bold: false, shadow: { on: false }, bg: { on: true, color: '#000000', a: .6, pad: 20, radius: 14 } } },
  { name: 'Neon', o: { size: 120, color: '#ffffff', shadow: { on: true, color: '#00e5ff', blur: 40, x: 0, y: 0, a: 1 }, stroke: { on: true, color: '#00e5ff', w: 2 } } },
  { name: 'Comic', o: { font: 'Comic Sans MS', size: 110, color: '#ffe600', stroke: { on: true, color: '#000000', w: 9 } } },
  { name: 'Retro Sunset', o: { font: 'Impact', size: 140, grad: true, color: '#ffd400', color2: '#ff0099', stroke: { on: true, color: '#ffffff', w: 4 }, upper: true } },
  { name: 'Typewriter', o: { font: 'Courier New', size: 80, bold: false, shadow: { on: false }, bg: { on: true, color: '#000000', a: .75, pad: 18, radius: 4 } }, anim: 'typewriter' },
  { name: 'Elegant', o: { font: 'Georgia', italic: true, bold: false, size: 90, spacing: 2, shadow: { on: true, color: '#000000', blur: 20, x: 0, y: 6, a: .5 } } },
  { name: 'Highlight', o: { size: 80, color: '#111111', shadow: { on: false }, bg: { on: true, color: '#ffe600', a: 1, pad: 22, radius: 10 } } },
  { name: 'Handwritten', o: { font: 'Brush Script MT', size: 170, bold: false, color: '#ffffff' } },
  { name: 'Bubble', o: { size: 100, color: '#ffffff', stroke: { on: true, color: '#ff3d81', w: 14 }, shadow: { on: true, color: '#7c0040', blur: 0, x: 6, y: 8, a: 1 } } },
  { name: 'Words Pop', o: { size: 120, upper: true, color: '#00e5d4', stroke: { on: true, color: '#00302c', w: 6 } }, anim: 'words' },
];

const Actions = {
  targets(requireSel) {
    let cs = selClips().filter(c => { const t = getTrack(c.track); return t && !t.locked; });
    if (!cs.length && !requireSel) cs = S.project.clips.filter(c => { const t = getTrack(c.track); return t && !t.locked && S.time > c.start + .01 && S.time < clipEnd(c) - .01; });
    return cs;
  },
  split() {
    const cs = Actions.targets(false).filter(c => S.time > c.start + .05 && S.time < clipEnd(c) - .05);
    if (!cs.length) return toast('Move the playhead over a clip to split');
    H.rec('split'); const created = cs.map(c => splitClip(c, S.time)).filter(Boolean);
    commit(); select(created.map(c => c.id));
  },
  del(ripple) { const ids = Actions.targets(true).map(c => c.id); if (!ids.length) return; H.rec('del'); removeClips(ids, ripple); commit(); Bus.emit('select'); },
  duplicate() {
    const cs = Actions.targets(true); if (!cs.length) return; H.rec('dup'); const ids = [];
    cs.forEach(c => { const n = clone(c); n.id = uid('c'); n.start = clipEnd(c); placeClip(n, c.track); ids.push(n.id); });
    commit(); select(ids);
  },
  copy() { const cs = selClips(); if (!cs.length) return; S.clipboard = cs.map(clone); toast(cs.length + ' clip(s) copied'); },
  cut() { Actions.copy(); Actions.del(false); },
  paste(t) {
    if (!S.clipboard.length) return; t = t == null ? S.time : t; const m0 = Math.min(...S.clipboard.map(c => c.start)); H.rec('paste'); const ids = [];
    S.clipboard.forEach(c => { const n = clone(c); n.id = uid('c'); n.start = t + c.start - m0; const tr = getTrack(c.track); placeClip(n, tr ? c.track : null); ids.push(n.id); });
    commit(); select(ids);
  },
  selectAll() { select(S.project.clips.map(c => c.id)); },
  toggleMute() { const cs = selClips(); if (!cs.length) return; H.rec('mute'); cs.forEach(c => c.muted = !c.muted); commit(); },
  marker(t) { t = t == null ? S.time : t; if (S.project.markers.some(m => Math.abs(m.t - t) < .05)) return; H.rec('marker'); S.project.markers.push({ t, name: '', color: '#ffd400' }); S.project.markers.sort((a, b) => a.t - b.t); commit(); },
  trimStart() { Actions.targets(false).forEach((c, i) => { if (S.time > c.start + .1 && S.time < clipEnd(c) - .1) { if (!i) H.rec('trim'); const d = S.time - c.start; c.in += d * c.speed; c.dur -= d; c.start = S.time; c.kf = shiftKf(c.kf, d); } }); commit(); },
  trimEnd() { Actions.targets(false).forEach((c, i) => { if (S.time > c.start + .1 && S.time < clipEnd(c) - .1) { if (!i) H.rec('trim'); c.dur = S.time - c.start; } }); commit(); },
  jump(dir) {
    const pts = new Set([0]); S.project.clips.forEach(c => { pts.add(c.start); pts.add(clipEnd(c)); }); const a = [...pts].sort((x, y) => x - y);
    const eps = 1e-3; const t = dir > 0 ? a.find(p => p > S.time + eps) : [...a].reverse().find(p => p < S.time - eps);
    if (t != null) Engine.seek(t);
  },
  extractAudio() {
    const cs = selClips().filter(c => c.type === 'video' && mediaOf(c)); if (!cs.length) return; H.rec('extract'); const ids = [];
    cs.forEach(c => { const a = newClip('audio', { mediaId: c.mediaId, name: (c.name || 'Audio') + ' (audio)', start: c.start, dur: c.dur, in: c.in, speed: c.speed, volume: c.volume }); placeClip(a, null); c.muted = true; ids.push(a.id); });
    commit(); select(ids); toast('Audio extracted');
  },
  async freeze() {
    const c = selClips().find(c => c.type === 'video') || S.project.clips.find(c => c.type === 'video' && S.time > c.start + .1 && S.time < clipEnd(c) - .1);
    if (!c || S.time <= c.start + .05 || S.time >= clipEnd(c) - .05) return toast('Place the playhead inside a video clip');
    const r = Engine.els.get(c.id); if (!r || r.el.readyState < 2) return toast('Frame not ready');
    const cv = document.createElement('canvas'); cv.width = r.el.videoWidth; cv.height = r.el.videoHeight; cv.getContext('2d').drawImage(r.el, 0, 0);
    const blob = await new Promise(res => cv.toBlob(res, 'image/png'));
    const m = await Media.add(blob, 'image', 'Freeze ' + fmtDur(S.time) + '.png');
    const D = 2.5; H.rec('freeze'); const n = splitClip(c, S.time);
    S.project.clips.forEach(o => { if (o.track === c.track && o.id !== c.id && o.start >= n.start - 1e-4) o.start += D; });
    const f = newClip('image', { mediaId: m.id, name: 'Freeze frame', start: S.time, dur: D }); placeClip(f, c.track); commit(); select([f.id]);
  },
  setSpeed(v) {
    const cs = selClips().filter(c => c.type === 'video' || c.type === 'audio'); if (!cs.length) return; H.rec('speed');
    cs.forEach(c => { const span = c.dur * c.speed; c.speed = clamp(v, 0.1, 16); c.dur = span / c.speed; }); commit();
  },
  normalize() {
    const cs = selClips().filter(c => mediaOf(c) && mediaOf(c).peaks); if (!cs.length) return; H.rec('norm');
    cs.forEach(c => { const m = mediaOf(c), a = Math.floor(c.in * 200), b = Math.floor((c.in + c.dur * c.speed) * 200); let mx = 0; for (let i = a; i < b && i < m.peaks.length; i++) mx = Math.max(mx, m.peaks[i]); if (mx > 0.001) c.volume = clamp(.92 / mx, .1, 4); });
    commit(); toast('Loudness normalized');
  },
  removeSilence() {
    const c = selClips().find(c => mediaOf(c) && mediaOf(c).peaks); if (!c) return; const m = mediaOf(c), pps = 200, TH = 0.03, MINSIL = 0.35;
    const a = c.in, b = c.in + c.dur * c.speed, segs = []; let st = null, quiet = 0;
    for (let t = a; t < b; t += 1 / pps) {
      const v = m.peaks[Math.min(m.peaks.length - 1, Math.floor(t * pps))];
      if (v >= TH) { if (st == null) st = t; quiet = 0; } else if (st != null) { quiet += 1 / pps; if (quiet >= MINSIL) { segs.push([Math.max(a, st - .05), Math.min(b, t - quiet + .12)]); st = null; quiet = 0; } }
    }
    if (st != null) segs.push([Math.max(a, st - .05), b]);
    if (!segs.length || (segs.length === 1 && segs[0][1] - segs[0][0] > (b - a) - .3)) return toast('No silence found');
    H.rec('silence'); const pieces = []; let pos = c.start;
    segs.forEach(([x, y]) => { const n = clone(c); n.id = uid('c'); n.in = x; n.dur = (y - x) / c.speed; n.start = pos; n.fadeIn = 0; n.fadeOut = 0; n.kf = {}; n.transition = { type: 'none', dur: .6 }; pos += n.dur; pieces.push(n); });
    const removed = c.dur - (pos - c.start);
    S.project.clips = S.project.clips.filter(x => x.id !== c.id);
    S.project.clips.forEach(o => { if (o.track === c.track && o.start >= clipEnd(c) - 1e-4) o.start -= removed; });
    pieces.forEach(p => { p.track = c.track; S.project.clips.push(p); });
    commit(); select(pieces.map(p => p.id)); toast(`Removed ${removed.toFixed(1)}s of silence`);
  },
  detectBeats() {
    const c = selClips().find(c => mediaOf(c) && mediaOf(c).buffer); if (!c) return toast('Select an audio/video clip with sound');
    const buf = mediaOf(c).buffer, d = buf.getChannelData(0), sr = buf.sampleRate, win = 1024, hop = 512, en = [];
    for (let i = 0; i + win < d.length; i += hop) { let s = 0; for (let j = 0; j < win; j += 2) s += d[i + j] * d[i + j]; en.push(Math.sqrt(s / (win / 2))); }
    const flux = en.map((v, i) => Math.max(0, v - (en[i - 1] || 0)));
    const beats = []; const w = 20; let last = -1;
    for (let i = 0; i < flux.length; i++) { let mean = 0, n = 0; for (let j = Math.max(0, i - w); j < Math.min(flux.length, i + w); j++) { mean += flux[j]; n++; } mean /= n; const t = i * hop / sr; if (flux[i] > mean * 2.2 + 0.005 && t - last > .28 && flux[i] >= (flux[i - 1] || 0) && flux[i] >= (flux[i + 1] || 0)) { beats.push(t); last = t; } }
    H.rec('beats'); let added = 0;
    beats.forEach(bt => { if (bt >= c.in && bt <= c.in + c.dur * c.speed) { const t = c.start + (bt - c.in) / c.speed; if (!S.project.markers.some(m => Math.abs(m.t - t) < .05)) { S.project.markers.push({ t, name: '', color: '#ff3d81' }); added++; } } });
    S.project.markers.sort((a, b) => a.t - b.t); commit(); toast(added + ' beat markers added');
  },

  /* ----- adding things ----- */
  addText(preset, opts) {
    const c = newClip('text', { name: 'Text', dur: 3, y: preset && preset.y || 0 });
    if (preset) { const o = preset.o; for (const k in o) { if (o[k] && typeof o[k] === 'object') Object.assign(c.text[k], o[k]); else c.text[k] = o[k]; } if (preset.anim) { c.animIn = { type: preset.anim, dur: 1.2 }; } }
    addOverlayClip(c, opts); return c;
  },
  addSticker(st, opts) { const c = newClip('sticker', { name: 'Sticker', dur: 3, scale: 1 }); c.sticker = { kind: 'emoji', value: '😀', color: '#ffd400', stroke: '#ffffff', sw: 0, ...st }; c.animIn = { type: 'pop', dur: .5 }; addOverlayClip(c, opts); return c; },
  addFxLayer(type, opts) { const d = FX[type]; const c = newClip('adjust', { name: d.name, dur: Math.min(5, Math.max(2, projectDur() - S.time || 3)) }); c.fx = [{ type, amt: d.def }]; addOverlayClip(c, opts); return c; },
  addFilterLayer(preset) { const c = newClip('adjust', { name: FILTERS[preset].name, dur: Math.max(2, projectDur() - S.time || 5) }); c.filter.preset = preset; addOverlayClip(c); return c; },
  addAdjustLayer() { const c = newClip('adjust', { name: 'Adjustment', dur: Math.max(2, projectDur() - S.time || 5) }); addOverlayClip(c); return c; },
  applyFilter(preset) {
    const cs = selClips().filter(c => c.type !== 'audio'); if (!cs.length) { if (preset !== 'none') Actions.addFilterLayer(preset); else toast('Select a clip'); return; }
    H.rec('filter'); cs.forEach(c => { c.filter.preset = preset; c.filter.amt = 100; }); commit();
  },
  applyFx(type) {
    const cs = selClips().filter(c => c.type !== 'audio'); if (!cs.length) return Actions.addFxLayer(type);
    H.rec('fx'); cs.forEach(c => { if (!c.fx.some(f => f.type === type)) c.fx.push({ type, amt: FX[type].def }); }); commit();
  },
  applyTransition(type, all) {
    let cs = selClips().filter(c => c.type !== 'audio' && c.type !== 'adjust');
    if (!cs.length) return toast('Select a clip on the timeline first');
    if (all) cs = S.project.clips.filter(c => c.track === cs[0].track);
    H.rec('trans'); cs.forEach(c => { c.transition.type = type; if (type !== 'none') c.transition.dur = Math.min(c.transition.dur || .6, c.dur * .9); }); commit();
  },
  applyAnim(slot, type) {
    const cs = selClips().filter(c => c.type !== 'audio'); if (!cs.length) return toast('Select a clip first');
    H.rec('anim'); cs.forEach(c => { const a = slot === 'loop' ? c.animLoop : slot === 'in' ? c.animIn : c.animOut; a.type = type; if (type !== 'none' && slot !== 'loop') a.dur = clamp(a.dur || .6, .1, c.dur * .9); }); commit();
  },

  /* ----- captions ----- */
  captionClip(text, start, dur, y = 0.36) {
    const c = newClip('text', { name: 'Caption', start, dur: Math.max(.3, dur), y });
    Object.assign(c.text, { content: text, size: 56, bold: true, shadow: { on: false, color: '#000', blur: 10, x: 0, y: 3, a: .6 }, stroke: { on: true, color: '#000000', w: 5 }, bg: { on: false, color: '#000', a: .6, pad: 18, radius: 12 }, wrap: .85 });
    return c;
  },
  addCaptions(list, offset = 0) {
    if (!list.length) return; H.rec('captions');
    let tr = addTrack('video', 0); tr.name = 'Captions';
    list.forEach(it => { const c = Actions.captionClip(it.text, offset + it.start, it.end - it.start); c.track = tr.id; S.project.clips.push(c); });
    commit(); toast(list.length + ' captions added');
  },
  captionsFromScript(text, perSec = 2.6) {
    const lines = text.split(/\n+/).map(s => s.trim()).filter(Boolean), list = []; let t = S.time;
    lines.forEach(l => { const words = l.split(/\s+/); for (let i = 0; i < words.length; i += 6) { const part = words.slice(i, i + 6).join(' '); const d = Math.max(1, part.split(/\s+/).length / perSec); list.push({ text: part, start: t - S.time, end: t - S.time + d }); t += d; } });
    Actions.addCaptions(list, S.time);
  },
  exportSRT() {
    const cs = S.project.clips.filter(c => c.type === 'text').sort((a, b) => a.start - b.start); if (!cs.length) return toast('No text clips to export');
    const f = t => { const ms = Math.round(t * 1000), hh = Math.floor(ms / 3600000), mm = Math.floor(ms / 60000) % 60, ss = Math.floor(ms / 1000) % 60; return `${pad2(hh)}:${pad2(mm)}:${pad2(ss)},${String(ms % 1000).padStart(3, '0')}`; };
    const srt = cs.map((c, i) => `${i + 1}\n${f(c.start)} --> ${f(clipEnd(c))}\n${c.text.content}\n`).join('\n');
    download(new Blob([srt], { type: 'text/plain' }), (S.project.name || 'captions') + '.srt');
  },
};

function parseSubs(txt) {
  const out = []; const blocks = txt.replace(/\r/g, '').split(/\n\n+/);
  const tm = s => { const m = s.match(/(?:(\d+):)?(\d+):(\d+)[,.](\d+)/); return m ? (+(m[1] || 0)) * 3600 + (+m[2]) * 60 + (+m[3]) + (+m[4].padEnd(3, '0').slice(0, 3)) / 1000 : 0; };
  for (const b of blocks) {
    const ls = b.split('\n'); const i = ls.findIndex(l => l.includes('-->')); if (i < 0) continue;
    const [a, bb] = ls[i].split('-->'); const text = ls.slice(i + 1).join('\n').replace(/<[^>]+>/g, '').trim(); if (text) out.push({ start: tm(a), end: tm(bb), text });
  }
  return out;
}
