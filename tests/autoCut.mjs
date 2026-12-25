import test from "node:test";
import assert from "node:assert/strict";
import { refine } from "../src/lib/autoCut.js";

test("feather the outline while preserving transparency and optionally lifting crease shadows", () => {
  const w = 400, h = 32, n = w * h;
  const mask = new Float32Array(n);
  const pixels = new Uint8ClampedArray(4 * n);
  for (let i = 0; i < n; i++) {
    const x = i % w;
    mask[i] = x >= 50 && x < 350 ? 1 : 0;
    const value = Math.abs(x - 200) <= 1 ? 90 : 120;
    pixels.set([value, value, value, x === 90 ? 0 : 255], i * 4);
  }
  const smooth = pixels.slice();
  refine(pixels, mask.slice(), w, h, false);
  refine(smooth, mask, w, h, true);
  assert.equal(pixels[200 * 4], 90);
  assert.ok(smooth[200 * 4] > 90 && smooth[200 * 4] < 120);
  assert.equal(smooth[100 * 4], 120);
  assert.equal(smooth[3], 0);
  assert.equal(smooth[90 * 4 + 3], 0);
  assert.equal(smooth[200 * 4 + 3], 255);
  assert.ok(smooth[50 * 4 + 3] > 0 && smooth[50 * 4 + 3] < 255);
  for (let i = 3; i < pixels.length; i += 4) assert.equal(pixels[i], smooth[i]);
});
