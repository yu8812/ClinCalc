# `src/app/` — App Router（民眾端）

| 目錄 | 路由 | 說明 |
|---|---|---|
| `check/detail` | 體檢解讀 | 35 項指標即時判讀（含 KDIGO 分期） |
| `check/simple` | 症狀自查 | 互動式身體地圖（7 部位 / 25 種症狀） |
| `scan` | 掃描 | 拍照上傳報告，Gemini OCR 辨識數值；「逐項核對」另外用規則檢查抄得對不對 |
| `translate` | 翻譯 | 轉到 `scan`，翻譯是那一頁的其中一個分頁 |
| `analyze` | AI 分析 | 轉到 `check` |
| `meds` | 藥物查詢 | 常見藥物的用途、副作用與注意事項 |
| `records` | 健康記錄 | 個人指標時序趨勢 |
| `reminders` | 用藥提醒 | 瀏覽器通知，資料只存在這台裝置 |
| `consent/[token]` | 授權 | 一次性權杖授權醫師查閱 |
| `dashboard` / `profile` | 儀表板 / 個人檔案 | — |
| `auth/` | 登入註冊 | 見該資料夾 README |
| `api/` | 伺服器路由 | Gemini 代理等，見該資料夾 README |
