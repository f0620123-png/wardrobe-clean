const date = (offset = 0) =>
  new Date(Date.now() + 8 * 3600000 + offset * 86400000)
    .toISOString()
    .slice(0, 10);
const check = (v) => {
  if (!v) throw Error("invalid daily");
};
function read(state) {
  return (state.daily || []).filter((d) =>
    [date(-3), date(-2), date(-1), date(), date(1)].includes(d.date),
  );
}
function publish(state, body) {
  const { looks } = body;
  check([date(), date(1)].includes(body.date));
  const days = read(state);
  if (days.some((d) => d.date === body.date)) throw Error("duplicate daily");
  check(Array.isArray(looks) && looks.length >= 1 && looks.length <= 3);
  const combos = new Set();
  const items = new Map(state.items.map((i) => [i.id, i.category]));
  const rows = looks.map(({ title, reason, ids }) => {
    check(
      typeof title === "string" &&
        title.trim() &&
        title.length <= 50 &&
        typeof reason === "string" &&
        reason.trim() &&
        reason.length <= 400,
    );
    check(
      Array.isArray(ids) &&
        ids.length >= 2 &&
        ids.length <= 12 &&
        new Set(ids).size === ids.length &&
        ids.every((id) => items.has(id)),
    );
    const cats = ids.map((id) => items.get(id));
    check(
      cats.includes("洋裝") || (cats.includes("上衣") && cats.includes("下著")),
    );
    check(cats.every((c) => !["待分類"].includes(c)));
    const slots = cats
      .filter((c) => !["飾品", "配件", "包包"].includes(c))
      .map((c) => (c === "洋裝" ? "上衣" : c === "內搭" ? "內著" : c));
    check(new Set(slots).size === slots.length);
    combos.add(JSON.stringify([...ids].sort()));
    return { title: title.trim(), reason: reason.trim(), ids };
  });
  check(combos.size === looks.length);
  state.daily = [
    ...days,
    { date: body.date, looks: rows, created: Date.now() },
  ];
}
module.exports = { publish, read, date };
