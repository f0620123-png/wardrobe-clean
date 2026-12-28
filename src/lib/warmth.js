export const layers = { 上衣: "保暖長袖", 下著: "厚長褲", 外套: "保暖外套" };
export const lightLayers = {
  上衣: "短袖上衣",
  下著: "輕薄下著",
  外套: "薄外套",
};
export const temperature = (w = {}) =>
  [w.feelsLikeC, w.tempC].find(Number.isFinite);
export const isCold = (w) => temperature(w) <= 16;
export const isHot = (w) => temperature(w) >= 26;

export function itemLabel(item) {
  const named =
    !/^(?:[a-f0-9-]{24,}|(?:img|dsc|pxl)[-_ ]?\d+)(?:\.\w+)?$/i.test(item.name);
  if (named) return item.name;
  if (item.warmth === "warm") return layers[item.category];
  if (item.warmth === "light") return lightLayers[item.category];
  return item.subcategory || item.category;
}

// Default imports have thickness 3 and a 15–25 range even for unidentified photos.
// Only explicit ranges rule out a garment on their own.
export function thermalFit(item, weather) {
  const t = temperature(weather);
  const { category, warmth, thickness, temp } = item;
  const text = [item.name, item.subcategory, item.material, item.sleeve, item.season==="冬季"||item.season==="夏季"?item.season:""].join(
    " ",
  );
  const insulated =
    thickness >= 4 ||
    /厚|保暖|發熱|毛呢|羊毛|羊絨|刷毛|加絨|鋪棉|羽絨|毛衣|大衣|棉襖|搖粒絨|抓絨|羊羔|冬季|fleece|thermal|wool|sweater|puffer/i.test(
      text,
    );
  const thin =
    thickness <= 2 ||
    /薄|輕透|夏季|夏天|涼感|透膚|雪紡|亞麻|棉麻|防曬|linen|summer|lightweight/i.test(
      text,
    );
  const short = /短袖|short.sleeve/i.test(text);
  const long =
    /長袖|毛衣|大學T|帽T|衛衣|sweater|hoodie|long.sleeve|sweatshirt/i.test(
      text,
    );
  const defaultRange =
    temp?.min === 15 && temp?.max === 25 && !item.customRange;
  const suitable = !defaultRange && temp?.min <= t && temp?.max >= t;
  if (!isHot(weather) && !isCold(weather)) {
    if (
      category === "外套" &&
      (t > temp?.max || (t >= 20 && (insulated || warmth === "warm")))
    )
      return "skip";
    return "ok";
  }
  if (
    category === "鞋子" &&
    isCold(weather) &&
    /涼鞋|拖鞋|露趾|sandals?|flip.flop/i.test(text)
  )
    return "skip";
  if(category==="洋裝") return "skip";
  if (!layers[category]) return isHot(weather) && insulated ? "skip" : "ok";
  if (!defaultRange && (t < temp?.min || t > temp?.max)) return "skip";
  if (isHot(weather)) {
    if (warmth === "warm" || insulated || (category === "上衣" && long))
      return "skip";
    if (warmth === "light") return "ok";
    if (category === "上衣") return short ? "ok" : "unknown";
    if (category === "下著" && /短褲|短裙|shorts/i.test(text)) return "ok";
    return thin ? "ok" : "unknown";
  }
  if (
    warmth === "light" ||
    short ||
    /無袖|背心|細肩|吊帶|七分袖|五分袖|短褲|裙|七分褲|五分褲|sleeveless|shorts|tank top|skirt/i.test(
      text,
    )
  )
    return "skip";
  if (warmth === "warm") return "ok";
  if (thin) return "skip";
  if (category === "上衣" && !long) return "unknown";
  if (category === "下著" && !/褲|pants|jeans|trousers/i.test(text))
    return "unknown";
  return insulated || suitable ? "ok" : "unknown";
}

const slots = [
  ["topId", "上衣"],
  ["bottomId", "下著"],
  ["outerId", "外套"],
];
function required(weather) {
  return isCold(weather) ? slots : isHot(weather) ? slots.slice(0, 2) : [];
}
export function missingLayers(items, weather) {
  const labels = isHot(weather) ? lightLayers : layers;
  return required(weather)
    .filter(
      ([, category]) =>
        !items.some(
          (item) =>
            item.category === category && thermalFit(item, weather) === "ok",
        ),
    )
    .map(([, category]) => labels[category]);
}
export function validOutfit(outfit, items, weather) {
  if (!outfit) return false;
  const allowed = items.filter((item) => thermalFit(item, weather) === "ok");
  const matches = ([key, category]) =>
    allowed.some(
      (item) => item.category === category && item.id === outfit[key],
    );
  return (
    required(weather).every(matches) &&
    slots.every((slot) => !outfit[slot[0]] || matches(slot)) &&
    Object.values(outfit)
      .flat()
      .filter(Boolean)
      .every((id) => allowed.some((item) => item.id === id))
  );
}
