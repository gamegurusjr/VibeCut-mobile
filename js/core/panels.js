/* VibeCut - left library panels */
const Panels = (() => {
  const P = {};
  let body, current = 'media', rec = null, recTimer = 0, previewSrc = null, previewBtn = null;
  const synthCache = {}, sub = {};

  const TABS = [
    ['media', 'media', 'Media'], ['audio', 'audio', 'Audio'], ['text', 'text', 'Text'], ['stickers', 'sticker', 'Stickers'],
    ['effects', 'effects', 'Effects'], ['trans', 'transition', 'Transitions'], ['captions', 'captions', 'Captions'],
    ['filters', 'filters', 'Filters'], ['adjust', 'adjust', 'Adjustment'], ['record', 'record', 'Record'],
  ];
  const EMOJI = {
    'Smileys': '😀 😂 🥹 😍 😎 🤩 🥳 😭 😡 🤯 🥶 🤔 🙄 😴 🤪 😇 🤑 🤫 😱 🫡',
    'Gestures': '👍 👎 👏 🙌 🙏 💪 ✌️ 🤞 👌 🫶 👋 🤝 ☝️ 👉 👈 ✊ 🤙 👀 🧠 🫰',
    'Love': '❤️ 🧡 💛 💚 💙 💜 🖤 🤍 💖 💘 💝 💔 💕 💞 💋 🌹 🥰 😘 💍 🫀',
    'Nature': '🌞 🌙 ⭐ 🌈 ☁️ ⚡ 🔥 💧 ❄️ 🌊 🌸 🌻 🌴 🍀 🍁 🌍 🐶 🐱 🦋 🐼',
    'Food': '🍕 🍔 🍟 🌮 🍣 🍩 🍦 🍰 🍎 🍓 🍉 🥑 ☕ 🍺 🍷 🥂 🍿 🥤 🍫 🍪',
    'Activities': '⚽ 🏀 🎮 🎬 🎤 🎧 🎸 🎨 🏆 🥇 🎯 🎲 🚀 ✈️ 🚗 🏍️ 🎉 🎊 🎁 🎈',
    'Symbols': '✅ ❌ ❓ ❗ 💯 🔔 💡 💰 💎 👑 🔒 🔑 📌 📍 ➡️ ⬆️ 🔴 🟢 🔵 ♾️',
    'Memes': '💀 🗿 🤡 👻 👽 🤖 💩 🙈 🙉 🙊 🫠 🥴 😈 👹 🫣 🧌 🦄 🐸 🍆 💅',
  };

  P.init = () => {
    const nav = $('#libNav'); body = $('#libBody');
    TABS.forEach(([id, ic, name]) => nav.append(h('button', { class: id === current ? 'on' : '', dataset: { id }, onclick: () => { current = id; $$('button', nav).forEach(b => b.classList.toggle('on', b.dataset.id === id)); P.render(); } }, icon(ic), h('span', null, name))));
    Bus.on('media', () => { if (current === 'media' || current === 'audio') P.render(); });
    P.render();
  };
  P.show = (id) => { const b = $(`#libNav button[data-id="${id}"]`); b && b.click(); };

  P.render = () => {
    const keep = body.querySelector('.lp-main'); const sc = keep ? keep.scrollTop : 0;
    body.textContent = '';
    ({ media: mediaPanel, audio: audioPanel, text: textPanel, stickers: stickerPanel, effects: effectsPanel, trans: transPanel, captions: captionsPanel, filters: filtersPanel, adjust: adjustPanel, record: recordPanel }[current])();
    const m = body.querySelector('.lp-main'); if (m && keep) m.scrollTop = sc;
  };

  /* layout helpers */
  function plain(fn) { const main = h('div', { class: 'lp-main' }); body.append(main); fn(main); }
  function withSide(panel, cats, fn) {
    const cur = cats.includes(sub[panel]) ? sub[panel] : cats[0];
    const side = h('div', { class: 'lp-side' }, cats.map(c => h('button', { class: c === cur ? 'on' : '', onclick: () => { sub[panel] = c; const sc = 0; P.render(); } }, c)));
    const main = h('div', { class: 'lp-main' }); body.append(side, main); fn(main, cur);
  }
  const dragData = (e, d) => { e.dataTransfer.setData('application/x-vibecut', JSON.stringify(d)); e.dataTransfer.effectAllowed = 'copy'; };
  const title = (t, extra) => h('div', { class: 'lib-t' }, h('span', null, t), extra);
  function tcard(o) {
    return h('div', { class: 'card', title: o.name, onclick: o.onclick },
      h('div', { class: 'timg', style: o.style || {} }, o.img ? h('img', { src: o.img, style: { filter: o.css || 'none' }, draggable: false }) : (o.ico ? h('div', { class: 'ico', style: o.icoStyle || {} }, o.ico) : o.icon ? icon(o.icon) : null), h('div', { class: 'plus' }, icon('plus'))),
      h('span', null, o.name));
  }

  /* ---------- media ---------- */
  function mediaPanel() {
    const fi = h('input', { type: 'file', multiple: true, accept: 'video/*,audio/*,image/*,.srt,.vtt,.ttf,.otf,.woff,.woff2,.vibecut', style: { display: 'none' }, onchange: async e => { await Media.importFiles([...e.target.files]); e.target.value = ''; } });
    withSide('media', ['Local', 'Library'], (main, cur) => {
      if (cur === 'Local') {
        const list = Object.values(S.media).filter(m => !(m.kind === 'audio' && m.generated));
        main.append(fi, h('div', { class: 'mgrid' }, h('div', { class: 'tile-import', onclick: () => fi.click() }, icon('import', 'lg'), h('span', null, 'Import')), list.map(mediaCard)));
        if (!list.length) main.append(h('div', { class: 'hint' }, 'Drag and drop videos, photos or audio anywhere, or use Import.'));
      } else {
        main.append(title('Backgrounds'), h('div', { class: 'mgrid' }, BACKGROUNDS.map(([n, cols]) => h('div', { class: 'mcard' }, h('div', { class: 'bg-tile', title: n, style: { background: `linear-gradient(135deg,${cols[0]},${cols[1]})` }, onclick: async () => { const m = await addBackground(n, cols); addMediaClip(m.id); } }), h('div', { class: 'mname' }, n)))));
      }
    });
  }
  function mediaCard(m) {
    return h('div', { class: 'mcard' + (m.missing ? ' missing' : ''), draggable: true, ondragstart: e => dragData(e, { type: 'media', id: m.id }), ondblclick: () => addMediaClip(m.id), oncontextmenu: e => { e.preventDefault(); ctxMenu(e.clientX, e.clientY, [{ label: 'Add to timeline', fn: () => addMediaClip(m.id) }, { label: 'Remove from project', fn: () => Media.remove(m.id) }]); } },
      h('div', { class: 'mthumb', style: m.thumbs && m.thumbs[0] ? { backgroundImage: `url(${m.thumbs[0]})` } : {} }, m.kind === 'audio' ? h('div', { class: 'aico' }, icon('audio', 'lg')) : null,
        m.kind === 'image' ? null : h('span', { class: 'badge' }, fmtDur(m.dur)),
        h('button', { class: 'add', title: 'Add to timeline', onclick: e => { e.stopPropagation(); addMediaClip(m.id); } }, icon('plus'))),
      h('div', { class: 'mname', title: m.name }, m.name));
  }

  /* ---------- audio ---------- */
  async function previewSound(def, pv) {
    const ac = Engine.ac(); if (ac.state === 'suspended') ac.resume();
    if (previewSrc) { try { previewSrc.stop(); } catch (_) { } previewSrc = null; }
    const was = previewBtn === pv && pv.classList.contains('playing');
    if (previewBtn) { previewBtn.classList.remove('playing'); previewBtn.replaceChildren(icon('play')); }
    previewBtn = null; if (was) return;
    if (!synthCache[def.id]) synthCache[def.id] = await renderSynth(def);
    const src = ac.createBufferSource(); src.buffer = synthCache[def.id]; src.connect(ac.destination); src.start(); previewSrc = src; previewBtn = pv;
    pv.classList.add('playing'); pv.replaceChildren(icon('pause'));
    src.onended = () => { if (previewBtn === pv) { pv.classList.remove('playing'); pv.replaceChildren(icon('play')); previewBtn = null; } };
  }
  const coverCol = (s) => `hsl(${Math.floor(hash(s.length * 7 + s.charCodeAt(0)) * 360)},45%,38%)`;
  function soundRow(def, kind) {
    const pv = h('button', { class: 'pv', onclick: (e) => { e.stopPropagation(); previewSound(def, pv); } }, icon('play'));
    const add = async (e) => { e && e.stopPropagation(); const m = await addSynthMedia(def, kind); addMediaClip(m.id); toast('Added ' + def.name); };
    return h('div', { class: 'srow', draggable: true, ondragstart: e => dragData(e, { type: 'sound', id: def.id, def: kind }), ondblclick: add },
      h('div', { class: 'cover', style: { background: coverCol(def.name) } }, icon(kind === 'music' ? 'note' : 'audio'), pv),
      h('div', { class: 'sn' }, def.name, h('small', null, def.dur.toFixed(1) + 's')), h('button', { class: 'addb', title: 'Add to timeline', onclick: add }, icon('plus')));
  }
  function audioPanel() {
    withSide('audio', ['Music', 'Sound effects', 'Local', 'Voiceover'], (main, cur) => {
      if (cur === 'Music') main.append(h('div', { class: 'slist' }, MUSIC.map(d => soundRow(d, 'music'))), h('div', { class: 'hint' }, 'Generated on your device, royalty free.'));
      else if (cur === 'Sound effects') main.append(h('div', { class: 'slist' }, SFX.map(d => soundRow(d, 'sfx'))));
      else if (cur === 'Local') {
        const mine = Object.values(S.media).filter(m => m.kind === 'audio' && !m.generated);
        const fi = h('input', { type: 'file', multiple: true, accept: 'audio/*', style: { display: 'none' }, onchange: async e => { await Media.importFiles([...e.target.files]); e.target.value = ''; } });
        main.append(fi, h('button', { class: 'btn wide', onclick: () => fi.click() }, icon('import', 'sm'), 'Import audio'),
          h('div', { class: 'slist' }, mine.map(m => h('div', { class: 'srow', draggable: true, ondragstart: e => dragData(e, { type: 'media', id: m.id }), ondblclick: () => addMediaClip(m.id) }, h('div', { class: 'cover', style: { background: '#17454b' } }, icon('note')), h('div', { class: 'sn' }, m.name, h('small', null, fmtDur(m.dur))), h('button', { class: 'addb', onclick: () => addMediaClip(m.id) }, icon('plus'))))));
      } else main.append(h('div', { class: 'hint' }, 'Record a voiceover straight onto the timeline, optionally with live captions.'), h('button', { class: 'btn primary wide', onclick: () => P.show('record') }, icon('mic', 'sm'), 'Open recorder'));
    });
  }

  /* ---------- text ---------- */
  function textPanel() {
    plain(main => {
      main.append(h('div', { class: 'deftile', onclick: () => Actions.addText(null) }, 'Default text'), title('Text styles'),
        h('div', { class: 'cards c3' }, TEXT_PRESETS.map(p => tcard({ name: p.name, onclick: () => Actions.addText(p), ico: 'Aa', icoStyle: { fontFamily: p.o.font || 'Arial', fontWeight: p.o.bold === false ? 400 : 800, fontStyle: p.o.italic ? 'italic' : 'normal', fontSize: '24px', color: p.o.grad ? p.o.color2 : (p.o.color || '#fff'), WebkitTextStroke: p.o.stroke && p.o.stroke.on ? '1px ' + p.o.stroke.color : '0', background: p.o.bg && p.o.bg.on ? p.o.bg.color : 'transparent', padding: p.o.bg && p.o.bg.on ? '0 8px' : '0', textShadow: p.o.shadow && p.o.shadow.on !== false ? `0 0 8px ${p.o.shadow.color || '#000'}` : 'none' } }))));
    });
  }

  /* ---------- captions ---------- */
  function captionsPanel() {
    plain(main => {
      const script = h('textarea', { rows: 6, placeholder: 'Paste your script here. One caption per line; long lines are split automatically and timed from the playhead.' });
      const fi = h('input', { type: 'file', accept: '.srt,.vtt', style: { display: 'none' }, onchange: async e => { const f = e.target.files[0]; if (f) App.importSubtitles(await f.text()); e.target.value = ''; } });
      main.append(title('Script to captions'), script, h('button', { class: 'btn primary wide', onclick: () => { if (script.value.trim()) Actions.captionsFromScript(script.value); } }, 'Generate captions'),
        title('Subtitle files'), fi, h('div', { class: 'btnrow' }, h('button', { class: 'btn', onclick: () => fi.click() }, icon('import', 'sm'), 'Import .srt / .vtt'), h('button', { class: 'btn', onclick: Actions.exportSRT }, icon('export', 'sm'), 'Export .srt')),
        h('div', { class: 'hint' }, 'Tip: record a voiceover with live captions in the Record tab (Chrome speech recognition) to get timed captions automatically.'));
    });
  }

  /* ---------- stickers ---------- */
  function stickerPanel() {
    withSide('stickers', ['Shapes', ...Object.keys(EMOJI)], (main, cur) => {
      if (cur === 'Shapes') main.append(h('div', { class: 'egrid', style: { gridTemplateColumns: 'repeat(5,1fr)' } }, SHAPES.map(s => h('div', { class: 'em', title: s, onclick: () => Actions.addSticker({ kind: 'shape', value: s, color: '#ff3d81', stroke: '#ffffff', sw: 10 }) }, shapeIcon(s)))));
      else main.append(h('div', { class: 'egrid' }, EMOJI[cur].split(' ').map(e => h('div', { class: 'em', onclick: () => Actions.addSticker({ kind: 'emoji', value: e }) }, e))));
    });
  }
  function shapeIcon(s) { const c = document.createElement('canvas'); c.width = c.height = 44; const x = c.getContext('2d'); shapePath(x, s, 22, 22, 34, 34); x.fillStyle = '#ff3d81'; x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 2; x.stroke(); return c; }

  /* ---------- effects / transitions / filters ---------- */
  function catsOf(dict) { const o = {}; Object.entries(dict).forEach(([k, v]) => (o[v.cat] = o[v.cat] || []).push([k, v])); return o; }
  function effectsPanel() {
    const cats = catsOf(FX);
    withSide('effects', Object.keys(cats), (main, cur) => {
      main.append(h('div', { class: 'cards' }, cats[cur].map(([k, v]) => tcard({ name: v.name, img: Thumbs.fx(k), onclick: () => Actions.applyFx(k) }))),
        h('div', { class: 'hint' }, 'Click to apply to the selected clip. With nothing selected, it is added as an effect layer over everything below.'));
    });
  }
  function transPanel() {
    const cats = catsOf(TRANS);
    withSide('trans', Object.keys(cats), (main, cur) => {
      main.append(h('div', { class: 'cards' }, cats[cur].map(([k, v]) => tcard({ name: v.name, img: Thumbs.trans(k), onclick: () => Actions.applyTransition(k, false) }))),
        h('button', { class: 'btn wide line', onclick: () => Actions.applyTransition('none', false) }, 'Remove transition'),
        h('div', { class: 'hint' }, 'Select a clip, then click a transition. It plays at the start of that clip, blending with the clip before it.'));
    });
  }
  function filtersPanel() {
    plain(main => main.append(h('div', { class: 'cards' }, Object.entries(FILTERS).map(([k, v]) => tcard({ name: v.name, img: Thumbs.sampleURL(), css: filterCSS(v.p, 80), onclick: () => Actions.applyFilter(k) }))),
      h('div', { class: 'hint' }, 'Select a clip, then click a filter. With nothing selected, a filter layer is added across the timeline.')));
  }
  function adjustPanel() {
    plain(main => main.append(h('div', { class: 'deftile', onclick: Actions.addAdjustLayer }, 'Custom adjustment'),
      h('div', { class: 'hint' }, 'An adjustment layer applies color changes, filters and effects to everything below it on the timeline. Select it and use the Adjustment and Effects tabs on the right.')));
  }

  /* ---------- record ---------- */
  function recordPanel() {
    plain(main => {
      const live = h('input', { type: 'checkbox', checked: true }), withPlay = h('input', { type: 'checkbox', checked: true }), micToo = h('input', { type: 'checkbox', checked: true });
      const status = h('div', { class: 'recstat' }), vid = h('video', { class: 'recprev', muted: true, autoplay: true, playsInline: true, style: { display: 'none' } });
      const stopBtn = h('button', { class: 'btn danger wide', style: { display: 'none' }, onclick: stop }, 'Stop and add to timeline');
      const mk = (kind, label, ic) => h('button', { class: 'rtile', onclick: () => start(kind) }, icon(ic), label);
      main.append(
        h('div', { class: 'recbtns' }, mk('cam', 'Camera', 'cam'), mk('screen', 'Screen', 'screen'), mk('mic', 'Voiceover', 'mic')),
        h('label', { class: 'chk' }, withPlay, 'Play the timeline while recording a voiceover'),
        h('label', { class: 'chk' }, live, 'Live captions while recording a voiceover'),
        h('label', { class: 'chk' }, micToo, 'Include microphone with screen recording'),
        vid, status, stopBtn, h('div', { class: 'hint' }, 'Recordings stay on your computer and appear in your media library.'));
      if (rec) { vid.style.display = rec.kind === 'mic' ? 'none' : 'block'; vid.srcObject = rec.ctl.stream; stopBtn.style.display = 'block'; }
      async function start(kind) {
        if (rec) return;
        try {
          const ctl = await Recorder.start(kind, { live: kind === 'mic' && live.checked, mic: micToo.checked, onEnded: stop, onCaption: () => { } });
          rec = { kind, ctl, play: kind === 'mic' && withPlay.checked };
          if (kind !== 'mic') { vid.srcObject = ctl.stream; vid.style.display = 'block'; }
          stopBtn.style.display = 'block'; if (rec.play) { Engine.seek(S.time); Engine.play(); }
          recTimer = setInterval(() => { status.textContent = 'REC  ' + fmtDur((performance.now() - ctl.t0) / 1000) + (ctl.captions.length ? '  ·  ' + ctl.captions.length + ' captions' : ''); }, 200);
        } catch (e) { console.warn(e); toast('Could not start recording: ' + (e.message || e)); rec = null; }
      }
      async function stop() {
        if (!rec) return; const r = rec; rec = null; clearInterval(recTimer); Engine.pause();
        const { media, ctl } = await r.ctl.stop(); vid.srcObject = null; vid.style.display = 'none'; stopBtn.style.display = 'none'; status.textContent = '';
        addMediaClip(media.id, { start: r.kind === 'mic' ? ctl.startTL : undefined });
        if (ctl.captions.length) Actions.addCaptions(ctl.captions.map(c => ({ text: c.text, start: c.start, end: c.end })), ctl.startTL);
        toast('Recording added');
      }
    });
  }
  return P;
})();
