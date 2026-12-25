let runtime;
async function start() {
  const ort = await import(
    /* webpackIgnore: true */ "/runtime-1.20.1/ort.wasm.min.mjs"
  );
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = new URL(
    "/runtime-1.20.1/",
    window.location.origin,
  ).href;
  const session = await ort.InferenceSession.create("/models/u2netp.onnx", {
    executionProviders: ["wasm"],
  });
  return { ort, session };
}

function context(w, h) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  return canvas.getContext("2d", { willReadFrequently: true });
}

async function predict(img) {
  runtime ||= start().catch((err) => {
    runtime = null;
    throw err;
  });
  const { ort, session } = await runtime;
  const ctx = context(320, 320);
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, 320, 320);
  ctx.drawImage(img, 0, 0, 320, 320);
  const frame = ctx.getImageData(0, 0, 320, 320);
  const rgb = frame.data;
  const n = 320 * 320;
  const input = new Float32Array(n * 3);
  let max = 1;
  for (let i = 0; i < rgb.length; i += 4)
    max = Math.max(max, rgb[i], rgb[i + 1], rgb[i + 2]);
  for (let c = 0; c < 3; c++) {
    const mean = [0.485, 0.456, 0.406][c],
      sd = [0.229, 0.224, 0.225][c];
    for (let i = 0; i < n; i++)
      input[c * n + i] = (rgb[i * 4 + c] / max - mean) / sd;
  }
  const result = await session.run(
    {
      [session.inputNames[0]]: new ort.Tensor(
        "float32",
        input,
        [1, 3, 320, 320],
      ),
    },
    [session.outputNames[0]],
  );
  const mask = result[session.outputNames[0]].data;
  let low = 1,
    high = 0;
  for (const a of mask) {
    low = Math.min(low, a);
    high = Math.max(high, a);
  }
  if (high - low < 0.05) throw Error("無法辨識主體，請改用點選單件。");
  for (let i = 0; i < n; i++)
    rgb[i * 4] = (255 * (mask[i] - low)) / (high - low);
  ctx.putImageData(frame, 0, 0);
  return ctx.canvas;
}

// Separable running averages keep the filter cost independent of the radius.
function blur(values, w, h, r) {
  const tmp = new Float32Array(values.length);
  function pass(src, dst, lines, length, step, stride) {
    for (let line = 0; line < lines; line++) {
      const start = line * stride;
      let sum = 0;
      for (let j = -r; j < length; j++) {
        if (j + r < length) sum += src[start + (j + r) * step];
        if (j > r) sum -= src[start + (j - r - 1) * step];
        if (j >= 0)
          dst[start + j * step] =
            sum / (1 + Math.min(j, r) + Math.min(length - 1 - j, r));
      }
    }
  }
  pass(values, tmp, h, w, 1, w);
  pass(tmp, values, w, h, w, 1);
  return values;
}

// Use nearby foreground/background colors to align the low-resolution mask
// with garment seams instead of leaving a fringe from the wall.
export function refine(rgba, alpha, w, h, soften) {
  const n = w * h;
  const radius = Math.max(3, Math.round(Math.max(w, h) / 100));
  const average = blur(alpha.slice(), w, h, radius);
  const dot = new Float32Array(n),
    energy = new Float32Array(n);
  for (let c = 0; c < 3; c++) {
    const color = new Float32Array(n),
      weighted = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      color[i] = rgba[i * 4 + c];
      weighted[i] = color[i] * alpha[i];
    }
    blur(color, w, h, radius);
    blur(weighted, w, h, radius);
    for (let i = 0; i < n; i++) {
      const a = average[i];
      if (a < 0.03 || a > 0.97) continue;
      const bg = (color[i] - weighted[i]) / (1 - a);
      const delta = weighted[i] / a - bg;
      dot[i] += (rgba[4 * i + c] - bg) * delta;
      energy[i] += delta * delta;
    }
  }
  for (let i = 0; i < n; i++) {
    const projection = (dot[i] + 900 * alpha[i]) / (energy[i] + 900);
    alpha[i] = Math.max(0, Math.min(1, projection * 0.8 + alpha[i] * 0.2));
  }
  blur(alpha, w, h, Math.max(1, Math.round(radius / 10)));
  for (let i = 0; i < n; i++) {
    const a = Math.min(1, Math.max(0, (alpha[i] - 0.36) / 0.38));
    alpha[i] = a * a * (3 - 2 * a);
    rgba[i * 4 + 3] *= alpha[i];
  }
  if (!soften) return;
  // Reduce mid-scale luminance variations, preserving fine yarn detail and hue.
  const light = new Float32Array(n);
  for (let i = 0; i < n; i++)
    light[i] =
      0.3 * rgba[i * 4] + 0.59 * rgba[i * 4 + 1] + 0.11 * rgba[i * 4 + 2];
  const local = blur(light.slice(), w, h, Math.max(1, Math.round(radius / 5)));
  const broad = blur(light, w, h, radius);
  const coverage = blur(alpha, w, h, radius);
  for (let i = 0; i < n; i++) {
    if (coverage[i] < 0.98) continue;
    const diff = broad[i] - local[i];
    const correction = (0.78 * diff) / (1 + (diff / 36) ** 2);
    for (let c = 0; c < 3; c++) rgba[4 * i + c] += correction;
  }
}

export async function autoCut(source, soften) {
  const img = new Image();
  img.src = source;
  await img.decode();
  const mask = await predict(img);
  const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale)),
    h = Math.max(1, Math.round(img.height * scale));
  const ctx = context(w, h);
  ctx.drawImage(mask, 0, 0, w, h);
  const scores = ctx.getImageData(0, 0, w, h).data;
  const alpha = new Float32Array(w * h);
  for (let i = 0; i < alpha.length; i++) alpha[i] = scores[4 * i] / 255;
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  const frame = ctx.getImageData(0, 0, w, h);
  refine(frame.data, alpha, w, h, soften);
  let x0 = w,
    x1 = -1,
    y0 = h,
    y1 = -1;
  for (let i = 0; i < w * h; i++) {
    if (frame.data[i * 4 + 3] < 8) continue;
    const x = i % w,
      y = Math.floor(i / w);
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = y;
  }
  if (x1 - x0 < 5 || y1 - y0 < 5) throw Error("未找到衣物，請改用點選單件。");
  const pad = Math.max(3, Math.round(Math.max(w, h) * 0.015));
  const out = context(x1 - x0 + 1 + pad * 2, y1 - y0 + 1 + pad * 2);
  out.putImageData(frame, pad - x0, pad - y0);
  return {
    image: out.canvas.toDataURL("image/png"),
    size: out.canvas.width + " × " + out.canvas.height,
  };
}
