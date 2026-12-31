import test from "node:test";
import assert from "node:assert/strict";
import {
  assess,
  choose,
  evolution,
  anonymous,
  suggestion,
} from "../src/stylist/quality.js";
import { learn, learnedScore } from "../src/stylist/learning.js";
import { publish, read, date } from "../server/daily.cjs";
const pool = [
  ["短袖條紋", "上衣", "#194386"],
  ["白色短袖", "上衣", "#fefefe"],
  ["薄長褲", "下著", "#202020"],
  ["保暖毛衣", "上衣", "#165145"],
  ["刷毛長褲", "下著", "#383838"],
  ["羊毛大衣", "外套", "#111111"],
].map(([name, category, dominant]) => ({
  id: name,
  name,
  category,
  colors: { dominant },
  style: "極簡",
}));
const ctx = {
  weather: { tempC: 31 },
  profile: {},
  prefs: {},
  style: "極簡",
  occasion: "日常",
};
test("quality combines four scores, order independent, insufficient evidence stays unscored", () => {
  const q = assess(pool);
  assert.equal(
    q.score,
    Object.values(q.points).reduce((x, y) => x + y),
  );
  assert.ok(q.score <= 100 && q.score > 0);
  assert.equal(q.score, assess([...pool].reverse()).score);
  assert.equal(assess([pool[0], { category: "下著" }]).score, null);
  assert.ok(
    assess([pool[0], { ...pool[2], name: "格紋褲" }]).score <
      assess([pool[0], pool[2]]).score,
  );
});
test("recent rotation and full exclusions respect weather", () => {
  const first = choose(pool, ctx, { recent: ["短袖條紋"] });
  assert.deepEqual(first.ids, ["白色短袖", "薄長褲"]);
  const second = choose(pool, ctx, { exclude: [first.ids], used: first.ids });
  assert.deepEqual(second.ids, ["短袖條紋", "薄長褲"]);
  assert.equal(choose(pool, ctx, { exclude: [first.ids, second.ids] }), null);
  assert.deepEqual(
    choose(
      pool,
      { ...ctx, weather: { feelsLikeC: 12 } },
      { recent: ["保暖毛衣"] },
    ).ids,
    ["保暖毛衣", "刷毛長褲", "羊毛大衣"],
  );
});
test("newer and temperature-matched feedback counts more", () => {
  const ids = [pool[3].id];
  const learned = learn(
    [
      { ids, type: "feedback", like: -1, createdAt: 1 },
      {
        ids,
        type: "feedback",
        like: 1,
        feel: "剛好",
        temp: 18,
        createdAt: 8640000000,
      },
    ],
    [],
  );
  assert.ok(learnedScore(pool[3], learned, { tempC: 25 }) > 0);
  assert.ok(
    learnedScore(pool[3], learned, { tempC: 19 }) >
      learnedScore(pool[3], learned, { tempC: 25 }),
  );
});
test("actual wears vs saves in two consecutive 30-day windows", () => {
  const now = Date.parse("2026-12-31T20:00+08:00"),
    entry = (n) => ({
      woreAt: now - 86400000 * n,
      outfit: [pool[0].id],
      styleName: n >= 30 ? "工裝" : "簡約",
    });
  const [a, b] = evolution(
    [entry(1), entry(1), entry(29), entry(30), entry(60), { createdAt: now }],
    pool,
    (x) => x,
    now,
  );
  assert.deepEqual([a.days, a.count, b.count], [2, 3, 1]);
  assert.equal(b.styles[0][0], "工裝");
  assert.equal(a.pieces, 1);
});
test("photo suggestions preserve user names and explicit categories", () => {
  assert.equal(suggestion({ name: "綠色毛衣" }, { shape: "棒球帽" }), null);
  assert.equal(anonymous({ name: "IMG_4567.png" }), true);
  const item = { name: "未命名單品", category: "待分類" };
  assert.equal(suggestion(item, {}), null);
  const s = suggestion(item, { shape: "毛衣", dominant: "#153b32" });
  assert.equal(s.name, "深綠色毛衣");
  assert.equal(s.category, "上衣");
  assert.equal(
    suggestion({ ...item, category: "鞋子" }, { shape: "棒球帽" }).category,
    "鞋子",
  );
});
test("three past days help ranking but cannot be backfilled", () => {
  const state = {
    items: pool,
    daily: [-4, -3, -1].map((n) => ({ date: date(n), looks: [] })),
  };
  assert.equal(read(state).length, 2);
  assert.throws(() =>
    publish(state, {
      date: date(-2),
      looks: [{ title: "test", reason: "test", ids: [pool[0].id, pool[2].id] }],
    }),
  );
});
