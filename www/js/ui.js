// Small UI helpers shared by all screens.
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function h(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.childElementCount === 1 ? t.content.firstElementChild : t.content;
}

let toastTimer;
export function toast(msg, ms = 2200) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

export function modal(html, { onClose } = {}) {
  const m = $('#modal'), card = $('.modal-card', m);
  card.innerHTML = html;
  m.classList.remove('hidden');
  const close = () => { m.classList.add('hidden'); card.innerHTML = ''; m.onclick = null; onClose && onClose(); };
  m.onclick = e => { if (e.target === m) close(); };
  $$('[data-close]', card).forEach(b => b.onclick = close);
  return { card, close };
}

export function confirmBox(text, okLabel = 'OK') {
  return new Promise(res => {
    const { card, close } = modal(`<p style="margin-top:0">${esc(text)}</p>
      <div class="row"><button class="btn secondary grow" data-no>Cancel</button><button class="btn grow" data-yes>${esc(okLabel)}</button></div>`,
      { onClose: () => res(false) });
    $('[data-no]', card).onclick = () => { close(); };
    $('[data-yes]', card).onclick = () => { res(true); $('#modal').classList.add('hidden'); card.innerHTML = ''; };
  });
}

export function setHeader(title, { back = false, actions = [] } = {}) {
  $('#title').textContent = title;
  const bb = $('#backBtn');
  bb.classList.toggle('hidden', !back);
  bb.onclick = () => (typeof back === 'string' ? (location.hash = back) : history.back());
  const ta = $('#topActions');
  ta.innerHTML = '';
  actions.forEach(a => ta.appendChild(a));
}

export function iconBtn(label, title, onClick, on = false) {
  const b = document.createElement('button');
  b.className = 'icon-btn' + (on ? ' on' : '');
  b.innerHTML = label; b.title = title; b.setAttribute('aria-label', title);
  b.onclick = onClick;
  return b;
}

export function pickImage() {
  return new Promise(res => {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = 'image/*';
    i.onchange = () => res(i.files[0] || null);
    i.click();
  });
}

export function fileToImage(fileOrBlob) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(fileOrBlob);
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = rej;
    img.src = url;
  });
}

export function loadImage(src) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
}

// Downscale any image to a max dimension and return a JPEG/PNG blob.
export async function shrinkImage(img, max = 1200, type = 'image/jpeg') {
  const s = Math.min(1, max / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
  const c = document.createElement('canvas');
  c.width = Math.round((img.naturalWidth || img.width) * s);
  c.height = Math.round((img.naturalHeight || img.height) * s);
  const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  x.drawImage(img, 0, 0, c.width, c.height);
  return new Promise(r => c.toBlob(r, type, 0.9));
}

export const fmtTime = sec => {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
  return h ? `${h}h ${m}m` : `${m}m`;
};

// SVG grid overlay (cells n x n) sized to a box using viewBox 0..100.
export function gridSVG(n, color = '#ef4444', { diagonals = false, labels = false } = {}) {
  let lines = '';
  for (let i = 1; i < n; i++) {
    const p = (i * 100) / n;
    lines += `<line x1="${p}" y1="0" x2="${p}" y2="100"/><line x1="0" y1="${p}" x2="100" y2="${p}"/>`;
  }
  if (diagonals) lines += `<line x1="0" y1="0" x2="100" y2="100"/><line x1="100" y1="0" x2="0" y2="100"/>`;
  let txt = '';
  if (labels) {
    const fs = Math.max(2, 22 / n);
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++)
      txt += `<text x="${(c * 100) / n + 0.8}" y="${(r * 100) / n + fs + 0.3}" font-size="${fs}">${String.fromCharCode(65 + (r % 26))}${c + 1}</text>`;
  }
  return `<svg class="gridlayer" viewBox="0 0 100 100" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%">
    <g stroke="${color}" stroke-width="0.35" vector-effect="non-scaling-stroke" opacity="0.85">${lines}
    <rect x="0" y="0" width="100" height="100" fill="none"/></g>
    <g fill="${color}" opacity="0.7" font-family="sans-serif">${txt}</g></svg>`;
}

// Save / share a blob – native share sheet on Android app, download on web.
export async function saveBlob(blob, filename) {
  const cap = window.Capacitor;
  if (cap && cap.isNativePlatform && cap.isNativePlatform()) {
    try {
      const b64 = await blobToBase64(blob);
      const call = (plugin, method, opts) =>
        cap.Plugins && cap.Plugins[plugin] && cap.Plugins[plugin][method]
          ? cap.Plugins[plugin][method](opts)
          : cap.nativePromise(plugin, method, opts);
      const w = await call('Filesystem', 'writeFile', { path: filename, data: b64, directory: 'CACHE' });
      await call('Share', 'share', { title: filename, files: [w.uri], dialogTitle: 'Save or share' });
      return;
    } catch (e) { console.warn('native share failed', e); toast('Share failed: ' + (e.message || e)); return; }
  }
  try {
    const file = new File([blob], filename, { type: blob.type });
    if (navigator.canShare && navigator.canShare({ files: [file] }) && /Android|iPhone|iPad/i.test(navigator.userAgent)) {
      await navigator.share({ files: [file], title: filename });
      return;
    }
  } catch (e) { if (e.name === 'AbortError') return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

export function blobToBase64(blob) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1]);
    r.onerror = rej;
    r.readAsDataURL(blob);
  });
}
export function blobToDataURL(blob) {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); });
}

// Pass an image between screens (e.g. tutorial -> AR) without the URL.
let handoff = null;
export const setHandoff = (data) => { handoff = data; };
export const takeHandoff = () => { const d = handoff; handoff = null; return d; };
