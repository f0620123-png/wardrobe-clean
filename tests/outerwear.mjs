import test from "node:test";
import assert from "node:assert/strict";
import { combineType, longSleeves } from "../src/lib/garmentShape.js";
import { identify, refreshSuggestion } from "../src/lib/naming.js";

function outline(hood, seam, scale) {
  const w = 100 * scale,
    h = 100 * scale;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const offset = Math.abs(x / w - 0.5),
        t = y / h;
      if (
        hood && t < 0.24
          ? offset > 0.17
          : offset > Math.min(0.5, 0.22 + 0.33 * t) ||
            (t > 0.65 && offset > 0.3 && offset < 0.37)
      )
        continue;
      const k = (y * w + x) * 4;
      data.set(
        seam && x === w / 2 ? [55, 65, 70, 255] : [180, 190, 207, 255],
        k,
      );
    }
  return longSleeves(data, w, [0, 0, w, h]);
}

test("anonymous hooded coat and old placeholder receive title, sleeve and correct type", () => {
  for (const scale of [1, 2, 3]) {
    const features = outline(true, true, scale);
    assert.deepEqual(features, { hooded: true, placket: true });
    const shape = combineType("上衣", features, [{ name: "上衣", p: 0.99 }]);
    const dominant = "#b4becf";
    const d = identify("IMG_3211.png", {}, dominant, shape);
    assert.deepEqual(
      [d.name, d.category, d.subcategory, d.sleeve],
      ["淺藍灰色長袖連帽外套", "外套", "連帽外套", "長袖"],
    );
    const old = refreshSuggestion(
      { name: "淺藍色單品（待分類）", category: "待分類" },
      { dominant, shape },
    );
    assert.equal(old.name, d.name);
  }
});

test("long sleeve pullover, shirt and pants are not forced into outerwear", () => {
  const top = outline(false, false, 2);
  assert.equal(combineType("", top, [{ name: "毛衣", p: 0.8 }]), "長袖毛衣");
  assert.equal(combineType("", top, [{ name: "襯衫", p: 0.77 }]), "長袖襯衫");
  assert.equal(
    combineType("", null, [
      { name: "長褲", p: 0.41 },
      { name: "牛仔褲", p: 0.39 },
    ]),
    "下著",
  );
  assert.equal(combineType("皮帶", null, []), "皮帶");
  assert.equal(combineType("", null, []), "");
});

test("processing a coat cannot replace it with a hat from a partial cutout", () => {
  const original = identify("IMG_7234.jpg", {}, "#b7c0cf", "長袖連帽外套");
  const after = refreshSuggestion(original, {
    dominant: "#bac4d2",
    shape: "棒球帽",
  });
  assert.equal(after.name, original.name);
  assert.equal(after.subcategory, "連帽外套");
  assert.equal(after.category, "外套");
});
