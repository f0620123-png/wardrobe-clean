---
name: fashion
description: 用身形與風格偏好搭配衣櫥。用於 Wardrobe Genie 的本機造型師。
---

# 用身形與風格偏好搭配衣櫥

以使用者自選的 bodyType 取得 proportionsFor(profile)，只在適溫候選中依版型和 styleMatch 排序。說明上下身比例及穿法，不推斷身體尺寸。

網站模組為 `src/stylist/fashion.js`。以 `node --test tests/stylist.mjs` 檢查行為。只使用已取得的衣櫥資料，保留手動選擇，不自動傳送照片或呼叫付費服務。

此為專案自寫的網頁版規則。功能參考 [googlarz/fashion-skill](https://github.com/googlarz/fashion-skill/tree/da3224bba51dfb7e14e30f1e147865d5476cd4a6)，未打包原始工具或資料。來源授權記錄為 CC BY 4.0 per LICENSE, Dawid Piaskowski (googlarz)。
