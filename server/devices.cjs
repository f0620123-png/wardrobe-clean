const { randomBytes, randomUUID, createHash } = require("node:crypto");
const digest = (s) => createHash("sha256").update(s).digest("hex");
const actions = [
  "deviceInvite",
  "deviceClaim",
  "deviceList",
  "deviceRevoke",
  "deviceLeave",
  "deviceCancel",
  "deviceCheck",
];
const valid = (d) => d.expires > Date.now();
const summary = (d) => ({
  id: d.id,
  label: d.label,
  created: d.created,
  expires: d.expires,
});
async function lookup(db, key) {
  const snapshot = await db.read("devices");
  const state = snapshot?.state || { devices: [] };
  state.devices = (state.devices || []).filter(valid);
  const device = state.devices.find((d) => d.hash === digest(key));
  return {
    state,
    device,
    save: () => db.write(state, snapshot?.etag, "devices"),
  };
}
async function manage(db, key, admin, body, res) {
  const { action } = body;
  const fail = (code, error) => res.status(code).json({ error });
  if (!admin && !["deviceClaim", "deviceCheck", "deviceLeave"].includes(action))
    return fail(403, "需要網站管理權限");
  const { state, device, save } = await lookup(db, key);
  const output = {};
  if (action === "deviceClaim") {
    if (
      !state.invite ||
      !valid(state.invite) ||
      state.invite.hash !== digest(key)
    )
      return fail(401, "配對碼無效、已使用或過期。請重新產生。");
    const token = randomBytes(32).toString("hex");
    state.devices.push({
      id: randomUUID(),
      label: state.invite.label,
      created: Date.now(),
      expires: Date.now() + 90 * 86400000,
      hash: digest(token),
    });
    delete state.invite;
    await save();
    return res.status(200).json({ token });
  }
  if (action === "deviceCheck" || action === "deviceLeave") {
    if (!device) return fail(401, "這台裝置已解除配對或過期。");
    if (action === "deviceLeave") {
      state.devices = state.devices.filter((d) => d !== device);
      await save();
    }
    return res.status(200).json(summary(device));
  }
  if (action === "deviceInvite") {
    if (state.devices.length >= 10)
      return fail(400, "已配對 10 台裝置，請先解除舊裝置。");
    const code = randomBytes(16).toString("hex");
    state.invite = {
      label: String(body.label || "私人裝置").slice(0, 32),
      hash: digest(code),
      expires: Date.now() + 300000,
    };
    output.code = code;
  } else if (action === "deviceRevoke") {
    state.devices = state.devices.filter((d) => d.id !== body.id);
  } else if (action === "deviceCancel") delete state.invite;
  if (action !== "deviceList") await save();
  return res
    .status(200)
    .json({
      ...output,
      devices: state.devices.map(summary),
      until: state.invite?.expires,
    });
}
async function previews(db, state, ids, res) {
  if (
    !Array.isArray(ids) ||
    !ids.length ||
    ids.length > 12 ||
    ids.some((id) => typeof id !== "string")
  )
    return res.status(400).json({ error: "請選擇 1 到 12 件單品" });
  const packs = new Map();
  const photos = {};
  for (const id of ids) {
    if (!Object.hasOwn(state.pictures || {}, id)) continue;
    const { pack } = state.pictures[id];
    if (!packs.has(pack)) packs.set(pack, (await db.read(pack))?.state);
    const data = packs.get(pack)?.[id];
    if (!data) throw Error("missing image");
    photos[id] = data;
  }
  return res.status(200).json({ photos });
}
module.exports = { actions, manage, lookup, previews };
