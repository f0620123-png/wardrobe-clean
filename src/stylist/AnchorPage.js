import React, { useMemo } from "react";
import { Lock, Unlock, RefreshCw, Heart } from "lucide-react";
import { anchored, explain, signature } from "./anchored";
import { temperature, itemLabel, thermalFit, isHot } from "../lib/warmth";
import { OutfitCollage } from "../components/Collection";
import "./anchor.css";

export default function AnchorPage({
  session,
  update,
  pool,
  closet,
  ctx,
  mode,
  changeMode,
  changeStyle,
  changeOccasion,
  zoom,
  save,
  preview,
  close,
  back,
}) {
  const { locked, turn = 0, choice, context } = session;
  const { weather, style, occasion, profile, prefs, recent } = ctx;
  const t = temperature(weather);
  const key = JSON.stringify([
    mode,
    weather,
    style,
    occasion,
    pool.map((i) => i.id),
  ]);
  const { looks, options, message } = useMemo(
    () =>
      anchored(pool, locked, {
        weather,
        style,
        occasion,
        profile,
        prefs,
        recent,
      }),
    [pool, locked, weather, style, occasion, profile, prefs, recent],
  );
  const ids = choice && context === key ? choice : [];
  const desired = ids.map((id) => pool.find((i) => i.id === id));
  const manual =
    !message &&
    desired.length &&
    desired.every((i) => i && thermalFit(i, weather) === "ok") &&
    locked.every((id) => ids.includes(id));
  const active = manual
    ? desired
    : looks.length
      ? looks[Math.max(0, turn) % looks.length]
      : null;
  const pins = locked.map(
    (id) => closet.find((i) => i.id === id) || { id, name: "已移除單品" },
  );
  const reset = () => update({ locked });
  function toggle(item) {
    const remove = locked.includes(item.id);
    const next = remove
      ? locked.filter((id) => id !== item.id)
      : [...locked, item.id];
    const keep = active && active.includes(item);
    update({
      locked: next,
      choice: keep ? active.map((i) => i.id) : null,
      context: key,
    });
  }
  const alternatives = looks.filter(
    (row) => !active || signature(row) !== signature(active),
  );
  const shown = looks.slice(0, 3);
  const index = active
    ? looks.findIndex((row) => signature(row) === signature(active))
    : -1;
  const current = index >= 0 ? index % 3 : 0;
  if (active && (index < 0 || index >= 3)) shown[current] = active;
  const saved = active && session.saved === signature(active);
  function select(row) {
    update({
      ...session,
      choice: row.map((i) => i.id),
      context: key,
      turn: looks.indexOf(row),
    });
  }
  return (
    <main className="anchor">
      <header>
        <button onClick={back}>‹ 衣櫥</button>
        <h1>指定單品搭配</h1>
        <button onClick={close}>一般推薦</button>
      </header>
      <section className="anchor-settings">
        <div className="anchor-day">
          {["今天", "明天"].map((day, n) => (
            <button
              key={day}
              aria-pressed={mode === (n ? "next" : "now")}
              onClick={() => {
                reset();
                changeMode(n ? "next" : "now");
              }}
            >
              {day}
            </button>
          ))}
          <strong>
            {Number.isFinite(t)
              ? (weather.feelsLikeC != null ? "體感 " : "氣溫 ") + t + "°C"
              : "暫無氣溫"}
          </strong>
        </div>
        <div className="anchor-fields">
          <select
            aria-label="指定搭配場合"
            value={occasion}
            onChange={(e) => {
              reset();
              changeOccasion(e.target.value);
            }}
          >
            {["日常", "上班", "約會", "聚會", "戶外", "正式"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
          <select
            aria-label="指定搭配風格"
            value={style}
            onChange={(e) => {
              reset();
              changeStyle(e.target.value);
            }}
          >
            {["極簡", "街頭", "復古", "山系", "商務", "隨機"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </div>
        <div className="anchor-pins">
          {pins.map((i) => (
            <button
              key={i.id}
              onClick={() => toggle(i)}
              aria-label={"解鎖 " + itemLabel(i)}
            >
              <Lock size={14} />
              {itemLabel(i)} ×
            </button>
          ))}
        </div>
        <select
          aria-label="再鎖定單品"
          value=""
          onChange={(e) =>
            toggle(pool.find((i) => String(i.id) === e.target.value))
          }
        >
          <option value="" disabled>
            {locked.length ? "＋ 再鎖定一件" : "＋ 選擇要鎖定的單品"}
          </option>
          {pool
            .filter((i) => !locked.includes(i.id) && i.category !== "待分類")
            .map((i) => (
              <option key={i.id} value={i.id}>
                {i.category} · {itemLabel(i)}
              </option>
            ))}
        </select>
      </section>
      {message ? (
        <p role="alert" className="anchor-warning">
          {message}
        </p>
      ) : (
        active && (
          <>
            <section className="anchor-results">
              <div className="anchor-variants">
                {shown.map((row, n) => (
                  <button
                    key={signature(row)}
                    aria-pressed={n === current}
                    onClick={() => select(row)}
                  >
                    方案 {n + 1}
                  </button>
                ))}
                <button
                  disabled={!alternatives.length}
                  onClick={() =>
                    select(
                      index < 0 ? looks[0] : looks[(index + 1) % looks.length],
                    )
                  }
                >
                  <RefreshCw size={15} />
                  換一套
                </button>
              </div>
              {looks.length < 3 && (
                <small>
                  依目前條件可搭出 {looks.length} 套。解鎖單品可增加選擇。
                </small>
              )}
              {!Number.isFinite(t) && <p>尚無天氣資料，這些組合未檢查氣溫。</p>}
              {isHot(weather) && active.some((i) => i.category === "外套") && (
                <p>薄外套適合冷氣房備用。</p>
              )}
              <OutfitCollage items={active} onZoom={zoom} />
              <div className="anchor-actions">
                <button className="solid" onClick={() => preview(active)}>
                  虛擬模特試穿
                </button>
                <button
                  disabled={saved}
                  onClick={() => {
                    if (save(active))
                      update({ ...session, saved: signature(active) });
                  }}
                >
                  <Heart size={16} fill={saved ? "currentColor" : "none"} />
                  {saved ? "已收藏" : "收藏這套"}
                </button>
              </div>
            </section>
            <section className="anchor-pieces">
              <h2>調整單品</h2>
              <p>鎖定後，換一套也會保留。選擇替換單品只會變更該件。</p>
              {active.map((i) => {
                const pinned = locked.includes(i.id);
                const swaps = options.filter(
                  (j) => j.category === i.category && !active.includes(j),
                );
                return (
                  <div className="anchor-piece" key={i.id}>
                    <img src={i.image} alt={itemLabel(i)} />
                    <div>
                      <strong>{itemLabel(i)}</strong>
                      {!pinned && swaps.length > 0 ? (
                        <select
                          aria-label={"替換 " + itemLabel(i)}
                          value=""
                          onChange={(e) =>
                            select(
                              active.map((a) =>
                                a === i
                                  ? swaps.find(
                                      (j) => String(j.id) === e.target.value,
                                    )
                                  : a,
                              ),
                            )
                          }
                        >
                          <option value="" disabled>
                            只換這件
                          </option>
                          {swaps.map((j) => (
                            <option value={j.id} key={j.id}>
                              {itemLabel(j)}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <small>
                          {pinned ? "已鎖定" : "目前沒有其他適合的同類單品"}
                        </small>
                      )}
                    </div>
                    <button
                      aria-label={
                        (pinned ? "解除鎖定 " : "鎖定 ") + itemLabel(i)
                      }
                      aria-pressed={pinned}
                      onClick={() => toggle(i)}
                    >
                      {pinned ? <Lock size={18} /> : <Unlock size={18} />}
                    </button>
                  </div>
                );
              })}
              <h2>為什麼這樣搭？</h2>
              {explain(active, ctx).text.map((t) => (
                <p key={t}>{t}</p>
              ))}
            </section>
          </>
        )
      )}
    </main>
  );
}
