export const groups = {
  外套: "牛仔外套 皮衣 飛行外套 西裝外套 風衣 羊毛大衣 羽絨外套 雨衣 防風外套 刷毛外套 襯衫外套 背心外套 斗篷 皮草大衣 羽織或和風外套 運動外套 工裝外套 派克大衣 套頭斗篷".split(
    " ",
  ),
  上衣: "T恤 長袖T恤 背心 細肩帶上衣 短版上衣 罩衫 襯衫 Polo衫 連身衣 馬甲上衣 平口上衣 繞頸上衣 印花T恤 大學T 帽T 毛衣 高領上衣 開襟衫 針織背心 運動內衣 無鋼圈內衣 水母衣 長版上衣或庫爾塔衫 西裝背心 運動球衣 達西基衫 短版小外套 內衣 發熱衣".split(
    " ",
  ),
  下著: "牛仔褲 長褲 寬褲 西裝褲 工裝褲 束口褲 內搭褲 短褲 牛仔短褲 單車褲 迷你裙 中長裙 長裙 百褶裙 褲裙 紗籠或裹身裙 哈倫褲或托蒂褲 裙撐 袴 馬面裙 內褲 襯裙 海灘褲".split(
    " ",
  ),
  洋裝: "休閒洋裝 細肩帶洋裝 襯衫洋裝 針織洋裝 緊身洋裝 夏日洋裝 晚禮服 背心裙 連身褲 連身短褲 吊帶褲 運動套裝 泳衣 比基尼 和服 韓服 旗袍 巴汝古隆 阿拜亞長袍 紗麗 睡衣 漢服 卡夫坦長袍 可峇雅 越南長衫 萊亨加裙 浴衣 阿拉伯長袍 西非長袍 西裝套裝 手術服或工作制服".split(
    " ",
  ),
  鞋子: "球鞋 跑鞋 帆布鞋 樂福鞋 瑪莉珍鞋 芭蕾平底鞋 高跟鞋 貓跟鞋 厚底鞋 楔型鞋 穆勒鞋 木底鞋 涼鞋 夾腳拖 一字拖 短靴 長靴 軍靴 切爾西靴 牛仔靴 雨靴 雪靴 室內拖鞋 牛津鞋 木屐或草履 工作靴 登山靴 帆船鞋 高筒球鞋 草編鞋".split(
    " ",
  ),
  包包: "托特包 肩背包 斜背包 手提包 手拿包 後背包 迷你包 腰包 皮夾".split(" "),
  配件: "棒球帽 毛帽 漁夫帽 貝雷帽 遮陽帽 頭巾 髮飾 圍巾 手套 腰帶 太陽眼鏡 眼鏡 項鍊 耳環 手環 戒指 手錶 胸針 領帶 襪子 褲襪 手機殼 鑰匙圈或包包吊飾 和服腰帶 襪套或袖套 庫菲帽或無簷小帽 禮帽 牛仔帽 分趾襪 泡泡襪 頸鍊 綁帶 耳機 穆斯林頭巾 披肩 腳鍊 髮箍".split(
    " ",
  ),
};
export const categories = Object.keys(groups);
export const legacy = ["內著", "內搭", "帽子", "飾品"];
export const label = (c) => (c === "下著" ? "下身單品" : c);
export const parent = (c) =>
  ["帽子", "飾品"].includes(c)
    ? "配件"
    : ["內著", "內搭"].includes(c)
      ? "上衣"
      : c;
export const thicknessLabels = ["", "輕薄", "偏薄", "適中", "偏厚", "厚實"];
export const seasons = ["春季", "夏季", "秋季", "冬季"];
export const clean = (s) =>
  String(s || "")
    .normalize("NFKC")
    .replace(/\s/g, "")
    .toLowerCase();
const options = Object.entries(groups)
  .flatMap(([category, types]) =>
    types.map((subcategory) => ({ category, subcategory })),
  )
  .sort((a, b) => b.subcategory.length - a.subcategory.length);
export function inferType(name, category) {
  const text = clean(name);
  return options.find(
    (x) =>
      (!category || parent(category) === x.category) &&
      text.includes(clean(x.subcategory)),
  );
}
export const detailsOf = (item) =>
  [item.style, item.fit, item.sleeve, thicknessLabels[item.thickness]]
    .filter(Boolean)
    .join(" · ");
export function taxonomy(item) {
  const {
    subcategory = "",
    season = "四季",
    fit = "一般",
    sleeve = "",
    thickness = 3,
  } = item;
  return { subcategory, typeCleared: !!item.typeCleared, season, fit, sleeve, thickness };
}
