import { call, applyItems, metadata } from "./muse.js";
import { saveFullImage } from "../db.js";
import { baseExtras } from "./museExtras.js";
export const slot = "wg_private_device_v1";
export const embedded = window.top !== window.self;
export let deviceKey = (() => {
  try {
    return localStorage.getItem(slot);
  } catch {
    return null;
  }
})();
export let temporary = false;
export function connectDevice(token) {
  try {
    localStorage.setItem(slot, token);
    if (localStorage.getItem(slot) === token) {
      window.location.reload();
      return;
    }
  } catch {}
  temporary = true;
  deviceKey = token;
  window.dispatchEvent(new Event("private-wardrobe-connected"));
}
export const memory = new Map();
export const digests = new Map();
export let enabled = [];
export function forget() {
  try {
    if (localStorage.getItem(slot) === deviceKey) localStorage.removeItem(slot);
  } catch {}
  window.location.reload();
}
export async function download(key, remote, rows, progress, device = false) {
  const todo = rows.filter(
    (r) =>
      remote.photos?.[r.id] &&
      (!r.image || (device && digests.get(r.id) !== remote.photos[r.id])),
  );
  if (!todo.length) return rows;
  const photos = new Map();
  for (let i = 0; i < todo.length; i += 12) {
    const ids = todo.slice(i, i + 12).map((r) => r.id);
    const batch = await call(key, { action: "previews", ids });
    for (const id of ids) {
      if (!batch.photos[id]) throw Error("照片已變動，請重新同步。");
      photos.set(id, batch.photos[id]);
    }
    progress("讀取衣物照片 · " + photos.size + " / " + todo.length);
  }
  return rows.map((row) =>
    photos.has(row.id) ? { ...row, image: photos.get(row.id) } : row,
  );
}
export function remember(remote) {
  enabled = remote.sharing;
  digests.clear();
  for (const [id, v] of Object.entries(remote.photos || {})) digests.set(id, v);
}
export async function bootstrap(normalize, progress) {
  const remote = await call(deviceKey);
  if (!remote.device) throw Error("請使用裝置配對碼。");
  const rows = await download(
    deviceKey,
    remote,
    applyItems([], remote.items).map(normalize),
    progress,
    true,
  );
  remember(remote);
  const {
    profile = [],
    favorites = [],
    calendar = [],
    lessons = [],
  } = remote.shared;
  const { id, tone, contrast, ...body } = profile[0] || {};
  memory.set("wg_profile", body);
  memory.set("wg_local_style_v1", { tone, contrast });
  memory.set("wg_favorites", favorites);
  memory.set("wg_timeline", calendar);
  memory.set("wg_notes", lessons);
  await saveFullImage("sync:muse:v1", remote.items);
  await saveFullImage(baseExtras, remote.shared);
  return { rows, revision: 1 };
}
export function deviceMetadata(rows, base, normalize) {
  const original = new Map(base.map((r) => [r.id, r]));
  return rows.map((r) => {
    const local = metadata(r),
      prior = original.get(r.id);
    if (!prior) return local;
    const defaults = metadata(normalize(applyItems([], [prior])[0]));
    for (const key of Object.keys(local))
      if (local[key] === defaults[key]) local[key] = prior[key];
    return local;
  });
}
