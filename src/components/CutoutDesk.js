import ItemFields from "./ItemFields";
import {identify,rename,applyFields} from "../lib/naming";
import {combineType,longSleeves} from "../lib/garmentShape";
import {predictProduct} from "../lib/productVision";
import {photoType} from "../lib/photoType";
import {storageError} from "../db";
import QuickCut from "./QuickCut";
import React, { useRef, useState, useEffect } from "react";
import { selectRegion } from "../lib/selection";
import { mask } from "../lib/cutout";

// Group similar colors and average the largest cluster, ignoring transparency.
export function dominant(pixels) {
  const groups = new Map();
  let best;
  const step = Math.max(1, Math.floor(pixels.length / 80000)) * 4;
  for (let i = 0; i < pixels.length; i += step) {
    if (pixels[i + 3] < 180) continue;
    const key =
      (pixels[i] >> 5) * 64 + (pixels[i + 1] >> 5) * 8 + (pixels[i + 2] >> 5);
    const group = groups.get(key) || { count: 0, sum: [0, 0, 0] };
    groups.set(key, group);
    group.count++;
    for (let c = 0; c < 3; c++) group.sum[c] += pixels[i + c];
    if (!best || group.count > best.count) best = group;
  }
  return best
    ? "#" +
        best.sum
          .map((n) =>
            Math.round(n / best.count)
              .toString(16)
              .padStart(2, "0"),
          )
          .join("")
    : null;
}

export async function sampleItem(url) {
  const img = new Image();
  img.src = url;
  await img.decode();
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 320 / Math.max(img.naturalWidth, img.naturalHeight));
  const w = (canvas.width = Math.max(1, Math.round(img.naturalWidth * scale)));
  const h = (canvas.height = Math.max(1, Math.round(img.naturalHeight * scale)));
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0, w, h);
  const pixels = ctx.getImageData(0, 0, w, h).data;
  const original=pixels.slice();
  let color,cut="",shape=null;
  try {
    // Ignore the translucent fringe when measuring sleeve and hood positions.
    for(let i=3;i<pixels.length;i+=4) if(pixels[i]<100) pixels[i]=0;
    const box=mask(pixels, w, h, 32);
    color=dominant(pixels);
    cut=photoType(pixels,w,box,color,original);
    shape=longSleeves(pixels,w,box);
  } catch {
    color=dominant(ctx.getImageData(w/4,h/4,Math.max(1,w/2),Math.max(1,h/2)).data);
  }
  if(shape?.knit||cut==="皮帶"||cut.endsWith("短袖 T 恤")||(shape?.hooded&&shape.placket)){
    return {dominant:color,shape:combineType(cut,shape)};
  }
  const ranked=await predictProduct(canvas).catch(()=>[]);
  return {dominant:color,shape:combineType(cut,shape,ranked)};
}

function previewMask(img, canvas, points, strength) {
  const scale = Math.min(
    1,
    720 / Math.max(img.naturalWidth, img.naturalHeight),
  );
  const w = (canvas.width = Math.max(1, Math.round(img.naturalWidth * scale)));
  const h = (canvas.height = Math.max(
    1,
    Math.round(img.naturalHeight * scale),
  ));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);
  const frame = ctx.getImageData(0, 0, w, h);
  const seeds = points.map(([x, y, remove]) => [
    Math.floor((x * w) / img.naturalWidth),
    Math.floor((y * h) / img.naturalHeight),
    remove,
  ]);
  const selected = selectRegion(frame.data, w, h, seeds, strength);
  frame.data.fill(0);
  for (let i = 0; i < selected.length; i++) {
    if (selected[i]) {
      frame.data[i * 4 + 1] = 135;
      frame.data[i * 4 + 2] = 115;
      frame.data[i * 4 + 3] = 255;
    }
  }
  ctx.putImageData(frame, 0, 0);
}

function extract(img, points, selection) {
  const scale = Math.min(
    1,
    4000 / Math.max(img.naturalWidth, img.naturalHeight),
  );
  const w = Math.round(img.naturalWidth * scale),
    h = Math.round(img.naturalHeight * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!selection) {
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x * scale, y * scale);
    ctx.closePath();
    ctx.clip("evenodd");
  }
  ctx.drawImage(img, 0, 0, w, h);
  if (selection) {
    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(selection, 0, 0, w, h);
  }
  const frame = ctx.getImageData(0, 0, w, h);
  const data = frame.data;
  let left = w,
    right = -1,
    top = h,
    bottom = -1;
  for (let i = 0; i < w * h; i++) {
    if (!data[i * 4 + 3]) continue;
    const x = i % w,
      y = Math.floor(i / w);
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  if (right - left < 3 || bottom - top < 3)
    throw Error("選取範圍太小，請重新圈選。");
  canvas.width = right - left + 3;
  canvas.height = bottom - top + 3;
  ctx.putImageData(frame, 1 - left, 1 - top);
  const image = canvas.toDataURL("image/png");
  if (!image.startsWith("data:image/png"))
    throw Error("圖片過大，請先裁小照片。");
  return {
    image,
    dominant: dominant(data) || "#888888",
    size: canvas.width + " × " + canvas.height,
  };
}

export default function CutoutDesk({ save, back, onBusy }) {
  const photo = useRef();
  const [src, setSrc] = useState("");
  const [name, setName] = useState("");
  const [pieces, setPieces] = useState([]);
  const [points, setPoints] = useState([]);
  const [manual, setManual] = useState(false);
  const [strength, setStrength] = useState(50);
  const [remove, setRemove] = useState(false);
  const overlay = useRef(null);
  const result = useRef(null);
  const [ready, setReady] = useState(false);
  const [large, setLarge] = useState(false);
  useEffect(() => {
    if (manual || !points.length || !overlay.current) return;
    setReady(false);
    const request = requestAnimationFrame(() => {
      try {
        previewMask(photo.current, overlay.current, points, strength);
        setReady(true);
      } catch {
        setError("無法預覽選區，請改用手動描邊。");
      }
    });
    return () => cancelAnimationFrame(request);
  }, [points, manual, strength]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  function load(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setSrc(reader.result);
      setName(file.name.replace(/\.[^.]+$/, ""));
      setError("");
    };
    reader.onerror = () => setError("讀取失敗，請重選照片。");
    reader.readAsDataURL(file);
  }
  async function appendPiece(piece) {
    const sample=await sampleItem(piece.image);
    const color=sample.dominant||piece.dominant||"#888888";
    const suggestion = identify(pieces.length?"":name,{},color,sample.shape);
    setPieces([
      ...pieces,
      {
        ...piece,dominant:color,
        ...suggestion,season:"四季",thickness:3,
        style: "休閒",
      },
    ]);
    setPoints([]);
    setRemove(false);
    requestAnimationFrame(() =>
      result.current?.scrollIntoView({ block: "center" }),
    );
    setError("");
  }
  async function add() {
    try {
      const piece = extract(
        photo.current,
        points,
        manual ? null : overlay.current,
      );
      await appendPiece(piece);
    } catch (e) {
      setError(e.message);
    }
  }
  function change(i, patch) {
    setPieces(pieces.map((p, j) => (j === i ? { ...p, ...applyFields(p,patch) } : p)));
  }
  async function confirm() {
    setBusy(true);
    try {
      await save(pieces, src);
    } catch (err) {
      setBusy(false);
      setError(storageError(err)+" 可先逐件下載 PNG。");
    }
  }
  return (
    <main className="desk">
      <header className="page-heading">
        <h1>智慧摳圖</h1>
        <button className="pill" disabled={busy} onClick={back}>
          回衣櫥
        </button>
      </header>
      <fieldset disabled={busy}>
        {!src ? (
          <>
            <label>
              選一張單品或穿搭照
              <input
                type="file"
                accept="image/*"
                onChange={(e) => load(e.target.files[0])}
              />
            </label>
            <p>只在本機處理。適合單件去背，或從一張照片分別取出多件單品。</p>
          </>
        ) : (
          <>
            <QuickCut
              source={() => src}
              disabled={busy}
              onBusy={(value) => {
                setBusy(value);
                onBusy(value);
              }}
              onApply={async ({ image, size }, soften) =>
                appendPiece({
                  image,
                  size,
                  processed: soften ? "已修邊、淡化皺摺" : "已修邊",
                })
              }
            />
            <div className="switch">
              {["點選單件", "手動描邊"].map((m, i) => (
                <button
                  key={m}
                  aria-pressed={manual === !!i}
                  onClick={() => {
                    setRemove(false);
                    setManual(!!i);
                    setPoints([]);
                    setError("");
                  }}
                >
                  {m}
                </button>
              ))}
            </div>
            <p>
              {manual
                ? "沿著衣物邊緣依序點選至少三點，自動連回起點。"
                : "點一下衣服中央，綠色是要保留的範圍。漏選時點衣物補上，多選時切換「排除背景」再點背景。"}
            </p>
            {!manual && (
              <div className="switch">
                <button aria-pressed={!remove} onClick={() => setRemove(false)}>
                  ＋ 保留衣物
                </button>
                <button
                  disabled={!points.length}
                  aria-pressed={remove}
                  onClick={() => setRemove(true)}
                >
                  － 排除背景
                </button>
              </div>
            )}
            <div
              className="trace"
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect(),
                  img = photo.current;
                if (!img.naturalWidth || busy) return;
                const point = [
                  Math.min(
                    img.naturalWidth - 1,
                    Math.floor(
                      ((e.clientX - rect.left) * img.naturalWidth) / rect.width,
                    ),
                  ),
                  Math.min(
                    img.naturalHeight - 1,
                    Math.floor(
                      ((e.clientY - rect.top) * img.naturalHeight) /
                        rect.height,
                    ),
                  ),
                ];
                setReady(false);
                setPoints([...points, manual ? point : [...point, remove]]);
                setError("");
              }}
            >
              <img
                ref={photo}
                draggable={false}
                onLoad={(e) =>
                  setLarge(
                    Math.max(e.target.naturalWidth, e.target.naturalHeight) >
                      4000,
                  )
                }
                src={src}
                alt="待選取的衣物"
                onError={() => {
                  setSrc("");
                  setError("無法解碼，請改用 JPG 或 PNG。");
                }}
              />
              {!manual && !!points.length && <canvas ref={overlay} />}
              {!!points.length && (
                <svg
                  viewBox={`0 0 ${photo.current.naturalWidth} ${photo.current.naturalHeight}`}
                >
                  {manual && (
                    <polygon
                      points={points.join(" ")}
                      fill="#f0c59655"
                      stroke="white"
                      strokeWidth="2"
                      vectorEffect="non-scaling-stroke"
                    />
                  )}
                  {points.map(([x, y, negative], i) => (
                    <circle
                      key={i}
                      cx={x}
                      cy={y}
                      r={photo.current.naturalWidth / 48}
                      fill={negative ? "#be3543" : "#006953"}
                      stroke="white"
                      vectorEffect="non-scaling-stroke"
                    />
                  ))}
                </svg>
              )}
            </div>
            {!manual && (
              <label>
                收窄選區 {strength}
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={strength}
                  onChange={(e) => {
                    setReady(false);
                    setStrength(+e.target.value);
                  }}
                />
              </label>
            )}
            {large && <p>大圖匯出長邊最多 4000 像素，入庫保留原檔。</p>}
            <div className="action-row">
              <button
                onClick={() => {
                  setReady(false);
                  if (points.length === 1) setRemove(false);
                  setPoints(points.slice(0, -1));
                }}
                disabled={!points.length}
              >
                復原一點
              </button>
              <button
                className="solid"
                onClick={add}
                disabled={manual ? points.length < 3 : !points.length || !ready}
              >
                {manual && points.length < 3
                  ? "再點 " + (3 - points.length) + " 點"
                  : !points.length
                    ? "先點照片上的衣物"
                    : !manual && !ready
                      ? "預覽中…"
                      : "取出單品"}
              </button>
              {!pieces.length && (
                <button
                  onClick={() => {
                    setPoints([]);
                    setRemove(false);
                    setSrc("");
                  }}
                >
                  換照片
                </button>
              )}
            </div>
          </>
        )}
        {pieces.length > 0 && (
          <p>
            檢查邊緣、孔洞與殘留背景。可繼續在上方選下一件，或確認後一起入庫。
          </p>
        )}
        {pieces.map((p, i) => (
          <article key={i} ref={i === pieces.length - 1 ? result : null}>
            <a href={p.image} download={p.name + ".png"}>
              <img className="photo-check" alt={p.name} src={p.image} />
              {p.processed && (
                <small>
                  {p.processed}
                  <br />
                </small>
              )}
              下載 PNG
              <br />
              {p.size}
            </a>
            <div>
              <input
                aria-label="品名"
                value={p.name}
                onChange={(e) => change(i, rename(p,e.target.value))}
              />
              <label>
                主色
                <input
                  type="color"
                  value={p.dominant}
                  onChange={(e) => change(i, { dominant: e.target.value })}
                />
              </label>
              <button
                onClick={() => setPieces(pieces.filter((_, j) => j !== i))}
              >
                移除此件
              </button>
            </div>
            <ItemFields value={p} change={patch=>change(i,patch)}/>
          </article>
        ))}
        {error && <p role="alert">{error}</p>}
        {!!pieces.length && (
          <button
            className="solid"
            disabled={pieces.some((p) => !p.name.trim())}
            onClick={confirm}
          >
            {busy ? "儲存中…" : "確認入庫 " + pieces.length + " 件"}
          </button>
        )}
      </fieldset>
    </main>
  );
}
