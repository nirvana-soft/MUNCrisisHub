// Raster atlas viewer (ported from HistoAtlas map.js). The base image's native resolution
// anchors every overlay. One pointer pans; two pointers pinch-zoom; wheel zooms at the cursor.
// Markers live in an unscaled overlay so icons stay crisp at any magnification.

export function createMapViewer({ frame, stage, status, panel, fullscreenButton, onTap, fill = false }) {
  const s = {
    baseSrc: '', mapWidth: Math.max(1, frame.clientWidth), mapHeight: Math.max(1, frame.clientHeight),
    x: 0, y: 0, zoom: 1, left: 0, top: 0, scale: 1, pointers: new Map(), pickStart: null, pickCallback: null,
    originalBodyOverflow: null
  };
  const controller = new AbortController();
  const { signal } = controller;

  function syncDimensions() {
    const base = stage.querySelector('img.layer-base');
    const src = base?.getAttribute('src') || '';
    if (src !== s.baseSrc) { s.baseSrc = src; s.zoom = 1; s.x = 0; s.y = 0; s.pointers.clear(); }
    const w = base?.naturalWidth || (base ? s.mapWidth : frame.clientWidth);
    const hgt = base?.naturalHeight || (base ? s.mapHeight : frame.clientHeight);
    if (w > 0 && hgt > 0) { s.mapWidth = w; s.mapHeight = hgt; stage.style.width = `${w}px`; stage.style.height = `${hgt}px`; }
    render();
  }
  const currentScale = () => (fill ? Math.max : Math.min)(Math.max(1, frame.clientWidth) / s.mapWidth, Math.max(1, frame.clientHeight) / s.mapHeight) * s.zoom;

  let pendingFrame = 0;
  let markerNodes = [];
  function render() {
    const scale = currentScale();
    s.scale = scale;
    s.left = (frame.clientWidth - s.mapWidth * scale) / 2 + s.x;
    s.top = (frame.clientHeight - s.mapHeight * scale) / 2 + s.y;
    if (!pendingFrame) pendingFrame = requestAnimationFrame(paintFrame);
  }
  function paintFrame() {
    pendingFrame = 0;
    const scale = s.scale;
    stage.style.transform = `translate(${s.left}px, ${s.top}px) scale(${scale})`;
    positionMarkers();
  }
  function positionMarkers() {
    for (const marker of markerNodes) {
      const x = s.left + Number(marker.dataset.mapX) / 100 * s.mapWidth * s.scale;
      const y = s.top + Number(marker.dataset.mapY) / 100 * s.mapHeight * s.scale;
      const popup = marker.classList.contains('marker-popup');
      if (marker.classList.contains('anchored-editor')) {
        const left = x + marker.offsetWidth + 14 < frame.clientWidth ? x + 14 : x - marker.offsetWidth - 14;
        marker.style.left = Math.max(8, Math.min(frame.clientWidth - marker.offsetWidth - 8, left)) + 'px';
      } else marker.style.left = `${Math.round(popup ? Math.max(8, Math.min(frame.clientWidth - marker.offsetWidth - 8, x - marker.offsetWidth / 2)) : x)}px`;
      marker.style.top = `${Math.round(popup ? Math.max(8, Math.min(frame.clientHeight - marker.offsetHeight - 8, y + 24)) : y)}px`;
      marker.style.visibility = 'visible';
    }
  }
  function zoomAt(next, localX, localY) {
    const prev = currentScale();
    const imageX = (localX - s.left) / prev, imageY = (localY - s.top) / prev;
    s.zoom = Math.max(fill ? 0.2 : 0.6, Math.min(8, next));
    const scale = currentScale();
    s.x = localX - (frame.clientWidth - s.mapWidth * scale) / 2 - imageX * scale;
    s.y = localY - (frame.clientHeight - s.mapHeight * scale) / 2 - imageY * scale;
    render();
  }
  const firstTwo = () => [...s.pointers.values()].slice(0, 2);
  const pinch = ([a, b]) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(b.x - a.x, b.y - a.y) });
  function updateStatus(clientX, clientY) {
    if (!status) return;
    const rect = frame.getBoundingClientRect();
    const ix = (clientX - rect.left - s.left) / Math.max(0.001, s.scale);
    const iy = (clientY - rect.top - s.top) / Math.max(0.001, s.scale);
    status.textContent = `X ${Math.round(100 * ix / s.mapWidth)}% · Y ${Math.round(100 * iy / s.mapHeight)}%   |   ${Math.round(s.zoom * 100)}% ZOOM`;
  }

  // Fullscreen with a CSS fallback for browsers without the Fullscreen API (iOS Safari).
  const fullscreenActive = () => document.fullscreenElement === panel || panel.classList.contains('atlas-fullscreen-fallback');
  function updateFullscreenButton() {
    if (!fullscreenButton) return;
    const active = fullscreenActive();
    fullscreenButton.textContent = active ? '⤢' : '⛶';
    fullscreenButton.title = active ? 'Exit fullscreen map' : 'Fullscreen map';
    fullscreenButton.setAttribute('aria-label', fullscreenButton.title);
    fullscreenButton.setAttribute('aria-pressed', String(active));
  }
  function leaveFallback() {
    if (!panel.classList.contains('atlas-fullscreen-fallback')) return;
    panel.classList.remove('atlas-fullscreen-fallback');
    document.body.style.overflow = s.originalBodyOverflow ?? '';
    s.originalBodyOverflow = null;
    updateFullscreenButton(); render();
  }
  async function toggleFullscreen() {
    if (panel.classList.contains('atlas-fullscreen-fallback')) { leaveFallback(); return; }
    if (document.fullscreenElement === panel) { await document.exitFullscreen?.(); return; }
    if (document.fullscreenElement) return;
    if (panel.requestFullscreen && document.fullscreenEnabled !== false) {
      try { await panel.requestFullscreen(); updateFullscreenButton(); render(); return; } catch { /* fall back */ }
    }
    s.originalBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    panel.classList.add('atlas-fullscreen-fallback');
    updateFullscreenButton(); render();
  }

  stage.addEventListener('load', e => { if (e.target instanceof HTMLImageElement && e.target.classList.contains('layer-base')) syncDimensions(); }, { capture: true, signal });
  const resizeObserver = new ResizeObserver(() => { if (!stage.querySelector('img.layer-base')) syncDimensions(); else render(); });
  resizeObserver.observe(frame);

  frame.addEventListener('pointerdown', e => {
    if (e.target.closest('.atlas-marker, .marker-popup, .marker-modal-backdrop, .map-float')) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.pointerType === 'touch') e.preventDefault();
    if (s.pointers.size >= 2) return;
    s.pickStart = s.pointers.size ? null : { x: e.clientX, y: e.clientY };
    s.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { frame.setPointerCapture(e.pointerId); } catch { /* optional */ }
    frame.classList.add('dragging');
  }, { signal });
  frame.addEventListener('pointermove', e => {
    if (s.pickStart && Math.hypot(e.clientX - s.pickStart.x, e.clientY - s.pickStart.y) > 5) s.pickStart = null;
    if (s.pointers.has(e.pointerId)) {
      if (e.pointerType === 'touch') e.preventDefault();
      const previous = s.pointers.get(e.pointerId);
      const before = s.pointers.size === 2 ? pinch(firstTwo()) : null;
      s.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (s.pointers.size === 1) { s.x += e.clientX - previous.x; s.y += e.clientY - previous.y; render(); }
      else if (before) {
        const after = pinch(firstTwo());
        const rect = frame.getBoundingClientRect();
        if (before.distance > 1 && after.distance > 1) zoomAt(s.zoom * after.distance / before.distance, before.x - rect.left, before.y - rect.top);
        s.x += after.x - before.x; s.y += after.y - before.y; render();
      }
    }
    updateStatus(e.clientX, e.clientY);
  }, { signal, passive: false });
  const release = e => {
    if (e.type === 'pointerup' && s.pickStart && s.pointers.has(e.pointerId) && s.pointers.size === 1 && !s.pickCallback) {
      onTap?.(document.elementFromPoint(e.clientX, e.clientY));
    } else if (e.type === 'pointerup' && s.pickCallback && s.pickStart && s.pointers.size === 1) {
      const rect = stage.getBoundingClientRect();
      const x = 100 * (e.clientX - rect.left) / rect.width, y = 100 * (e.clientY - rect.top) / rect.height;
      if (x >= 0 && x <= 100 && y >= 0 && y <= 100 && stage.querySelector('img.layer-base')) {
        const cb = s.pickCallback; s.pickCallback = null; frame.classList.remove('placing-marker');
        cb(Math.round(x * 100) / 100, Math.round(y * 100) / 100);
      }
    }
    s.pickStart = null;
    s.pointers.delete(e.pointerId);
    if (!s.pointers.size) frame.classList.remove('dragging');
  };
  frame.addEventListener('pointerup', release, { signal });
  frame.addEventListener('pointercancel', release, { signal });
  frame.addEventListener('lostpointercapture', release, { signal });
  frame.addEventListener('wheel', e => {
    if (e.target.closest('.marker-popup, .marker-modal-backdrop, .map-float')) return;
    e.preventDefault();
    const rect = frame.getBoundingClientRect();
    zoomAt(s.zoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12), e.clientX - rect.left, e.clientY - rect.top);
    updateStatus(e.clientX, e.clientY);
  }, { signal, passive: false });
  frame.addEventListener('dblclick', e => {
    if (e.target.closest('.atlas-marker, .marker-popup, .marker-modal-backdrop, .map-float')) return;
    e.preventDefault();
    const rect = frame.getBoundingClientRect();
    zoomAt(s.zoom * 1.6, e.clientX - rect.left, e.clientY - rect.top);
  }, { signal });
  // Keyboard: arrows pan, +/- zoom, 0 resets (frame is focusable).
  frame.addEventListener('keydown', e => {
    if (e.target !== frame) return;
    const step = 60;
    const keys = { ArrowLeft: () => { s.x += step; render(); }, ArrowRight: () => { s.x -= step; render(); },
      ArrowUp: () => { s.y += step; render(); }, ArrowDown: () => { s.y -= step; render(); },
      '+': () => control('in'), '=': () => control('in'), '-': () => control('out'), '0': () => control('reset') };
    if (keys[e.key]) { e.preventDefault(); keys[e.key](); }
  }, { signal });
  document.addEventListener('fullscreenchange', () => { updateFullscreenButton(); render(); }, { signal });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') leaveFallback(); }, { signal });

  function control(command) {
    if (command === 'fullscreen') return toggleFullscreen();
    if (command === 'reset') { s.x = 0; s.y = 0; s.zoom = 1; render(); return; }
    const factor = command === 'in' ? 1.25 : command === 'out' ? 0.8 : 1;
    zoomAt(s.zoom * factor, frame.clientWidth / 2, frame.clientHeight / 2);
  }

  // Glides to a point given in map percent, zooming in to at least `minZoom` and centring it in the frame.
  let glide = 0;
  function focusOn(px, py, minZoom = 3) {
    cancelAnimationFrame(glide);
    const from = { zoom: s.zoom, x: s.x, y: s.y };
    const zoom = Math.max(0.6, Math.min(8, Math.max(s.zoom, minZoom)));
    s.zoom = zoom;
    const scale = currentScale();
    const to = { zoom, x: -(Number(px) / 100 - 0.5) * s.mapWidth * scale, y: -(Number(py) / 100 - 0.5) * s.mapHeight * scale };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { Object.assign(s, to); render(); return; }
    const start = performance.now(), ms = 450;
    const step = now => {
      const t = Math.min(1, (now - start) / ms), k = 1 - Math.pow(1 - t, 3);
      // Zoom eases geometrically and the offsets linearly; the last frame lands exactly on the target.
      s.zoom = from.zoom * Math.pow(to.zoom / from.zoom, k);
      s.x = from.x + (to.x - from.x) * k; s.y = from.y + (to.y - from.y) * k;
      render();
      if (t < 1) glide = requestAnimationFrame(step);
    };
    glide = requestAnimationFrame(step);
  }

  updateFullscreenButton();
  syncDimensions();
  return {
    control,
    focusOn,
    refresh: syncDimensions,
    reposition() {
      markerNodes = frame.querySelectorAll('[data-map-x][data-map-y]');
      render();
    },
    pick(callback) { s.pickCallback = callback; s.pickStart = null; frame.classList.toggle('placing-marker', !!callback); },
    dispose() {
      cancelAnimationFrame(glide); controller.abort(); resizeObserver.disconnect(); leaveFallback(); cancelAnimationFrame(pendingFrame);
      if (document.fullscreenElement === panel) document.exitFullscreen?.().catch(() => {});
    }
  };
}
