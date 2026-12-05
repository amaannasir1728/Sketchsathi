// AR tracing camera: projects a stencil over the live camera so you can trace on real paper.
import { idb, uid, bump, startDrawingTimer, stopDrawingTimer } from './store.js';
import { $, $$, h, toast, pickImage, fileToImage, takeHandoff, esc } from './ui.js';
import { stencilFrom } from './imageproc.js';
import { gridMarkup, openGridSettings } from './grid.js';

export function arView(root) {
  document.body.classList.add('immersive');
  root.classList.add('full');
  const el = h(`<div id="ar">
    <video playsinline muted autoplay></video>
    <div class="overlay-wrap"><canvas></canvas><div class="ov-grid"></div></div>
    <div class="ar-msg hidden" id="arMsg"></div>
    <div class="ar-top" id="arTop">
      <button class="icon-btn" id="arClose" aria-label="Close">✕</button>
      <span id="arRec" class="rec hidden">● REC 0:00</span>
      <div class="row">
        <button class="icon-btn" id="arTorch" title="Torch">🔦</button>
        <button class="icon-btn" id="arFocus" title="Lock focus on paper">🎯</button>
        <button class="icon-btn" id="arFlip" title="Switch camera">⟲</button>
        <button class="icon-btn" id="arLock" title="Lock screen">🔒</button>
      </div>
    </div>
    <div class="ar-bottom" id="arBottom">
      <div class="panel" id="arPanel"></div>
      <div class="tabs" id="arTabs">
        <button class="icon-btn on" data-p="image">🖼 Image</button>
        <button class="icon-btn" data-p="adjust">◐ Adjust</button>
        <button class="icon-btn" data-p="move">✥ Transform</button>
        <button class="icon-btn" data-p="camera">📷 Camera</button>
        <button class="icon-btn" data-p="hide">▾ Hide</button>
      </div>
      <div class="row between" style="padding:4px 10px 0">
        <a class="icon-btn" href="#/me/gallery" title="Gallery" style="text-decoration:none">🗂</a>
        <button class="shutter" id="arShot" aria-label="Take photo"></button>
        <button class="icon-btn" id="arVid" title="Record video">⏺ Video</button>
      </div>
    </div>
    <div class="locked-hint hidden" id="arLockedHint">🔒 Locked – press and hold anywhere to unlock</div>
  </div>`);
  root.appendChild(el);

  const video = $('video', el), wrap = $('.overlay-wrap', el), ov = $('canvas', wrap), gridHost = $('.ov-grid', wrap);
  const S = { opacity: 0.5, threshold: 0, invert: false, x: 0, y: 0, scale: 1, rot: 0, mirror: false, flipV: false, zoom: 1, grid: false, locked: false, torch: false, focusLock: false, facing: 'environment', lightbox: false };
  let src = null, stream = null, track = null, caps = {}, wakeLock = null, rec = null, recChunks = [], recStart = 0, recTimer = null, panel = 'image', dead = false;

  // ---------- image ----------
  async function setImage(blob, title, persist = true) {
    const img = await fileToImage(blob);
    const max = 1400, s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    src = document.createElement('canvas');
    src.width = Math.round(img.naturalWidth * s); src.height = Math.round(img.naturalHeight * s);
    src.getContext('2d').drawImage(img, 0, 0, src.width, src.height);
    S.x = S.y = 0; S.rot = 0; S.scale = 1;
    layout(); renderStencil(); applyTransform();
    if (title) toast('Tracing: ' + title);
    if (persist) idb.put('gallery', { id: 'ar-last', type: 'arsrc', blob, title: title || '', created: 0 }).catch(() => {});
    if (panel === 'image') showPanel('image');
  }
  function layout() {
    if (!src) return;
    const vw = window.innerWidth, vh = window.innerHeight;
    const fit = Math.min((vw * 0.85) / src.width, (vh * 0.6) / src.height);
    wrap.style.width = src.width * fit + 'px';
    wrap.style.height = src.height * fit + 'px';
    wrap.style.marginLeft = -(src.width * fit) / 2 + 'px';
    wrap.style.marginTop = -(src.height * fit) / 2 + 'px';
  }
  let rq = 0;
  function renderStencil() {
    if (!src) return;
    cancelAnimationFrame(rq);
    rq = requestAnimationFrame(() => {
      const st = stencilFrom(src, S.threshold, S.invert);
      ov.width = st.width; ov.height = st.height;
      ov.getContext('2d').drawImage(st, 0, 0);
    });
  }
  function applyTransform() {
    wrap.style.opacity = S.opacity;
    wrap.style.transform = `translate(${S.x}px, ${S.y}px) rotate(${S.rot}deg) scale(${S.scale * (S.mirror ? -1 : 1)}, ${S.scale * (S.flipV ? -1 : 1)})`;
    gridHost.innerHTML = S.grid ? gridMarkup() : '';
    wrap.classList.toggle('hidden', !src);
  }

  // ---------- camera ----------
  async function startCamera() {
    stopCamera();
    const msg = $('#arMsg', el);
    if (S.lightbox) { video.classList.add('hidden'); el.style.background = '#fff'; msg.classList.add('hidden'); return; }
    el.style.background = '#000'; video.classList.remove('hidden');
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera API not available (needs HTTPS or the app).');
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: S.facing }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
      if (dead) { stream.getTracks().forEach(t => t.stop()); return; }
      video.srcObject = stream;
      await video.play().catch(() => {});
      track = stream.getVideoTracks()[0];
      caps = track.getCapabilities ? track.getCapabilities() : {};
      msg.classList.add('hidden');
      $('#arTorch', el).style.opacity = caps.torch ? 1 : 0.4;
      $('#arFocus', el).style.opacity = caps.focusMode && caps.focusMode.includes('manual') ? 1 : 0.4;
      applyZoom();
    } catch (e) {
      console.warn(e);
      msg.classList.remove('hidden');
      msg.innerHTML = `<div style="font-size:40px">📷</div><b>Camera not available</b><span class="small">${esc(e.message || e.name || e)}</span>
        <button class="btn" id="arRetry">Try again</button><button class="btn secondary" id="arLB">Use lightbox mode instead</button>
        <span class="small" style="opacity:.8">Lightbox: put thin paper on the screen and trace through it.</span>`;
      $('#arRetry', msg).onclick = startCamera;
      $('#arLB', msg).onclick = () => { S.lightbox = true; startCamera(); showPanel('camera'); };
    }
  }
  function stopCamera() {
    if (stream) stream.getTracks().forEach(t => t.stop());
    stream = null; track = null; caps = {}; S.torch = false; S.focusLock = false;
    $('#arTorch', el)?.classList.remove('on'); $('#arFocus', el)?.classList.remove('on');
  }
  async function applyZoom() {
    if (track && caps.zoom) {
      const z = Math.min(caps.zoom.max, Math.max(caps.zoom.min, caps.zoom.min * S.zoom));
      try { await track.applyConstraints({ advanced: [{ zoom: z }] }); video.style.transform = ''; return; } catch {}
    }
    video.style.transform = S.zoom > 1 ? `scale(${S.zoom})` : '';
  }
  $('#arTorch', el).onclick = async () => {
    if (!track || !caps.torch) return toast('Torch not supported on this camera');
    S.torch = !S.torch;
    try { await track.applyConstraints({ advanced: [{ torch: S.torch }] }); $('#arTorch', el).classList.toggle('on', S.torch); }
    catch { S.torch = false; toast('Could not switch torch'); }
  };
  $('#arFocus', el).onclick = async () => {
    if (!track || !caps.focusMode) return toast('Focus lock not supported on this camera');
    S.focusLock = !S.focusLock;
    try {
      if (S.focusLock && caps.focusMode.includes('manual')) {
        const fd = track.getSettings().focusDistance;
        await track.applyConstraints({ advanced: [fd != null ? { focusMode: 'manual', focusDistance: fd } : { focusMode: 'manual' }] });
      } else if (S.focusLock && caps.focusMode.includes('single-shot')) {
        await track.applyConstraints({ advanced: [{ focusMode: 'single-shot' }] });
      } else if (!S.focusLock) {
        await track.applyConstraints({ advanced: [{ focusMode: caps.focusMode.includes('continuous') ? 'continuous' : caps.focusMode[0] }] });
      } else throw new Error('unsupported');
      $('#arFocus', el).classList.toggle('on', S.focusLock);
      toast(S.focusLock ? 'Focus locked on paper' : 'Auto focus');
    } catch { S.focusLock = false; toast('Focus lock not supported on this camera'); }
  };
  $('#arFlip', el).onclick = () => { S.facing = S.facing === 'environment' ? 'user' : 'environment'; S.lightbox = false; startCamera(); };

  // ---------- lock & wake lock ----------
  async function keepAwake() {
    try { if ('wakeLock' in navigator && !document.hidden) wakeLock = await navigator.wakeLock.request('screen'); } catch {}
  }
  const onVis = () => { if (!document.hidden) keepAwake(); };
  document.addEventListener('visibilitychange', onVis);
  function setLocked(v) {
    S.locked = v;
    $('#arTop', el).classList.toggle('hidden', v);
    $('#arBottom', el).classList.toggle('hidden', v);
    $('#arLockedHint', el).classList.toggle('hidden', !v);
    if (v) setTimeout(() => $('#arLockedHint', el).classList.add('hidden'), 3500);
  }
  $('#arLock', el).onclick = () => { setLocked(true); toast('Screen locked'); };

  // ---------- gestures ----------
  const ptrs = new Map();
  let g0 = null, holdTimer = null;
  const isUI = t => t.closest('.ar-top, .ar-bottom, .ar-msg');
  el.addEventListener('pointerdown', e => {
    if (isUI(e.target)) return;
    if (S.locked) {
      $('#arLockedHint', el).classList.remove('hidden');
      clearTimeout(holdTimer);
      holdTimer = setTimeout(() => { setLocked(false); toast('Unlocked'); }, 1200);
      return;
    }
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    el.setPointerCapture(e.pointerId);
    startGesture();
  });
  el.addEventListener('pointermove', e => {
    if (S.locked || !ptrs.has(e.pointerId)) return;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const p = [...ptrs.values()];
    if (!g0) return;
    if (p.length === 1 && g0.n === 1) { S.x = g0.x + p[0].x - g0.p[0].x; S.y = g0.y + p[0].y - g0.p[0].y; }
    else if (p.length >= 2 && g0.n >= 2) {
      const d = Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y), a = Math.atan2(p[1].y - p[0].y, p[1].x - p[0].x);
      S.scale = Math.max(0.1, Math.min(8, g0.scale * d / g0.d));
      S.rot = g0.rot + (a - g0.a) * 180 / Math.PI;
      const mx = (p[0].x + p[1].x) / 2, my = (p[0].y + p[1].y) / 2;
      S.x = g0.x + mx - g0.mx; S.y = g0.y + my - g0.my;
    }
    applyTransform();
  });
  const end = e => {
    clearTimeout(holdTimer);
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId);
    startGesture();
    if (!ptrs.size && panel === 'move') showPanel('move');
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  function startGesture() {
    const p = [...ptrs.values()];
    if (!p.length) { g0 = null; return; }
    g0 = { n: p.length, p, x: S.x, y: S.y, scale: S.scale, rot: S.rot };
    if (p.length >= 2) {
      g0.d = Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y) || 1;
      g0.a = Math.atan2(p[1].y - p[0].y, p[1].x - p[0].x);
      g0.mx = (p[0].x + p[1].x) / 2; g0.my = (p[0].y + p[1].y) / 2;
    }
  }

  // ---------- panels ----------
  const slider = (id, label, min, max, step, val, fmt = v => v) =>
    `<label><span>${label}</span><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}"><output id="${id}o">${fmt(val)}</output></label>`;
  function showPanel(p) {
    panel = p;
    $$('#arTabs button', el).forEach(b => b.classList.toggle('on', b.dataset.p === p));
    const P = $('#arPanel', el);
    P.classList.toggle('hidden', p === 'hide');
    if (p === 'image') {
      P.innerHTML = `<div class="row wrap"><button class="btn small" id="pPick">Choose image</button>
        <a class="btn small secondary" href="#/learn" style="text-decoration:none">From tutorials</a>
        <a class="btn small secondary" href="#/photo" style="text-decoration:none">From photo guides</a></div>
        <p class="small" style="color:#cbd5e1;margin:8px 0 0">${src ? 'Drag to move · pinch to resize & rotate · then lock 🔒 and trace.' : 'Pick an image to project onto your paper.'}</p>`;
      $('#pPick', P).onclick = async () => { const f = await pickImage(); if (f) setImage(f, f.name); };
    } else if (p === 'adjust') {
      P.innerHTML = slider('pOp', 'Opacity', 0.05, 1, 0.01, S.opacity, v => Math.round(v * 100) + '%') +
        slider('pTh', 'Line art', 0, 250, 1, S.threshold, v => (+v ? v : 'off')) +
        `<div class="row wrap" style="margin-top:6px"><button class="icon-btn ${S.invert ? 'on' : ''}" id="pInv">◑ Invert</button>
         <button class="icon-btn ${S.grid ? 'on' : ''}" id="pGrid"># Grid</button><button class="icon-btn" id="pGridS">⚙ Grid</button></div>`;
      $('#pOp', P).oninput = e => { S.opacity = +e.target.value; $('#pOpo', P).textContent = Math.round(S.opacity * 100) + '%'; applyTransform(); };
      $('#pTh', P).oninput = e => { S.threshold = +e.target.value; $('#pTho', P).textContent = S.threshold || 'off'; renderStencil(); };
      $('#pInv', P).onclick = e => { S.invert = !S.invert; e.currentTarget.classList.toggle('on', S.invert); renderStencil(); };
      $('#pGrid', P).onclick = e => { S.grid = !S.grid; e.currentTarget.classList.toggle('on', S.grid); applyTransform(); };
      $('#pGridS', P).onclick = () => openGridSettings(() => { S.grid = true; applyTransform(); showPanel('adjust'); });
    } else if (p === 'move') {
      P.innerHTML = slider('pSc', 'Size', 0.1, 4, 0.01, S.scale.toFixed(2), v => Math.round(v * 100) + '%') +
        slider('pRo', 'Rotate', -180, 180, 1, Math.round(((S.rot + 540) % 360) - 180), v => v + '°') +
        `<div class="row wrap" style="margin-top:6px"><button class="icon-btn ${S.mirror ? 'on' : ''}" id="pMir">⇋ Mirror</button>
         <button class="icon-btn ${S.flipV ? 'on' : ''}" id="pFlipV">⇅ Flip</button>
         <button class="icon-btn" id="pCen">⊕ Center</button><button class="icon-btn" id="pRes">↺ Reset</button></div>`;
      $('#pSc', P).oninput = e => { S.scale = +e.target.value; $('#pSco', P).textContent = Math.round(S.scale * 100) + '%'; applyTransform(); };
      $('#pRo', P).oninput = e => { S.rot = +e.target.value; $('#pRoo', P).textContent = S.rot + '°'; applyTransform(); };
      $('#pMir', P).onclick = e => { S.mirror = !S.mirror; e.currentTarget.classList.toggle('on', S.mirror); applyTransform(); };
      $('#pFlipV', P).onclick = e => { S.flipV = !S.flipV; e.currentTarget.classList.toggle('on', S.flipV); applyTransform(); };
      $('#pCen', P).onclick = () => { S.x = S.y = 0; applyTransform(); };
      $('#pRes', P).onclick = () => { Object.assign(S, { x: 0, y: 0, scale: 1, rot: 0, mirror: false, flipV: false }); applyTransform(); showPanel('move'); };
    } else if (p === 'camera') {
      P.innerHTML = slider('pZm', 'Zoom', 1, 3, 0.05, S.zoom, v => (+v).toFixed(1) + 'x') +
        `<div class="row wrap" style="margin-top:6px"><button class="icon-btn ${S.lightbox ? 'on' : ''}" id="pLB">💡 Lightbox mode</button></div>
         <p class="small" style="color:#cbd5e1;margin:6px 0 0">Tip: put the phone on a stand or a glass, about 30 cm above the paper. Lock focus 🎯 once the paper is sharp.</p>`;
      $('#pZm', P).oninput = e => { S.zoom = +e.target.value; $('#pZmo', P).textContent = S.zoom.toFixed(1) + 'x'; applyZoom(); };
      $('#pLB', P).onclick = () => { S.lightbox = !S.lightbox; startCamera(); showPanel('camera'); if (S.lightbox) toast('Turn screen brightness up, lay paper on the screen'); };
    }
  }
  $('#arTabs', el).onclick = e => { const b = e.target.closest('button'); if (b) showPanel(b.dataset.p); };

  // ---------- capture ----------
  function frameCanvas() {
    if (!stream || !video.videoWidth) return null;
    const vw = video.videoWidth, vh = video.videoHeight;
    const cssZoom = !(track && caps.zoom) && S.zoom > 1 ? S.zoom : 1;
    const cw = vw / cssZoom, ch = vh / cssZoom;
    const c = document.createElement('canvas'); c.width = Math.round(cw); c.height = Math.round(ch);
    c.getContext('2d').drawImage(video, (vw - cw) / 2, (vh - ch) / 2, cw, ch, 0, 0, c.width, c.height);
    return c;
  }
  $('#arShot', el).onclick = async () => {
    const c = frameCanvas();
    if (!c) return toast('Camera not ready');
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.92));
    await idb.put('gallery', { id: uid(), type: 'photo', blob, created: Date.now() });
    bump('arCaptures');
    el.animate([{ background: '#fff' }, { background: '#000' }], { duration: 250 });
    toast('📸 Progress photo saved to gallery');
  };
  $('#arVid', el).onclick = async () => {
    if (rec) { rec.stop(); return; }
    if (!stream || !window.MediaRecorder) return toast('Video recording not supported here');
    const types = ['video/mp4;codecs=avc1', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
    const mimeType = types.find(t => MediaRecorder.isTypeSupported(t)) || '';
    try { rec = new MediaRecorder(stream, mimeType ? { mimeType, videoBitsPerSecond: 4e6 } : undefined); }
    catch (e) { rec = null; return toast('Could not start recording'); }
    recChunks = [];
    rec.ondataavailable = ev => ev.data.size && recChunks.push(ev.data);
    rec.onstop = async () => {
      clearInterval(recTimer);
      $('#arRec', el).classList.add('hidden'); $('#arVid', el).classList.remove('on'); $('#arVid', el).textContent = '⏺ Video';
      const blob = new Blob(recChunks, { type: rec.mimeType || 'video/webm' });
      rec = null;
      if (blob.size) { await idb.put('gallery', { id: uid(), type: 'video', blob, created: Date.now(), dur: Math.round((Date.now() - recStart) / 1000) }); bump('arCaptures'); toast('🎬 Video saved to gallery'); }
    };
    rec.start(1000); recStart = Date.now();
    $('#arVid', el).classList.add('on'); $('#arVid', el).textContent = '■ Stop';
    const r = $('#arRec', el); r.classList.remove('hidden');
    recTimer = setInterval(() => { const s = Math.round((Date.now() - recStart) / 1000); r.textContent = `● REC ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }, 500);
  };

  // ---------- lifecycle ----------
  $('#arClose', el).onclick = () => { if (history.length > 1) history.back(); else location.hash = '#/learn'; };
  const onResize = () => { layout(); };
  window.addEventListener('resize', onResize);

  (async () => {
    const hand = takeHandoff();
    if (hand && hand.blob) await setImage(hand.blob, hand.title);
    else {
      const last = await idb.get('gallery', 'ar-last').catch(() => null);
      if (last && last.blob) await setImage(last.blob, '', false);
    }
    applyTransform();
    showPanel('image');
  })();
  startCamera();
  keepAwake();
  startDrawingTimer('ar');

  return () => {
    dead = true;
    if (rec) try { rec.stop(); } catch {}
    stopCamera();
    clearInterval(recTimer);
    try { wakeLock && wakeLock.release(); } catch {}
    document.removeEventListener('visibilitychange', onVis);
    window.removeEventListener('resize', onResize);
    document.body.classList.remove('immersive');
    root.classList.remove('full');
    stopDrawingTimer();
  };
}
