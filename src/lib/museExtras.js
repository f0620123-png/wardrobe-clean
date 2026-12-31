import records from "./sharedRecords.js";
import { merge, call } from "./muse.js";
import { sha256 } from "@noble/hashes/sha2";
import { bytesToHex } from "@noble/hashes/utils";
const { clean, labels } = records;
export { labels };
const hash = (value) => bytesToHex(sha256(value));
export const baseExtras = "sync:muse:records";
export function sharedPlan(data, base, remote, scopes, choices) {
  const shared = {},
    changes = {},
    conflicts = [],
    removed = [];
  for (const group of scopes) {
    if (group === "photos") continue;
    const local = clean(group, data[group]);
    const other = remote.shared?.[group] || [];
    const byId = Object.fromEntries(
      Object.entries(choices)
        .filter(([k]) => k.startsWith(group + ":"))
        .map(([k, v]) => [k.slice(group.length + 1), v]),
    );
    const result = merge(
      remote.shared?.[group] ? base?.[group] || [] : [],
      local,
      other,
      byId,
    );
    shared[group] = result.items;
    for (const conflict of result.conflicts)
      conflicts.push({ ...conflict, id: group + ":" + conflict.id, group });
    for (const r of result.removed)
      removed.push({
        name: labels[group] + " · " + (r.title || r.text || r.id).slice(0, 70),
      });
    if (result.pull) {
      const original = new Map(data[group].map((r) => [r.id, r]));
      changes[group] = result.items.map((r) => ({
        ...original.get(r.id),
        ...r,
      }));
    }
  }
  return { shared, changes, conflicts, removed };
}
async function preview(src) {
  const img = new Image();
  img.src = src;
  await img.decode();
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 480 / Math.max(img.width, img.height));
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const url = canvas.toDataURL("image/jpeg", 0.85);
  canvas.width = 0;
  return url;
}
export async function uploadPhotos(
  key,
  remote,
  rows,
  cache,
  progress,
  device = false,
) {
  const photos = rows.filter((r) => r.image);
  let batch = [],
    size = 0;
  const errors = [];
  async function flush() {
    if (!batch.length) return;
    remote = await call(key, {
      action: device ? "deviceImages" : "images",
      revision: remote.revision,
      images: batch,
    });
    batch = [];
    size = 0;
  }
  let count = 0;
  for (const row of photos) {
    const fingerprint = hash(row.image);
    const previous = cache.get(row.id);
    if (
      previous?.fingerprint !== fingerprint ||
      previous?.digest !== remote.photos?.[row.id]
    ) {
      let data;
      try {
        data = await preview(row.image);
      } catch {
        errors.push(row.name);
        continue;
      }
      const digest = hash(data);
      cache.set(row.id, { fingerprint, digest });
      if (remote.photos?.[row.id] !== digest) {
        if (batch.length >= 24 || size + data.length > 1500000) await flush();
        batch.push({ id: row.id, data });
        size += data.length;
      }
    }
    count++;
    if (count % 10 === 0)
      progress("衣物照片 · " + count + " / " + photos.length);
  }
  await flush();
  if (errors.length)
    throw Error(
      "有 " +
        errors.length +
        " 張照片無法讀取，請檢查「" +
        errors[0] +
        "」後重試。",
    );
  return remote;
}
export function totals(remote) {
  const counts = {};
  if (remote.photos) counts.photos = Object.keys(remote.photos).length;
  for (const [k, rows] of Object.entries(remote.shared || {}))
    counts[k] = rows.length;
  return { time: Date.now(), count: remote.items.length, counts };
}
