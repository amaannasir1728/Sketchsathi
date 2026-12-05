// Shared image helpers (grayscale, fast blur) and the AR line-art stencil. Guide engine lives in guide2.js.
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
