// Proportion grid: settings sheet + standalone "Grid Tool" screen.
import { store } from './store.js';
import { $, h, modal, gridSVG, setHeader, iconBtn, pickImage, fileToImage, toast, setHandoff } from './ui.js';

const COLORS = ['#ef4444', '#f97316', '#22c55e', '#3b82f6', '#a855f7', '#111827', '#ffffff'];

export function gridOpts() {
  const s = store.get().settings;
  return { n: s.gridN || 6, color: s.gridColor || '#ef4444', diagonals: !!s.gridDiag, labels: !!s.gridLabels };
}
export function gridMarkup() {
  const o = gridOpts();
  return gridSVG(o.n, o.color, o);
}

export function openGridSettings(onChange) {
  const o = gridOpts();
  const { card } = modal(`
    <h3 style="margin-top:0">Proportion grid</h3>
    <label class="field"><span>Grid size: <b id="gN">${o.n} × ${o.n}</b></span>
      <input type="range" min="3" max="15" value="${o.n}" id="gRange"></label>
    <span class="muted small">Line colour</span>
    <div class="palette" id="gCol" style="margin:6px 0 12px">${COLORS.map(c => `<button data-c="${c}" style="background:${c}" class="${c === o.color ? 'sel' : ''}" aria-label="${c}"></button>`).join('')}</div>
    <label class="row"><input type="checkbox" id="gDiag" ${o.diagonals ? 'checked' : ''}> Diagonal guides</label>
    <label class="row" style="margin-top:8px"><input type="checkbox" id="gLab" ${o.labels ? 'checked' : ''}> Cell labels (A1, B2…)</label>
    <button class="btn block" style="margin-top:16px" data-close>Done</button>`);
  const apply = () => { store.update(s => {
    s.settings.gridN = +$('#gRange', card).value;
    s.settings.gridDiag = $('#gDiag', card).checked;
    s.settings.gridLabels = $('#gLab', card).checked;
  }); $('#gN', card).textContent = `${store.get().settings.gridN} × ${store.get().settings.gridN}`; onChange && onChange(); };
  $('#gRange', card).oninput = apply;
  $('#gDiag', card).onchange = apply;
  $('#gLab', card).onchange = apply;
  $('#gCol', card).onclick = e => {
    const c = e.target.dataset.c; if (!c) return;
    store.update(s => { s.settings.gridColor = c; });
    card.querySelectorAll('#gCol button').forEach(b => b.classList.toggle('sel', b.dataset.c === c));
    onChange && onChange();
  };
}

// Standalone grid tool: any photo + grid, for the classic grid drawing method.
export function gridToolView(root) {
  let imgURL = null, showGrid = true;
  setHeader('Grid Tool', { back: '#/photo', actions: [iconBtn('#', 'Grid settings', () => openGridSettings(render))] });
  root.appendChild(h(`<div>
    <p class="muted" style="margin-top:0">Pick a photo. Draw the same grid lightly on your paper, then copy one square at a time.</p>
    <div class="stage" id="gStage" style="background:#f1f5f9"><div class="empty" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center">No image yet</div></div>
    <div class="toolrow">
      <button class="btn grow" id="gPick">Choose photo</button>
      <button class="btn secondary" id="gToggle">Hide grid</button>
      <button class="btn secondary" id="gAR">AR</button>
    </div>
    <p class="muted small" id="gHint"></p>
  </div>`));
  const stage = $('#gStage', root);
  let lastBlob = null;
  function render() {
    if (!imgURL) return;
    stage.innerHTML = `<img src="${imgURL}" alt="">` + (showGrid ? gridMarkup() : '');
    const o = gridOpts();
    $('#gHint', root).textContent = `Grid ${o.n}×${o.n}. Tip: on paper, divide width and height into ${o.n} equal parts.`;
  }
  $('#gPick', root).onclick = async () => {
    const f = await pickImage(); if (!f) return;
    const img = await fileToImage(f);
    // square-pad so grid cells stay square relative to the stage
    const c = document.createElement('canvas');
    const side = Math.max(img.naturalWidth, img.naturalHeight);
    c.width = c.height = Math.min(1400, side);
    const s = c.width / side, x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    x.drawImage(img, (c.width - img.naturalWidth * s) / 2, (c.height - img.naturalHeight * s) / 2, img.naturalWidth * s, img.naturalHeight * s);
    lastBlob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.92));
    if (imgURL) URL.revokeObjectURL(imgURL);
    imgURL = URL.createObjectURL(lastBlob);
    render();
  };
  $('#gToggle', root).onclick = e => { showGrid = !showGrid; e.target.textContent = showGrid ? 'Hide grid' : 'Show grid'; render(); };
  $('#gAR', root).onclick = () => {
    if (!lastBlob) return toast('Choose a photo first');
    setHandoff({ blob: lastBlob, title: 'Grid photo' });
    location.hash = '#/ar';
  };
  return () => { if (imgURL) URL.revokeObjectURL(imgURL); };
}
