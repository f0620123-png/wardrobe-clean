---
name: ai-stylist
description: 比較整套配色和圖案。用於 Wardrobe Genie 的本機造型師。
---

# 比較整套配色和圖案

用 balance(items) 比較單品主色相角度及名稱中的圖案。不要將缺色當成黑色。說明主色與點綴色、圖案焦點和可替換單品。

網站模組為 `src/stylist/aiStylist.js`。以 `node --test tests/stylist.mjs` 檢查行為。只使用已取得的衣櫥資料，保留手動選擇，不自動傳送照片或呼叫付費服務。

此為專案自寫的網頁版規則。功能參考 [foorttesst-oss/ai-stylist-skill](https://github.com/foorttesst-oss/ai-stylist-skill/tree/0b2ae17a04f205b1609d72a16a14c7d3d4bf3577)，未打包原始工具或資料。來源授權記錄為 MIT stated in README。
