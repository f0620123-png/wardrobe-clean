import labels from "./productLabels.json";

let pending;
async function start() {
  const ort = await import(
    /* webpackIgnore: true */ "/runtime-1.20.1/ort.wasm.min.mjs"
  );
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = new URL(
    "/runtime-1.20.1/",
    window.location.origin,
  ).href;
  const session = await ort.InferenceSession.create(
    "/models/wardrobe-v2.onnx",
    { executionProviders: ["wasm"] },
  );
  return { session, ort };
}

// Static model assets only. Inference and the image stay on the current device.
export async function predictProduct(source) {
  pending ||= start().catch((err) => {
    pending = null;
    throw err;
  });
  const { session, ort } = await pending;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 160;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, 160, 160);
  ctx.drawImage(source, 0, 0, 160, 160);
  const rgba = ctx.getImageData(0, 0, 160, 160).data;
  const n = 160 * 160;
  const data = new Float32Array(n * 3);
  for (let c = 0; c < 3; c++) {
    const mean = [0.485, 0.456, 0.406][c],
      sigma = [0.229, 0.224, 0.225][c];
    for (let i = 0; i < n; i++)
      data[c * n + i] = (rgba[i * 4 + c] / 255 - mean) / sigma;
  }
  const input = new ort.Tensor("float32", data, [1, 3, 160, 160]);
  const result = await session.run({ pixel_values: input });
  return labels
    .map((name, i) => ({ name, p: result.probabilities.data[i] }))
    .sort((a, b) => b.p - a.p);
}
