import weights from "./productWeights.json";
import { features } from "./productFeatures.js";
import { silhouette } from "./naming.js";

export function classify(pixels, stride, box) {
  const [, , w, h] = box;
  if (w < 12 || h < 12) return "";
  let values = features(pixels, stride, box);
  let density = 0;
  for (let i = 0; i < 294; i += 7) density += values[i] / 42;
  if (density < 0.18 || density > 0.97) return "";
  weights.layers.forEach(({ w, b }, index) => {
    values = w.map((row, k) => {
      const v = row.reduce((sum, coef, i) => sum + coef * values[i], b[k]);
      return index === 0 ? Math.max(0, v) : v;
    });
  });
  const max = Math.max(...values);
  const label = weights.labels[values.indexOf(max)];
  const probability = 1 / values.reduce((s, v) => s + Math.exp(v - max), 0);
  return probability >= 0.85 && label !== "其他" ? label : "";
}

// Repeated bright lines across the torso, ignoring the sleeve/background boundaries.
function stripes(pixels, stride, [x, y, w, h]) {
  const peaks = [];
  for (let j = Math.floor(0.17 * h); j < h * 0.94; j++) {
    let bright = 0,
      visible = 0;
    for (let i = Math.floor(0.28 * w); i < w * 0.72; i++) {
      const k = ((y + j) * stride + x + i) * 4;
      if (pixels[k + 3] < 128) continue;
      visible++;
      if (Math.min(pixels[k], pixels[k + 1], pixels[k + 2]) > 135) bright++;
    }
    if (visible < w * 0.28 || bright / visible < 0.48) continue;
    const prev = peaks[peaks.length - 1];
    if (prev && j - prev.end <= 2) prev.end = j;
    else peaks.push({ start: j, end: j });
  }
  const lines = peaks.filter((p) => p.end - p.start < h * 0.05);
  if (lines.length < 3) return "";
  const gaps = lines
    .slice(1)
    .map((p, i) => p.start - lines[i].start)
    .sort((a, b) => a - b);
  const gap = gaps[Math.floor(gaps.length / 2)];
  if (
    gap < h * 0.035 ||
    gap > h * 0.2 ||
    gaps.filter((d) => Math.abs(d - gap) < gap * 0.35).length <
      gaps.length * 0.65
  )
    return "";
  return lines.every((p) => p.end - p.start < h * 0.021)
    ? "細白橫條紋"
    : "白色橫條紋";
}
export function photoType(pixels, stride, box, dominant, original = pixels) {
  const shape = silhouette(pixels, stride, box);
  if (shape === "短袖") {
    const dark =
      dominant &&
      parseInt(dominant.slice(1, 3), 16) < 110 &&
      parseInt(dominant.slice(3, 5), 16) < 110;
    return (dark ? stripes(original, stride, box) : "") + "短袖 T 恤";
  }
  // A split silhouette alone cannot distinguish shorts from long trousers.
  if (shape === "長褲")
    return (
      classify(pixels, stride, box) ||
      (box[2] / box[3] < 0.62 ? "長褲" : "下著")
    );
  return shape || classify(pixels, stride, box);
}
