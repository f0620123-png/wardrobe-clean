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
test("agent proposals, race protection, approval, rejection and revoke", async () => {
  const admin = "b".repeat(64);
  let snapshot, access;
  const handle = wardrobe(
    {
      async read(kind) {
        if (kind === "access") return structuredClone(access);
        return structuredClone(snapshot);
      },
      async write(state, etag, kind) {
        if (kind === "access") {
          access = { state, etag: "test" };
          return;
        }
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
  assert.equal(snapshot.state.revision, 1);
  const r = await request(token);
  assert.equal(r.items[0].image, undefined);
  assert.equal(r.agent, undefined);
  await request(token, { revision: 1, action: "pair" }, 403);
  await request(token, { revision: 1, action: "sync" }, 403);
  await request(token, { revision: 1, action: "add", fields: item }, 400);
  const a = await request(token, {
    revision: 1,
    action: "add",
    fields: { category: "下著", name: "長褲" },
  });
  assert.equal(a.result, "pending");
  assert.equal(a.items.length, 1);
  assert.equal(a.management.queue, undefined);
  const q = (await request(admin)).management.queue[0];
  const id = q.after.id;
  await request(
    token,
    { revision: 2, action: "delete", id, confirm: true },
    403,
  );
  await request(token, { revision: 2, action: "approve", ids: [q.id] }, 403);
  await request(admin, { revision: 1, action: "approve", ids: [q.id] }, 409);
  await request(admin, { revision: 2, action: "approve", ids: [q.id] });
  const edited = await request(token, {
    revision: 3,
    action: "update",
    id,
    fields: { name: "寬褲" },
  });
  assert.equal(edited.items[0].name, "長褲");
  const edit = (await request(admin)).management.queue[0];
  const accepted = await request(admin, {
    revision: 4,
    action: "approve",
    ids: [edit.id],
  });
  assert.equal(accepted.items[0].name, "寬褲");
  await request(admin, { revision: 5, action: "undo", id: q.id }, 409);
  const reverted = await request(admin, {
    revision: 5,
    action: "undo",
    id: edit.id,
  });
  assert.equal(reverted.items[0].name, "長褲");
  await request(token, {
    revision: 6,
    action: "update",
    id,
    fields: { name: "寬褲" },
  });
  await request(admin, {
    revision: 7,
    action: "reject",
    ids: [(await request(admin)).management.queue[0].id],
  });
  await request(admin, { revision: 8, action: "revoke" });
  await request(token, null, 401);
});

test("pairing bypasses a failed catalog and never rewrites items", async () => {
  const key = "f".repeat(64);
  let access;
  const handle = wardrobe(
    {
      read(kind) {
        if (kind !== "access") throw Error("unavailable");
        return access;
      },
      write(state, etag, kind) {
        assert.equal(kind, "access");
        access = { state, etag: "test" };
      },
    },
    createHash("sha256").update(key).digest("hex"),
  );
  const result = await handle(
    {
      method: "POST",
      headers: { authorization: "Bearer " + key },
      body: { action: "pair" },
    },
    {
      setHeader() {},
      status(n) {
        assert.equal(n, 200);
        return this;
      },
      json(v) {
        return v;
      },
    },
  );
  assert.equal(result.token.length, 64);
  assert.notEqual(access.state.agent, result.token);
});
