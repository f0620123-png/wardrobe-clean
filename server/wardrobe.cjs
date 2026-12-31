const devices = require("./devices.cjs");
const daily = require("./daily.cjs");
const review = require("./review.cjs");
const {
  shareData,
  setSharing,
  updateRecord,
  packs,
  prune,
  addPhotos,
  getPhoto,
} = require("./share.cjs");
const { createHash, randomUUID, randomBytes } = require("node:crypto");
const hash = (s) => createHash("sha256").update(s).digest("hex");
const fields = [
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
  "color",
];
const categories = [
  "上衣",
  "下著",
  "洋裝",
  "外套",
  "鞋子",
  "包包",
  "配件",
  "飾品",
  "帽子",
  "內著",
  "內搭",
  "待分類",
];
const requireValid = (ok) => {
  if (!ok) throw Error("invalid");
};
function item(row) {
  requireValid(
    row &&
      typeof row.id === "string" &&
      /^[a-zA-Z0-9_-]{1,128}$/.test(row.id) &&
      !["turntable-v1", "try-on-progress-v1"].includes(row.id),
  );
  const next = { id: row.id };
  for (const field of fields) {
    const v = row[field] ?? "";
    requireValid(
      typeof v === "string" && v.length <= 250 && !v.startsWith("data:"),
    );
    next[field] = v.trim();
  }
  requireValid(
    next.name &&
      categories.includes(next.category) &&
      (!next.color || /^#[0-9a-f]{6}$/i.test(next.color)) &&
      ["", "warm", "light"].includes(next.warmth),
  );
  return next;
}
function wardrobe(db, owner) {
  return async (req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    const fail = (status, error) => res.status(status).json({ error });
    if (!owner) return fail(503, "尚未設定管理碼");
    const claiming =
      req.method === "POST" && req.body?.action === "deviceClaim";
    const key = claiming
      ? /^Bearer ([a-f0-9]{32})$/.exec(req.headers.authorization || "")?.[1]
      : /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization || "")?.[1];
    if (!key) return fail(401, "需要連線碼");
    const admin = hash(key) === owner;
    const actionName = req.method === "POST" ? req.body?.action : null;
    const managing = actionName === "pair" || actionName === "revoke";
    let uploaded;
    let stage = "access-read";
    try {
      if (devices.actions.includes(actionName))
        return await devices.manage(db, key, admin, req.body, res);
      if (managing && !admin) return fail(403, "需要網站管理權限");
      const access = await db.read("access");
      if (actionName === "dailyAccess") {
        if (!admin) return fail(403, "需要網站管理權限");
        requireValid(typeof req.body.enable === "boolean");
        const token = req.body.enable ? randomBytes(32).toString("hex") : null;
        if (token && !access?.state.agent)
          return fail(400, "請先完成 Muse 配對");
        await db.write(
          { ...access?.state, reader: token ? hash(token) : null },
          access?.etag,
          "access",
        );
        return res.status(200).json({ token });
      }
      if (managing) {
        // Pairing never rewrites the wardrobe or increments its revision.
        const token =
          actionName === "pair" ? randomBytes(32).toString("hex") : undefined;
        if (req.body.onlyIfEmpty && access?.state.agent)
          return fail(409, "已經有配對");
        if (
          req.body.onlyToken &&
          access?.state.agent !== hash(req.body.onlyToken)
        )
          return fail(409, "配對已變動");
        stage = "access-write";
        await db.write(
          { agent: token ? hash(token) : null },
          access?.etag,
          "access",
        );
        return res.status(200).json({ paired: !!token, token });
      }
      stage = "catalog-read";
      const saved = await db.read();
      const state = saved?.state || { revision: 0, items: [], agent: null };
      const agent = access ? access.state.agent : state.agent;
      if (
        req.method === "GET" &&
        req.query?.daily === "1" &&
        (admin || (agent && access?.state.reader === hash(key)))
      )
        return res
          .status(200)
          .json({ daily: daily.read(state), enabled: !!access?.state.reader });
      const device =
        !admin && hash(key) !== agent && (await devices.lookup(db, key)).device;
      if (device && req.method === "GET" && req.query?.daily === "1")
        return res
          .status(200)
          .json({ daily: daily.read(state), enabled: !!access?.state.reader });
      if (!admin && !device && hash(key) !== agent)
        return fail(401, "連線碼不正確或已撤銷");
      if ((device || admin) && actionName === "previews")
        return await devices.previews(db, state, req.body.ids, res);
      if (
        device &&
        req.method !== "GET" &&
        !["deviceSync", "deviceImages"].includes(actionName)
      )
        return fail(403, "配對裝置沒有此權限");
      const send = (extra) =>
        res.status(200).json({
          revision: state.revision,
          items: state.items,
          paired: !!agent,
          device: !!device,
          ...shareData(state),
          daily: daily.read(state),
          dailyEnabled: !!access?.state.reader,
          management: review.view(state, admin),
          ...extra,
        });
      if (req.method === "GET" && req.query?.photo)
        return await getPhoto(db, state, req.query.photo, res);
      if (req.method === "GET") return send();
      if (req.method !== "POST") return fail(405, "請使用 GET 或 POST");
      const { revision, action, id, fields: patch, items } = req.body || {};
      if (
        !admin &&
        !device &&
        (state.mode === "read" ||
          !["add", "update", "record", "daily"].includes(action))
      )
        return fail(403, "需要網站管理權限");
      if (revision !== state.revision)
        return fail(409, "衣櫥已變動，請重新讀取後再試");
      if (action === "daily" && (admin || !access?.state.reader))
        return fail(403, "請先在管理中心開啟每日推薦");
      const previousPacks = packs(state);
      let result;
      const original =
        admin || device
          ? null
          : structuredClone(
              review.list(
                state,
                action === "record" ? req.body.group : "items",
              ) || [],
            );
      if (device && action === "deviceSync") {
        requireValid(
          Array.isArray(items) &&
            state.items.every((i) => items.some((j) => j.id === i.id)),
        );
        const shared = req.body.shared;
        requireValid(
          shared &&
            JSON.stringify(Object.keys(shared).sort()) ===
              JSON.stringify(Object.keys(state.shared || {}).sort()),
        );
        setSharing(state, { shared, photos: !!state.pictures });
        state.items = items.map(item);
      } else if (device && action === "deviceImages") {
        requireValid(
          Array.isArray(req.body.images) &&
            req.body.images.every(
              (x) => x.data && !Object.hasOwn(state.pictures || {}, x.id),
            ),
        );
        uploaded = await addPhotos(db, state, req.body.images);
      } else if (action === "daily") {
        daily.publish(state, req.body);
        result = "published";
      } else if (["mode", "approve", "reject", "undo"].includes(action)) {
        review.manage(state, req.body);
      } else if (action === "record" || action === "removeRecord") {
        updateRecord(state, req.body);
      } else if (action === "images") {
        stage = "photo-write";
        uploaded = await addPhotos(db, state, req.body.images);
      } else if (action === "sync") {
        setSharing(state, req.body);
        requireValid(Array.isArray(items));
        state.items = items.map(item);
      } else if (["add", "update", "delete"].includes(action)) {
        const index = state.items.findIndex((i) => i.id === id);
        if (action !== "add" && index < 0) return fail(404, "找不到單品");
        if (action === "delete") {
          requireValid(req.body.confirm === true);
          state.items.splice(index, 1);
        } else {
          requireValid(
            patch &&
              Object.keys(patch).length &&
              Object.keys(patch).every((k) => fields.includes(k)),
          );
          if (action === "add")
            state.items.unshift(
              item({ location: "台北", ...patch, id: randomUUID() }),
            );
          else state.items[index] = item({ ...state.items[index], ...patch });
        }
      } else return fail(400, "未知操作");
      requireValid(
        new Set(state.items.map((i) => i.id)).size === state.items.length,
      );
      if (!admin && !device && action !== "daily")
        result = review.propose(state, original, req.body);
      review.trim(state);
      prune(state);
      if (Buffer.byteLength(JSON.stringify(state)) > 2500000) {
        if (uploaded) await db.remove(uploaded);
        return fail(413, "單品資料超過同步容量");
      }
      state.revision++;
      stage = "catalog-write";
      if (access) state.agent = null;
      await db.write(state, saved?.etag);
      const retained = packs(state);
      for (const name of previousPacks)
        if (!retained.has(name))
          await db.remove(name).catch(() => console.warn("photo-cleanup"));
      return send({ result });
    } catch (e) {
      if (e.message === "invalid daily")
        return fail(400, "請檢查台灣日期、穿搭說明、單品編號與重複組合");
      if (e.message === "duplicate daily")
        return fail(409, "當日已收到推薦，不覆寫");
      if (e.message === "stale")
        return fail(409, "這筆資料已變更，請重新整理並拒絕過期的提案。");
      if (e.message === "invalid")
        return fail(400, "請檢查單品名稱、類別、色碼與欄位");
      if (
        e.name === "BlobPreconditionFailedError" ||
        /already exists/i.test(e.message)
      ) {
        if (uploaded && stage === "catalog-write")
          await db.remove(uploaded).catch(() => {});
        return fail(409, "其他裝置已更新，請重試");
      }
      console.error("wardrobe-storage", stage, e.name);
      return fail(503, "私有儲存暫時無法使用，請稍後重試（" + stage + "）");
    }
  };
}
exports.wardrobe = wardrobe;
