# `scripts/` — 維運腳本（民眾端）

一次性 / 排程用 Node 腳本，如將 `referenceRanges.ts` 知識庫同步到 `medical_references` 表。

`npm test` 跑三支測試：`check-kdigo-boundaries.mjs`（eGFR 分期的邊界值）、`check-scan-rules.mjs`（拍照讀值的核對規則，資料是 `fake-reports.json` 的五份假報告）、`check-advice.mjs`（參考範圍的邊界值、出處，建議不能互相矛盾，不合理的數字要擋下來）。
