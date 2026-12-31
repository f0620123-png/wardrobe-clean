import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { wardrobe } from "../server/wardrobe.cjs";
import { metadata, merge, applyItems } from "../src/lib/muse.js";
const item = {
  id: "one",
  name: "深綠毛衣",
  category: "上衣",
  image: "private",
  notes: "secret",
  colors: { dominant: "#123456" },
};
const row = metadata(item);
test("only sync fields, keep originals, expose conflicting edits", () => {
  assert.ok(!JSON.stringify(row).match(/private|secret/));
  const here = { ...row, name: "毛衣" },
    there = { ...row, name: "綠色毛衣" };
  const merged = merge([row], [row], [there]);
  assert.equal(merged.pull, true);
  assert.equal(applyItems([item], merged.items)[0].image, "private");
  assert.equal(merge([row], [here], [there]).conflicts.length, 1);
  assert.deepEqual(merge([row], [here], [there], { one: "local" }).items, [
    here,
  ]);
  assert.deepEqual(merge([row], [row], []).removed, [row]);
  assert.equal(merge([], [row], []).push, true);
});
test("agent permissions, race protection, add/update/delete and revoke", async () => {
  const admin = "b".repeat(64);
  let snapshot;
  const handle = wardrobe(
    {
      async read() {
        return structuredClone(snapshot);
      },
      async write(state, etag) {
        if (snapshot?.etag !== etag)
          throw Object.assign(Error("race"), {
            name: "BlobPreconditionFailedError",
          });
        snapshot = { state, etag: state.revision };
      },
    },
    createHash("sha256").update(admin).digest("hex"),
  );
  async function request(key, body, status = 200) {
    const res = {
      setHeader() {},
      status(n) {
        assert.equal(n, status);
        return this;
      },
      json(data) {
        return data;
      },
    };
    return handle(
      {
        method: body ? "POST" : "GET",
        headers: { authorization: "Bearer " + key },
        body,
      },
      res,
    );
  }
  await request("a".repeat(64), null, 401);
  await request(admin, { action: "sync", revision: 0, items: [item] });
  const { token } = await request(admin, { action: "pair", revision: 1 });
  const r = await request(token);
  assert.equal(r.items[0].image, undefined);
  assert.equal(r.agent, undefined);
  await request(token, { revision: 2, action: "pair" }, 403);
  await request(token, { revision: 2, action: "sync" }, 403);
  await request(token, { revision: 2, action: "add", fields: item }, 400);
  const a = await request(token, {
    revision: 2,
    action: "add",
    fields: { category: "下著", name: "長褲" },
  });
  const id = a.items[0].id;
  await request(
    token,
    { revision: 2, action: "delete", id, confirm: true },
    409,
  );
  await request(token, {
    revision: 3,
    action: "update",
    id,
    fields: { name: "寬褲" },
  });
  assert.equal((await request(admin)).items[0].name, "寬褲");
  await request(token, { revision: 4, action: "delete", id }, 400);
  await request(token, { revision: 4, action: "delete", id, confirm: true });
  await request(admin, { revision: 5, action: "revoke" });
  await request(token, null, 401);
});
