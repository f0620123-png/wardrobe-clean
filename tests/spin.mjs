import test from "node:test";
import assert from "node:assert/strict";
import handler from "../api/gemini.js";
import { frameCounts, viewAt, signature } from "../src/lib/spin.js";

test("an imported photo ring and a video keep cardinal angles and never repeat a frame", () => {
  for (let length = 4; length <= 72; length += 4) {
    for (const count of frameCounts(length)) {
      const views = Array.from({ length: count }, (_, i) =>
        viewAt(length, count, i),
      );
      assert.equal(new Set(views.map((v) => v.source)).size, count);
      for (let i = 0; i < 4; i++)
        assert.deepEqual(views[(i * count) / 4], {
          source: (length * i) / 4,
          angle: 90 * i,
        });
      assert.ok(views.at(-1).source < length);
    }
  }
});

test("changed garment or avatar invalidates previous progress", async () => {
  const first = await signature(["front", "back", "coat"]);
  assert.notEqual(first, await signature(["front", "back", "shirt"]));
  assert.notEqual(first, await signature(["front", "other", "coat"]));
});

test("a rear try-on requires the fitted front and prioritizes the rear photo", async (t) => {
  let payload;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    payload = JSON.parse(options.body);
    return Response.json({
      candidates: [
        {
          content: {
            parts: [{ inlineData: { mimeType: "image/jpeg", data: "AA==" } }],
          },
        },
      ],
    });
  });
  const jpeg = "data:image/jpeg;base64,";
  const body = {
    task: "tryOn",
    userApiKey: "test",
    model: "photo",
    person: jpeg + "AA==",
    angle: 180,
    garments: [{ category: "上衣", image: jpeg + "AQ==" }],
  };
  const res = {
    status(code) {
      this.code = code;
      return this;
    },
    json(data) {
      this.data = data;
    },
  };
  await handler({ method: "POST", body }, res);
  assert.equal(res.code, 400);
  assert.equal(payload, undefined);
  await handler(
    { method: "POST", body: { ...body, front: jpeg + "Ag==" } },
    res,
  );
  assert.equal(res.code, 200);
  const parts = payload.contents[0].parts;
  assert.deepEqual(
    parts.filter((p) => p.inlineData).map((p) => p.inlineData.data),
    ["AA==", "Ag==", "AQ=="],
  );
  assert.match(parts.at(-1).text, /180 degrees.*back/);
});
