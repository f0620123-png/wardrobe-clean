import { learnedScore } from "./learning.js";
import {
  isCold,
  isHot,
  temperature,
  thermalFit,
  missingLayers,
} from "../lib/warmth.js";
import { balance } from "./aiStylist.js";
import { proportionsFor, styleMatch } from "./fashion.js";
import { suits } from "./clothy.js";
import { season, matches } from "./wardrobeSkills.js";
import { fits } from "./fashionStylist.js";

export function recommend(
  pool,
  {
    weather,
    occasion,
    style,
    profile,
    prefs,
    base = () => 0,
    day = 0,
    turn = 0,
    blocked,
  },
) {
  const safe = pool.filter((i) => thermalFit(i, weather) === "ok");
  const palette = season(prefs),
    body = proportionsFor(profile),
    fit = profile.fitPreference || "合身";
  const dress =
    !isCold(weather) &&
    !isHot(weather) &&
    safe.some((i) => i.category === "洋裝") &&
    !["上衣", "下著"].every((c) => safe.some((i) => i.category === c));
  const slots = [
    ...(dress ? ["洋裝"] : ["上衣", "下著"]),
    "鞋子",
    "外套",
    "包包",
  ];
  let looks = [{ items: [], rank: 0 }];
  for (const slot of slots) {
    const options = safe
      .filter((i) => i.category === slot)
      .map((i, index) => ({
        i,
        score:
          base(i) +
          learnedScore(i, prefs?.learning, weather) +
          body.preference(i) +
          6 * styleMatch(i, style) +
          5 * suits(i, occasion) +
          4 * fits(i, fit) +
          8 * matches(i, palette) +
          ((day + index * 7) % 13) / 5,
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 12);
    if (!options.length) continue;
    looks = looks
      .flatMap(({ items, rank }) =>
        options.map(({ i, score }) => {
          const next = [...items, i],
            stats = balance(next);
          return {
            items: next,
            rank: rank + score,
            total: rank + score + stats.harmony + stats.printScore,
          };
        }),
      )
      .sort((a, b) => b.total - a.total)
      .slice(0, 16);
  }
  const available = blocked
    ? looks.filter(
        (l) => !blocked.has(JSON.stringify(l.items.map((i) => i.id).sort())),
      )
    : looks;
  const items = (available[turn % available.length] || looks[0]).items;
  const complete =
    !missingLayers(items, weather).length &&
    (dress ||
      ["上衣", "下著"].every((c) => items.some((i) => i.category === c)));
  const stats = balance(items);
  const fraction = (fn) => items.filter(fn).length / (items.length || 1);
  const scores = {
    配色: stats.harmony,
    圖案: stats.printScore,
    場合: Math.round(20 * fraction((i) => suits(i, occasion))),
    風格: Math.round(15 * fraction((i) => styleMatch(i, style))),
    版型: Math.round(10 * fraction((i) => fits(i, fit))),
    氣溫: Number.isFinite(temperature(weather)) && complete ? 20 : 0,
  };
  return {
    items,
    complete,
    tip: body.tip,
    ...stats,
    scores,
    score:
      complete && scores.氣溫
        ? Object.values(scores).reduce((a, b) => a + b, 0)
        : null,
    count: looks.length,
  };
}
