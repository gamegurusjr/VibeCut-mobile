/* VibeCut - generated preview thumbnails for effect / transition / animation cards */
const Thumbs = (() => {
  const T = {}, cache = {}, W = 176, H = 110;

  function scene(kind) {
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
    if (kind === 0) {
      const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#3f8fe8'); g.addColorStop(.62, '#f3cf9a'); g.addColorStop(1, '#f08a5d'); x.fillStyle = g; x.fillRect(0, 0, W, H);
      x.fillStyle = '#fff3b8'; x.beginPath(); x.arc(W * .72, H * .3, 13, 0, 7); x.fill();
      x.fillStyle = '#35805a'; x.beginPath(); x.moveTo(0, H); x.lineTo(0, H * .62); x.quadraticCurveTo(W * .25, H * .35, W * .5, H * .66); x.quadraticCurveTo(W * .75, H * .42, W, H * .6); x.lineTo(W, H); x.fill();
      x.fillStyle = '#1f4f38'; x.beginPath(); x.moveTo(0, H); x.lineTo(0, H * .82); x.quadraticCurveTo(W * .4, H * .62, W, H * .86); x.lineTo(W, H); x.fill();
      x.fillStyle = '#d6453b'; x.fillRect(W * .18, H * .66, 20, 15); x.fillStyle = '#7a2a2a'; x.beginPath(); x.moveTo(W * .18 - 3, H * .66); x.lineTo(W * .18 + 10, H * .55); x.lineTo(W * .18 + 23, H * .66); x.fill();
      x.fillStyle = '#ffe9a8'; x.fillRect(W * .18 + 8, H * .66 + 6, 5, 9);
    } else {
      const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#2a1b5e'); g.addColorStop(1, '#d13d7e'); x.fillStyle = g; x.fillRect(0, 0, W, H);
      x.fillStyle = '#0d0a22'; [[8, 55, 22, 55], [34, 40, 18, 70], [56, 62, 24, 48], [84, 30, 20, 80], [108, 52, 26, 58], [138, 38, 24, 72]].forEach(([a, b, w, h]) => x.fillRect(a, b, w, h));
      x.fillStyle = '#ffd86b'; for (let i = 0; i < 28; i++) { const a = 10 + (i * 37) % 150, b = 40 + (i * 53) % 60; x.fillRect(a, b, 3, 3); }
    }
    return c;
  }
  const mkc = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  function memo(key, fn) { if (!cache[key]) { try { cache[key] = fn(); } catch (e) { console.warn('thumb', key, e); cache[key] = ''; } } return cache[key]; }

  T.fx = (type) => memo('fx:' + type, () => {
    const c = scene(0), d = FX[type]; let t = .262;
    if (type === 'glitch') { for (t = .05; hash(Math.floor(t * 14) * 1.7) < .3; t += .07); }
    if (type === 'strobe') t = .03;
    d.run(c, W, H, Math.max(.6, d.def / 100), t); return c.toDataURL('image/jpeg', .8);
  });
  T.trans = (type) => memo('tr:' + type, () => {
    const c = mkc(), x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
    TRANS[type].fn(x, scene(0), scene(1), /^(dip|dipw|flash|burn)$/.test(type) ? .3 : .5, W, H, .5); return c.toDataURL('image/jpeg', .8);
  });
  T.anim = (dict, type) => memo('an:' + (dict === ANIM_IN ? 'i' : 'l') + type, () => {
    const c = mkc(), x = c.getContext('2d'); x.fillStyle = '#0c0c0e'; x.fillRect(0, 0, W, H);
    const m = mergeMods(M0(), dict === ANIM_IN ? dict[type].fn(.32) : dict[type].fn(1.1, 1, { dur: 3 }));
    x.save(); x.globalAlpha = clamp(m.alpha, 0, 1); if (m.blur) x.filter = `blur(${m.blur / 4}px)`;
    x.translate(W / 2 + m.dx * W, H / 2 + m.dy * H); x.rotate(rad(m.rot)); x.scale(.8 * m.sx, .8 * m.sy); x.drawImage(scene(0), -W / 2, -H / 2); x.restore();
    return c.toDataURL('image/jpeg', .8);
  });
  T.sampleURL = () => memo('sample', () => scene(0).toDataURL('image/jpeg', .85));
  return T;
})();
