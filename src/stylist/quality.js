import { balance } from "./aiStylist.js";
import { recommend } from "./today.js";
import { colorWord, identify } from "../lib/naming.js";
import { proportionsFor } from "./fashion.js";
import { fits } from "./fashionStylist.js";
import { rgb } from "./wardrobeSkills.js";
import { learnedScore } from "./learning.js";
export const signature = (ids) => JSON.stringify([...ids].sort());
export function assess(items, profile = {}, prefs = {}, weather = {}) {
  const known = items.filter(
    (i) => i.colors?.dominant !== "#888888" && rgb(i.colors?.dominant),
  );
  const swatches = [
    ...new Set(known.map((i) => i.colors.dominant.toLowerCase())),
  ];
  const stats = balance(
    items.map((i) => (known.includes(i) ? i : { ...i, colors: {} })),
  );
  const body = proportionsFor(profile);
  const core = items.filter((i) =>
    ["上衣", "外套", "下著", "洋裝"].includes(i.category),
  );
  const shape = core.length
    ? Math.round(
        core.reduce(
          (a, i) =>
            a +
            Math.min(
              25,
              (fits(i, profile.fitPreference || "合身") ? 23 : 18) +
                body.preference(i),
            ),
          0,
        ) / core.length,
      )
    : 0;
  const light = swatches.map((h) => {
    const [r, g, b] = rgb(h);
    return 0.299 * r + 0.587 * g + 0.114 * b;
  });
  const subtle =
    light.length > 0 && Math.max(...light) - Math.min(...light) < 38;
  const points = {
    配色: stats.harmony * 2,
    圖案: Math.round((stats.printScore * 20) / 15),
    版型: shape,
    明暗: subtle ? 10 : 15,
  };
  const score =
    known.length >= 2 && core.length
      ? Object.values(points).reduce((a, n) => a + n, 0)
      : null;
  const learned = items.reduce(
    (s, i) => s + learnedScore(i, prefs.learning, weather),
    0,
  );
  return {
    points,
    score,
    swatches,
    learned,
    color: stats.color,
    pattern: stats.pattern,
    tip: body.tip,
    subtle,
  };
}
export function choose(
  pool,
  context,
  { recent = [], used = [], exclude = [] } = {},
) {
  const blocked = new Set(exclude.map(signature)),
    seen = new Set(used),
    last = new Set(recent);
  const pick = recommend(pool, {
    ...context,
    base: (i) => (seen.has(i.id) ? -82 : 0) + (last.has(i.id) ? -32 : 0),
    blocked,
  });
  if (!pick.complete || blocked.has(signature(pick.items.map((i) => i.id))))
    return null;
  return {
    ids: pick.items.map((i) => i.id),
    title: "日常" + context.style,
    reason: pick.tip,
  };
}
const dayMs = 86400000;
const day = (t) => Math.floor((t + 28800000) / dayMs);
export function evolution(timeline, items, ids, now = Date.now()) {
  const byId = new Map(items.map((i) => [i.id, i]));
  const periods = [0, 1].map(() => ({
    count: 0,
    styles: new Map(),
    colors: new Map(),
    pieces: new Map(),
    days: new Set(),
  }));
  const add = (map, key) => {
    if (key) map.set(key, (map.get(key) || 0) + 1);
  };
  for (const r of timeline) {
    if (!r.woreAt || !Number.isFinite(+r.woreAt) || +r.woreAt > now) continue;
    const age = day(now) - day(+r.woreAt),
      p = periods[Math.floor(age / 30)];
    if (!p) continue;
    const worn = [...new Set(ids(r.outfit))]
      .map((id) => byId.get(id))
      .filter(Boolean);
    p.count++;
    p.days.add(day(+r.woreAt));
    for (const i of worn) {
      add(p.pieces, i.id);
      add(p.colors, colorWord(i.colors?.dominant));
    }
    const explicit =
      r.styleName && !["今日搭配", "隨機", "一般"].includes(r.styleName)
        ? r.styleName
        : null;
    const styles = new Map();
    for (const i of worn) add(styles, i.style);
    add(p.styles, explicit || [...styles].sort((a, b) => b[1] - a[1])[0]?.[0]);
  }
  return periods.map((p) => ({
    count: p.count,
    days: p.days.size,
    pieces: p.pieces.size,
    styles: [...p.styles].sort((a, b) => b[1] - a[1]),
    colors: [...p.colors].sort((a, b) => b[1] - a[1]),
  }));
}
export function anonymous(i) {
  const name = (i.name || "")
    .trim()
    .replace(/\.(png|jpeg|jpg|webp|heic)$/i, "");
  return (
    !name ||
    name === i.category ||
    /^(?:[a-f0-9-]{20,}|(?:img|dscf?|pxl|photo|screenshot|image|照片|相片|截圖)[_ -]*\d.*|\d{5,}|未命名(?:單品)?|單品|待分類|.{0,7}單品[（(]待分類[）)])$/i.test(
      name,
    )
  );
}
export function suggestion(row, sample) {
  if (!anonymous(row)) return null;
  const dominant =
    sample?.dominant && sample.dominant !== "#888888"
      ? sample.dominant
      : row.colors?.dominant;
  const known = row.category && row.category !== "待分類";
  const shape = row.subcategory || sample?.shape;
  const guess = identify("", {}, dominant, shape);
  if (!known && guess.category === "待分類") return null;
  const compatible = !known || row.category === guess.category;
  const type = row.subcategory || (compatible ? guess.subcategory : "") || "";
  const label =
    row.subcategory ||
    (compatible && shape && guess.category !== "待分類" ? shape : "") ||
    row.category;
  const name = colorWord(dominant) + label;
  if (!label || name === row.name) return null;
  return {
    name,
    category: known ? row.category : guess.category,
    subcategory: type,
    sleeve: row.sleeve || (compatible ? guess.sleeve : ""),
    colors: { ...row.colors, dominant: dominant || "#888888" },
  };
}
