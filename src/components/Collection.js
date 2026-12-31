import {darkGreen} from "../lib/naming";
import {TypePicker} from "./ItemFields";
import {categories as types,label,detailsOf,parent,searchText,inferType} from "../lib/types";
import {loadFullImage} from "../db";
import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  CircleCheck,
  Images,
  LayoutGrid,
  List,
  Palette,
  Plus,
  Rotate3d,
  Search,
  X,
} from "lucide-react";
import capsule from "../capsule.png";

export function Hanger({ size = 21 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M9.5 6a2.5 2.5 0 1 1 4 2L12 9v1.5l9.3 6a1.3 1.3 0 0 1-.7 2.4H3.4a1.3 1.3 0 0 1-.7-2.4L12 10.5" />
    </svg>
  );
}

const categories=["全部",...types,"內著","帽子","飾品","待分類"];
const examples = [
  ["奶油色針織衫", "上衣", "#e9dfc9"],
  ["麂皮飛行外套", "外套", "#503528"],
  ["藍色條紋襯衫", "上衣", "#a9c6ee"],
  ["炭灰西裝外套", "外套", "#474644"],
  ["雙排扣風衣", "外套", "#dbcbb8"],
  ["深藍寬管牛仔褲", "下著", "#202b42"],
  ["灰棕百褶裙", "下著", "#968377"],
  ["象牙白西裝褲", "下著", "#f3ebdc"],
  ["黑色傘裙", "下著", "#211e1c"],
  ["水洗直筒牛仔褲", "下著", "#95adc8"],
  ["復古休閒鞋", "鞋子", "#f8f5ef"],
  ["黑色長靴", "鞋子", "#191919"],
  ["焦糖肩背包", "包包", "#955736"],
  ["厚底樂福鞋", "鞋子", "#4b3025"],
  ["黑色手提包", "包包", "#191919"],
].map(([name, category, dominant], cell) => ({
  name,
  category,
  colors: { dominant },
  cell,
  id: "sample" + cell,
}));

const colors = {
  黑色: "#262322",
  灰色: "#999895",
  白色: "#fafafa",
  米色: "#e9dac3",
  棕色: "#89604b",
  紅色: "#b24447",
  粉色: "#e6a6ad",
  橘色: "#d78043",
  黃色: "#ebc14d",
  綠色: "#749472",
  藍色: "#6887b4",
  紫色: "#997bb0",
  未分類: "#d0cbc7",
};

function colorGroup(item) {
  const hex = item.colors?.dominant || "";
  if (Object.hasOwn(colors, hex)) return hex;
  if (!/^#[a-f0-9]{6}$/i.test(hex) || hex === "#888888") return "未分類";
  const [r, g, b] = hex
    .slice(1)
    .match(/../g)
    .map((n) => parseInt(n, 16));
  const high = Math.max(r, g, b),
    low = Math.min(r, g, b),
    diff = high - low;
  if (darkGreen(r,g,b)) return "綠色";
  if (high < 57 && diff < 20) return "黑色";
  if (diff < 15) return low > 220 ? "白色" : "灰色";
  const hue =
    (((high === r
      ? (g - b) / diff
      : high === g
        ? 2 + (b - r) / diff
        : 4 + (r - g) / diff) +
      6) %
      6) *
    60;
  if (hue < 55 && high > 190 && diff < 75) return "米色";
  if (hue < 47 && high < 180) return "棕色";
  if (hue < 15 || hue > 330) return low > 120 ? "粉色" : "紅色";
  return hue < 42
    ? "橘色"
    : hue < 70
      ? "黃色"
      : hue < 170
        ? "綠色"
        : hue < 255
          ? "藍色"
          : "紫色";
}

const sampleBounds = [
  [30, 23, 278, 297],
  [341, 19, 303, 295],
  [672, 10, 287, 309],
  [1000, 9, 277, 311],
  [1359, 3, 202, 319],
  [62, 332, 212, 333],
  [343, 386, 306, 208],
  [707, 330, 208, 337],
  [1008, 344, 257, 312],
  [1352, 331, 213, 334],
  [12, 740, 311, 189],
  [357, 668, 218, 301],
  [680, 671, 245, 295],
  [969, 738, 310, 201],
  [1310, 683, 292, 270],
];

function Product({ item }) {
  if (item.cell === undefined)
    return item.image ? (
      <img src={item.image} alt={item.name} loading="lazy" />
    ) : (
      <Hanger size={42} />
    );
  // The catalogue artwork has slightly different margins in each cell.
  const [x, y, w, h] = sampleBounds[item.cell];
  return (
    <svg
      viewBox={[x, y, w, h].join(" ")}
      preserveAspectRatio="none"
      aria-hidden="true"
      style={{
        aspectRatio: w / h,
        width: w >= h ? "100%" : "auto",
        height: w >= h ? "auto" : "100%",
      }}
    >
      <image href={capsule} width="1619" height="971" />
    </svg>
  );
}

function Hook({ bottom }) {
  return (
    <svg
      className="rack-hook"
      viewBox="0 0 120 56"
      fill="none"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path
        d="M54 9a6 6 0 1 1 9 5q-3 2-3 5v6"
        stroke="#766c60"
        strokeWidth="2.6"
      />
      <path
        d={bottom ? "M29 28H91" : "M20 44Q25 37 60 25Q95 37 100 44"}
        stroke="#b89675"
        strokeWidth="6"
      />
      <path
        d={bottom ? "M29 26H91" : "M20 42Q25 35 60 23Q95 35 100 42"}
        stroke="#e0c4a4"
        strokeWidth="2"
      />
      {bottom && <path d="M36 26v8m48-8v8" stroke="#6b6257" strokeWidth="5" />}
    </svg>
  );
}

function Rack({ items, renderProduct }) {
  const rows = [
    ["上衣", "洋裝", "外套", "內搭", "內著"],
    ["下著"],
    ["鞋子", "包包", "帽子", "配件", "飾品", "待分類"],
  ];
  return (
    <div className="rack">
      {rows.map((group, i) => {
        const row = items.filter((item) => group.includes(item.category));
        return (
          row.length > 0 && (
            <div
              className={
                "rail rail-" + i + (row.length > 5 ? " scrollable" : "")
              }
              key={i}
            >
              {row.map((item) => renderProduct(item, i))}
            </div>
          )
        );
      })}
    </div>
  );
}

function Detail({ item, onClose, actions, selected, openAdd }) {
  const dialog = useRef();
  const [full,setFull]=useState("");
  useEffect(()=>{
    if(item.cell!==undefined)return;
    let active=true;
    loadFullImage(item.id).then(url=>{if(active&&url)setFull(url);}).catch(()=>{});
    return ()=>{active=false;};
  },[item.id,item.cell]);
  useEffect(() => {
    dialog.current.showModal();
  }, []);
  function run(callback) {
    onClose();
    callback();
  }
  return (
    <dialog
      ref={dialog}
      className="item-sheet"
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      aria-label={item.name}
    >
      <div>
        <button className="circle close" aria-label="關閉" onClick={onClose}>
          <X />
        </button>
        <button
          className="sheet-image"
          disabled={item.cell !== undefined}
          onClick={() => run(() => actions.zoom(item.id, item.image))}
        >
          <Product item={full?{...item,image:full}:item} />
        </button>
        <h2>{item.name}</h2>{item.reconstruction&&<small>AI 合成 · {item.reconstruction}，遮擋處由模型推測</small>}
        <p>
          {[label(item.category)+(item.subcategory?" → "+item.subcategory:""), colorGroup(item), item.location || "示範單品"].join(
            " · ",
          )}
        </p>
        {item.cell===undefined && <p className="item-traits">{item.season}<br/>{detailsOf(item)}</p>}
        {item.cell !== undefined ? (
          <button className="solid" onClick={() => run(openAdd)}>
            新增我的單品
          </button>
        ) : (
          <div className="sheet-actions">
            <button className="solid anchor-start" onClick={()=>run(()=>actions.anchor(item))}>用這件幫我搭配</button>
            <button
              onClick={() => run(() => actions.toggle(item.id))}
            >
              {selected ? "取消選取" : "選取搭配"}
            </button>
            <button onClick={() => run(() => actions.edit(item))}>
              編輯與去背
            </button>
            <button onClick={() => run(() => actions.move(item.id))}>
              移到{item.location === "台北" ? "新竹" : "台北"}
            </button>
            {item.hasOriginalPhoto && (
              <button
                onClick={() =>
                  run(() => actions.zoom(item.id + ":original", item.image))
                }
              >
                查看原圖
              </button>
            )}
            <button onClick={() => run(() => actions.remove(item.id))}>
              刪除單品
            </button>
          </div>
        )}
      </div>
    </dialog>
  );
}

export function Collection({
  recognition,
  pickForSpin,
  items,
  empty,
  location,
  category,
  setCategory,
  query,
  setQuery,
  actions,
  selected,
  children,
}) {
  const [mode, setMode] = useState("衣架");
  const [filter, setFilter] = useState("");
  const [sub,setSub]=useState("");
  useEffect(()=>{if(category==="全部")setSub("");},[category]);
  const [palette, setPalette] = useState(false);
  const [search, setSearch] = useState(false);
  const [multi, setMulti] = useState(false);
  const [detail, setDetail] = useState(null);
  useEffect(() => {
    setFilter("");
    setSub("");
    setMulti(!!pickForSpin);
  }, [empty,pickForSpin]);
  const source = (empty ? examples : items).map(item=>item.subcategory || item.typeCleared ? item :
    {...item,subcategory:inferType(item.name,item.category)?.subcategory});
  const visible = source.filter((item) => {
    const group = item.category === "內搭" ? "內著" : item.category;
    return (
      (category === "全部" || category === group || parent(group)===category) && (!sub || sub===item.subcategory) &&
      (!filter || colorGroup(item) === filter) &&
      [
        item.name,item.subcategory,item.season,detailsOf(item),label(group),
        group,
        item.style,
        item.material,
        item.location,
        colorGroup(item),
      ].some((value) =>
        searchText(value).includes(searchText(query)),
      )
    );
  });

  function product(item, rail) {
    const checked = selected.includes(item.id);
    return (
      <button
        key={item.id}
        className="product"
        aria-label={item.name}
        title={item.name}
        onClick={() =>
          multi && !empty ? actions.toggle(item.id) : setDetail(item)
        }
        aria-pressed={checked}
      >
        {rail < 2 && <Hook bottom={rail === 1} />}
        <span className="garment" data-sample={item.cell}>
          <Product item={item} />
        </span>
        {(multi || checked) && !empty && (
          <span className="tick">{checked && <Check size={16} />}</span>
        )}
        {mode === "清單" && (
          <span className="caption">
            <b>{item.name}</b>
            <small>
              {item.subcategory||label(item.category)} · {item.location || colorGroup(item)}
            </small>
          </span>
        )}
      </button>
    );
  }
  return (
    <main className="collection">
      <header className="page-heading">
        <div>
          <h1>我的衣櫥</h1>
          <p>
            {empty
              ? "示範衣櫥 · 15 件單品"
              : (location === "全部" ? "已收藏" : location) +
                " " +
                items.length +
                " 件單品"}
          </p>
        </div>
        <div className="action-row">
          <button className="pill cut-entry" onClick={actions.cutout}>智慧摳圖</button>
          <button className="pill" onClick={actions.spin}>
            <Rotate3d size={20} />
            360°<span className="wide">數位分身</span>
          </button>
          <button className="solid" aria-label="新增單品" onClick={actions.add}>
            <Plus size={22} />
            <span className="wide">新增單品</span>
          </button>
        </div>
      </header>
      {recognition}
      <div className="toolbar">
        <div className="switch">
          {[
            ["衣架", Hanger],
            ["平鋪", LayoutGrid],
            ["清單", List],
          ].map(([name, Icon]) => (
            <button
              key={name}
              aria-pressed={mode === name}
              onClick={() => setMode(name)}
            >
              <Icon size={18} />
              {name}
            </button>
          ))}
        </div>
        <div className="action-row">
          <button
            className="circle"
            aria-label="搜尋"
            title="搜尋"
            onClick={() => {
              setSearch(!search);
              setQuery("");
            }}
            aria-pressed={search}
          >
            <Search />
          </button>
          <button
            className="circle"
            aria-label="批量匯入"
            title="批量匯入"
            onClick={actions.batch}
          >
            <Images />
          </button>
          {!empty && (
            <button
              className="circle"
              aria-label="多選"
              title="多選"
              onClick={() => setMulti(!multi)}
              aria-pressed={multi}
            >
              <CircleCheck />
            </button>
          )}
        </div>
      </div>
      {(search || query) && (
        <input
          className="find"
          type="search"
          autoFocus
          placeholder="搜尋名稱、風格或材質"
          aria-label="搜尋單品"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      )}
      <div className="filters">
        <button
          aria-expanded={palette}
          aria-pressed={!!filter}
          onClick={() => setPalette(!palette)}
        >
          <Palette size={17} />
          {filter || "顏色"}
          <ChevronDown size={14} />
        </button>
        <TypePicker filter value={{subcategory:sub}} onChange={({category,subcategory})=>{setCategory(category);setSub(subcategory);}}/>
        {categories.map((c) => (
          <button
            key={c}
            aria-pressed={category === c}
            onClick={() => {setSub("");setCategory(c);}}
          >
            {label(c)}
          </button>
        ))}
      </div>
      {palette && (
        <div className="swatches">
          {["", ...new Set(source.map(colorGroup))].map((c) => (
            <button
              key={c}
              aria-pressed={c === filter}
              onClick={() => {
                setFilter(c);
                setPalette(false);
              }}
            >
              {c && <i style={{ background: colors[c] }} />}
              {c || "全部顏色"}
            </button>
          ))}
        </div>
      )}
      {children}
      {visible.length === 0 ? (
        <div className="empty-view">
          找不到符合條件的單品
          <button
            onClick={() => {
              setQuery("");
              setCategory("全部");
              setSub("");
              setFilter("");
              actions.resetCity();
            }}
          >
            清除篩選
          </button>
        </div>
      ) : mode === "衣架" ? (
        <Rack items={visible} renderProduct={product} />
      ) : (
        <div className={"products " + (mode === "清單" ? "catalog" : "flat")}>
          {visible.map((item) => product(item))}
        </div>
      )}
      {detail && (
        <Detail
          item={detail}
          onClose={() => setDetail(null)}
          actions={actions}
          openAdd={actions.add}
          selected={selected.includes(detail.id)}
        />
      )}
    </main>
  );
}

export function Statistics({ items, timeline, getIds }) {
  const [monthly, setMonthly] = useState(false);
  const today = new Date();
  const byId = new Map(items.map((item) => [item.id, item]));
  const worn = timeline
    .filter(
      (t) =>
        t.woreAt &&
        new Date(t.woreAt).getMonth() === today.getMonth() &&
        new Date(t.woreAt).getFullYear() === today.getFullYear(),
    )
    .flatMap((t) =>
      getIds(t.outfit)
        .map((id) => byId.get(id))
        .filter(Boolean),
    );
  const source = monthly ? worn : items;
  const counts = {};
  source.forEach((item) => {
    const name = colorGroup(item);
    counts[name] = (counts[name] || 0) + 1;
  });
  const groups = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  const percentage = (n) => Math.round((n / source.length) * 100) + "%";
  return (
    <main className="stats-page">
      <header className="page-heading">
        <h1>色彩統計</h1>
        <div className="switch">
          {["衣櫥", "本月穿搭"].map((label, i) => (
            <button
              key={label}
              aria-pressed={monthly === !!i}
              onClick={() => setMonthly(!!i)}
            >
              {label}
            </button>
          ))}
        </div>
      </header>
      {groups.length ? (
        <div className="stat-layout">
          <section>
            <h3>{monthly ? "本月最常穿" : "衣櫥主色"}</h3>
            <div className="swatch-row">
              <i style={{ background: colors[groups[0][0]] }} />
              <strong>{groups[0][0]}</strong>
              <b>{percentage(groups[0][1])}</b>
            </div>
            <div className="distribution">
              {groups.map(([name, n]) => (
                <span
                  key={name}
                  style={{ flex: n, background: colors[name] }}
                />
              ))}
            </div>
          </section>
          <section>
            {groups.map(([name, n]) => (
              <div className="swatch-row" key={name}>
                <i style={{ background: colors[name] }} />
                <div>
                  <strong>{name}</strong>
                  <p>
                    {n}
                    {monthly ? " 次" : " 件"}
                  </p>
                  <div className="bar">
                    <div
                      style={{ width: percentage(n), background: colors[name] }}
                    />
                  </div>
                </div>
                <b>{percentage(n)}</b>
              </div>
            ))}
          </section>
        </div>
      ) : (
        <div className="empty-view">
          {monthly
            ? "在穿搭誌按「今天穿這套」，就能累計本月穿搭色彩。"
            : "加入第一件衣物後，就能查看衣櫥色彩。"}
        </div>
      )}
    </main>
  );
}

export function OutfitCollage({ items, onZoom }) {
  return (
    <div className="lookbook">
      {items.map((item) =>
        onZoom ? (
          <button key={item.id} onClick={() => onZoom(item.id, item.image)}>
            <Product item={item} />
          </button>
        ) : (
          <span key={item.id}>
            <Product item={item} />
          </span>
        ),
      )}
    </div>
  );
}

export function SampleLooks() {
  return (
    <div className="sample-looks" aria-label="示範穿搭">
      {[
        [0, 6, 11, 14],
        [2, 7, 13, 12],
        [1, 9, 10, 14],
      ].map((look) => (
        <OutfitCollage
          key={look[0]}
          items={look.map((index) => examples[index])}
        />
      ))}
    </div>
  );
}
