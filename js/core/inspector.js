/* VibeCut - inspector (right panel) */
const Insp = (() => {
  const I = { tab: {}, live: [] };
  let root, last = 0;

  I.init = () => {
    root = $('#inspector');
    Bus.on('select', I.render); Bus.on('project', I.render); Bus.on('fonts', I.render);
    Bus.on('tick', () => { const n = performance.now(); if (n - last > 90) { last = n; I.live.forEach(f => f()); } });
    Bus.on('gizmo', () => I.live.forEach(f => f()));
    Bus.on('focusText', () => { I.tab.text = 'Text'; I.render(); const ta = $('#txtContent'); ta && (ta.focus(), ta.select()); });
    I.render();
  };

  const prim = () => selClips()[0];
  const apply = (only) => selClips().filter(c => !only || only.includes(c.type));
  function mark(key) { H.rec(key); S.dirty = true; Bus.emit('edit'); }

  /* ---------- control builders ---------- */
  function row(label, ...ctrls) { return h('div', { class: 'prow' }, label ? h('label', null, label) : null, h('div', { class: 'pctl' }, ...ctrls)); }
  function section(title, ...kids) { return h('div', { class: 'psec' }, title ? h('div', { class: 'psec-t' }, title) : null, ...kids); }

  function sl(label, o) {
    const k = o.k || 1, step = o.step || 1, dec = step < 1 ? (String(step).split('.')[1] || '').length : 0;
    const get = o.kf ? (c => getProp(c, o.kf)) : o.get, set = o.kf ? ((c, v) => setProp(c, o.kf, v)) : o.set;
    const p = prim(); const val = () => { const c = prim(); return c ? get(c) * k : 0; };
    const rng = h('input', { type: 'range', min: o.min, max: o.max, step, value: val() }); paintRange(rng);
    const num = h('input', { type: 'number', class: 'num', min: o.min, max: o.max, step, value: (+val()).toFixed(dec) });
    const doSet = (raw) => { let v = parseFloat(raw); if (isNaN(v)) return; mark('s:' + label); apply(o.only).forEach(c => set(c, v / k)); if (o.after) o.after(); rng.value = v; paintRange(rng); num.value = (+v).toFixed(dec); refreshDia(); };
    rng.addEventListener('input', () => doSet(rng.value));
    num.addEventListener('change', () => doSet(num.value));
    rng.addEventListener('dblclick', () => { if (o.def != null) doSet(o.def); });
    let dia = null;
    const refreshDia = () => { if (!dia) return; const c = prim(); dia.classList.toggle('on', !!c && hasKfAt(c, o.kf, S.time - c.start)); dia.classList.toggle('has', !!c && !!(c.kf[o.kf] && c.kf[o.kf].length)); };
    if (o.kf) {
      dia = h('button', { class: 'kfbtn', title: 'Add / remove keyframe at playhead', onclick: () => {
        const c = prim(); if (!c) return; const lt = S.time - c.start; if (lt < 0 || lt > c.dur) return toast('Playhead is outside the clip');
        H.rec('kf'); const arr = c.kf[o.kf];
        if (arr && hasKfAt(c, o.kf, lt)) { const cur = kfValue(c, o.kf, lt); c.kf[o.kf] = arr.filter(q => Math.abs(q.t - lt) >= .02); if (!c.kf[o.kf].length) { delete c.kf[o.kf]; c[o.kf] = cur; } }
        else { if (!arr) { }; const cur = kfValue(c, o.kf, lt); setKf(c, o.kf, lt, cur); }
        S.dirty = true; Bus.emit('edit'); Bus.emit('select'); } }, '◆');
      refreshDia();
    }
    I.live.push(() => { const c = prim(); if (!c) return; const v = get(c) * k; if (document.activeElement !== num) { rng.value = v; paintRange(rng); num.value = (+v).toFixed(dec); } refreshDia(); });
    return h('div', { class: 'prow' }, h('label', null, label), h('div', { class: 'pctl' }, rng, num, o.unit ? h('span', { class: 'unit' }, o.unit) : null, dia));
  }
  function sw(label, o) {
    const c = prim(); const cb = h('input', { type: 'checkbox', checked: !!(c && o.get(c)) });
    cb.addEventListener('change', () => { mark('sw:' + label); apply(o.only).forEach(x => o.set(x, cb.checked)); if (o.rerender !== false) I.render(); });
    return row(label, h('label', { class: 'switch' }, cb, h('span')));
  }
  function sel(label, o) {
    const c = prim(); const s = h('select', null, o.options.map(([v, l]) => h('option', { value: v, selected: c && String(o.get(c)) === String(v) }, l)));
    s.addEventListener('change', () => { mark('sel:' + label); apply(o.only).forEach(x => o.set(x, s.value)); if (o.rerender) I.render(); });
    return row(label, s);
  }
  function col(label, o) {
    const c = prim(); const i = h('input', { type: 'color', value: c ? o.get(c) : '#ffffff' });
    i.addEventListener('input', () => { mark('col:' + label); apply(o.only).forEach(x => o.set(x, i.value)); }); return row(label, i);
  }
  function btnRow(...bs) { return h('div', { class: 'btnrow' }, ...bs); }
  function btn(label, fn, cls = '') { return h('button', { class: 'btn small ' + cls, onclick: fn }, label); }
  function toggleBtn(label, on, fn, title) { return h('button', { class: 'btn small tgl' + (on ? ' on' : ''), title, onclick: fn }, label); }
  function cards(items, current, pick, cls = '') {
    return h('div', { class: 'cards ' + cls }, items.map(it => h('div', { class: 'card' + (it.key === current ? ' on' : ''), title: it.name, onclick: () => pick(it.key) },
      h('div', { class: 'timg' }, it.img ? h('img', { src: it.img, style: { filter: it.css || 'none' }, draggable: false }) : it.node ? it.node : it.ico ? h('div', { class: 'ico', style: { fontSize: '20px' } }, it.ico) : null), h('span', null, it.name))));
  }

  I.sample = () => Thumbs.sampleURL();

  /* ---------- render ---------- */
  const TABS = {
    video: ['Video', 'Animation', 'Adjustment', 'Effects', 'Speed', 'Audio'],
    image: ['Image', 'Animation', 'Adjustment', 'Effects'],
    text: ['Text', 'Basic', 'Animation', 'Effects'],
    sticker: ['Sticker', 'Basic', 'Animation', 'Effects'],
    audio: ['Audio', 'Speed'],
    adjust: ['Adjustment', 'Effects', 'Basic'],
  };

  I.render = () => {
    if (!root) return; const keep = root.querySelector('.ibody'); const scroll = keep ? keep.scrollTop : 0;
    root.textContent = ''; I.live = [];
    const c = prim();
    if (!c) { root.append(h('div', { class: 'ihead' }, 'Details'), h('div', { class: 'ibody' }, projectPanel())); return; }
    const tabs = TABS[c.type], cur = tabs.includes(I.tab[c.type]) ? I.tab[c.type] : tabs[0];
    const multi = S.sel.length > 1;
    root.append(
      h('div', { class: 'itabs' }, tabs.map(t => h('button', { class: t === cur ? 'on' : '', onclick: () => { I.tab[c.type] = t; I.render(); } }, t))));
    const body = h('div', { class: 'ibody' });
    const fn = { Basic: basicTab, Video: basicTab, Image: basicTab, Adjustment: colorTab, Animation: animTab, Color: colorTab, Effects: fxTab, Speed: speedTab, Audio: audioTab, Text: textTab, Sticker: stickerTab }[cur];
    body.append(...fn(c).filter(Boolean)); root.append(body); body.scrollTop = scroll;
  };

  /* ---------- tabs ---------- */
  function projectPanel() {
    const P = S.project;
    const ratio = RATIOS.find(r => r.w === P.w && r.h === P.h);
    return h('div', null,
      section('Project',
        row('Name', h('input', { type: 'text', value: P.name, onchange: (e) => { P.name = e.target.value; S.dirty = true; $('#projName').textContent = P.name; } })),
        row('Frame rate', h('select', { onchange: e => { P.fps = +e.target.value; S.dirty = true; Bus.emit('tick'); } }, [24, 25, 30, 50, 60].map(f => h('option', { value: f, selected: f === P.fps }, f + ' fps'))))),
      section('Canvas ratio', cards(RATIOS.map(r => ({ key: r.id, name: r.id, node: ratioIcon(r) })), ratio && ratio.id, (id) => { const r = RATIOS.find(x => x.id === id); H.rec('ratio'); P.w = r.w; P.h = r.h; S.dirty = true; Engine.clearTextCache(); Engine.layout(); I.render(); Bus.emit('select'); }, 'sm'),
        row('Size', h('input', { type: 'number', class: 'num', value: P.w, onchange: e => { P.w = clamp(+e.target.value | 0, 64, 7680); Engine.layout(); I.render(); } }), h('span', null, '×'), h('input', { type: 'number', class: 'num', value: P.h, onchange: e => { P.h = clamp(+e.target.value | 0, 64, 7680); Engine.layout(); I.render(); } }))),
      section('Background',
        row('Color', h('input', { type: 'color', value: P.bg, oninput: e => { P.bg = e.target.value; mark('bg'); } })),
        row('Blur fill', h('label', { class: 'switch' }, h('input', { type: 'checkbox', checked: P.bgBlur, onchange: e => { P.bgBlur = e.target.checked; mark('bgblur'); } }), h('span')))),
      section('Timeline',
        row('Magnetic main track', h('label', { class: 'switch' }, h('input', { type: 'checkbox', checked: S.magnet, onchange: e => { S.magnet = e.target.checked; $('#btnMagnet').classList.toggle('on', S.magnet); if (S.magnet) { H.rec(); commit(); } } }), h('span'))),
        row('Snapping', h('label', { class: 'switch' }, h('input', { type: 'checkbox', checked: S.snap, onchange: e => { S.snap = e.target.checked; $('#btnSnap').classList.toggle('on', S.snap); } }), h('span'))),
        row('Master volume', h('input', { type: 'range', min: 0, max: 1.5, step: .01, value: S.masterVol, oninput: e => Engine.setMaster(+e.target.value) }))),
      h('div', { class: 'hint' }, 'Select a clip on the timeline to edit it. Right-click clips for more actions. Press ? for shortcuts.'));
  }
  function ratioIcon(r) { const k = 22 / Math.max(r.w, r.h); return h('i', { class: 'ratio', style: { width: r.w * k + 'px', height: r.h * k + 'px' } }); }

  function basicTab(c) {
    const P = S.project, isAdj = c.type === 'adjust';
    const out = [];
    if (isAdj) return [section('Intensity', sl('Opacity', { kf: 'opacity', min: 0, max: 100, k: 100, unit: '%', def: 100 }))];
    out.push(section('Transform',
      sl('Position X', { kf: 'x', min: -P.w, max: P.w, k: P.w, step: 1, unit: 'px', def: 0 }),
      sl('Position Y', { kf: 'y', min: -P.h, max: P.h, k: P.h, step: 1, unit: 'px', def: 0 }),
      sl('Scale', { kf: 'scale', min: 2, max: 500, k: 100, step: 1, unit: '%', def: 100 }),
      sl('Rotation', { kf: 'rot', min: -360, max: 360, step: 1, unit: '°', def: 0 }),
      sl('Opacity', { kf: 'opacity', min: 0, max: 100, k: 100, unit: '%', def: 100 }),
      btnRow(toggleBtn('Flip H', c.flipX, () => { H.rec('flip'); apply().forEach(x => x.flipX = !x.flipX); S.dirty = true; Bus.emit('edit'); I.render(); }),
        toggleBtn('Flip V', c.flipY, () => { H.rec('flip'); apply().forEach(x => x.flipY = !x.flipY); S.dirty = true; Bus.emit('edit'); I.render(); }),
        btn('Fit', () => { H.rec('fit'); apply().forEach(x => { x.x = x.y = 0; x.scale = 1; x.rot = 0; x.kf = {}; }); S.dirty = true; Bus.emit('edit'); I.render(); Bus.emit('select'); }),
        btn('Fill', () => { H.rec('fill'); apply().forEach(x => { const b = Engine.baseSize(x, P.w, P.h); x.x = x.y = 0; x.rot = 0; x.scale = Math.max(P.w / b.w, P.h / b.h); }); S.dirty = true; Bus.emit('edit'); I.render(); }),
        btn('Clear keyframes', () => { H.rec('kfc'); apply().forEach(x => x.kf = {}); S.dirty = true; Bus.emit('edit'); Bus.emit('select'); }))));
    out.push(section('Blend', sel('Mode', { options: BLENDS, get: x => x.blend, set: (x, v) => x.blend = v })));
    out.push(section('Crop & shape',
      sl('Crop left', { get: x => x.crop.l, set: (x, v) => x.crop.l = v, min: 0, max: 90, k: 100, unit: '%', def: 0 }),
      sl('Crop right', { get: x => x.crop.r, set: (x, v) => x.crop.r = v, min: 0, max: 90, k: 100, unit: '%', def: 0 }),
      sl('Crop top', { get: x => x.crop.t, set: (x, v) => x.crop.t = v, min: 0, max: 90, k: 100, unit: '%', def: 0 }),
      sl('Crop bottom', { get: x => x.crop.b, set: (x, v) => x.crop.b = v, min: 0, max: 90, k: 100, unit: '%', def: 0 }),
      sl('Corner radius', { get: x => x.radius, set: (x, v) => x.radius = v, min: 0, max: 100, k: 100, unit: '%', def: 0 }),
      sel('Mask', { options: [['none', 'None'], ...SHAPES.map(s => [s, s[0].toUpperCase() + s.slice(1)])], get: x => x.mask.shape, set: (x, v) => x.mask.shape = v, rerender: true }),
      c.mask.shape !== 'none' ? [sl('Mask size', { get: x => x.mask.size, set: (x, v) => x.mask.size = v, min: 10, max: 150, k: 100, unit: '%' }), sw('Invert mask', { get: x => x.mask.invert, set: (x, v) => x.mask.invert = v, rerender: false })] : null));
    out.push(section('Shadow & border',
      sw('Shadow', { get: x => x.shadow.on, set: (x, v) => x.shadow.on = v }),
      c.shadow.on ? [col('Shadow color', { get: x => x.shadow.color, set: (x, v) => x.shadow.color = v }), sl('Blur', { get: x => x.shadow.blur, set: (x, v) => x.shadow.blur = v, min: 0, max: 100 }), sl('Offset X', { get: x => x.shadow.x, set: (x, v) => x.shadow.x = v, min: -100, max: 100 }), sl('Offset Y', { get: x => x.shadow.y, set: (x, v) => x.shadow.y = v, min: -100, max: 100 }), sl('Shadow alpha', { get: x => x.shadow.a, set: (x, v) => x.shadow.a = v, min: 0, max: 100, k: 100, unit: '%' })] : null,
      sw('Border', { get: x => x.border.on, set: (x, v) => x.border.on = v }),
      c.border.on ? [col('Border color', { get: x => x.border.color, set: (x, v) => x.border.color = v }), sl('Width', { get: x => x.border.w, set: (x, v) => x.border.w = v, min: 1, max: 60 })] : null));
    if (c.type === 'video' || c.type === 'image') out.push(section('Chroma key (green screen)',
      sw('Enable', { get: x => x.chroma.on, set: (x, v) => x.chroma.on = v, only: ['video', 'image'] }),
      c.chroma.on ? [col('Key color', { get: x => x.chroma.color, set: (x, v) => x.chroma.color = v }), sl('Tolerance', { get: x => x.chroma.tol, set: (x, v) => x.chroma.tol = v, min: 0, max: 100, k: 100, unit: '%' }), sl('Softness', { get: x => x.chroma.soft, set: (x, v) => x.chroma.soft = v, min: 0, max: 50, k: 100, unit: '%' }), h('div', { class: 'hint' }, 'Tip: set the background colour of the project to see the cut-out clearly, and place another clip underneath.')] : null));
    return out;
  }

  function animTab(c) {
    const mk = (slot, dict, cur, label) => section(label, cards([{ key: 'none', name: 'None', node: icon('close') }, ...Object.entries(dict).filter(([k, v]) => !v.text || c.type === 'text').map(([k, v]) => ({ key: k, name: v.name, img: Thumbs.anim(dict, k) }))], cur.type, (k) => Actions.applyAnim(slot, k), 'sm'),
      cur.type !== 'none' && slot !== 'loop' ? sl('Duration', { get: x => (slot === 'in' ? x.animIn : x.animOut).dur, set: (x, v) => (slot === 'in' ? x.animIn : x.animOut).dur = clamp(v, .1, x.dur), min: .1, max: Math.max(.5, c.dur), step: .05, unit: 's' }) : null,
      cur.type !== 'none' && slot === 'loop' ? sl('Speed', { get: x => x.animLoop.speed, set: (x, v) => x.animLoop.speed = v, min: .2, max: 4, step: .1, unit: 'x' }) : null);
    const tcur = c.transition;
    return [mk('in', ANIM_IN, c.animIn, 'Intro'), mk('out', ANIM_IN, c.animOut, 'Outro'), mk('loop', ANIM_LOOP, c.animLoop, 'Loop'),
    c.type !== 'adjust' ? section('Transition (into this clip)', cards([{ key: 'none', name: 'None', node: icon('close') }, ...Object.entries(TRANS).map(([k, v]) => ({ key: k, name: v.name, img: Thumbs.trans(k) }))], tcur.type, (k) => Actions.applyTransition(k, false), 'sm'),
      tcur.type !== 'none' ? [sl('Duration', { get: x => x.transition.dur, set: (x, v) => x.transition.dur = clamp(v, .1, x.dur * .9), min: .1, max: 3, step: .05, unit: 's' }), btnRow(btn('Apply to all clips on track', () => Actions.applyTransition(tcur.type, true)))] : null) : null];
  }

  function colorTab(c) {
    const cur = c.filter.preset;
    const list = Object.entries(FILTERS).map(([k, v]) => ({ key: k, name: v.name, img: I.sample(), css: filterCSS(Object.assign({}, v.p), 80) }));
    return [section('Filters', cards(list, cur, (k) => { H.rec('filter'); apply().forEach(x => { x.filter.preset = k; x.filter.amt = 100; }); S.dirty = true; Bus.emit('edit'); I.render(); }, 'sm'),
      cur !== 'none' ? sl('Intensity', { get: x => x.filter.amt, set: (x, v) => x.filter.amt = v, min: 0, max: 100, unit: '%', def: 100 }) : null),
    section('Adjust',
      ...[['Brightness', 'brightness'], ['Contrast', 'contrast'], ['Saturation', 'saturate'], ['Hue', 'hue', -180, 180], ['Temperature', 'temp'], ['Sepia', 'sepia', 0, 100], ['Grayscale', 'gray', 0, 100], ['Blur', 'blur', 0, 30]].map(([l, k, a = -100, b = 100]) => sl(l, { get: x => x.filter[k], set: (x, v) => x.filter[k] = v, min: a, max: b, step: k === 'blur' ? .5 : 1, def: 0 })),
      btnRow(btn('Reset adjustments', () => { H.rec('reset'); apply().forEach(x => { x.filter = { preset: 'none', amt: 100, brightness: 0, contrast: 0, saturate: 0, hue: 0, blur: 0, sepia: 0, gray: 0, temp: 0 }; }); S.dirty = true; Bus.emit('edit'); I.render(); })))];
  }

  function fxTab(c) {
    const cats = {}; Object.entries(FX).forEach(([k, v]) => (cats[v.cat] = cats[v.cat] || []).push({ key: k, name: v.name, img: Thumbs.fx(k) }));
    const applied = c.fx.map((f, i) => section(null, h('div', { class: 'fxhead' }, h('span', null, (FX[f.type] ? FX[f.type].name : f.type)), h('button', { class: 'ibtn', title: 'Remove', onclick: () => { H.rec('fxrm'); apply().forEach(x => { x.fx = x.fx.filter(q => q.type !== f.type); }); S.dirty = true; Bus.emit('edit'); I.render(); Bus.emit('select'); } }, icon('close', 'sm'))),
      sl('Amount', { get: x => (x.fx.find(q => q.type === f.type) || { amt: 0 }).amt, set: (x, v) => { const q = x.fx.find(q => q.type === f.type); if (q) q.amt = v; }, min: 0, max: 100, unit: '%' })));
    return [applied.length ? section('Applied effects', ...applied) : h('div', { class: 'hint' }, 'No effects on this clip yet.'),
    ...Object.entries(cats).map(([cat, items]) => section(cat, cards(items, null, (k) => { Actions.applyFx(k); I.render(); }, 'sm')))];
  }

  function speedTab(c) {
    const presets = [.25, .5, .75, 1, 1.5, 2, 3, 5, 10];
    return [section('Speed',
      speedSlider(c),
      h('div', { class: 'btnrow wrap' }, presets.map(v => toggleBtn(v + 'x', Math.abs(c.speed - v) < .01, () => { Actions.setSpeed(v); }))),
      h('div', { class: 'hint' }, `Duration ${c.dur.toFixed(2)}s · source ${(c.dur * c.speed).toFixed(2)}s. Pitch is preserved.`))];
  }
  function speedSlider(c) {
    const rng = h('input', { type: 'range', min: -1, max: 1, step: .005, value: Math.log10(c.speed) });
    const num = h('input', { type: 'number', class: 'num', min: .1, max: 10, step: .05, value: c.speed.toFixed(2) });
    const go = v => { v = clamp(v, .1, 10); Actions.setSpeed(v); };
    rng.addEventListener('change', () => go(Math.pow(10, +rng.value)));
    rng.addEventListener('input', () => { num.value = Math.pow(10, +rng.value).toFixed(2); });
    num.addEventListener('change', () => go(+num.value));
    return row('Speed', rng, num, h('span', { class: 'unit' }, 'x'));
  }

  function audioTab(c) {
    const m = mediaOf(c);
    return [section('Volume',
      sl('Volume', { get: x => x.volume, set: (x, v) => x.volume = v, min: 0, max: 400, k: 100, unit: '%', def: 100, only: ['video', 'audio'] }),
      sl('Fade in', { get: x => x.fadeIn, set: (x, v) => x.fadeIn = clamp(v, 0, x.dur), min: 0, max: Math.max(1, c.dur / 2), step: .1, unit: 's', only: ['video', 'audio'] }),
      sl('Fade out', { get: x => x.fadeOut, set: (x, v) => x.fadeOut = clamp(v, 0, x.dur), min: 0, max: Math.max(1, c.dur / 2), step: .1, unit: 's', only: ['video', 'audio'] }),
      sw('Mute clip', { get: x => x.muted, set: (x, v) => x.muted = v, only: ['video', 'audio'] })),
    section('Audio tools',
      btnRow(btn('Normalize', Actions.normalize), btn('Detect beats', Actions.detectBeats), btn('Remove silence', Actions.removeSilence), c.type === 'video' ? btn('Extract audio', Actions.extractAudio) : null),
      m && m.noAudio ? h('div', { class: 'hint' }, 'This media has no decodable audio track.') : null)];
  }

  function textTab(c) {
    const T = c.text, O = ['text'];
    const fonts = Fonts.all(); if (!fonts.includes(T.font)) fonts.unshift(T.font);
    const ta = h('textarea', { id: 'txtContent', rows: 3, value: T.content, oninput: (e) => { H.rec('txt'); apply(O).forEach(x => x.text.content = e.target.value); S.dirty = true; Bus.emit('edit'); } });
    const fileIn = h('input', { type: 'file', accept: '.ttf,.otf,.woff,.woff2', style: { display: 'none' }, onchange: e => { [...e.target.files].forEach(f => Fonts.addFile(f)); } });
    return [section('Content', ta,
      row('Font', h('select', { onchange: e => { mark('font'); apply(O).forEach(x => x.text.font = e.target.value); } }, fonts.map(f => h('option', { value: f, selected: f === T.font, style: { fontFamily: f } }, f))), btn('+', () => fileIn.click(), 'tiny'), fileIn),
      sl('Size', { get: x => x.text.size, set: (x, v) => x.text.size = v, min: 10, max: 400, unit: 'px', only: O, def: 96 }),
      btnRow(toggleBtn('B', T.bold, () => { H.rec('b'); apply(O).forEach(x => x.text.bold = !x.text.bold); S.dirty = true; Bus.emit('edit'); I.render(); }), toggleBtn('I', T.italic, () => { H.rec('i'); apply(O).forEach(x => x.text.italic = !x.text.italic); S.dirty = true; Bus.emit('edit'); I.render(); }), toggleBtn('U', T.underline, () => { H.rec('u'); apply(O).forEach(x => x.text.underline = !x.text.underline); S.dirty = true; Bus.emit('edit'); I.render(); }), toggleBtn('AA', T.upper, () => { H.rec('up'); apply(O).forEach(x => x.text.upper = !x.text.upper); S.dirty = true; Bus.emit('edit'); I.render(); }, 'Uppercase'),
        ...['left', 'center', 'right'].map(a => toggleBtn(icon(a === 'left' ? 'al-l' : a === 'right' ? 'al-r' : 'al-c'), T.align === a, () => { H.rec('al'); apply(O).forEach(x => x.text.align = a); S.dirty = true; Bus.emit('edit'); I.render(); }))),
      sl('Letter spacing', { get: x => x.text.spacing, set: (x, v) => x.text.spacing = v, min: -10, max: 60, only: O, def: 0 }),
      sl('Line height', { get: x => x.text.lineH, set: (x, v) => x.text.lineH = v, min: .6, max: 3, step: .05, only: O, def: 1.15 }),
      sl('Wrap width', { get: x => x.text.wrap, set: (x, v) => x.text.wrap = v, min: 0, max: 100, k: 100, unit: '%', only: O, def: 80 })),
    section('Color',
      col('Fill', { get: x => x.text.color, set: (x, v) => x.text.color = v, only: O }),
      sw('Gradient', { get: x => x.text.grad, set: (x, v) => x.text.grad = v, only: O }), T.grad ? col('Gradient to', { get: x => x.text.color2, set: (x, v) => x.text.color2 = v, only: O }) : null,
      sw('Outline', { get: x => x.text.stroke.on, set: (x, v) => x.text.stroke.on = v, only: O }),
      T.stroke.on ? [col('Outline color', { get: x => x.text.stroke.color, set: (x, v) => x.text.stroke.color = v, only: O }), sl('Outline width', { get: x => x.text.stroke.w, set: (x, v) => x.text.stroke.w = v, min: 1, max: 40, only: O })] : null,
      sw('Glow / shadow', { get: x => x.text.shadow.on, set: (x, v) => x.text.shadow.on = v, only: O }),
      T.shadow.on ? [col('Shadow color', { get: x => x.text.shadow.color, set: (x, v) => x.text.shadow.color = v, only: O }), sl('Blur', { get: x => x.text.shadow.blur, set: (x, v) => x.text.shadow.blur = v, min: 0, max: 80, only: O }), sl('Offset X', { get: x => x.text.shadow.x, set: (x, v) => x.text.shadow.x = v, min: -60, max: 60, only: O }), sl('Offset Y', { get: x => x.text.shadow.y, set: (x, v) => x.text.shadow.y = v, min: -60, max: 60, only: O }), sl('Alpha', { get: x => x.text.shadow.a, set: (x, v) => x.text.shadow.a = v, min: 0, max: 100, k: 100, unit: '%', only: O })] : null,
      sw('Background box', { get: x => x.text.bg.on, set: (x, v) => x.text.bg.on = v, only: O }),
      T.bg.on ? [col('Box color', { get: x => x.text.bg.color, set: (x, v) => x.text.bg.color = v, only: O }), sl('Box opacity', { get: x => x.text.bg.a, set: (x, v) => x.text.bg.a = v, min: 0, max: 100, k: 100, unit: '%', only: O }), sl('Padding', { get: x => x.text.bg.pad, set: (x, v) => x.text.bg.pad = v, min: 0, max: 100, only: O }), sl('Roundness', { get: x => x.text.bg.radius, set: (x, v) => x.text.bg.radius = v, min: 0, max: 80, only: O })] : null),
    section('Presets', cards(TEXT_PRESETS.map((p, i) => ({ key: i, name: p.name, ico: 'Aa' })), null, (i) => { H.rec('preset'); const p = TEXT_PRESETS[i]; apply(O).forEach(x => { x.text = defaultText(); for (const k in p.o) { if (p.o[k] && typeof p.o[k] === 'object') Object.assign(x.text[k], p.o[k]); else x.text[k] = p.o[k]; } if (p.anim) x.animIn = { type: p.anim, dur: 1.2 }; if (p.y != null) x.y = p.y; }); S.dirty = true; Bus.emit('edit'); I.render(); }, 'sm'))];
  }

  function stickerTab(c) {
    const st = c.sticker, O = ['sticker'];
    return [section('Sticker',
      sel('Type', { options: [['emoji', 'Emoji'], ['shape', 'Shape']], get: x => x.sticker.kind, set: (x, v) => { x.sticker.kind = v; if (v === 'shape' && !SHAPES.includes(x.sticker.value)) x.sticker.value = 'star'; if (v === 'emoji' && SHAPES.includes(x.sticker.value)) x.sticker.value = '😀'; }, only: O, rerender: true }),
      st.kind === 'emoji' ? row('Emoji', h('input', { type: 'text', value: st.value, maxLength: 8, oninput: e => { mark('emoji'); apply(O).forEach(x => x.sticker.value = e.target.value || '😀'); } }))
        : [sel('Shape', { options: SHAPES.map(s => [s, s]), get: x => x.sticker.value, set: (x, v) => x.sticker.value = v, only: O }), col('Fill', { get: x => x.sticker.color, set: (x, v) => x.sticker.color = v, only: O }), col('Stroke', { get: x => x.sticker.stroke, set: (x, v) => x.sticker.stroke = v, only: O }), sl('Stroke width', { get: x => x.sticker.sw, set: (x, v) => x.sticker.sw = v, min: 0, max: 60, only: O })])];
  }

  return I;
})();
