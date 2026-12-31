import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { wardrobe } from "../server/wardrobe.cjs";
import { sharedPlan } from "../src/lib/museExtras.js";
test("private previews, scoped records, revision and withdrawal", async () => {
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
  const items = [{ id: "one", name: "外套", category: "外套" }];
  const shared = {
    favorites: [
      {
        id: "f",
        createdAt: 123,
        title: "冬季",
        outfit: { outerId: "one" },
        image: "secret",
      },
    ],
    calendar: [],
    profile: [{ id: "me", height: 172, photo: "secret" }],
    lessons: [],
  };
  let r = await request(admin, {
    action: "sync",
    items,
    revision: 0,
    photos: true,
    shared,
  });
  assert.ok(!JSON.stringify(r).includes("secret"));
  const images = {
    action: "images",
    revision: r.revision,
    images: [{ id: "one", data: "data:image/jpeg;base64,/9j/AA==" }],
  };
  await request(token, images, 403);
  r = await request(admin, images);
  assert.equal(r.photos.one.length, 64);
  assert.equal(
    (await request(token, null, 200, { photo: "one" })).toString("base64"),
    "/9j/AA==",
  );
  await request("c".repeat(64), null, 401, { photo: "one" });
  await request(admin, images, 409);
  r = await request(token, {
    action: "record",
    revision: r.revision,
    group: "calendar",
    fields: { woreAt: 123, title: "春季", outfit: { outerId: "one" } },
  });
  assert.equal(r.shared.calendar.length, 0);
  r = await request(token, {
    action: "record",
    group: "profile",
    revision: r.revision,
    id: "me",
    fields: { height: 180 },
  });
  assert.equal(r.shared.profile[0].height, 172);
  const pending = (await request(admin)).management.queue;
  r = await request(admin, {
    revision: r.revision,
    action: "approve",
    ids: pending.map((p) => p.id),
  });
  assert.equal(r.shared.profile[0].height, 180);
  assert.equal(r.shared.calendar.length, 1);
  await request(
    token,
    {
      action: "removeRecord",
      group: "calendar",
      id: r.shared.calendar[0].id,
      confirm: true,
      revision: r.revision,
    },
    403,
  );
  const lesson = {
    action: "record",
    group: "lessons",
    fields: { type: "tutorial", text: "男裝", aiSummary: { do: ["直筒褲"] } },
  };
  await request(token, { ...lesson, revision: r.revision }, 400);
  lesson.source = "https://www.threads.net/@example/post/example";
  r = await request(token, { ...lesson, revision: r.revision });
  assert.equal(r.result, "pending");
  assert.equal(r.shared.lessons.length, 0);
  await request(
    token,
    { revision: r.revision, action: "mode", mode: "learn" },
    403,
  );
  r = await request(admin, {
    revision: r.revision,
    action: "mode",
    mode: "read",
  });
  await request(token, { ...lesson, revision: r.revision }, 403);
  r = await request(admin, {
    revision: r.revision,
    action: "mode",
    mode: "learn",
  });
  await request(token, { ...lesson, revision: r.revision }, 400);
  lesson.source = "https://www.instagram.com/p/example/";
  r = await request(token, { ...lesson, revision: r.revision });
  assert.equal(r.result, "learned");
  assert.ok(r.shared.lessons[0].text.includes(lesson.source));
  r = await request(token, {
    action: "record",
    group: "lessons",
    id: r.shared.lessons[0].id,
    revision: r.revision,
    fields: { text: "改動" },
  });
  assert.equal(r.result, "pending");
  assert.notEqual(r.shared.lessons[0].text, "改動");
  r = await request(admin, {
    action: "sync",
    items,
    revision: r.revision,
    photos: false,
    shared: {},
  });
  assert.deepEqual(r.sharing, []);
  assert.deepEqual(r.management.queue, []);
  assert.deepEqual(r.management.history, []);
  assert.equal(r.management.mode, "review");
  assert.equal(db.size, 2);
  await request(token, null, 404, { photo: "one" });
  await request(
    token,
    {
      action: "record",
      revision: r.revision,
      group: "lessons",
      fields: { type: "idea", text: "hello" },
    },
    400,
  );
});
test("record merges preserve local-only fields and flag concurrent edits", () => {
  const data = {
    lessons: [
      { id: "x", createdAt: 1, type: "idea", text: "old", image: "private" },
    ],
  };
  const plan = (base, shared) =>
    sharedPlan(data, base, { shared }, ["lessons"], {});
  const base = plan({}, {}).shared;
  assert.ok(!base.lessons[0].image);
  const remote = { lessons: [{ ...base.lessons[0], text: "new" }] };
  assert.equal(plan(base, remote).changes.lessons[0].image, "private");
  data.lessons[0].text = "local";
  assert.equal(plan(base, remote).conflicts.length, 1);
});
