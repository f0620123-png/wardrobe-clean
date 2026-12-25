import React from "react";

export default function WearReview({
  items,
  timeline,
  getIds,
  monthly = false,
  choose,
}) {
  const now = new Date();
  const counts = new Map();
  const looks = new Map();
  let total = 0;
  for (const entry of timeline) {
    if (!entry.woreAt) continue;
    const date = new Date(entry.woreAt);
    if (
      monthly &&
      (date.getMonth() !== now.getMonth() ||
        date.getFullYear() !== now.getFullYear())
    )
      continue;
    const ids = [...new Set(getIds(entry.outfit))].sort();
    if (!ids.length) continue;
    total++;
    const key = JSON.stringify(ids);
    looks.set(key, (looks.get(key) || 0) + 1);
    for (const id of ids) {
      const previous = counts.get(id) || { count: 0, last: 0 };
      counts.set(id, {
        count: previous.count + 1,
        last: Math.max(previous.last, date.getTime()),
      });
    }
  }
  if (!items.length) return null;
  const ranked = items
    .map((item) => ({
      item,
      ...(counts.get(item.id) || { count: 0, last: 0 }),
    }))
    .sort((a, b) => b.count - a.count);
  const frequent = ranked[0];
  const rare = ranked
    .filter((row) => now - row.last >= 30 * 86400000)
    .sort((a, b) => a.last - b.last);
  const popular = [...looks.entries()].sort((a, b) => b[1] - a[1])[0];
  const names = popular
    ? JSON.parse(popular[0])
        .map((id) => items.find((i) => i.id === id)?.name)
        .filter(Boolean)
    : [];
  return (
    <section className="review">
      <h3>{monthly ? "本月穿搭回顧" : "衣櫥盤點"}</h3>
      <p>
        {total} 次穿搭 · {looks.size} 種組合
        {frequent.count > 0
          ? " · 最常穿 " + frequent.item.name + "（" + frequent.count + " 次）"
          : ""}
      </p>
      {monthly && popular?.[1] > 1 && names.length > 0 && (
        <p>
          常穿組合 · {names.join(" ＋ ")}，共 {popular[1]} 次
        </p>
      )}
      {!monthly && (
        <details>
          <summary>未穿過或超過 30 天沒穿的單品（{rare.length}）</summary>
          {rare.map(({ item, last }) => (
            <button key={item.id} onClick={() => choose(item)}>
              <img src={item.image} alt="" />
              <span>
                {item.name}
                <br />
                <small>
                  {last
                    ? Math.floor((now - last) / 86400000) + " 天前穿過"
                    : "尚無穿著紀錄"}
                </small>
              </span>
              搭配
            </button>
          ))}
        </details>
      )}
    </section>
  );
}
