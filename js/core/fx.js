/* VibeCut - filters, effects, transitions, animations */

/* ---------- scratch canvases ---------- */
const Scratch = {
  m: new Map(),
  get(key, w, h) {
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
    let o = this.m.get(key);
    if (!o) {
      if (this.m.size > 28) { const k = this.m.keys().next().value; this.m.delete(k); }
      const c = document.createElement('canvas'); o = { c, x: c.getContext('2d') }; this.m.set(key, o);
    }
    if (o.c.width !== w || o.c.height !== h) { o.c.width = w; o.c.height = h; }
    else { const x = o.x; x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.filter = 'none'; x.clearRect(0, 0, w, h); }
    return o;
  },
};
function copyOf(cv, w, h) {
  const o = Scratch.get('cp:' + w + 'x' + h, w, h);
  o.x.drawImage(cv, 0, 0, w, h); return o.c;
}

/* ---------- shapes ---------- */
const SHAPES = ['rect', 'round', 'circle', 'ellipse', 'heart', 'star', 'triangle', 'diamond', 'hexagon', 'arrow', 'cross'];
function shapePath(x, shape, cx, cy, w, h) {
  const hw = w / 2, hh = h / 2;
  x.beginPath();
  switch (shape) {
    case 'circle': { const r = Math.min(hw, hh); x.arc(cx, cy, r, 0, Math.PI * 2); break; }
    case 'ellipse': x.ellipse(cx, cy, hw, hh, 0, 0, Math.PI * 2); break;
    case 'round': { const r = Math.min(hw, hh) * 0.35; x.moveTo(cx - hw + r, cy - hh); x.arcTo(cx + hw, cy - hh, cx + hw, cy + hh, r); x.arcTo(cx + hw, cy + hh, cx - hw, cy + hh, r); x.arcTo(cx - hw, cy + hh, cx - hw, cy - hh, r); x.arcTo(cx - hw, cy - hh, cx + hw, cy - hh, r); x.closePath(); break; }
    case 'heart': {
      x.moveTo(cx, cy + hh * .95);
      x.bezierCurveTo(cx - hw * 1.25, cy + hh * .1, cx - hw * .95, cy - hh * .95, cx, cy - hh * .35);
      x.bezierCurveTo(cx + hw * .95, cy - hh * .95, cx + hw * 1.25, cy + hh * .1, cx, cy + hh * .95); x.closePath(); break;
    }
    case 'star': {
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? .42 : 1, a = -Math.PI / 2 + i * Math.PI / 5;
        const px = cx + Math.cos(a) * hw * r, py = cy + Math.sin(a) * hh * r;
        i ? x.lineTo(px, py) : x.moveTo(px, py);
      } x.closePath(); break;
    }
    case 'triangle': x.moveTo(cx, cy - hh); x.lineTo(cx + hw, cy + hh); x.lineTo(cx - hw, cy + hh); x.closePath(); break;
    case 'diamond': x.moveTo(cx, cy - hh); x.lineTo(cx + hw, cy); x.lineTo(cx, cy + hh); x.lineTo(cx - hw, cy); x.closePath(); break;
    case 'hexagon': for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; const px = cx + Math.cos(a) * hw, py = cy + Math.sin(a) * hh; i ? x.lineTo(px, py) : x.moveTo(px, py); } x.closePath(); break;
    case 'arrow': x.moveTo(cx - hw, cy - hh * .3); x.lineTo(cx + hw * .1, cy - hh * .3); x.lineTo(cx + hw * .1, cy - hh); x.lineTo(cx + hw, cy); x.lineTo(cx + hw * .1, cy + hh); x.lineTo(cx + hw * .1, cy + hh * .3); x.lineTo(cx - hw, cy + hh * .3); x.closePath(); break;
    case 'cross': { const t = .33; x.moveTo(cx - hw * t, cy - hh); x.lineTo(cx + hw * t, cy - hh); x.lineTo(cx + hw * t, cy - hh * t); x.lineTo(cx + hw, cy - hh * t); x.lineTo(cx + hw, cy + hh * t); x.lineTo(cx + hw * t, cy + hh * t); x.lineTo(cx + hw * t, cy + hh); x.lineTo(cx - hw * t, cy + hh); x.lineTo(cx - hw * t, cy + hh * t); x.lineTo(cx - hw, cy + hh * t); x.lineTo(cx - hw, cy - hh * t); x.lineTo(cx - hw * t, cy - hh * t); x.closePath(); break; }
    default: x.rect(cx - hw, cy - hh, w, h);
  }
}

/* ---------- filter presets ---------- */
const FILTERS = {
  none: { name: 'Original', p: {} },
  vivid: { name: 'Vivid', p: { saturate: 45, contrast: 12 } },
  cinema: { name: 'Cinematic', p: { contrast: 18, saturate: -12, brightness: -4, temp: -18 } },
  tealorange: { name: 'Teal & Orange', p: { contrast: 14, saturate: 22, hue: -8, temp: 24 } },
  bw: { name: 'B&W', p: { gray: 100, contrast: 10 } },
  noir: { name: 'Noir', p: { gray: 100, contrast: 45, brightness: -12 } },
  vintage: { name: 'Vintage', p: { sepia: 45, contrast: -8, saturate: -15, temp: 20 } },
  warm: { name: 'Warm', p: { temp: 40, saturate: 10, brightness: 4 } },
  cool: { name: 'Cool', p: { temp: -40, saturate: 6 } },
  faded: { name: 'Faded', p: { contrast: -22, brightness: 10, saturate: -25 } },
  dreamy: { name: 'Dreamy', p: { brightness: 12, contrast: -12, saturate: 25, blur: 1.2 } },
  sunset: { name: 'Sunset', p: { temp: 55, saturate: 35, hue: -10, contrast: 8 } },
  cyber: { name: 'Cyberpunk', p: { hue: 285, saturate: 70, contrast: 22 } },
  pastel: { name: 'Pastel', p: { brightness: 14, saturate: -10, contrast: -18 } },
  matte: { name: 'Matte', p: { contrast: -14, brightness: 6, saturate: -18 } },
  clarendon: { name: 'Clarendon', p: { contrast: 22, saturate: 30, brightness: 6, temp: -8 } },
  golden: { name: 'Golden Hour', p: { temp: 48, brightness: 8, saturate: 22, sepia: 12 } },
  moody: { name: 'Moody', p: { contrast: 20, brightness: -14, saturate: -20, temp: -10 } },
  polaroid: { name: 'Polaroid', p: { contrast: 8, saturate: -8, sepia: 20, brightness: 8, temp: 15 } },
  neon: { name: 'Neon Night', p: { hue: 200, saturate: 90, contrast: 30, brightness: -10 } },
  toxic: { name: 'Toxic', p: { hue: 80, saturate: 60, contrast: 15 } },
  rose: { name: 'Rosé', p: { hue: -20, saturate: 25, brightness: 8, temp: 12 } },
  negative: { name: 'Negative', p: { invert: 100 } },
  sketch: { name: 'High Key', p: { brightness: 28, contrast: 26, saturate: -30 } },
};

function effectiveFilter(clip) {
  const f = clip.filter, pr = (FILTERS[f.preset] || FILTERS.none).p, a = (f.amt ?? 100) / 100;
  const o = {};
  for (const k of ['brightness', 'contrast', 'saturate', 'hue', 'blur', 'sepia', 'gray', 'temp', 'invert']) o[k] = (f[k] || 0) + (pr[k] || 0) * a;
  return o;
}
function filterCSS(f, H) {
  const s = [];
  if (f.brightness) s.push(`brightness(${Math.max(0, 1 + f.brightness / 100)})`);
  if (f.contrast) s.push(`contrast(${Math.max(0, 1 + f.contrast / 100)})`);
  if (f.saturate) s.push(`saturate(${Math.max(0, 1 + f.saturate / 100)})`);
  if (f.hue) s.push(`hue-rotate(${f.hue}deg)`);
  if (f.sepia) s.push(`sepia(${clamp(f.sepia / 100, 0, 1)})`);
  if (f.gray) s.push(`grayscale(${clamp(f.gray / 100, 0, 1)})`);
  if (f.invert) s.push(`invert(${clamp(f.invert / 100, 0, 1)})`);
  if (f.blur > 0.05) s.push(`blur(${(f.blur * H / 1080).toFixed(2)}px)`);
  return s.length ? s.join(' ') : 'none';
}

/* ---------- effects ---------- */
let _noise = null;
function noiseTiles() {
  if (_noise) return _noise;
  _noise = [];
  for (let k = 0; k < 4; k++) {
    const c = document.createElement('canvas'); c.width = c.height = 192;
    const x = c.getContext('2d'), d = x.createImageData(192, 192);
    for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
    x.putImageData(d, 0, 0); _noise.push(c);
  }
  return _noise;
}
let _scan = null;
function scanPattern(x) {
  if (!_scan) { _scan = document.createElement('canvas'); _scan.width = 4; _scan.height = 4; const c = _scan.getContext('2d'); c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(0, 0, 4, 1); }
  return x.createPattern(_scan, 'repeat');
}
const ctxOf = (cv) => cv.getContext('2d');
function stripWarp(cv, w, h, amp, freq, speed, t, step = 6) {
  const x = ctxOf(cv), cp = copyOf(cv, w, h); step = Math.max(2, Math.round(step * h / 1080));
  x.clearRect(0, 0, w, h);
  for (let y = 0; y < h; y += step) x.drawImage(cp, 0, y, w, step, Math.sin(y * freq + t * speed) * amp, y, w, step);
}
function particles(cv, w, h, t, n, draw) { const x = ctxOf(cv); x.save(); for (let i = 0; i < n; i++) draw(x, i, hash(i * 1.37), hash(i * 7.91 + 3), hash(i * 3.11 + 9)); x.restore(); }

const FX = {
  blur: { name: 'Blur', icon: '🌫️', cat: 'Basic', def: 40, run(cv, w, h, a) { const x = ctxOf(cv), cp = copyOf(cv, w, h); x.save(); x.clearRect(0, 0, w, h); x.filter = `blur(${(a * 28 * h / 1080).toFixed(1)}px)`; x.drawImage(cp, 0, 0); x.restore(); } },
  vignette: { name: 'Vignette', icon: '⚫', cat: 'Basic', def: 60, run(cv, w, h, a) { const x = ctxOf(cv); x.save(); x.globalCompositeOperation = 'source-atop'; const g = x.createRadialGradient(w / 2, h / 2, Math.min(w, h) * .25, w / 2, h / 2, Math.hypot(w, h) * .55); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${a * .95})`); x.fillStyle = g; x.fillRect(0, 0, w, h); x.restore(); } },
  grain: { name: 'Film Grain', icon: '🎞️', cat: 'Retro', def: 50, run(cv, w, h, a, t) { const x = ctxOf(cv), n = noiseTiles()[Math.floor(t * 24) % 4]; x.save(); x.globalCompositeOperation = 'soft-light'; x.globalAlpha = a * .9; const p = x.createPattern(n, 'repeat'); x.translate(hash(Math.floor(t * 24)) * 190, hash(Math.floor(t * 24) + 5) * 190); x.fillStyle = p; x.fillRect(-190, -190, w + 380, h + 380); x.restore(); } },
  glitch: { name: 'Glitch', icon: '📺', cat: 'Glitch', def: 60, run(cv, w, h, a, t) {
    const s = Math.floor(t * 14); if (hash(s * 1.7) < .3) return; const x = ctxOf(cv), cp = copyOf(cv, w, h); const n = 2 + Math.floor(a * 9);
    for (let i = 0; i < n; i++) { const y = hash(s * 7 + i) * h, sh = (.01 + hash(s * 3 + i) * .08) * h, dx = (hash(s + i * 13) - .5) * w * .22 * a; x.clearRect(0, y, w, sh); x.drawImage(cp, 0, y, w, sh, dx, y, w, sh); }
    FX.rgb.run(cv, w, h, a * .5, t); } },
  rgb: { name: 'RGB Split', icon: '🔴', cat: 'Glitch', def: 50, run(cv, w, h, a, t) {
    const x = ctxOf(cv), cp = copyOf(cv, w, h), d = a * w * .018 + 1; const L = Scratch.get('rgbL:' + w + 'x' + h, w, h);
    x.save(); x.clearRect(0, 0, w, h); x.globalCompositeOperation = 'lighter';
    [['#ff0000', -d], ['#00ff00', 0], ['#0000ff', d]].forEach(([col, dx]) => {
      L.x.globalCompositeOperation = 'source-over'; L.x.clearRect(0, 0, w, h); L.x.drawImage(cp, dx - 2, 0, w + 4, h); L.x.globalCompositeOperation = 'multiply'; L.x.fillStyle = col; L.x.fillRect(0, 0, w, h); x.drawImage(L.c, 0, 0);
    }); x.restore(); } },
  pixelate: { name: 'Pixelate', icon: '🟦', cat: 'Basic', def: 40, run(cv, w, h, a) { const x = ctxOf(cv), b = Math.max(2, (4 + a * 60) * h / 1080), sw = Math.max(1, Math.round(w / b)), sh = Math.max(1, Math.round(h / b)); const s = Scratch.get('px:' + sw + 'x' + sh, sw, sh); s.x.drawImage(cv, 0, 0, sw, sh); x.save(); x.clearRect(0, 0, w, h); x.imageSmoothingEnabled = false; x.drawImage(s.c, 0, 0, sw, sh, 0, 0, w, h); x.restore(); } },
  mirror: { name: 'Mirror', icon: '🪞', cat: 'Basic', def: 100, run(cv, w, h) { const x = ctxOf(cv), cp = copyOf(cv, w, h); x.save(); x.translate(w, 0); x.scale(-1, 1); x.drawImage(cp, 0, 0, w / 2, h, 0, 0, w / 2, h); x.restore(); } },
  kaleido: { name: 'Kaleidoscope', icon: '🔷', cat: 'Basic', def: 100, run(cv, w, h) { const x = ctxOf(cv), cp = copyOf(cv, w, h), qw = w / 2, qh = h / 2; x.save(); x.clearRect(0, 0, w, h); for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { x.save(); x.translate(sx < 0 ? w : 0, sy < 0 ? h : 0); x.scale(sx, sy); x.drawImage(cp, 0, 0, w, h, 0, 0, qw, qh); x.restore(); } x.restore(); } },
  vhs: { name: 'VHS', icon: '📼', cat: 'Retro', def: 60, run(cv, w, h, a, t) { stripWarp(cv, w, h, a * 5 * w / 1920, .04, 9, t, 6); FX.rgb.run(cv, w, h, a * .45, t); const x = ctxOf(cv); x.save(); x.globalCompositeOperation = 'source-atop'; x.fillStyle = scanPattern(x); x.globalAlpha = a; x.scale(Math.max(1, h / 1080), Math.max(1, h / 1080)); x.fillRect(0, 0, w, h); x.restore(); FX.grain.run(cv, w, h, a * .6, t); } },
  bloom: { name: 'Glow', icon: '✨', cat: 'Light', def: 55, run(cv, w, h, a) { const x = ctxOf(cv), cp = copyOf(cv, w, h); x.save(); x.globalCompositeOperation = 'screen'; x.globalAlpha = a * .85; x.filter = `blur(${(14 * h / 1080).toFixed(1)}px) brightness(1.25)`; x.drawImage(cp, 0, 0); x.restore(); } },
  flash: { name: 'Flash', icon: '⚡', cat: 'Light', def: 60, run(cv, w, h, a, t) { const x = ctxOf(cv), p = Math.pow(Math.max(0, Math.sin(t * 6)), 8); x.save(); x.globalCompositeOperation = 'source-atop'; x.fillStyle = `rgba(255,255,255,${a * p})`; x.fillRect(0, 0, w, h); x.restore(); } },
  strobe: { name: 'Strobe', icon: '💡', cat: 'Light', def: 50, run(cv, w, h, a, t) { if (Math.floor(t * 10) % 2) return; const x = ctxOf(cv); x.save(); x.globalCompositeOperation = 'source-atop'; x.fillStyle = `rgba(255,255,255,${a * .8})`; x.fillRect(0, 0, w, h); x.restore(); } },
  shake: { name: 'Shake', icon: '📳', cat: 'Motion', def: 50, run(cv, w, h, a, t) { const x = ctxOf(cv), cp = copyOf(cv, w, h), s = Math.floor(t * 30); x.save(); x.clearRect(0, 0, w, h); x.translate(w / 2 + (hash(s) - .5) * a * w * .05, h / 2 + (hash(s + 9) - .5) * a * h * .05); x.rotate((hash(s + 3) - .5) * a * .04); x.scale(1.08, 1.08); x.drawImage(cp, -w / 2, -h / 2); x.restore(); } },
  pulse: { name: 'Zoom Pulse', icon: '💓', cat: 'Motion', def: 50, run(cv, w, h, a, t) { const x = ctxOf(cv), cp = copyOf(cv, w, h), k = 1 + a * .14 * Math.pow(Math.max(0, Math.sin(t * Math.PI * 2 * 1.5)), 3); x.save(); x.clearRect(0, 0, w, h); x.translate(w / 2, h / 2); x.scale(k, k); x.drawImage(cp, -w / 2, -h / 2); x.restore(); } },
  wave: { name: 'Wave', icon: '🌊', cat: 'Motion', def: 50, run(cv, w, h, a, t) { stripWarp(cv, w, h, a * w * .025, .018, 4, t, 5); } },
  leak: { name: 'Light Leak', icon: '🌅', cat: 'Light', def: 60, run(cv, w, h, a, t) { const x = ctxOf(cv); x.save(); x.globalCompositeOperation = 'screen'; const cx = w * (.5 + .45 * Math.sin(t * .7)), cy = h * (.5 + .3 * Math.cos(t * .5)); const g = x.createRadialGradient(cx, cy, 0, cx, cy, w * .6); g.addColorStop(0, `rgba(255,150,40,${a * .85})`); g.addColorStop(.5, `rgba(255,60,90,${a * .35})`); g.addColorStop(1, 'rgba(255,0,100,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.restore(); } },
  bars: { name: 'Cinema Bars', icon: '🎬', cat: 'Basic', def: 70, run(cv, w, h, a) { const x = ctxOf(cv), b = h * .15 * a; x.save(); x.fillStyle = '#000'; x.fillRect(0, 0, w, b); x.fillRect(0, h - b, w, b); x.restore(); } },
  oldfilm: { name: 'Old Film', icon: '🎥', cat: 'Retro', def: 60, run(cv, w, h, a, t) {
    const x = ctxOf(cv), cp = copyOf(cv, w, h); x.save(); x.clearRect(0, 0, w, h); x.filter = `sepia(${.75 * a}) contrast(${1 + .15 * a}) brightness(${1 - .05 * a})`; x.drawImage(cp, 0, 0); x.restore();
    FX.vignette.run(cv, w, h, a * .8, t); FX.grain.run(cv, w, h, a, t);
    x.save(); x.globalCompositeOperation = 'source-atop'; const s = Math.floor(t * 18); for (let i = 0; i < 3; i++) { if (hash(s + i * 5) > .5) { x.fillStyle = `rgba(255,255,255,${.25 * a})`; x.fillRect(hash(s * 3 + i) * w, 0, Math.max(1, w / 900), h); } } x.fillStyle = `rgba(255,240,200,${(hash(s) - .5) * .08 * a})`; x.fillRect(0, 0, w, h); x.restore(); } },
  invert: { name: 'Invert', icon: '🔄', cat: 'Basic', def: 100, run(cv, w, h, a) { const x = ctxOf(cv), cp = copyOf(cv, w, h); x.save(); x.clearRect(0, 0, w, h); x.filter = `invert(${a})`; x.drawImage(cp, 0, 0); x.restore(); } },
  snow: { name: 'Snow', icon: '❄️', cat: 'Particles', def: 60, run(cv, w, h, a, t) { const n = Math.round(30 + a * 140); particles(cv, w, h, t, n, (x, i, r1, r2, r3) => { const sp = .04 + r3 * .08, y = ((r2 + t * sp) % 1) * h, px = (r1 + Math.sin(t * .6 + i) * .02) * w; x.fillStyle = `rgba(255,255,255,${.5 + r3 * .5})`; x.beginPath(); x.arc(px, y, (1.5 + r3 * 4) * h / 1080, 0, 7); x.fill(); }); } },
  rain: { name: 'Rain', icon: '🌧️', cat: 'Particles', def: 60, run(cv, w, h, a, t) { const n = Math.round(60 + a * 260); particles(cv, w, h, t, n, (x, i, r1, r2, r3) => { const sp = .9 + r3 * .6, y = ((r2 + t * sp) % 1) * h, px = r1 * w; x.strokeStyle = `rgba(200,220,255,${.2 + r3 * .3})`; x.lineWidth = Math.max(1, h / 800); x.beginPath(); x.moveTo(px, y); x.lineTo(px - h * .006, y + h * .035 * (.6 + r3)); x.stroke(); }); } },
  confetti: { name: 'Confetti', icon: '🎉', cat: 'Particles', def: 60, run(cv, w, h, a, t) { const cols = ['#ff3d81', '#ffd400', '#00e5d4', '#7c5cff', '#ff7a00', '#3dff7a']; const n = Math.round(30 + a * 120); particles(cv, w, h, t, n, (x, i, r1, r2, r3) => { const sp = .12 + r3 * .2, y = ((r2 + t * sp) % 1) * h, px = (r1 + Math.sin(t * 2 + i) * .03) * w, s = (6 + r3 * 10) * h / 1080; x.save(); x.translate(px, y); x.rotate(t * (2 + r3 * 4) + i); x.scale(1, Math.abs(Math.cos(t * 3 + i))); x.fillStyle = cols[i % cols.length]; x.fillRect(-s / 2, -s / 3, s, s * .66); x.restore(); }); } },
  sparkle: { name: 'Sparkle', icon: '🌟', cat: 'Particles', def: 60, run(cv, w, h, a, t) { const n = Math.round(10 + a * 40); particles(cv, w, h, t, n, (x, i, r1, r2, r3) => { const tw = Math.max(0, Math.sin(t * (2 + r3 * 3) + i * 5)); if (tw < .05) return; const s = (4 + r3 * 14) * tw * h / 1080, px = r1 * w, py = r2 * h; x.fillStyle = `rgba(255,250,210,${tw})`; x.beginPath(); x.moveTo(px, py - s); x.quadraticCurveTo(px, py, px + s, py); x.quadraticCurveTo(px, py, px, py + s); x.quadraticCurveTo(px, py, px - s, py); x.quadraticCurveTo(px, py, px, py - s); x.fill(); }); } },
};

/* ---------- transitions ---------- */
function drawT(c, cv, o = {}) {
  if (!cv) return; const W = cv.width, H = cv.height;
  c.save(); c.globalAlpha = o.a ?? 1; if (o.blur) c.filter = `blur(${o.blur}px)`;
  c.translate(W / 2 + (o.dx || 0), H / 2 + (o.dy || 0)); if (o.rot) c.rotate(o.rot); c.scale(o.sx ?? 1, o.sy ?? o.sx ?? 1); c.drawImage(cv, -W / 2, -H / 2); c.restore();
}
function tri(p) { return 1 - Math.abs(p * 2 - 1); }
function clipRect(c, x, y, w, h, fn) { c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); fn(); c.restore(); }
const slide = (dx, dy, push) => (c, A, B, p, W, H) => { const e = Ease.inOut(p); if (A) drawT(c, A, { dx: push ? -dx * W * e : 0, dy: push ? -dy * H * e : 0 }); drawT(c, B, { dx: dx * W * (1 - e), dy: dy * H * (1 - e) }); };
const wipe = (dir) => (c, A, B, p, W, H) => { const e = Ease.inOut(p); if (A) c.drawImage(A, 0, 0); const r = { L: [0, 0, W * e, H], R: [W * (1 - e), 0, W * e, H], U: [0, 0, W, H * e], D: [0, H * (1 - e), W, H * e] }[dir]; clipRect(c, ...r, () => c.drawImage(B, 0, 0)); };
const shapeReveal = (shape, mul) => (c, A, B, p, W, H) => { const e = Ease.inOut(p); if (A) c.drawImage(A, 0, 0); c.save(); const R = Math.hypot(W, H) * mul * e; shapePath(c, shape, W / 2, H / 2, R, R); c.clip(); c.drawImage(B, 0, 0); c.restore(); };
const TRANS = {
  dissolve: { name: 'Dissolve', icon: '🌗', cat: 'Basic', fn(c, A, B, p) { if (A) c.drawImage(A, 0, 0); c.globalAlpha = p; c.drawImage(B, 0, 0); c.globalAlpha = 1; } },
  dip: { name: 'Dip to Black', icon: '⬛', cat: 'Basic', fn(c, A, B, p, W, H) { if (p < .5) A && c.drawImage(A, 0, 0); else c.drawImage(B, 0, 0); c.fillStyle = `rgba(0,0,0,${tri(p)})`; c.fillRect(0, 0, W, H); } },
  dipw: { name: 'Dip to White', icon: '⬜', cat: 'Basic', fn(c, A, B, p, W, H) { if (p < .5) A && c.drawImage(A, 0, 0); else c.drawImage(B, 0, 0); c.fillStyle = `rgba(255,255,255,${tri(p)})`; c.fillRect(0, 0, W, H); } },
  flash: { name: 'Flash', icon: '⚡', cat: 'Basic', fn(c, A, B, p, W, H) { TRANS.dissolve.fn(c, A, B, p); c.fillStyle = `rgba(255,255,255,${Math.pow(tri(p), 2)})`; c.fillRect(0, 0, W, H); } },
  burn: { name: 'Film Burn', icon: '🔥', cat: 'Basic', fn(c, A, B, p, W, H) { TRANS.dissolve.fn(c, A, B, p); c.save(); c.globalCompositeOperation = 'screen'; const g = c.createRadialGradient(W * p, H / 2, 0, W * p, H / 2, W * .7); g.addColorStop(0, `rgba(255,200,80,${tri(p)})`); g.addColorStop(.5, `rgba(255,70,20,${tri(p) * .7})`); g.addColorStop(1, 'rgba(255,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H); c.restore(); } },
  slideL: { name: 'Slide Right', icon: '➡️', cat: 'Slide', fn: slide(-1, 0, false) },
  slideR: { name: 'Slide Left', icon: '⬅️', cat: 'Slide', fn: slide(1, 0, false) },
  slideU: { name: 'Slide Down', icon: '⬇️', cat: 'Slide', fn: slide(0, -1, false) },
  slideD: { name: 'Slide Up', icon: '⬆️', cat: 'Slide', fn: slide(0, 1, false) },
  pushL: { name: 'Push Right', icon: '⏩', cat: 'Slide', fn: slide(-1, 0, true) },
  pushR: { name: 'Push Left', icon: '⏪', cat: 'Slide', fn: slide(1, 0, true) },
  pushU: { name: 'Push Down', icon: '⏬', cat: 'Slide', fn: slide(0, -1, true) },
  pushD: { name: 'Push Up', icon: '⏫', cat: 'Slide', fn: slide(0, 1, true) },
  wipeL: { name: 'Wipe Right', icon: '▶️', cat: 'Wipe', fn: wipe('L') },
  wipeR: { name: 'Wipe Left', icon: '◀️', cat: 'Wipe', fn: wipe('R') },
  wipeU: { name: 'Wipe Down', icon: '🔽', cat: 'Wipe', fn: wipe('U') },
  wipeD: { name: 'Wipe Up', icon: '🔼', cat: 'Wipe', fn: wipe('D') },
  circle: { name: 'Iris Circle', icon: '⭕', cat: 'Wipe', fn: shapeReveal('circle', 1.05) },
  heart: { name: 'Heart', icon: '💖', cat: 'Wipe', fn: shapeReveal('heart', 1.5) },
  star: { name: 'Star', icon: '⭐', cat: 'Wipe', fn: shapeReveal('star', 1.8) },
  diamond: { name: 'Diamond', icon: '🔶', cat: 'Wipe', fn: shapeReveal('diamond', 1.6) },
  clock: { name: 'Clock Wipe', icon: '🕐', cat: 'Wipe', fn(c, A, B, p, W, H) { const e = Ease.inOut(p); if (A) c.drawImage(A, 0, 0); c.save(); c.beginPath(); c.moveTo(W / 2, H / 2); c.arc(W / 2, H / 2, Math.hypot(W, H), -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * e); c.closePath(); c.clip(); c.drawImage(B, 0, 0); c.restore(); } },
  barn: { name: 'Barn Doors', icon: '🚪', cat: 'Wipe', fn(c, A, B, p, W, H) { const e = Ease.inOut(p); if (A) c.drawImage(A, 0, 0); clipRect(c, W / 2 * (1 - e), 0, W * e, H, () => c.drawImage(B, 0, 0)); } },
  blinds: { name: 'Blinds', icon: '🪟', cat: 'Wipe', fn(c, A, B, p, W, H) { if (A) c.drawImage(A, 0, 0); const n = 8, sw = W / n, e = Ease.inOut(p); for (let i = 0; i < n; i++) clipRect(c, i * sw, 0, sw * e, H, () => c.drawImage(B, 0, 0)); } },
  zoomIn: { name: 'Zoom In', icon: '🔍', cat: 'Zoom', fn(c, A, B, p) { const e = Ease.inOut(p); drawT(c, A, { sx: 1 + e * 1.2, a: 1 - e }); drawT(c, B, { sx: .6 + .4 * e, a: e }); } },
  zoomOut: { name: 'Zoom Out', icon: '🔎', cat: 'Zoom', fn(c, A, B, p) { const e = Ease.inOut(p); drawT(c, A, { sx: 1 - .4 * e, a: 1 - e }); drawT(c, B, { sx: 1.7 - .7 * e, a: e }); } },
  spin: { name: 'Spin', icon: '🌀', cat: 'Zoom', fn(c, A, B, p) { const e = Ease.inOut(p); drawT(c, A, { rot: e * 1.6, sx: 1 - .5 * e, a: 1 - e }); drawT(c, B, { rot: -(1 - e) * 1.6, sx: .5 + .5 * e, a: e }); } },
  flip: { name: 'Flip', icon: '🔃', cat: 'Zoom', fn(c, A, B, p) { if (p < .5) drawT(c, A, { sx: Math.max(.001, 1 - 2 * p), sy: 1 }); else drawT(c, B, { sx: Math.max(.001, 2 * p - 1), sy: 1 }); c.globalAlpha = 1; } },
  blur: { name: 'Blur', icon: '💨', cat: 'Zoom', fn(c, A, B, p, W, H) { const b = tri(p) * 28 * H / 1080; drawT(c, A, { blur: b * (p), a: 1 }); drawT(c, B, { blur: b * (1 - p), a: p }); } },
  whip: { name: 'Whip Pan', icon: '🏎️', cat: 'Zoom', fn(c, A, B, p, W, H) { const e = Ease.inOut(p), b = tri(p) * 40 * H / 1080; drawT(c, A, { dx: -W * e, blur: b }); drawT(c, B, { dx: W * (1 - e), blur: b }); } },
  pixel: { name: 'Pixelate', icon: '🔳', cat: 'Glitch', fn(c, A, B, p, W, H) { const q = tri(p), b = 1 + q * 70, sw = Math.max(2, Math.round(W / b)), sh = Math.max(2, Math.round(H / b)); const s = Scratch.get('tp:' + sw, sw, sh); const m = Scratch.get('tpm:' + sw, sw, sh); if (A) s.x.drawImage(A, 0, 0, sw, sh); m.x.drawImage(B, 0, 0, sw, sh); s.x.globalAlpha = p; s.x.drawImage(m.c, 0, 0); c.save(); c.imageSmoothingEnabled = false; c.drawImage(s.c, 0, 0, sw, sh, 0, 0, W, H); c.restore(); } },
  glitch: { name: 'Glitch', icon: '📺', cat: 'Glitch', fn(c, A, B, p, W, H, t) { const base = p < .5 ? A : B, other = p < .5 ? B : A, q = tri(p), s = Math.floor(p * 18) + Math.floor(t * 3); if (base) c.drawImage(base, 0, 0); for (let i = 0; i < 9; i++) { const y = hash(s * 5 + i) * H, sh = (.02 + hash(s + i * 3) * .1) * H, dx = (hash(s * 2 + i) - .5) * W * .4 * q, src = (hash(s + i * 11) > .5 ? other : base); if (src) { c.save(); c.beginPath(); c.rect(0, y, W, sh); c.clip(); c.drawImage(src, dx, 0); c.restore(); } } } },
  shatter: { name: 'Checker', icon: '🏁', cat: 'Glitch', fn(c, A, B, p, W, H) { if (A) c.drawImage(A, 0, 0); const n = 8, cw = W / n, ch = H / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const d = (i + j) / (n * 2), k = clamp((p * 1.6 - d) / .4, 0, 1); if (k <= 0) continue; clipRect(c, i * cw + cw * (1 - k) / 2, j * ch + ch * (1 - k) / 2, cw * k, ch * k, () => c.drawImage(B, 0, 0)); } } },
};
// 'none' handled by engine

/* ---------- animations (in / out / loop) ---------- */
const M0 = () => ({ dx: 0, dy: 0, sx: 1, sy: 1, rot: 0, alpha: 1, blur: 0 });
const ANIM_IN = {
  fade: { name: 'Fade', icon: '🌫️', fn: p => ({ alpha: p }) },
  zoomIn: { name: 'Zoom In', icon: '🔍', fn: p => { const e = Ease.out(p); return { alpha: e, sx: lerp(.3, 1, e), sy: lerp(.3, 1, e) }; } },
  zoomOut: { name: 'Zoom Out', icon: '🔎', fn: p => { const e = Ease.out(p); return { alpha: e, sx: lerp(1.7, 1, e), sy: lerp(1.7, 1, e) }; } },
  slideL: { name: 'Slide Right', icon: '➡️', fn: p => ({ dx: -(1 - Ease.out(p)) * .6, alpha: Math.min(1, p * 3) }) },
  slideR: { name: 'Slide Left', icon: '⬅️', fn: p => ({ dx: (1 - Ease.out(p)) * .6, alpha: Math.min(1, p * 3) }) },
  slideU: { name: 'Slide Down', icon: '⬇️', fn: p => ({ dy: -(1 - Ease.out(p)) * .6, alpha: Math.min(1, p * 3) }) },
  slideD: { name: 'Slide Up', icon: '⬆️', fn: p => ({ dy: (1 - Ease.out(p)) * .6, alpha: Math.min(1, p * 3) }) },
  rise: { name: 'Rise', icon: '🎈', fn: p => ({ dy: (1 - Ease.out(p)) * .12, alpha: p }) },
  drop: { name: 'Drop', icon: '🪂', fn: p => ({ dy: -(1 - Ease.out(p)) * .12, alpha: p }) },
  spin: { name: 'Spin', icon: '🌀', fn: p => { const e = Ease.out(p); return { rot: lerp(-200, 0, e), sx: e, sy: e, alpha: Math.min(1, p * 3) }; } },
  bounce: { name: 'Bounce', icon: '🏀', fn: p => { const e = Ease.bounce(p); return { sx: e, sy: e, alpha: Math.min(1, p * 5) }; } },
  pop: { name: 'Pop', icon: '💥', fn: p => { const e = Ease.back(p); return { sx: Math.max(0, e), sy: Math.max(0, e), alpha: Math.min(1, p * 6) }; } },
  elastic: { name: 'Elastic', icon: '🪀', fn: p => { const e = Ease.elastic(p); return { sx: e, sy: e, alpha: Math.min(1, p * 6) }; } },
  flip: { name: 'Flip', icon: '🔃', fn: p => ({ sx: Math.max(.001, Ease.out(p)), alpha: Math.min(1, p * 4) }) },
  blur: { name: 'Blur In', icon: '💨', fn: p => ({ blur: (1 - Ease.out(p)) * 30, alpha: p }) },
  glitch: { name: 'Glitch', icon: '📺', fn: p => { const s = Math.floor(p * 14); const q = 1 - p; return { dx: (hash(s) - .5) * .08 * q, dy: (hash(s + 4) - .5) * .03 * q, alpha: hash(s + 9) > q * .6 ? 1 : .2 }; } },
  typewriter: { name: 'Typewriter', icon: '⌨️', fn: p => ({ alpha: 1 }), text: true },
  words: { name: 'Word by Word', icon: '💬', fn: p => ({ alpha: 1 }), text: true },
};
const ANIM_LOOP = {
  pulse: { name: 'Pulse', icon: '💓', fn: (lt, sp) => { const k = 1 + .06 * Math.sin(lt * 6 * sp); return { sx: k, sy: k }; } },
  heartbeat: { name: 'Heartbeat', icon: '❤️', fn: (lt, sp) => { const k = 1 + .1 * Math.pow(Math.max(0, Math.sin(lt * 7 * sp)), 6); return { sx: k, sy: k }; } },
  float: { name: 'Float', icon: '🎈', fn: (lt, sp) => ({ dy: .015 * Math.sin(lt * 2.5 * sp) }) },
  swing: { name: 'Swing', icon: '🪁', fn: (lt, sp) => ({ rot: 7 * Math.sin(lt * 3 * sp) }) },
  wobble: { name: 'Wobble', icon: '🥴', fn: (lt, sp) => ({ rot: 4 * Math.sin(lt * 9 * sp), dx: .006 * Math.sin(lt * 9 * sp) }) },
  spin: { name: 'Spin', icon: '🌀', fn: (lt, sp) => ({ rot: lt * 90 * sp }) },
  shake: { name: 'Shake', icon: '📳', fn: (lt, sp) => { const s = Math.floor(lt * 24 * sp); return { dx: (hash(s) - .5) * .02, dy: (hash(s + 5) - .5) * .02, rot: (hash(s + 8) - .5) * 3 }; } },
  blink: { name: 'Blink', icon: '👀', fn: (lt, sp) => ({ alpha: .35 + .65 * Math.abs(Math.sin(lt * 4 * sp)) }) },
  rubber: { name: 'Rubber', icon: '🪀', fn: (lt, sp) => { const k = Math.sin(lt * 6 * sp); return { sx: 1 + .08 * k, sy: 1 - .08 * k }; } },
  kenburns: { name: 'Ken Burns In', icon: '🔭', fn: (lt, sp, c) => { const k = 1 + .18 * (lt / c.dur); return { sx: k, sy: k }; } },
  kenburnsOut: { name: 'Ken Burns Out', icon: '🔬', fn: (lt, sp, c) => { const k = 1.18 - .18 * (lt / c.dur); return { sx: k, sy: k }; } },
  pan: { name: 'Slow Pan', icon: '↔️', fn: (lt, sp, c) => { const k = 1.12; return { sx: k, sy: k, dx: .05 - .1 * (lt / c.dur) }; } },
};
function mergeMods(m, q) {
  if (!q) return m;
  if (q.dx) m.dx += q.dx; if (q.dy) m.dy += q.dy; if (q.rot) m.rot += q.rot;
  if (q.sx != null) m.sx *= q.sx; if (q.sy != null) m.sy *= q.sy; if (q.alpha != null) m.alpha *= q.alpha;
  if (q.blur) m.blur = Math.max(m.blur, q.blur);
  return m;
}
function animMods(c, lt) {
  const m = M0();
  const ai = c.animIn, ao = c.animOut, al = c.animLoop;
  if (ai.type !== 'none' && ANIM_IN[ai.type] && lt < ai.dur) mergeMods(m, ANIM_IN[ai.type].fn(clamp(lt / ai.dur, 0, 1), c));
  if (ao.type !== 'none' && ANIM_IN[ao.type] && lt > c.dur - ao.dur) mergeMods(m, ANIM_IN[ao.type].fn(clamp(1 - (lt - (c.dur - ao.dur)) / ao.dur, 0, 1), c));
  if (al.type !== 'none' && ANIM_LOOP[al.type]) mergeMods(m, ANIM_LOOP[al.type].fn(lt, al.speed || 1, c));
  return m;
}

const BLENDS = [['source-over', 'Normal'], ['multiply', 'Multiply'], ['screen', 'Screen'], ['overlay', 'Overlay'], ['soft-light', 'Soft Light'], ['hard-light', 'Hard Light'], ['lighten', 'Lighten'], ['darken', 'Darken'], ['color-dodge', 'Color Dodge'], ['color-burn', 'Color Burn'], ['difference', 'Difference'], ['exclusion', 'Exclusion'], ['hue', 'Hue'], ['saturation', 'Saturation'], ['color', 'Color'], ['luminosity', 'Luminosity'], ['lighter', 'Add']];
