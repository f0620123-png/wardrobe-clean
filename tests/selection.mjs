import test from "node:test";
import assert from "node:assert/strict";
import { selectRegion } from "../src/lib/selection.js";

test("retain a pale garment crossing a light wall and a dark door", () => {
  const pixels = new Uint8ClampedArray(100 * 100 * 4);
  for (let i = 0; i < 10000; i++) {
    const x = i % 100;
    const y = Math.floor(i / 100);
    const shirt = x >= 20 && x < 80 && y >= 15 && y < 90;
    const shade = shirt ? 190 + Math.floor(x / 2) : y < 30 ? 250 : 78;
    pixels.set([shade, shade, shade, 255], i * 4);
  }
  const selected = selectRegion(pixels, 100, 100, [[50, 60, false]], 50);
  assert.equal(selected.reduce((sum, n) => sum + n, 0), 60 * 75);
  const corrected = selectRegion(pixels, 100, 100, [[50, 60, false], [30, 70, true]], 50);
  assert.equal(corrected[7030], 0);
  assert.equal(corrected[6050], 1);
});
