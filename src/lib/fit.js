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
  switch (item.category) {
    case "鞋子":
      return box(f.x, f.y - l * 0.05, w * 1.26, l * 0.18, 1);
    case "下著":
      return box(
        h.x,
        h.y - t * 0.24,
        w * 1.23,
        t * 0.24 +
          l *
            (/短褲|迷你|短裙|海灘/.test(name)
              ? 0.43
              : /中長裙/.test(name)
                ? 0.76
                : 1.02),
        2,
      );
    case "洋裝":
      return box(
        s.x,
        s.y - t * 0.14,
        w * 1.55,
        t * 1.14 + l * (/短/.test(name) ? 0.44 : 0.89),
        3,
      );
    case "外套":
      return box(
        s.x,
        s.y - t * 0.16,
        w * 1.81,
        t * (/長版|大衣/.test(name) ? 1.92 : 1.28),
        5,
      );
    case "包包":
      return box(h.x + w * 0.66 * cos, h.y - t * 0.44, w * 0.84, t * 0.76, 7);
    case "帽子":
    case "配件":
    case "飾品":
      if (/帽|頭巾|髮/.test(name))
        return box(s.x, s.y - t * 0.73, w * 0.75, t * 0.34, 6);
      if (/眼鏡/.test(name))
        return box(s.x, s.y - t * 0.47, w * 0.53, t * 0.13, 6);
      if (/腰帶/.test(name))
        return box(h.x, h.y - t * 0.23, w * 1.04, t * 0.14, 6);
      return box(s.x, s.y - t * 0.14, w * 0.65, t * 0.41, 6);
    default:
      return box(
        s.x,
        s.y - t * 0.12,
        w * (/背心|無袖/.test(name) ? 1.12 : 1.56),
        t * (/短版/.test(name) ? 0.8 : 1.18),
        4,
      );
  }
}
