// Coordinates in a 4:5 print. Keep the clothing column separate from accessories.
export function arrange(items) {
  const order = [
    "洋裝",
    "外套",
    "上衣",
    "內搭",
    "內著",
    "下著",
    "帽子",
    "配件",
    "飾品",
    "包包",
    "鞋子",
  ];
  const sorted = [...items].sort(
    (a, b) => order.indexOf(a.category) - order.indexOf(b.category),
  );
  const main = sorted.filter((i) => order.slice(0, 6).includes(i.category));
  const extras = sorted.filter((i) => !main.includes(i));
  const cells = {};
  function grid(group, left, width, columns) {
    if (!group.length) return;
    const rows = Math.ceil(group.length / columns);
    const h = 1160 / rows,
      w = width / columns;
    group.forEach((item, i) => {
      const row = Math.floor(i / columns);
      const count = Math.min(columns, group.length - row * columns);
      cells[item.id] = {
        x: left + w * ((columns - count) / 2 + (i % columns) + 0.5),
        y: 45 + h * (row + 0.5),
        w: w - 40,
        h: h - 40,
      };
    });
  }
  if (!main.length || !extras.length || items.length > 8) {
    grid(sorted, 40, 920, sorted.length < 3 ? 1 : sorted.length <= 6 ? 2 : 3);
  } else {
    const width = extras.length > 3 ? 515 : 575;
    grid(main, 40, width, main.length > 3 ? 2 : 1);
    grid(extras, 40 + width, 920 - width, extras.length > 3 ? 2 : 1);
  }
  return cells;
}

export function fitCell(cell, img, adjust = {}) {
  const scale = Math.min(
    980 / img.naturalWidth,
    1230 / img.naturalHeight,
    Math.min(cell.w / img.naturalWidth, cell.h / img.naturalHeight) *
      (adjust.scale || 1),
  );
  const w = Math.min(980, img.naturalWidth * scale),
    h = Math.min(1230, img.naturalHeight * scale);
  return {
    w,
    h,
    x: Math.max(0, Math.min(1000 - w, (adjust.x ?? cell.x) - w / 2)),
    y: Math.max(0, Math.min(1250 - h, (adjust.y ?? cell.y) - h / 2)),
  };
}
