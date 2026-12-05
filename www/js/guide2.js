// Photo -> 9-step drawing guide (v2).
// Portraits: Loomis-style construction (head circle, centre/brow lines, jaw, features) from on-device face landmarks,
// then clean vector outlines, then pencil shading. Other photos: big shapes -> details -> shading.
import { readGray, blur } from './imageproc.js';

// ---------------------------------------------------------------- face landmarks (on-device, offline)
let faceApiP = null;
function loadFaceApi() {
  if (!faceApiP) {
    faceApiP = (async () => {
      const fa = await import('../vendor/face-api/face-api.esm.js');
      const base = new URL('../vendor/face-api/model/', import.meta.url).href;
      try { if (!(await fa.tf.setBackend('webgl'))) await fa.tf.setBackend('cpu'); } catch { await fa.tf.setBackend('cpu'); }
      await fa.tf.ready();
      await fa.nets.ssdMobilenetv1.loadFromUri(base);
      await fa.nets.faceLandmark68Net.loadFromUri(base);
      return fa;
    })();
    faceApiP.catch(() => { faceApiP = null; });
  }
  return faceApiP;
}

// Reject non-human faces (cats, dogs, cartoons) using proportions measured along the face axis.
function humanLooking(P) {
  const m = (a, b) => { let x = 0, y = 0; for (let i = a; i < b; i++) { x += P[i][0]; y += P[i][1]; } return [x / (b - a), y / (b - a)]; };
  const eL = m(36, 42), eR = m(42, 48), io = Math.hypot(eR[0] - eL[0], eR[1] - eL[1]) || 1;
  const v = [-(eR[1] - eL[1]) / io, (eR[0] - eL[0]) / io], e = [(eL[0] + eR[0]) / 2, (eL[1] + eR[1]) / 2];
  const down = p => ((p[0] - e[0]) * v[0] + (p[1] - e[1]) * v[1]) / io;
  const ratio = Math.hypot(P[16][0] - P[0][0], P[16][1] - P[0][1]) / io;
  const nose = down(P[30]), mouth = down(P[66]) - nose, chin = down(P[8]);
  return ratio > 1.75 && ratio < 3 && nose > 0.35 && nose < 1.1 && mouth > 0.28 && chin > 1.35 && chin < 2.6;
}

async function detectFace(canvas) {
  try {
    const fa = await loadFaceApi();
    const r = await fa.detectSingleFace(canvas, new fa.SsdMobilenetv1Options({ minConfidence: 0.45, maxResults: 1 })).withFaceLandmarks();
    if (!r) return null;
    const b = r.detection.box;
    if (r.detection.score < 0.6 || b.width < Math.max(canvas.width, canvas.height) * 0.12) return null; // small/unsure: normal picture
    const pts = r.landmarks.positions.map(p => [+p.x.toFixed(1), +p.y.toFixed(1)]);
    if (!humanLooking(pts)) return null; // e.g. pets: use the general guide instead
    return { box: [b.x, b.y, b.width, b.height], pts };
  } catch (e) { console.warn('Face detection unavailable:', e); return null; }
}

// ---------------------------------------------------------------- line extraction
function percentile(arr, p) {
  const s = Float32Array.from(arr).sort();
  return s.length ? s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))] : 0;
}

// Difference of Gaussians, dark side only: responds like a pencil line along dark edges and thin dark features.
export function lineField(gray, w, h, r1, r2 = r1 * 2) {
  const a = blur(gray, w, h, r1), b = blur(gray, w, h, r2);
  const d = new Float32Array(w * h);
  for (let i = 0; i < d.length; i++) d[i] = Math.max(0, b[i] - a[i]);
  return d;
}

// Ink layer: soft DoG lines, cleaned and split into connected pieces so big outlines can come before small details.
function inkLayer(g, w, h, side, weight, head) {
  const r1 = Math.max(1, Math.round(side / 900));
  const d = lineField(g, w, h, r1, r1 * 2);
  const sample = []; for (let i = 0; i < d.length; i += 3) sample.push(d[i]);
  const t0 = Math.max(2.5, percentile(sample, 0.86)), t1 = Math.max(t0 + 2.5, percentile(sample, 0.94));
  const a = new Uint8ClampedArray(w * h);
  for (let i = 0; i < d.length; i++) {
    let v = smooth(t0, t1, d[i]);
    if (weight) v *= weight[i];
    a[i] = v * 255;
  }
  // connected components of visible ink
  const comp = new Int32Array(w * h).fill(-1), stack = new Int32Array(w * h);
  const imp = [], size = [], inHead = [];
  const minPix = Math.max(14, Math.round(side * side * 0.00004));
  let n = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] < 60 || comp[i] >= 0) continue;
    let sp = 0, sum = 0, cnt = 0, hc = 0; stack[sp++] = i; comp[i] = n;
    const members = [];
    while (sp) {
      const j = stack[--sp]; members.push(j); sum += a[j]; cnt++;
      const x = j % w, y = (j / w) | 0;
      if (head && inEllipse([x, y], head) < 1) hc++;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const k = ny * w + nx; if (comp[k] < 0 && a[k] >= 60) { comp[k] = n; stack[sp++] = k; }
      }
    }
    if (cnt < minPix) { for (const j of members) { comp[j] = -2; a[j] = 0; } continue; } // speck
    imp.push(sum); size.push(cnt); inHead.push(hc / cnt > 0.55); n++;
  }
  // faint halo pixels (below 60) attach to a neighbouring component so lines keep soft edges
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x; if (comp[i] !== -1 || a[i] === 0) continue;
    const nb = [i - 1, i + 1, i - w, i + w, i - w - 1, i - w + 1, i + w - 1, i + w + 1].find(k => comp[k] >= 0);
    if (nb !== undefined) comp[i] = comp[nb]; else a[i] = 0;
  }
  return { a, comp, imp, size, inHead, n };
}

// ---------------------------------------------------------------- portrait construction
const V = (a, b) => [b[0] - a[0], b[1] - a[1]];
const add = (a, v, s = 1) => [a[0] + v[0] * s, a[1] + v[1] * s];
const mid = (...ps) => [ps.reduce((s, p) => s + p[0], 0) / ps.length, ps.reduce((s, p) => s + p[1], 0) / ps.length];
const proj = (p, o, v) => (p[0] - o[0]) * v[0] + (p[1] - o[1]) * v[1];

function construction(face) {
  const P = face.pts;
  const eL = mid(...P.slice(36, 42)), eR = mid(...P.slice(42, 48));
  const ang = Math.atan2(eR[1] - eL[1], eR[0] - eL[0]);
  const u = [Math.cos(ang), Math.sin(ang)], v = [-Math.sin(ang), Math.cos(ang)]; // u: across face, v: down the face
  const faceW = Math.hypot(...V(P[0], P[16]));
  const browMid = mid(...P.slice(17, 27));
  const noseTop = P[27], chin = P[8], noseBase = P[33];
  // centre axis passes through nose bridge and chin midpoint
  const axisO = mid(noseTop, P[30], P[51], chin);
  const onAxis = t => add(axisO, v, t);
  const browT = proj(browMid, axisO, v), eyeT = proj(mid(eL, eR), axisO, v), noseT = proj(noseBase, axisO, v);
  const mouthT = proj(mid(P[62], P[66]), axisO, v), chinT = proj(chin, axisO, v);
  const r = faceW * 0.56;
  const C = add(onAxis(browT), v, -0.28 * r);
  const top = add(C, v, -r);
  const hl = (t, half) => [add(onAxis(t), u, -half), add(onAxis(t), u, half)];
  const jawIdx = [0, 2, 4, 6, 8, 10, 12, 14, 16];
  const ear = side => {
    const a = side < 0 ? P[0] : P[16], b = side < 0 ? P[3] : P[13];
    const out = [u[0] * side * faceW * 0.1, u[1] * side * faceW * 0.1];
    const a2 = add(a, v, -(eyeT - browT) * 0.6);
    return [a2, add(add(a2, out), v, (noseT - browT) * 0.2), add(add(mid(a2, b), out, 1.25), [0, 0]), add(b, out, 0.45), b];
  };
  const neck = side => {
    const a = side < 0 ? P[4] : P[12];
    return [a, add(add(a, v, faceW * 0.55), u, side * faceW * 0.05)];
  };
  // head region (face + hair) used to split "face outline" from "everything else"
  const head = { c: add(C, v, r * 0.3), u, v, rx: r * 1.5, ry: (chinT - (browT - 1.28 * r)) * 0.62 };
  // subject region for portraits: head + shoulders, fades towards the edges of the photo
  const subject = { c: add(C, v, r * 1.9), u, v, rx: r * 3.1, ry: r * 3.2 };
  return {
    circle: { c: C, r },
    centre: [top, add(onAxis(chinT), v, r * 0.08)],
    brow: hl(browT, r * 1.15), eye: hl(eyeT, r * 0.95), nose: hl(noseT, r * 0.6), mouth: hl(mouthT, r * 0.45),
    jaw: jawIdx.map(i => P[i]),
    ears: [ear(-1), ear(1)], necks: [neck(-1), neck(1)],
    head, subject,
    feat: {
      eyes: [P.slice(36, 42), P.slice(42, 48)],
      brows: [P.slice(17, 22), P.slice(22, 27)],
      noseBridge: [P[27], P[28], P[29]],
      noseBottom: [P[31], P[32], P[33], P[34], P[35]],
      nostrilWings: [[P[31], add(P[31], V(P[33], P[31]), 0.35), add(P[31], v, -(noseT - eyeT) * 0.28)], [P[35], add(P[35], V(P[33], P[35]), 0.35), add(P[35], v, -(noseT - eyeT) * 0.28)]],
      lipsOuter: P.slice(48, 60), mouthLine: P.slice(60, 65),
      lowerLip: [P[55], P[56], P[57], P[58], P[59]],
    },
  };
}

function inEllipse(p, E) {
  const dx = p[0] - E.c[0], dy = p[1] - E.c[1];
  const a = (dx * E.u[0] + dy * E.u[1]) / E.rx, b = (dx * E.v[0] + dy * E.v[1]) / E.ry;
  return Math.hypot(a, b);
}
const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- build
function readGrayUp(img, target) {
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  const s = Math.min(2, target / Math.max(iw, ih));        // small photos are upscaled for thinner lines
  if (s <= 1) return readGray(img, target);
  const c = document.createElement('canvas'); c.width = Math.round(iw * s); c.height = Math.round(ih * s);
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height);
  return readGray(c, Math.max(c.width, c.height));
}

export async function buildGuide2(img, { maxSide = 900, onStatus, face, noCrop = false } = {}) {
  const { w, h, gray } = readGrayUp(img, maxSide);
  const sc = w / (img.naturalWidth || img.width);
  const side = Math.max(w, h);
  if (face === undefined) {               // undefined = not detected yet; null = no face
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    c.getContext('2d').drawImage(img, 0, 0, w, h);
    onStatus && onStatus('Looking for a face…');
    face = await detectFace(c);
    if (face) face.sc = sc;            // landmarks are stored in guide pixels at this scale
  } else if (face && face.sc && Math.abs(face.sc - sc) > 1e-3) {
    const f = sc / face.sc;            // cached landmarks from another size: rescale
    face = { ...face, sc, pts: face.pts.map(([x, y]) => [x * f, y * f]), box: face.box.map(v => v * f) };
  }
  // Portraits: crop to head & shoulders so the construction fills the page (like a real portrait study)
  if (face && !noCrop) {
    const K0 = construction(face), r = K0.circle.r, C = K0.circle.c;
    const x0 = Math.max(0, C[0] - 2.9 * r), x1 = Math.min(w, C[0] + 2.9 * r);
    const y0 = Math.max(0, C[1] - 1.6 * r), y1 = Math.min(h, C[1] + 5.2 * r);
    if ((x1 - x0) * (y1 - y0) < w * h * 0.8) {
      const iw = img.naturalWidth || img.width, inv = 1 / sc;
      const R = [x0 * inv, y0 * inv, (x1 - x0) * inv, (y1 - y0) * inv].map(Math.round);
      const crop = document.createElement('canvas'); crop.width = R[2]; crop.height = R[3];
      crop.getContext('2d').drawImage(img, R[0], R[1], R[2], R[3], 0, 0, R[2], R[3]);
      const fc = { box: face.box, sc: 1, pts: face.pts.map(([x, y]) => [x * inv - R[0], y * inv - R[1]]) };
      const G = await buildGuide2(crop, { maxSide, onStatus, face: fc, noCrop: true });
      G.src = crop; G.faceFull = face; G.cropOf = iw;
      return G;
    }
  }
  onStatus && onStatus('Drawing clean outlines…');
  await new Promise(r => setTimeout(r, 0));
  // normalise contrast for stable thresholds
  const sample = []; for (let i = 0; i < gray.length; i += 7) sample.push(gray[i]);
  const lo = percentile(sample, 0.02), hi = percentile(sample, 0.98), k = 255 / Math.max(20, hi - lo);
  const g = new Float32Array(gray.length);
  for (let i = 0; i < g.length; i++) g[i] = Math.min(255, Math.max(0, (gray[i] - lo) * k));
  const G = { v: 2, w, h, mode: face ? 'face' : 'general', face };
  let weight = null, head = null;
  if (face) {
    G.K = construction(face);
    head = G.K.head;
    weight = new Float32Array(w * h);   // fade background clutter around the person
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) weight[y * w + x] = 1 - smooth(0.85, 1.12, inEllipse([x, y], G.K.subject));
  }
  const ink = inkLayer(g, w, h, side, weight, head);
  // which line step each piece of ink belongs to
  const step = new Int8Array(ink.n);
  let pixStep = null;
  if (face) {
    // face mode: split by pixel – everything inside the head/hair area is step 5, the rest step 6
    pixStep = new Int8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) pixStep[y * w + x] = inEllipse([x, y], head) < 1 ? 4 : 5;
  } else {
    const order = [...Array(ink.n).keys()].sort((p, q) => ink.imp[q] - ink.imp[p]);
    const total = ink.imp.reduce((s, v) => s + v, 0) || 1, cuts = [0.38, 0.58, 0.74, 0.87, 0.97]; // last ~3% = tiny texture specks, skipped
    let acc = 0;
    for (const c of order) { const f = acc / total, k = cuts.findIndex(x => f < x); step[c] = k < 0 ? 99 : k; acc += ink.imp[c]; }
  }
  G.ink = { a: ink.a, comp: ink.comp, step, pixStep };
  return G;
}

// ---------------------------------------------------------------- steps
export const FACE_STEPS = [
  ['Draw the head circle', 'Lightly draw a circle for the skull. Use the grid to match its size and place on the page.'],
  ['Centre line, brow line & jaw', 'Draw a vertical centre line, the brow line across the circle, and the jaw down to the chin.'],
  ['Eye, nose & mouth guides', 'Mark the eye line, the bottom of the nose and the mouth line. Add the ears between brow and nose lines, then the neck.'],
  ['Place the features', 'Draw the eyes, eyebrows, nose and lips on their guide lines. Keep them light and simple.'],
  ['Face & hair outline', 'Refine the face: hairline, hair shape, beard and the real contours of the features.'],
  ['Complete line art', 'Add the remaining outlines – neck, clothes and shoulders. Erase the guide lines.'],
  ['Block in the darks', 'Shade the darkest areas first – hair, eyes, nostrils, shadows under the jaw. Build in light layers.'],
  ['Mid tones', 'Shade the medium values. Blend from dark to light with a tissue or blending stump.'],
  ['Final rendering', 'Add the light tones, deepen the darkest darks and lift highlights with an eraser.'],
];
export const GENERAL_STEPS = [
  ['Block in the big shapes', 'Lightly sketch only the biggest, most important outlines. Use the grid to place them.'],
  ['Main outlines', 'Add the other major contours. Compare sizes with your first lines.'],
  ['Secondary shapes', 'Draw the medium-sized shapes inside and around the main forms.'],
  ['Details', 'Add the smaller features. Watch where each line starts and stops.'],
  ['Complete line art', 'Finish the outlines with the fine details.'],
  ['Block in the darks', 'Shade the darkest areas first, in light layers.'],
  ['Mid tones', 'Shade the medium values and blend the edges.'],
  ['Light tones', 'Lightly shade the soft tones. Leave the brightest areas as white paper.'],
  ['Final rendering', 'Deepen contrast, soften edges and lift highlights with an eraser.'],
];
export const stepsFor = G => (G.mode === 'face' ? FACE_STEPS : GENERAL_STEPS);

// ---------------------------------------------------------------- pencil shading
const toneCache = new WeakMap();
export function pencilTone(G, img) {
  if (toneCache.has(G)) return toneCache.get(G);
  const { w, h, gray } = readGrayUp(img, Math.max(G.w, G.h));
  const side = Math.max(w, h);
  const sample = []; for (let i = 0; i < gray.length; i += 7) sample.push(gray[i]);
  const lo = percentile(sample, 0.01), hi = percentile(sample, 0.99), k = 255 / Math.max(20, hi - lo);
  const g = new Float32Array(gray.length);
  for (let i = 0; i < g.length; i++) g[i] = Math.min(255, Math.max(0, (gray[i] - lo) * k));
  const inv = g.map(x => 255 - x);
  const b = blur(inv, w, h, Math.max(2, Math.round(side / 90)));
  const soft = blur(g, w, h, 1);
  const t = new Float32Array(g.length);
  for (let i = 0; i < g.length; i++) {
    const dodge = Math.min(255, (soft[i] * 255) / (256 - b[i]));     // pencil-line feel
    const shade = 255 * Math.pow(soft[i] / 255, 1.15);                // tonal value
    t[i] = 0.45 * dodge + 0.55 * shade;
  }
  let mask = null;
  if (G.mode === 'face' && G.K) {
    mask = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) mask[y * w + x] = 1 - smooth(0.8, 1.12, inEllipse([x, y], G.K.subject));
  }
  const vals = []; for (let i = 0; i < t.length; i += 5) if (!mask || mask[i] > 0.5) vals.push(t[i]);
  const out = { w, h, t, mask, q: [percentile(vals, 0.3), percentile(vals, 0.62)] };
  toneCache.set(G, out);
  return out;
}

function toneCanvas(T, level) {
  const { w, h, t, mask, q } = T;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'), id = x.createImageData(w, h), d = id.data;
  const final = level >= 4;
  for (let i = 0, j = 0; i < t.length; i++, j += 4) {
    let v = t[i];
    if (level === 1) v = 255 - (255 - v) * smooth(q[0] + 18, q[0] - 6, v);       // darks only
    else if (level === 2) v = 255 - (255 - v) * smooth(q[1] + 22, q[1] - 6, v);  // darks + mids
    else if (final) v = 255 * Math.pow(v / 255, 1.12);                             // slightly richer
    if (mask) v = 255 - (255 - v) * mask[i];
    d[j] = d[j + 1] = d[j + 2] = v; d[j + 3] = 255;
  }
  x.putImageData(id, 0, 0);
  return c;
}

// ---------------------------------------------------------------- render
function curve(x, pts, closed = false) {
  if (pts.length < 2) return;
  x.beginPath();
  if (pts.length === 2) { x.moveTo(...pts[0]); x.lineTo(...pts[1]); x.stroke(); return; }
  const P = closed ? [pts[pts.length - 1], ...pts, pts[0], pts[1]] : [pts[0], ...pts, pts[pts.length - 1]];
  x.moveTo(...P[1]);
  for (let i = 1; i < P.length - 2; i++) {          // Catmull-Rom -> Bezier
    const p0 = P[i - 1], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2];
    x.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]);
  }
  if (closed) x.closePath();
  x.stroke();
}
function polyline(x, pts) { x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(...p) : x.moveTo(...p))); x.stroke(); }

// Raster ink -> canvas. Pieces from steps <= upto are drawn; pieces of step `now` in orange.
function inkCanvas(G, upto, now, { highlight, trace, fade = 1 }) {
  const { w, h } = G, { a, comp, step, pixStep } = G.ink;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'), id = x.createImageData(w, h), d = id.data;
  for (let i = 0, j = 0; i < a.length; i++, j += 4) {
    const k = comp[i]; if (k < 0 || !a[i]) continue;
    const st = pixStep ? pixStep[i] : step[k]; if (st > upto) continue;
    const isNew = st === now && highlight && !trace;
    if (trace) { d[j] = d[j + 1] = d[j + 2] = 0; }
    else if (isNew) { d[j] = 249; d[j + 1] = 115; d[j + 2] = 22; }
    else { d[j] = 24; d[j + 1] = 28; d[j + 2] = 38; }
    d[j + 3] = a[i] * fade;
  }
  x.putImageData(id, 0, 0);
  return c;
}

function guideLayers(K) {
  return [
    x => { x.beginPath(); x.arc(K.circle.c[0], K.circle.c[1], K.circle.r, 0, 7); x.stroke(); },
    x => { polyline(x, K.centre); polyline(x, K.brow); polyline(x, K.jaw); },
    x => { polyline(x, K.eye); polyline(x, K.nose); polyline(x, K.mouth); K.ears.forEach(e => curve(x, e)); K.necks.forEach(n => polyline(x, n)); },
  ];
}
function drawFeatures(x, K, lw) {
  const f = K.feat;
  f.eyes.forEach(e => {
    curve(x, e, true);
    const c = mid(...e), ew = Math.hypot(...V(e[0], e[3]));
    x.save(); x.beginPath(); x.moveTo(...e[0]); e.forEach(p => x.lineTo(...p)); x.closePath(); x.clip();
    x.beginPath(); x.arc(c[0], c[1], ew * 0.27, 0, 7); x.stroke();
    x.beginPath(); x.arc(c[0], c[1], ew * 0.11, 0, 7); x.fill(); x.restore();
  });
  x.save(); x.lineWidth = lw * 2.2; f.brows.forEach(b => curve(x, b)); x.restore();
  curve(x, f.noseBridge); curve(x, f.noseBottom); f.nostrilWings.forEach(n => curve(x, n));
  curve(x, f.lipsOuter, true); curve(x, f.mouthLine);
}

// Render one step. scale: output pixels per guide pixel. trace: transparent bg, black only (AR stencil).
export function renderStep2(G, idx, { img, highlight = true, trace = false, scale = 1.5 } = {}) {
  const W = Math.round(G.w * scale), H = Math.round(G.h * scale);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  if (!trace) { x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); }
  const side = Math.max(G.w, G.h);
  const lw = Math.max(1.1, side / 520);
  const NEW = '#f97316', OLD = '#1f2937', GUIDE = '#94a3b8', FAINT = '#d5dbe3';
  const col = isNew => (trace ? '#000' : highlight && isNew ? NEW : OLD);
  const face = G.mode === 'face';
  const lineSteps = face ? 6 : 5;            // number of line-art steps
  const toneLevel = idx >= lineSteps ? idx - lineSteps + 1 : 0; // 1..3 (face) / 1..4 (general)

  // shading underneath
  img = G.src || img;
  if (toneLevel && img) {
    const T = pencilTone(G, img);
    const lvl = face ? [1, 2, 4][toneLevel - 1] : toneLevel; // 1 darks, 2 mids, 3 all tones, 4 final
    x.imageSmoothingQuality = 'high';
    x.drawImage(toneCanvas(T, lvl), 0, 0, W, H);
  }
  x.save(); x.scale(scale, scale);
  x.lineCap = 'round'; x.lineJoin = 'round';

  if (face) {
    const K = G.K, layers = guideLayers(K);
    // construction guides: steps 1-5 (fading out), hidden from the complete line art on
    if (idx <= 4 && !(trace && idx >= 4)) {
      layers.forEach((fn, li) => {
        if (li > idx) return;
        const isNew = li === idx;
        x.strokeStyle = trace ? '#000' : isNew && highlight ? NEW : idx >= 3 ? (idx === 4 ? FAINT : GUIDE) : '#475569';
        x.lineWidth = isNew ? lw * 1.1 : lw * 0.8;
        fn(x);
      });
    }
    if (idx === 3) { x.strokeStyle = x.fillStyle = col(true); x.lineWidth = lw * 1.1; drawFeatures(x, K, lw); }
  }
  x.restore();
  // outlines (ink)
  const firstInk = face ? 4 : 0;
  if (idx >= firstInk) {
    const fade = toneLevel ? (face ? [0.85, 0.6, 0.35] : [0.85, 0.65, 0.5, 0.35])[toneLevel - 1] : 1;
    const ic = inkCanvas(G, Math.min(idx, lineSteps - 1), idx < lineSteps ? idx : -1, { highlight, trace, fade });
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    x.drawImage(ic, 0, 0, W, H);
  }
  return c;
}

