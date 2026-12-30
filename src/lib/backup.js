import { readBackupImages, replaceBackup } from "../db.js";

const format = "wardrobe-genie-backup-v1";
const lists = ["wg_favorites", "wg_timeline", "wg_notes", "wg_custom_cities"];
const objects = ["wg_profile", "wg_local_style_v1", "wg_fit"];
const keys = [...lists, ...objects];
const avatar = "turntable-v1";
const validId = (id) =>
  typeof id === "string" &&
  /^[a-zA-Z0-9_-]+$/.test(id) &&
  ![avatar, "try-on-progress-v1"].includes(id);
const object = (v) => v && typeof v === "object" && !Array.isArray(v);
const photo = (v) =>
  typeof v === "string" && /^data:image\/[a-z0-9.+-]+;base64,/i.test(v);
const verify = (ok) => {
  if (!ok) throw Error("備份檔格式錯誤或資料不完整，請選擇原始衣櫥備份檔。");
};

function imageKeys(rows, data) {
  const ids = new Set();
  for (const row of rows) {
    verify(
      validId(row?.id) && !ids.has(row.id) && (!row.image || photo(row.image)),
    );
    ids.add(row.id);
    ids.add(row.id + ":original");
  }
  for (const row of [...data.wg_favorites, ...data.wg_timeline]) {
    if (row.lookId) {
      verify(validId(row.lookId) && !ids.has(row.lookId + ":original"));
      ids.add(row.lookId);
    }
  }
  return ids;
}
function validate({ rows, data, images, createdAt }) {
  verify(
    Array.isArray(rows) &&
      object(data) &&
      Array.isArray(images) &&
      Number.isFinite(createdAt),
  );
  verify(
    objects.every((k) => object(data[k])) &&
      lists.every((k) => Array.isArray(data[k])),
  );
  verify(data.wg_custom_cities.every((v) => typeof v === "string"));
  for (const list of lists.slice(0, 3)) verify(data[list].every(object));
  verify(data.wg_notes.every((n) => !n.image || photo(n.image)));
  const allowed = imageKeys(rows, data);
  allowed.add(avatar);
  for (const entry of images) {
    verify(
      Array.isArray(entry) && entry.length === 2 && allowed.delete(entry[0]),
    );
    const [key, value] = entry;
    if (key === avatar)
      verify(Array.isArray(value) && value.length >= 4 && value.length <= 72);
    verify(
      photo(value) ||
        (Array.isArray(value) && value.length && value.every(photo)),
    );
  }
}
async function checksum(value) {
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(hash), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
export async function exportFile(catalog, includeAvatar) {
  const data = Object.fromEntries(
    keys.map((k) => [
      k,
      JSON.parse(localStorage.getItem(k) ?? (lists.includes(k) ? "[]" : "{}")),
    ]),
  );
  const rows = catalog.rows;
  const ids = imageKeys(rows, data);
  if (includeAvatar) ids.add(avatar);
  const images = await readBackupImages(catalog, ids);
  const snapshot = { createdAt: Date.now(), rows, data, images };
  validate(snapshot);
  const body = JSON.stringify(snapshot);
  const hash = await checksum(body);
  return new Blob(
    ['{"format":"' + format + '","hash":"' + hash + '","snapshot":', body, "}"],
    { type: "application/json" },
  );
}
export async function readFile(file) {
  let payload;
  try {
    payload = JSON.parse(await file.text());
  } catch {
    verify(false);
  }
  verify(payload?.format === format && object(payload.snapshot));
  verify((await checksum(JSON.stringify(payload.snapshot))) === payload.hash);
  validate(payload.snapshot);
  return payload.snapshot;
}
export function restore(catalog, snapshot) {
  validate(snapshot);
  const settings = keys.map((k) => [k, JSON.stringify(snapshot.data[k])]);
  settings.push(["wg_closet", null]);
  return replaceBackup(catalog, snapshot.rows, snapshot.images, settings);
}
