---
name: wardrobe-skills
description: 試色自評與衣櫥選色。用於 Wardrobe Genie 的本機造型師。
---

# 試色自評與衣櫥選色

先問奶油白與純白、明亮與柔和哪組較襯膚色。用 season(prefs) 選色盤並以 matches 篩選已有衣物。資料不足就維持未選，標示為個人偏好。

網站模組為 `src/stylist/wardrobeSkills.js`。以 `node --test tests/stylist.mjs` 檢查行為。只使用已取得的衣櫥資料，保留手動選擇，不自動傳送照片或呼叫付費服務。

此為專案自寫的網頁版規則。功能參考 [jrockway/wardrobe-skills](https://github.com/jrockway/wardrobe-skills/tree/c2f6d32e82656746e7d12d58276976f796568c10)，未打包原始工具或資料。來源授權記錄為 Apache-2.0。
