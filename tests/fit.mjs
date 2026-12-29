import test from "node:test";
import assert from "node:assert/strict";
import { measure, placement } from "../src/lib/fit.js";

test("shoulders, hips and feet follow the photograph instead of the viewport", () => {
  const points = [];
  for (const [i, y] of [
    [11, 0.22],
    [23, 0.48],
    [27, 0.89],
  ]) {
    points[i] = { x: 0.3, y, visibility: 1 };
    points[i + 1] = { x: 0.5, y, visibility: 1 };
  }
  const body = measure(points, 0.6);
  assert.equal(body.shoulder.x, 24);
  const jacket = placement({ category: "外套" }, body, 0.6, 0);
  const pants = placement({ category: "下著" }, body, 0.6, 0);
  assert.equal(jacket.x, 24);
  assert.ok(jacket.y < 22 && jacket.y + jacket.height > pants.y);
  assert.ok(pants.y < 48 && pants.y + pants.height > 89);
  assert.ok(jacket.z > pants.z);
  points[27].visibility = points[28].visibility = 0;
  assert.equal(measure(points, 0.6), null);
});

test("fallback, side view, back view and garment length", () => {
  const fit = (angle, subcategory) =>
    placement({ category: "下著", subcategory }, null, 0.7, angle);
  assert.equal(fit(0).x, 35);
  assert.ok(fit(90).width < fit(0).width);
  assert.equal(fit(180).width, fit(0).width);
  assert.ok(fit(0, "短褲").height < fit(0, "長褲").height);
});
