import React, { useState, useEffect, useRef } from "react";
import { loadFullImage } from "../db";

async function jpeg(src, size) {
  const img = new Image();
  img.src = src;
  await img.decode();
  const ratio = Math.min(1, size / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.width * ratio));
  canvas.height = Math.max(1, Math.round(img.height * ratio));
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.85);
}

export function SavedLook({ id, fallback = null, small = false }) {
  const [image, setImage] = useState();
  useEffect(() => {
    let active = true;
    setImage(null);
    loadFullImage(id)
      .then((src) => {
        if (active) setImage(src);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [id]);
  if (!image) return fallback;
  if (small) return <img src={image} alt="試穿紀錄" />;
  return (
    <figure className="look-photo">
      <img src={image} alt="整套試穿照" />
      <figcaption>AI 合成試穿</figcaption>
    </figure>
  );
}

export default function TryOn({
  subject,
  setSubject,
  items,
  enabled,
  request,
  result,
  update,
  wear,
  busy,
  setBusy,
}) {
  const { model, person } = subject;
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);
  const file = useRef(null);
  const card = useRef(null);
  function change(next, photo = "") {
    if (model === next && person === photo) return;
    setSubject({ model: next, person: photo });
    update(null);
    setError("");
  }
  async function choose(source) {
    if (!source) return;
    let url;
    try {
      if (source === "spin") {
        const frames = await loadFullImage("turntable-v1");
        if (!frames?.[0])
          throw Error("還沒有 360° 照片，請先選一張正面全身照。");
        change("photo", frames[0]);
      } else {
        url = URL.createObjectURL(source);
        change("photo", await jpeg(url, 1200));
      }
    } catch (err) {
      setError(err.message || "照片讀取失敗");
    } finally {
      if (url) URL.revokeObjectURL(url);
    }
  }
  async function generate() {
    if (busy || !enabled) return;
    if (
      !window.confirm(
        "將" +
          (person ? "你的全身照和" : "") +
          items.length +
          " 件單品照片傳至 Gemini 生成試穿照。請先確認帳戶有免費圖片額度，費用不明請取消。確認免費並同意傳送？",
      )
    )
      return;
    setWorking(true);
    setBusy(true);
    setError("");
    try {
      const garments = [];
      for (const item of items) {
        const src = (await loadFullImage(item.id)) || item.image;
        garments.push({
          category: item.category,
          image: await jpeg(src, items.length > 7 ? 512 : 768),
        });
      }
      const payload = {
        task: "tryOn",
        model,
        person: person || undefined,
        garments,
      };
      if (JSON.stringify(payload).length > 4000000)
        throw Error("照片總容量太大，請減少單品。");
      const { imageDataUrl } = await request(payload);
      if (!imageDataUrl) throw Error("沒有收到試穿照，請稍後再試。");
      const img = new Image();
      img.src = imageDataUrl;
      await img.decode();
      update(imageDataUrl);
      requestAnimationFrame(() =>
        card.current?.scrollIntoView({ block: "start" }),
      );
    } catch (err) {
      setError(err.message || "試穿失敗，請稍後再試。");
    } finally {
      setWorking(false);
      setBusy(false);
    }
  }
  return (
    <section ref={card} className="try-on">
      <header>
        <strong>全身試穿</strong>
        <small>已選 {items.length} 件</small>
      </header>
      {result && (
        <>
          <figure className="look-photo">
            <img src={result} alt="整套試穿照" />
            <figcaption>AI 合成試穿 · 版型與細節僅供參考</figcaption>
          </figure>
          <button disabled={busy} className="solid" onClick={wear}>
            記錄到今天的穿搭日曆
          </button>
          <a href={result} download="穿搭照">
            下載試穿照
          </a>
        </>
      )}
      <div className="try-items">
        {items.map((item) => (
          <img key={item.id} src={item.image} alt={item.name} />
        ))}
      </div>
      <div className="try-modes">
        <button
          disabled={busy}
          aria-pressed={model === "female"}
          onClick={() => change("female")}
        >
          女模特
        </button>
        <button
          disabled={busy}
          aria-pressed={model === "male"}
          onClick={() => change("male")}
        >
          男模特
        </button>
        <button
          disabled={busy}
          aria-pressed={model === "photo"}
          onClick={() => file.current.click()}
        >
          我的全身照
        </button>
      </div>
      <input
        hidden
        ref={file}
        type="file"
        accept="image/*"
        onChange={(e) => {
          choose(e.target.files[0]);
          e.target.value = "";
        }}
      />
      {person && <img className="try-person" src={person} alt="試穿人物原照" />}
      {person && (
        <button
          disabled={busy}
          className="try-spin"
          onClick={() => change("female")}
        >
          移除全身照
        </button>
      )}
      <button
        disabled={busy}
        className="try-spin"
        onClick={() => choose("spin")}
      >
        使用 360° 相簿的正面照
      </button>
      <button
        className="solid"
        disabled={!enabled || busy || items.length > 12}
        onClick={generate}
      >
        {working
          ? "正在生成全身照…"
          : result
            ? "重新生成試穿照"
            : "生成整套試穿照"}
      </button>
      <small>
        {!enabled
          ? "請到「設定」填入支援圖片生成的 Gemini API 金鑰。"
          : items.length > 12
            ? "一次最多試穿 12 件。"
            : "不用先去背。確認後才會把所選照片傳到 Gemini。"}{" "}
      </small>
      {error && <small role="alert">{error}</small>}
    </section>
  );
}
