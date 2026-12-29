import React, { useEffect, useRef, useState } from "react";
import { Download, RotateCcw } from "lucide-react";
import { loadFullImage } from "../db";
import { cutout } from "../lib/cutout";
import { arrange, fitCell } from "../lib/flat";
import "./flat.css";

const papers = {
  純白: "#ffffff",
  燕麥: "#f3ede3",
  霧灰: "#e6e8ea",
  炭黑: "#302e2d",
};

async function prepare(item) {
  const src = (await loadFullImage(item.id).catch(() => null)) || item.image;
  const img = new Image();
  try {
    img.src = await cutout(src, 32, item.category === "包包");
    await img.decode();
  } catch {
    img.src = src;
    await img.decode();
  }
  return img;
}

export default function FlatLay({ items, store, busy, draft, outfitKey }) {
  const initial = draft.current?.key === outfitKey ? draft.current : {};
  const [images, setImages] = useState(null);
  const [error, setError] = useState("");
  const [paper, setPaper] = useState(initial.paper || "#ffffff");
  const [positions, setPositions] = useState(initial.positions || {});
  const [selected, select] = useState(null);
  const [saved, setSaved] = useState("");
  useEffect(() => {
    draft.current = { key: outfitKey, positions, paper };
  }, [draft, outfitKey, positions, paper]);
  const drag = useRef();
  // The parent keys this board by the current selection.
  const [pieces] = useState(items);
  useEffect(() => {
    let active = true;
    async function load() {
      const photos = {};
      for (const piece of pieces) {
        photos[piece.id] = await prepare(piece);
        if (!active) return;
      }
      setImages(photos);
    }
    load().catch(() => {
      if (active) setError("有單品照片無法讀取，請重新選取。");
    });
    return () => {
      active = false;
    };
  }, [pieces]);
  const cells = arrange(pieces);
  const layers = images
    ? pieces.map((item) => ({
        item,
        img: images[item.id],
        z: positions[item.id]?.z || 0,
        ...fitCell(cells[item.id], images[item.id], positions[item.id]),
      }))
    : [];
  const signature = JSON.stringify([paper, positions]);
  function move(id, change) {
    setPositions((old) => ({
      ...old,
      [id]: {
        ...old[id],
        ...change,
        z: 1 + Math.max(0, ...Object.values(old).map((p) => p.z)),
      },
    }));
  }
  function render() {
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 1500;
    const ctx = canvas.getContext("2d");
    ctx.scale(1.2, 1.2);
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, 1000, 1250);
    ctx.shadowColor = "rgba(60,40,28,.13)";
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 8;
    for (const { img, x, y, w, h } of [...layers].sort((a, b) => a.z - b.z))
      ctx.drawImage(img, x, y, w, h);
    const url = canvas.toDataURL("image/jpeg", 0.94);
    canvas.width = 0;
    if (!url.startsWith("data:image/jpeg")) throw Error();
    return url;
  }
  async function output(kind) {
    try {
      const src = render();
      if (kind === "download") {
        const a = document.createElement("a");
        a.href = src;
        a.download = "我的平面穿搭.jpg";
        a.click();
      } else if (await store(kind === "today", src)) setSaved(signature);
    } catch {
      setError("圖片輸出失敗，請稍後重試。");
    }
  }
  return (
    <section className="try-on flat">
      <header>
        <strong>平面穿搭</strong>
        <small>{pieces.length} 件單品</small>
      </header>
      <div
        className="flat-board"
        style={{ background: paper }}
        onClick={(e) => {
          if (e.target === e.currentTarget) select(null);
        }}
      >
        {!images && <small>{error || "正在整理單品…"}</small>}
        {layers.map(({ item, img, x, y, w, h, z }) => (
          <button
            key={item.id}
            aria-label={item.name}
            aria-pressed={item.id === selected}
            style={{
              zIndex: z,
              left: x / 10 + "%",
              top: y / 12.5 + "%",
              width: w / 10 + "%",
              height: h / 12.5 + "%",
            }}
            onClick={() => select(item.id)}
            onPointerDown={(e) => {
              if (!e.isPrimary || e.button !== 0) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              select(item.id);
              drag.current = {
                id: e.pointerId,
                x: e.clientX,
                y: e.clientY,
                cx: x + w / 2,
                cy: y + h / 2,
                ratio: 1000 / e.currentTarget.parentElement.clientWidth,
              };
            }}
            onPointerMove={(e) => {
              const d = drag.current;
              if (d?.id === e.pointerId)
                move(item.id, {
                  x: d.cx + (e.clientX - d.x) * d.ratio,
                  y: d.cy + (e.clientY - d.y) * d.ratio,
                });
            }}
            onLostPointerCapture={() => {
              drag.current = null;
            }}
          >
            <img alt="" draggable={false} src={img.src} />
          </button>
        ))}
      </div>
      <div className="flat-tools">
        {Object.entries(papers).map(([label, color]) => (
          <button
            key={color}
            aria-label={label + "背景"}
            aria-pressed={paper === color}
            style={{ background: color }}
            onClick={() => setPaper(color)}
          />
        ))}
        <button
          onClick={() => {
            setPositions({});
            select(null);
          }}
        >
          <RotateCcw size={15} />
          重排
        </button>
      </div>
      {selected != null ? (
        <label className="flat-size">
          大小
          <input
            type="range"
            min="40"
            max="180"
            value={Math.round((positions[selected]?.scale || 1) * 100)}
            onChange={(e) => move(selected, { scale: +e.target.value / 100 })}
          />
          <button onClick={() => select(null)}>完成</button>
        </label>
      ) : (
        <small>拖曳單品移動，點一下調整大小。免費在本機製作。</small>
      )}
      {images && error && <small role="alert">{error}</small>}
      <div className="flat-actions">
        <button
          disabled={!images || busy || saved === signature}
          className="solid"
          onClick={() => output("save")}
        >
          {saved === signature ? "已收藏" : "收藏平面圖"}
        </button>
        <button disabled={!images || busy} onClick={() => output("download")}>
          <Download size={16} />
          下載圖片
        </button>
      </div>
      <button
        disabled={!images || busy}
        className="try-spin"
        onClick={() => output("today")}
      >
        記錄到今天的穿搭日曆
      </button>
    </section>
  );
}
