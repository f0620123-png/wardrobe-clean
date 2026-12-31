import { SavedLook } from "./TryOn";
import React, { useState } from "react";
import {
  Sun,
  BookHeart,
  BookOpen,
  ChartNoAxesColumn,
  ChevronDown,
  CloudSun,
  Layers,
  Settings,
  Shirt,
  Sparkles,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { Hanger } from "./Collection";

const links = [
  ["today", "今日", Sun],
  ["closet", "衣櫥", Shirt],
  ["mix", "搭配", Layers],
  ["stylist", "造型師", Sparkles],
  ["academy", "學習", BookOpen],
  ["hub", "穿搭誌", BookHeart],
  ["stats", "統計", ChartNoAxesColumn],
];

export function Navigation({ tab, go, disabled, city, temperature, children }) {
  const [expanded, setExpanded] = useState(false);
  function navigate(next) {
    setExpanded(false);
    go(next);
  }
  return (
    <header className="mast">
      <div className="mast-inner">
        <button
          className="wordmark"
          onClick={() => navigate("closet")}
          disabled={disabled}
        >
          <Hanger size={32} />
          <span>
            Wardrobe <em>Genie</em>
          </span>
        </button>
        <nav aria-label="主要導覽">
          {links.map(([id, text, Icon]) => (
            <button
              key={id}
              disabled={disabled}
              aria-current={tab === id ? "page" : undefined}
              onClick={() => navigate(id)}
            >
              <Icon size={20} />
              {text}
            </button>
          ))}
        </nav>
        <div className="action-row">
          <button
            className="weather-toggle"
            aria-label="地點與天氣"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            <CloudSun size={20} />
            {city}
            {temperature != null && " " + temperature + "°"}
            <ChevronDown size={14} />
          </button>
          <button
            className="circle settings"
            aria-label="設定"
            title="設定"
            disabled={disabled}
            onClick={() => navigate("settings")}
            aria-current={tab === "settings" ? "page" : undefined}
          >
            <Settings />
          </button>
        </div>
        {expanded && (
          <>
            <div className="dismiss" onClick={() => setExpanded(false)} />
            <div
              className="weather-menu"
              onKeyDown={(e) => {
                if (e.key === "Escape") setExpanded(false);
              }}
            >
              {children}
            </div>
          </>
        )}
      </div>
    </header>
  );
}

const stamp = (day) => day.toDateString();
export function Week({ entries, itemsFor, render }) {
  const [day, setDay] = useState(
    () => new Date(entries[0]?.createdAt || Date.now()),
  );
  const [all, setAll] = useState(false);
  function offset(delta) {
    const next = new Date(day);
    next.setDate(next.getDate() + delta);
    return next;
  }
  const week = Array.from({ length: 7 }, (_, i) =>
    offset(i - ((day.getDay() + 6) % 7)),
  );
  const forDay = (date) =>
    entries.filter((t) => stamp(new Date(t.createdAt)) === stamp(date));
  const visible = all ? entries : forDay(day);
  return (
    <>
      <div className="week">
        <header>
          <button
            aria-label="上一週"
            onClick={() => {
              setAll(false);
              setDay(offset(-7));
            }}
          >
            <ChevronLeft size={18} />
          </button>
          <b>
            {day.getFullYear()} 年 {day.getMonth() + 1} 月
          </b>
          <button
            aria-label="下一週"
            onClick={() => {
              setAll(false);
              setDay(offset(7));
            }}
          >
            <ChevronRight size={18} />
          </button>
          <button
            aria-pressed={all}
            onClick={() => {
              if (all) setDay(new Date());
              setAll(!all);
            }}
          >
            {all ? "回到本週" : "全部紀錄"}
          </button>
        </header>
        <div>
          {week.map((d, i) => {
            const entry = forDay(d)[0];
            const pic = entry && itemsFor(entry.outfit)[0]?.image;
            return (
              <button
                key={stamp(d)}
                aria-pressed={!all && stamp(day) === stamp(d)}
                onClick={() => {
                  setDay(d);
                  setAll(false);
                }}
              >
                <small>{"一二三四五六日"[i]}</small>
                {d.getDate()}
                {entry?.lookId ? (
                  <SavedLook small id={entry.lookId} />
                ) : (
                  pic && <img src={pic} alt="穿搭紀錄" />
                )}
              </button>
            );
          })}
        </div>
      </div>
      {visible.length ? (
        visible.map(render)
      ) : (
        <div className="empty-view">這天還沒有穿搭紀錄</div>
      )}
    </>
  );
}
