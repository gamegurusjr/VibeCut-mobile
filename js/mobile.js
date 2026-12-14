/* VibeCut Mobile - shell controller: topbar, transport, dock, panels, menus */
const Mobile = (() => {
  const M = { panel: null, contextMenu: null };
  let playBtn, bigPlay, timecodeEl, ratioSel;

  const $id = (id) => document.getElementById(id);
  const clipLabel = (c) => (c.name || c.type || 'Clip');

  M.init = () => {
    playBtn = $id('tPlay'); bigPlay = $id('bigPlay'); timecodeEl = $id('timecode'); ratioSel = $id('bRatioMobile');

    // Transport
    $id('tPlay').onclick = () => Engine.toggle();
    bigPlay.onclick = () => Engine.toggle();
    $id('tStart').onclick = () => Engine.seek(0);
    $id('tEnd').onclick = () => Engine.seek(projectDur());
    $id('tPrev').onclick = () => Engine.seek(S.time - frameStep());
    $id('tNext').onclick = () => Engine.seek(S.time + frameStep());
    $id('tLoop').onclick = (e) => { S.loop = !S.loop; e.currentTarget.classList.toggle('on', S.loop); };
    $id('tGrid').onclick = (e) => { S.showGrid = !S.showGrid; e.currentTarget.classList.toggle('on', S.showGrid); };
    $id('tSafe').onclick = (e) => { S.showSafe = !S.showSafe; e.currentTarget.classList.toggle('on', S.showSafe); };
    $id('tFull').onclick = () => M.toggleFullscreen();

    // Canvas ratio (synced with project)
    RATIOS.forEach(r => ratioSel.append(h('option', { value: r.id }, r.label)));
    ratioSel.onchange = () => {
      const r = RATIOS.find(x => x.id === ratioSel.value); if (!r) return;
      H.rec('ratio'); S.project.w = r.w; S.project.h = r.h; S.dirty = true;
      Engine.clearTextCache(); Bus.emit('project'); Bus.emit('select');
      if (typeof Preview !== 'undefined' && Preview.resize) Preview.resize();
    };

    // Top bar
    $id('btnMenu').onclick = () => M.showMenu();
    $id('btnExportTop').onclick = () => Exporter.dialog();
    $id('btnUndoTop').onclick = () => H.undo();
    $id('btnRedoTop').onclick = () => H.redo();
    $id('projNameWrap').onclick = () => {
      const n = prompt('Project name', S.project.name);
      if (n) { S.project.name = n; $id('projName').textContent = n; S.dirty = true; App.updateState && App.updateState(); }
    };

    // Timeline toolbar
    $id('btnMagnet').onclick = (e) => { S.magnet = !S.magnet; e.currentTarget.classList.toggle('on', S.magnet); if (S.magnet) { H.rec('magnet'); commit(); } };
    $id('btnSnap').onclick = (e) => { S.snap = !S.snap; e.currentTarget.classList.toggle('on', S.snap); };
    $id('btnMarker').onclick = () => Actions.marker();
    $id('btnZoomIn').onclick = () => Timeline.zoomIn();
    $id('btnZoomOut').onclick = () => Timeline.zoomOut();
    $id('btnZoomFit').onclick = () => Timeline.zoomFit();
    $id('btnAddTrack').onclick = () => M.showAddTrack();

    // Dock
    document.querySelectorAll('.dock-btn').forEach(b => { b.onclick = () => M.onTool(b.dataset.tool); });
    document.querySelectorAll('[data-close-panel]').forEach(b => { b.onclick = () => M.closePanels(); });

    Bus.on('edit', M.updateToolbar);
    Bus.on('project', M.updateToolbar);
    Bus.on('project', M.syncRatio);
    Bus.on('play', M.updatePlay);
    Bus.on('tick', M.updateTimecode);
    Bus.on('select', M.onSelect);

    M.updateToolbar(); M.updatePlay(); M.updateTimecode(); M.syncRatio();
  };

  M.updateToolbar = () => {
    const u = $id('btnUndoTop'), r = $id('btnRedoTop');
    if (u) u.disabled = !H.undoS.length;
    if (r) r.disabled = !H.redoS.length;
    if (App.updateState) App.updateState();
  };

  M.updatePlay = () => {
    if (playBtn) playBtn.replaceChildren(icon(S.playing ? 'pause' : 'play'));
    if (bigPlay) { bigPlay.style.display = S.playing ? 'none' : 'flex'; bigPlay.replaceChildren(icon('play')); }
  };

  M.updateTimecode = () => {
    if (!timecodeEl || !S.project) return;
    timecodeEl.textContent = fmtTC(S.time, S.project.fps) + ' / ' + fmtTC(projectDur(), S.project.fps);
  };

  M.syncRatio = () => {
    if (!ratioSel || !S.project) return;
    const r = RATIOS.find(x => x.w === S.project.w && x.h === S.project.h);
    ratioSel.value = r ? r.id : '';
  };

  M.toggleFullscreen = () => {
    const w = $id('previewWrapper');
    try {
      if (document.fullscreenElement) document.exitFullscreen();
      else if (w.requestFullscreen) w.requestFullscreen().catch(() => toast('Fullscreen not available'));
      else toast('Fullscreen not available in this browser');
    } catch (e) { toast('Fullscreen not available'); }
  };

  /* ---------- panels (library / inspector, in-flow) ---------- */
  M.openPanel = (which) => {
    M.panel = which;
    $id('libraryPanel').hidden = which !== 'library';
    $id('inspectorPanel').hidden = which !== 'inspector';
    document.querySelectorAll('.dock-btn').forEach(b => {
      const t = b.dataset.tool;
      const on = (which === 'inspector' && (t === 'edit' || t === 'canvas')) ||
                 (which === 'library' && t === M._libTool);
      b.classList.toggle('on', !!on);
    });
  };

  M.closePanels = () => {
    M.panel = null; M._keepProjectPanel = false;
    $id('libraryPanel').hidden = true;
    $id('inspectorPanel').hidden = true;
    document.querySelectorAll('.dock-btn').forEach(b => b.classList.remove('on'));
  };

  M.onSelect = () => {
    const clip = selClips()[0];
    if (clip) {
      M._keepProjectPanel = false;
      $id('inspTitle').textContent = 'Edit · ' + clipLabel(clip);
      M.openPanel('inspector');
    } else if (M.panel === 'inspector' && !M._keepProjectPanel) {
      M.closePanels();
    }
  };

  M.onTool = (tool) => {
    if (tool === 'export') { Exporter.dialog(); return; }
    if (tool === 'edit') {
      if (M.panel === 'inspector' && !M._keepProjectPanel) { M.closePanels(); return; }
      M._keepProjectPanel = false;
      const clip = selClips()[0];
      $id('inspTitle').textContent = clip ? 'Edit · ' + clipLabel(clip) : 'Edit';
      M.openPanel('inspector'); Insp.render();
      return;
    }
    if (tool === 'canvas') {
      M._keepProjectPanel = true;
      select([]);
      $id('inspTitle').textContent = 'Canvas & project';
      M.openPanel('inspector'); Insp.render();
      return;
    }
    // library tools (ids match Desktop Panels tabs)
    M._keepProjectPanel = false;
    M._libTool = tool;
    const names = { media: 'Media', audio: 'Audio', text: 'Text', stickers: 'Stickers', effects: 'Effects', trans: 'Transitions', captions: 'Captions', filters: 'Filters', adjust: 'Adjustment', record: 'Record' };
    $id('libTitle').textContent = names[tool] || tool;
    M.openPanel('library');
    Panels.show(tool);
  };

  /* ---------- menus / modals ---------- */
  M.showMenu = () => {
    let m;
    const item = (label, fn, ic) => h('button', { class: 'btn wide line', onclick: () => { m.close(); fn(); } }, ic ? icon(ic, 'sm') : null, label);
    const body = h('div', { class: 'menulist' },
      item('New project', () => App.newProject(), 'plus'),
      item('Open project file…', () => App.openFile(), 'media'),
      item('My projects…', () => App.projects(), 'grid'),
      item('Save project file', () => App.saveFile(), 'check'),
      item('Save project file as…', () => App.saveFileAs(), 'check'),
      item('Save copy without media', () => App.saveFile(true, { media: false, copy: true }), 'copy'),
      item('Import media…', () => $id('fileIn').click(), 'import'),
      item('Load demo project', () => App.demo(), 'effects'),
      item('Gestures & shortcuts', () => M.showHelp(), 'keys'),
      item('Copy diagnostics', () => App.copyDiagnostics(), 'check'));
    m = modal('Menu', body, [{ label: 'Close' }]);
  };

  M.showAddTrack = () => {
    let m;
    const item = (label, kind) => h('button', { class: 'btn wide line', onclick: () => { m.close(); edit('track', () => addTrack(kind)); toast((kind === 'audio' ? 'Audio' : 'Video') + ' track added'); } }, label);
    const body = h('div', { class: 'menulist' },
      item('Video / overlay track', 'video'),
      item('Audio track', 'audio'),
      h('div', { class: 'hint' }, 'Text, stickers and adjustment layers always land on the top track automatically.'));
    m = modal('Add track', body, [{ label: 'Close' }]);
  };

  M.showHelp = () => {
    const g = (k, desc) => h('div', { class: 'gesture' }, h('kbd', null, k), h('span', null, desc));
    modal('Gestures', h('div', { class: 'gesture-list' },
      g('Tap clip', 'Select a clip and open its editor'),
      g('Long press clip', 'Clip menu: split, duplicate, delete, effects tools…'),
      g('Drag clip', 'Move it. Drag its edges to trim'),
      g('Drag ruler', 'Scrub the playhead'),
      g('Pinch timeline', 'Zoom the timeline in / out'),
      g('Pinch preview', 'Scale the selected clip; two fingers + twist rotates'),
      g('Drag preview clip', 'Move the selected clip on the canvas'),
      g('Double-tap preview', 'Fit / fill the selected clip'),
      g('Tap empty track', 'Deselects. Use Media to add clips'),
      g('X (panel header)', 'Close the editing panel')), [{ label: 'Got it', primary: true }]);
    localStorage.setItem('vibecut_gestures_seen', '1');
  };

  /* ---------- context menu (long press a clip) ---------- */
  M.showContextMenu = (clip, pos) => {
    M.hideContextMenu();
    const m = mediaOf(clip);
    const seekIn = () => { if (S.time <= clip.start + 0.05 || S.time >= clipEnd(clip) - 0.05) Engine.seek(clip.start + clip.dur / 2); };
    const sel = () => select([clip.id]);
    const menu = h('div', { class: 'context-menu', role: 'menu' },
      h('div', { class: 'cm-header' }, clipLabel(clip)),
      h('button', { class: 'cm-item', onclick: () => { seekIn(); Actions.splitClip(clip); M.hideContextMenu(); } }, icon('split'), ' Split at playhead'),
      h('button', { class: 'cm-item', onclick: () => { Actions.duplicateClip(clip); M.hideContextMenu(); } }, icon('copy'), ' Duplicate'),
      h('button', { class: 'cm-item', onclick: () => { Actions.copyClip(clip); M.hideContextMenu(); } }, icon('copy'), ' Copy'),
      h('button', { class: 'cm-item', onclick: () => { Actions.cutClip(clip); M.hideContextMenu(); } }, icon('split'), ' Cut'),
      h('button', { class: 'cm-item', onclick: () => { Engine.seek(clip.start); Actions.pasteClip(clip); M.hideContextMenu(); } }, icon('plus'), ' Paste here'),
      h('button', { class: 'cm-item', onclick: () => { sel(); Actions.trimStart(); M.hideContextMenu(); } }, icon('trimL'), ' Trim start to playhead'),
      h('button', { class: 'cm-item', onclick: () => { sel(); Actions.trimEnd(); M.hideContextMenu(); } }, icon('trimR'), ' Trim end to playhead'),
      clip.type === 'video' ? h('button', { class: 'cm-item', onclick: () => { sel(); seekIn(); Actions.freeze(); M.hideContextMenu(); } }, icon('freeze'), ' Freeze frame') : null,
      clip.type === 'video' ? h('button', { class: 'cm-item', onclick: () => { sel(); Actions.extractAudio(); M.hideContextMenu(); } }, icon('audio'), ' Extract audio') : null,
      h('button', { class: 'cm-item', onclick: () => { sel(); Actions.toggleMute(); M.hideContextMenu(); } }, icon(clip.muted ? 'mute' : 'vol'), clip.muted ? ' Unmute' : ' Mute'),
      (m && m.peaks) ? h('button', { class: 'cm-item', onclick: () => { sel(); Actions.normalize(); M.hideContextMenu(); } }, icon('vol'), ' Normalize loudness') : null,
      (m && m.buffer) ? h('button', { class: 'cm-item', onclick: () => { sel(); Actions.detectBeats(); M.hideContextMenu(); } }, icon('flag'), ' Detect beats') : null,
      (m && m.peaks) ? h('button', { class: 'cm-item', onclick: () => { sel(); Actions.removeSilence(); M.hideContextMenu(); } }, icon('split'), ' Remove silence') : null,
      h('button', { class: 'cm-item', onclick: () => { Actions.fitFill(clip); M.hideContextMenu(); } }, icon('fit'), ' Fit / Fill'),
      h('button', { class: 'cm-item', onclick: () => { M.openPanel('inspector'); M._keepProjectPanel = false; $id('inspTitle').textContent = 'Edit · ' + clipLabel(clip); Insp.render(); M.hideContextMenu(); } }, icon('adjust'), ' Edit clip…'),
      h('button', { class: 'cm-item danger', onclick: () => { Actions.deleteClip(clip); M.hideContextMenu(); } }, icon('trash'), ' Delete'),
      h('button', { class: 'cm-item danger', onclick: () => { Actions.removeClip(clip); M.hideContextMenu(); } }, icon('trash'), ' Ripple delete'));
    document.body.appendChild(menu);
    M.contextMenu = { el: menu, clip };
    const r = menu.getBoundingClientRect();
    menu.style.left = Math.max(8, Math.min(pos.x, innerWidth - r.width - 8)) + 'px';
    menu.style.top = Math.max(8, Math.min(pos.y, innerHeight - r.height - 8)) + 'px';
    setTimeout(() => document.addEventListener('click', closeOnOutside, { once: true }), 0);
  };

  function closeOnOutside(e) {
    if (M.contextMenu && !M.contextMenu.el.contains(e.target)) M.hideContextMenu();
  }

  M.hideContextMenu = () => {
    if (M.contextMenu) { M.contextMenu.el.remove(); M.contextMenu = null; }
  };

  /* ---------- toasts (also backs the global toast()) ---------- */
  M.toast = (msg, duration = 2500) => {
    const container = $('#toastContainer') || (() => {
      const c = h('div', { id: 'toastContainer', class: 'toast-container' });
      document.body.appendChild(c); return c;
    })();
    const t = h('div', { class: 'toast' }, msg);
    container.appendChild(t);
    requestAnimationFrame(() => t.classList.add('show'));
    setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, duration);
  };

  /* ---------- export (delegates to Desktop Exporter; it downloads itself) ---------- */
  M.export = async (format) => {
    const name = (S.project.name || 'vibecut').replace(/[\\/:*?"<>|]/g, '_');
    try {
      if (format === 'mp4' || format === 'webm') {
        const mime = format === 'webm' ? 'video/webm' : 'video/mp4';
        if (!window.MediaRecorder || !MediaRecorder.isTypeSupported(mime)) return M.toast('Video export not supported in this browser');
        await Exporter.video({ mime, ext: format, name, short: 1080, fps: S.project.fps || 30, q: 1 });
      } else if (format === 'gif') {
        await Exporter.gif({ name, fps: 15 });
      } else if (format === 'png' || format === 'jpg') {
        await Exporter.frame({ name, type: format, short: 1080 });
      } else if (format === 'wav') {
        await Exporter.wav({ name });
      } else if (format === 'srt') {
        Actions.exportSRT();
      } else {
        M.toast('Unsupported format: ' + format);
      }
    } catch (e) {
      console.error(e);
      M.toast('Export failed: ' + e.message);
    }
  };

  M.showExportSheet = () => Exporter.dialog();

  return M;
})();

// Global toast function (core code calls toast())
window.toast = (msg, dur) => Mobile.toast(msg, dur);
