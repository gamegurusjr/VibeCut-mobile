/* VibeCut Mobile - touch timeline */
const Timeline = (() => {
  const T = {
    zoom: 1,        // px per second
    minZoom: 0.3,
    maxZoom: 8,
    scrollX: 0,
    dragging: null, // { clip, track, startX, startTime, startDur, type: 'move'|'trimL'|'trimR' }
    longPressTimer: null,
    lastTap: 0,
    pinch: null,    // { dist, zoom, scrollX, centerX }
    edgeScroll: null,
    haptics: true
  };
  let root, canvas, ctx, ruler, tracksEl, playhead, mc;
  const RULER_H = 28;
  const HEAD_W = 168; // track-head column width: timeline content starts after it
  const localXY = (e) => {
    const r = root.getBoundingClientRect();
    return { x: e.center.x - r.left + T.scrollX, y: e.center.y - r.top - RULER_H };
  };

  T.init = () => {
    root = $('#timeline');
    canvas = $('#tlCanvas');
    ctx = canvas.getContext('2d');
    ruler = $('#tlRuler');
    tracksEl = $('#tlTracks');
    playhead = $('#playhead');
    mc = new Hammer(root, { touchAction: 'pan-y' });

    // Pan (one finger drag on empty space)
    mc.on('panstart panmove panend', e => onPan(e));
    // Pinch zoom
    mc.on('pinchstart pinchmove pinchend', e => onPinch(e));
    // Tap / double tap
    mc.on('tap', e => onTap(e));
    // Press (long press)
    mc.on('press', e => onPress(e));

    // Wheel zoom (desktop fallback)
    root.addEventListener('wheel', e => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        zoomAt(e.deltaY > 0 ? 0.9 : 1.1, e.clientX);
      }
    }, { passive: false });

    // Resize (also fires when #app becomes visible after boot)
    window.addEventListener('resize', T.layout);
    if (window.ResizeObserver) new ResizeObserver(() => T.layout()).observe(root);
    Bus.on('project', T.layout);
    Bus.on('tick', T.updatePlayhead);
    Bus.on('select', T.render);

    T.layout();
    requestAnimationFrame(loop);
  };

  function loop() {
    T.render();
    requestAnimationFrame(loop);
  }

  T.layout = () => {
    if (!S.project || !root) return;
    const P = S.project;
    const w = P.w, h = P.h;
    const totalSec = Engine.totalDuration();
    const pxPerSec = T.zoom * 100;
    const contentW = Math.max(root.clientWidth, HEAD_W + totalSec * pxPerSec + 200);
    // Size timeline to its tracks (capped); preview flexes to fit
    root.style.height = Math.min(RULER_H + P.tracks.length * 72, Math.round(innerHeight * 0.5)) + 'px';
    canvas.width = contentW;
    canvas.height = tracksEl.clientHeight;
    ruler.style.width = contentW + 'px';
    tracksEl.style.width = contentW + 'px';
    T.renderRuler(totalSec, pxPerSec);
    T.renderTracks(pxPerSec);
    T.clampScroll();
    T.updatePlayhead();
  };

  T.clampScroll = () => {
    const maxScroll = Math.max(0, canvas.width - root.clientWidth);
    T.scrollX = clamp(T.scrollX, 0, maxScroll);
    root.scrollLeft = T.scrollX;
  };

  T.updatePlayhead = () => {
    if (!playhead || !root) return;
    const pxPerSec = T.zoom * 100;
    const x = HEAD_W + S.time * pxPerSec - T.scrollX;
    playhead.style.transform = `translateX(${x}px)`;
    playhead.style.display = x >= -2 && x <= root.clientWidth + 2 ? 'block' : 'none';
  };

  T.render = () => {
    if (!ctx || !S.project) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const pxPerSec = T.zoom * 100;
    const P = S.project;

    // Draw track backgrounds
    P.tracks.forEach((tr, ti) => {
      const y = ti * 72;
      ctx.fillStyle = ti % 2 === 0 ? '#1a1a1a' : '#141414';
      ctx.fillRect(0, y, canvas.width, 70);
      // Track separator
      ctx.strokeStyle = '#2a2a2a';
      ctx.beginPath();
      ctx.moveTo(0, y + 70);
      ctx.lineTo(canvas.width, y + 70);
      ctx.stroke();
    });

    // Draw clips (desktop model: flat clips array, clip.track = track id)
    P.tracks.forEach((tr, ti) => {
      const y = ti * 72 + 2;
      clipsOf(tr.id).forEach(c => {
        const x = HEAD_W + c.start * pxPerSec;
        const w = c.dur * pxPerSec;
        const selected = S.sel.includes(c.id);
        drawClip(ctx, x, y, w, c, selected, pxPerSec);
      });
    });

    // Draw dragging preview
    if (T.dragging) {
      const { clip, track, startX, startTime, startDur, type } = T.dragging;
      const ti = P.tracks.indexOf(track);
      const y = ti * 72 + 2;
      let x, w;
      if (type === 'move') {
        x = startX;
        w = startDur * pxPerSec;
      } else if (type === 'trimL') {
        x = startX;
        w = Math.max(10, startDur * pxPerSec - (startX - (HEAD_W + clip.start * pxPerSec)));
      } else { // trimR
        x = HEAD_W + clip.start * pxPerSec;
        w = Math.max(10, (startX - (HEAD_W + clip.start * pxPerSec)));
      }
      ctx.globalAlpha = 0.6;
      drawClip(ctx, x, y, w, clip, true, pxPerSec);
      ctx.globalAlpha = 1;
    }
  };

  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    if (c.roundRect) c.roundRect(x, y, w, h, r);
    else c.rect(x, y, w, h);
  }

  function drawClip(ctx, x, y, w, c, selected, pxPerSec) {
    const h = 66;
    const r = 6;
    const colors = {
      video: '#0d7a6f', image: '#2d6a9e', audio: '#c45a1a',
      text: '#7b3fe4', sticker: '#e47b3f', adjust: '#3fa34d'
    };
    const bg = colors[c.type] || '#333';

    // Clip body
    ctx.fillStyle = selected ? '#3a3a3a' : bg;
    roundRect(ctx, x, y, w, h, r);
    ctx.fill();

    // Selection border
    if (selected) {
      ctx.strokeStyle = '#0d7a6f';
      ctx.lineWidth = 2;
      roundRect(ctx, x, y, w, h, r);
      ctx.stroke();
    }

    // Audio waveform from media.peaks (200 peaks/sec, as generated by Media.makeWave)
    const med = mediaOf(c);
    if (med && med.peaks && med.peaks.length && w > 24) {
      ctx.save();
      roundRect(ctx, x, y, w, h, r); ctx.clip();
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      const srcStart = c.in || 0, srcEnd = srcStart + c.dur * (c.speed || 1), pps = 200;
      for (let px = x + 2; px < x + w - 2; px += 3) {
        const tt = srcStart + (srcEnd - srcStart) * ((px - x) / w);
        const pk = med.peaks[Math.floor(tt * pps)] || 0;
        const amp = Math.min(1, pk) * (h / 2 - 6);
        ctx.moveTo(px, y + h / 2 - amp);
        ctx.lineTo(px, y + h / 2 + amp);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Thumbnail (desktop Thumbs has no .get(); media thumbnails live on media)
    const thumb = null;
    if (thumb && w > 30) {
      ctx.save();
      roundRect(ctx, x, y, w, h, r);
      ctx.clip();
      ctx.drawImage(thumb, x, y, w, h);
      ctx.restore();
    }

    // Trim handles
    if (selected && w > 20) {
      ctx.fillStyle = '#0d7a6f';
      // Left handle
      ctx.fillRect(x - 4, y, 8, h);
      // Right handle
      ctx.fillRect(x + w - 4, y, 8, h);
    }

    // Clip label
    if (w > 60) {
      ctx.font = '11px Inter, system-ui';
      ctx.fillStyle = '#fff';
      ctx.textBaseline = 'middle';
      const label = c.type === 'text' ? c.text?.content?.slice(0, 20) : c.name || c.type;
      ctx.fillText(label, x + 8, y + h / 2);
    }

    // Keyframe indicators
    if (c.kf && Object.keys(c.kf).length) {
      ctx.fillStyle = '#ffd600';
      Object.entries(c.kf).forEach(([prop, arr]) => {
        arr.forEach(kf => {
          const kx = x + kf.t * pxPerSec;
          if (kx >= x && kx <= x + w) {
            ctx.beginPath();
            ctx.arc(kx, y + h - 4, 3, 0, Math.PI * 2);
            ctx.fill();
          }
        });
      });
    }

    // Transition overlay
    if (c.transition) {
      ctx.fillStyle = 'rgba(13,122,111,0.3)';
      const tw = Math.min(c.transition.dur * pxPerSec, w);
      ctx.fillRect(x + w - tw, y, tw, h);
    }
  }

  T.renderRuler = (totalSec, pxPerSec) => {
    const majorStep = [1, 2, 5, 10, 30, 60].find(s => s * pxPerSec > 80) || 1;
    ruler.innerHTML = '';
    for (let t = 0; t <= totalSec; t += majorStep) {
      const x = HEAD_W + t * pxPerSec;
      const tick = h('div', { class: 'ruler-tick major', style: { left: x + 'px' } },
        h('span', null, fmtDur(t)));
      ruler.appendChild(tick);
    }
    for (let t = 0; t <= totalSec; t += majorStep / 5) {
      if (t % majorStep === 0) continue;
      const x = HEAD_W + t * pxPerSec;
      const tick = h('div', { class: 'ruler-tick minor', style: { left: x + 'px' } });
      ruler.appendChild(tick);
    }
    // Project markers
    (S.project.markers || []).forEach(mk => {
      const el = h('div', { class: 'ruler-marker', style: { left: (HEAD_W + mk.t * pxPerSec) + 'px', background: mk.color || '#ffd400' }, title: mk.name || '' });
      ruler.appendChild(el);
    });
  };

  T.renderTracks = (pxPerSec) => {
    tracksEl.innerHTML = '';
    S.project.tracks.forEach((tr, ti) => {
      const isAudio = tr.kind === 'audio';
      const toggle = (key, iconName, title) => h('button', {
        class: 'ibtn sm th-btn' + (tr[key] ? ' on' : ''), title, 'aria-label': title,
        onclick: (e) => { e.stopPropagation(); H.rec('track'); tr[key] = !tr[key]; S.dirty = true; Bus.emit('edit'); T.layout(); }
      }, icon(iconName, 'sm'));
      const trackEl = h('div', { class: 'tl-track', 'data-track': tr.id },
        h('div', { class: 'tl-track-head' },
          h('span', { class: 'tl-track-type' }, (tr.kind || tr.type || 'video')[0].toUpperCase()),
          h('span', { class: 'tl-track-name' }, tr.name || tr.id),
          isAudio ? toggle('muted', tr.muted ? 'mute' : 'vol', tr.muted ? 'Unmute track' : 'Mute track')
                  : toggle('hidden', tr.hidden ? 'eyeoff' : 'eye', tr.hidden ? 'Show track' : 'Hide track'),
          toggle('locked', tr.locked ? 'lock' : 'unlock', tr.locked ? 'Unlock track' : 'Lock track'),
          h('button', { class: 'ibtn sm th-btn', title: 'Delete track', 'aria-label': 'Delete track', onclick: (e) => { e.stopPropagation(); Actions.deleteTrack(ti); } }, icon('trash', 'sm'))
        )
      );
      tracksEl.appendChild(trackEl);
    });
  };

  /* -------- Touch handlers -------- */
  function onPan(e) {
    if (e.type === 'panstart') {
      const lp = localXY(e);
      const hit = hitTest(lp.x, lp.y);
      if (hit && hit.type === 'scrub') {
        T.dragging = { type: 'scrub' };
        Engine.seek(clamp(hit.x, 0, Engine.totalDuration()));
        return;
      }
      if (hit && hit.clip && !hit.track.locked) {
        const { clip, track, type } = hit;
        T.dragging = {
          clip, track, type,
          startX: HEAD_W + clip.start * T.zoom * 100,
          startTime: clip.start,
          startDur: clip.dur
        };
        select([clip.id]);
        vibrate('light');
        return;
      }
      // Pan timeline
      T.dragging = { type: 'pan', startScrollX: T.scrollX, startX: e.center.x };
    } else if (e.type === 'panmove') {
      if (!T.dragging) return;
      if (T.dragging.type === 'scrub') {
        const lp2 = localXY(e);
        Engine.seek(clamp((lp2.x - HEAD_W) / (T.zoom * 100), 0, Engine.totalDuration()));
        return;
      }
      if (T.dragging.type === 'pan') {
        const dx = (e.center.x - T.dragging.startX) / (T.zoom * 100);
        T.scrollX = clamp(T.dragging.startScrollX - dx * T.zoom * 100, 0, Math.max(0, canvas.width - root.clientWidth));
        root.scrollLeft = T.scrollX;
        // Edge scroll
        const edge = 50;
        if (e.center.x < edge) startEdgeScroll(-1);
        else if (e.center.x > root.clientWidth - edge) startEdgeScroll(1);
        else stopEdgeScroll();
      } else {
        const dx = (e.center.x - T.dragging.startX) / (T.zoom * 100);
        if (T.dragging.type === 'move') {
          T.dragging.clip.start = clamp(T.dragging.startTime + dx, 0, Engine.totalDuration() - T.dragging.clip.dur);
          if (S.magnet) snapClip(T.dragging.clip);
        } else if (T.dragging.type === 'trimL') {
          const newStart = clamp(T.dragging.startTime + dx, 0, T.dragging.clip.start + T.dragging.clip.dur - 0.1);
          T.dragging.clip.dur = T.dragging.startDur + (T.dragging.startTime - newStart);
          T.dragging.clip.start = newStart;
        } else if (T.dragging.type === 'trimR') {
          T.dragging.clip.dur = clamp(T.dragging.startDur + dx, 0.1, Engine.totalDuration() - T.dragging.clip.start);
        }
        S.dirty = true;
        Bus.emit('edit');
        vibrate('light');
      }
    } else if (e.type === 'panend') {
      stopEdgeScroll();
      if (T.dragging && T.dragging.type !== 'pan') {
        H.rec('move');
        commit();
      }
      T.dragging = null;
    }
  }

  function onPinch(e) {
    if (e.type === 'pinchstart') {
      T.pinch = {
        dist: e.distance,
        zoom: T.zoom,
        scrollX: T.scrollX,
        centerX: e.center.x
      };
    } else if (e.type === 'pinchmove' && T.pinch) {
      const scale = e.scale;
      const newZoom = clamp(T.pinch.zoom * scale, T.minZoom, T.maxZoom);
      const factor = newZoom / T.pinch.zoom;
      const screenX = T.pinch.centerX - root.getBoundingClientRect().left;
      const tcx = screenX + T.pinch.scrollX - HEAD_W;
      T.zoom = newZoom;
      T.scrollX = HEAD_W + tcx * factor - screenX;
      T.layout();
    } else if (e.type === 'pinchend') {
      T.pinch = null;
    }
  }

  function onTap(e) {
    const now = Date.now();
    const doubleTap = now - T.lastTap < 300;
    T.lastTap = now;

    const lp = localXY(e);
    const hit = hitTest(lp.x, lp.y);
    if (hit && hit.type === 'scrub') { Engine.seek(clamp(hit.x, 0, Engine.totalDuration())); return; }
    if (hit && hit.clip) {
      if (doubleTap) {
        // Double tap clip - fit/fill
        Actions.fitFill(hit.clip);
      } else {
        // Single tap - select (desktop select() updates S.sel + emits 'select')
        select([hit.clip.id]);
      }
    } else {
      // Tap empty - deselect (select() emits 'select'; Mobile.onSelect closes the panel)
      if (!doubleTap) {
        select([]);
      } else {
        // Double tap empty - zoom to fit
        T.zoom = 1;
        T.layout();
      }
    }
  }

  function onPress(e) {
    const lp = localXY(e);
    const hit = hitTest(lp.x, lp.y);
    if (hit && hit.clip) {
      vibrate('medium');
      Mobile.showContextMenu(hit.clip, e.center);
    }
  }

  function hitTest(x, y) {
    const pxPerSec = T.zoom * 100;
    if (y < 0) return { type: 'scrub', x: (x - HEAD_W) / pxPerSec };
    const ti = Math.floor(y / 72);
    const track = S.project.tracks[ti];
    if (!track) return null;
    for (const clip of clipsOf(track.id)) {
      const cx = HEAD_W + clip.start * pxPerSec;
      const cw = clip.dur * pxPerSec;
      if (x >= cx && x <= cx + cw) {
        // Check if on trim handle
        if (x < cx + 10) return { clip, track, type: 'trimL' };
        if (x > cx + cw - 10) return { clip, track, type: 'trimR' };
        return { clip, track, type: 'move' };
      }
    }
    // Empty track area - could add media
    if (y < S.project.tracks.length * 72) {
      return { track, type: 'add', x: (x - HEAD_W) / pxPerSec };
    }
    return null;
  }

  function snapClip(clip) {
    const pxPerSec = T.zoom * 100;
    const snapPoints = [0];
    S.project.tracks.forEach(tr => {
      clipsOf(tr.id).forEach(c => {
        if (c !== clip) {
          snapPoints.push(c.start, c.start + c.dur);
        }
      });
    });
    snapPoints.push(S.time);
    let best = clip.start, bestDist = Infinity;
    snapPoints.forEach(p => {
      const d = Math.abs(p - clip.start);
      if (d < bestDist && d < 20 / pxPerSec) { bestDist = d; best = p; }
    });
    clip.start = best;
  }

  function zoomAt(factor, clientX) {
    const screenX = clientX - root.getBoundingClientRect().left;
    const tcx = screenX + T.scrollX - HEAD_W;
    T.zoom = clamp(T.zoom * factor, T.minZoom, T.maxZoom);
    T.scrollX = HEAD_W + tcx * factor - screenX;
    T.layout();
  }

  let edgeScrollId = null;
  function startEdgeScroll(dir) {
    if (edgeScrollId) return;
    edgeScrollId = setInterval(() => {
      const pxPerSec = T.zoom * 100;
      T.scrollX = clamp(T.scrollX + dir * 50 * pxPerSec, 0, Math.max(0, canvas.width - root.clientWidth));
      root.scrollLeft = T.scrollX;
      T.render();
    }, 16);
  }
  function stopEdgeScroll() {
    if (edgeScrollId) { clearInterval(edgeScrollId); edgeScrollId = null; }
  }

  function vibrate(type) {
    if (!T.haptics || !navigator.vibrate) return;
    navigator.vibrate(type === 'light' ? 10 : type === 'medium' ? 30 : 50);
  }

  // Public API
  T.setZoom = (z) => { T.zoom = clamp(z, T.minZoom, T.maxZoom); T.layout(); };
  T.zoomIn = () => T.setZoom(T.zoom * 1.5);
  T.zoomOut = () => T.setZoom(T.zoom / 1.5);
  T.zoomFit = () => { T.zoom = 1; T.layout(); };

  return T;
})();