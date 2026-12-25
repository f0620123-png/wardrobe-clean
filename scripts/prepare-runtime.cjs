const fs = require("node:fs");
const target = "public/runtime-1.20.1";
fs.mkdirSync(target, { recursive: true });
for (const file of ["ort.wasm.min.mjs", "ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm"]) {
  fs.copyFileSync("node_modules/onnxruntime-web/dist/" + file, target + "/" + file);
}
