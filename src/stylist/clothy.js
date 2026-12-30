const situations = {
  上班: /正式|商務|襯衫|西裝|樂福/,
  正式: /正式|西裝|禮服|牛津鞋/,
  戶外: /戶外|山系|防風|運動|登山/,
  約會: /半正式|針織|氣質|洋裝|俐落/,
  聚會: /街頭|復古|印花|亮片|皮衣/,
  日常: /休閒|極簡|日常|球鞋/,
};
export function suits(item, occasion) {
  return !!situations[occasion]?.test(
    [item.name, item.style, item.formality].join(" "),
  );
}
export function inventory(items, recent) {
  const counts = {};
  for (const item of items)
    counts[item.category] = (counts[item.category] || 0) + 1;
  return { counts, rested: items.filter((i) => !recent.has(i.id)).length };
}
