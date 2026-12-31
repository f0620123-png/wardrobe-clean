// This allowlist is used on both sides of the API. Never spread raw user data
// into a shared record (local photos, personal notes and API keys stay local).
const labels = {
  photos: "衣物照片",
  favorites: "收藏穿搭",
  calendar: "穿搭日曆",
  profile: "身形與偏好",
  lessons: "學習知識庫",
};
const textKeys = ["id", "createdAt"];
const selectors = {
  favorites: [...textKeys, "title", "styleName", "type"],
  calendar: [
    ...textKeys,
    "title",
    "woreAt",
    "styleName",
    "satisfaction",
    "refFavoriteId",
  ],
  profile: [
    "id",
    "gender",
    "bodyType",
    "height",
    "weight",
    "shoulder",
    "chest",
    "waist",
    "hip",
    "fitPreference",
    "aestheticFocus",
    "tone",
    "contrast",
  ],
  lessons: [
    ...textKeys,
    "type",
    "text",
    "disabled",
    "like",
    "feel",
    "temp",
    "key",
  ],
};
const ok = (v) => {
  if (!v) throw Error("invalid");
};
function select(row, keys) {
  const out = {};
  for (const key of keys) {
    const v = row[key];
    if (v == null) continue;
    ok(
      typeof v === "boolean" ||
        Number.isFinite(v) ||
        (typeof v === "string" && v.length <= 20000 && !/^data:/i.test(v)),
    );
    if (
      ["title", "styleName", "text", "type", "key", "feel"].includes(key) ||
      key.endsWith("Id")
    )
      ok(typeof v === "string");
    if (key === "woreAt") ok(Number.isFinite(v));
    out[key] = v;
  }
  return out;
}
function strings(v) {
  if (v == null) return [];
  ok(
    Array.isArray(v) &&
      v.every(
        (t) => typeof t === "string" && t.length < 1000 && !/^data:/i.test(t),
      ),
  );
  return v;
}
function record(group, row) {
  ok(
    Object.hasOwn(selectors, group) &&
      row &&
      typeof row.id === "string" &&
      /^[a-zA-Z0-9_-]{1,128}$/.test(row.id),
  );
  const out = select(row, selectors[group]);
  if (group === "profile") {
    ok(row.id === "me");
  } else {
    ok(Number.isFinite(out.createdAt));
    if (group === "lessons") {
      ok(["tutorial", "idea", "feedback"].includes(out.type));
      if (out.type === "feedback") out.ids = strings(row.ids);
      else if (row.aiSummary)
        out.aiSummary = Object.fromEntries(
          ["tags", "do", "dont", "pieces"].map((k) => [
            k,
            strings(row.aiSummary[k]),
          ]),
        );
    } else {
      const o = row.outfit || {};
      out.outfit = select(o, [
        "topId",
        "bottomId",
        "shoeId",
        "outerId",
        "hatId",
        "innerId",
      ]);
      for (const k of ["accessoryIds", "bagIds", "jewelryIds"])
        out.outfit[k] = strings(o[k]);
    }
  }
  return out;
}
function clean(group, rows) {
  ok(
    Array.isArray(rows) && new Set(rows.map((r) => r?.id)).size === rows.length,
  );
  return rows.map((r) => record(group, r));
}
module.exports = { labels, record, clean };
