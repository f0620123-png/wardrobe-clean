export const ease = {
  修身: [4, 8],
  合身: [8, 12],
  舒適: [12, 16],
  寬鬆: [16, 24],
};
export function sizing(chest, fit, width) {
  const range = ease[fit] || ease.合身;
  if (!(Number(chest) >= 50 && Number(chest) <= 200)) return null;
  const [min, max] = range.map((cm) => (Number(chest) + cm) / 2);
  const valid = Number(width) >= 20 && Number(width) <= 130;
  return {
    min,
    max,
    advice: !valid
      ? ""
      : width < min
        ? "比偏好窄，可比較大一號。"
        : width > max
          ? "比偏好寬，可比較小一號。"
          : "落在偏好範圍內。",
  };
}
export const fits = (item, fit) =>
  item.fit === fit || (fit === "舒適" && /一般|寬鬆/.test(item.fit));
