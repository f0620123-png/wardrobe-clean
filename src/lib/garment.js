import { legRow } from "./fit";

// Measure opaque fabric, excluding transparent padding, shadows and isolated specks.
export async function outline(src) {
  const img = new Image();
  img.src = src;
  await img.decode();
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 720 / Math.max(img.width, img.height));
  const w = (canvas.width = Math.max(1, Math.round(img.width * scale)));
  const h = (canvas.height = Math.max(1, Math.round(img.height * scale)));
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0, w, h);
  const pixels = ctx.getImageData(0, 0, w, h).data;
  const rows = [];
  let left = w,
    right = 0,
    first = h,
    last = 0;
  for (let y = 0; y < h; y++) {
    const solid = (x) => pixels[(y * w + x) * 4 + 3] > 96;
    let a = 0,
      b = w - 1;
    while (a < w && !solid(a)) a++;
    while (b > a && !solid(b)) b--;
    if (b - a < Math.max(2, w * 0.04)) continue;
    first = Math.min(y, first);
    last = y;
    left = Math.min(left, a);
    right = Math.max(right, b);
    let gap = 0,
      split = (a + b + 1) / 2;
    for (let x = Math.round(a + (b - a) * 0.26); x < a + (b - a) * 0.74; x++) {
      if (solid(x)) continue;
      const start = x;
      while (x < b && !solid(x)) x++;
      if (x - start > gap && x < b - (b - a) * 0.14) {
        gap = x - start;
        split = (x + start) / 2;
      }
    }
    rows[y] = { a, b: b + 1, split, gap };
  }
  if (last - first < 8 || right - left < 6) throw Error();
  return {
    canvas,
    rows,
    left,
    width: right + 1 - left,
    first,
    height: last + 1 - first,
  };
}

// Warp horizontal strips once per pose. Keep logos, neckline and hems intact.
export function drape(source, box) {
  const { canvas, rows, left, width, first, height } = source;
  const out = document.createElement("canvas");
  out.height = height;
  out.width = Math.max(width, 240);
  const ctx = out.getContext("2d");
  // Long sleeves taper towards the wrists. Stop widening short sleeves at their cuff.
  const long =
    box.sleeves &&
    rows[first + Math.floor(height * 0.74)]?.b -
      rows[first + Math.floor(height * 0.74)]?.a >
      width * 0.81;
  for (let i = 0; i < height; i++) {
    const row = rows[first + i];
    const y = i / height;
    const strip = (x, w, dest, size) => {
      if (w > 0 && size > 0)
        ctx.drawImage(
          canvas,
          x,
          first + i,
          w,
          1,
          dest * out.width,
          i,
          size * out.width,
          1,
        );
    };
    if (box.legs && row) {
      const { a, b, split, gap } = row;
      const fit = legRow(box.legs, y);
      // Preserve the original top and bottom contours at the waistband and cuffs.
      const edge = Math.min(1, y * 25, (1 - y) * 30);
      const span =
        fit.span *
        (0.89 + 0.11 * Math.min(1, y * 9)) *
        (1 - (1 - edge) * (1 - (b - a) / width));
      if (gap > width * 0.012 && y > 0.13) {
        const leg = (span - fit.gap) / 2;
        const seam = Math.min(leg * 0.06, 1.6 / out.width);
        // Avoid sampling the white fringe inside the original leg opening.
        const inset = Math.min(2, (b - a - gap) * 0.035);
        strip(a, split - gap / 2 - a - inset, fit.x - span / 2, leg + seam);
        strip(
          split + gap / 2 + inset,
          b - split - gap / 2 - inset,
          fit.x + fit.gap / 2 - seam,
          leg + seam,
        );
      } else strip(a, b - a, fit.x - span / 2, span);
    } else if (box.shoulderLine && row) {
      const fraction = (row.b - row.a) / width;
      const weight = Math.exp(-(((y - box.shoulderLine) / 0.145) ** 2));
      const stretch =
        1 + weight * Math.max(0, Math.min(0.32, 0.79 / fraction - 1));
      if (box.sleeves) {
        // Ease into the sleeve width, avoiding a ledge between neck and upper arm.
        const rise = Math.max(0, Math.min(1, y/(box.shoulderLine+.11)));
        const fade = Math.max(0, Math.min(1, ((long ? .91 : .48)-y)/(long?.32:.12)));
        const target = (.20 + .735 * (1-(1-rise)**2)) * fade;
        const span = Math.max(fraction, Math.min(target, fraction*1.32));
        strip(row.a, row.b - row.a, (1 - span) / 2, span);
      } else strip(left, width, (1 - stretch) / 2, stretch);
    } else strip(left, width, 0, 1);
  }
  const result = out.toDataURL("image/png");
  out.width = 0;
  return result;
}
