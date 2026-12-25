import React, { useRef, useState } from "react";
import { mask } from "../lib/cutout";

const categories = [
  "上衣",
  "下著",
  "外套",
  "鞋子",
  "包包",
  "飾品",
  "帽子",
  "內著",
  "配件",
];

export function inferCategory(name) {
  const rules = [
    [/外套|大衣|夾克|風衣|jacket|coat/i, "外套"],
    [/褲|裙|jeans|skirt|pants/i, "下著"],
    [/鞋|靴|shoe|boot/i, "鞋子"],
    [/包|bag/i, "包包"],
    [/帽|hat/i, "帽子"],
    [/項鍊|耳環|手環/, "飾品"],
  ];
  return rules.find(([match]) => match.test(name))?.[1] || "上衣";
}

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

export async function sampleColor(url) {
  const img = new Image();
  img.src = url;
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 100;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0, 100, 100);
  const pixels = ctx.getImageData(0, 0, 100, 100).data;
  try {
    mask(pixels, 100, 100, 32);
  } catch {
    return dominant(ctx.getImageData(25, 25, 50, 50).data);
  }
  return dominant(pixels);
}

function keepConnected(data, w, h, start) {
  const seen = new Uint8Array(w * h);
  const queue = new Uint32Array(w * h);
  let end = 0;
  function add(i) {
    if (seen[i] || !data[i * 4 + 3]) return;
    seen[i] = 1;
    queue[end++] = i;
  }
  add(start);
  if (!end) throw Error("選到背景了，請點選衣物內部或改用描邊。");
  for (let j = 0; j < end; j++) {
    const i = queue[j];
    if (i % w) add(i - 1);
    if (i % w < w - 1) add(i + 1);
    if (i >= w) add(i - w);
    if (i < w * (h - 1)) add(i + w);
  }
  for (let i = 0; i < w * h; i++) if (!seen[i]) data[i * 4 + 3] = 0;
}

function extract(img, points, strength) {
  const w = img.naturalWidth,
    h = img.naturalHeight;
  if (w * h > 17000000) throw Error("請先裁切至 1700 萬像素以內，再重新選取。");
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (points.length >= 3) {
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.clip("evenodd");
  }
  ctx.drawImage(img, 0, 0);
  const frame = ctx.getImageData(0, 0, w, h);
  const data = frame.data;
  if (points.length === 1) {
    mask(data, w, h, strength);
    keepConnected(data, w, h, points[0][1] * w + points[0][0]);
  }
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

export default function CutoutDesk({ save, back }) {
  const photo = useRef();
  const [src, setSrc] = useState("");
  const [name, setName] = useState("");
  const [pieces, setPieces] = useState([]);
  const [points, setPoints] = useState([]);
  const [manual, setManual] = useState(false);
  const [strength, setStrength] = useState(35);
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
  function add() {
    try {
      const piece = extract(photo.current, points, strength);
      const category = inferCategory(name);
      setPieces([
        ...pieces,
        {
          ...piece,
          category,
          name: pieces.length ? category + " " + (pieces.length + 1) : name,
          style: "休閒",
        },
      ]);
      setPoints([]);
      setError("");
    } catch (e) {
      setError(e.message);
    }
  }
  function change(i, patch) {
    setPieces(pieces.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  }
  async function confirm() {
    setBusy(true);
    try {
      await save(pieces, src);
    } catch {
      setBusy(false);
      setError("儲存失敗，請檢查空間。可先逐件下載 PNG。");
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
            <div className="switch">
              {["點選單件", "手動描邊"].map((m, i) => (
                <button
                  key={m}
                  aria-pressed={manual === !!i}
                  onClick={() => {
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
                : "適合背景素色、彼此分開的單品。點一下衣物內部。穿在身上或互相接觸的衣物請用手動描邊。"}
            </p>
            <div
              className="trace"
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect(),
                  img = photo.current;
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
                setPoints(manual ? [...points, point] : [point]);
                setError("");
              }}
            >
              <img
                ref={photo}
                src={src}
                alt="待選取的衣物"
                onError={() => {
                  setSrc("");
                  setError("無法解碼，請改用 JPG 或 PNG。");
                }}
              />
              {!!points.length && (
                <svg
                  viewBox={`0 0 ${photo.current.naturalWidth} ${photo.current.naturalHeight}`}
                >
                  <polygon
                    points={points.join(" ")}
                    fill="#f0c59655"
                    stroke="white"
                    strokeWidth="2"
                    vectorEffect="non-scaling-stroke"
                  />
                  {points.map(([x, y], i) => (
                    <circle
                      key={i}
                      cx={x}
                      cy={y}
                      r={photo.current.naturalWidth / 80}
                      fill="#805e50"
                      stroke="white"
                      vectorEffect="non-scaling-stroke"
                    />
                  ))}
                </svg>
              )}
            </div>
            {!manual && (
              <label>
                去背強度 {strength}
                <input
                  type="range"
                  min="1"
                  max="130"
                  value={strength}
                  onChange={(e) => setStrength(+e.target.value)}
                />
              </label>
            )}
            <div className="action-row">
              <button
                onClick={() => setPoints(points.slice(0, -1))}
                disabled={!points.length}
              >
                復原一點
              </button>
              <button
                className="solid"
                onClick={add}
                disabled={points.length < (manual ? 3 : 1)}
              >
                取出單品
              </button>
              {!pieces.length && (
                <button
                  onClick={() => {
                    setPoints([]);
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
          <article key={i}>
            <a href={p.image} download={p.name + ".png"}>
              <img className="photo-check" alt={p.name} src={p.image} />
              下載 PNG
              <br />
              {p.size}
            </a>
            <div>
              <input
                aria-label="品名"
                value={p.name}
                onChange={(e) => change(i, { name: e.target.value })}
              />
              <select
                aria-label="類別"
                value={p.category}
                onChange={(e) => change(i, { category: e.target.value })}
              >
                {categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <input
                aria-label="風格"
                value={p.style}
                onChange={(e) => change(i, { style: e.target.value })}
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
