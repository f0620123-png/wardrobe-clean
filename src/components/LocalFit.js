import React, { useEffect, useRef, useState } from "react";
import { SpinViewer } from "./Turntable";
import { loadFullImage } from "../db";
import { cutout } from "../lib/cutout";
import { autoCut } from "../lib/autoCut";
import { placement } from "../lib/fit";
import { outline, drape } from "../lib/garment";
import { detect } from "../lib/pose";

function LayerPhoto({ item, smart, onReady, box }) {
  const [source, setSource] = useState(null);
  const { legs, shoulderLine } = box;
  const image = React.useMemo(
    () => (source ? drape(source, { legs, shoulderLine }) : item.image),
    [source, legs, shoulderLine, item.image],
  );
  useEffect(() => {
    let live = true;
    async function prepare() {
      const src =
        (await loadFullImage(item.id).catch(() => null)) || item.image;
      if (!live) return;
      try {
        const next = smart
          ? (await autoCut(src, false)).image
          : await cutout(
              src,
              36,
              item.category === "包包" && !/手拿|腰包|後背/.test(item.name),
            );
        const shape = await outline(next);
        if (live) {
          setSource(shape);
          onReady(smart ? "已智慧去背" : "已快速去背");
        }
      } catch {
        if (live) {
          setSource(null);
          onReady("去背失敗，暫用原圖");
        }
      }
    }
    prepare();
    return () => {
      live = false;
    };
  }, [item.id, item.image, item.name, item.category, smart, onReady]);
  return (
    <image
      href={image || item.image}
      width="100%"
      height="100%"
      preserveAspectRatio="none"
    />
  );
}

const defaults = { x: 0, y: 0, width: 100, height: 100 };
function Layer({ item, box, settings, report }) {
  const ready = React.useCallback(
    (msg) => report(item.id, msg),
    [item.id, report],
  );
  const { x, y, width, height, smart } = { ...defaults, ...settings };
  const w = (box.width * width) / 100;
  return (
    <svg
      x={box.x + x - w / 2}
      y={box.y + y}
      width={w}
      height={(box.height * height) / 100}
    >
      <LayerPhoto box={box} item={item} smart={smart} onReady={ready} />
    </svg>
  );
}

function Form({ male }) {
  return (
    <g
      fill="#c8baab"
      transform={male ? "translate(-3 0) scale(1.1 1)" : "translate(0 0)"}
    >
      <ellipse cx="30" cy="10" rx="5.2" ry="6.8" />
      <path d="M27 14V17L19 20Q17 21 16 27L14 47Q14 53 17 50L21 29L23 40Q19 49 21 59L24 91L21 95Q20 97 28 96L30 55L32 96Q40 97 39 95L36 91L39 59Q41 49 37 40L39 29L43 50Q46 53 46 47L44 27Q43 21 41 20L33 17V14Z" />
    </g>
  );
}

function Scene({ src, angle, model, items, settings, cache, status, report }) {
  const [aspect, setAspect] = useState(0.6);
  const [detected, setDetected] = useState(null);
  const photo = useRef(null);
  useEffect(() => {
    if (!src) return;
    let active = true;
    const img = photo.current;
    status("定位中…");
    // Only run inference when the user settles on a frame.
    const timer = setTimeout(async () => {
      try {
        await img.decode();
        if (!active) return;
        if (!cache.has(src)) {
          const body = await detect(img);
          if (active) cache.set(src, body);
        }
        if (active) {
          setDetected({ src, body: cache.get(src) });
          status(
            cache.get(src) ? "已定位肩、髖與腳踝" : "使用預設比例，可手動微調",
          );
        }
      } catch {
        if (active) status("使用預設比例，可手動微調");
      }
    }, 130);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [src, cache, status]);
  const body = cache.get(src) || detected?.body || cache.values().next().value;
  const layers = React.useMemo(
    () =>
      items
        .map((item) => ({ item, box: placement(item, body, aspect, angle) }))
        .sort((a, b) => a.box.z - b.box.z),
    [items, body, aspect, angle],
  );
  return (
    <div className="fit-scene">
      {src && (
        <img
          ref={photo}
          draggable={false}
          alt=""
          src={src}
          onLoad={(e) =>
            setAspect(e.target.naturalWidth / e.target.naturalHeight)
          }
        />
      )}
      <svg viewBox={`0 0 ${aspect * 100} 100`} aria-label="本機穿搭預覽">
        {!src && <Form male={model === "male"} />}
        {layers.map(({ item, box }) => (
          <Layer
            key={item.id}
            item={item}
            box={box}
            settings={settings[item.id]}
            report={report}
          />
        ))}
      </svg>
    </div>
  );
}

export default function LocalFit({ items, frames, model }) {
  const [settings, setSettings] = useState({});
  const [messages, setMessages] = useState({});
  const report = React.useCallback(
    (id, msg) => setMessages((old) => ({ ...old, [id]: msg })),
    [],
  );
  const [index, select] = useState(0);
  const [status, setStatus] = useState("");
  const [cache] = useState(() => new Map());
  const item = items[index] || items[0],
    current = { ...defaults, ...settings[item.id] };
  function change(patch) {
    setSettings((old) => ({ ...old, [item.id]: { ...current, ...patch } }));
  }
  function scene(src, angle) {
    return (
      <Scene
        {...{ src, angle, model, items, settings, cache, report }}
        status={setStatus}
      />
    );
  }
  return (
    <div className="local-fit">
      <header>
        <b>免費本機預覽</b>
        <small>{frames ? status : "人偶示意"}</small>
      </header>
      {frames?.length > 1 ? (
        <div className="spin">
          <SpinViewer frames={frames} renderFrame={scene} />
        </div>
      ) : (
        <div className="fit-single">{scene(frames?.[0], 0)}</div>
      )}
      <small>
        照片留在裝置，不使用 Gemini。
        {frames?.length > 1 ? "側背面沿用同一張衣物圖。" : ""}
        僅供比較配色與長度。
      </small>
      <details>
        <summary>微調衣物與去背</summary>
        <div className="fit-controls">
          <select
            aria-label="調整單品"
            value={items.indexOf(item)}
            onChange={(e) => select(+e.target.value)}
          >
            {items.map((it, i) => (
              <option key={it.id} value={i}>
                {it.name} · {it.category}
              </option>
            ))}
          </select>
          <small role="status">{messages[item.id] || "處理衣物中…"}</small>
          <button
            aria-pressed={!!current.smart}
            onClick={() => {
              report(item.id, "處理衣物中…");
              change({ smart: !current.smart });
            }}
          >
            {current.smart ? "改回快速去背" : "本機智慧去背 · 首次約 15 MB"}
          </button>
          {[
            ["x", "左右"],
            ["y", "上下"],
            ["width", "寬度"],
            ["height", "長度"],
          ].map(([key, label], i) => (
            <label key={key}>
              {label}
              <input
                type="range"
                min={i < 2 ? -45 : 35}
                max={i < 2 ? 45 : 180}
                value={current[key]}
                onChange={(e) => change({ [key]: +e.target.value })}
              />
            </label>
          ))}
          <button onClick={() => change(defaults)}>重設這件的位置</button>
          <small>微調只影響預覽，AI 精修使用原始照片。</small>
        </div>
      </details>
    </div>
  );
}
