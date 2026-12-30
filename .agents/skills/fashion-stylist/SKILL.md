---
name: fashion-stylist
description: 比較上衣平量胸寬與尺寸。用於 Wardrobe Genie 的本機造型師。
---

# 比較上衣平量胸寬與尺寸

詢問胸圍、偏好和商品平量胸寬，以 sizing(chest,fit,width) 計算一般無彈性上衣的參考區間。提醒核對實際肩寬與品牌尺寸表，不推測固定尺碼。

網站模組為 `src/stylist/fashionStylist.js`。以 `node --test tests/stylist.mjs` 檢查行為。只使用已取得的衣櫥資料，保留手動選擇，不自動傳送照片或呼叫付費服務。

此為專案自寫的網頁版規則。功能參考 [stefanoseni/fashion-stylist-codex](https://github.com/stefanoseni/fashion-stylist-codex/tree/8b453faef1205620a5cef2aa8ee2ff298b12010e)，未打包原始工具或資料。來源授權記錄為 No license found; independent implementation only。
