import React, { useState, useRef, useId } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Search, Check } from "lucide-react";
import {
  groups,
  categories,
  legacy,
  label,
  searchText,
  thicknessLabels,
  seasons,
  detailsOf,
} from "../lib/types";

export function TypePicker({ value, onChange, filter = false }) {
  const dialog = useRef(null);
  const list = useRef(null);
  const [open, setOpen] = useState(false);
  const [group, setGroup] = useState("全部");
  const [query, setQuery] = useState("");
  const entries = !open
    ? []
    : categories
        .filter((c) => group === "全部" || c === group)
        .map((c) => [
          c,
          groups[c].filter((type) =>
            searchText(label(c) + type).includes(searchText(query)),
          ),
        ])
        .filter(([, types]) => types.length);
  function select(category, subcategory) {
    dialog.current.close();
    onChange({ category, subcategory });
  }
  const chosen = value.subcategory;
  return (
    <>
      <button
        type="button"
        className={filter ? "type-filter" : "type-row"}
        aria-haspopup="dialog"
        onClick={() => {
          setOpen(true);
          setGroup("全部");
          setQuery("");
          dialog.current.showModal();
          list.current.scrollTop = 0;
        }}
      >
        {filter ? (
          chosen || "單品類型"
        ) : (
          <>
            <span>單品類型</span>
            <span>
              {chosen ? label(value.category) + " → " + chosen : "選擇類型"}
            </span>
          </>
        )}
        <ChevronRight size={16} />
      </button>
      {createPortal(
        <dialog
          ref={dialog}
          aria-label="單品類型"
          onClose={() => setOpen(false)}
          className="type-sheet"
          onClick={(e) => e.stopPropagation()}
        >
          <header>
            <button
              type="button"
              aria-label="返回"
              onClick={() => dialog.current.close()}
            >
              <ChevronLeft />
            </button>
            <strong>單品類型</strong>
            <button
              type="button"
              onClick={() => select(filter ? "全部" : value.category, "")}
            >
              清除
            </button>
          </header>
          <label>
            <Search size={18} />
            <input
              type="search"
              aria-label="搜尋類型"
              placeholder="搜尋類型"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setGroup("全部");
                list.current.scrollTop = 0;
              }}
            />
          </label>
          <nav aria-label="類型分類">
            {["全部", ...categories].map((c) => (
              <button
                type="button"
                key={c}
                aria-pressed={group === c}
                onClick={() => {
                  setGroup(c);
                  list.current.scrollTop = 0;
                }}
              >
                {label(c)}
              </button>
            ))}
          </nav>
          <div className="type-options" ref={list}>
            {!entries.length && <p>找不到符合的類型，請試試其他關鍵字。</p>}
            {entries.map(([c, types]) => (
              <section key={c}>
                <h3>{label(c)}</h3>
                <div>
                  {types.map((type) => (
                    <button
                      type="button"
                      aria-pressed={chosen === type}
                      key={type}
                      onClick={() => select(c, type)}
                    >
                      {chosen === type && <Check size={14} />}
                      {type}
                    </button>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </dialog>,
        document.body,
      )}
    </>
  );
}

export default function ItemFields({ value, change }) {
  const styleId = useId();
  const selected = seasons.filter(
    (s) => value.season === "四季" || value.season?.includes(s[0]),
  );
  function choose(patch) {
    const sleeved = ["上衣", "洋裝", "外套", "內著", "內搭"].includes(
      patch.category,
    );
    const sleeve =
      patch.subcategory === "短袖" ? "短袖" : patch.subcategory === "長袖T恤" ? "長袖" : sleeved ? value.sleeve : "";
    change({ ...patch, manualCategory:true, typeCleared: !patch.subcategory, warmth: "", sleeve });
  }
  function toggle(s) {
    const next =
      selected.length === 4
        ? [s]
        : seasons.filter((x) =>
            x === s ? !selected.includes(x) : selected.includes(x),
          );
    change({
      season: next.length === 0 || next.length === 4 ? "四季" : next.join("、"),
    });
  }
  const fields = [
    [
      "風格",
      "style",
      [
        "休閒",
        "極簡",
        "街頭",
        "復古",
        "山系",
        "商務",
        "正式",
        "運動",
        "學院風",
      ],
    ],
    ["版型", "fit", ["一般", "合身", "寬鬆", "修身", "緊身", "寬大"]],
    ["袖長", "sleeve", ["", "無袖", "短袖", "五分袖", "七分袖", "長袖"]],
    ["厚薄", "thickness", thicknessLabels.slice(1)],
  ];
  return (
    <div className="item-fields">
      <label className="type-row">
        分類
        <select
          aria-label="單品分類"
          value={value.category}
          onChange={(e) =>
            choose({ category: e.target.value, subcategory: "" })
          }
        >
          {[...categories, ...legacy].map((c) => (
            <option key={c} value={c}>
              {label(c)}
            </option>
          ))}
        </select>
      </label>
      <TypePicker value={value} onChange={choose} />
      <details>
        <summary>
          季節<span>{value.season || "四季"}</span>
        </summary>
        <div className="season-pills">
          {["四季", ...seasons].map((s) => (
            <button
              type="button"
              key={s}
              aria-pressed={
                selected.length === 4 ? s === "四季" : selected.includes(s)
              }
              onClick={() => (s === "四季" ? change({ season: s }) : toggle(s))}
            >
              {s}
            </button>
          ))}
        </div>
      </details>
      <details>
        <summary>
          更多細節<span>{detailsOf(value) || "設定細節"}</span>
        </summary>
        <div className="traits">
          {fields.map(([title, key, options]) => {
            const current =
              key === "thickness"
                ? thicknessLabels[value[key] || 3]
                : value[key] || "";
            if (key === "style")
              return (
                <label key={key}>
                  風格
                  <input
                    aria-label="風格"
                    list={styleId}
                    value={current}
                    onChange={(e) => change({ style: e.target.value })}
                  />
                  <datalist id={styleId}>
                    {options.map((o) => (
                      <option key={o} value={o} />
                    ))}
                  </datalist>
                </label>
              );
            if (
              key === "sleeve" &&
              !["上衣", "外套", "洋裝", "內著", "內搭"].includes(value.category)
            )
              return null;
            return (
              <label key={key}>
                {title}
                <select
                  aria-label={title}
                  value={current}
                  onChange={(e) =>
                    change({
                      [key]:
                        key === "thickness"
                          ? thicknessLabels.indexOf(e.target.value)
                          : e.target.value,
                      ...(["thickness", "sleeve"].includes(key)
                        ? { warmth: "" }
                        : {}),
                    })
                  }
                >
                  {[...new Set([...options, current])].map((o) => (
                    <option key={o} value={o}>
                      {o || "未指定"}
                    </option>
                  ))}
                </select>
              </label>
            );
          })}
        </div>
      </details>
    </div>
  );
}
