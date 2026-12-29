const fs = require("node:fs");
const target = "public/runtime-1.20.1";
fs.mkdirSync(target, { recursive: true });
for (const file of ["ort.wasm.min.mjs", "ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm"]) {
  fs.copyFileSync("node_modules/onnxruntime-web/dist/" + file, target + "/" + file);
}

const vision = "node_modules/@mediapipe/tasks-vision";
const pose = "public/vision-0.10.32";
fs.mkdirSync(pose, { recursive: true });
fs.cpSync(vision + "/wasm", pose + "/wasm", { recursive: true });
fs.copyFileSync(vision + "/vision_bundle.mjs", pose + "/vision_bundle.mjs");
