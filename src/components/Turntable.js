import React, { useEffect, useRef, useState } from "react";
import { waitForFrame, readAvatar } from "../lib/avatarImport";
import sheet from "../look.png";
import { loadFullImage, saveFullImage, deleteFullImage } from "../db";

export const avatarKey = "turntable-v1";
const key = avatarKey;
const directions = ["正面", "左側", "背面", "右側"];
const angles = ["正面", "左前", "左側", "左後", "背面", "右後", "右側", "右前"];
const wrap = (n) => ((n % 360) + 360) % 360;

function snapshot(canvas, source, w, h) {
  if (!w || !h) throw Error("無法取得影像尺寸");
  const scale = Math.min(1, 1200 / Math.max(w, h));
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  canvas.getContext("2d").drawImage(source, 0, 0, canvas.width, canvas.height);
  const data = canvas.toDataURL("image/jpeg", 0.88);
  if (data === "data:,") throw Error("無法擷取畫面，請關閉其他分頁再試。");
  return data;
}

async function importFrames(files, progress) {
  if (files.length === 1 && /\.json$/i.test(files[0].name))
    return readAvatar(files[0], progress);
  const canvas = document.createElement("canvas");
  const frames = [];
  if (
    files.length === 1 &&
    (files[0].type.startsWith("video/") ||
      /\.(mp4|mov|m4v)$/i.test(files[0].name))
  ) {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    const url = URL.createObjectURL(files[0]);
    try {
      video.defaultMuted = true;
      video.setAttribute("aria-hidden", "true");
      video.style.cssText =
        "position:fixed;left:0;bottom:0;width:2px;height:2px;opacity:.01;pointer-events:none";
      document.body.appendChild(video);
      const start = async (src) => {
        video.src = src;
        video.load();
        // Muted playback asks mobile browsers to decode even when preload is ignored.
        video.play().catch(() => {});
        await waitForFrame(video);
        video.pause();
      };
      try {
        await start(url);
      } catch (error) {
        // Some WebKit versions fail range reads on file URLs. Limit the extra copy on phones.
        if (files[0].size > 12 * 1024 * 1024) throw error;
        video.pause();
        const data = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () =>
            reject(Error("讀取失敗，請先將影片下載到「檔案」再選取。"));
          reader.readAsDataURL(files[0]);
        });
        await start(data);
      }
      if (video.duration < 1) throw Error("請選擇完整轉一圈的影片。");
      for (let i = 0; i < 36; i++) {
        const target = (i * video.duration) / 36;
        if (
          Math.abs(video.currentTime - target) > 0.001 &&
          (i || video.currentTime > 0.05)
        ) {
          video.currentTime = target;
          await waitForFrame(video, target);
        }
        frames.push(
          snapshot(canvas, video, video.videoWidth, video.videoHeight),
        );
        progress(i + 1, 36);
      }
    } finally {
      video.pause();
      video.removeAttribute("src");
      video.load();
      video.remove();
      canvas.width = 0;
      URL.revokeObjectURL(url);
    }
  } else {
    if (
      files.length < 4 ||
      files.length > 72 ||
      files.length % 4 ||
      files.some((f) => !f.type.startsWith("image/"))
    )
      throw Error("請選 4 至 72 張照片，張數須為 4 的倍數，或單選一段影片。");
    files.sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { numeric: true }),
    );
    for (const file of files) {
      const img = new Image();
      const url = URL.createObjectURL(file);
      try {
        img.src = url;
        await img.decode();
        frames.push(snapshot(canvas, img, img.naturalWidth, img.naturalHeight));
        progress(frames.length, files.length);
      } finally {
        URL.revokeObjectURL(url);
      }
    }
  }
  return frames;
}

export default function Turntable({ onChoose, onReturn, hasOutfit, onReset }) {
  const [frames, setFrames] = useState(null);
  const [demo, setDemo] = useState(true);

  const [busy, setBusy] = useState("載入中…");
  const [notice, setNotice] = useState("");

  const input = useRef(null);
  const archive = useRef(null);
  useEffect(() => {
    let live = true;
    loadFullImage(key)
      .then((saved) => {
        if (live && saved?.length) {
          setFrames(saved);
          setDemo(false);
        }
      })
      .catch(() => {
        if (live) setNotice("瀏覽器無法讀取本機資料，仍可試看。");
      })
      .finally(() => {
        if (live) setBusy("");
      });
    return () => {
      live = false;
    };
  }, []);
  async function upload(event) {
    const files = Array.from(event.target.files);
    event.target.value = "";
    if (
      !files.length ||
      (frames && !window.confirm("匯入成功後會取代之前的全身照，繼續嗎？"))
    )
      return;
    setNotice("");
    setBusy("處理中…");
    try {
      const next = await importFrames(files, (i, n) =>
        setBusy("處理中 " + i + " / " + n),
      );
      try {
        await saveFullImage(key, next);
      } catch {
        throw Error("分身儲存失敗，請檢查裝置空間後重試。");
      }
      onReset();
      setFrames(next);
      setDemo(false);
    } catch (err) {
      setNotice(err.message);
    } finally {
      setBusy("");
    }
  }
  async function remove() {
    if (!window.confirm("刪除此瀏覽器內的全身照？")) return;
    try {
      await deleteFullImage(key);
      onReset();
      setFrames(null);
      setDemo(true);
      setNotice("");
    } catch {
      setNotice("刪除失敗，請再試一次。");
    }
  }
  const count = demo ? 8 : frames.length;
  return (
    <main className="spin">
      <header>
        <h1>我的數位分身</h1>
        <span>
          {demo ? "AI 示範" : "我的照片"} · {count} 視角
        </span>
      </header>
      <SpinViewer key={demo ? "demo" : "avatar"} frames={frames} demo={demo} />
      {frames && !demo && (
        <div className="avatar-next">
          <button disabled={!!busy} onClick={onChoose}>
            選擇衣物試穿
          </button>
          {hasOutfit && (
            <button disabled={!!busy} onClick={onReturn}>
              用目前搭配試穿
            </button>
          )}
        </div>
      )}
      <section>
        <b>MY LOOK　/　360°</b>
        <h2>建立 360° 分身</h2>
        <p>
          固定手機，從正面開始，依序露出左側、背面、右側，等速轉一圈回到正面。請保持頭和鞋子都在畫面內。
        </p>
        <p>
          選一段影片擷取 36 個角度，或選 4 至 72 張等角度照片（4
          的倍數）。照片按檔名數字排序，從 01 正面開始，最後不重複正面。
        </p>
        <input
          ref={input}
          type="file"
          hidden
          multiple
          accept="image/*,video/*"
          onChange={upload}
        />
        <button disabled={!!busy} onClick={() => input.current.click()}>
          {busy || "匯入影片或照片"}
        </button>
        <input
          ref={archive}
          type="file"
          hidden
          accept=".json,application/json"
          onChange={upload}
        />
        <button disabled={!!busy} onClick={() => archive.current.click()}>
          匯入分身檔
        </button>
        {frames && (
          <>
            <button
              disabled={!!busy}
              onClick={() => {
                setDemo(!demo);
              }}
            >
              {demo ? "看我的照片" : "看示範"}
            </button>
            <button disabled={!!busy} onClick={remove}>
              刪除我的照片
            </button>
          </>
        )}
        <p role="status">
          {notice ||
            "分身保存在本機，保留最近一組。選好衣物並確認傳送後，才會將選用的角度交給 Gemini 換裝。"}
        </p>
      </section>
    </main>
  );
}

export function SpinViewer({ frames, demo = false, renderFrame }) {
  const [angle, setAngle] = useState(0);
  const drag = useRef(null);
  const count = demo ? 8 : frames.length;
  const index = Math.round((angle * count) / 360) % count;
  const degrees = Math.round((index * 360) / count);
  const label =
    angles[Math.round((index * 8) / count) % 8] + " · " + degrees + "°";
  return (
    <div className="spin-viewer">
      <div
        className="spin-stage"
        role="img"
        aria-label={label}
        style={
          demo
            ? {
                backgroundImage: "url(" + sheet + ")",
                backgroundPosition:
                  ((index % 4) * 100) / 3 +
                  "% " +
                  Math.floor(index / 4) * 100 +
                  "%",
              }
            : {}
        }
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { id: e.pointerId, x: e.clientX, start: angle };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (d?.id === e.pointerId)
            setAngle(
              wrap(
                d.start +
                  ((e.clientX - d.x) * 360) / e.currentTarget.clientWidth,
              ),
            );
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
      >
        {!demo &&
          (renderFrame ? (
            renderFrame(frames[index], degrees)
          ) : (
            <img src={frames[index]} draggable={false} alt="" />
          ))}
        <span>{label}</span>
        <small>← 左右拖曳 360° →</small>
      </div>
      <input
        aria-label="旋轉角度"
        type="range"
        min="0"
        max="360"
        value={Math.round(angle)}
        aria-valuetext={label}
        onChange={(e) => setAngle(+e.target.value)}
        onKeyDown={(e) => {
          if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
            e.preventDefault();
            setAngle(
              wrap(((index + (e.key === "ArrowRight" ? 1 : -1)) * 360) / count),
            );
          }
        }}
      />
      <div className="spin-tabs">
        {directions.map((name, i) => (
          <button
            key={name}
            aria-pressed={Math.round((index * 4) / count) % 4 === i}
            onClick={() => setAngle(i * 90)}
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}
