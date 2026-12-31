import { deviceKey } from "../lib/device";
import React, { useEffect, useState, useMemo } from "react";
import {
  Heart,
  RefreshCw,
  Shirt,
  CalendarCheck,
  ArrowLeftRight,
  Sun,
  ChevronRight,
} from "lucide-react";
import { Feedback } from "../stylist/Academy";
import { recommend } from "../stylist/today";
import {
  itemLabel,
  missingLayers,
  thermalFit,
  temperature,
} from "../lib/warmth";
import "./daily.css";

const day = (offset = 0) =>
  new Date(Date.now() + 28800000 + 86400000 * offset)
    .toISOString()
    .slice(0, 10);
const keyOf = (ids) => JSON.stringify([...ids].sort());
function Card({
  look,
  number,
  closet,
  pool,
  weather,
  save,
  tryOn,
  feedback,
  saved,
  worn,
}) {
  const [ids, edit] = useState(look.ids),
    [slot, swap] = useState(-1);
  const rows = ids.map((id) => closet.find((i) => i.id === id));
  const items = rows.filter(Boolean),
    missing = items.length !== ids.length;
  const options = pool.filter(
    (i) => !ids.includes(i.id) && i.category === rows[slot]?.category,
  );
  const key = keyOf(ids),
    changed = key !== keyOf(look.ids);
  const layers = missingLayers(items, weather);
  const unsuitable = items.filter((i) => thermalFit(i, weather) !== "ok");
  return (
    <article className="daily-card">
      <header>
        <i>{String(number).padStart(2, "0")}</i>
        <h2>{look.title}</h2>
        <button
          aria-label={saved.has(key) ? "已收藏" : "收藏穿搭"}
          className="circle"
          disabled={missing || saved.has(key)}
          onClick={() => save(items, look.title, false)}
        >
          <Heart size={20} fill={saved.has(key) ? "currentColor" : "none"} />
        </button>
      </header>
      <div className={"daily-layout count" + ids.length}>
        {rows.map((i, n) => (
          <button
            key={ids[n]}
            disabled={!i}
            aria-pressed={slot === n}
            aria-label={i ? "更換" + itemLabel(i) : "單品不在本機"}
            onClick={() => swap(slot === n ? -1 : n)}
          >
            {i?.image ? <img src={i.image} alt={itemLabel(i)} /> : <Shirt />}
            <span>{i ? itemLabel(i) : "本機缺少單品"}</span>
          </button>
        ))}
      </div>
      <button
        className="daily-swap"
        onClick={() => swap(slot < 0 ? rows.findIndex(Boolean) : -1)}
      >
        <ArrowLeftRight size={15} />
        {slot < 0 ? "點選單品更換" : "關閉更換"}
      </button>
      {slot >= 0 && (
        <div className="daily-options">
          {!options.length && <small>這個地點沒有其他同類單品。</small>}
          {options.map((i) => (
            <button
              key={i.id}
              onClick={() => {
                edit(ids.map((id, n) => (slot === n ? i.id : id)));
                swap(-1);
              }}
            >
              {i.image && <img alt="" src={i.image} />}
              {itemLabel(i)}
            </button>
          ))}
        </div>
      )}
      {changed ? (
        <button
          onClick={() => {
            edit(look.ids);
            swap(-1);
          }}
        >
          已調整搭配 · 還原推薦
        </button>
      ) : (
        <p>{look.reason}</p>
      )}
      {missing && <small>請用存有衣櫥的瀏覽器開啟，或同步缺少的單品。</small>}
      {items.some((i) => !pool.includes(i)) && (
        <small>部分單品在其他地點。</small>
      )}
      {layers.length > 0 ? (
        <small>目前體感建議補上{layers.join("、")}。</small>
      ) : (
        unsuitable.length > 0 && (
          <small>請確認保暖度 · {unsuitable.map(itemLabel).join("、")}</small>
        )
      )}
      <div className="daily-actions">
        <button
          className="solid"
          disabled={missing}
          onClick={() => tryOn(items)}
        >
          <Shirt size={18} />
          虛擬試穿
        </button>
        <button
          disabled={missing || worn.has(key)}
          onClick={() => save(items, look.title, true)}
        >
          <CalendarCheck size={18} />
          {worn.has(key) ? "今日已記錄" : "今天穿這套"}
        </button>
      </div>
      {!missing && (
        <Feedback key={key} {...feedback} items={items} weather={weather} />
      )}
    </article>
  );
}
export default function Daily({
  closet,
  pool,
  weather,
  prefs,
  profile,
  open,
  savedIds,
  wornIds,
  ...actions
}) {
  const [date, setDate] = useState(day()),
    [days, setDays] = useState([]),
    [status, say] = useState("");
  useEffect(() => {
    let serial = 0;
    async function load() {
      const current = ++serial;
      setDate(day());
      const token =
        deviceKey ||
        localStorage.wg_daily_reader ||
        sessionStorage.wg_owner_session;
      if (!token) {
        say("在設定開啟每日推薦，接收 Muse 的穿搭。");
        return;
      }
      say("正在取得推薦…");
      try {
        const res = await fetch("/api/wardrobe?daily=1", {
          headers: { Authorization: "Bearer " + token },
          cache: "no-store",
          redirect: "error",
        });
        if (current !== serial) return;
        if (!res.ok) {
          setDays([]);
          say("請到設定重新開啟每日推薦。");
          return;
        }
        const body = await res.json();
        if (current !== serial) return;
        setDays(body.daily || []);
        say(
          body.enabled ? "今天尚未收到 Muse 推薦。" : "請在設定開啟每日推薦。",
        );
      } catch {
        if (current === serial) say("連線失敗，請稍後重新整理。");
      }
    }
    const refresh = () => {
      if (!document.hidden) load();
    };
    load();
    const timer = setInterval(refresh, 180000);
    window.addEventListener("daily-refresh", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      serial++;
      clearInterval(timer);
      window.removeEventListener("daily-refresh", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  const remote = days.find((d) => d.date === date);
  const looks = useMemo(() => {
    if (remote) return remote.looks;
    const list = [];
    for (let turn = 0; turn < 3; turn++) {
      const style = ["極簡", "休閒", "街頭"][turn];
      const look = recommend(pool, {
        weather,
        profile,
        prefs,
        occasion: "日常",
        style,
        day: Number(date.slice(-2)),
        turn,
      });
      const ids = look.items.map((i) => i.id);
      if (look.complete && !list.some((l) => keyOf(l.ids) === keyOf(ids)))
        list.push({ ids, title: "日常" + style, reason: look.tip });
    }
    return list;
  }, [date, pool, weather, prefs, profile, remote]);
  const t = temperature(weather);
  return (
    <div className="daily">
      <div className="daily-heading">
        <div>
          <small>
            {date.replaceAll("-", " / ")}　·　{remote ? "MUSE" : "本機造型師"}
          </small>
          <h1>今日穿搭</h1>
        </div>
        <button
          aria-label="重新整理推薦"
          className="circle"
          onClick={() => window.dispatchEvent(new Event("daily-refresh"))}
        >
          <RefreshCw size={18} />
        </button>
      </div>
      <div className="daily-info">
        <Sun size={17} />
        {Number.isFinite(t) ? "體感 " + Math.round(t) + "°C" : "氣溫未取得"}
        　·　{looks.length} 套搭配
      </div>
      {!remote && (
        <button className="daily-notice" onClick={() => open("settings")}>
          {status}
          <ChevronRight size={16} />
        </button>
      )}
      {remote && status.startsWith("連線") && <p>{status}</p>}
      <div className="daily-grid">
        {looks.map((look, i) => (
          <Card
            key={date + keyOf(look.ids)}
            look={look}
            number={i + 1}
            closet={closet}
            pool={pool}
            weather={weather}
            {...actions}
            saved={new Set(savedIds.map(keyOf))}
            worn={new Set(wornIds.map(keyOf))}
          />
        ))}
      </div>
      {!looks.length && (
        <div className="daily-empty">
          <Shirt size={36} />
          <h2>先準備今天的單品</h2>
          <p>
            {pool.length
              ? "目前地點缺少適合天氣的完整搭配。"
              : "請在原本使用的瀏覽器開啟衣櫥或新增衣物。"}
          </p>
          <button className="solid" onClick={() => open("closet")}>
            前往衣櫥
          </button>
        </div>
      )}
    </div>
  );
}
