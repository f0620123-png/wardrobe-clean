import { inferType, searchText, categories, legacy, parent } from "./types.js";

const broad = [
  [/洋裝|連身裙|dress/, "洋裝"],
  [/外套|大衣|夾克|風衣|jacket|coat/, "外套"],
  [/下著|褲|裙|jeans|skirt|pants/, "下著"],
  [/鞋|靴|shoe|boot/, "鞋子"],
  [/包|bag/, "包包"],
  [/帽|hat/, "帽子"],
  [/上衣|短袖|長袖|衫|衛衣|衣服/, "上衣"],
  [/配件|飾品/, "配件"],
];

export function namedType(name) {
  const text = searchText(name);
  const type = inferType(text);
  const category =
    type?.category || broad.find(([rule]) => rule.test(text))?.[1];
  if (!category) return null;
  const sleeve = text.match(/短袖|長袖|無袖|七分袖|五分袖/)?.[0] || "";
  const fit = /寬版|寬鬆|oversize|寬大/.test(text)
    ? "寬鬆"
    : text.match(/合身|修身|緊身/)?.[0];
  return {
    category,
    subcategory: type?.subcategory || "",
    sleeve,
    ...(fit ? { fit } : {}),
  };
}

const anonymous =
  /^(?:[a-f0-9-]{20,}|(?:img|dscf?|pxl|image|photo|screenshot|照片|相片|截圖)[_ -]*\d.*|\d{5,}|blob|image|未命名單品)$/i;
const descriptive = (s) =>
  typeof s === "string" && s.trim() && !anonymous.test(s.trim())
    ? s.trim()
    : "";
const shades = {
  黑色: "161616",
  深灰色: "505054",
  灰色: "969697",
  白色: "ffffff",
  米白色: "f0e6d1",
  卡其色: "c2ac80",
  棕色: "895e40",
  咖啡色: "54372c",
  紅色: "b3252c",
  粉色: "eca6bb",
  橘色: "e48538",
  黃色: "e4cb4d",
  綠色: "478357",
  軍綠色: "505737",
  海軍藍色: "1c3154",
  藍色: "366eac",
  淺藍色: "aecde7",
  淺藍灰色: "b7c0cf",
  紫色: "8561a1",
};
export function darkGreen(r, g, b) {
  return g >= 30 && g <= 99 && g - r >= 13 && g >= b && g - r >= g * 0.24;
}
export function colorWord(hex) {
  if (!/^#[0-9a-f]{6}$/i.test(hex) || hex === "#888888") return "";
  const rgb = (s) => s.match(/../g).map((v) => parseInt(v, 16));
  const target = rgb(hex.slice(1));
  const [r, g, b] = target;
  if (darkGreen(r, g, b)) return "深綠色";
  if (r >= 145 && r < 220 && g >= r && b - g >= 4 && b - r >= 10 && b - r <= 35)
    return "淺藍灰色";
  if (b >= 32 && b <= 65 && b - r >= 17 && b - g >= 9 && g >= r)
    return "深海軍藍";
  let best = "",
    distance = Infinity;
  for (const [word, code] of Object.entries(shades)) {
    const score = rgb(code).reduce(
      (sum, n, i) => sum + (n - target[i]) ** 2,
      0,
    );
    if (score < distance) {
      best = word;
      distance = score;
    }
  }
  return best;
}

export function identify(filename, ai = {}, dominant, shape = "") {
  const file = descriptive(
    filename.replace(/\.(?:png|jpe?g|webp|avif|gif|heic|heif|bmp)$/i, ""),
  );
  // An explicit item in a filename is a stronger hint than a generated label.
  const fileType = namedType(file);
  if (fileType?.subcategory) {
    const fromPhoto = namedType(shape);
    const sleeve =
      fileType.sleeve ||
      (fromPhoto?.subcategory === fileType.subcategory ? fromPhoto.sleeve : "");
    return {
      name: file,
      ...fileType,
      sleeve,
      fit: fileType.fit || "一般",
      autoName: false,
    };
  }
  const title = descriptive(ai.name);
  const name = title || (shape && !namedType(file) ? "" : file);
  const explicit = namedType(name);
  const suggested = namedType(ai.subcategory);
  const known = [...categories, ...legacy].includes(ai.category)
    ? ai.category
    : null;
  const type = explicit?.subcategory
    ? explicit
    : suggested || explicit || namedType(file) || (!known && namedType(shape));
  const category = type?.category || known || "待分類";
  let subcategory = type?.subcategory || "";
  const sleeve = ["上衣", "洋裝", "外套"].includes(parent(category))
    ? type?.sleeve || ai.sleeve || ""
    : "";
  if (
    category === "上衣" &&
    sleeve === "短袖" &&
    ["T恤", "印花T恤", ""].includes(subcategory)
  )
    subcategory = "短袖";
  const fallback =
    category === "待分類" ? "單品（待分類）" : subcategory || category;
  return {
    name:
      name ||
      colorWord(dominant) + (shape && !known && !suggested ? shape : fallback),
    category,
    subcategory,
    sleeve,
    fit: type?.fit || ai.fit || "一般",
    autoName: !name,
  };
}

// Only refresh the suggested type when the user edits the name. Manual choices win on save.
export function rename(item, name) {
  const type = namedType(name);
  return {
    name,
    autoName: false,
    ...(type
      ? {
          ...type,
          typeCleared: false,
          ...(type.category !== item.category
            ? { warmth: "", fit: type.fit || "一般" }
            : {}),
        }
      : {}),
  };
}
export function applyFields(item, patch) {
  if (
    "name" in patch ||
    !item.autoName ||
    !("category" in patch || patch.colors || patch.dominant || patch.color)
  )
    return patch;
  const type = patch.subcategory ?? item.subcategory;
  const category = patch.category || item.category;
  const color =
    patch.colors?.dominant ||
    patch.dominant ||
    patch.color ||
    item.colors?.dominant ||
    item.dominant ||
    item.color;
  return {
    ...patch,
    name:
      colorWord(color) +
      (type || (category === "待分類" ? "單品（待分類）" : category)),
  };
}

// Only use distinct flat silhouettes on isolated backgrounds. Unknown shapes stay unclassified.
export function silhouette(pixels, stride, [x, y, w, h]) {
  if (w < 5 || h < 5) return "";
  const span = (row) => {
    let left = w,
      right = -1,
      count = 0;
    for (let i = 0; i < w; i++)
      if (pixels[4 * ((y + Math.floor(h * row)) * stride + x + i) + 3] > 128) {
        left = Math.min(left, i);
        right = i;
        count++;
      }
    return { width: (right - left + 1) / w, fill: count / w };
  };
  if (w / h > 5 && w < stride * 0.99 && span(0.5).fill > 0.82) return "皮帶";
  if (w / h < 0.86 && w / h > 0.24 && span(0.16).fill > 0.54) {
    const split = [0.58, 0.68, 0.78, 0.88].filter((row) => {
      const at = (i) =>
        pixels[
          4 * ((y + Math.floor(h * row)) * stride + x + Math.floor(w * i)) + 3
        ] > 128;
      return at(0.25) && at(0.75) && !at(0.5);
    });
    if (split.length >= 3) return "長褲";
  }
  if (w / h < 0.72 || w / h > 1.6) return "";
  // Find the sleeve tips instead of assuming that they sit at 32% of the height.
  const upper = Array.from({ length: 15 }, (_, i) => span(0.2 + i * 0.023));
  // Median across adjacent rows ignores small transparent gaps on horizontal stripes.
  const band = (at) =>
    [-0.04, -0.02, 0, 0.02, 0.04]
      .map((delta) => span(at + delta))
      .sort((a, b) => a.width - b.width)[2];
  const body = band(0.69),
    hem = band(0.87);
  const shoulder = band(0.12);
  if (
    upper.filter((row) => row.width > 0.87).length >= 2 &&
    body.width > 0.4 &&
    body.width < 0.84 &&
    Math.abs(body.width - hem.width) < 0.1 &&
    body.fill > body.width * 0.78 &&
    hem.fill > hem.width * 0.78 &&
    shoulder.width > 0.3 &&
    shoulder.width < 0.95
  )
    return "短袖";
  return "";
}

export function refreshSuggestion(item, { dominant, shape }) {
  if (!item) return item;
  const color = dominant || item.colors?.dominant || item.color;
  const next = {
    ...item,
    ...(item.colors
      ? { colors: { ...item.colors, dominant: color } }
      : { color }),
  };
  if (!shape || item.manualCategory || item.typeCleared) return next;
  const pending = item.category === "待分類";
  if (!pending && !item.autoName) return next;
  const fresh = identify("", {}, color, shape);
  if (fresh.category === "待分類") return next;
  // Segmentation may drop sleeves or leave just a hood. Keep a specific
  // original classification rather than switching families after processing.
  if (
    !pending &&
    item.subcategory &&
    (!fresh.subcategory ||
      fresh.category !== item.category ||
      (item.sleeve && !fresh.sleeve))
  )
    return next;
  if (
    item.subcategory === fresh.subcategory &&
    /橫條紋/.test(item.name) &&
    !/橫條紋/.test(fresh.name)
  )
    return next;
  const auto = item.autoName || !item.name || /單品（待分類）$/.test(item.name);
  return {
    ...next,
    ...fresh,
    fit: item.fit || fresh.fit,
    name: auto ? fresh.name : item.name,
    autoName: !!auto,
  };
}
