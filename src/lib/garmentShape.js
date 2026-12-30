// Vertical ribs vary far more across a row than down a column. Measure
// across the torso, away from the zipper, collar, sleeve seams and shadows.
function ribbed(pixels, stride, [x, y, w, h]) {
  let across = 0,
    down = 0,
    n = 0;
  const step = Math.max(1, Math.round(w / 250));
  for (let j = Math.floor(0.26 * h); j < 0.79 * h; j += 2) {
    for (let i = Math.floor(0.29 * w); i < 0.71 * w; i++) {
      if (Math.abs(i / w - 0.5) < 0.055) continue;
      const k = 4 * ((y + j) * stride + x + i);
      if (pixels[k + 3] < 160) continue;
      across += Math.min(
        30,
        Math.abs(pixels[k + 1] - pixels[k + step * 4 + 1]),
      );
      down += Math.min(
        30,
        Math.abs(pixels[k + 1] - pixels[k + step * 4 * stride + 1]),
      );
      n++;
    }
  }
  return n > 60 && across > n * 2.1 && across > down * 1.35;
}

// Flat-lay cues complement the classifier, which also sees clothes on people.
// Use normalized widths, two sleeve gaps and a continuous torso. A hood by
// itself is ambiguous (for example the handle of a tote or the head of a model).
export function longSleeves(pixels, stride, [x, y, w, h]) {
  if (w < 36 || h < 36 || w / h < 0.62 || w / h > 1.45) return null;
  function row(t) {
    const runs = [];
    const offset = stride * (y + Math.floor(t * h)) + x;
    for (let i = 0; i < w; i++) {
      if (pixels[4 * (offset + i) + 3] < 110) continue;
      const last = runs[runs.length - 1];
      if (last && i - last.end <= Math.max(1, w * 0.012)) last.end = i;
      else runs.push({ start: i, end: i });
    }
    const bands = runs.filter((r) => r.end - r.start >= w * 0.035);
    if (!bands.length) return { width: 0 };
    const left = bands[0].start / w,
      right = (bands[bands.length - 1].end + 1) / w;
    const center = bands.find((r) => r.start < w * 0.4 && r.end > w * 0.6);
    return {
      width: right - left,
      mid: (left + right) / 2,
      solid: !!center && (center.end - center.start) / w > 0.68,
      cuffs:
        bands.length === 2 &&
        left < 0.14 &&
        right > 0.86 &&
        bands[0].end < w * 0.27 &&
        bands[1].start > w * 0.73,
      separated:
        !!center &&
        center.start > w * 0.1 &&
        center.end < w * 0.9 &&
        bands[0] !== center &&
        bands[bands.length - 1] !== center &&
        left < 0.16 &&
        right > 0.84,
    };
  }
  const lower = [0.68, 0.73, 0.78, 0.83, 0.88, 0.93].map(row);
  const nearHem = [0.91, 0.925, 0.94, 0.955, 0.97, 0.98, 0.99].map(row);
  const joined = lower.slice(0, 4).filter((r) => r.solid).length >= 3;
  const shoulder = row(0.115),
    torso = row(0.55);
  const tapered =
    shoulder.width > 0.36 &&
    shoulder.width < 0.84 &&
    Math.abs(shoulder.mid - 0.5) < 0.09 &&
    torso.width > shoulder.width + 0.065;
  // Tiny catalogue thumbnails do not resolve the gaps and knitting reliably.
  const detailed = w >= 90 && h >= 96;
  const closeSleeves =
    detailed &&
    joined &&
    tapered &&
    (nearHem.filter((r) => r.separated).length >= 2 ||
      nearHem.filter((r) => r.cuffs).length >= 2);
  const openSleeves = lower.filter((r) => r.separated).length >= 2;
  if (!openSleeves && !closeSleeves && !(tapered && joined && w / h < 1.03))
    return null;
  const knit = detailed && tapered && ribbed(pixels, stride, [x, y, w, h]);
  if (!openSleeves && !closeSleeves && !knit) return null;
  const hood = [0.09, 0.14, 0.19, 0.225].map(row);
  const shoulders = row(0.36);
  const hooded =
    hood.filter(
      (r) => r.width > 0.18 && r.width < 0.49 && Math.abs(r.mid - 0.5) < 0.09,
    ).length >= 3 &&
    shoulders.width > 0.52 &&
    shoulders.width < 0.91 &&
    shoulders.width > hood[2].width + 0.15;
  // A narrow persistent placket is useful for telling a jacket from a pullover.
  let seam = 0;
  const dx = Math.max(1, Math.round(w * 0.012));
  for (let i = Math.floor(w * 0.44); i < w * 0.56; i++) {
    let hits = 0,
      total = 0;
    for (let j = Math.floor(h * 0.39); j < h * 0.93; j++) {
      const k = 4 * ((y + j) * stride + x + i);
      if (pixels[k + 3] < 128) continue;
      total++;
      if (
        Math.max(
          Math.abs(pixels[k + 1] - pixels[k + 1 - dx * 4]),
          Math.abs(pixels[k + 1] - pixels[k + 1 + dx * 4]),
        ) > 12
      )
        hits++;
    }
    if (total > h * 0.42) seam = Math.max(seam, hits / total);
  }
  if (!hooded && (knit || closeSleeves))
    return { hooded: false, placket: false, knit, closeSleeves };
  return { hooded, placket: seam > 0.45 };
}

export function combineType(cut, shape, ranked = []) {
  if (shape?.knit) return "長袖毛衣";
  if (shape?.hooded && shape.placket) return "長袖連帽外套";
  if (cut === "皮帶" || cut.endsWith("短袖 T 恤")) return cut;
  const [first, second] = ranked;
  const confident =
    first && first.p >= 0.43 && first.p - (second?.p || 0) >= 0.09;
  const label = confident && first.name !== "其他" ? first.name : "";
  if (shape?.hooded)
    return label === "大學T" && !shape.placket ? "長袖帽T" : "長袖連帽外套";
  if (shape) {
    if (
      shape.closeSleeves &&
      (!label || !["襯衫", "外套", "大學T", "T恤", "上衣"].includes(label))
    )
      return "長袖毛衣";
    if (label === "襯衫") return "長袖襯衫";
    if (label === "外套" || shape.placket) return "長袖外套";
    if (["毛衣", "大學T", "T恤"].includes(label)) return "長袖" + label;
    return "長袖上衣";
  }
  if (label) return label;
  // Back off to the parent category when subtypes are hard to separate.
  for (const [category, choices] of Object.entries({
    上衣: ["T恤", "上衣", "大學T", "襯衫", "毛衣"],
    下著: ["長褲", "短褲", "牛仔褲"],
    鞋子: ["高跟鞋", "球鞋", "涼鞋"],
    包包: ["包包", "後背包", "皮夾"],
  })) {
    const total = ranked.reduce(
      (s, r) => s + (choices.includes(r.name) ? r.p : 0),
      0,
    );
    if (total >= 0.68) return category;
  }
  return cut;
}
