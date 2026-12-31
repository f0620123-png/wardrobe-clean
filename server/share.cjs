const { labels, clean, record } = require("../src/lib/sharedRecords.js");
const { randomUUID, createHash } = require("node:crypto");
const ok = (v) => {
  if (!v) throw Error("invalid");
};
const groups = Object.keys(labels).filter((g) => g !== "photos");
function shareData(state) {
  const shared = state.shared || {};
  return {
    shared,
    photos: state.pictures
      ? Object.fromEntries(
          Object.entries(state.pictures).map(([id, v]) => [id, v.digest]),
        )
      : null,
    sharing: [...Object.keys(shared), ...(state.pictures ? ["photos"] : [])],
  };
}
function setSharing(state, body) {
  if (body.shared === undefined) return;
  ok(
    body.shared &&
      typeof body.shared === "object" &&
      typeof body.photos === "boolean",
  );
  state.shared = {};
  for (const group of groups) {
    if (Object.hasOwn(body.shared, group))
      state.shared[group] = clean(group, body.shared[group]);
  }
  state.pictures = body.photos ? state.pictures || {} : null;
}
function updateRecord(state, body) {
  const { group, action, id, fields, confirm } = body;
  ok(groups.includes(group) && state.shared?.[group]);
  const list = state.shared[group];
  const pos = list.findIndex((x) => x.id === id);
  if (action === "removeRecord") {
    ok(group !== "profile" && pos >= 0 && confirm === true);
    list.splice(pos, 1);
    return;
  }
  ok(fields && typeof fields === "object" && !Array.isArray(fields));
  if (id != null) ok(pos >= 0);
  if (!id) ok(group !== "profile");
  const prev =
    pos < 0 ? { id: randomUUID(), createdAt: Date.now() } : list[pos];
  const row = record(group, {
    ...prev,
    ...fields,
    id: prev.id,
    createdAt: prev.createdAt,
  });
  if (group === "calendar" || group === "favorites") {
    const ids = Object.values(row.outfit).flat().filter(Boolean);
    ok(ids.length && ids.every((id) => state.items.some((i) => i.id === id)));
  }
  if (pos < 0) list.unshift(row);
  else list[pos] = row;
}
const packs = (state) =>
  new Set(Object.values(state.pictures || {}).map((p) => p.pack));
function prune(state) {
  if (!state.pictures) return;
  const ids = new Set(state.items.map((i) => i.id));
  for (const id of Object.keys(state.pictures))
    if (!ids.has(id)) delete state.pictures[id];
}
async function addPhotos(db, state, images) {
  ok(
    state.pictures &&
      Array.isArray(images) &&
      images.length > 0 &&
      images.length <= 32,
  );
  const entries = [];
  for (const { id, data } of images) {
    ok(state.items.some((i) => i.id === id));
    if (!data) {
      delete state.pictures[id];
      continue;
    }
    ok(
      typeof data === "string" &&
        data.length <= 300000 &&
        /^data:image\/jpeg;base64,\/9j\/[0-9a-zA-Z+/=]+$/.test(data),
    );
    entries.push([id, data]);
  }
  if (!entries.length) return;
  const pack = "photos/" + randomUUID();
  for (const [id, data] of entries)
    state.pictures[id] = {
      pack,
      digest: createHash("sha256").update(data).digest("hex"),
    };
  await db.write(Object.fromEntries(entries), undefined, pack);
  return pack;
}
async function getPhoto(db, state, id, res) {
  const p =
    state.pictures && Object.hasOwn(state.pictures, id) && state.pictures[id];
  if (!p) return res.status(404).json({ error: "未分享這張照片" });
  const data = (await db.read(p.pack))?.state?.[id];
  if (!data) throw Error("missing image");
  res.setHeader("Content-Type", "image/jpeg");
  res.setHeader("X-Content-Type-Options", "nosniff");
  return res.status(200).send(Buffer.from(data.split(",")[1], "base64"));
}
module.exports = {
  shareData,
  setSharing,
  updateRecord,
  packs,
  prune,
  addPhotos,
  getPhoto,
};
