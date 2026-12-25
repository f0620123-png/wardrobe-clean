import React, { useState } from "react";
import { WandSparkles } from "lucide-react";
import { autoCut } from "../lib/autoCut";

export default function QuickCut({ source, onApply, disabled, onBusy }) {
  const [busy, setBusy] = useState(false);
  const [soften, setSoften] = useState(true);
  const [error, setError] = useState("");
  async function apply() {
    if (busy || disabled) return;
    setBusy(true);
    onBusy(true);
    setError("");
    try {
      const result = await autoCut(await source(), soften);
      await onApply(result, soften);
    } catch (err) {
      setError(
        err.message?.startsWith("未找到")
          ? err.message
          : "處理失敗，請確認網路與瀏覽器支援 WebAssembly，或使用下方手動工具。",
      );
    } finally {
      setBusy(false);
      onBusy(false);
    }
  }
  return (
    <div className="quick-cut">
      <button className="solid" disabled={busy || disabled} onClick={apply}>
        <WandSparkles size={18} />
        {busy ? "正在本機處理…" : "一鍵摳圖"}
      </button>
      <label>
        <input
          type="checkbox"
          checked={soften}
          disabled={disabled || busy}
          onChange={(e) => setSoften(e.target.checked)}
        />
        淡化皺摺
      </label>
      <small>自動修邊，適合單件衣物。首次載入約 15 MB，照片留在本機。</small>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
