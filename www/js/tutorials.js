// Learn tab: catalog, search, categories, and the step-by-step viewer.
import { TUTORIALS, CATEGORIES, tutorialById } from './tutorials-data.js';
import { store, toggleBookmark, isBookmarked, markCompleted, startDrawingTimer, stopDrawingTimer, currentStreak, idb } from './store.js';
import { $, $$, h, esc, setHeader, iconBtn, toast, setHandoff, fmtTime, modal } from './ui.js';
import { gridMarkup, openGridSettings } from './grid.js';
import { LESSONS } from './masterclass.js';

const SW = 2.6;

export function tutorialSVG(t, upto, { animate = false, highlight = true, mono = false, bg = false } = {}) {
  let body = '';
  t.steps.slice(0, upto + 1).forEach((s, si) => {
    const isCur = si === upto;
    const col = mono ? '#111' : isCur && highlight ? '#f97316' : '#334155';
    s.p.forEach(raw => {
      const p = typeof raw === 'string' ? { d: raw } : raw;
      if (p.guide) {
        if (mono) return; // guides are not traced
        body += `<path d="${p.d}" fill="none" stroke="#94a3b8" stroke-width="1.2" stroke-dasharray="4 4"/>`;
      } else if (p.fill) {
        body += `<path d="${p.d}" fill="${col}" stroke="${col}" stroke-width="1" ${animate && isCur ? 'style="opacity:0;animation:fadein .5s .6s forwards"' : ''}/>`;
      } else {
        body += `<path d="${p.d}" fill="none" stroke="${col}" stroke-width="${SW}" stroke-linecap="round" stroke-linejoin="round" ${animate && isCur ? 'pathLength="1" class="draw-new"' : ''}/>`;
      }
    });
  });
  return `<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">${bg ? '<rect width="200" height="200" fill="#fff"/>' : ''}
    <style>@keyframes fadein{to{opacity:1}}</style>${body}</svg>`;
}

// Render a tutorial (all steps, black) to a PNG blob for AR tracing.
export function tutorialPNG(t, upto = t.steps.length - 1, size = 1024) {
  const svg = tutorialSVG(t, upto, { mono: true, highlight: false });
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = c.height = size;
      c.getContext('2d').drawImage(img, 0, 0, size, size);
      c.toBlob(res, 'image/png');
    };
    img.onerror = rej;
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  });
}

function card(t) {
  const s = store.get();
  return `<a class="tcard" href="#/t/${t.id}">
    <div class="thumb">${tutorialSVG(t, t.steps.length - 1, { mono: true })}</div>
    ${s.completed[t.id] ? '<span class="badge-done">✓ Done</span>' : ''}
    ${isBookmarked(t.id) ? '<span class="badge-bm">🔖</span>' : ''}
    <div class="meta"><b>${esc(t.title)}</b><span class="muted small">${t.cat} · ${t.level} · ${t.steps.length} steps</span></div></a>`;
}

async function guideCard(g) {
  const url = URL.createObjectURL(g.thumb || g.blob);
  return `<a class="tcard" href="#/guide/${g.id}">
    <div class="thumb"><img src="${url}" alt=""></div>
    <div class="meta"><b>${esc(g.title)}</b><span class="muted small">My guide · 9 steps</span></div></a>`;
}

export function learnView(root) {
  const s = store.get();
  let cat = sessionStorage.getItem('ss_cat') || 'All', q = '';
  setHeader('SketchSathi');
  const done = Object.keys(s.completed).length;
  root.appendChild(h(`<div>
    <div class="hero">
      <h2>${s.name ? `Hi ${esc(s.name)}! ` : ''}Let's draw today ✏️</h2>
      <div class="muted small">Step-by-step lessons, AR tracing and photo guides – free forever, no ads.</div>
      <div class="stats">
        <div class="stat"><b>🔥 ${currentStreak()}</b><span>day streak</span></div>
        <div class="stat"><b>${done}</b><span>completed</span></div>
        <div class="stat"><b>${fmtTime(s.drawSeconds)}</b><span>drawing time</span></div>
      </div>
    </div>
    <input type="text" id="search" placeholder="Search tutorials (cat, face, car…)" autocomplete="off">
    <h2>Masterclasses</h2>
    <div class="chips" id="mcRow">${LESSONS.map(l => `<a class="chip" style="text-decoration:none" href="#/master/${l.id}">${l.icon} ${esc(l.title)}${s.masterDone[l.id] ? ' ✓' : ''}</a>`).join('')}</div>
    <h2>Tutorials</h2>
    <div class="chips" id="cats"></div>
    <div class="tgrid" id="tgrid" style="margin-top:10px"></div>
    <div class="card" style="margin-top:16px">
      <b>Want a tutorial for anything?</b>
      <p class="muted small" style="margin:6px 0 10px">Turn any photo or picture into your own 9-step tutorial. It is saved under “My Guides”.</p>
      <a class="btn small" href="#/photo">Create from a photo</a>
    </div>
  </div>`));

  const cats = [...CATEGORIES, 'Bookmarked', 'My Guides'];
  const catsEl = $('#cats', root);
  catsEl.innerHTML = cats.map(c => `<button class="chip ${c === cat ? 'active' : ''}" data-c="${c}">${c}</button>`).join('');
  catsEl.onclick = e => {
    const c = e.target.dataset.c; if (!c) return;
    cat = c; sessionStorage.setItem('ss_cat', c);
    $$('.chip', catsEl).forEach(b => b.classList.toggle('active', b.dataset.c === c));
    renderGrid();
  };
  $('#search', root).oninput = e => { q = e.target.value.trim().toLowerCase(); renderGrid(); };

  async function renderGrid() {
    const grid = $('#tgrid', root);
    if (cat === 'My Guides') {
      const guides = await idb.all('guides');
      const items = guides.filter(g => !q || g.title.toLowerCase().includes(q));
      grid.innerHTML = items.length ? (await Promise.all(items.map(guideCard))).join('') : '<div class="empty" style="grid-column:1/-1">No guides yet. Create one from the Photo tab.</div>';
      return;
    }
    let list = TUTORIALS;
    if (cat === 'Bookmarked') list = store.get().bookmarks.map(tutorialById).filter(Boolean);
    else if (cat !== 'All') list = list.filter(t => t.cat === cat);
    if (q) list = list.filter(t => (t.title + ' ' + t.cat).toLowerCase().includes(q));
    grid.innerHTML = list.length ? list.map(card).join('') : '<div class="empty" style="grid-column:1/-1">Nothing here yet.</div>';
  }
  renderGrid();
}

export function tutorialView(root, id) {
  const t = tutorialById(id);
  if (!t) { root.innerHTML = '<div class="empty">Tutorial not found.</div>'; return; }
  let step = 0, showGrid = false;
  const bm = iconBtn(isBookmarked(id) ? '🔖' : '☆', 'Bookmark', () => {
    const on = toggleBookmark(id);
    bm.innerHTML = on ? '🔖' : '☆';
    toast(on ? 'Bookmarked' : 'Bookmark removed');
  });
  const gb = iconBtn('#', 'Grid', () => { showGrid = !showGrid; gb.classList.toggle('on', showGrid); render(false); });
  const gs = iconBtn('⚙', 'Grid settings', () => openGridSettings(() => { showGrid = true; gb.classList.add('on'); render(false); }));
  setHeader(t.title, { back: '#/learn', actions: [bm, gb, gs] });

  root.appendChild(h(`<div>
    <div class="stage" id="stage"></div>
    <div class="stepbar" id="bar">${t.steps.map(() => '<i></i>').join('')}</div>
    <div class="row between"><span class="pill accent" id="stepNo"></span><span class="pill">${t.level}</span></div>
    <p class="steptext" id="stext"></p>
    <div class="stepnav">
      <button class="btn secondary" id="prev">‹ Back</button>
      <button class="btn" id="next">Next ›</button>
    </div>
    <div class="toolrow">
      <button class="btn ghost small grow" id="toAR">◉ Trace in AR</button>
      <button class="btn ghost small grow" id="replay">↻ Replay step</button>
      <button class="btn ghost small grow" id="all">👁 Full picture</button>
    </div>
  </div>`));

  const stage = $('#stage', root);
  function render(animate = true) {
    stage.innerHTML = tutorialSVG(t, step, { animate }) + (showGrid ? gridMarkup() : '');
    $$('#bar i', root).forEach((el, i) => el.classList.toggle('done', i <= step));
    $('#stepNo', root).textContent = `Step ${step + 1} of ${t.steps.length}`;
    $('#stext', root).textContent = t.steps[step].t;
    $('#prev', root).disabled = step === 0;
    const last = step === t.steps.length - 1;
    const nb = $('#next', root);
    nb.textContent = last ? (store.get().completed[id] ? '✓ Completed – again?' : '✓ I finished it!') : 'Next ›';
  }
  $('#prev', root).onclick = () => { if (step > 0) { step--; render(); } };
  $('#next', root).onclick = () => {
    if (step < t.steps.length - 1) { step++; render(); return; }
    markCompleted(id);
    modal(`<div class="center"><div style="font-size:54px">🎉</div><h3>Great job!</h3>
      <p class="muted">“${esc(t.title)}” is marked as completed. Take a photo of your drawing in AR to track your progress.</p>
      <div class="row"><a class="btn secondary grow" href="#/learn" data-close>More tutorials</a><button class="btn grow" data-close>Stay</button></div></div>`);
    render(false);
  };
  $('#replay', root).onclick = () => render(true);
  $('#all', root).onclick = () => {
    stage.innerHTML = tutorialSVG(t, t.steps.length - 1, { highlight: false }) + (showGrid ? gridMarkup() : '');
    setTimeout(() => render(false), 1800);
  };
  $('#toAR', root).onclick = async () => {
    const blob = await tutorialPNG(t, step);
    setHandoff({ blob, title: t.title });
    location.hash = '#/ar';
  };
  render();
  startDrawingTimer('tutorial');
  return () => stopDrawingTimer();
}
