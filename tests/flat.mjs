import { test } from "node:test";
import assert from "node:assert/strict";
import { arrange, fitCell } from "../src/lib/flat.js";

test("flat layout separates top and bottom and keeps accessories in the side column", () => {
  const [pants, bag, top, shoes] = Object.values(
    arrange(
      ["下著", "包包", "上衣", "鞋子"].map((category, id) => ({
        id,
        category,
      })),
    ),
  );
  assert.ok(top.y < pants.y && bag.y < shoes.y);
  assert.ok(top.x === pants.x && top.x < bag.x && bag.x === shoes.x);
});

test("flat layout stays inside the export and keeps image proportions", () => {
  for (let n = 1; n <= 20; n++) {
    const cells = Object.values(
      arrange(
        Array.from({ length: n }, (_, id) => ({
          id,
          category: id % 3 ? "配件" : "上衣",
        })),
      ),
    );
    assert.equal(cells.length, n);
    const img = { naturalWidth: 360, naturalHeight: 720 };
    for (const cell of cells) {
      const rect = fitCell(cell, img, { x: -1200, y: 1700, scale: 1.8 });
      assert.ok(
        rect.x >= 0 &&
          rect.y >= 0 &&
          rect.x + rect.w <= 1000 &&
          rect.y + rect.h <= 1250,
      );
      assert.equal(rect.h, rect.w * 2);
    }
  }
});
