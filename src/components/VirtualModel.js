import React, { useEffect, useRef, useState } from "react";
import models from "../models.png";
import { modelBox } from "../lib/virtual";
import { drape } from "../lib/garment";

async function decode(src) {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}

function paint(canvas, base, male, layers, settings) {
  const ctx = canvas.getContext("2d");
  ctx.setTransform(12, 0, 0, 12, 150, 0);
  ctx.fillStyle = "white";
  ctx.fillRect(-12.5, 0, 75, 100);
  const half = base.naturalWidth / 2;
  ctx.drawImage(
    base,
    male ? half : 0,
    0,
    half,
    base.naturalHeight,
    0,
    0,
    50,
    100,
  );
  for (const { img, box, item } of layers) {
    const adjust = settings[item.id] || {};
    const w = (box.width * (adjust.width ?? 100)) / 100,
      h = (box.height * (adjust.height ?? 100)) / 100;
    const x = box.x - w / 2 + (adjust.x || 0),
      y = box.y + (adjust.y || 0);
    ctx.save();
    ctx.shadowColor = "rgba(40,22,10,.19)";
    ctx.shadowOffsetY = 4;
    ctx.shadowBlur = 6;
    ctx.drawImage(img, x, y, w, h);
    ctx.restore();
  }
}

export default function VirtualModel({
  items,
  model,
  settings,
  report,
  prepare,
  store,
  busy,
}) {
  const canvas = useRef(null);
  const [art, setArt] = useState(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const male = model === "male";
  const key = JSON.stringify(
    items.map((item) => [
      item.id,
      item.category,
      item.name,
      !!settings[item.id]?.smart,
    ]),
  );
  const signature = JSON.stringify([model, key, settings]);
  const [selection] = useState(items);
  useEffect(() => {
    let live = true;
    setError("");
    setArt(null);
    async function load() {
      const base = await decode(models);
      const layers = [];
      const smartIds = new Set(
        JSON.parse(key)
          .filter((row) => row[3])
          .map((row) => row[0]),
      );
      for (const item of selection) {
        if (!live) return;
        const box = modelBox(item, male);
        const smart = smartIds.has(item.id);
        const { source, message } = await prepare(item, smart);
        if (!live) return;
        const img = await decode(source ? drape(source, box) : item.image);
        layers.push({ item, box, img });
        if (live) report(item.id, message);
      }
      if (live)
        setArt({ base, layers: layers.sort((a, b) => a.box.z - b.box.z) });
    }
    load().catch(() => {
      if (live) setError("無法載入模特或衣物，請重新選取。");
    });
    return () => {
      live = false;
    };
  }, [selection, male, key, report, prepare]);
  useEffect(() => {
    if (art) paint(canvas.current, art.base, male, art.layers, settings);
  }, [art, male, settings]);
  async function output(action) {
    try {
      const url = canvas.current.toDataURL("image/jpeg", 0.94);
      if (!url.startsWith("data:image/jpeg")) throw Error();
      if (action === "download") {
        const a = document.createElement("a");
        a.href = url;
        a.download = "虛擬模特穿搭.jpg";
        a.click();
      } else if (await store(action === "today", url, "model"))
        setSaved(signature);
    } catch {
      setError("無法輸出圖片，請確認裝置空間。");
    }
  }
  return (
    <>
      <div className="fit-single virtual-stage">
        <canvas
          ref={canvas}
          hidden={!art}
          width="900"
          height="1200"
          aria-label={(male ? "男" : "女") + "模特穿搭"}
        />
        {!art && !error && <small role="status">正在為模特試穿…</small>}
      </div>
      {error && <small role="alert">{error}</small>}
      <div className="virtual-actions">
        <button
          disabled={!art || busy || saved === signature}
          onClick={() => output("save")}
        >
          {saved === signature ? "已收藏" : "收藏模特穿搭"}
        </button>
        <button disabled={!art || busy} onClick={() => output("download")}>
          下載穿搭圖
        </button>
      </div>
      <button
        disabled={!art || busy}
        className="try-spin"
        onClick={() => output("today")}
      >
        記錄模特穿搭到日曆
      </button>
    </>
  );
}
