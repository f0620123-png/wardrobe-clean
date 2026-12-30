// A normalized foreground density and gradient histogram for each of 6 × 7 cells.
export function features(pixels, stride, [x, y, w, h]) {
  const gray = new Float32Array(48 * 56),
    fill = new Float32Array(48 * 56);
  for (let j = 0; j < 56; j++)
    for (let i = 0; i < 48; i++) {
      const src =
          ((Math.floor(((j + 0.5) * h) / 56) + y) * stride +
            Math.floor(((i + 0.5) * w) / 48) +
            x) *
          4,
        dst = j * 48 + i;
      const a = pixels[src + 3] / 255;
      gray[dst] =
        a *
        (255 -
          (pixels[src] * 0.299 +
            pixels[src + 1] * 0.587 +
            pixels[src + 2] * 0.114));
      fill[dst] = a;
    }
  const out = new Float32Array(42 * 7 + 1);
  out[294] = Math.log(w / h);
  for (let j = 0; j < 56; j++)
    for (let i = 0; i < 48; i++) {
      const cell = (Math.floor(j / 8) * 6 + Math.floor(i / 8)) * 7,
        k = j * 48 + i;
      out[cell] += fill[k] / 64;
      if (i === 0 || j === 0 || i === 47 || j === 55) continue;
      const a = gray[k + 1] - gray[k - 1],
        b = gray[k + 48] - gray[k - 48];
      const direction = (Math.round((Math.atan2(b, a) * 6) / Math.PI) + 6) % 6;
      out[cell + 1 + direction] += Math.hypot(a, b);
    }
  for (let i = 0; i < 294; i += 7) {
    let norm = 0;
    for (let j = 1; j <= 6; j++) norm += out[i + j] ** 2;
    for (let j = 1; j <= 6; j++) out[i + j] /= Math.sqrt(norm + 1);
  }
  return out;
}
