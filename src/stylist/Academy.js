import React, { useState } from "react";
import {
  ImagePlus,
  ArrowRight,
  BookOpen,
  SlidersHorizontal,
} from "lucide-react";
import { imitate, lines, summary } from "./learning";
import { itemLabel, temperature } from "../lib/warmth";
import "./academy.css";

const empty = {
  text: "",
  source: "",
  image: null,
  tags: "",
  do: "",
  dont: "",
  pieces: "",
};
const fields = {
  tags: "風格標籤",
  do: "優先推薦",
  dont: "減少推薦",
  pieces: "參考穿搭單品",
};
const examples = {
  tags: "日系、休閒",
  do: "直筒褲、短版外套",
  dont: "緊身褲",
  pieces: "深綠色毛衣、白色長褲、球鞋",
};
function fileImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(Error("無法讀取圖片"));
    reader.readAsDataURL(file);
  });
}
function draft(n) {
  const s = summary(n.aiSummary);
  return {
    ...empty,
    ...n,
    ...Object.fromEntries(Object.keys(fields).map((k) => [k, s[k].join("、")])),
  };
}
export function Feedback({ items, weather, notes, commit, uid, entry = "" }) {
  const ids = items.map((i) => i.id).sort();
  const t = temperature(weather);
  const key = JSON.stringify([entry, ids, entry ? null : t]);
  const previous = notes.find((n) => n.type === "feedback" && n.key === key);
  const [degrees, setDegrees] = useState(null);
  if (!items.length) return null;
  const temp =
    degrees === null
      ? (previous?.temp ?? t)
      : degrees === ""
        ? undefined
        : Number(degrees);
  function set(field, value) {
    const record = {
      id: uid(),
      createdAt: Date.now(),
      type: "feedback",
      ids,
      key,
      text: items.map(itemLabel).join(" · "),
      ...previous,
      temp: Number.isFinite(temp) ? temp : null,
      [field]:
        previous?.[field] === value &&
        (field !== "feel" || temp === previous?.temp)
          ? null
          : value,
    };
    commit([
      ...(record.like || record.feel ? [record] : []),
      ...notes.filter((n) => n !== previous),
    ]);
  }
  return (
    <div className="study-vote">
      <b>讓造型師更懂你</b>
      <div>
        {["喜歡", "不喜歡"].map((x, i) => (
          <button
            key={x}
            aria-pressed={previous?.like === (i ? -1 : 1)}
            onClick={() => set("like", i ? -1 : 1)}
          >
            {x}
          </button>
        ))}
      </div>
      <label>
        穿著時的氣溫{" "}
        <input
          type="number"
          aria-label="穿著時的氣溫"
          value={degrees ?? previous?.temp ?? t ?? ""}
          placeholder="輸入"
          onChange={(e) => setDegrees(e.target.value)}
        />{" "}
        °C
      </label>
      <div>
        {["太冷", "剛好", "太熱"].map((x) => (
          <button
            key={x}
            disabled={!Number.isFinite(temp) || temp < -40 || temp > 60}
            aria-pressed={previous?.feel === x}
            onClick={() => set("feel", x)}
          >
            {x}
          </button>
        ))}
      </div>
      <small>
        {previous
          ? "已記錄 · " +
            [
              previous.like === 1
                ? "喜歡"
                : previous.like === -1
                  ? "不喜歡"
                  : "",
              previous.feel && previous.temp + "°C " + previous.feel,
            ]
              .filter(Boolean)
              .join(" · ")
          : "穿過再評體感，會調整相近氣溫的搭配。"}
      </small>
    </div>
  );
}
export default function Academy({
  notes,
  commit,
  uid,
  pool,
  weather,
  analyze,
  compress,
  open,
  stylist,
  hasKey,
  busy,
  setBusy,
  initial,
}) {
  const [tab, change] = useState(initial);
  const [form, set] = useState(empty);
  const [error, warn] = useState("");
  const [query, search] = useState("");
  const [photo, keep] = useState("");
  const lessons = notes.filter((n) => n.type !== "feedback");
  const votes = notes.filter((n) => n.type === "feedback");
  const pairs = imitate(lines(form.pieces), pool, weather);
  const outfit = pairs.map((x) => x.item).filter(Boolean);
  function switchTo(n) {
    search("");
    change(n);
    warn("");
    window.scrollTo(0, 0);
  }
  function edit(n) {
    set(draft(n));
    keep("");
    switchTo(0);
  }
  async function run(fn) {
    warn("");
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      warn(e.message || "處理失敗，請重試。");
    } finally {
      setBusy(false);
    }
  }
  function save(type) {
    const aiSummary = Object.fromEntries(
      Object.keys(fields).map((k) => [k, lines(form[k])]),
    );
    if (type === "tutorial" && !Object.values(aiSummary).some((a) => a.length))
      return warn("請填寫推薦關鍵詞或參考單品，也可以先用 Gemini 解析。");
    if (type === "idea" && !form.text.trim() && !form.image && !form.source)
      return warn("請加入靈感內容。");
    const n = {
      id: form.id || uid(),
      createdAt: form.createdAt || Date.now(),
      type,
      image: form.image,
      text: form.text,
      source: form.source,
      aiSummary,
      disabled: form.disabled || false,
    };
    if (commit([n, ...notes.filter((r) => r.id !== n.id)])) {
      set(empty);
      keep("");
      search("");
      switchTo(1);
    }
  }
  function parse() {
    return run(async () => {
      const source = form.source.trim();
      if (source && !/^https:\/\//i.test(source))
        throw Error("請貼上公開 HTTPS 網址。");
      if (!source && !form.text.trim() && !form.image)
        throw Error("請先加入網址、文字或圖片。");
      const result = await analyze({
        task: "learnStyle",
        source,
        text: form.text,
        imageDataUrl: photo || form.image,
      });
      if (result.error) throw Error(result.error);
      const s = summary(result);
      if (!Object.values(s).some((a) => a.length))
        throw Error("未辨識到穿搭，請換張清楚的圖片或貼上文字。");
      set(draft({ ...form, aiSummary: s }));
      warn("解析完成，請核對下方內容，儲存後才會套用。");
    });
  }
  const shown = (tab === 1 ? lessons : votes).filter((n) =>
    [n.text, n.source, JSON.stringify(n.aiSummary)]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  return (
    <main className="academy">
      <header>
        <h1>學習中心</h1>
        <button disabled={busy} onClick={stylist}>
          本機造型師 <ArrowRight size={16} />
        </button>
      </header>
      <div className="study-tabs">
        {["新增教材", "知識庫 " + lessons.length, "回饋 " + votes.length].map(
          (x, i) => (
            <button
              key={i}
              disabled={busy}
              aria-pressed={tab === i}
              onClick={() => switchTo(i)}
            >
              {x}
            </button>
          ),
        )}
      </div>
      {tab === 0 ? (
        <fieldset disabled={busy}>
          <section>
            <h2>
              <BookOpen size={20} />
              {form.id ? "編輯教材" : "從穿搭找靈感"}
            </h2>
            <label>
              公開文章網址
              <input
                type="url"
                placeholder="https://…"
                value={form.source}
                onChange={(e) => set({ ...form, source: e.target.value })}
              />
            </label>
            <label>
              穿搭筆記
              <textarea
                placeholder="貼上文章段落，或寫下想嘗試的穿法"
                value={form.text}
                onChange={(e) => set({ ...form, text: e.target.value })}
              />
            </label>
            {form.image && (
              <img className="reference" alt="參考穿搭" src={form.image} />
            )}
            <div className="study-row">
              <label className="upload">
                <ImagePlus size={17} />
                {form.image ? "換張圖片" : "上傳參考圖"}
                <input
                  type="file"
                  hidden
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    const file = e.target.files[0];
                    e.target.value = "";
                    if (!file) return;
                    run(async () => {
                      const image = await fileImage(file);
                      const large = await compress(image, 1200, 0.85);
                      const thumb = await compress(image, 480, 0.78);
                      keep(large);
                      set({ ...form, image: thumb });
                    });
                  }}
                />
              </label>
              {form.image && (
                <button
                  onClick={() => {
                    keep("");
                    set({ ...form, image: null });
                  }}
                >
                  移除圖片
                </button>
              )}
              <button onClick={() => save("idea")}>存為靈感</button>
            </div>
            <p>
              手動填寫免費。按下解析會將這裡的網址、文字及圖片送至
              Gemini，可能計費。受限網頁請改用截圖。
            </p>
            <button className="primary" onClick={parse}>
              {busy ? "處理中…" : "用 Gemini 解析"}
            </button>
            {!hasKey && <small>自動解析需先在設定填入 Gemini 金鑰。</small>}
            {error && <p role="status">{error}</p>}
          </section>
          <section>
            <h2>
              <SlidersHorizontal size={19} />
              本機搭配規則
            </h2>
            <p>
              每個詞用頓號分隔。風格、優先及減少推薦會影響排序。參考單品用來模仿這一套。
            </p>
            {Object.entries(fields).map(([key, title]) => (
              <label key={key}>
                {title}
                <input
                  value={form[key]}
                  placeholder={examples[key]}
                  onChange={(e) => set({ ...form, [key]: e.target.value })}
                />
              </label>
            ))}
            {pairs.length > 0 && (
              <div className="matches">
                <h3>用我的衣櫥模仿</h3>
                <p>按目前地點與今日氣溫篩選，再比對品類、名稱及顏色。</p>
                {pairs.map(({ label, item, alternative }, i) => (
                  <div key={i}>
                    {item && <img src={item.image} alt="" />}
                    <div>
                      {label}
                      <strong>
                        {item
                          ? (alternative ? "同類替代 · " : "") + itemLabel(item)
                          : "尚無合適單品"}
                      </strong>
                    </div>
                  </div>
                ))}
                <button
                  disabled={!outfit.length}
                  onClick={() => {
                    if (
                      JSON.stringify(form) ===
                        JSON.stringify(
                          draft(lessons.find((n) => n.id === form.id) || {}),
                        ) ||
                      window.confirm(
                        "目前草稿尚未儲存。直接前往搭配並捨棄變更？",
                      )
                    )
                      open(outfit);
                  }}
                >
                  鎖定配對並補齊穿搭
                </button>
              </div>
            )}
            <div className="study-row">
              <button className="primary" onClick={() => save("tutorial")}>
                儲存教材
              </button>
              <button
                onClick={() => {
                  keep("");
                  set(empty);
                  warn("");
                }}
              >
                清除草稿
              </button>
            </div>
            {error && <small>{error}</small>}
          </section>
        </fieldset>
      ) : (
        <>
          <input
            type="search"
            placeholder="搜尋紀錄"
            aria-label="搜尋紀錄"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <p>
            {tab === 1
              ? "啟用的教材會同步至本機造型師。靈感只收藏，編輯後可轉為教材。"
              : "在本機造型師或穿搭日曆留下回饋。喜好調整單品排序，體感用於前後 3°C 的搭配。"}
          </p>
          {!shown.length && <section>目前沒有符合的紀錄。</section>}
          {shown.map((n) => {
            const s = summary(n.aiSummary);
            return (
              <section key={n.id}>
                <small>
                  {n.type === "tutorial"
                    ? n.disabled
                      ? "教材已停用"
                      : "教材已啟用"
                    : n.type === "idea"
                      ? "靈感"
                      : "穿搭回饋"}{" "}
                  · {new Date(n.createdAt).toLocaleDateString("zh-TW")}
                </small>
                {n.image && (
                  <img alt="教材圖片" src={n.image} className="reference" />
                )}
                {n.source && <p>{n.source}</p>}
                {n.text && <p>{n.text}</p>}
                {Object.entries(fields).map(([key, title]) =>
                  s[key].length ? (
                    <div key={key}>
                      <b>{title}</b>　{s[key].join("、")}
                    </div>
                  ) : null,
                )}
                {tab === 2 && (
                  <b>
                    {n.like === 1 ? "喜歡" : n.like === -1 ? "不喜歡" : ""}　
                    {n.feel && n.temp + "°C " + n.feel}
                  </b>
                )}
                <div className="study-row">
                  {tab === 1 && (
                    <button onClick={() => edit(n)}>編輯與模仿</button>
                  )}
                  {n.type === "tutorial" && (
                    <button
                      onClick={() =>
                        commit(
                          notes.map((r) =>
                            r === n ? { ...n, disabled: !n.disabled } : r,
                          ),
                        )
                      }
                    >
                      {n.disabled ? "啟用" : "停用"}
                    </button>
                  )}
                  <button
                    onClick={() => {
                      if (
                        window.confirm("刪除這筆紀錄？") &&
                        commit(notes.filter((r) => r !== n)) &&
                        form.id === n.id
                      ) {
                        set(empty);
                        keep("");
                      }
                    }}
                  >
                    刪除
                  </button>
                </div>
              </section>
            );
          })}
        </>
      )}
    </main>
  );
}
