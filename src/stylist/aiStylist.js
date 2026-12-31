import { rgb } from "./wardrobeSkills.js";
function hue(item) {
  const channels = rgb(item.colors?.dominant);
  if (!channels) return null;
  const [r, g, b] = channels;
  const hi = Math.max(...channels),
    d = hi - Math.min(...channels);
  if (d < 32 || hi < 45) return -1;
  return (
    (360 +
      60 *
        (hi === r
          ? (g - b) / d
          : hi === g
            ? 2 + (b - r) / d
            : 4 + (r - g) / d)) %
    360
  );
}
export function balance(items) {
  const hues = items.map(hue).filter((h) => h !== null);
  const accents = hues.filter((h) => h >= 0);
  const gaps = accents
    .flatMap((h, i) => accents.slice(i + 1).map((v) => Math.abs(h - v)))
    .map((d) => Math.min(d, 360 - d));
  const clash = gaps.some((d) => d > 55 && d < 145);
  const prints = items.filter((i) =>
    /條紋|格紋|格子|印花|碎花|迷彩|波點|圓點|豹紋|圖騰/.test(
      i.name + " " + i.subcategory,
    ),
  );
  const color =
    hues.length < 2
      ? "主色資料不足，補上單品顏色可比較配色。"
      : clash
        ? "色相跨度較大，可用灰白色串起上下身。"
        : gaps.some((d) => d >= 145)
          ? "互補色對比鮮明，讓其中一色只出現在小面積。"
          : gaps.length
            ? "相近色讓上下身連貫，可用深淺拉出層次。"
            : "以中性色為底，可讓鞋包成為亮點。";
  return {
    color,
    pattern:
      prints.length > 1
        ? "多件圖案容易搶焦點，試著換掉其中一件。"
        : prints.length
          ? "讓「" + prints[0].name + "」當主角，其餘用素色襯托。"
          : "可用織紋或金屬配件增加層次。",
    harmony: hues.length < 2 ? 12 : clash ? 9 : 20,
    printScore: prints.length > 1 ? 5 : 15,
  };
}
