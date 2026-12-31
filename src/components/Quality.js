import React, { useEffect, useState } from "react";
import { ChevronDown, ScanLine } from "lucide-react";
import { anonymous, assess, evolution, suggestion } from "../stylist/quality";
import { colorWord } from "../lib/naming";
import { sampleItem } from "./CutoutDesk";
import "./quality.css";

export function Quality({ items, profile, prefs, weather }) {
  if (items.length < 2) return null;
  const q = assess(items, profile, prefs, weather);
  return (
    <details className="quality">
      <summary>
        <strong>美感 {q.score === null ? "待評分" : q.score + " / 100"}</strong>
        <span>
          {q.swatches.slice(0, 6).map((c) => (
            <i key={c} style={{ background: c }} title={colorWord(c)} />
          ))}
        </span>
        <ChevronDown size={16} />
      </summary>
      {q.score !== null ? (
        <div className="q-points">
          {Object.entries(q.points).map(([label, n], j) => (
            <div key={label}>
              {label}
              <b>
                {n} / {[40, 20, 25, 15][j]}
              </b>
            </div>
          ))}
        </div>
      ) : (
        <small>至少需要兩件有主色的單品，並包含上衣、下身、外套或洋裝。</small>
      )}
      <b>{q.swatches.map(colorWord).join(" · ")}</b>
      <p>
        {q.color}
        {q.subtle && "明暗接近，試試淺色鞋或包。"}
        {q.pattern}
      </p>
      <p>{q.tip}</p>
      <small>
        依本機穿搭規則估算。
        {q.learned > 0
          ? "你的教材或回饋提高了這套的推薦順位。"
          : q.learned < 0
            ? "你的教材或回饋降低了這套的推薦順位。"
            : "喜好與體感另計入推薦排序。"}
      </small>
    </details>
  );
}

export function Evolution({ timeline, items, getIds }) {
  const [now, before] = evolution(timeline, items, getIds);
  const first = (p) => p.styles[0]?.[0];
  return (
    <section className="q-history">
      <h2>個人風格變化</h2>
      <small>
        依實際穿著日期比較兩個 30 天區間。沒有風格標籤時，依單品風格推估。
      </small>
      {now.count || before.count ? (
        <>
          {[now, before].map((p, i) => (
            <div key={i}>
              <strong>{i ? "前 30 天" : "近 30 天"}</strong> · {p.days} 天 ·{" "}
              {p.count} 套 · {p.pieces} 件不同單品
              {p.styles.slice(0, 3).map(([s, n]) => (
                <div className="q-line" key={s}>
                  <span>{s}</span>
                  <progress max={p.count} value={n} />
                  <span>{n} 套</span>
                </div>
              ))}
              <small>
                {p.colors
                  .slice(0, 3)
                  .map(([c, n]) => c + " " + n + " 次")
                  .join("　")}
              </small>
            </div>
          ))}
          <p>
            {!first(now) || !first(before)
              ? "兩個區間都有穿著紀錄和風格資料後，會顯示變化。"
              : first(now) === first(before)
                ? "兩個區間最常穿的都是「" + first(now) + "」。"
                : "最常穿的風格從「" +
                  first(before) +
                  "」轉為「" +
                  first(now) +
                  "」。"}
          </p>
        </>
      ) : (
        <p>在「今日」按下「今天穿這套」，就能開始累積穿搭紀錄。</p>
      )}
    </section>
  );
}
export function Recognition({ items, apply, edit }) {
  const [results, set] = useState({}),
    [busy, wait] = useState(false),
    [message, say] = useState("");
  const targets = items.filter(anonymous);
  const key = JSON.stringify(
    targets.map((i) => [i.id, i.name, i.category, i.subcategory]),
  );
  useEffect(() => {
    let cancelled = false;
    async function scan() {
      set({});
      say("");
      for (const item of targets) {
        if (cancelled) return;
        let sample;
        try {
          if (item.image && !item.subcategory)
            sample = await sampleItem(item.image);
        } catch {}
        if (cancelled) return;
        const result = suggestion(item, sample);
        set((prev) => ({ ...prev, [item.id]: result }));
      }
    }
    scan();
    return () => {
      cancelled = true;
    };
    // Restart when the set of unidentified items changes, not on every render.
  }, [key]);
  if (!targets.length) return null;
  const ready = targets.filter((i) => results[i.id]);
  async function accept(rows) {
    wait(true);
    try {
      await apply(rows.map((i) => ({ item: i, patch: results[i.id] })));
    } catch {
      say("儲存失敗，請重新同步後再試。");
    } finally {
      wait(false);
    }
  }
  return (
    <details className="q-scan">
      <summary>
        <ScanLine size={18} />
        未命名單品 · {targets.length} 件{" "}
        <small>
          {Object.keys(results).length < targets.length
            ? "本機辨識中"
            : "可套用 " + ready.length + " 件"}
        </small>
        <ChevronDown size={16} />
      </summary>
      <p>
        依照片與現有分類自動建議，確認後才更新名稱。無法判斷的單品可手動編輯。
      </p>
      {ready.length > 1 && (
        <button
          className="solid"
          disabled={busy}
          onClick={() =>
            window.confirm("套用 " + ready.length + " 筆命名建議？") &&
            accept(ready)
          }
        >
          套用全部建議
        </button>
      )}
      {targets.map((i) => (
        <div key={i.id}>
          {i.image ? <img src={i.image} alt="" /> : <ScanLine />}
          <span>
            {results[i.id]?.name ||
              (results[i.id] === undefined ? "分析中…" : "待確認")}
            <small>
              {[
                results[i.id]?.category || i.category,
                results[i.id]?.subcategory,
              ]
                .filter(Boolean)
                .join(" → ")}
            </small>
          </span>
          {results[i.id] && (
            <button disabled={busy} onClick={() => accept([i])}>
              套用
            </button>
          )}
          <button disabled={busy} onClick={() => edit(i)}>
            編輯
          </button>
        </div>
      ))}
      {message && <p role="alert">{message}</p>}
    </details>
  );
}
