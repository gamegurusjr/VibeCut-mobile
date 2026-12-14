/* VibeCut - render engine, playback, audio */
const Engine = (() => {
  const E = {};
  E.canvas = null; E.ctx = null;
  E.els = new Map();
  E.ext = {};
  E.hooks = [];
  E.exporting = false;
  let raf = 0, pending = false, t0 = 0, tStart = 0;

  /* ---------- audio graph ---------- */
  E.ac = () => {
    if (!E.actx) {
      E.actx = new (window.AudioContext || window.webkitAudioContext)();
      E.master = E.actx.createGain(); E.master.gain.value = S.masterVol;
      E.mon = E.actx.createGain(); E.master.connect(E.mon); E.mon.connect(E.actx.destination); E.monitoring = true;
    }
    return E.actx;
  };
  E.setMonitor = (on) => { E.ac(); E.mon.gain.value = on ? 1 : 0; E.monitoring = on; };
  E.setMaster = (v) => { S.masterVol = v; if (E.master) E.master.gain.value = v; };

  /* ---------- media elements ---------- */
  function ensureEl(c) {
    let r = E.els.get(c.id);
    if (r && r.mediaId === c.mediaId) return r;
    if (r) disposeEl(c.id);
    const m = S.media[c.mediaId]; if (!m || !m.url) return null;
    const el = m.kind === 'audio' ? new Audio() : document.createElement('video');
    el.preload = 'auto'; el.src = m.url; el.playsInline = true; el.crossOrigin = 'anonymous';
    if ('preservesPitch' in el) el.preservesPitch = true;
    el.addEventListener('seeked', () => E.renderSoon());
    el.addEventListener('loadeddata', () => E.renderSoon());
    const ac = E.ac(); const node = ac.createMediaElementSource(el); const gain = ac.createGain(); node.connect(gain); gain.connect(E.master);
    r = { el, node, gain, mediaId: c.mediaId };
    E.els.set(c.id, r); return r;
  }
  function disposeEl(id) {
    const r = E.els.get(id); if (!r) return;
    try { r.el.pause(); r.node.disconnect(); r.gain.disconnect(); r.el.removeAttribute('src'); r.el.load(); } catch (_) { }
    E.els.delete(id);
  }
  E.disposeAll = () => { [...E.els.keys()].forEach(disposeEl); };
  function imgOf(m) {
    if (m.img) return m.img.complete && m.img.naturalWidth ? m.img : null;
    const i = new Image(); i.src = m.url; i.onload = () => E.renderSoon(); m.img = i; return null;
  }
  function srcTime(c, t) {
    let s = c.in + (t - c.start) * c.speed;
    s = Math.max(c.in, s);
    const md = mediaDur(c); if (isFinite(md)) s = Math.min(s, Math.max(0, md - 0.04));
    return s;
  }
  E.srcTime = srcTime;

  E.rebuild = () => {
    E.ext = {};
    const P = S.project;
    for (const b of P.clips) {
      if (!b.transition || b.transition.type === 'none') continue;
      const a = prevAdjacent(b); if (a) E.ext[a.id] = Math.max(E.ext[a.id] || 0, Math.min(b.transition.dur, b.dur * 0.9));
    }
    [...E.els.keys()].forEach(id => { if (!getClip(id)) disposeEl(id); });
  };
  function prevAdjacent(b) {
    return S.project.clips.find(a => a.track === b.track && a.id !== b.id && Math.abs(clipEnd(a) - b.start) < 0.06);
  }

  /* ---------- procedural sources ---------- */
  const mctx = document.createElement('canvas').getContext('2d');
  const textCache = new Map();
  function layoutText(tx, W, H) {
    const s = H / 1080, fs = tx.size * s;
    const font = `${tx.italic ? 'italic ' : ''}${tx.bold ? 'bold ' : ''}${fs}px "${tx.font}", sans-serif`;
    mctx.font = font; mctx.letterSpacing = (tx.spacing * s) + 'px';
    const content = tx.upper ? tx.content.toUpperCase() : tx.content;
    const maxW = tx.wrap > 0 ? tx.wrap * W : 1e9;
    const lines = [];
    for (const para of content.split('\n')) {
      const words = para.split(' '); let cur = '';
      for (const w of words) { const test = cur ? cur + ' ' + w : w; if (cur && mctx.measureText(test).width > maxW) { lines.push(cur); cur = w; } else cur = test; }
      lines.push(cur);
    }
    const widths = lines.map(l => mctx.measureText(l).width);
    return { s, fs, font, lines, widths, content };
  }
  function textCanvas(c, W, H, vis) {
    const tx = c.text; const key = JSON.stringify([tx, Math.round(W), Math.round(H), vis]);
    let hit = textCache.get(key); if (hit) return hit;
    const L = layoutText(tx, W, H), { s, fs, lines, widths } = L;
    const tw = Math.max(...widths, 1), lh = fs * tx.lineH, th = lh * lines.length;
    const padBg = tx.bg.on ? tx.bg.pad * s : 0;
    const margin = padBg + (tx.stroke.on ? tx.stroke.w * s : 0) + (tx.shadow.on ? (tx.shadow.blur + Math.max(Math.abs(tx.shadow.x), Math.abs(tx.shadow.y))) * s : 0) + 6;
    const cw = Math.ceil(tw + margin * 2), ch = Math.ceil(th + margin * 2);
    const cv = document.createElement('canvas'); cv.width = Math.min(cw, 8000); cv.height = Math.min(ch, 8000);
    const x = cv.getContext('2d');
    x.font = L.font; x.letterSpacing = (tx.spacing * s) + 'px'; x.textBaseline = 'middle'; x.textAlign = 'left'; x.lineJoin = 'round';
    if (tx.bg.on) {
      x.save(); x.globalAlpha = tx.bg.a; x.fillStyle = tx.bg.color; x.beginPath();
      const bx = margin - padBg, by = margin - padBg, bw = tw + padBg * 2, bh = th + padBg * 2;
      if (x.roundRect) x.roundRect(bx, by, bw, bh, tx.bg.radius * s); else x.rect(bx, by, bw, bh);
      x.fill(); x.restore();
    }
    let fill = tx.color;
    if (tx.grad) { const g = x.createLinearGradient(0, margin, 0, margin + th); g.addColorStop(0, tx.color); g.addColorStop(1, tx.color2); fill = g; }
    let remaining = vis == null ? Infinity : vis;
    lines.forEach((line, i) => {
      const part = line.slice(0, Math.max(0, remaining)); remaining -= line.length + 1;
      if (!part) return;
      const lx = tx.align === 'left' ? margin : tx.align === 'right' ? margin + tw - widths[i] : margin + (tw - widths[i]) / 2;
      const ly = margin + lh * (i + .5);
      if (tx.stroke.on) { x.strokeStyle = tx.stroke.color; x.lineWidth = tx.stroke.w * s * 2; x.strokeText(part, lx, ly); }
      x.save();
      if (tx.shadow.on) { const [r, g, b] = hexToRgb(tx.shadow.color); x.shadowColor = `rgba(${r},${g},${b},${tx.shadow.a})`; x.shadowBlur = tx.shadow.blur * s; x.shadowOffsetX = tx.shadow.x * s; x.shadowOffsetY = tx.shadow.y * s; }
      x.fillStyle = fill; x.fillText(part, lx, ly); x.restore();
      if (tx.underline) { const pw = x.measureText(part).width; x.fillStyle = tx.color; x.fillRect(lx, ly + fs * .42, pw, Math.max(2, fs * .06)); }
    });
    if (textCache.size > 80) textCache.delete(textCache.keys().next().value);
    textCache.set(key, cv); return cv;
  }
  E.clearTextCache = () => textCache.clear();
  function textProgress(c, lt) {
    const ai = c.animIn, ao = c.animOut;
    if ((ai.type === 'typewriter' || ai.type === 'words') && lt < ai.dur) return { mode: ai.type, p: clamp(lt / ai.dur, 0, 1) };
    if ((ao.type === 'typewriter' || ao.type === 'words') && lt > c.dur - ao.dur) return { mode: ao.type, p: clamp(1 - (lt - (c.dur - ao.dur)) / ao.dur, 0, 1) };
    return null;
  }
  function visChars(content, tp) {
    const total = content.length;
    if (tp.mode === 'typewriter') return Math.ceil(total * tp.p);
    const toks = content.split(/(\s+)/); const words = toks.filter(w => w.trim()).length;
    const n = Math.ceil(words * tp.p); let seen = 0, chars = 0;
    for (const tk of toks) { if (tk.trim()) { if (seen >= n) break; seen++; } chars += tk.length; }
    return chars;
  }
  const stickerCache = new Map();
  function stickerCanvas(c) {
    const st = c.sticker, key = JSON.stringify(st); let hit = stickerCache.get(key); if (hit) return hit;
    const cv = document.createElement('canvas'); cv.width = cv.height = 512; const x = cv.getContext('2d');
    if (st.kind === 'emoji') { x.font = '380px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(st.value, 256, 280); }
    else { const pad = 30 + (st.sw || 0); shapePath(x, st.value, 256, 256, 512 - pad * 2, 512 - pad * 2); x.fillStyle = st.color; x.fill(); if (st.sw) { x.lineWidth = st.sw; x.strokeStyle = st.stroke; x.lineJoin = 'round'; x.stroke(); } }
    if (stickerCache.size > 60) stickerCache.delete(stickerCache.keys().next().value);
    stickerCache.set(key, cv); return cv;
  }

  function getSource(c, t, W, H) {
    switch (c.type) {
      case 'video': { const r = ensureEl(c); const m = mediaOf(c); if (!r || !m) return null; return { src: r.el, w: r.el.videoWidth || m.w, h: r.el.videoHeight || m.h, ready: r.el.readyState >= 2 }; }
      case 'image': { const m = mediaOf(c); if (!m) return null; const i = imgOf(m); return i ? { src: i, w: i.naturalWidth, h: i.naturalHeight, ready: true } : null; }
      case 'text': { const tp = textProgress(c, t - c.start); const vis = tp ? visChars(layoutText(c.text, W, H).lines.join(' '), tp) : null; const cv = textCanvas(c, W, H, vis); return { src: cv, w: cv.width, h: cv.height, ready: true }; }
      case 'sticker': { const cv = stickerCanvas(c); return { src: cv, w: 512, h: 512, ready: true }; }
    }
    return null;
  }
  function baseSize(c, W, H) {
    if (c.type === 'video' || c.type === 'image') {
      const m = mediaOf(c); let mw = m && m.w || W, mh = m && m.h || H;
      const r = E.els.get(c.id); if (c.type === 'video' && r && r.el.videoWidth) { mw = r.el.videoWidth; mh = r.el.videoHeight; }
      const k = Math.min(W / mw, H / mh); return { w: mw * k, h: mh * k };
    }
    if (c.type === 'sticker') { const s = Math.min(W, H) * .3; return { w: s, h: s }; }
    if (c.type === 'text') { const cv = textCanvas(c, W, H, null); return { w: cv.width, h: cv.height }; }
    return { w: W, h: H };
  }
  E.baseSize = baseSize;

  /* ---------- chroma key ---------- */
  function chromaKey(cv, w, h, cfg) {
    const x = cv.getContext('2d'), d = x.getImageData(0, 0, w, h), a = d.data;
    const [kr, kg, kb] = hexToRgb(cfg.color), tol = cfg.tol, soft = Math.max(.001, cfg.soft);
    const dom = kg >= kr && kg >= kb ? 1 : kb >= kr ? 2 : 0;
    for (let i = 0; i < a.length; i += 4) {
      const dr = a[i] - kr, dg = a[i + 1] - kg, db = a[i + 2] - kb;
      const dist = Math.sqrt(dr * dr + dg * dg + db * db) / 441.67;
      const al = smooth(tol, tol + soft, dist);
      if (al < 1) a[i + 3] *= al;
      if (al > 0) { const o1 = a[i + ((dom + 1) % 3)], o2 = a[i + ((dom + 2) % 3)], lim = (o1 + o2) / 2; if (a[i + dom] > lim) a[i + dom] = lim; }
    }
    x.putImageData(d, 0, 0);
  }
  function tempOverlay(x, w, h, temp) {
    x.save(); x.globalCompositeOperation = 'soft-light'; x.globalAlpha = Math.min(1, Math.abs(temp) / 100 * .85);
    x.fillStyle = temp > 0 ? 'rgb(255,150,40)' : 'rgb(50,130,255)'; x.fillRect(0, 0, w, h); x.restore();
  }

  /* ---------- clip rendering ---------- */
  function renderClip(ctx, c, t, W, H, o = {}) {
    const lt = t - c.start;
    const src = getSource(c, t, W, H); if (!src) return;
    const base = baseSize(c, W, H); const w = base.w, h = base.h;
    const lta = o.ext ? Math.min(lt, c.dur - (c.animOut.type !== 'none' ? c.animOut.dur : 0)) : lt;
    const m = animMods(c, lta);
    const px = kfValue(c, 'x', lta), py = kfValue(c, 'y', lta), ps = kfValue(c, 'scale', lta), pr = kfValue(c, 'rot', lta), po = kfValue(c, 'opacity', lta);
    const f = effectiveFilter(c);
    let css = filterCSS(f, H);
    if (m.blur) css = (css === 'none' ? '' : css + ' ') + `blur(${(m.blur * H / 1080).toFixed(1)}px)`;
    const isMedia = c.type === 'video' || c.type === 'image';
    const needSC = c.chroma.on || c.fx.length || (f.temp && isMedia);
    let drawSrc = src.src, sw = src.w, sh = src.h;
    if (needSC && src.w) {
      const k = Math.min(1, 1100 / w); const scw = Math.max(2, Math.round(w * k)), sch = Math.max(2, Math.round(h * k));
      const sc = Scratch.get('sc', scw, sch);
      sc.x.filter = css === 'none' ? 'none' : css; sc.x.drawImage(src.src, 0, 0, scw, sch); sc.x.filter = 'none';
      if (f.temp && isMedia) tempOverlay(sc.x, scw, sch, f.temp);
      if (c.chroma.on) chromaKey(sc.c, scw, sch, c.chroma);
      for (const fx of c.fx) { const d = FX[fx.type]; if (d) { sc.x.save(); d.run(sc.c, scw, sch, fx.amt / 100, t); sc.x.restore(); } }
      drawSrc = sc.c; sw = scw; sh = sch; css = 'none';
    } else if (f.temp && isMedia) {
      // temp without scratch handled above; fallthrough
    }
    const crop = c.crop;
    const x0 = -w / 2 + crop.l * w, y0 = -h / 2 + crop.t * h, dw = w * (1 - crop.l - crop.r), dh = h * (1 - crop.t - crop.b);
    if (dw <= 1 || dh <= 1) return;
    const s = H / 1080;
    const usePath = c.mask.shape !== 'none' || c.radius > 0;
    const path = () => {
      if (c.mask.shape !== 'none') { shapePath(ctx, c.mask.shape, x0 + dw / 2, y0 + dh / 2, dw * c.mask.size, dh * c.mask.size); }
      else { ctx.beginPath(); const r = c.radius * Math.min(dw, dh) / 2; if (ctx.roundRect && r > 0) ctx.roundRect(x0, y0, dw, dh, r); else ctx.rect(x0, y0, dw, dh); }
    };
    ctx.save();
    ctx.globalAlpha = clamp(po * m.alpha * (o.alpha ?? 1), 0, 1);
    ctx.globalCompositeOperation = c.blend;
    ctx.translate(W / 2 + (px + m.dx) * W, H / 2 + (py + m.dy) * H);
    ctx.rotate(rad(pr + m.rot));
    ctx.scale(ps * m.sx * (c.flipX ? -1 : 1), ps * m.sy * (c.flipY ? -1 : 1));
    const sh_ = c.shadow;
    const setShadow = () => { const [r, g, b] = hexToRgb(sh_.color); ctx.shadowColor = `rgba(${r},${g},${b},${sh_.a})`; ctx.shadowBlur = sh_.blur * s; ctx.shadowOffsetX = sh_.x * s; ctx.shadowOffsetY = sh_.y * s; };
    if (sh_.on && usePath) { ctx.save(); path(); if (c.mask.invert && c.mask.shape !== 'none') { } setShadow(); ctx.fillStyle = '#000'; ctx.fill(); ctx.restore(); }
    if (usePath) {
      ctx.save(); path();
      if (c.mask.invert && c.mask.shape !== 'none') { ctx.rect(-W * 4, -H * 4, W * 8, H * 8); ctx.clip('evenodd'); } else ctx.clip();
    } else if (sh_.on) setShadow();
    if (css !== 'none') ctx.filter = css;
    ctx.drawImage(drawSrc, crop.l * sw, crop.t * sh, sw * (1 - crop.l - crop.r), sh * (1 - crop.t - crop.b), x0, y0, dw, dh);
    ctx.filter = 'none';
    if (usePath) ctx.restore();
    if (c.border.on) { ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; path(); ctx.lineWidth = c.border.w * s; ctx.strokeStyle = c.border.color; ctx.lineJoin = 'round'; ctx.stroke(); }
    ctx.restore();
  }

  function renderTracked(ctx, c, t, W, H) {
    const tc = c.transition, lt = t - c.start;
    const td = tc && tc.type !== 'none' ? Math.min(tc.dur, c.dur * .9) : 0;
    if (td > 0 && lt < td && TRANS[tc.type]) {
      const A = prevAdjacent(c);
      const lb = Scratch.get('tB', W, H), la = A ? Scratch.get('tA', W, H) : null;
      renderClip(lb.x, c, t, W, H);
      if (A) renderClip(la.x, A, t, W, H, { ext: true });
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
      TRANS[tc.type].fn(ctx, la && la.c, lb.c, clamp(lt / td, 0, 1), W, H, t);
      ctx.restore();
    } else renderClip(ctx, c, t, W, H);
  }

  function applyAdjust(ctx, c, t, W, H) {
    const lt = t - c.start, m = animMods(c, lt);
    const op = clamp(kfValue(c, 'opacity', lt) * m.alpha, 0, 1); if (op <= .001) return;
    const cv = ctx.canvas;
    const before = op < 1 ? Scratch.get('adjB', W, H) : null; if (before) before.x.drawImage(cv, 0, 0, W, H);
    const f = effectiveFilter(c), css = filterCSS(f, H);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (css !== 'none') { const cp = copyOf(cv, W, H); ctx.clearRect(0, 0, W, H); ctx.filter = css; ctx.drawImage(cp, 0, 0); ctx.filter = 'none'; }
    if (f.temp) tempOverlay(ctx, W, H, f.temp);
    for (const fx of c.fx) { const d = FX[fx.type]; if (d) { ctx.save(); d.run(cv, W, H, fx.amt / 100, t); ctx.restore(); } }
    if (before) { ctx.globalAlpha = 1 - op; ctx.drawImage(before.c, 0, 0); }
    ctx.restore();
  }

  function activeClip(tid, t) { return S.project.clips.find(c => c.track === tid && t >= c.start - 1e-6 && t < c.start + c.dur - 1e-6); }
  E.activeClip = activeClip;
  E.visualAt = (t) => {
    const out = [];
    for (let i = S.project.tracks.length - 1; i >= 0; i--) { const tr = S.project.tracks[i]; if (tr.kind !== 'video' || tr.hidden) continue; const c = activeClip(tr.id, t); if (c) out.push(c); }
    return out; // bottom to top
  };

  E.renderFrame = (ctx, W, H, t) => {
    const P = S.project;
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.filter = 'none';
    ctx.fillStyle = P.bg; ctx.fillRect(0, 0, W, H);
    const vis = E.visualAt(t);
    if (P.bgBlur) {
      const mc = vis.find(c => c.type === 'video' || c.type === 'image');
      if (mc) { const s = getSource(mc, t, W, H); if (s && s.w) { const k = Math.max(W / s.w, H / s.h) * 1.15; ctx.save(); ctx.filter = `blur(${40 * H / 1080}px) brightness(.65)`; ctx.drawImage(s.src, W / 2 - s.w * k / 2, H / 2 - s.h * k / 2, s.w * k, s.h * k); ctx.restore(); } }
    }
    for (const c of vis) { try { if (c.type === 'adjust') applyAdjust(ctx, c, t, W, H); else renderTracked(ctx, c, t, W, H); } catch (e) { console.error('render', c.type, e); } }
    ctx.restore();
  };

  /* ---------- preview canvas ---------- */
  E.init = () => {
    E.canvas = $('#preview'); E.ctx = E.canvas.getContext('2d');
    E.layout();
  };
  E.layout = () => {
    const P = S.project, box = $('#stage'); if (!box) return;
    const r = box.getBoundingClientRect(), aw = Math.max(50, r.width - 24), ah = Math.max(50, r.height - 24);
    const ar = P.w / P.h; let dw = aw, dh = aw / ar; if (dh > ah) { dh = ah; dw = ah * ar; }
    const wrap = $('#canvasWrap'); wrap.style.width = Math.floor(dw) + 'px'; wrap.style.height = Math.floor(dh) + 'px';
    const sc = Math.min(1, 1280 / Math.max(P.w, P.h)) * S.previewQuality;
    const cw = Math.max(64, Math.round(P.w * sc)), ch = Math.max(64, Math.round(P.h * sc));
    if (E.canvas.width !== cw || E.canvas.height !== ch) { E.canvas.width = cw; E.canvas.height = ch; }
    E.renderSoon(); Bus.emit('layout');
  };
  E.draw = () => { if (E.exporting) return; E.renderFrame(E.ctx, E.canvas.width, E.canvas.height, S.time); Bus.emit('drawn'); };
  E.renderSoon = () => { if (pending || S.playing) return; pending = true; requestAnimationFrame(() => { pending = false; E.draw(); }); };

  /* ---------- sync media with timeline ---------- */
  function clipGain(c, t) {
    const tr = getTrack(c.track); if (!tr || tr.muted || c.muted) return 0;
    if (t < c.start || t >= clipEnd(c)) return 0;
    const lt = t - c.start, rem = c.dur - lt; let v = c.volume;
    if (c.fadeIn > 0 && lt < c.fadeIn) v *= lt / c.fadeIn;
    if (c.fadeOut > 0 && rem < c.fadeOut) v *= rem / c.fadeOut;
    return v;
  }
  E.clipGain = clipGain;
  E.syncMedia = (t, playing) => {
    for (const c of S.project.clips) {
      if (c.type !== 'video' && c.type !== 'audio') continue;
      const ext = E.ext[c.id] || 0;
      const inWin = t >= c.start - 2.5 && t < clipEnd(c) + ext + 1;
      const r0 = E.els.get(c.id);
      if (!inWin) { if (r0 && (t < c.start - 8 || t > clipEnd(c) + 6)) disposeEl(c.id); else if (r0 && !r0.el.paused) r0.el.pause(); continue; }
      const r = ensureEl(c); if (!r) continue;
      const el = r.el, target = srcTime(c, t);
      const active = t >= c.start - 1e-3 && t < clipEnd(c) + ext;
      const trk = getTrack(c.track);
      const audible = clipGain(c, t) > 0;
      if (playing && active) {
        const rate = clamp(c.speed, 0.0625, 16); if (Math.abs(el.playbackRate - rate) > .001) el.playbackRate = rate;
        if (el.paused) { if (!el.seeking && Math.abs(el.currentTime - target) > .05) el.currentTime = target; el.play().catch(() => { }); }
        else if (!el.seeking && Math.abs(el.currentTime - target) > .3) el.currentTime = target;
      } else {
        if (!el.paused) el.pause();
        const want = playing ? c.in : target;
        if (!el.seeking && Math.abs(el.currentTime - want) > .04 && isFinite(want)) { try { el.currentTime = want; } catch (_) { } }
      }
      const gv = (trk && trk.kind === 'video' && trk.hidden && c.type === 'video') ? clipGain(c, t) : clipGain(c, t);
      r.gain.gain.value = gv;
      void audible;
    }
  };

  /* ---------- transport ---------- */
  E.play = () => {
    if (S.playing) return; const dur = projectDur(); if (dur <= 0) return toast('Add something to the timeline first');
    E.ac(); if (E.actx.state === 'suspended') E.actx.resume();
    if (S.time >= dur - 0.02) S.time = 0;
    S.playing = true; t0 = performance.now(); tStart = S.time;
    Bus.emit('play'); raf = requestAnimationFrame(loop);
  };
  E.pause = () => {
    if (!S.playing) return; S.playing = false; cancelAnimationFrame(raf);
    E.els.forEach(r => { try { r.el.pause(); } catch (_) { } });
    Bus.emit('play'); E.syncMedia(S.time, false); E.renderSoon();
  };
  E.toggle = () => S.playing ? E.pause() : E.play();
  E.seek = (t) => {
    t = Math.max(0, t); S.time = t;
    if (S.playing) { t0 = performance.now(); tStart = t; }
    E.syncMedia(t, S.playing); E.renderSoon(); Bus.emit('tick');
  };
  function loop() {
    if (!S.playing) return;
    const dur = projectDur(); let t = tStart + (performance.now() - t0) / 1000;
    if (t >= dur) {
      if (S.loop && !E.exporting) { t = 0; t0 = performance.now(); tStart = 0; S.time = 0; E.syncMedia(0, false); }
      else { S.time = dur; E.draw(); E.hooks.forEach(f => f(dur, true)); E.pause(); Bus.emit('tick'); return; }
    }
    S.time = t; E.syncMedia(t, true);
    E.draw(); E.hooks.forEach(f => f(t, false)); Bus.emit('tick');
    raf = requestAnimationFrame(loop);
  }

  /* frame-accurate async render (for gif/png/thumbnail) */
  function seekEl(el, t) {
    return new Promise(res => {
      let done = false; const f = () => { if (done) return; done = true; el.removeEventListener('seeked', f); res(); };
      el.addEventListener('seeked', f); try { el.currentTime = t; } catch (_) { } setTimeout(f, 2000);
      if (Math.abs(el.currentTime - t) < 0.001 && el.readyState >= 2) f();
    });
  }
  E.renderAt = async (t, ctx, W, H) => {
    const P = S.project, ps = [];
    for (const c of P.clips) {
      if (c.type !== 'video') continue; const ext = E.ext[c.id] || 0;
      if (t >= c.start - 1e-4 && t < clipEnd(c) + ext) { const r = ensureEl(c); if (r) { if (r.el.readyState < 1) await new Promise(rs => { r.el.addEventListener('loadedmetadata', rs, { once: true }); setTimeout(rs, 3000); }); ps.push(seekEl(r.el, srcTime(c, t))); } }
    }
    await Promise.all(ps);
    for (const c of P.clips) if (c.type === 'image') { const m = mediaOf(c); if (m) { const i = imgOf(m); if (!i && m.img) try { await m.img.decode(); } catch (_) { } } }
    E.renderFrame(ctx, W, H, t);
  };

  Bus.on('project', () => { E.rebuild(); E.renderSoon(); });
  Bus.on('edit', () => { E.rebuild(); E.renderSoon(); });
  return E;
})();
