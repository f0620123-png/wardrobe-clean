import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { recommend } from "../src/stylist/today.js";
import { season, matches } from "../src/stylist/wardrobeSkills.js";
import { sizing } from "../src/stylist/fashionStylist.js";
import { inventory, suits } from "../src/stylist/clothy.js";
import { balance } from "../src/stylist/aiStylist.js";
import { proportionsFor } from "../src/stylist/fashion.js";
const wardrobe = [
  ["短袖條紋", "上衣", "#264ba3"],
  ["短袖印花", "上衣", "#ef8065"],
  ["薄長褲", "下著", "#222222"],
  ["薄外套", "外套", "#fafafa"],
  ["厚長袖", "上衣", "#111111"],
  ["刷毛長褲", "下著", "#444444"],
  ["羊毛大衣", "外套", "#cccccc"],
].map(([name, category, dominant]) => ({
  name,
  id: name,
  category,
  colors: { dominant },
  fit: "合身",
  style: "極簡",
  formality: "休閒",
}));
const ctx = {
  weather: { feelsLikeC: 30 },
  profile: { bodyType: "梨形" },
  prefs: { tone: "冷", contrast: "明亮" },
  style: "極簡",
  occasion: "日常",
};
test("six local skills each resolve to one web module and pinned source", () => {
  const lock = JSON.parse(fs.readFileSync(".agents/stylist-sources.json"));
  assert.equal(Object.keys(lock).length, 6);
  for (const [key, value] of Object.entries(lock)) {
    assert.ok(fs.existsSync(".agents/skills/" + key + "/SKILL.md"));
    assert.match(value.source, /tree\/[a-f0-9]{40}$/);
    assert.ok(fs.existsSync("src/stylist/" + value.module + ".js"));
  }
});
test("heat, cold and incomplete recommendations", () => {
  const summer = recommend(wardrobe, ctx);
  assert.equal(summer.score, 100);
  assert.deepEqual(
    summer.items.map((i) => i.name),
    ["短袖條紋", "薄長褲", "薄外套"],
  );
  assert.equal(
    recommend(wardrobe, { ...ctx, turn: 1 }).items[0].name,
    "短袖印花",
  );
  const winter = recommend(wardrobe, { ...ctx, weather: { tempC: 12 } });
  assert.deepEqual(
    winter.items.map((i) => i.name),
    ["厚長袖", "刷毛長褲", "羊毛大衣"],
  );
  assert.equal(recommend(wardrobe.slice(0, 2), ctx).score, null);
  assert.equal(recommend(wardrobe, { ...ctx, weather: {} }).score, null);
});
test("drape self-test changes real picks; avoid multiple prints", () => {
  assert.equal(season({ tone: "暖" }), "");
  assert.ok(matches(wardrobe[0], season(ctx.prefs)));
  assert.equal(
    recommend(wardrobe, { ...ctx, prefs: { tone: "暖", contrast: "明亮" } })
      .items[0].name,
    "短袖印花",
  );
  assert.ok(
    balance(wardrobe.slice(0, 2)).printScore <
      balance(wardrobe.slice(0, 1)).printScore,
  );
});
test("body preferences, flat measurements, occasion and inventory", () => {
  assert.ok(proportionsFor(ctx.profile).preference({ name: "高腰褲" }) > 0);
  assert.equal(sizing("", "合身"), null);
  assert.deepEqual(sizing(96, "合身", 54), {
    min: 52,
    max: 54,
    advice: "落在偏好範圍內。",
  });
  assert.ok(suits({ name: "防風外套" }, "戶外"));
  assert.equal(inventory(wardrobe, new Set(["薄長褲"])).rested, 6);
});
