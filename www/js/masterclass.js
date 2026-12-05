// Masterclasses: original lessons with interactive canvas demos.
import { store, markMaster, startDrawingTimer, stopDrawingTimer } from './store.js';
import { $, h, esc, setHeader, toast } from './ui.js';

// ---------- canvas helper (logical width 400) ----------
function makeCanvas(host, aspect = 0.8) {
  const c = document.createElement('canvas');
  c.className = 'mc-canvas';
  host.appendChild(c);
  const W = 400, H = Math.round(400 * aspect);
  const fit = () => {
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const cssW = c.clientWidth || 360;
    c.width = Math.round(cssW * dpr); c.height = Math.round(cssW * aspect * dpr);
    c.style.height = cssW * aspect + 'px';
  };
  fit();
  const ctx = c.getContext('2d');
  const begin = () => { const s = c.width / W; ctx.setTransform(s, 0, 0, s, 0, 0); ctx.clearRect(0, 0, W, H); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); };
  const pos = e => { const r = c.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H }; };
  return { c, ctx, W, H, begin, pos, fit };
}

// Drag handles: points = [{x,y,r?,lock?}], onMove re-renders.
function draggable(cv, points, onMove, onDown) {
  let active = null;
  cv.c.addEventListener('pointerdown', e => {
    const p = cv.pos(e);
    let best = null, bd = 28;
    points().forEach(pt => { const d = Math.hypot(pt.x - p.x, pt.y - p.y); if (d < bd) { bd = d; best = pt; } });
    if (best) { active = best; cv.c.setPointerCapture(e.pointerId); e.preventDefault(); }
    else onDown && onDown(p, e);
  });
  cv.c.addEventListener('pointermove', e => {
    if (!active) return;
    const p = cv.pos(e);
    if (active.lockY == null) active.y = Math.max(0, Math.min(cv.H, p.y));
    if (active.lockX == null) active.x = Math.max(0, Math.min(cv.W, p.x));
    active.onDrag && active.onDrag(active);
    onMove();
  });
  const up = () => { active = null; };
  cv.c.addEventListener('pointerup', up);
  cv.c.addEventListener('pointercancel', up);
}
const dot = (ctx, x, y, r = 7, col = '#f97316') => { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = col; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke(); };
const line = (ctx, a, b, col = '#111', w = 2, dash = null) => { ctx.beginPath(); ctx.setLineDash(dash || []); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke(); ctx.setLineDash([]); };
const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const label = (ctx, t, x, y, col = '#334155', size = 12) => { ctx.font = `600 ${size}px system-ui, sans-serif`; ctx.fillStyle = col; ctx.fillText(t, x, y); };

// ---------- Demo 1: values & shading techniques ----------
function demoValues(host) {
  host.innerHTML = `<label class="field"><span>Pencil pressure / darkness: <b id="vv">50%</b></span><input type="range" id="vr" min="5" max="95" value="50"></label>`;
  const cv = makeCanvas(host, 0.9);
  const rnd = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
  function draw() {
    const v = +$('#vr', host).value / 100;
    $('#vv', host).textContent = Math.round(v * 100) + '%';
    const { ctx } = cv; cv.begin();
    // value scale
    label(ctx, 'Value scale (1 = white … 9 = black)', 12, 20);
    for (let i = 0; i < 9; i++) { const g = Math.round(255 - (i / 8) * 235); ctx.fillStyle = `rgb(${g},${g},${g})`; ctx.fillRect(12 + i * 42, 30, 40, 40); ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1; ctx.strokeRect(12 + i * 42, 30, 40, 40); label(ctx, String(i + 1), 28 + i * 42, 86, '#64748b', 11); }
    const sel = Math.round(v * 8); ctx.strokeStyle = '#f97316'; ctx.lineWidth = 3; ctx.strokeRect(12 + sel * 42, 30, 40, 40);
    // four techniques
    const boxes = [['Hatching', 12, 105], ['Cross-hatching', 206, 105], ['Stippling', 12, 245], ['Blending', 206, 245]];
    boxes.forEach(([name, x, y]) => {
      label(ctx, name, x, y - 4);
      ctx.save(); ctx.beginPath(); ctx.rect(x, y, 182, 110); ctx.clip();
      ctx.strokeStyle = '#111'; ctx.lineWidth = 1;
      const gap = 3 + (1 - v) * 16;
      if (name === 'Hatching' || name === 'Cross-hatching') {
        ctx.beginPath();
        for (let k = -120; k < 200; k += gap) { ctx.moveTo(x + k, y + 110); ctx.lineTo(x + k + 110, y); }
        if (name === 'Cross-hatching') for (let k = -120; k < 300; k += gap) { ctx.moveTo(x + k, y); ctx.lineTo(x + k + 110, y + 110); }
        ctx.stroke();
      } else if (name === 'Stippling') {
        ctx.fillStyle = '#111'; const n = Math.round(v * v * 2600);
        for (let i = 0; i < n; i++) { ctx.beginPath(); ctx.arc(x + rnd() * 182, y + rnd() * 110, 1.1, 0, 7); ctx.fill(); }
      } else {
        const g = ctx.createLinearGradient(x, 0, x + 182, 0);
        const d = Math.round(255 - v * 235); g.addColorStop(0, `rgb(${d},${d},${d})`); g.addColorStop(1, '#fff');
        ctx.fillStyle = g; ctx.fillRect(x, y, 182, 110);
      }
      ctx.restore(); ctx.strokeStyle = '#cbd5e1'; ctx.strokeRect(x, y, 182, 110);
    });
  }
  $('#vr', host).oninput = draw; draw();
}

// ---------- Demo 2: light & shadow on a sphere ----------
function demoSphere(host) {
  host.innerHTML = `<label class="row small"><input type="checkbox" id="zones"> Show 5 shading zones</label>
    <p class="muted small">Drag the sun ☀ to move the light.</p>`;
  const cv = makeCanvas(host, 0.85);
  const L = { x: 90, y: 60 };
  const S = { x: 200, y: 160, r: 80 };
  const off = document.createElement('canvas'), R = 160; off.width = off.height = R * 2;
  const octx = off.getContext('2d');
  function draw() {
    const zones = $('#zones', host).checked;
    const { ctx } = cv; cv.begin();
    // light direction (z towards viewer)
    let lx = (L.x - S.x) / S.r, ly = (L.y - S.y) / S.r, lz = 0.9;
    const n = Math.hypot(lx, ly, lz); lx /= n; ly /= n; lz /= n;
    // ground + cast shadow (opposite to light)
    const gy = S.y + S.r;
    ctx.fillStyle = '#f1f5f9'; ctx.fillRect(0, gy - 10, cv.W, cv.H - gy + 10);
    const sx = S.x - lx * S.r * 1.1, sw = S.r * (1 + Math.abs(lx) * 0.9);
    const grad = ctx.createRadialGradient(sx, gy, 4, sx, gy, sw);
    grad.addColorStop(0, 'rgba(15,23,42,.75)'); grad.addColorStop(0.7, 'rgba(15,23,42,.25)'); grad.addColorStop(1, 'rgba(15,23,42,0)');
    ctx.save(); ctx.translate(sx, gy); ctx.scale(1, 0.22); ctx.translate(-sx, -gy);
    ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(sx, gy, sw, 0, 7); ctx.fill(); ctx.restore();
    // per-pixel shading
    const id = octx.createImageData(R * 2, R * 2), d = id.data;
    for (let y = 0; y < R * 2; y++) for (let x = 0; x < R * 2; x++) {
      const nx = (x - R) / R, ny = (y - R) / R, rr = nx * nx + ny * ny;
      const j = (y * R * 2 + x) * 4;
      if (rr > 1) { d[j + 3] = 0; continue; }
      const nz = Math.sqrt(1 - rr);
      const lam = nx * lx + ny * ly + nz * lz;
      let v;
      if (lam > 0) { v = 0.25 + 0.75 * lam; const spec = Math.pow(Math.max(0, lam), 40); v = Math.min(1, v + spec * 0.4); }
      else { const refl = Math.max(0, -(nx * lx + ny * ly)) * 0.18 * Math.max(0, ny); v = 0.18 + refl + 0.04; }
      if (zones) v = lam > 0.93 ? 1 : lam > 0.35 ? 0.72 : lam > 0 ? 0.48 : (v > 0.26 ? 0.33 : 0.18);
      const g = Math.round(v * 255);
      d[j] = d[j + 1] = d[j + 2] = g; d[j + 3] = 255;
    }
    octx.putImageData(id, 0, 0);
    ctx.drawImage(off, S.x - S.r, S.y - S.r, S.r * 2, S.r * 2);
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(S.x, S.y, S.r, 0, 7); ctx.stroke();
    if (zones) {
      const p = t => ({ x: S.x + lx * S.r * t, y: S.y + ly * S.r * t });
      const hi = p(0.75), cs = p(-0.3), rf = p(-0.88);
      label(ctx, 'Highlight', hi.x - 24, hi.y, '#f97316');
      label(ctx, 'Core shadow', cs.x - 34, cs.y, '#f97316');
      label(ctx, 'Reflected light', rf.x - 40, rf.y + 4, '#f97316');
      label(ctx, 'Cast shadow', sx - 34, gy + 22, '#f97316');
    }
    ctx.beginPath(); ctx.arc(L.x, L.y, 13, 0, 7); ctx.fillStyle = '#f59e0b'; ctx.fill();
    ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 3; for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; line(ctx, { x: L.x + Math.cos(a) * 18, y: L.y + Math.sin(a) * 18 }, { x: L.x + Math.cos(a) * 26, y: L.y + Math.sin(a) * 26 }, '#f59e0b', 3); }
  }
  draggable(cv, () => [L], draw);
  $('#zones', host).onchange = draw; draw();
}

// ---------- Demo 3: 3D forms ----------
function meshFor(kind) {
  const V = [], F = [];
  const N = 28;
  if (kind === 'cube') {
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) V.push([x, y, z]);
    F.push([0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]);
  } else if (kind === 'pyramid') {
    V.push([-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1], [0, -1.2, 0]);
    F.push([0, 1, 2, 3], [0, 4, 1], [1, 4, 2], [2, 4, 3], [3, 4, 0]);
  } else { // cylinder / cone
    for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2; V.push([Math.cos(a), 1, Math.sin(a)]); }
    if (kind === 'cylinder') { for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2; V.push([Math.cos(a), -1, Math.sin(a)]); } }
    else V.push([0, -1.3, 0]);
    F.push([...Array(N).keys()]);
    if (kind === 'cylinder') { F.push([...Array(N).keys()].map(i => N + i)); for (let i = 0; i < N; i++) F.push([i, (i + 1) % N, N + (i + 1) % N, N + i]); }
    else for (let i = 0; i < N; i++) F.push([i, (i + 1) % N, N]);
  }
  return { V, F };
}
function demoForms(host) {
  host.innerHTML = `<div class="chips" id="fk" style="margin:0 0 8px">${['cube', 'cylinder', 'cone', 'pyramid'].map((k, i) => `<button class="chip ${i ? '' : 'active'}" data-k="${k}">${k}</button>`).join('')}</div>
    <label class="row small"><input type="checkbox" id="hid" checked> Show hidden edges (dashed)</label>
    <label class="row small" style="margin:6px 0"><input type="checkbox" id="shd" checked> Shading</label>
    <p class="muted small">Drag on the drawing to rotate the form.</p>`;
  const cv = makeCanvas(host, 0.85);
  let kind = 'cube', yaw = 0.6, pitch = -0.45, mesh = meshFor(kind), drag = null;
  function draw() {
    const { ctx } = cv; cv.begin();
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const P = mesh.V.map(([x, y, z]) => {
      const x1 = x * cy + z * sy, z1 = -x * sy + z * cy;
      const y2 = y * cp - z1 * sp, z2 = y * sp + z1 * cp;
      const f = 4 / (4 - z2);
      return { x: 200 + x1 * 85 * f, y: 170 + y2 * 85 * f, z: z2, X: x1, Y: y2, Z: z2 };
    });
    const faces = mesh.F.map(f => {
      const a = P[f[0]], b = P[f[1]], c = P[f[2]];
      let nx = (b.Y - a.Y) * (c.Z - a.Z) - (b.Z - a.Z) * (c.Y - a.Y);
      let ny = (b.Z - a.Z) * (c.X - a.X) - (b.X - a.X) * (c.Z - a.Z);
      let nz = (b.X - a.X) * (c.Y - a.Y) - (b.Y - a.Y) * (c.X - a.X);
      const cx = f.reduce((s, i) => s + P[i].X, 0) / f.length, cyy = f.reduce((s, i) => s + P[i].Y, 0) / f.length, cz = f.reduce((s, i) => s + P[i].Z, 0) / f.length;
      if (nx * cx + ny * cyy + nz * cz < 0) { nx = -nx; ny = -ny; nz = -nz; }
      const n = Math.hypot(nx, ny, nz) || 1;
      return { f, n: [nx / n, ny / n, nz / n], z: cz, front: nz / n > 0.001 };
    });
    // ground shadow
    ctx.fillStyle = 'rgba(15,23,42,.12)'; ctx.beginPath(); ctx.ellipse(215, 270, 110, 16, 0, 0, 7); ctx.fill();
    const shade = $('#shd', host).checked;
    faces.filter(f => f.front).sort((a, b) => a.z - b.z).forEach(fc => {
      const lam = Math.max(0, fc.n[0] * -0.5 + fc.n[1] * -0.6 + fc.n[2] * 0.62);
      const g = shade ? Math.round(110 + lam * 140) : 255;
      ctx.beginPath(); fc.f.forEach((i, k) => k ? ctx.lineTo(P[i].x, P[i].y) : ctx.moveTo(P[i].x, P[i].y)); ctx.closePath();
      ctx.fillStyle = `rgb(${g},${g},${g})`; ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 1; ctx.fill(); ctx.stroke();
    });
    // edges
    const edges = new Map();
    faces.forEach((fc, fi) => fc.f.forEach((a, k) => { const b = fc.f[(k + 1) % fc.f.length]; const key = a < b ? a + '-' + b : b + '-' + a; (edges.get(key) || edges.set(key, []).get(key)).push(fi); }));
    const showHidden = $('#hid', host).checked;
    edges.forEach((fl, key) => {
      const [a, b] = key.split('-').map(Number);
      const f1 = faces[fl[0]], f2 = faces[fl[1]] || f1;
      const dotN = f1.n[0] * f2.n[0] + f1.n[1] * f2.n[1] + f1.n[2] * f2.n[2];
      const feature = dotN < 0.85, silhouette = f1.front !== f2.front;
      if (!feature && !silhouette) return;
      const visible = f1.front || f2.front;
      if (visible) line(ctx, P[a], P[b], '#0f172a', 2.4);
      else if (showHidden) line(ctx, P[a], P[b], '#64748b', 1.3, [5, 5]);
    });
  }
  $('#fk', host).onclick = e => { const k = e.target.dataset.k; if (!k) return; kind = k; mesh = meshFor(k); host.querySelectorAll('#fk .chip').forEach(b => b.classList.toggle('active', b.dataset.k === k)); draw(); };
  $('#hid', host).onchange = draw; $('#shd', host).onchange = draw;
  cv.c.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, yaw, pitch }; cv.c.setPointerCapture(e.pointerId); });
  cv.c.addEventListener('pointermove', e => { if (!drag) return; yaw = drag.yaw + (e.clientX - drag.x) * 0.01; pitch = Math.max(-1.4, Math.min(1.4, drag.pitch - (e.clientY - drag.y) * 0.01)); draw(); });
  cv.c.addEventListener('pointerup', () => { drag = null; });
  draw();
}

// ---------- Demo 4: curves ----------
function bez(p, t) { const u = 1 - t; return { x: u * u * u * p[0].x + 3 * u * u * t * p[1].x + 3 * u * t * t * p[2].x + t * t * t * p[3].x, y: u * u * u * p[0].y + 3 * u * u * t * p[1].y + 3 * u * t * t * p[2].y + t * t * t * p[3].y }; }
function demoCurves(host) {
  host.innerHTML = `<div class="chips" id="cm" style="margin:0 0 8px"><button class="chip active" data-m="edit">Shape a curve</button><button class="chip" data-m="trace">Trace challenge</button></div>
    <p class="muted small" id="chint">Drag the 4 orange points. Handles on the same side make a C-curve; on opposite sides an S-curve.</p>`;
  const cv = makeCanvas(host, 0.85);
  let mode = 'edit';
  const pts = [{ x: 60, y: 260 }, { x: 110, y: 60 }, { x: 290, y: 60 }, { x: 340, y: 260 }];
  let ghost = null, user = [], drawing = false, score = null;
  const side = (a, b, p) => Math.sign((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x));
  function newGhost() {
    const r = () => Math.random();
    ghost = [{ x: 40 + r() * 60, y: 60 + r() * 220 }, { x: 100 + r() * 200, y: 20 + r() * 300 }, { x: 100 + r() * 200, y: 20 + r() * 300 }, { x: 300 + r() * 60, y: 60 + r() * 220 }];
    user = []; score = null;
  }
  function draw() {
    const { ctx } = cv; cv.begin();
    if (mode === 'edit') {
      line(ctx, pts[0], pts[1], '#94a3b8', 1.2, [4, 4]); line(ctx, pts[3], pts[2], '#94a3b8', 1.2, [4, 4]);
      ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y); ctx.bezierCurveTo(pts[1].x, pts[1].y, pts[2].x, pts[2].y, pts[3].x, pts[3].y);
      ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 3; ctx.stroke();
      pts.forEach((p, i) => dot(ctx, p.x, p.y, i === 0 || i === 3 ? 8 : 6, i === 0 || i === 3 ? '#0f172a' : '#f97316'));
      const s = side(pts[0], pts[3], pts[1]) === side(pts[0], pts[3], pts[2]) ? 'C-curve' : 'S-curve';
      label(ctx, s, 12, 24, '#f97316', 16);
    } else {
      if (!ghost) newGhost();
      ctx.beginPath(); ctx.moveTo(ghost[0].x, ghost[0].y); ctx.bezierCurveTo(ghost[1].x, ghost[1].y, ghost[2].x, ghost[2].y, ghost[3].x, ghost[3].y);
      ctx.setLineDash([6, 7]); ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 3; ctx.stroke(); ctx.setLineDash([]);
      dot(ctx, ghost[0].x, ghost[0].y, 7, '#22c55e');
      if (user.length > 1) { ctx.beginPath(); user.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.strokeStyle = '#f97316'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.stroke(); }
      label(ctx, score == null ? 'Trace the dotted curve in one smooth stroke, starting at the green dot' : `Accuracy: ${score}%  ${score > 85 ? '🔥' : score > 65 ? '👍' : '— try again!'}`, 12, 24, score == null ? '#334155' : '#f97316', 13);
    }
  }
  draggable(cv, () => (mode === 'edit' ? pts : []), draw, (p) => {
    if (mode !== 'trace') return;
    drawing = true; user = [p]; score = null; draw();
  });
  cv.c.addEventListener('pointermove', e => { if (mode === 'trace' && drawing) { user.push(cv.pos(e)); draw(); } });
  cv.c.addEventListener('pointerup', () => {
    if (mode !== 'trace' || !drawing) return; drawing = false;
    const samples = Array.from({ length: 60 }, (_, i) => bez(ghost, i / 59));
    if (user.length < 5) return;
    const d1 = user.reduce((s, p) => s + Math.min(...samples.map(q => Math.hypot(p.x - q.x, p.y - q.y))), 0) / user.length;
    const d2 = samples.reduce((s, q) => s + Math.min(...user.map(p => Math.hypot(p.x - q.x, p.y - q.y))), 0) / samples.length;
    score = Math.max(0, Math.round(100 - (d1 + d2) * 2.2));
    draw();
    if (score > 85) toast('Smooth line! 🔥');
  });
  $('#cm', host).onclick = e => {
    const m = e.target.dataset.m; if (!m) return;
    if (m === 'trace' && mode === 'trace') newGhost();
    mode = m; host.querySelectorAll('#cm .chip').forEach(b => b.classList.toggle('active', b.dataset.m === m));
    $('#chint', host).textContent = m === 'edit' ? 'Drag the 4 points. Handles on the same side make a C-curve; on opposite sides an S-curve.' : 'Tap “Trace challenge” again for a new curve. Move your whole arm, not just the wrist.';
    draw();
  };
  cv.c.style.touchAction = 'none';
  draw();
}

// ---------- Demo 5: 1-point perspective ----------
function demo1pt(host) {
  host.innerHTML = `<label class="field"><span>Depth</span><input type="range" id="dp" min="5" max="80" value="35"></label>
    <p class="muted small">Drag the orange vanishing point, the blue horizon handle, or any box (centre dot).</p>`;
  const cv = makeCanvas(host, 0.85);
  const VP = { x: 200, y: 120 };
  const HZ = { x: 20, y: 120, lockX: 1, onDrag: p => { VP.y = p.y; } };
  VP.onDrag = p => { HZ.y = p.y; };
  const boxes = [{ x: 60, y: 200, w: 80, h: 70 }, { x: 250, y: 30, w: 90, h: 50 }, { x: 260, y: 200, w: 70, h: 90 }].map(b => ({ ...b, cx: b.x + b.w / 2, cy: b.y + b.h / 2 }));
  boxes.forEach(b => { b.handle = { x: b.cx, y: b.cy, onDrag: p => { b.x = p.x - b.w / 2; b.y = p.y - b.h / 2; } }; });
  function draw() {
    const { ctx } = cv; cv.begin();
    const dp = +$('#dp', host).value / 100;
    line(ctx, { x: 0, y: VP.y }, { x: cv.W, y: VP.y }, '#3b82f6', 1.5);
    label(ctx, 'Horizon line (eye level)', 30, VP.y - 8, '#3b82f6', 11);
    boxes.forEach(b => {
      const F = [{ x: b.x, y: b.y }, { x: b.x + b.w, y: b.y }, { x: b.x + b.w, y: b.y + b.h }, { x: b.x, y: b.y + b.h }];
      const B = F.map(p => lerp(p, VP, dp));
      F.forEach(p => line(ctx, p, VP, '#cbd5e1', 1, [3, 5]));
      // faces visible: compare box to VP
      const below = b.y > VP.y, above = b.y + b.h < VP.y, left = b.x + b.w < VP.x, right = b.x > VP.x;
      ctx.fillStyle = '#e2e8f0';
      const poly = pts => { ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.closePath(); ctx.fill(); ctx.stroke(); };
      ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2;
      if (below) { ctx.fillStyle = '#f8fafc'; poly([F[0], F[1], B[1], B[0]]); }
      if (above) { ctx.fillStyle = '#94a3b8'; poly([F[3], F[2], B[2], B[3]]); }
      if (left) { ctx.fillStyle = '#cbd5e1'; poly([F[1], F[2], B[2], B[1]]); }
      if (right) { ctx.fillStyle = '#cbd5e1'; poly([F[0], F[3], B[3], B[0]]); }
      ctx.fillStyle = '#fff'; poly(F);
      b.handle.x = b.x + b.w / 2; b.handle.y = b.y + b.h / 2;
      dot(ctx, b.handle.x, b.handle.y, 4, '#0f172a');
    });
    dot(ctx, VP.x, VP.y, 8); label(ctx, 'VP', VP.x - 9, VP.y - 13, '#f97316');
    dot(ctx, HZ.x, HZ.y, 7, '#3b82f6');
  }
  draggable(cv, () => [VP, HZ, ...boxes.map(b => b.handle)], draw);
  $('#dp', host).oninput = draw; draw();
}

// ---------- Demo 6: 2-point perspective ----------
function intersect(p1, p2, p3, p4) {
  const d = (p1.x - p2.x) * (p3.y - p4.y) - (p1.y - p2.y) * (p3.x - p4.x);
  if (Math.abs(d) < 1e-6) return p2;
  const t = ((p1.x - p3.x) * (p3.y - p4.y) - (p1.y - p3.y) * (p3.x - p4.x)) / d;
  return { x: p1.x + t * (p2.x - p1.x), y: p1.y + t * (p2.y - p1.y) };
}
function demo2pt(host) {
  host.innerHTML = `<label class="field"><span>Left depth</span><input type="range" id="wl" min="10" max="70" value="35"></label>
    <label class="field"><span>Right depth</span><input type="range" id="wr" min="10" max="70" value="30"></label>
    <p class="muted small">Drag the two vanishing points, the top or bottom of the front edge.</p>`;
  const cv = makeCanvas(host, 0.85);
  const V1 = { x: 15, y: 110, onDrag: p => { V2.y = p.y; } }, V2 = { x: 385, y: 110, onDrag: p => { V1.y = p.y; } };
  const T = { x: 200, y: 160, onDrag: p => { Bt.x = p.x; } }, Bt = { x: 200, y: 290, onDrag: p => { T.x = p.x; } };
  function draw() {
    const { ctx } = cv; cv.begin();
    const wl = +$('#wl', host).value / 100, wr = +$('#wr', host).value / 100;
    line(ctx, { x: 0, y: V1.y }, { x: cv.W, y: V1.y }, '#3b82f6', 1.5);
    const LT = lerp(T, V1, wl), LB = lerp(Bt, V1, wl), RT = lerp(T, V2, wr), RB = lerp(Bt, V2, wr);
    const BT = intersect(LT, V2, RT, V1), BB = intersect(LB, V2, RB, V1);
    [T, Bt, LT, LB, RT, RB].forEach(p => { line(ctx, p, V1, '#e2e8f0', 1, [3, 5]); line(ctx, p, V2, '#e2e8f0', 1, [3, 5]); });
    const poly = (pts, fill) => { ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2.2; ctx.stroke(); };
    // hidden back edges
    line(ctx, BT, BB, '#94a3b8', 1.2, [5, 5]);
    if (T.y > V1.y) { line(ctx, LB, BB, '#94a3b8', 1.2, [5, 5]); line(ctx, RB, BB, '#94a3b8', 1.2, [5, 5]); }
    else { line(ctx, LT, BT, '#94a3b8', 1.2, [5, 5]); line(ctx, RT, BT, '#94a3b8', 1.2, [5, 5]); }
    poly([T, Bt, LB, LT], '#f1f5f9');
    poly([T, Bt, RB, RT], '#cbd5e1');
    if (T.y > V1.y) poly([T, LT, BT, RT], '#ffffff');
    if (Bt.y < V1.y) poly([Bt, LB, BB, RB], '#94a3b8');
    dot(ctx, V1.x, V1.y); dot(ctx, V2.x, V2.y); label(ctx, 'VP1', V1.x + 6, V1.y - 12, '#f97316'); label(ctx, 'VP2', V2.x - 34, V2.y - 12, '#f97316');
    dot(ctx, T.x, T.y, 6, '#0f172a'); dot(ctx, Bt.x, Bt.y, 6, '#0f172a');
  }
  draggable(cv, () => [V1, V2, T, Bt], draw);
  $('#wl', host).oninput = draw; $('#wr', host).oninput = draw; draw();
}

export const LESSONS = [
  { id: 'values', icon: '◐', title: 'Light & Value', demo: demoValues, body: `
    <p><b>Value</b> means how light or dark something is. Colour gets attention, but value is what makes a drawing look real. Squint at any object and you will see shapes of light and dark rather than lines.</p>
    <ul><li>Keep a 9-step value scale beside you and compare your shading against it.</li>
    <li>Use the full range: most beginner drawings stop at value 6. Push your darkest darks.</li>
    <li>Build tone in light layers. Pressing hard early polishes the paper and it will not take more graphite.</li></ul>
    <div class="tip">Exercise: draw 9 boxes in a row and shade them from white to black using only hatching. Then repeat with cross-hatching and stippling.</div>` },
  { id: 'shadow', icon: '●', title: 'Shadows on Form', demo: demoSphere, body: `
    <p>Every lit round object shows the same five zones. Learn them on a sphere and you can shade a face, a fruit or a car.</p>
    <ul><li><b>Highlight</b> – the spot that faces the light directly.</li>
    <li><b>Light / half-tone</b> – turns gradually away from the light.</li>
    <li><b>Core shadow</b> – the darkest band, where the form turns fully away. It sits between light and reflected light.</li>
    <li><b>Reflected light</b> – light bouncing back from the ground. It is always darker than the half-tone.</li>
    <li><b>Cast shadow</b> – the shadow on the ground. Darkest and sharpest where the object touches the surface.</li></ul>
    <div class="tip">Common mistake: making reflected light too bright. Keep it inside the shadow family.</div>` },
  { id: 'forms', icon: '⬛', title: '3D Forms', demo: demoForms, body: `
    <p>Everything you draw can be built from four basic forms: <b>cube, cylinder, cone and sphere</b>. A head is a sphere plus a box; an arm is a set of cylinders; a car is a few boxes.</p>
    <ul><li>“Draw through” the form – sketch the hidden edges lightly so the shape feels solid.</li>
    <li>Ellipses on a cylinder get rounder the further they are from eye level.</li>
    <li>Give each plane its own value: top, front and side should all be different.</li></ul>
    <div class="tip">Exercise: fill a page with 20 boxes and 20 cylinders at different angles, drawing through each one.</div>` },
  { id: 'curves', icon: '〜', title: 'Curves & Lines', demo: demoCurves, body: `
    <p>Confident lines come from the shoulder, not the wrist. Most curves are either a <b>C-curve</b> (bends one way) or an <b>S-curve</b> (bends one way then the other).</p>
    <ul><li>Ghost the line first: move your hand above the paper 2–3 times, then draw in one go.</li>
    <li>Draw fast. Slow lines wobble.</li>
    <li>Vary line weight: thicker on the shadow side and where things overlap.</li></ul>
    <div class="tip">Try the trace challenge until you score 85% or more three times in a row.</div>` },
  { id: 'p1', icon: '⊡', title: '1-Point Perspective', demo: demo1pt, body: `
    <p>In one-point perspective you look straight at the front of objects. Fronts stay as flat rectangles; all depth lines run to a <b>single vanishing point</b> on the horizon.</p>
    <ul><li>The horizon line is always at your eye level.</li>
    <li>Boxes below the horizon show their top; above it, their bottom.</li>
    <li>Great for roads, train tracks, hallways and rooms.</li></ul>
    <div class="tip">Exercise: draw a hallway with doors on both sides using one vanishing point.</div>` },
  { id: 'p2', icon: '◇', title: '2-Point Perspective', demo: demo2pt, body: `
    <p>When you look at the corner of an object, its sides go towards <b>two vanishing points</b>. Vertical lines stay perfectly vertical.</p>
    <ul><li>Put the vanishing points far apart – close points distort the box.</li>
    <li>Start with the nearest vertical edge, then connect its top and bottom to both points.</li>
    <li>Find the back corner where the lines from opposite vanishing points cross.</li></ul>
    <div class="tip">Exercise: draw a street corner with three buildings of different heights.</div>` },
];

export function masterListView(root) {
  setHeader('Masterclasses', { back: '#/learn' });
  const s = store.get();
  const done = Object.keys(s.masterDone).length;
  root.appendChild(h(`<div>
    <div class="card"><div class="row between"><b>Your progress</b><span>${done}/${LESSONS.length}</span></div>
    <div class="progress" style="margin-top:8px"><i style="width:${(done / LESSONS.length) * 100}%"></i></div></div>
    ${LESSONS.map(l => `<a class="list-item" href="#/master/${l.id}"><div class="li-icon">${l.icon}</div>
      <div class="li-body"><b>${esc(l.title)}</b><span class="muted small">${s.masterDone[l.id] ? '✓ Completed' : 'Interactive lesson'}</span></div>›</a>`).join('')}
  </div>`));
}

export function masterView(root, id) {
  const l = LESSONS.find(x => x.id === id);
  if (!l) { root.innerHTML = '<div class="empty">Lesson not found</div>'; return; }
  setHeader(l.title, { back: '#/master' });
  const idx = LESSONS.indexOf(l), next = LESSONS[idx + 1];
  root.appendChild(h(`<div class="lesson">
    <div class="card" id="demo"></div>
    ${l.body}
    <button class="btn block" id="done" style="margin-top:14px">${store.get().masterDone[id] ? '✓ Completed' : 'Mark lesson complete'}</button>
    ${next ? `<a class="btn secondary block" style="margin-top:8px" href="#/master/${next.id}">Next: ${esc(next.title)} ›</a>` : ''}
  </div>`));
  requestAnimationFrame(() => l.demo($('#demo', root)));
  $('#done', root).onclick = e => { markMaster(id); e.target.textContent = '✓ Completed'; toast('Lesson completed 🎓'); };
  startDrawingTimer('master');
  return () => stopDrawingTimer();
}
