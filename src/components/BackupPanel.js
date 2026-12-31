import React, { useRef, useState, useEffect } from "react";
import { exportFile, readFile, restore } from "../lib/backup";
import { storageError } from "../db";

export default function BackupPanel({ catalog, styles }) {
  const input = useRef(null);
  const [ready, setReady] = useState(null);
  useEffect(
    () => () => {
      if (ready) URL.revokeObjectURL(ready.url);
    },
    [ready],
  );
  const [avatar, setAvatar] = useState(false);
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  async function run(message, task) {
    setBusy(true);
    setStatus(message);
    try {
      await task();
    } catch (error) {
      setStatus(storageError(error));
    } finally {
      setBusy(false);
    }
  }
  function download() {
    setPending(null);
    setReady(null);
    run("正在整理衣櫥與照片…", async () => {
      const blob = await exportFile(catalog, avatar, (n) =>
        setStatus("正在建立 JSON 備份 · " + n + "%"),
      );
      const name =
        "Wardrobe-" +
        new Date().toISOString().slice(0, 19).replace(/:/g, "-") +
        ".json";
      const file = new File([blob], name, { type: "application/json" });
      let share = false;
      try {
        share = !!navigator.share && !!navigator.canShare?.({ files: [file] });
      } catch {}
      setReady({ file, url: URL.createObjectURL(file), share });
      setStatus("");
    });
  }
  async function shareFile() {
    try {
      await navigator.share({ files: [ready.file] });
    } catch (err) {
      if (err.name !== "AbortError")
        setStatus("無法開啟分享，請改按「下載 JSON」。");
    }
  }
  function inspect(e) {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    setReady(null);
    setPending(null);
    run("正在驗證備份檔…", async () => {
      setPending(await readFile(file));
      setStatus("");
    });
  }
  function confirmRestore() {
    if (
      !window.confirm(
        "確定用備份取代此瀏覽器目前的衣櫥和紀錄？此操作無法復原。",
      )
    )
      return;
    run("還原中，請勿關閉頁面…", async () => {
      await restore(catalog, pending);
      window.location.reload();
    });
  }
  return (
    <section
      style={{
        ...styles.card,
        marginTop: 14,
        display: "grid",
        gap: 12,
        lineHeight: 1.6,
      }}
    >
      <strong>資料備份與還原</strong>
      <small>
        本機衣櫥共 {catalog.rows.length}{" "}
        件。備份包含單品與原圖、收藏、穿搭誌、筆記、已存試穿照、身形與偏好設定。檔案未加密，請妥善保管。
      </small>
      <label>
        <input
          type="checkbox"
          checked={avatar}
          disabled={busy}
          onChange={(e) => {
            setReady(null);
            setAvatar(e.target.checked);
          }}
        />{" "}
        一併匯出 360° 分身原始視角
      </label>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <button style={styles.btnPrimary} disabled={busy} onClick={download}>
          匯出備份
        </button>
        <button
          style={styles.btn}
          disabled={busy}
          onClick={() => input.current.click()}
        >
          從備份還原
        </button>
        <input
          type="file"
          hidden
          ref={input}
          accept=".json,application/json"
          onChange={inspect}
          aria-label="選擇衣櫥備份檔"
        />
      </div>
      <small>
        只在本機處理，不含 Gemini 金鑰及未完成的試穿進度。iPhone 可將 JSON
        檔存到「檔案」。
      </small>
      {ready && (
        <div
          style={{
            display: "grid",
            gap: 10,
            padding: 14,
            borderRadius: 16,
            background: "#f6f1eb",
            overflowWrap: "anywhere",
          }}
        >
          <strong>備份已建立，請選擇儲存方式</strong>
          <small>
            {ready.file.name} · {(ready.file.size / 1048576).toFixed(2)} MB
          </small>
          {ready.share && (
            <button style={styles.btnPrimary} onClick={shareFile}>
              分享並儲存到檔案
            </button>
          )}
          <a
            style={{
              ...styles.btn,
              textAlign: "center",
              textDecoration: "none",
            }}
            download={ready.file.name}
            href={ready.url}
          >
            下載 JSON
          </a>
          <small>
            iPhone
            可在分享選單選「儲存到檔案」，或下載後到「檔案」→「下載項目」查看。確認檔案已存好再離開。
          </small>
        </div>
      )}
      {status && <div role="status">{status}</div>}
      {pending && (
        <div style={{ background: "#faf3e9", borderRadius: 16, padding: 14 }}>
          <strong>
            還原預覽 · {new Date(pending.createdAt).toLocaleString("zh-TW")}
          </strong>
          <p>
            單品 {pending.rows.length} 件 · 收藏{" "}
            {pending.data.wg_favorites.length} 套 · 穿搭誌{" "}
            {pending.data.wg_timeline.length} 筆 · 筆記{" "}
            {pending.data.wg_notes.length} 筆
          </p>
          <p>
            {pending.images.some(([k]) => k === "turntable-v1")
              ? "將取代目前的 360° 分身。"
              : "不含分身，保留現有分身。"}
          </p>
          <p>
            還原會覆蓋此瀏覽器的衣櫥、紀錄和設定，並清除未完成的試穿進度。請先匯出現有資料，並關閉其他衣櫥分頁。只使用自己信任的備份檔。
          </p>
          <button
            style={styles.btn}
            disabled={busy}
            onClick={() => {
              setPending(null);
              setStatus("");
            }}
          >
            取消
          </button>{" "}
          <button
            style={styles.btnPrimary}
            disabled={busy}
            onClick={confirmRestore}
          >
            確認覆蓋並還原
          </button>
        </div>
      )}
    </section>
  );
}
