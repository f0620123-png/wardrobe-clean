import test from "node:test";
import assert from "node:assert/strict";
import { waitForFrame, readAvatar } from "../src/lib/avatarImport.js";

const video = {
  readyState: 2,
  videoWidth: 1080,
  duration: 19,
  currentTime: 0,
  seeking: false,
};
test("decoded first frame and completed seeks need no seeked event", async () => {
  await waitForFrame(video, 0, 0);
  await waitForFrame({ ...video, currentTime: 9.5 }, 9.5, 0);
});
test("metadata alone, pending seeks and stale frames are not codec errors", async () => {
  await assert.rejects(
    waitForFrame({ ...video, readyState: 1 }, null, 0),
    /第一個畫面逾時/,
  );
  await assert.rejects(
    waitForFrame({ ...video, seeking: true }, 0, 0),
    /跳轉逾時/,
  );
  await assert.rejects(waitForFrame(video, 3, 0), /跳轉逾時/);
  await assert.rejects(waitForFrame({ error: { code: 3 } }), /解碼/);
});
test("reject incomplete packs and external frames before loading images", async (t) => {
  let calls = 0;
  globalThis.Image = class {
    set src(value) {
      calls++;
    }
  };
  t.after(() => {
    delete globalThis.Image;
  });
  for (const n of [1, 36]) {
    const file = new Blob([
      JSON.stringify({
        format: "wardrobe-360-v1",
        frames: Array(n).fill("https://example.org/bad.jpg"),
      }),
    ]);
    await assert.rejects(
      readAvatar(file, () => {}),
      /分身檔/,
    );
  }
  assert.equal(calls, 0);
});
