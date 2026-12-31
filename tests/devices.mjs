import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { wardrobe } from "../server/wardrobe.cjs";
test("private device pairing is single use, scoped, isolated and revocable", async () => {
  const db = new Map(),
    admin = "b".repeat(64);
  let n = 0;
  const handle = wardrobe(
    {
      async read(k) {
        return structuredClone(db.get(k));
      },
      async write(state, etag, k) {
        assert.equal(db.get(k)?.etag, etag);
        db.set(k, { state: structuredClone(state), etag: String(++n) });
      },
      async remove(k) {
        db.delete(k);
      },
    },
    createHash("sha256").update(admin).digest("hex"),
  );
  async function request(key, body, status = 200, query = {}) {
    const res = {
      setHeader() {},
      status(n) {
        this.code = n;
        return this;
      },
      json(x) {
        return x;
      },
      send(x) {
        return x;
      },
    };
    const data = await handle(
      {
        method: body ? "POST" : "GET",
        headers: { authorization: "Bearer " + key },
        body,
        query,
      },
      res,
    );
    assert.equal(res.code, status, JSON.stringify(data));
    return data;
  }
  const { token } = await request(admin, { action: "pair" });
  const items = [{ id: "a", name: "上衣", category: "上衣" }];
  await request(admin, {
    action: "sync",
    revision: 0,
    items,
    shared: { favorites: [] },
    photos: true,
  });
  await request(token, { action: "deviceInvite" }, 403);
  const first = await request(admin, { action: "deviceInvite" });
  const { code } = await request(admin, {
    action: "deviceInvite",
    label: "Space",
  });
  await request(first.code, { action: "deviceClaim" }, 401);
  const { token: device } = await request(code, { action: "deviceClaim" });
  await request(code, { action: "deviceClaim" }, 401);
  await request(device, { action: "deviceList" }, 403);
  for (const action of [
    "mode",
    "pair",
    "revoke",
    "sync",
    "approve",
    "delete",
    "images",
    "deviceInvite",
    "dailyAccess",
    "record",
  ])
    await request(device, { action, revision: 1 }, 403);
  const view = await request(device);
  assert.equal(view.device, true);
  assert.equal(view.management.queue, undefined);
  const change = {
    action: "deviceSync",
    items,
    revision: 1,
    shared: { favorites: [] },
  };
  await request(device, { ...change, items: [] }, 400);
  await request(device, { ...change, shared: { profile: [] } }, 400);
  await request(device, { ...change, revision: 0 }, 409);
  const saved = await request(device, {
    ...change,
    shared: {
      favorites: [
        { id: "f", title: "test", createdAt: 1, outfit: { topId: "a" } },
      ],
    },
  });
  assert.equal(saved.shared.favorites.length, 1);
  assert.equal((await request(admin)).shared.favorites[0].title, "test");
  const images = [{ id: "a", data: "data:image/jpeg;base64,/9j/AA==" }];
  await request(device, { action: "deviceImages", revision: 2, images });
  await request(device, { action: "deviceImages", revision: 3, images }, 400);
  const preview = await request(device, { action: "previews", ids: ["a"] });
  assert.equal(preview.photos.a, images[0].data);
  const list = await request(admin, { action: "deviceList" });
  assert.equal(list.devices[0].label, "Space");
  assert.ok(!JSON.stringify(list).includes(device));
  await request(admin, { action: "deviceRevoke", id: list.devices[0].id });
  await request(device, null, 401);
  await request(device, { action: "previews", ids: ["a"] }, 401);
  await request(device, { action: "deviceCheck" }, 401);
  assert.equal((await request(token)).revision, 3);
  const exp = await request(admin, { action: "deviceInvite" });
  db.get("devices").state.invite.expires = 0;
  await request(exp.code, { action: "deviceClaim" }, 401);
});
