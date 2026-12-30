import test from "node:test";
import assert from "node:assert/strict";
import { combineType, longSleeves } from "../src/lib/garmentShape.js";
import {
  colorWord,
  identify,
  refreshSuggestion,
  rename,
} from "../src/lib/naming.js";
const cap = { name: "黑色棒球帽", category: "配件", subcategory: "棒球帽" };
test("a named file and a typed correction take priority over a conflicting prediction", () => {
  const entry = identify("綠色毛衣.jpg", cap, "#143630", "棒球帽");
  assert.deepEqual(
    [entry.name, entry.category, entry.subcategory],
    ["綠色毛衣", "上衣", "毛衣"],
  );
  const corrected = { ...cap, ...rename(cap, "綠色毛衣") };
  const next = refreshSuggestion(corrected, {
    shape: "棒球帽",
    dominant: "#143630",
  });
  assert.deepEqual(
    [next.name, next.category, next.subcategory],
    ["綠色毛衣", "上衣", "毛衣"],
  );
});
test("dark green does not fall through to black or navy", () => {
  for (const color of ["#143630", "#112f29", "#133530", "#0d2622", "#182e1d"])
    assert.equal(colorWord(color), "深綠色");
  assert.equal(colorWord("#171819"), "黑色");
  assert.equal(colorWord("#111b2a"), "深海軍藍");
});
test("ribbed garment with close sleeves and separate cuffs overrides a cap prediction", () => {
  for (const h of [120, 320, 500]) {
    const w = Math.round(h * 0.8),
      pixels = new Uint8ClampedArray(w * h * 4);
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const y = j / h,
          d = Math.abs(i / w - 0.5);
        const edge =
          y < 0.1 ? 0.12 + y * 2 : y < 0.8 ? 0.32 + (y - 0.1) * 0.26 : 0.5;
        if (
          d > edge ||
          (y > 0.88 && d > 0.31 && d < 0.33 + (y - 0.88) * 0.6) ||
          (y > 0.97 && d < 0.35)
        )
          continue;
        const rib = 8 * Math.cos(i * 2.7);
        pixels.set([16 + rib, 51 + rib, 42 + rib, 255], (w * j + i) * 4);
      }
    const shape = longSleeves(pixels, w, [0, 0, w, h]);
    const type = combineType("棒球帽", shape, [{ name: "棒球帽", p: 0.995 }]);
    assert.equal(type, "長袖毛衣");
    const entry = identify("IMG_5914.jpg", {}, "#133530", type);
    assert.equal(entry.name, "深綠色長袖毛衣");
    assert.equal(entry.subcategory, "毛衣");
  }
  assert.equal(combineType("", null, [{ name: "棒球帽", p: 0.96 }]), "棒球帽");
});
