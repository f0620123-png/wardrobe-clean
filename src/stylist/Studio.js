import React, { useState } from "react";
import { season, palettes, matches } from "./wardrobeSkills";
import { inventory } from "./clothy";
import { sizing } from "./fashionStylist";
import "./studio.css";

export function Review({ look, change }) {
  return (
    <div className="fit-review">
      <div>
        <strong>
          {look.score === null
            ? look.complete
              ? "缺少氣溫，暫不評分"
              : "目前只有部分單品"
            : "搭配參考分 " + look.score + " / 100"}
        </strong>
        {look.count > 1 && (
          <button type="button" onClick={change}>
            換一套 ↻
          </button>
        )}
      </div>
      {look.score !== null && (
        <small>
          {Object.entries(look.scores)
            .map(([key, value]) => key + " " + value)
            .join(" · ")}
        </small>
      )}
      <p>
        {look.color}
        {look.pattern}
      </p>
      <p>{look.tip}</p>
    </div>
  );
}
export function Studio({ prefs, update, profile, pool, recent, look }) {
  const [width, setWidth] = useState("");
  const [chest, setChest] = useState(profile.chest || "");
  const key = season(prefs),
    fit = profile.fitPreference || "合身";
  const size = sizing(chest, fit, width),
    stats = inventory(pool, recent);
  const matched = pool.filter((i) => matches(i, key));
  function choice(title, id, options) {
    return (
      <label>
        {title}
        <select
          value={prefs[id] || ""}
          onChange={(e) => update({ ...prefs, [id]: e.target.value })}
        >
          <option value="">尚未選擇</option>
          {Object.entries(options).map(([value, label]) => (
            <option value={value} key={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
    );
  }
  return (
    <section className="style-studio">
      <h3>我的造型工具</h3>
      <details>
        <summary>個人色彩 · {key || "開始試色"}</summary>
        <p>
          在自然光下，將兩種顏色的布放在臉旁，比較哪一種讓膚色看起來更均勻。這是試色自評，可隨時更改。
        </p>
        {choice("哪一組更襯膚色？", "tone", {
          暖: "奶油白、金色",
          冷: "純白、銀色",
          中性: "兩組都適合",
        })}
        {prefs.tone !== "中性" &&
          choice("哪種色調更有精神？", "contrast", {
            明亮: "明亮鮮明",
            柔和: "柔和低彩度",
          })}
        {key && (
          <>
            <div className="style-swatches">
              {Object.entries(palettes[key]).map(([name, color]) => (
                <span key={name}>
                  <i style={{ background: color }} />
                  {name}
                </span>
              ))}
            </div>
            <p>
              {matched.length
                ? "優先搭配相近色 " +
                  matched
                    .slice(0, 4)
                    .map((i) => i.name)
                    .join("、")
                : "目前可搭配的衣物中沒有相近的主色。"}
            </p>
          </>
        )}
      </details>
      <details>
        <summary>
          身形與尺寸 · {profile.bodyType}／{fit}
        </summary>
        <p>依「設定」中的身形和版型偏好。{look.tip}</p>
        <p>
          一般無彈性上衣試算，單位為公分。平量胸寬是衣服攤平後左右腋下的距離。
        </p>
        <label>
          身體胸圍
          <input
            type="number"
            inputMode="decimal"
            placeholder="例如 96"
            value={chest}
            onChange={(e) => setChest(e.target.value)}
          />
        </label>
        <label>
          商品平量胸寬
          <input
            type="number"
            inputMode="decimal"
            placeholder="選填"
            value={width}
            onChange={(e) => setWidth(e.target.value)}
          />
        </label>
        <p>
          {size
            ? "建議平量胸寬約 " +
              size.min +
              "–" +
              size.max +
              " cm。" +
              size.advice +
              "請再核對品牌尺寸表與肩寬。"
            : "請輸入 50–200 cm 的胸圍。"}
        </p>
      </details>
      <details>
        <summary>今日衣櫥 · {pool.length} 件候選</summary>
        <p>依目前地點與所選天氣篩選，近三天沒穿過的有 {stats.rested} 件。</p>
        <p>
          {Object.entries(stats.counts)
            .map(([name, n]) => name + " " + n)
            .join(" ／ ")}
        </p>
        <small>
          參考分依配色 20、圖案 15、場合 20、風格 15、版型 10、氣溫 20
          計算。資料不足可能影響分數。
        </small>
      </details>
    </section>
  );
}
