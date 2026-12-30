const proportions = [
  [/倒三角/, "上身用簡潔線條，下身用直筒或寬褲平衡肩線。", /寬褲|直筒|寬腿/],
  [/梨形/, "讓視線靠近肩頸，配高腰直筒下身。", /高腰|直筒|船領/],
  [/圓形|蘋果/, "外套敞開形成縱線，內搭選自然垂墜的款式。", /垂墜|開襟|V領/],
  [/沙漏/, "用腰線呼應身形，上衣紮入高腰下身。", /高腰|收腰/],
  [/H型|矩形/, "上衣前襬微紮或選短版，讓腰線更清楚。", /短版|高腰|收腰/],
];
export function proportionsFor(profile) {
  const rule = proportions.find(([re]) => re.test(profile.bodyType));
  return {
    tip: rule?.[1] || "上短下長可提高視覺腰線。",
    preference: (item) => (rule?.[2].test(item.name) ? 4 : 0),
  };
}
export function styleMatch(item, style) {
  return style === "隨機" || item.style === style;
}
