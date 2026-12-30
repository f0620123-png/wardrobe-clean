---
name: what-to-wear-today
description: 依體感溫度與場景評分及換一套。用於 Wardrobe Genie 的本機造型師。
---

# 依體感溫度與場景評分及換一套

以 recommend(pool,context) 比較組合。thermalFit 是必要條件，低溫不以外套抵銷短袖。缺主要層或天氣時不報總分。換一套只輪替適溫方案。

網站模組為 `src/stylist/today.js`。以 `node --test tests/stylist.mjs` 檢查行為。只使用已取得的衣櫥資料，保留手動選擇，不自動傳送照片或呼叫付費服務。

此為專案自寫的網頁版規則。功能參考 [freyasusu/wardrobe-stylist](https://github.com/freyasusu/wardrobe-stylist/tree/74bc0b13118355c0425ebbde818ba8e08969b24b)，未打包原始工具或資料。來源授權記錄為 MIT stated in README。
