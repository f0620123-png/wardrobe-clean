import {learnedScore} from "./learning.js";
import {
  thermalFit,
  temperature,
  isCold,
  isHot,
  missingLayers,
  itemLabel,
} from "../lib/warmth.js";
import { balance } from "./aiStylist.js";
import { proportionsFor, styleMatch } from "./fashion.js";
import { suits } from "./clothy.js";
import { season, matches } from "./wardrobeSkills.js";
import { fits } from "./fashionStylist.js";

const multiple = ["配件", "包包", "飾品"];
const slot = (i) => (i.category === "內搭" ? "內著" : i.category);
export const signature = (items) =>
  JSON.stringify(items.map((i) => i.id).sort());
function fabric(item, weather) {
  const text = [item.name, item.material].join(" ");
  if (isCold(weather) && /毛衣|羊毛|刷毛|羽絨|鋪棉|厚/.test(text)) return 3;
  if (
    (isHot(weather) || weather.humidity >= 80) &&
    /亞麻|棉麻|涼感|輕薄|透氣/.test(text)
  )
    return 3;
  return 0;
}
export function explain(items, ctx) {
  const { weather, style, occasion, profile, prefs, recent } = ctx;
  const { harmony, printScore, color, pattern } = balance(items);
  const body = proportionsFor(profile),
    palette = season(prefs);
  const occasionItems = items.filter((i) => suits(i, occasion));
  const fit = items.filter(
    (i) => fits(i, profile.fitPreference || "合身") || body.preference(i),
  );
  const material = items.find((i) => fabric(i, weather) > 0);
  const text = [color, pattern, body.tip];
  if (occasionItems.length)
    text.unshift(
      "「" + itemLabel(occasionItems[0]) + "」符合" + occasion + "的穿搭需求。",
    );
  if (material)
    text.push(
      "「" +
        itemLabel(material) +
        "」" +
        (isCold(weather) ? "提供保暖層次。" : "適合偏熱或潮濕的天氣。"),
    );
  if (palette && items.some((i) => matches(i, palette)))
    text.push("有單品呼應你的" + palette + "色盤。");
  const rank = items.reduce(
    (n, i) =>
      n +
      learnedScore(i,prefs?.learning,weather) + 3 * styleMatch(i, style) +
      3 * matches(i, palette) +
      fabric(i, weather) -
      2 * recent.has(i.id),
    0,
  );
  return {
    rank:
      rank + occasionItems.length * 10 + harmony + printScore + fit.length * 4,
    text,
  };
}

export function anchored(pool, locked, ctx) {
  const weather = ctx.weather,
    pinned = locked.map((id) => pool.find((i) => i.id === id));
  const issue = (message) => ({ message, looks: [], options: [] });
  if (pinned.some((i) => !i))
    return issue("鎖定的單品不在目前地點，請切換地點或解除鎖定。");
  const used = new Set();
  for (const item of pinned) {
    const category = slot(item);
    if (category === "待分類")
      return issue("請先為「" + itemLabel(item) + "」選擇分類。");
    if (used.has(category) && !multiple.includes(category))
      return issue(category + "只能鎖定一件，請解除其中一件。");
    used.add(category);
    const status = thermalFit(item, weather);
    if (status !== "ok")
      return issue(
        "「" +
          itemLabel(item) +
          "」" +
          (status === "unknown"
            ? "的厚薄未確認，請到衣櫥編輯單品，或解除鎖定。"
            : "不符合目前的氣溫條件，請解除鎖定或換一天。"),
      );
  }
  if (used.has("洋裝") && (used.has("上衣") || used.has("下著")))
    return issue("洋裝和上、下身分開搭配，請解除其中一組。");
  const safe = pool.filter(
    (i) => thermalFit(i, weather) === "ok" && i.category !== "待分類",
  );
  const missing = missingLayers(safe, weather);
  if (missing.length)
    return issue(
      "目前地點缺少可確認的" + missing.join("、") + "，請補齊或確認厚薄。",
    );
  const canDress =
    !isHot(weather) &&
    !isCold(weather) &&
    !used.has("上衣") &&
    !used.has("下著") &&
    safe.some((i) => i.category === "洋裝");
  const canPair =
    !used.has("洋裝") &&
    ["上衣", "下著"].every((c) => safe.some((i) => i.category === c));
  if (!canPair && !canDress)
    return issue(
      "目前地點缺少可搭配的" +
        (["上衣", "下著"]
          .filter((c) => !safe.some((i) => i.category === c))
          .join("、") || "衣物") +
        "。",
    );
  const groups = [];
  if (canPair) groups.push(["上衣", "下著"]);
  if (canDress) groups.push(["洋裝"]);
  const t = temperature(weather);
  const options = safe.filter((i) => !locked.includes(i.id));
  const looks = [];
  for (const group of groups) {
    let beam = [{ items: pinned }];
    for (const c of [...group, "鞋子", "外套", "包包"]) {
      if (used.has(c)) continue;
      const choices = options
        .filter((i) => i.category === c)
        .map((i) => ({ i, rank: explain([...pinned, i], ctx).rank }))
        .sort((a, b) => b.rank - a.rank)
        .slice(0, 18);
      if (!choices.length) continue;
      const next = [];
      for (const look of beam) {
        for (const { i } of choices) {
          const items = [...look.items, i];
          next.push({ items, rank: explain(items, ctx).rank });
        }
        if (c === "外套" && !isCold(weather))
          next.push({
            items: look.items,
            rank: explain(look.items, ctx).rank + (t >= 23 ? 12 : 0),
          });
      }
      beam = next.sort((a, b) => b.rank - a.rank).slice(0, 32);
    }
    looks.push(...beam);
  }
  // Diversify the first three looks by preferring different main pieces over bag-only changes.
  const sorted = [];
  while (looks.length) {
    const score = (look) => {
      const repeat =
        sorted.length < 3
          ? sorted.reduce(
              (sum, old) =>
                sum +
                look.items.reduce(
                  (n, i) =>
                    n +
                    (!locked.includes(i.id) && old.includes(i)
                      ? ["上衣", "下著", "洋裝"].includes(i.category)
                        ? 12
                        : 4
                      : 0),
                  0,
                ),
              0,
            )
          : 0;
      return (look.rank ?? 0) - repeat;
    };
    looks.sort((a, b) => score(b) - score(a));
    sorted.push(looks.shift().items);
  }
  return { looks: sorted, options, message: "" };
}
