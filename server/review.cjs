const { randomUUID } = require("node:crypto");
const check = (v) => {
  if (!v) throw Error("invalid");
};
function list(s, g) {
  return g === "items" ? s.items : s.shared?.[g];
}
function view(s, admin) {
  const mode = s.mode || "review";
  return admin
    ? { mode, queue: s.queue || [], history: s.history || [] }
    : { mode, pendingCount: s.queue?.length || 0 };
}
function trim(s) {
  for (const key of ["queue", "history"])
    if (s[key]) s[key] = s[key].filter((p) => list(s, p.group));
  if (!s.shared?.lessons && s.mode === "learn") s.mode = "review";
}
function log(s, p, status) {
  s.history = [{ ...p, status, time: Date.now() }, ...(s.history || [])].slice(
    0,
    40,
  );
}
function propose(s, original, body) {
  const group = body.action === "record" ? body.group : "items";
  const rows = list(s, group);
  const after = body.id ? rows.find((x) => x.id === body.id) : rows[0];
  const before = original.find((x) => x.id === after.id) || null;
  check(JSON.stringify(before) !== JSON.stringify(after));
  let url = "";
  const lesson = group === "lessons" && !before && after.type === "tutorial";
  if (lesson) {
    try {
      const u = new URL(body.source);
      check(
        u.protocol === "https:" &&
          !u.username &&
          !u.password &&
          u.href.length <= 600,
      );
      url = u.href;
    } catch {
      throw Error("invalid");
    }
    check(
      after.text?.trim() &&
        after.aiSummary &&
        Object.values(after.aiSummary).some((a) => a.some((t) => t.trim())),
    );
    check(
      !original.some((r) => r.text?.endsWith("來源 " + url)) &&
        !(s.queue || []).some((p) => p.url === url),
    );
    after.text += "\n來源 " + url;
    check(after.text.length <= 20000);
  }
  const p = {
    id: randomUUID(),
    group,
    before,
    after,
    url,
    created: Date.now(),
  };
  check(Buffer.byteLength(JSON.stringify(p)) <= 20000);
  if (s.mode === "learn" && lesson) {
    log(s, p, "auto");
    return "learned";
  }
  if (group === "items") s.items = original;
  else s.shared[group] = original;
  s.queue ||= [];
  check(s.queue.length < 40);
  s.queue.unshift(p);
  return "pending";
}
function apply(s, p, undo) {
  const rows = list(s, p.group);
  const index = rows.findIndex((r) => r.id === p.after.id);
  const expected = undo ? p.after : p.before;
  if (JSON.stringify(rows[index] || null) !== JSON.stringify(expected))
    throw Error("stale");
  const next = undo ? p.before : p.after;
  if (!next) {
    check(p.group !== "items" || !s.pictures?.[p.after.id]);
    rows.splice(index, 1);
  } else if (index === -1) rows.unshift(next);
  else rows[index] = next;
}
function manage(s, b) {
  if (b.action === "mode") {
    check(["read", "review", "learn"].includes(b.mode));
    check(b.mode !== "learn" || s.shared?.lessons);
    s.mode = b.mode;
    return;
  }
  if (b.action === "undo") {
    const p = s.history?.find(
      (x) => x.id === b.id && ["approved", "auto"].includes(x.status),
    );
    check(p);
    apply(s, p, true);
    p.status = "undone";
    p.undone = Date.now();
    return;
  }
  check(
    ["approve", "reject"].includes(b.action) &&
      Array.isArray(b.ids) &&
      b.ids.length,
  );
  for (const id of b.ids) {
    const i = s.queue?.findIndex((p) => p.id === id);
    check(i >= 0);
    const [p] = s.queue.splice(i, 1);
    if (b.action === "approve") apply(s, p, false);
    log(s, p, b.action === "approve" ? "approved" : "rejected");
  }
}
module.exports = { view, trim, manage, propose, list };
