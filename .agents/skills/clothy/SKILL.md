---
name: clothy
description: 整理每日候選衣櫥與場合。用於 Wardrobe Genie 的本機造型師。
---

# 整理每日候選衣櫥與場合

以 inventory(items,recent) 彙整地點與天氣篩選後的衣櫥。依 suits(item,occasion) 優先符合活動的衣物，配合近三天日誌降低重複。不要啟動 Python 或外部視覺服務。

網站模組為 `src/stylist/clothy.js`。以 `node --test tests/stylist.mjs` 檢查行為。只使用已取得的衣櫥資料，保留手動選擇，不自動傳送照片或呼叫付費服務。

此為專案自寫的網頁版規則。功能參考 [zironglv/clothy](https://github.com/zironglv/clothy/tree/4d6c0ce12cbb4a56599badb651735a74a917cb46)，未打包原始工具或資料。來源授權記錄為 MIT, OpenClaw Community - Clothy。
