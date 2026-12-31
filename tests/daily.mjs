import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { wardrobe } from "../server/wardrobe.cjs";
import { date } from "../server/daily.cjs";
test("daily drafts are isolated, opt-in, scoped and append-only", async () => {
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
  const items = [
    { id: "a", name: "毛衣", category: "上衣" },
    { id: "b", name: "長褲", category: "下著" },
  ];
  await request(admin, { action: "sync", revision: 0, items });
  const offer = {
    action: "daily",
    date: date(),
    looks: [{ title: "極簡", reason: "直筒", ids: ["a", "b"] }],
    revision: 1,
  };
  await request(token, offer, 403);
  const enable = { action: "dailyAccess", enable: true };
  await request(token, enable, 403);
  const { token: reader } = await request(admin, enable);
  await request(reader, null, 401);
  await request(reader, offer, 401);
  await request(token, { ...offer, date: "2000-01-01" }, 400);
  await request(
    token,
    { ...offer, looks: [...offer.looks, ...offer.looks] },
    400,
  );
  await request(
    token,
    { ...offer, looks: [{ ...offer.looks[0], ids: ["a", "b", "other"] }] },
    400,
  );
  const r = await request(token, offer);
  assert.equal(r.result, "published");
  assert.equal(r.management.pendingCount, 0);
  assert.equal(r.items.length, 2);
  const q = { daily: "1" };
  const view = await request(reader, null, 200, q);
  assert.deepEqual(Object.keys(view), ["daily", "enabled"]);
  assert.deepEqual(view.daily[0].looks, offer.looks);
  await request(token, { ...offer, revision: 2 }, 409);
  await request(admin, { action: "mode", mode: "read", revision: 2 });
  await request(token, { ...offer, date: date(1), revision: 3 }, 403);
  await request(admin, { ...enable, enable: false });
  await request(reader, null, 401, q);
});
