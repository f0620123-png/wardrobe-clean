import { placement } from "./fit.js";

// Calibrated to the two equal halves of models.png, in percent of photo height.
export function modelBox(item, male) {
  const x = male ? 23.9 : 25.2;
  const body = {
    shoulder: { x, y: male ? 22 : 23 },
    hip: { x, y: 49 },
    knee: { x, y: 68 },
    foot: { x, y: 88 },
    width: male ? 20 : 17,
    spread: male ? [9, 11, 11] : [8, 8, 8],
    wrists: [{ x: x + (male ? 10.6 : 9.4), y: 54 }],
  };
  const box = placement(item, body, 0.5, 0);
  const name = [item.name, item.subcategory, item.category].join(" ");
  if (item.category === "下著") {
    const skirt = /裙|袴/.test(name);
    const short = /短褲|短裙|迷你|海灘/.test(name);
    const wide = /寬|闊|落地/.test(name);
    const y = male ? 40.7 : 39.6;
    const height =
      (short ? 62 : skirt ? (/長裙/.test(name) ? 84 : 64) : 89) - y;
    const width = skirt ? 25 : male ? 21 : 19;
    const spans = male ? [18.7, 18.7, 18] : [18, 15.5, 14];
    return {
      x,
      y,
      width,
      height,
      z: 2,
      legs: skirt
        ? null
        : [49, 68, 88].map((anchor, i) => ({
            y: (anchor - y) / height,
            x: 0.5,
            span: Math.min(1, (spans[i] + (wide ? 2 : 0)) / width),
            gap: (wide ? 0 : i === 2 ? (male ? 3 : 1) : 0) / width,
          })),
    };
  }
  if (["上衣", "外套", "內著", "內搭", "洋裝"].includes(item.category)) {
    const coat = item.category === "外套";
    const narrow = /背心|無袖|細肩/.test(name);
    const y = male ? 17.8 : 19.3;
    const end =
      item.category === "洋裝"
        ? /短/.test(name)
          ? 63
          : 83
        : /大衣|風衣/.test(name)
          ? 68
          : /短版/.test(name)
            ? 41
            : coat
              ? 53
              : male
                ? 49
                : 47;
    const width = (male ? 29 : 25.5) + (coat ? 2 : 0);
    return {
      x,
      y,
      width: narrow ? width * 0.67 : width,
      height: end - y,
      z: coat ? 5 : 4,
      sleeves: !narrow && item.category !== "洋裝",
      shoulderLine: narrow ? 0 : 3.7 / (end - y),
    };
  }
  if (item.category === "鞋子")
    return {
      x,
      y: /靴/.test(name) ? 80 : 87,
      width: male ? 19 : 16,
      height: /靴/.test(name) ? 15 : 8,
      z: 3,
    };
  if (/帽|髮飾/.test(name)) return { x, y: 2, width: 12, height: 8, z: 6 };
  if (/眼鏡/.test(name))
    return { x, y: male ? 10 : 11.4, width: 8, height: 2.7, z: 6 };
  if (/腰帶|皮帶|褲帶/.test(name)) return { x, y: 41, width: 16, height: 3, z: 6 };
  if (item.category === "包包" && !/手提|手拿|腰包/.test(name))
    return {
      x: x + (male ? 9.6 : 8.9),
      y: male ? 20.5 : 21.5,
      width: 10.9,
      height: 24,
      z: 7,
    };
  return box;
}
