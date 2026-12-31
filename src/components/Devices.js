import React, { useState, useEffect } from "react";
import {
  deviceKey,
  embedded,
  slot,
  forget,
  enabled,
  connectDevice,
  temporary,
} from "../lib/device";
import { call } from "../lib/muse";
import { labels } from "../lib/museExtras";
import { Smartphone } from "lucide-react";
import "./devices.css";

export function Devices({ owner }) {
  const [label, name] = useState("我的電子衣櫃"),
    [code, type] = useState(""),
    [state, set] = useState({}),
    [msg, say] = useState(""),
    [busy, wait] = useState(false);
  async function run(action, extra = {}) {
    wait(true);
    say("");
    try {
      if (action === "deviceClaim") {
        const raw = code.replace(/[\s-]/g, "").toLowerCase();
        if (!/^[a-f0-9]{32}$/.test(raw))
          throw Error("請輸入 32 碼一次性裝置配對碼。");
        let existing;
        try {
          existing = localStorage.getItem(slot);
        } catch {}
        if (existing) throw Error("此裝置已連結，請重新整理。");
        const { token } = await call(raw, { action });
        connectDevice(token);
        return;
      }
      const result = await call(deviceKey || owner, { action, ...extra });
      if (action === "deviceLeave") {
        forget();
        return;
      }
      set(result);
    } catch (e) {
      say(
        e.name === "SecurityError"
          ? "此視窗阻擋網站儲存。請改用 Safari。"
          : e.message,
      );
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    if (!owner || deviceKey) return;
    let cancelled = false;
    call(owner, { action: "deviceList" })
      .then((data) => {
        if (!cancelled) set((prev) => (prev.code ? prev : data));
      })
      .catch(() => {
        if (!cancelled) say("請重新讀取裝置清單。");
      });
    return () => {
      cancelled = true;
    };
  }, [owner]);
  useEffect(() => {
    if (!state.until) return;
    const timer = setTimeout(
      () => set((prev) => ({ ...prev, code: null, until: null })),
      Math.max(0, state.until - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [state.until]);
  return (
    <fieldset disabled={busy} className="devices">
      {temporary && <small>此視窗不保留配對狀態，關閉後需要重新配對。</small>}
      <strong>
        <Smartphone size={19} />
        跨裝置私人衣櫥
      </strong>
      {deviceKey ? (
        <>
          <small>
            已配對 · 衣櫥與今日推薦{enabled.map((k) => " · " + labels[k])}
            。離開前請等同步完成。未分享的欄位、原圖與試穿照僅保留在此頁。刪除衣物與修改現有照片請回主裝置。
          </small>
          <button
            onClick={() =>
              window.confirm("解除這台裝置？未同步的內容將不會保留。") &&
              run("deviceLeave")
            }
          >
            解除本機配對
          </button>
        </>
      ) : owner && !embedded ? (
        <>
          <small>
            只配對自己的裝置。對方可讀取共享照片、今日推薦，新增及編輯衣物並管理已分享的紀錄。授權
            90 天，隨時可撤銷。
          </small>
          <input
            aria-label="裝置名稱"
            maxLength={32}
            value={label}
            onChange={(e) => name(e.target.value)}
          />
          <button
            className="solid"
            onClick={() => run("deviceInvite", { label })}
          >
            產生一次性配對碼
          </button>
          {state.code && (
            <>
              <small>5 分鐘內貼到另一台裝置的網站設定，請勿傳到聊天。</small>
              <input
                aria-label="一次性配對碼"
                readOnly
                onFocus={(e) => e.target.select()}
                value={state.code}
              />
              <button
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(state.code);
                    say("已複製配對碼");
                  } catch {
                    say("長按上方配對碼即可複製。");
                  }
                }}
              >
                複製裝置配對碼
              </button>
            </>
          )}
          {state.until > Date.now() && (
            <button onClick={() => run("deviceCancel")}>
              取消未使用的配對碼
            </button>
          )}
          <button onClick={() => run("deviceList")}>重新讀取已配對裝置</button>
          {state.devices?.map((d) => (
            <div key={d.id}>
              <b>{d.label}</b> · {new Date(d.created).toLocaleString("zh-TW")}{" "}
              <button
                onClick={() =>
                  window.confirm("解除「" + d.label + "」的衣櫥存取權？") &&
                  run("deviceRevoke", { id: d.id })
                }
              >
                解除授權
              </button>
            </div>
          ))}
        </>
      ) : (
        <>
          <small>
            在原本的 Safari
            衣櫥啟用同步並產生配對碼，貼在這裡。原本的本機資料會保留，不會合併或上傳。請勿貼入管理碼。
          </small>
          <input
            type="password"
            autoComplete="off"
            aria-label="輸入裝置配對碼"
            placeholder="貼上一次性配對碼"
            value={code}
            onChange={(e) => type(e.target.value)}
          />
          <button className="solid" onClick={() => run("deviceClaim")}>
            連結私人衣櫥
          </button>
        </>
      )}
      {msg && <small role="status">{msg}</small>}
    </fieldset>
  );
}
