import React, { useState, useRef, useEffect } from "react";
import { loadFullImage, saveFullImage, deleteFullImage } from "../db";
import LocalFit from "./LocalFit";
import { avatarKey } from "./Turntable";
import { frameCounts, viewAt, signature, jpeg } from "../lib/spin";

export const draftKey = "try-on-progress-v1";

export default function SpinTryOn({
  items,
  request,
  enabled,
  busy,
  setBusy,
  finish,
  openAvatar,
  generateFront,
  result,
}) {
  const itemKey = JSON.stringify(items.map((item) => item.id));
  const [avatar, setAvatar] = useState();
  const [count, setCount] = useState(4);
  const [saved, setSaved] = useState(null);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState("");
  const stop = useRef(false);
  const [pausing, setPausing] = useState(false);
  const draft = saved?.count === count ? saved : null;
  const reuseFront = !draft && typeof result === "string" && !!result;
  const done = progress?.done ?? draft?.frames.length ?? (reuseFront ? 1 : 0);

  useEffect(() => {
    let active = true;
    async function prepare() {
      const photos = await loadFullImage(avatarKey);
      if (!photos?.length) {
        if (active) setAvatar(null);
        return;
      }
      const last = await loadFullImage(draftKey);
      if (active) {
        setAvatar(photos);
        if (last && last.items === itemKey && last.frames.length < last.count) {
          setSaved(last);
          setCount(last.count);
        }
      }
    }
    prepare().catch(() => {
      if (active) setError("無法讀取分身，請重新開啟衣櫥。");
    });
    return () => {
      active = false;
      stop.current = true;
    };
  }, [itemKey]);

  async function generate() {
    if (busy || !avatar || !enabled) return;
    const needed = count - done;
    if (
      !window.confirm(
        "將傳送 " +
          needed +
          " 張不同角度的分身照、" +
          items.length +
          " 件單品照片及生成的正面參考圖到 Gemini，逐張生成，共 " +
          needed +
          " 次圖片請求。可能產生費用。" +
          (saved && !draft ? "新進度會取代舊進度。" : "") +
          "確定傳送並生成？",
      )
    )
      return;
    stop.current = false;
    setPausing(false);
    setBusy(true);
    setError("");
    setProgress({ done });
    try {
      const garments = [];
      for (const item of items) {
        const src = (await loadFullImage(item.id)) || item.image;
        garments.push({
          category: item.category,
          image: await jpeg(src, items.length > 6 ? 480 : 720),
        });
      }
      const views = Array.from({ length: count }, (_, i) =>
        viewAt(avatar.length, count, i),
      );
      const key = await signature([
        ...views.map((v) => avatar[v.source]),
        JSON.stringify(garments),
      ]);
      if (draft && draft.key !== key) {
        setSaved(null);
        throw Error("分身或衣物已變更，請重新開始，避免混用兩套照片。");
      }
      const frames = draft ? [...draft.frames] : reuseFront ? [result] : [];
      for (let i = frames.length; i < count; i++) {
        if (stop.current) break;
        const { angle, source } = views[i];
        const payload = {
          task: "tryOn",
          model: "photo",
          person: await jpeg(avatar[source], 1080),
          angle,
          garments,
        };
        if (i > 0) payload.front = await jpeg(frames[0], 768);
        if (JSON.stringify(payload).length > 4000000)
          throw Error("照片總容量太大，請減少單品。");
        if (stop.current) break;
        const { imageDataUrl } = await request(payload);
        if (!imageDataUrl) throw Error("沒有收到試穿照，請稍後繼續。");
        frames.push(await jpeg(imageDataUrl, 1200));
        const next = { key, count, items: itemKey, frames: [...frames] };
        setProgress({ done: frames.length });
        if (frames.length === count) {
          setSaved(null);
          finish(frames);
          await deleteFullImage(draftKey).catch(() => {});
        } else {
          setSaved(next);
          try {
            await saveFullImage(draftKey, next);
          } catch {
            throw Error(
              "無法儲存進度，已完成的角度暫留在本頁，請確認裝置空間。",
            );
          }
        }
      }
    } catch (err) {
      setError(err.message || "生成中斷，請稍後繼續。");
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }

  return (
    <div className="spin-job">
      {avatar === null && (
        <button className="solid" onClick={openAvatar}>
          建立我的數位分身
        </button>
      )}
      {avatar === undefined && !error && <small>正在讀取分身…</small>}
      {avatar && (
        <>
          {result ? (
            <details>
              <summary>再看免費本機預覽</summary>
              <LocalFit items={items} frames={avatar} />
            </details>
          ) : (
            <LocalFit items={items} frames={avatar} />
          )}
          {!Array.isArray(result) && (
            <button
              className="solid"
              disabled={!enabled || busy || items.length > 12}
              onClick={() => generateFront(avatar[0])}
            >
              {result
                ? "Gemini 重新生成正面 1 張"
                : "確認搭配 · Gemini 精修正面 1 張"}
            </button>
          )}
          <details className="ai-options" open={!!saved || !!progress}>
            <summary>Gemini 多角度精修 · 另計張數</summary>
            <div className="try-modes">
              {frameCounts(avatar.length).map((n) => (
                <button
                  key={n}
                  disabled={busy}
                  aria-pressed={count === n}
                  onClick={() => {
                    setCount(n);
                    setError("");
                  }}
                >
                  {n} 視角
                </button>
              ))}
            </div>
            <small>
              每 {360 / count}° 一張，共 {count}{" "}
              張。側面和背面的花紋可能與實物不同。只保留最近一組未完成進度。
            </small>
            {reuseFront && (
              <small>沿用本次的正面照，只需補 {count - 1} 張。</small>
            )}
            {draft && (
              <div className="angle-preview" aria-label="已生成的角度">
                {draft.frames.map((src, i) => (
                  <figure key={i}>
                    <img
                      src={src}
                      alt={"試穿角度 " + (i * 360) / count + "°"}
                    />
                    <figcaption>{(i * 360) / count}°</figcaption>
                  </figure>
                ))}
              </div>
            )}
            {done > 0 && (
              <div className="spin-progress" role="status">
                <progress value={done} max={count} />
                {done} / {count} 已完成
              </div>
            )}
            {progress ? (
              <button
                className="solid"
                disabled={pausing}
                onClick={() => {
                  stop.current = true;
                  setPausing(true);
                }}
              >
                {pausing ? "正在暫停…" : "正在生成 · 完成本張後暫停"}
              </button>
            ) : (
              <button
                disabled={!enabled || busy || items.length > 12}
                className="solid"
                onClick={generate}
              >
                {done
                  ? "繼續生成剩餘 " + (count - done) + " 張"
                  : result
                    ? "重新生成 360° 試穿"
                    : "生成 360° 試穿"}
              </button>
            )}
            {draft && !busy && (
              <button
                className="try-spin"
                onClick={async () => {
                  if (
                    !window.confirm(
                      "刪除這組未完成的試穿照？已收藏的穿搭會保留。",
                    )
                  )
                    return;
                  try {
                    await deleteFullImage(draftKey);
                    setSaved(null);
                    setError("");
                  } catch {
                    setError("刪除進度失敗，請重試。");
                  }
                }}
              >
                清除未完成進度
              </button>
            )}
          </details>
        </>
      )}
      {error && <small role="alert">{error}</small>}
    </div>
  );
}
