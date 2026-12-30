// Drape comparison is self-reported. A phone's white balance can skew a skin sample.
export const palettes = {
  春暖: {
    珊瑚橘: "#ef8065",
    杏色: "#f3d2a4",
    嫩綠: "#97b96d",
    水藍: "#55bebb",
  },
  秋暖: {
    磚紅: "#a04d34",
    駝色: "#bc905d",
    橄欖綠: "#787749",
    深青: "#235c58",
  },
  夏冷: {
    霧粉: "#d7a8b7",
    薰衣草: "#aca5cb",
    霧藍: "#839fbc",
    藍灰: "#515f78",
  },
  冬冷: {
    莓紅: "#b02154",
    寶藍: "#264ba3",
    墨綠: "#095749",
    海軍藍: "#192947",
  },
  中性: { 米白: "#f4ead9", 灰藍: "#657e96", 可可: "#795d50", 松綠: "#356b60" },
};
export function season({ tone, contrast }) {
  if (!tone) return "";
  if (tone === "中性") return tone;
  if (!contrast) return "";
  return tone === "暖"
    ? contrast === "明亮"
      ? "春暖"
      : "秋暖"
    : contrast === "明亮"
      ? "冬冷"
      : "夏冷";
}
export function rgb(hex) {
  return /^#[a-f\d]{6}$/i.test(hex) && hex !== "#888888"
    ? hex
        .slice(1)
        .match(/../g)
        .map((x) => parseInt(x, 16))
    : null;
}
export function matches(item, palette) {
  const color = rgb(item.colors?.dominant);
  return (
    !!color &&
    Object.values(palettes[palette] || {}).some(
      (hex) => Math.hypot(...rgb(hex).map((n, i) => n - color[i])) < 68,
    )
  );
}
