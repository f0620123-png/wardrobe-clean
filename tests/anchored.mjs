import test from "node:test";
import assert from "node:assert/strict";
import { anchored, signature } from "../src/stylist/anchored.js";
const pool = [
  ["上衣", "短袖襯衫"],
  ["下著", "薄長褲"],
  ["外套", "羊毛大衣"],
  ["上衣", "長袖厚毛衣"],
  ["下著", "刷毛長褲"],
  ["外套", "薄外套"],
  ["鞋子", "球鞋"],
  ["鞋子", "帆布鞋"],
  ["洋裝", "洋裝"],
  ["下著", "牛仔褲"],
].map(([category, name]) => ({
  category,
  name,
  id: name,
  colors: { dominant: "#345678" },
}));
const run = (ids, t = 21, items = pool) =>
  anchored(items, ids, {
    weather: { feelsLikeC: t },
    occasion: "日常",
    style: "極簡",
    profile: {},
    prefs: {},
    recent: new Set(),
  });
test("different combinations retain both pins", () => {
  const pins = ["薄外套", "短袖襯衫"];
  const { looks } = run(pins);
  assert.ok(looks.length >= 3);
  assert.equal(new Set(looks.map(signature)).size, looks.length);
  for (const look of looks)
    assert.ok(pins.every((id) => look.some((i) => i.id === id)));
});
test("reject incompatible or missing pins", () => {
  assert.match(run(["短袖襯衫", "長袖厚毛衣"]).message, /只能/);
  assert.match(run(["洋裝", "短袖襯衫"]).message, /洋裝/);
  assert.match(run(["不在此處"]).message, /地點/);
  assert.match(run(["短袖襯衫"], 12).message, /短袖襯衫/);
  assert.match(run(["羊毛大衣"], 30).message, /羊毛大衣/);
  assert.match(run(["羊毛大衣"], 12, pool.slice(0, 3)).message, /保暖/);
});
test("weather limits apply to all alternatives", () => {
  for (const [t, pin, required, excluded] of [
    [12, "羊毛大衣", ["長袖厚毛衣", "刷毛長褲"], ["短袖襯衫", "薄外套"]],
    [30, "短袖襯衫", ["薄長褲"], ["羊毛大衣", "刷毛長褲"]],
  ]) {
    const { looks, options } = run([pin], t);
    assert.ok(looks.length);
    for (const look of looks)
      assert.ok(required.every((id) => look.some((i) => i.id === id)));
    assert.ok(options.every((i) => !excluded.includes(i.id)));
  }
});
