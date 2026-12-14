/* VibeCut Mobile - main bootstrap with desktop core adapter */
const App = {};
(() => {
  let initialized = false;

  /* ========================================================================
     Desktop Core Adapter
     Provides mobile-expected API on top of desktop core
     ======================================================================== */
  const MobileAdapter = {
    init() {
      // Expose desktop core globally for mobile modules
      window.S = S;
      window.H = H;
      window.Engine = Engine;
      window.Bus = Bus;
      window.Actions = Actions;
      window.Exporter = Exporter;
      window.Export = Exporter;
      window.Thumbs = Thumbs;
      window.Media = Media;
      window.ProjectFile = ProjectFile;
      window.FX = FX;
      window.FILTERS = FILTERS;
      window.TRANS = TRANS;
      window.ANIM_IN = ANIM_IN;
      window.ANIM_LOOP = ANIM_LOOP;
      window.SHAPES = SHAPES;
      window.TEXT_PRESETS = TEXT_PRESETS;
      window.RATIOS = RATIOS;
      window.FONTS = (typeof Fonts !== 'undefined' && Fonts.all) ? Fonts.all() : ['Arial', 'sans-serif'];
      window.TRANSITIONS = Object.entries(TRANS).map(([id, v]) => ({ id, name: v.name, cat: v.cat }));
      window.UID = uid;
      window.clamp = clamp;
      window.lerp = lerp;
      window.fmtTC = fmtTC;
      window.fmtDur = fmtDur;
      window.hexToRgb = hexToRgb;
      window.kfValue = kfValue;
      window.setKf = setKf;
      window.hasKfAt = hasKfAt;
      window.setProp = setProp;
      window.getProp = getProp;
      window.selClips = selClips;
      window.clipEnd = clipEnd;
      window.getTrack = getTrack;
      window.getClip = getClip;
      window.projectDur = projectDur;
      window.mainTrack = mainTrack;
      window.mediaOf = mediaOf;
      window.isVisual = isVisual;
      window.hasAudio = hasAudio;
      window.newClip = newClip;
      window.defaultText = defaultText;
      window.commit = commit;
      window.edit = edit;
      window.touch = touch;
      window.select = select;
      window.placeClip = placeClip;
      window.addMediaClip = addMediaClip;
      window.addOverlayClip = addOverlayClip;
      window.splitClip = splitClip;
      window.removeClips = removeClips;
      window.shiftKf = shiftKf;
      window.truncKf = truncKf;
      window.frameStep = frameStep;
      window.Ease = Ease;
      window.icon = icon;
      window.paintRange = paintRange;

      // Mobile-expected API
      this.setupMobileAPI();
    },

    setupMobileAPI() {
      // NOTE: desktop model is S.project.tracks[] (track objects) + S.project.clips[]
      // (flat, clip.track = track id). Mobile code must use clipsOf(track.id) for a
      // track's clips. Do NOT install a `tracks` getter: it recursed on itself,
      // ran while S.project was null, and broke commit() track filtering.

      // Engine.totalDuration()
      Engine.totalDuration = () => S.project ? projectDur() : 0;

      // Engine.getClipById()
      Engine.getClipById = (id) => S.project ? getClip(id) : undefined;

      // Engine.getClipBounds(clip, time) - returns {x, y, w, h} in canvas coordinates
      Engine.getClipBounds = (clip, time) => {
        if (!clip || time < clip.start || time >= clip.start + clip.dur) return null;
        const P = S.project;
        const W = P.w, H = P.h;
        const base = Engine.baseSize(clip, W, H);
        const lt = time - clip.start;
        const m = (typeof animMods === 'function') ? animMods(clip, lt) : { sx: 1, sy: 1, dx: 0, dy: 0, rot: 0, alpha: 1, blur: 0 };
        const px = kfValue(clip, 'x', lt);
        const py = kfValue(clip, 'y', lt);
        const ps = kfValue(clip, 'scale', lt);
        const pr = kfValue(clip, 'rot', lt);
        const po = kfValue(clip, 'opacity', lt);

        const w = base.w * ps * m.sx;
        const h = base.h * ps * m.sy;
        const x = W / 2 + (px + m.dx) * W - w / 2;
        const y = H / 2 + (py + m.dy) * H - h / 2;

        return { x, y, w, h };
      };

      // Engine.renderFrame: mobile calls (ctx, time); desktop/exporter calls (ctx, W, H, t)
      const origRenderFrame = Engine.renderFrame;
      Engine.renderFrame = (ctx, a, b, c) => {
        if (c !== undefined) return origRenderFrame(ctx, a, b, c);
        return origRenderFrame(ctx, ctx.canvas.width, ctx.canvas.height, a);
      };

      // Engine.animMods - needed for getClipBounds
      Engine.animMods = (clip, lt) => {
        const ai = clip.animIn, ao = clip.animOut, al = clip.animLoop;
        let dx = 0, dy = 0, sx = 1, sy = 1, rot = 0, alpha = 1, blur = 0;
        // In animation
        if (ai.type !== 'none' && lt < ai.dur) {
          const p = clamp(lt / ai.dur, 0, 1);
          const e = Ease[ai.ease] || Ease.inOut;
          switch (ai.type) {
            case 'fade': alpha *= e(p); break;
            case 'slide-up': dy = -(1 - e(p)) * 100; alpha *= e(p); break;
            case 'slide-down': dy = (1 - e(p)) * 100; alpha *= e(p); break;
            case 'slide-left': dx = -(1 - e(p)) * 100; alpha *= e(p); break;
            case 'slide-right': dx = (1 - e(p)) * 100; alpha *= e(p); break;
            case 'zoom': sx = sy = 0.5 + 0.5 * e(p); alpha *= e(p); break;
            case 'pop': sx = sy = 0.5 + 1.5 * e(p); alpha *= e(p); break;
            case 'rotate': rot = (1 - e(p)) * 360; alpha *= e(p); break;
            case 'typewriter': case 'words': break; // handled in text rendering
          }
        }
        // Out animation
        if (ao.type !== 'none' && lt > clip.dur - ao.dur) {
          const p = clamp(1 - (lt - (clip.dur - ao.dur)) / ao.dur, 0, 1);
          const e = Ease[ao.ease] || Ease.inOut;
          switch (ao.type) {
            case 'fade': alpha *= e(p); break;
            case 'slide-up': dy = (1 - e(p)) * 100; alpha *= e(p); break;
            case 'slide-down': dy = -(1 - e(p)) * 100; alpha *= e(p); break;
            case 'slide-left': dx = (1 - e(p)) * 100; alpha *= e(p); break;
            case 'slide-right': dx = -(1 - e(p)) * 100; alpha *= e(p); break;
            case 'zoom': sx = sy = 0.5 + 0.5 * e(p); alpha *= e(p); break;
            case 'pop': sx = sy = 0.5 + 1.5 * e(p); alpha *= e(p); break;
            case 'rotate': rot = e(p) * 360; alpha *= e(p); break;
          }
        }
        // Loop animation
        if (al.type !== 'none') {
          const t = lt * al.speed;
          switch (al.type) {
            case 'pulse': sx = sy = 1 + 0.1 * Math.sin(t * Math.PI * 2); break;
            case 'shake': dx = Math.sin(t * 4) * 5; dy = Math.cos(t * 3) * 3; break;
            case 'bounce': dy = -10 * Math.abs(Math.sin(t * Math.PI)); break;
            case 'swing': rot = 5 * Math.sin(t * Math.PI * 2); break;
            case 'spin': rot = t * 50; break;
            case 'breathe': sx = sy = 1 + 0.05 * Math.sin(t * Math.PI * 2); break;
            case 'flip-x': if (Math.floor(t) % 2) sx = -1; break;
            case 'flip-y': if (Math.floor(t) % 2) sy = -1; break;
          }
        }
        return { dx, dy, sx, sy, rot, alpha, blur };
      };

      // Do NOT overwrite window.animMods: desktop engine/fx call the global
      // animMods() from fx.js internally. Engine.animMods below is only an alias.

      // Mobile preview renders via Preview module on Bus 'tick'/'select';
      // desktop Engine.draw/renderSoon expect #preview/#stage (absent here).
      Engine.renderSoon = () => {};
      Engine.draw = () => {};
      Engine.togglePlay = () => Engine.toggle();
      if (!Object.getOwnPropertyDescriptor(Engine, 'playing')) {
        Object.defineProperty(Engine, 'playing', { get: () => !!S.playing, configurable: true });
      }
      H.canUndo = () => H.undoS.length > 0;
      H.canRedo = () => H.redoS.length > 0;
      window.fmtTime = fmtDur;

      // Effective filter function
      window.effectiveFilter = effectiveFilter;
      window.filterCSS = filterCSS;
      window.shapePath = shapePath;
      window.copyOf = copyOf;
      window.hexToRgb = hexToRgb;
      window.rad = rad;
      window.Scratch = Scratch;

      // TRANS transitions
      window.TRANS = TRANS;

      // Icon function for SVG
      window.icon = icon;

      // Text progress and visChars
      window.textProgress = Engine.textProgress;
      window.visChars = Engine.visChars;
      window.layoutText = Engine.layoutText;
      window.textCanvas = Engine.textCanvas;
      window.stickerCanvas = Engine.stickerCanvas;

      // Mobile Actions helpers
      this.setupMobileActions();
      this.setupAppAPI();
    },

    setupMobileActions() {
      // Split a specific clip at time t (defaults to playhead)
      Actions.splitClip = (clip, t) => {
        const created = splitClip(clip, t == null ? S.time : t);
        if (created) {
          commit();
          select([created.id]);
          toast('Clip split');
        }
      };

      // Cut a specific clip (copy + delete)
      Actions.cutClip = (clip) => {
        Actions.copyClip(clip);
        Actions.deleteClip(clip);
      };

      Actions.addTextPreset = (i) => Actions.addText(TEXT_PRESETS[i]);

      // Copy a specific clip to clipboard
      Actions.copyClip = (clip) => {
        S.clipboard = [clone(clip)];
        toast('Clip copied');
      };

      // Paste clipboard at playhead
      Actions.pasteClip = (clip) => {
        if (!S.clipboard.length) return;
        const m0 = Math.min(...S.clipboard.map(c => c.start));
        H.rec('paste');
        const ids = [];
        S.clipboard.forEach(c => {
          const n = clone(c);
          n.id = uid('c');
          n.start = S.time + c.start - m0;
          const tr = getTrack(c.track);
          placeClip(n, tr ? c.track : null);
          ids.push(n.id);
        });
        commit();
        select(ids);
      };

      // Delete a specific clip
      Actions.deleteClip = (clip) => {
        H.rec('del');
        removeClips([clip.id], false);
        commit();
        Bus.emit('select');
      };

      // Duplicate a specific clip
      Actions.duplicateClip = (clip) => {
        H.rec('dup');
        const n = clone(clip);
        n.id = uid('c');
        n.start = clipEnd(clip);
        placeClip(n, clip.track);
        commit();
        select([n.id]);
      };

      // Reverse a clip
      Actions.reverseClip = (clip) => {
        H.rec('reverse');
        clip.reverse = !clip.reverse;
        clip.speed = Math.abs(clip.speed) * (clip.reverse ? -1 : 1);
        commit();
      };

      // Fit/fill a clip
      Actions.fitFill = (clip) => {
        H.rec('fit');
        const P = S.project;
        const base = Engine.baseSize(clip, P.w, P.h);
        if (clip.scale === 1 && clip.x === 0 && clip.y === 0) {
          // Fill
          clip.scale = Math.max(P.w / base.w, P.h / base.h);
        } else {
          // Fit
          clip.x = clip.y = 0;
          clip.scale = 1;
        }
        clip.rot = 0;
        clip.kf = {};
        commit();
        Bus.emit('select');
      };

      // Remove clip from project
      Actions.removeClip = (clip) => {
        H.rec('remove');
        removeClips([clip.id], true);
        commit();
        Bus.emit('select');
      };

      // Start audio recording
      Actions.startRecording = async () => {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          const mediaRecorder = new MediaRecorder(stream);
          const chunks = [];
          mediaRecorder.ondataavailable = e => chunks.push(e.data);
          mediaRecorder.onstop = async () => {
            const blob = new Blob(chunks, { type: 'audio/wav' });
            const m = await Media.add(blob, 'audio', 'Recording ' + fmtDur(S.time) + '.wav');
            const c = newClip('audio', { mediaId: m.id, name: m.name, start: S.time, dur: m.dur });
            placeClip(c, null);
            commit();
            select([c.id]);
          };
          mediaRecorder.start();
          toast('Recording... tap again to stop');
          // Stop on next click
          const stopBtn = h('button', { class: 'btn primary', onclick: () => {
            mediaRecorder.stop();
            stream.getTracks().forEach(t => t.stop());
            stopBtn.remove();
          }}, 'Stop Recording');
          document.body.append(stopBtn);
        } catch (e) {
          toast('Recording failed: ' + e.message);
        }
      };

      // Extract audio from video clip
      Actions.extractAudio = () => {
        const cs = selClips().filter(c => c.type === 'video' && mediaOf(c));
        if (!cs.length) return;
        H.rec('extract');
        const ids = [];
        cs.forEach(c => {
          const a = newClip('audio', { mediaId: c.mediaId, name: (c.name || 'Audio') + ' (audio)', start: c.start, dur: c.dur, in: c.in, speed: c.speed, volume: c.volume });
          placeClip(a, null);
          c.muted = true;
          ids.push(a.id);
        });
        commit();
        select(ids);
        toast('Audio extracted');
      };

      // Delete a track (and its clips) by index - used by mobile timeline header
      Actions.deleteTrack = (index) => {
        const tr = S.project.tracks[index];
        if (!tr) return;
        H.rec('deltrack');
        S.project.clips = S.project.clips.filter(c => c.track !== tr.id);
        S.project.tracks.splice(index, 1);
        commit();
        Bus.emit('select');
      };
    },

    /* Desktop App surface used by shared core (panels/media/actions): projects,
       .vibecut files, subtitles, demo, diagnostics. Mirrors Desktop app.js. */
    setupAppAPI() {
      const LAST = 'vibecut:last';
      App.errors = App.errors || [];
      App.file = null; App.fileDirty = false;
      App.updateState = updateState;
      App.afterLoad = afterLoad;
      App.serialize = () => JSON.stringify({ v: 1, project: S.project, media: Media.meta() });

      App.save = async (quiet) => {
        const P = S.project; if (!P) return;
        let thumb = '';
        try {
          const src = Engine.canvas || document.querySelector('#previewCanvas');
          const c = document.createElement('canvas'); c.width = 160; c.height = Math.max(1, Math.round(160 * P.h / P.w));
          c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
          thumb = c.toDataURL('image/jpeg', .6);
        } catch (_) { }
        try { await DB.put('projects', { id: P.id, name: P.name, json: App.serialize(), updated: Date.now(), thumb, dur: projectDur() }); } catch (e) { console.warn('save to IndexedDB failed', e); }
        try { localStorage.setItem(LAST, P.id); } catch (_) { }
        S.dirty = false; updateState();
        if (!quiet) toast('Project saved');
      };

      App.load = async (id) => {
        const rec = await DB.get('projects', id); if (!rec) return false;
        Engine.pause(); Engine.disposeAll();
        const d = JSON.parse(rec.json);
        S.project = d.project; S.sel = []; S.time = 0; H.reset();
        await Media.restore(d.media);
        afterLoad();
        App.file = null; App.fileDirty = false; updateState();
        try { localStorage.setItem(LAST, id); } catch (_) { }
        return true;
      };

      App.newProject = async () => {
        if (S.dirty) await App.save(true);
        Engine.pause(); Engine.disposeAll();
        S.project = newProject(); S.media = {}; S.sel = []; S.time = 0; H.reset();
        afterLoad();
        App.file = null; App.fileDirty = false;
        await App.save(true); updateState();
      };

      App.projects = async () => {
        const list = (((await DB.all('projects')) || []).sort((a, b) => b.updated - a.updated));
        let m;
        const body = h('div', { class: 'plist' },
          list.length ? list.map(r => h('div', { class: 'pitem' + (r.id === S.project.id ? ' cur' : '') },
            h('div', { class: 'pth', style: r.thumb ? { backgroundImage: 'url(' + r.thumb + ')' } : {} }),
            h('div', { class: 'pmeta' }, h('b', null, r.name), h('small', null, new Date(r.updated).toLocaleString() + ' · ' + fmtDur(r.dur || 0))),
            h('button', { class: 'btn small', onclick: async () => { if (S.dirty) await App.save(true); m.close(); await App.load(r.id); } }, 'Open'),
            h('button', { class: 'btn small danger', onclick: async (e) => {
              if (!confirm('Delete project "' + r.name + '"?')) return;
              try { const d = JSON.parse(r.json); for (const mm of d.media || []) await DB.del('media', mm.id); } catch (_) { }
              await DB.del('projects', r.id);
              const item = e.target.closest('.pitem'); item && item.remove();
              if (r.id === S.project.id) { try { localStorage.removeItem(LAST); } catch (_) { } }
            } }, 'Delete'))) : h('div', { class: 'hint' }, 'No saved projects yet.'));
        m = modal('My projects', body, [{ label: 'New project', primary: true, onclick: () => { App.newProject(); } }, { label: 'Close' }], { wide: true });
      };

      App.importSubtitles = (txt) => {
        const list = parseSubs(txt);
        if (!list.length) return toast('No subtitles found');
        Actions.addCaptions(list, 0);
      };

      App.openBundle = async (file, handle) => {
        try {
          const parsed = await ProjectFile.parse(file);
          const header = parsed.header, blobFor = parsed.blobFor;
          if (S.dirty) await App.save(true);
          Engine.pause(); Engine.disposeAll();
          toast('Opening project…', 1500);
          for (const f of header.fonts || []) { const fb = blobFor(f); if (fb) await Fonts.addFile(new File([fb], f.name + '.ttf')); }
          S.project = header.project; S.sel = []; S.time = 0; H.reset();
          await Media.restore(header.media, async (id) => blobFor((header.media || []).find(x => x.id === id)));
          for (const mm of header.media || []) { const mm2 = S.media[mm.id]; if (mm2 && mm2.blob) { try { await DB.put('media', { id: mm2.id, blob: mm2.blob, name: mm2.name, kind: mm2.kind }); } catch (_) { } } }
          afterLoad();
          App.file = { name: file.name, handle: handle || null }; App.fileDirty = false;
          await App.save(true); updateState();
          const missing = Object.values(S.media).filter(x => x.missing).length;
          toast(missing ? 'Project opened - ' + missing + ' media file(s) were not included in the file' : 'Project opened', 4000);
        } catch (e) { console.error(e); toast('Could not open project: ' + (e.message || e), 5000); }
      };
      App.importProjectFile = (f) => App.openBundle(f);

      const safeName = () => (S.project.name || 'project').replace(/[\\/:*?"<>|]/g, '_');
      const FILE_TYPES = [{ description: 'VibeCut project', accept: { 'application/x-vibecut': ['.vibecut'] } }];
      App.saveFile = async (forceAs, opts = {}) => {
        try {
          Engine.pause(); toast('Saving project…', 1500);
          await App.save(true);
          const blob = await ProjectFile.build({ media: opts.media !== false });
          let handle = !forceAs && !opts.copy && App.file && App.file.handle;
          if (!handle && window.showSaveFilePicker) {
            handle = await window.showSaveFilePicker({ suggestedName: safeName() + '.vibecut', types: FILE_TYPES });
          }
          if (handle) { const w = await handle.createWritable(); await w.write(blob); await w.close(); if (!opts.copy) App.file = { handle, name: handle.name }; }
          else { download(blob, safeName() + '.vibecut'); if (!opts.copy) App.file = { name: safeName() + '.vibecut' }; }
          if (!opts.copy) App.fileDirty = false;
          updateState();
          toast('Project saved · ' + fmtBytes(blob.size));
        } catch (e) { if (e && e.name === 'AbortError') return; console.error(e); toast('Could not save project: ' + (e.message || e), 5000); }
      };
      App.saveFileAs = () => App.saveFile(true);

      App.openFile = async () => {
        if (window.showOpenFilePicker) {
          try { const picked = await window.showOpenFilePicker({ types: FILE_TYPES, multiple: false }); const f = await picked[0].getFile(); return App.openBundle(f, picked[0]); }
          catch (e) { if (e && e.name === 'AbortError') return; console.warn(e); }
        }
        const i = h('input', { type: 'file', accept: '.vibecut,.json', onchange: () => i.files[0] && App.openBundle(i.files[0]) });
        document.body.append(i); i.click(); setTimeout(() => i.remove(), 60000);
      };

      App.demo = async () => {
        toast('Building demo…');
        const defs = [['Sunset', BACKGROUNDS[2][1]], ['Aurora', BACKGROUNDS[4][1]], ['Grape', BACKGROUNDS[5][1]], ['Fire', BACKGROUNDS[9][1]]];
        const clips = [];
        for (const [n, cols] of defs) { const m = await addBackground(n, cols); const c = addMediaClip(m.id); c.dur = 3; commit(); clips.push(c); }
        H.rec('demo');
        const trs = ['wipeL', 'circle', 'glitch'];
        clips.slice(1).forEach((c, i) => { c.transition = { type: trs[i], dur: .8 }; });
        ['kenburns', 'pan', 'kenburnsOut', 'kenburns'].forEach((a, i) => { clips[i].animLoop = { type: a, speed: 1 }; });
        clips[1].filter.preset = 'cyber'; clips[3].filter.preset = 'golden';
        commit();
        const t1 = Actions.addText(TEXT_PRESETS[1], { start: 0.2 }); t1.text.content = 'VIBECUT'; t1.start = 0.2; t1.dur = 2.6; t1.animIn = { type: 'pop', dur: .7 }; t1.animOut = { type: 'fade', dur: .4 }; commit();
        const t2 = Actions.addText(TEXT_PRESETS[2], { start: 3.2 }); t2.text.content = 'Cut videos at the speed of vibes'; t2.start = 3.2; t2.dur = 2.6; t2.animIn = { type: 'typewriter', dur: 1.2 }; commit();
        const t3 = Actions.addText(TEXT_PRESETS[5], { start: 6.4 }); t3.text.content = 'effects · transitions\nkeyframes · filters'; t3.start = 6.4; t3.dur = 2.6; t3.animIn = { type: 'words', dur: 1.2 }; commit();
        const s1 = Actions.addSticker({ kind: 'emoji', value: '🔥' }, { start: 9.3 }); s1.start = 9.3; s1.dur = 2.5; s1.animLoop = { type: 'heartbeat', speed: 1 }; s1.x = .25; s1.y = -.2; commit();
        const s2 = Actions.addSticker({ kind: 'shape', value: 'star', color: '#ffd400', stroke: '#fff', sw: 10 }, { start: 9.6 }); s2.start = 9.6; s2.dur = 2.2; s2.x = -.25; s2.y = .15; s2.animLoop = { type: 'spin', speed: 1 }; s2.scale = .7; commit();
        const fx = Actions.addFxLayer('vignette', { start: 0 }); fx.start = 0; fx.dur = 12; commit();
        const fx2 = Actions.addFxLayer('grain', { start: 0 }); fx2.start = 0; fx2.dur = 12; fx2.fx[0].amt = 35; commit();
        const mu = await addSynthMedia(MUSIC[0], 'music');
        const mc = addMediaClip(mu.id, { start: 0 }); mc.dur = 12; mc.fadeOut = 1.5; commit();
        Timeline.zoomFit(); Engine.seek(0); select([]);
        toast('Demo ready - press play');
      };

      App.diagnostics = () => [
        'VibeCut diagnostics',
        'UA: ' + navigator.userAgent,
        'Time: ' + new Date().toISOString(),
        'Project: ' + (S.project ? S.project.name + ' ' + S.project.w + 'x' + S.project.h + ' clips=' + S.project.clips.length + ' tracks=' + S.project.tracks.length + ' media=' + Object.keys(S.media).length : 'none'),
        'Features: filter=' + ('filter' in CanvasRenderingContext2D.prototype) + ' MediaRecorder=' + (typeof MediaRecorder) + ' indexedDB=' + (typeof indexedDB) + ' savePicker=' + (typeof window.showSaveFilePicker),
        '',
        'Errors (' + (App.errors ? App.errors.length : 0) + '):',
        ...(App.errors || []),
      ].join('\n');
      App.copyDiagnostics = async () => {
        const t = App.diagnostics();
        try { await navigator.clipboard.writeText(t); toast('Diagnostics copied to clipboard'); }
        catch (_) { download(new Blob([t], { type: 'text/plain' }), 'vibecut-diagnostics.txt'); }
      };
    }
  };

  function updateState() {
    const el = $('#saveState'); if (!el) return;
    el.textContent = App.file ? App.file.name + ' · ' + (App.fileDirty ? 'unsaved changes' : 'saved') : (S.dirty ? 'Unsaved' : 'Saved');
  }

  function afterLoad() {
    if (!S.project) return;
    const pn = $('#projName'); if (pn) pn.textContent = S.project.name;
    Engine.clearTextCache && Engine.clearTextCache();
    Engine.rebuild && Engine.rebuild();
    try { Insp.render(); } catch (e) { console.warn(e); }
    try { Panels.render(); } catch (e) { console.warn(e); }
    Timeline.layout && Timeline.layout();
    Preview.resize && Preview.resize();
    Bus.emit('select');
    Engine.seek(0);
    S.dirty = false;
    updateState();
  }

  async function init() {
    if (initialized) return;
    initialized = true;

    MobileAdapter.init();

    // Placeholder project first (like Desktop boot), modules render against it
    S.project = newProject();
    Engine.canvas = document.querySelector('#previewCanvas');
    if (Engine.canvas) Engine.ctx = Engine.canvas.getContext('2d');
    Insp.init();
    Timeline.init();
    Preview.init();
    Panels.init();
    Mobile.init();
    afterLoad();

    try { await DB.open(); } catch (e) { console.warn('IndexedDB unavailable', e); }
    try { await Fonts.restore(); } catch (_) { }
    let loaded = false;
    const last = (() => { try { return localStorage.getItem('vibecut:last'); } catch (_) { return null; } })();
    if (last) { try { loaded = await App.load(last); } catch (e) { console.error(e); } }
    if (!loaded) {
      try { await App.demo(); }
      catch (e) { console.error('demo failed', e); toast('Could not build demo - import media to start'); }
      try { await App.save(true); } catch (_) { }
    }
    Bus.emit('project');

    const fileIn = document.getElementById('fileIn');
    if (fileIn) fileIn.addEventListener('change', async (e) => { await Media.importFiles([...e.target.files]); e.target.value = ''; });
    const camIn = document.getElementById('camIn');
    if (camIn) camIn.addEventListener('change', async (e) => { await Media.importFiles([...e.target.files]); e.target.value = ''; });

    setInterval(() => { if (S.dirty && !S.playing && !Engine.exporting) App.save(true); }, 4000);
    addEventListener('beforeunload', () => { if (S.dirty) App.save(true); });
    Bus.on('edit', () => { App.fileDirty = true; updateState(); });
    Bus.on('project', () => { App.fileDirty = true; updateState(); });

    // Hide loading screen
    $('#loading').classList.add('hidden');
    $('#app').classList.remove('hidden');
    // Layouts measured while #app was hidden need a re-run now that it has size
    Timeline.layout && Timeline.layout();
    Preview.resize && Preview.resize();

    // Show gestures help on first visit
    if (!localStorage.getItem('vibecut_gestures_seen')) {
      setTimeout(() => Mobile.showHelp(), 900);
    }

    // Start render loop
    requestAnimationFrame(tick);
  }

  let lastTime = 0;
  function tick(now) {
    const dt = (now - lastTime) / 1000;
    lastTime = now;
    Engine.tick && Engine.tick(dt);
    Bus.emit('tick', now);
    requestAnimationFrame(tick);
  }

  // Expose globally (same object Desktop code uses as bare `App`)
  Object.assign(App, { init, S, Engine, Insp, Timeline, Preview, Panels, Mobile });
  window.App = App;

  // Auto-init when DOM ready (async boot: DB restore / demo build)
  const boot = () => init().catch(e => {
    console.error('boot failed', e);
    const l = $('#loading'); l && l.classList.add('hidden');
    const a = $('#app'); a && a.classList.remove('hidden');
    try { toast('Startup error: ' + (e.message || e)); } catch (_) { }
  });
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();