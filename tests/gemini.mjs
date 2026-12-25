import test from "node:test";
import assert from "node:assert/strict";
import handler from "../api/gemini.js";

async function vision(t, ids) {
  const tried = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    if (url.includes("/models?")) {
      return Response.json({
        models: ids.map((id) => ({
          name: "models/gemini-" + id,
          supportedGenerationMethods: ["generateContent"],
        })),
      });
    }
    tried.push(url.split("/gemini-")[1].split(":")[0]);
    if (tried.length === 1)
      return Response.json(
        {
          error: {
            message:
              "Image input modality is not enabled for models/gemini-2.5-flash",
          },
        },
        { status: 400 },
      );
    return Response.json({
      candidates: [{ content: { parts: [{ text: '{"name":"外套"}' }] } }],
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
  await handler(
    {
      method: "POST",
      body: {
        userApiKey: "test",
        task: "vision",
        imageDataUrl: "data:image/jpeg;base64,AA==",
      },
    },
    res,
  );
  return { res, tried };
}

const special = [
  "2.5-flash-preview-tts",
  "2.5-pro-preview-tts",
  "2.5-flash-image",
  "2.5-flash-native-audio-preview",
];
test("vision excludes speech and image generation and retries incompatible input", async (t) => {
  const { res, tried } = await vision(t, [
    ...special,
    "2.5-flash-lite",
    "2.5-flash",
  ]);
  assert.deepEqual(tried, ["2.5-flash", "2.5-flash-lite"]);
  assert.equal(res.code, 200);
  assert.equal(res.data.name, "外套");
});
test("vision never sends photos to specialized models even when no alternatives exist", async (t) => {
  const { res, tried } = await vision(t, special);
  assert.deepEqual(tried, []);
  assert.ok(res.data.error);
});

test("try-on sends one person and each separate garment, then returns a portrait", async (t) => {
  const image = "data:image/jpeg;base64,AA==";
  const garments = ["上衣", "外套", "下著", "包包", "鞋子"].map((category) => ({
    category,
    image,
  }));
  let payload;
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    payload = JSON.parse(opts.body);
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
  const res = {
    status(code) {
      this.code = code;
      return this;
    },
    json(data) {
      this.data = data;
    },
  };
  const body = { userApiKey: "test", task: "tryOn", model: "photo", garments };
  await handler({ method: "POST", body }, res);
  assert.equal(res.code, 400);
  assert.equal(payload, undefined);
  await handler({ method: "POST", body: { ...body, person: image } }, res);
  assert.equal(res.code, 200);
  assert.equal(res.data.imageDataUrl, image);
  assert.equal(payload.contents[0].parts.filter((p) => p.inlineData).length, 6);
  assert.equal(payload.generationConfig.imageConfig.aspectRatio, "3:4");
  await handler(
    { method: "POST", body: { ...body, model: "female", person: image } },
    res,
  );
  assert.equal(payload.contents[0].parts.filter((p) => p.inlineData).length, 5);
});
