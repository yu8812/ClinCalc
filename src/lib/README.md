# `src/lib/` — 判讀引擎與共用邏輯

| 檔案 | 用途 |
|---|---|
| `referenceRanges.ts` | **核心知識庫**：35 項指標中英名、單位、男女參考區間、健康解讀、出處（長庚檢驗手冊、KDIGO 2024、ADA、AHA 等）；`checkAbnormal()` 判定正常/偏高/偏低 |
| `localAnalysis.ts` | 本地判讀引擎：`analyzeLocally()` 逐項判定，再給提醒和建議，每個異常的項目只講一次 |
| `scanCheck.ts` | 拍照讀值的核對：模型只抄數字，抄得對不對由六條固定規則檢查（`npm test` 會測）；`outOfLimit()` 擋掉人不可能有的數字 |
| `healthStore.ts` | 個人健康記錄存取 |
| `medReminders.ts` | 用藥提醒排程（本地通知） |
| `i18n.ts` | 中英雙語字串 |
| `renderMarkdown.tsx` | Markdown 渲染 |
| `supabase.ts` / `supabase-server.ts` | Supabase client |
| `safeRedirect.ts` | 擋 open-redirect / `javascript:` XSS |
| `rateLimit.ts` / `utils.ts` | 速率限制 / 工具 |

策略：**先查知識庫、再交給 LLM**——前端先用 `referenceRanges` + `localAnalysis` 得出結構化判定，才組 prompt 給 Gemini。
