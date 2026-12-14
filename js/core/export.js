/* VibeCut - export */
const Exporter = (() => {
  const X = {};
  let abort = false;

  function sizeFor(short) {
    const P = S.project; if (!short) return [P.w & ~1, P.h & ~1];
    const ar = P.w / P.h; let w, h;
    if (ar >= 1) { h = short; w = Math.round(short * ar); } else { w = short; h = Math.round(short / ar); }
    return [w & ~1, h & ~1];
  }
  const RES = [[0, 'Project size'], [480, '480p'], [720, '720p HD'], [1080, '1080p Full HD'], [1440, '1440p 2K'], [2160, '2160p 4K']];

  X.dialog = () => {
    if (!projectDur()) return toast('Nothing to export yet');
    const mimes = [['video/mp4;codecs=avc1.640028,mp4a.40.2', 'mp4', 'MP4 (H.264)'], ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'mp4', 'MP4 (H.264)'], ['video/mp4', 'mp4', 'MP4'], ['video/webm;codecs=vp9,opus', 'webm', 'WebM (VP9)'], ['video/webm;codecs=vp8,opus', 'webm', 'WebM (VP8)'], ['video/webm', 'webm', 'WebM']];
    const sup = []; mimes.forEach(m => { if (window.MediaRecorder && MediaRecorder.isTypeSupported(m[0]) && !sup.some(s => s[2] === m[2])) sup.push(m); });
    const fmts = [...sup.map(s => ['v:' + s[0] + '|' + s[1], 'Video · ' + s[2]]), ['gif', 'Animated GIF'], ['png', 'Current frame · PNG'], ['jpg', 'Current frame · JPG'], ['wav', 'Audio only · WAV'], ['srt', 'Captions · SRT']];
    const name = h('input', { type: 'text', value: S.project.name || 'vibecut' });
    const fmt = h('select', null, fmts.map(f => h('option', { value: f[0] }, f[1])));
    const res = h('select', null, RES.map(r => h('option', { value: r[0], selected: r[0] === 1080 }, r[1] + (r[0] ? ' (' + sizeFor(r[0]).join('×') + ')' : ' (' + sizeFor(0).join('×') + ')'))));
    const fps = h('select', null, [24, 30, 60].map(f => h('option', { value: f, selected: f === (S.project.fps || 30) }, f + ' fps')));
    const q = h('select', null, [['0.5', 'Smaller file'], ['1', 'Recommended'], ['2', 'High quality'], ['3.5', 'Maximum']].map(([v, l]) => h('option', { value: v, selected: v === '1' }, l)));
    const info = h('div', { class: 'hint' });
    const upd = () => { const f = fmt.value; $$('.xrow[data-for]', m.el).forEach(r => r.style.display = r.dataset.for.split(',').some(k => f.startsWith(k)) ? '' : 'none'); const d = projectDur(); info.textContent = f.startsWith('v:') ? `Video is recorded in real time: it will take about ${fmtDur(d)}. Keep this tab visible.` : f === 'gif' ? 'GIF is rendered frame by frame (max 480 px wide).' : ''; };
    const rowx = (l, c, f) => h('div', { class: 'xrow', dataset: f ? { for: f } : {} }, h('label', null, l), c);
    const m = modal('Export', h('div', { class: 'xform' }, rowx('Name', name), rowx('Format', fmt), rowx('Resolution', res, 'v:,png,jpg'), rowx('Frame rate', fps, 'v:,gif'), rowx('Quality', q, 'v:'), info),
      [{ label: 'Cancel' }, { label: 'Export', primary: true, keep: true, onclick: (close) => { go(close); return false; } }]);
    fmt.onchange = upd; upd();
    function go(close) {
      const f = fmt.value, nm = (name.value || 'vibecut').replace(/[\\/:*?"<>|]/g, '_'); close();
      if (f.startsWith('v:')) { const [mime, ext] = f.slice(2).split('|'); X.video({ mime, ext, name: nm, short: +res.value, fps: +fps.value, q: +q.value }); }
      else if (f === 'gif') X.gif({ name: nm, fps: Math.min(+fps.value, 20) });
      else if (f === 'png' || f === 'jpg') X.frame({ name: nm, type: f, short: +res.value });
      else if (f === 'wav') X.wav({ name: nm });
      else if (f === 'srt') Actions.exportSRT();
    }
  };

  function progressModal(title, cv) {
    const bar = h('div', { class: 'pbar' }, h('i')), txt = h('div', { class: 'ptxt' }, 'Preparing…');
    const m = modal(title, h('div', { class: 'xprog' }, cv ? h('div', { class: 'xprev' }, cv) : null, bar, txt), [{ label: 'Cancel', keep: false, onclick: () => { abort = true; } }], { sticky: true });
    return { set(p, t) { bar.firstChild.style.width = (p * 100).toFixed(1) + '%'; txt.textContent = t || ((p * 100).toFixed(0) + '%'); }, close: m.close };
  }

  X.video = async (o) => {
    Engine.pause(); abort = false;
    const [w, h_] = sizeFor(o.short), dur = projectDur();
    const EC = document.createElement('canvas'); EC.width = w; EC.height = h_; const ectx = EC.getContext('2d');
    Engine.exporting = true; Engine.setMonitor(false); Engine.seek(0);
    const pm = progressModal('Exporting video', EC); pm.set(0, 'Loading media…');
    const ac = Engine.ac(); if (ac.state === 'suspended') await ac.resume();
    const dest = ac.createMediaStreamDestination(); Engine.master.connect(dest);
    const stream = EC.captureStream(o.fps); dest.stream.getAudioTracks().forEach(t => stream.addTrack(t));
    let hook; let finished = false;
    const cleanup = () => { Engine.hooks = Engine.hooks.filter(f => f !== hook); Engine.exporting = false; try { Engine.master.disconnect(dest); } catch (_) { } Engine.setMonitor(true); pm.close(); Engine.seek(0); };
    const bps = clamp(Math.round(w * h_ * o.fps * .07 * o.q), 1.5e6, 80e6);
    let rec; try { rec = new MediaRecorder(stream, { mimeType: o.mime, videoBitsPerSecond: bps, audioBitsPerSecond: 192000 }); } catch (e) { toast('Encoder error: ' + e.message); cleanup(); return; }
    const chunks = []; X.last = { rec, chunks, stream, EC }; rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    await Engine.renderAt(0, ectx, w, h_); await new Promise(r => setTimeout(r, 500)); await Engine.renderAt(0, ectx, w, h_);
    hook = (t, ended) => {
      if (abort && !finished) { finished = true; Engine.pause(); rec.onstop = null; try { rec.stop(); } catch (_) { } cleanup(); toast('Export cancelled'); return; }
      Engine.renderFrame(ectx, w, h_, t); pm.set(Math.min(1, t / dur), `Recording ${fmtDur(t)} / ${fmtDur(dur)}`);
      if (ended && !finished) { finished = true; setTimeout(() => rec.stop(), 350); }
    };
    rec.onstop = () => {
      const blob = new Blob(chunks, { type: o.mime.split(';')[0] }); cleanup();
      download(blob, o.name + '.' + o.ext); toast(`Exported ${fmtBytes(blob.size)} - check your downloads`, 5000);
    };
    Engine.hooks.push(hook);
    rec.start(500); Engine.seek(0); Engine.play();
    if (!S.playing) { rec.onstop = null; try { rec.stop(); } catch (_) { } cleanup(); }
  };

  X.frame = async (o) => {
    const [w, h_] = sizeFor(o.short), cv = document.createElement('canvas'); cv.width = w; cv.height = h_;
    await Engine.renderAt(S.time, cv.getContext('2d'), w, h_);
    cv.toBlob(b => download(b, `${o.name}-${fmtTC(S.time).replace(/:/g, '-')}.${o.type}`), o.type === 'png' ? 'image/png' : 'image/jpeg', .95);
  };

  X.wav = async (o) => {
    const dur = projectDur(), sr = 44100, oc = new OfflineAudioContext(2, Math.ceil(dur * sr), sr); let n = 0;
    for (const c of S.project.clips) {
      if (!hasAudio(c) || c.muted) continue; const m = mediaOf(c), tr = getTrack(c.track); if (!m || !m.buffer || !tr || tr.muted) continue;
      const src = oc.createBufferSource(); src.buffer = m.buffer; src.playbackRate.value = c.speed; const g = oc.createGain(), v = c.volume, a = c.start, b = clipEnd(c);
      g.gain.setValueAtTime(c.fadeIn > 0 ? 0 : v, a); if (c.fadeIn > 0) g.gain.linearRampToValueAtTime(v, a + c.fadeIn);
      if (c.fadeOut > 0) { g.gain.setValueAtTime(v, b - c.fadeOut); g.gain.linearRampToValueAtTime(0, b); }
      src.connect(g); g.connect(oc.destination); src.start(a, c.in, c.dur * c.speed); n++;
    }
    if (!n) return toast('No audio on the timeline');
    toast('Rendering audio…'); const buf = await oc.startRendering(); download(encodeWav(buf), o.name + '.wav');
  };

  /* ---------- GIF ---------- */
  function lzw(px, minCode) {
    const clear = 1 << minCode, eoi = clear + 1, out = []; let bits = 0, nb = 0, cs = minCode + 1, next = eoi + 1, dict = new Map(), buf = [];
    const emit = (c) => { bits |= c << nb; nb += cs; while (nb >= 8) { buf.push(bits & 255); bits >>= 8; nb -= 8; if (buf.length === 255) { out.push(255, ...buf); buf = []; } } };
    emit(clear); let prefix = px[0];
    for (let i = 1; i < px.length; i++) {
      const k = px[i], key = prefix * 256 + k, hit = dict.get(key);
      if (hit !== undefined) prefix = hit;
      else {
        emit(prefix);
        if (next < 4096) { if (next > (1 << cs) - 1) cs++; dict.set(key, next++); } else { emit(clear); dict.clear(); cs = minCode + 1; next = eoi + 1; }
        prefix = k;
      }
    }
    emit(prefix); emit(eoi); if (nb > 0) { buf.push(bits & 255); } if (buf.length) out.push(buf.length, ...buf); out.push(0); return out;
  }
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  X.gif = async (o) => {
    abort = false; Engine.pause();
    const P = S.project, dur = projectDur(), w = Math.min(480, P.w) & ~1, hh = Math.round(w * P.h / P.w) & ~1, n = Math.min(900, Math.ceil(dur * o.fps));
    const cv = document.createElement('canvas'); cv.width = w; cv.height = hh; const x = cv.getContext('2d', { willReadFrequently: true });
    const pm = progressModal('Rendering GIF', cv); const bytes = [];
    const push = (...a) => { for (const v of a) bytes.push(v); };
    push(0x47, 0x49, 0x46, 0x38, 0x39, 0x61, w & 255, w >> 8, hh & 255, hh >> 8, 0xF7, 0, 0);
    for (let r = 0; r < 6; r++) for (let g = 0; g < 6; g++) for (let b = 0; b < 6; b++) push(r * 51, g * 51, b * 51);
    for (let i = 216; i < 256; i++) push(0, 0, 0);
    push(0x21, 0xFF, 0x0B, ...'NETSCAPE2.0'.split('').map(c => c.charCodeAt(0)), 3, 1, 0, 0, 0);
    const delay = Math.round(100 / o.fps);
    for (let f = 0; f < n; f++) {
      if (abort) { pm.close(); toast('GIF cancelled'); return; }
      await Engine.renderAt(f / o.fps, x, w, hh);
      const d = x.getImageData(0, 0, w, hh).data, idx = new Uint8Array(w * hh);
      for (let y = 0, p = 0; y < hh; y++) for (let xx = 0; xx < w; xx++, p++) { const t = (BAYER[(y & 3) * 4 + (xx & 3)] - 7.5) * 2.4, i = p * 4; const r = clamp(Math.round((d[i] + t) / 51), 0, 5), g = clamp(Math.round((d[i + 1] + t) / 51), 0, 5), b = clamp(Math.round((d[i + 2] + t) / 51), 0, 5); idx[p] = r * 36 + g * 6 + b; }
      push(0x21, 0xF9, 4, 0, delay & 255, delay >> 8, 0, 0, 0x2C, 0, 0, 0, 0, w & 255, w >> 8, hh & 255, hh >> 8, 0, 8);
      const data = lzw(idx, 8); for (let i = 0; i < data.length; i++) bytes.push(data[i]);
      pm.set((f + 1) / n, `Frame ${f + 1} / ${n}`); if (f % 3 === 0) await new Promise(r => setTimeout(r, 0));
    }
    push(0x3B); pm.close(); download(new Blob([new Uint8Array(bytes)], { type: 'image/gif' }), o.name + '.gif'); Engine.seek(S.time); toast('GIF exported');
  };
  return X;
})();
