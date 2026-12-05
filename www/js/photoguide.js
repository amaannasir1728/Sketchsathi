// Photo tab: turn any photo into a 9-step drawing guide (saved as "My Guides").
import { store, idb, uid, bump, markCompleted, startDrawingTimer, stopDrawingTimer } from './store.js';
import { $, $$, h, esc, setHeader, iconBtn, toast, pickImage, fileToImage, shrinkImage, setHandoff, confirmBox, modal } from './ui.js';
import { buildGuide2, renderStep2, stepsFor } from './guide2.js';
import { gridMarkup, openGridSettings } from './grid.js';

const cache = new Map(); // id -> { detail, G }

export async function createGuideFromFile(file, title) {
  const img = await fileToImage(file);
  const blob = await shrinkImage(img, 1400);
  const thumb = await shrinkImage(img, 320);
  const id = uid();
  await idb.put('guides', { id, title: title || 'Photo guide ' + new Date().toLocaleDateString(), blob, thumb, created: Date.now(), detail: 900 });
  bump('photoGuides');
  return id;
}

export async function photoView(root) {
  setHeader('Photo → Drawing');
  root.appendChild(h(`<div>
    <div class="hero">
      <h2>Photo to drawing guide</h2>
      <p class="muted small" style="margin:4px 0 12px">Pick any photo – a person, a pet, a place, an anime screenshot. Portraits start from a head circle and guide lines, then features, clean outlines and pencil shading – 9 easy steps, fully offline.</p>
      <button class="btn block" id="pick">📷 Choose a photo</button>
    </div>
    <a class="list-item" href="#/grid"><div class="li-icon">#</div><div class="li-body"><b>Grid Tool</b><span class="muted small">Overlay a 3×3 to 15×15 grid on any photo</span></div>›</a>
    <a class="list-item" href="#/ar"><div class="li-icon">◉</div><div class="li-body"><b>AR Trace a photo</b><span class="muted small">Project any image onto your paper</span></div>›</a>
    <h2>My Guides</h2>
    <div id="glist"><div class="spinner"></div></div>
  </div>`));
  $('#pick', root).onclick = async () => {
    const f = await pickImage(); if (!f) return;
    toast('Preparing your guide…');
    try { const id = await createGuideFromFile(f); location.hash = '#/guide/' + id; }
    catch (e) { console.error(e); toast('Could not read that image'); }
  };
  const list = await idb.all('guides');
  const gl = $('#glist', root);
  if (!gl) return;
  gl.innerHTML = list.length ? '' : '<div class="empty">No guides yet – choose a photo above.</div>';
  for (const g of list) {
    const url = URL.createObjectURL(g.thumb || g.blob);
    const done = store.get().completed['guide:' + g.id];
    gl.appendChild(h(`<a class="list-item" href="#/guide/${g.id}"><div class="li-icon"><img src="${url}" alt=""></div>
      <div class="li-body"><b>${esc(g.title)}</b><span class="muted small">${new Date(g.created).toLocaleDateString()} ${done ? '· ✓ done' : ''}</span></div>›</a>`));
  }
}

const detailSide = d => (d <= 480 ? 700 : d >= 1000 ? 1200 : 900);

export async function guideView(root, id) {
  setHeader('Drawing guide', { back: '#/photo' });
  root.innerHTML = '<div class="spinner"></div><p class="center muted" id="gStatus">Analysing photo…</p>';
  const g = await idb.get('guides', id);
  if (!g) { root.innerHTML = '<div class="empty">Guide not found.</div>'; return; }
  const srcImg = await fileToImage(g.blob);
  const side = detailSide(g.detail || 900);
  let G = cache.get(id)?.side === side ? cache.get(id).G : null;
  if (!G) {
    G = await buildGuide2(srcImg, { maxSide: side, face: g.face2, onStatus: t => { const el = $('#gStatus', root); if (el) el.textContent = t; } });
    cache.set(id, { side, G });
    if (g.face2 === undefined) { g.face2 = G.faceFull || G.face || null; idb.put('guides', g).catch(() => {}); } // remember face result
  }
  const STEPS = stepsFor(G), lineSteps = G.mode === 'face' ? 6 : 5;
  let step = 0, showGrid = false, highlight = true, compare = false;
  const srcURL = URL.createObjectURL(g.blob);

  const gb = iconBtn('#', 'Grid', () => { showGrid = !showGrid; gb.classList.toggle('on', showGrid); render(); });
  const gs = iconBtn('⚙', 'Grid settings', () => openGridSettings(() => { showGrid = true; gb.classList.add('on'); render(); }));
  const more = iconBtn('⋯', 'More', () => {
    const { card, close } = modal(`<h3 style="margin-top:0">Guide options</h3>
      <label class="field"><span>Title</span><input type="text" id="mt" value="${esc(g.title)}"></label>
      <label class="field"><span>Detail level</span><select id="md">
        <option value="480" ${g.detail <= 480 ? 'selected' : ''}>Low – simple, bold lines</option>
        <option value="900" ${g.detail > 480 && g.detail < 1000 ? 'selected' : ''}>Medium (recommended)</option>
        <option value="1000" ${g.detail >= 1000 ? 'selected' : ''}>High – fine detail</option></select></label>
      <div class="row"><button class="btn secondary grow" id="mdel">🗑 Delete</button><button class="btn grow" id="msave">Save</button></div>`);
    $('#msave', card).onclick = async () => {
      g.title = $('#mt', card).value.trim() || g.title;
      const nd = +$('#md', card).value;
      const changed = detailSide(nd) !== detailSide(g.detail || 900); g.detail = nd;
      await idb.put('guides', g);
      close();
      if (changed) { cache.delete(id); root.innerHTML = ''; guideView(root, id); } else setHeader(g.title, { back: '#/photo', actions: [gb, gs, more] });
    };
    $('#mdel', card).onclick = async () => {
      close();
      if (await confirmBox('Delete this guide?', 'Delete')) { await idb.del('guides', id); cache.delete(id); location.hash = '#/photo'; }
    };
  });
  setHeader(g.title, { back: '#/photo', actions: [gb, gs, more] });

  root.innerHTML = '';
  root.appendChild(h(`<div>
    <div class="stage" id="stage" style="aspect-ratio:${G.w}/${G.h}"></div>
    <div class="stepbar" id="bar">${STEPS.map(() => '<i></i>').join('')}</div>
    <div class="row between"><span class="pill accent" id="stepNo"></span>
      <span class="pill">${G.mode === 'face' ? '🙂 Portrait guide' : '🖼 Picture guide'}</span></div>
    <h3 id="stitle" style="margin-bottom:2px"></h3>
    <p class="steptext muted" id="stext" style="margin-top:4px"></p>
    <div class="stepnav"><button class="btn secondary" id="prev">‹ Back</button><button class="btn" id="next">Next ›</button></div>
    <div class="toolrow">
      <button class="btn ghost small grow" id="toAR">◉ Trace this step</button>
      <button class="btn ghost small grow" id="cmp">🖼 Hold: photo</button>
    </div>
    <label class="row small muted" style="margin-top:10px"><input type="checkbox" id="hl" checked> Show new lines in orange</label>
  </div>`));
  const stage = $('#stage', root);
  const urls = new Map();
  const stepURL = (i, hl) => {
    const k = i + ':' + hl;
    if (!urls.has(k)) urls.set(k, renderStep2(G, i, { img: srcImg, highlight: hl, scale: 1.5 }).toDataURL('image/png'));
    return urls.get(k);
  };
  function render() {
    const src = compare ? (G.src ? (G.srcURL ||= G.src.toDataURL('image/jpeg', 0.9)) : srcURL) : stepURL(step, highlight);
    stage.innerHTML = `<img src="${src}" alt="">` + (showGrid ? gridMarkup() : '');
    $$('#bar i', root).forEach((el, i) => el.classList.toggle('done', i <= step));
    $('#stepNo', root).textContent = `Step ${step + 1} of ${STEPS.length}`;
    $('#stitle', root).textContent = STEPS[step][0];
    $('#stext', root).textContent = STEPS[step][1];
    $('#prev', root).disabled = step === 0;
    $('#next', root).textContent = step === STEPS.length - 1 ? '✓ I finished it!' : 'Next ›';
    // pre-render the next step so tapping Next feels instant
    if (step < STEPS.length - 1) setTimeout(() => stepURL(step + 1, highlight), 60);
  }
  $('#hl', root).onchange = e => { highlight = e.target.checked; render(); };
  $('#prev', root).onclick = () => { if (step > 0) { step--; render(); } };
  $('#next', root).onclick = () => {
    if (step < STEPS.length - 1) { step++; render(); return; }
    markCompleted('guide:' + id);
    toast('🎉 Guide completed!');
  };
  const cmp = $('#cmp', root);
  const on = e => { e.preventDefault(); compare = true; render(); };
  const off = () => { if (compare) { compare = false; render(); } };
  cmp.addEventListener('pointerdown', on);
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => cmp.addEventListener(ev, off));
  $('#toAR', root).onclick = async () => {
    const isLines = step < lineSteps;
    const c = renderStep2(G, step, { img: srcImg, highlight: false, trace: isLines, scale: 1.5 });
    const blob = await new Promise(r => c.toBlob(r, 'image/png'));
    setHandoff({ blob, title: g.title + ' – step ' + (step + 1) });
    location.hash = '#/ar';
  };
  render();
  startDrawingTimer('guide');
  return () => { stopDrawingTimer(); URL.revokeObjectURL(srcURL); };
}
