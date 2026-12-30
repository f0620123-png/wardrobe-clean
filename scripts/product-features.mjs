import { mask } from "../src/lib/cutout.js";
import { features } from "../src/lib/productFeatures.js";
import fs from "node:fs";
const stream = fs.readFileSync(0);
for (let pos = 0; pos < stream.length; pos += 60 * 80 * 4) {
  const p = stream.subarray(pos, pos + 60 * 80 * 4);
  let row;
  try {
    row = features(p, 60, mask(p, 60, 80, 32));
  } catch {
    row = new Float32Array(295);
  }
  process.stdout.write(Buffer.from(row.buffer));
}
