// All lengths are percentages of the source photo's height, including widths.
export function measure(points, aspect) {
  if (!points) return null;
  const pair = (i) => ({
    x: (points[i].x + points[i + 1].x) * 50 * aspect,
    y: (points[i].y + points[i + 1].y) * 50,
  });
  const shoulder = pair(11),
    hip = pair(23),
    foot = pair(27);
  const torso = hip.y - shoulder.y,
    leg = foot.y - hip.y;
  if (
    !(torso > 9 && torso < 42 && leg > 14 && leg < 65) ||
    [11, 23, 27].some(
      (i) => Math.max(points[i].visibility, points[i + 1].visibility) < 0.35,
    )
  )
    return null;
  const span = Math.abs(points[11].x - points[12].x) * 100 * aspect;
  return {
    shoulder,
    hip,
    foot,
    knee: points[25] && points[26] ? pair(25) : null,
    spread: [23, 25, 27].map((i) =>
      points[i] && points[i + 1]
        ? Math.abs(points[i].x - points[i + 1].x) * 100 * aspect
        : 0,
    ),
    wrists: [15, 16].map(
      (i) =>
        points[i] && { x: points[i].x * 100 * aspect, y: points[i].y * 100 },
    ),
    width: Math.max(torso * 0.75, Math.min(span, torso * 1.16)),
  };
}

export function placement(item, body, aspect, angle) {
  const center = 50 * aspect;
  const {
    shoulder: s,
    hip: h,
    foot: f,
    width: w,
  } = body || {
    shoulder: { x: center, y: 21 },
    hip: { x: center, y: 48 },
    foot: { x: center, y: 91 },
    width: 20,
  };
  const t = h.y - s.y,
    l = f.y - h.y,
    cos = Math.cos((angle * Math.PI) / 180);
  const depth = 0.6 + 0.4 * Math.abs(cos);
  const name = [item.name, item.subcategory, item.category].join(" ");
  const box = (x, y, width, height, z) => ({
    x,
    y,
    width: width * depth,
    height,
    z,
  });
  const side = 1 - Math.abs(cos);
  // A profile still has torso depth even if the two shoulder points coincide.
  const shoulders = Math.max(t * 0.76, w) * (1 - 0.29 * side);
  const top = (width, length, z) => ({
    x: s.x + (h.x - s.x) * side * 0.45,
    y: s.y - t * 0.225,
    width: shoulders * width,
    height: t * length,
    z,
    shoulderLine: 0.225 / length,
  });
  switch (item.category) {
    case "鞋子":
      return box(f.x, f.y - l * 0.05, w * 1.26, l * 0.18, 1);
    case "下著": {
      const short = /短褲|迷你|短裙|海灘/.test(name);
      const skirt = /裙|紗籠/.test(name);
      const length = short ? 0.43 : /中長裙/.test(name) ? 0.76 : 1.035;
      const waist = h.y - t * 0.23;
      if (!body) return box(h.x, waist, w * 1.18, t * 0.23 + l * length, 2);
      const height = t * 0.23 + l * length;
      const hipWidth = Math.max(
        t * (0.82 - side * 0.24),
        Math.min(t * 1.14, (body?.spread?.[0] || 0) + t * 0.42),
      );
      if (skirt)
        return { x: h.x, y: waist, width: hipWidth * 1.22, height, z: 2 };
      const knee = body?.knee || { x: (h.x + f.x) / 2, y: (h.y + f.y) / 2 };
      const wide = /寬褲|闊腿|落地/.test(name);
      const widths = [0.44, 0.385, 0.32].map(
        (v) => t * (v + (wide ? 0.08 : 0) + side * 0.09),
      );
      const path = [h, knee, f].map((p, i) => {
        const spread = Math.min(body?.spread?.[i] ?? t * 0.39, t * 0.95);
        return {
          x: p.x,
          y: (p.y - waist) / height,
          span: spread + widths[i],
          gap: Math.max(0, spread - widths[i]),
        };
      });
      const left = Math.min(
        h.x - hipWidth / 2,
        ...path.map((p) => p.x - p.span / 2),
      );
      const right = Math.max(
        h.x + hipWidth / 2,
        ...path.map((p) => p.x + p.span / 2),
      );
      return {
        x: (left + right) / 2,
        y: waist,
        width: right - left,
        height,
        z: 2,
        legs: path.map((p, i) => ({
          y: p.y,
          x: (p.x - left) / (right - left),
          span:
            (i === 0 ? Math.max(hipWidth, p.span) : p.span) / (right - left),
          gap: i === 0 ? 0 : p.gap / (right - left),
        })),
      };
    }
    case "洋裝":
      return box(
        s.x,
        s.y - t * 0.14,
        w * 1.55,
        t * 1.14 + l * (/短/.test(name) ? 0.44 : 0.89),
        3,
      );
    case "外套":
      return top(1.84, /長版|大衣/.test(name) ? 2.05 : 1.42, 5);
    case "包包": {
      const wrist = body?.wrists?.[0];
      if (/手提|手拿/.test(name) && wrist)
        return box(wrist.x, wrist.y, w * 0.73, t * 0.65, 7);
      if (/腰包/.test(name))
        return box(h.x, h.y - t * 0.3, w * 0.82, t * 0.37, 7);
      if (/後背/.test(name))
        return box(s.x, s.y - t * 0.08, w * 1.04, t * 1.12, cos > 0 ? 0 : 7);
      return {
        x: s.x + w * 0.45 * cos,
        y: s.y - t * 0.12,
        width: w * (0.78 - 0.16 * side),
        height: t * 1.05,
        z: 7,
      };
    }
    case "帽子":
    case "配件":
    case "飾品":
      if (/帽|頭巾|髮/.test(name))
        return box(s.x, s.y - t * 0.73, w * 0.75, t * 0.34, 6);
      if (/眼鏡/.test(name))
        return box(s.x, s.y - t * 0.47, w * 0.53, t * 0.13, 6);
      if (/腰帶|皮帶|褲帶/.test(name))
        return box(h.x, h.y - t * 0.23, w * 1.04, t * 0.14, 6);
      return box(s.x, s.y - t * 0.14, w * 0.65, t * 0.41, 6);
    default:
      if (/背心|無袖|細肩/.test(name))
        return box(s.x, s.y - t * 0.15, w * 1.14, t * 1.2, 4);
      return top(1.69, /短版/.test(name) ? 0.96 : 1.33, 4);
  }
}

// Interpolate in garment coordinates. Keep both trouser seams together above the crotch.
export function legRow(legs, y) {
  const [a, b] = y < legs[1].y ? legs : [legs[1], legs[2]];
  const fraction = Math.max(
    0,
    Math.min(1, (y - a.y) / Math.max(0.01, b.y - a.y)),
  );
  const value = (k) => a[k] + (b[k] - a[k]) * fraction;
  return { x: value("x"), span: value("span"), gap: value("gap") };
}
