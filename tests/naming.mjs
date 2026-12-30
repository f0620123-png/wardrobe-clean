import test from "node:test";
import assert from "node:assert/strict";
import {
  identify,
  rename,
  applyFields,
  silhouette,
} from "../src/lib/naming.js";
import { inferType, searchText, taxonomy } from "../src/lib/types.js";
const tee = "深海軍藍細白橫條紋寬版圓領短袖 T 恤";
const belt = "米白色編織銀扣腰帶";

test("preserve detailed titles and correct contradictory vision labels", () => {
  const shirt = identify("IMG_0031.jpeg", {
    name: tee,
    category: "外套",
    subcategory: "襯衫",
    fit: "合身",
  });
  assert.equal(shirt.name, tee);
  assert.deepEqual(
    [shirt.category, shirt.subcategory, shirt.sleeve, shirt.fit],
    ["上衣", "短袖", "短袖", "寬鬆"],
  );
  const accessory = identify(belt + ".png");
  assert.equal(accessory.name, belt);
  assert.deepEqual(
    [accessory.category, accessory.subcategory],
    ["配件", "皮帶"],
  );
  assert.equal(rename(shirt, belt).sleeve, "");
  const draft = identify("IMG_2345.png");
  assert.equal(applyFields(draft, rename(draft, tee)).name, tee);
});
test("belt aliases, legacy search, sleeve variants and exceptions", () => {
  for (const name of ["腰帶", "褲帶", "皮帶", "belt", "腰带"])
    assert.equal(inferType(name).subcategory, "皮帶");
  assert.equal(taxonomy({ subcategory: "腰帶" }).subcategory, "皮帶");
  assert.equal(searchText("皮帶"), searchText("腰帶"));
  assert.equal(inferType("和服腰帶").subcategory, "和服腰帶");
  for (const name of [
    "短袖T恤",
    "短袖 T-shirt",
    "短袖 Ｔ 恤",
    "深藍短袖上衣",
    "short sleeve tee",
  ])
    assert.equal(inferType(name).subcategory, "短袖");
  assert.equal(identify("短袖洋裝.jpg").category, "洋裝");
  assert.equal(identify("短袖襯衫外套.jpg").category, "外套");
  assert.equal(identify("黑色長袖T恤.jpg").subcategory, "長袖T恤");
});
test("use color and a type for anonymous photographs; preserve a user's name", () => {
  const unknown = identify("IMG_4567.jpeg", {}, "#f0e6d1");
  assert.equal(unknown.category, "待分類");
  assert.equal(
    applyFields(
      { ...unknown, colors: { dominant: "#f0e6d1" } },
      { category: "配件", subcategory: "皮帶" },
    ).name,
    "米白色皮帶",
  );
  assert.equal(
    applyFields(identify(belt), { category: "配件", subcategory: "手套" }).name,
    undefined,
  );
  const pixels = new Uint8ClampedArray(40000).fill(255);
  assert.equal(silhouette(pixels, 100, [5, 45, 90, 10]), "皮帶");
  assert.equal(silhouette(pixels, 100, [0, 0, 100, 100]), "");
});

test("fresh cutout upgrades pending fields but preserves user choices", async () => {
  const { refreshSuggestion, colorWord } = await import("../src/lib/naming.js");
  const sample = { dominant: "#111b2a", shape: "細白橫條紋短袖 T 恤" };
  const pending = {
    category: "待分類",
    name: "黑色單品（待分類）",
    color: "#111111",
  };
  const fresh = refreshSuggestion(pending, sample);
  assert.deepEqual(
    [fresh.name, fresh.category, fresh.subcategory, fresh.sleeve],
    ["深海軍藍細白橫條紋短袖 T 恤", "上衣", "短袖", "短袖"],
  );
  assert.equal(
    refreshSuggestion({ ...pending, name: "我的最愛" }, sample).name,
    "我的最愛",
  );
  assert.equal(
    refreshSuggestion(
      { ...fresh, manualCategory: true, subcategory: "襯衫" },
      sample,
    ).subcategory,
    "襯衫",
  );
  assert.equal(
    refreshSuggestion(fresh, { ...sample, shape: "短袖 T 恤" }).name,
    fresh.name,
  );
  assert.equal(colorWord("#161616"), "黑色");
});
