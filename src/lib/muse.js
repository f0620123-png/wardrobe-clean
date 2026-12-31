export function metadata(row) {
  const out = { id: row.id };
  for (const key of [
    "name",
    "category",
    "subcategory",
    "location",
    "style",
    "material",
    "fit",
    "sleeve",
    "warmth",
    "season",
  ])
    out[key] = String(row[key] || "").trim();
  out.color = row.colors?.dominant || "";
  return out;
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const index = (items) => new Map(items.map((i) => [i.id, i]));
export function merge(base, local, remote, choices = {}) {
  const b = index(base),
    l = index(local),
    r = index(remote),
    items = [],
    conflicts = [],
    removed = [];
  for (const id of new Set([...l.keys(), ...r.keys()])) {
    const before = b.get(id),
      here = l.get(id),
      there = r.get(id);
    let next;
    if (same(here, there) || same(before, there)) next = here;
    else if (same(before, here)) next = there;
    else if (choices[id] === "local") next = here;
    else if (choices[id] === "remote") next = there;
    else {
      conflicts.push({ id, here, there });
      continue;
    }
    if (next) items.push(next);
    else if (here) removed.push(here);
  }
  return {
    items,
    conflicts,
    removed,
    push: !same(items, remote),
    pull: !same(items, local),
  };
}
export function applyItems(rows, items) {
  const current = index(rows);
  return items.map((item) => {
    const old = current.get(item.id);
    if (old && same(metadata(old), item)) return old;
    const { color, ...fields } = item;
    return {
      ...(old || { createdAt: Date.now(), image: "" }),
      ...fields,
      colors: { ...old?.colors, dominant: color },
    };
  });
}
export async function call(key, body) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30000);
  try {
    const response = await fetch("/api/wardrobe", {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
      redirect: "error",
      cache: "no-store",
    });
    const result = await response.json();
    if (!response.ok)
      throw Object.assign(Error(result.error || "同步失敗"), {
        status: response.status,
      });
    return result;
  } finally {
    clearTimeout(timer);
  }
}
