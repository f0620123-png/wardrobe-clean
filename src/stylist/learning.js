import { colorWord, namedType } from "../lib/naming.js";
import { thermalFit, temperature } from "../lib/warmth.js";
export const lines = (value) =>
  String(value || "")
    .split(/[\n、,，;；]+/)
    .map((v) => v.trim())
    .filter(Boolean)
    .slice(0, 30);
const norm = (s) =>
  String(s || "")
    .toLowerCase()
    .replace(/[\s色]/g, "")
    .replace(/下身單品/g, "下著");
const features = (i) =>
  norm(
    [
      i.name,
      i.category,
      i.subcategory,
      i.fit,
      i.style,
      i.material,
      i.sleeve,
      colorWord(i.colors?.dominant),
    ].join("|"),
  );
const list = (v) =>
  Array.isArray(v)
    ? v
        .filter((x) => typeof x === "string")
        .map((x) => x.trim())
        .filter(Boolean)
        .slice(0, 30)
    : [];
export function summary(s = {}) {
  return {
    tags: list(s?.tags),
    do: list(s?.do),
    dont: list(s?.dont),
    pieces: list(s?.pieces),
  };
}
const words =
  /深綠|卡其|牛仔褲|直筒|短版|寬鬆|合身|條紋|印花|素面|格紋|短袖|長袖|針織|毛衣|棉麻|厚磅|輕薄|運動鞋|球鞋|靴|皮鞋|大衣|夾克|風衣|羽絨|襯衫|寬褲|短褲|長褲|長裙|短裙|洋裝|日系|山系|極簡|街頭|工裝|休閒|復古|商務|[黑白灰藍紅綠紫黃橘粉棕咖米]/g;
function terms(s) {
  const v = norm(s);
  return [...new Set([v, ...(v.match(words) || [])])].filter(Boolean);
}
function match(label, item) {
  const f = features(item),
    t = terms(label);
  return t.reduce(
    (sum, v) => sum + (f.includes(v) ? (v.length > 1 ? 3 : 1) : 0),
    0,
  );
}
export function imitate(pieces, pool, weather) {
  const used = new Set();
  return pieces.map((label) => {
    const category = namedType(label)?.category;
    const choices = pool
      .filter(
        (i) =>
          i.category !== "待分類" &&
          (!category || category === i.category) &&
          !used.has(i.id) &&
          thermalFit(i, weather) === "ok",
      )
      .map((i) => ({ i, n: match(label, i) }))
      .filter((x) => x.n || category)
      .sort((a, b) => b.n - a.n);
    const top = choices[0];
    if (top) used.add(top.i.id);
    return { label, item: top?.i, alternative: top?.n === 0 };
  });
}
export function learn(notes, timeline, getIds) {
  const rules = [],
    votes = [];
  for (const n of notes) {
    if (n.disabled) continue;
    if (n.type === "feedback") {
      votes.push(n);
      continue;
    }
    if (n.type !== "tutorial") continue;
    const s = summary(n.aiSummary);
    for (const [values, weight] of [
      [s.do, 18],
      [s.tags, 6],
      [s.dont, -24],
    ]) {
      for (const label of values)
        rules.push({
          label,
          weight,
          terms: terms(label),
          category: namedType(label)?.category,
        });
    }
  }
  for (const row of timeline) {
    if (["滿意", "不滿意"].includes(row.satisfaction))
      votes.push({
        ids: getIds(row.outfit),
        createdAt: row.woreAt || row.createdAt,
        like: row.satisfaction === "滿意" ? 1 : -1,
      });
  }
  return { rules, votes };
}
export function learnedScore(i, memory, weather) {
  if (!memory) return 0;
  const f = features(i),
    temp = temperature(weather);
  let score = 0;
  for (const r of memory.rules) {
    if (r.category && r.category !== i.category) continue;
    if (r.terms.some((t) => f.includes(t))) score += r.weight;
  }
  let direction = 0;
  // Prefer more recent feedback when older and newer votes disagree.
  const newest = memory.votes.reduce(
    (ts, v) => Math.max(ts, Number(v.createdAt) || 0),
    0,
  );
  for (const v of memory.votes) {
    const worn = v.ids?.includes(i.id);
    const weight = v.createdAt
      ? Math.max(0.25, Math.pow(0.5, (newest - v.createdAt) / (30 * 86400000)))
      : 1;
    if (worn) score += (v.like || 0) * 20 * weight;
    if (
      Number.isFinite(v.temp) &&
      Math.abs(temp - v.temp) <= 3 &&
      ["上衣", "下著", "外套", "洋裝"].includes(i.category)
    ) {
      direction +=
        weight * (v.feel === "太冷" ? 1 : v.feel === "太熱" ? -1 : 0);
      if (worn)
        score +=
          weight *
          (v.feel === "剛好"
            ? 12
            : v.feel === "太冷" || v.feel === "太熱"
              ? -15
              : 0);
    }
  }
  // Shift the ranking within the weather-safe pool without relaxing exclusions.
  const warmth =
    i.warmth === "warm"
      ? 1
      : i.warmth === "light"
        ? -1
        : i.thickness >= 4 || /厚|刷毛|保暖|羊毛|毛衣|羽絨/.test(f)
          ? 1
          : i.thickness <= 2 || /薄|短袖|涼感|亞麻/.test(f)
            ? -1
            : 0;
  score += Math.max(-2, Math.min(2, direction)) * warmth * 8;
  return Math.max(-65, Math.min(65, score));
}
