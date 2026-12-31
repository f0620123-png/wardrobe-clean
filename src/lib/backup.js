import { sha256 } from "@noble/hashes/sha2";
import { bytesToHex } from "@noble/hashes/utils";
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
  typeof v === "string" &&
  (/^data:image\/[a-z0-9.+-]+;base64,/i.test(v) ||
    /^data:(?:application\/octet-stream)?;base64,(?:iVBORw0KGgo|\/9j\/|R0lGOD|UklGR|Qk|SUkq|TU0A|AAAA[A-Za-z0-9+/]{2,6}Z0eX|AAAA[A-Za-z0-9+/]{2,6}ZnR5)/i.test(
      v,
    ));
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
// Whitespace between records allows bounded reads. The hash still covers the
// canonical v1 snapshot, so old readers and previously exported files work.
const marker = '{"format":"' + format + '","layout":"lines","hash":"';
const prefix = ({ createdAt, rows, data }) =>
  JSON.stringify({ createdAt, rows, data }).slice(0, -1) + ',"images":[';
const finish = (hash) => bytesToHex(hash.update("]}").digest());
export async function exportFile(catalog, includeAvatar, progress = () => {}) {
  const data = Object.fromEntries(
    keys.map((k) => {
      try {
        return [
          k,
          JSON.parse(localStorage.getItem(k) ?? "null") ??
            (lists.includes(k) ? [] : {}),
        ];
      } catch {
        throw Error("無法讀取本機資料（" + k + "），請保留網站資料。");
      }
    }),
  );
  const rows = catalog.rows;
  const header = { createdAt: Date.now(), rows, data };
  validate({ ...header, images: [] });
  const ids = [...imageKeys(rows, data)];
  if (includeAvatar) ids.push(avatar);
  const start = prefix(header);
  const parts = [new Blob([start, "\n"])];
  const hash = sha256.create().update(start);
  let count = 0;
  for (let i = 0; i < ids.length; i += 4) {
    const batch = await readBackupImages(catalog, ids.slice(i, i + 4));
    for (const entry of batch) {
      const [key, value] = entry;
      if (
        !(
          photo(value) ||
          (Array.isArray(value) && value.length && value.every(photo))
        ) ||
        (key === avatar &&
          (!Array.isArray(value) || value.length < 4 || value.length > 72))
      ) {
        const row = rows.find(
          (r) => r.id === key || r.id + ":original" === key,
        );
        throw Error(
          "無法備份「" +
            (row?.name || (key === avatar ? "360° 分身" : "試穿照")) +
            "」的圖片格式，請保留原資料。",
        );
      }
      const line = (count++ ? "," : "") + JSON.stringify(entry);
      hash.update(line);
      parts.push(new Blob([line, "\n"]));
    }
    progress(Math.round((Math.min(i + 4, ids.length) * 100) / ids.length));
  }
  return new Blob([marker, finish(hash), '","snapshot":', ...parts, "]}}"], {
    type: "application/json",
  });
}
async function* records(file) {
  const decoder = new TextDecoder();
  let rest = "";
  const step = 1024 * 1024;
  for (let offset = 0; offset < file.size; offset += step) {
    const chunk = await file.slice(offset, offset + step).arrayBuffer();
    const lines = (rest + decoder.decode(chunk, { stream: true })).split("\n");
    rest = lines.pop();
    yield* lines;
  }
  yield rest + decoder.decode();
}
async function readLines(file) {
  let snapshot,
    expected,
    hash,
    ended = false;
  for await (const line of records(file)) {
    if (!snapshot) {
      const head = JSON.parse(line + "]}}");
      snapshot = head.snapshot;
      expected = head.hash;
      hash = sha256.create().update(prefix(snapshot));
    } else if (line === "]}}") ended = true;
    else {
      verify(!ended && line.startsWith(snapshot.images.length ? ",[" : "["));
      const entry = JSON.parse(snapshot.images.length ? line.slice(1) : line);
      hash.update((snapshot.images.length ? "," : "") + JSON.stringify(entry));
      snapshot.images.push(entry);
    }
  }
  verify(ended && finish(hash) === expected);
  return snapshot;
}
export async function readFile(file) {
  let snapshot;
  try {
    if ((await file.slice(0, marker.length).text()) === marker)
      snapshot = await readLines(file);
    else {
      const payload = JSON.parse(await file.text());
      verify(payload?.format === format && object(payload.snapshot));
      verify(
        bytesToHex(sha256(JSON.stringify(payload.snapshot))) === payload.hash,
      );
      snapshot = payload.snapshot;
    }
  } catch {
    verify(false);
  }
  validate(snapshot);
  return snapshot;
}
export function restore(catalog, snapshot) {
  validate(snapshot);
  const settings = keys.map((k) => [k, JSON.stringify(snapshot.data[k])]);
  settings.push(["wg_closet", null]);
  return replaceBackup(catalog, snapshot.rows, snapshot.images, settings);
}
