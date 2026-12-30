import test from "node:test";
import assert from "node:assert/strict";
import { learn, learnedScore, imitate } from "../src/stylist/learning.js";
import { recommend } from "../src/stylist/today.js";
import { anchored } from "../src/stylist/anchored.js";
import handler from "../api/gemini.js";
const pool = [
  ["上衣", "白色短袖"],
  ["上衣", "深綠色毛衣"],
  ["下著", "黑色刷毛長褲"],
  ["外套", "羊毛大衣"],
].map(([category, name]) => ({
  id: name,
  name,
  category,
  colors: { dominant: "#888888" },
}));
const weather = { feelsLikeC: 19 };
const ctx = (notes) => ({
  weather,
  occasion: "日常",
  style: "極簡",
  profile: {},
  prefs: { learning: learn(notes, []) },
  recent: new Set(),
});
const rule = {
  type: "tutorial",
  aiSummary: { do: ["毛衣"], dont: ["白色短袖"] },
};
test("lesson changes both rankings, can be disabled, and cannot bypass weather", () => {
  const c = ctx([rule]);
  assert.equal(recommend(pool, c).items[0].id, "深綠色毛衣");
  assert.equal(anchored(pool, [], c).looks[0][0].id, "深綠色毛衣");
  assert.equal(
    learnedScore(
      pool[0],
      ctx([{ ...rule, disabled: true }]).prefs.learning,
      weather,
    ),
    0,
  );
  const prefer = ctx([{ type: "tutorial", aiSummary: { do: ["短袖"] } }]);
  assert.equal(
    recommend(pool, { ...prefer, weather: { tempC: 12 } }).items[0].id,
    "深綠色毛衣",
  );
});
test("match actual inventory and leave missing slots empty", () => {
  const matches = imitate(["深綠色毛衣", "黑色長褲", "球鞋"], pool, weather);
  assert.deepEqual(
    matches.map((x) => x.item?.id),
    ["深綠色毛衣", "黑色刷毛長褲", undefined],
  );
});
test("feedback uses nearby temperatures and diary votes", () => {
  const m = learn(
    [{ type: "feedback", ids: [pool[0].id], temp: 18, feel: "太冷" }],
    [{ satisfaction: "滿意", outfit: { topId: pool[1].id } }],
    (o) => [o.topId],
  );
  assert.ok(learnedScore(pool[0], m, weather) < 0);
  assert.equal(learnedScore(pool[0], m, { tempC: 25 }), 0);
  assert.ok(learnedScore(pool[1], m, weather) > 0);
});
test("URL requires verified retrieval and images use inline data", async (t) => {
  const source = "https://example.org/outfit";
  let ok = false,
    image = false;
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    if (url.includes("models?"))
      return Response.json({
        models: [
          {
            name: "models/gemini-2.5-flash",
            supportedGenerationMethods: ["generateContent"],
          },
        ],
      });
    const body = JSON.parse(opts.body);
    if (image)
      assert.equal(body.contents[0].parts[1].inlineData.mimeType, "image/jpeg");
    else assert.ok(body.tools[0].url_context);
    return Response.json({
      candidates: [
        {
          urlContextMetadata: {
            urlMetadata: ok
              ? [
                  {
                    retrievedUrl: source,
                    urlRetrievalStatus: "URL_RETRIEVAL_STATUS_SUCCESS",
                  },
                ]
              : [],
          },
          content: { parts: [{ text: '{"pieces":["毛衣"]}' }] },
        },
      ],
    });
  });
  const res = {
    status(code) {
      this.code = code;
      return this;
    },
    json(data) {
      this.data = data;
    },
  };
  const send = (body) =>
    handler(
      { body: { userApiKey: "dummy", task: "learnStyle", ...body } },
      res,
    );
  await send({ source });
  assert.equal(res.code, 422);
  ok = true;
  await send({ source });
  assert.deepEqual(res.data.pieces, ["毛衣"]);
  image = true;
  await send({ imageDataUrl: "data:image/jpeg;base64,AA==" });
  assert.equal(res.code, 200);
});
test("cold and hot feedback favor opposite weights in similar conditions", () => {
  const rank = (feel) =>
    learnedScore(
      pool[1],
      learn([{ type: "feedback", ids: [pool[0].id], temp: 19, feel }], []),
      weather,
    );
  assert.ok(rank("太冷") > rank("太熱"));
});
