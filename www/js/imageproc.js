// Image processing: photo -> 9-step drawing guide, and line-art threshold for AR tracing.
// Pure canvas/JS, runs fully offline on the device.

export function readGray(img, maxSide = 720) {
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  const s = Math.min(1, maxSide / Math.max(iw, ih));
  const w = Math.max(1, Math.round(iw * s)), h = Math.max(1, Math.round(ih * s));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.fillStyle = '#fff'; x.fillRect(0, 0, w, h);
  x.drawImage(img, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data;
  const g = new Float32Array(w * h);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = 0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2];
  return { w, h, gray: g };
}

function boxBlurH(src, dst, w, h, r) {
  const iarr = 1 / (r + r + 1);
  for (let y = 0; y < h; y++) {
    let ti = y * w, li = ti, ri = ti + r;
    const fv = src[ti], lv = src[ti + w - 1];
    let val = (r + 1) * fv;
    for (let j = 0; j < r; j++) val += src[ti + j];
    for (let j = 0; j <= r; j++) { val += src[ri++] - fv; dst[ti++] = val * iarr; }
    for (let j = r + 1; j < w - r; j++) { val += src[ri++] - src[li++]; dst[ti++] = val * iarr; }
    for (let j = w - r; j < w; j++) { val += lv - src[li++]; dst[ti++] = val * iarr; }
  }
}
function boxBlurV(src, dst, w, h, r) {
  const iarr = 1 / (r + r + 1);
  for (let x = 0; x < w; x++) {
    let ti = x, li = ti, ri = ti + r * w;
    const fv = src[ti], lv = src[ti + w * (h - 1)];
    let val = (r + 1) * fv;
    for (let j = 0; j < r; j++) val += src[ti + j * w];
    for (let j = 0; j <= r; j++) { val += src[ri] - fv; dst[ti] = val * iarr; ri += w; ti += w; }
    for (let j = r + 1; j < h - r; j++) { val += src[ri] - src[li]; dst[ti] = val * iarr; li += w; ri += w; ti += w; }
    for (let j = h - r; j < h; j++) { val += lv - src[li]; dst[ti] = val * iarr; li += w; ti += w; }
  }
}
// ~Gaussian blur using 3 box passes.
export function blur(src, w, h, r) {
  r = Math.min(r, Math.floor((Math.min(w, h) - 1) / 2));
  if (r < 1) return Float32Array.from(src);
  const a = Float32Array.from(src), b = new Float32Array(src.length);
  for (let i = 0; i < 3; i++) { boxBlurH(a, b, w, h, r); boxBlurV(b, a, w, h, r); }
  return a;
}

// Sobel gradient + non-maximum suppression (thin edges, Canny style).
function edgesNMS(g, w, h) {
  const mag = new Float32Array(w * h), dir = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    const gx = -g[i - w - 1] - 2 * g[i - 1] - g[i + w - 1] + g[i - w + 1] + 2 * g[i + 1] + g[i + w + 1];
    const gy = -g[i - w - 1] - 2 * g[i - w] - g[i - w + 1] + g[i + w - 1] + 2 * g[i + w] + g[i + w + 1];
    mag[i] = Math.hypot(gx, gy);
    let a = Math.atan2(gy, gx) * 180 / Math.PI; if (a < 0) a += 180;
    dir[i] = a < 22.5 || a >= 157.5 ? 0 : a < 67.5 ? 1 : a < 112.5 ? 2 : 3;
  }
  const out = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, m = mag[i];
    if (m < 4) continue;
    let a, b;
    switch (dir[i]) {
      case 0: a = mag[i - 1]; b = mag[i + 1]; break;
      case 1: a = mag[i - w - 1]; b = mag[i + w + 1]; break;
      case 2: a = mag[i - w]; b = mag[i + w]; break;
      default: a = mag[i - w + 1]; b = mag[i + w - 1];
    }
    if (m >= a && m >= b) out[i] = m;
  }
  return out;
}

function percentile(values, p) {
  if (!values.length) return 0;
  const s = Float32Array.from(values).sort();
  return s[Math.min(s.length - 1, Math.max(0, Math.floor(p * (s.length - 1))))];
}

// Hysteresis threshold + drop components smaller than minSize pixels.
function hysteresis(nms, w, h, hi, lo, minSize) {
  const mask = new Uint8Array(w * h), seen = new Uint8Array(w * h);
  const stack = new Int32Array(w * h);
  const comp = [];
  for (let i = 0; i < nms.length; i++) {
    if (seen[i] || nms[i] < hi) continue;
    let sp = 0; stack[sp++] = i; seen[i] = 1; comp.length = 0;
    while (sp) {
      const j = stack[--sp]; comp.push(j);
      const x = j % w, y = (j / w) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const k = ny * w + nx;
        if (!seen[k] && nms[k] >= lo) { seen[k] = 1; stack[sp++] = k; }
      }
    }
    if (comp.length >= minSize) for (const j of comp) mask[j] = 1;
  }
  return mask;
}

export const STEP_TEXT = [
  ['Block in the big shapes', 'Lightly sketch only the longest, most important outlines. Use the grid to place them correctly. Press lightly – you will refine later.'],
  ['Main outlines', 'Add the other major contours. Check sizes against your first lines.'],
  ['Secondary shapes', 'Now draw medium-sized shapes inside and around the main forms.'],
  ['Details', 'Add the smaller features. Look closely at where lines start and stop.'],
  ['Fine details & texture', 'Finish the line art with tiny details and texture lines. Erase any guide lines you no longer need.'],
  ['Darkest shadows', 'Shade the darkest areas first. Build them up in layers instead of pressing hard.'],
  ['Mid tones', 'Shade the medium-dark areas. Blend the edge between dark and mid tones.'],
  ['Light tones', 'Lightly shade the soft tones. Leave the brightest areas as white paper.'],
  ['Final blend', 'Compare with the photo. Deepen contrast, soften edges and add highlights with an eraser.'],
];

// Build all data needed to render the 9 steps.
export function buildGuide(img, maxSide = 720) {
  const { w, h, gray } = readGray(img, maxSide);
  const r = Math.max(1, Math.round(Math.max(w, h) / 420));
  const g = blur(gray, w, h, r);
  const nms = edgesNMS(g, w, h);
  const cand = [];
  for (let i = 0; i < nms.length; i += 3) if (nms[i] > 0) cand.push(nms[i]);
  const side = Math.max(w, h);
  const keep = [0.14, 0.26, 0.40, 0.58, 0.80];
  const minLen = [side * 0.09, side * 0.05, side * 0.035, side * 0.014, 5];
  const lines = [];
  let prev = null;
  for (let k = 0; k < 5; k++) {
    const hi = percentile(cand, 1 - keep[k]);
    const m = hysteresis(nms, w, h, hi, hi * 0.45, minLen[k]);
    if (prev) for (let i = 0; i < m.length; i++) m[i] |= prev[i];
    lines.push(m); prev = m;
  }
  // tones from a softer blur
  const soft = blur(gray, w, h, r * 2);
  const sample = [];
  for (let i = 0; i < soft.length; i += 5) sample.push(soft[i]);
  const q = [percentile(sample, 0.16), percentile(sample, 0.36), percentile(sample, 0.58)];
  const tone = new Uint8Array(w * h); // 0 none, 1 dark, 2 mid, 3 light
  for (let i = 0; i < soft.length; i++) tone[i] = soft[i] < q[0] ? 1 : soft[i] < q[1] ? 2 : soft[i] < q[2] ? 3 : 0;
  return { w, h, lines, tone, gray: blur(gray, w, h, 1) };
}

const ACC = [249, 115, 22];
// Render step idx (0..8). highlight = color what's new in this step. trace = transparent background (for AR).
export function renderStep(G, idx, { highlight = true, trace = false } = {}) {
  const { w, h, lines, tone, gray } = G;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d');
  const id = x.createImageData(w, h), d = id.data;
  const lineIdx = Math.min(idx, 4);
  const L = lines[lineIdx], P = idx > 0 && idx <= 4 ? lines[idx - 1] : null;
  const toneLevel = idx >= 5 ? Math.min(3, idx - 4) : 0; // 1..3 tones visible
  const toneGray = [0, 85, 150, 205];
  for (let i = 0, j = 0; i < L.length; i++, j += 4) {
    let R = 255, Gc = 255, B = 255, A = trace ? 0 : 255;
    if (idx === 8) {
      const v = Math.round(gray[i] / 42) * 42; // posterized photo
      R = Gc = B = Math.min(255, v); A = 255;
    } else if (toneLevel && tone[i] && tone[i] <= toneLevel) {
      const v = toneGray[tone[i]];
      R = Gc = B = v; A = trace ? 255 - v : 255;
      if (highlight && !trace && tone[i] === toneLevel) { R = Math.round(v * 0.55 + ACC[0] * 0.45); Gc = Math.round(v * 0.55 + ACC[1] * 0.45); B = Math.round(v * 0.55 + ACC[2] * 0.45); }
    }
    if (L[i]) {
      const isNew = highlight && !trace && P && !P[i] || (highlight && !trace && idx === 0);
      if (isNew) { R = ACC[0]; Gc = ACC[1]; B = ACC[2]; } else { R = Gc = B = idx >= 5 ? 20 : 40; }
      A = 255;
    }
    d[j] = R; d[j + 1] = Gc; d[j + 2] = B; d[j + 3] = A;
  }
  x.putImageData(id, 0, 0);
  // thicken lines slightly for visibility
  const out = document.createElement('canvas');
  out.width = w; out.height = h;
  const o = out.getContext('2d');
  if (!trace) { o.fillStyle = '#fff'; o.fillRect(0, 0, w, h); }
  o.drawImage(c, 0, 0);
  if (idx !== 8) { o.globalAlpha = 0.55; o.drawImage(c, 0.6, 0); o.drawImage(c, 0, 0.6); o.globalAlpha = 1; }
  return out;
}

// AR stencil: threshold (0 = off) and invert.
export function stencilFrom(srcCanvas, threshold, invert) {
  const w = srcCanvas.width, h = srcCanvas.height;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(srcCanvas, 0, 0);
  if (!threshold && !invert) return c;
  const id = x.getImageData(0, 0, w, h), d = id.data;
  for (let j = 0; j < d.length; j += 4) {
    if (threshold) {
      const a = d[j + 3] / 255;
      const lum = (0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2]) * a + 255 * (1 - a);
      const dark = invert ? lum >= threshold : lum < threshold;
      const v = invert ? 255 : 0;
      d[j] = d[j + 1] = d[j + 2] = v;
      d[j + 3] = dark ? 255 : 0;
    } else {
      d[j] = 255 - d[j]; d[j + 1] = 255 - d[j + 1]; d[j + 2] = 255 - d[j + 2];
    }
  }
  x.putImageData(id, 0, 0);
  return c;
}
