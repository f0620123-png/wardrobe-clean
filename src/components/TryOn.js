import React, { useState, useEffect, useRef } from "react";
import { loadFullImage } from "../db";

import { jpeg } from "../lib/spin";
import { SpinViewer } from "./Turntable";
import LocalFit from "./LocalFit";
import SpinTryOn from "./SpinTryOn";

function Look({ image }) {
  return Array.isArray(image) ? (
    <div className="spin look-ring">
      <SpinViewer frames={image} />
      <small>360° AI 試穿 · {image.length} 視角</small>
    </div>
  ) : (
    <figure className="look-photo">
      <img src={image} alt="整套試穿照" />
      <figcaption>AI 合成試穿 · 版型與細節僅供參考</figcaption>
    </figure>
  );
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
  if (small)
    return <img src={Array.isArray(image) ? image[0] : image} alt="試穿紀錄" />;
  const virtual = String(id).startsWith("model-");
  if (virtual || String(id).startsWith("flat-"))
    return (
      <figure className="look-photo">
        <img src={image} alt={virtual ? "虛擬模特穿搭圖" : "平面穿搭圖"} />
        <figcaption>
          {virtual ? "虛擬模特" : "平面 2D"} ·{" "}
          <a
            href={image}
            download={virtual ? "虛擬模特穿搭.jpg" : "我的平面穿搭.jpg"}
          >
            下載圖片
          </a>
        </figcaption>
      </figure>
    );
  return <Look image={image} />;
}

export default function TryOn({
  subject,
  setSubject,
  store,
  items,
  enabled,
  request,
  result,
  update,
  wear,
  save,
  saved,
  openAvatar,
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
  async function generate(photo = person) {
    if (busy || !enabled) return;
    if (
      !window.confirm(
        "將" +
          (photo ? "你的全身照和" : "") +
          items.length +
          " 件單品照片傳至 Gemini 生成 1 張試穿照，可能產生費用。確定傳送並生成？",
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
        model: photo ? "photo" : model,
        ...(model === "spin" ? { angle: 0 } : {}),
        person: photo || undefined,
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
        <strong>
          {model === "spin" || person ? "全身試穿" : "虛擬模特穿搭"}
        </strong>
        <small>已選 {items.length} 件</small>
      </header>
      {result && (
        <>
          <Look image={result} />
          {Array.isArray(result) && (
            <button className="solid" disabled={busy || saved} onClick={save}>
              {saved ? "已收藏 360° 穿搭" : "收藏 360° 穿搭"}
            </button>
          )}
          <button disabled={busy} className="solid" onClick={wear}>
            記錄到今天的穿搭日曆
          </button>
          {!Array.isArray(result) && (
            <a href={result} download="穿搭照">
              下載試穿照
            </a>
          )}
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
      {model === "spin" ? (
        <SpinTryOn
          key={JSON.stringify(items.map((i) => i.id))}
          items={items}
          busy={busy}
          setBusy={setBusy}
          enabled={enabled}
          request={request}
          openAvatar={openAvatar}
          generateFront={generate}
          result={result}
          finish={(frames) => {
            update(frames);
            requestAnimationFrame(() =>
              card.current?.scrollIntoView({ block: "start" }),
            );
          }}
        />
      ) : (
        <>
          <LocalFit
            key={JSON.stringify([model, items.map((i) => i.id)])}
            store={store}
            busy={busy}
            items={items}
            model={model}
            frames={person ? [person] : undefined}
          />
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
            onClick={() => generate()}
          >
            {working
              ? "正在生成全身照…"
              : result
                ? "Gemini 重新生成 1 張"
                : "確認搭配 · Gemini 精修 1 張"}
          </button>
        </>
      )}
      <small>
        {!enabled
          ? "免費預覽免金鑰。要精修時，請到「設定」填入 Gemini API 金鑰。"
          : items.length > 12
            ? "一次最多試穿 12 件。"
            : "確認後才會傳送所選照片到 Gemini，可能產生費用。"}{" "}
      </small>
      {error && <small role="alert">{error}</small>}
    </section>
  );
}
