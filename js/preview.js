/* VibeCut Mobile - preview with pinch scale/rotate */
const Preview = (() => {
  const P = {
    scale: 1,
    rotation: 0,
    offsetX: 0,
    offsetY: 0,
    dragging: false,
    lastPointers: null,
    fitMode: 'fit' // 'fit' | 'fill'
  };
  let canvas, ctx, wrapper, mc;

  P.init = () => {
    canvas = $('#previewCanvas');
    ctx = canvas.getContext('2d');
    wrapper = $('#previewWrapper');
    mc = new Hammer(wrapper, { touchAction: 'none' });

    const pinch = mc.get('pinch'); pinch && pinch.set({ enable: true });
    const rotate = mc.get('rotate'); rotate && rotate.set({ enable: true });
    const pan = mc.get('pan'); pan && pan.set({ enable: true, direction: Hammer.DIRECTION_ALL });

    mc.on('pinchstart pinchmove pinchend', e => onPinch(e));
    mc.on('rotatestart rotatemove rotateend', e => onRotate(e));
    mc.on('panstart panmove panend', e => onPan(e));
    mc.on('doubletap', e => onDoubleTap(e));

    window.addEventListener('resize', P.resize);
    if (window.ResizeObserver) new ResizeObserver(() => P.resize()).observe(wrapper);
    Bus.on('project', P.resize);
    Bus.on('tick', P.render);
    Bus.on('select', P.render);

    P.resize();
  };

  P.resize = () => {
    if (!S.project || !wrapper || !canvas) return;
    const Pj = S.project;
    const wrapRect = wrapper.getBoundingClientRect();
    if (!wrapRect.width || !wrapRect.height) return; // app still hidden; ResizeObserver will retry
    const fit = Math.min(wrapRect.width / Pj.w, wrapRect.height / Pj.h);
    // Buffer at project resolution (capped), CSS size fits the area.
    // Engine.renderFrame draws in buffer coords (adapter passes canvas.w/h).
    const bufScale = Math.min(devicePixelRatio || 1, 1920 / Math.max(Pj.w, Pj.h));
    canvas.width = Math.max(2, Math.round(Pj.w * bufScale));
    canvas.height = Math.max(2, Math.round(Pj.h * bufScale));
    // Size the canvas element to fit; NEVER set wrapper width/height (it is the flex area)
    canvas.style.width = Math.floor(Pj.w * fit) + 'px';
    canvas.style.height = Math.floor(Pj.h * fit) + 'px';
    P.fitMode = 'fit';
    P.resetTransform();
    P.applyCssTransform();
    P.render();
  };

  P.resetTransform = () => {
    P.scale = 1;
    P.rotation = 0;
    P.offsetX = 0;
    P.offsetY = 0;
  };

  // Preview-level zoom/pan/rotate as a CSS transform on the canvas element
  // (Engine.renderFrame resets the 2d transform internally, so ctx transforms don't stick)
  P.applyCssTransform = () => {
    if (!canvas) return;
    canvas.style.transform = (P.scale !== 1 || P.rotation || P.offsetX || P.offsetY)
      ? `translate(${P.offsetX}px, ${P.offsetY}px) rotate(${P.rotation}rad) scale(${P.scale})`
      : '';
  };

  P.render = () => {
    if (!ctx || !S.project) return;
    const pj = S.project;

    P.applyCssTransform();

    // Render clips at current time (buffer coords; adapter passes canvas.w/h)
    Engine.renderFrame(ctx, S.time);

    // Overlays are drawn in project coords, scaled into buffer coords
    ctx.save();
    ctx.scale(canvas.width / pj.w, canvas.height / pj.h);
    if (S.showGrid) drawGrid(ctx);
    if (S.showSafe) drawSafeAreas(ctx);
    const sel = Array.from(S.sel).map(id => Engine.getClipById(id))[0];
    if (sel && (sel.type === 'video' || sel.type === 'image' || sel.type === 'text' || sel.type === 'sticker')) {
      drawSelectionHandles(ctx, sel);
    }
    ctx.restore();
  };

  function drawGrid(ctx) {
    const W = S.project.w, H = S.project.h;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 1; i < 3; i++) {
      ctx.moveTo(W * i / 3, 0); ctx.lineTo(W * i / 3, H);
      ctx.moveTo(0, H * i / 3); ctx.lineTo(W, H * i / 3);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawSelectionHandles(ctx, clip) {
    const box = Engine.getClipBounds(clip, S.time);
    if (!box) return;

    ctx.save();
    ctx.strokeStyle = '#0d7a6f';
    ctx.lineWidth = 2 / P.scale;
    ctx.setLineDash([8 / P.scale, 4 / P.scale]);
    ctx.strokeRect(box.x, box.y, box.w, box.h);
    ctx.setLineDash([]);

    // Corner handles
    const hs = 16 / P.scale;
    const corners = [
      { x: box.x, y: box.y },
      { x: box.x + box.w, y: box.y },
      { x: box.x + box.w, y: box.y + box.h },
      { x: box.x, y: box.y + box.h }
    ];
    ctx.fillStyle = '#0d7a6f';
    corners.forEach(c => {
      ctx.beginPath();
      ctx.arc(c.x, c.y, hs, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  function drawSafeAreas(ctx) {
    const w = S.project.w, h = S.project.h;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.lineWidth = 1;
    ctx.setLineDash([10, 5]);
    // Title safe (90%)
    ctx.strokeRect(w * 0.05, h * 0.05, w * 0.9, h * 0.9);
    // Action safe (80%)
    ctx.strokeRect(w * 0.1, h * 0.1, w * 0.8, h * 0.8);
    ctx.setLineDash([]);
    ctx.restore();
  }

  /* -------- Touch handlers -------- */
  function onPinch(e) {
    if (e.type === 'pinchstart') {
      P.lastPointers = { scale: P.scale };
    } else if (e.type === 'pinchmove') {
      const sel = Array.from(S.sel).map(id => Engine.getClipById(id))[0];
      if (sel && (sel.type === 'video' || sel.type === 'image' || sel.type === 'text' || sel.type === 'sticker')) {
        // Scale selected clip
        const newScale = clamp(P.lastPointers.scale * e.scale, 0.1, 5);
        const factor = newScale / (sel.scale || 1);
        H.rec('transform');
        sel.scale = newScale;
        S.dirty = true;
        Bus.emit('edit');
        vibrate('light');
      } else {
        // Scale preview
        P.scale = clamp(P.lastPointers.scale * e.scale, 0.25, 4);
        clampOffsets();
      }
    } else if (e.type === 'pinchend') {
      P.lastPointers = null;
    }
    P.render();
  }

  function onRotate(e) {
    if (e.type === 'rotatestart') {
      P.lastPointers = { rotation: P.rotation };
    } else if (e.type === 'rotatemove') {
      const sel = Array.from(S.sel).map(id => Engine.getClipById(id))[0];
      if (sel && (sel.type === 'video' || sel.type === 'image' || sel.type === 'text' || sel.type === 'sticker')) {
        // Rotate selected clip
        H.rec('transform');
        sel.rot = P.lastPointers.rotation + e.rotation * Math.PI / 180;
        S.dirty = true;
        Bus.emit('edit');
        vibrate('light');
      } else {
        // Rotate preview
        P.rotation = P.lastPointers.rotation + e.rotation * Math.PI / 180;
      }
    } else if (e.type === 'rotateend') {
      P.lastPointers = null;
    }
    P.render();
  }

  function onPan(e) {
    if (e.type === 'panstart') {
      P.dragging = true;
    } else if (e.type === 'panmove' && P.dragging) {
      const sel = Array.from(S.sel).map(id => Engine.getClipById(id))[0];
      if (sel && (sel.type === 'video' || sel.type === 'image' || sel.type === 'text' || sel.type === 'sticker')) {
        // Move selected clip
        H.rec('transform');
        sel.x += e.deltaX / P.scale;
        sel.y += e.deltaY / P.scale;
        S.dirty = true;
        Bus.emit('edit');
      } else {
        // Pan preview
        P.offsetX += e.deltaX;
        P.offsetY += e.deltaY;
        clampOffsets();
      }
      P.render();
    } else if (e.type === 'panend') {
      P.dragging = false;
    }
  }

  function onDoubleTap(e) {
    const sel = Array.from(S.sel).map(id => Engine.getClipById(id))[0];
    if (sel) {
      // Fit/fill selected clip
      Actions.fitFill(sel);
    } else {
      // Toggle fit/fill preview
      P.fitMode = P.fitMode === 'fit' ? 'fill' : 'fit';
      P.resetTransform();
      P.render();
    }
    vibrate('medium');
  }

  function clampOffsets() {
    const cw = canvas.clientWidth || canvas.width, ch = canvas.clientHeight || canvas.height;
    const maxX = (cw * (P.scale - 1)) / 2 + cw * 0.25;
    const maxY = (ch * (P.scale - 1)) / 2 + ch * 0.25;
    P.offsetX = clamp(P.offsetX, -maxX, maxX);
    P.offsetY = clamp(P.offsetY, -maxY, maxY);
  }

  function vibrate(type) {
    if (!navigator.vibrate) return;
    navigator.vibrate(type === 'light' ? 10 : 30);
  }

  return P;
})();