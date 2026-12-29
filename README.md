# ClinCalc — 民眾健康自查與 AI 解讀平台

> 銘傳大學生物醫學工程學系專題研究 · **Clin- 醫療生態系**之**民眾端**
> 同生態系作品：[ExClinCalc](https://github.com/yu8812/exclincalc)（醫事端）· [clinconvert](https://github.com/88jiayu/clinconvert)（FHIR 互通研究）

![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=next.js)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript)
![KDIGO 2024](https://img.shields.io/badge/KDIGO-2024-blue)
![Privacy First](https://img.shields.io/badge/Privacy-rules--then--LLM-green)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare%20Workers-deployed-f38020?logo=cloudflare)
![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-3ecf8e?logo=supabase)
![License](https://img.shields.io/badge/License-MIT-yellow)
[![CI](https://github.com/yu8812/ClinCalc/actions/workflows/ci.yml/badge.svg)](https://github.com/yu8812/ClinCalc/actions/workflows/ci.yml)
![Status](https://img.shields.io/badge/status-production-success)

![ClinCalc Home](assets/01-home.png)

🌐 **線上體驗（無需註冊即可使用核心功能）：[clincalc.yuyulsc881209.workers.dev](https://clincalc.yuyulsc881209.workers.dev)**

ClinCalc 是針對台灣一般民眾設計的健康自查網站，提供 35 項常見體檢指標的本地即時解讀、KDIGO 2024 慢性腎臟病分期判讀、互動式身體地圖症狀問診、Google Gemini（`gemini-3.5-flash-lite`）影像 OCR 與中英醫療翻譯，以及個人健康記錄歷程追蹤。手動輸入的檢驗數值在瀏覽器內判讀。用到 AI 時，指標分析只送出判讀結果（正常／偏高／偏低）；拍照辨識會把照片送到 Gemini，簡單自查會送出症狀和有填的體溫、血壓等數字。

## 為什麼做這個專案

很多民眾拿到體檢報告，看著一堆數字與專有名詞，**不知道哪些代表問題、哪些可以暫時不理會**。一般人會做的事是上網查、問家人、或乾脆忽略。這之中有兩個結構性問題：

1. **資訊不對等** — 醫療術語對普通人不友善，看不懂就無法做出判斷
2. **隱私顧慮** — 把整份報告貼給聊天機器人，或上傳到不熟的網站，很難知道資料會被怎麼用。ClinCalc 用到 AI 的功能也有同樣的限制，寫在[送到 Gemini 的資料](#送到-gemini-的資料)

ClinCalc 用兩個設計回應這個問題：

- **本地優先解讀**：35 項指標的判讀邏輯（含 KDIGO 2024 慢性腎臟病分期）**全部在瀏覽器內完成**；只看判讀結果時，原始數值不會離開使用者的裝置。按下 AI 分析才會自動存一筆記錄（含原始數值）到使用者自己的帳號
- **AI 為輔助而非主導**：分析 35 項指標時，Gemini 只收到「正常 / 偏高 / 偏低」的判定，負責寫成說明和建議，看不到原始數值。拍照辨識和簡單自查做不到這一點，照片和症狀要直接給 Gemini 看

目標：**讓沒有醫學背景的人也能看懂自己的體檢報告，並知道何時真的該就醫**。本系統不取代醫師，也不能當篩檢工具。

## 功能展示

| 互動式身體地圖 | 35 項指標即時判讀 |
|:---:|:---:|
| ![Body Map](assets/02-body-map.png) | ![Detail Analysis](assets/03-detail-analysis.png) |
| 7 大身體部位、25 種症狀，AI 說明急不急、為什麼、哪些情況要馬上就醫 | 8 大分類指標，含 KDIGO G1–G5 慢性腎臟病分期 |

| AI 影像 OCR | 中英醫療翻譯 |
|:---:|:---:|
| ![AI OCR](assets/04-ai-ocr.png) | ![Translate](assets/05-medical-translate.png) |
| 拍照上傳檢驗報告，自動辨識指標、數值與單位 | 醫療文字雙向翻譯，附術語中英對照 |

![Health Trend](assets/06-health-trend.png)
*個人健康記錄：同一項有兩次以上的數字就能看趨勢圖，一次看一項*

## 核心功能

| 模組 | 路由 | 說明 |
|---|---|---|
| 互動式身體地圖 | `/check/simple` | 7 大身體部位、25 種症狀，Gemini 說明急不急、為什麼、在家怎麼處理與紅旗症狀 |
| 本地即時分析引擎 | `/check/detail` | 35 項體檢指標即時判讀（8 大分類），KDIGO G1–G5（含 G3a/G3b 共六分期） |
| AI 醫療影像 OCR | `/scan` | 拍照上傳檢驗報告，Gemini 自動辨識指標、數值與單位，並直接解讀 |
| 逐項核對（測試版） | `/scan` | Gemini 只抄報告上的數字，六條固定規則檢查抄得對不對；使用者對照過照片，才用 35 項規則判讀 |
| 中英醫療翻譯 | `/scan` | 醫療文字雙向翻譯，附術語中英對照（`/translate` 會轉到這裡） |
| 藥物查詢 | `/meds` | 常見藥物的用途、副作用與注意事項 |
| 用藥提醒 | `/reminders` | 瀏覽器通知，只存在這台裝置；提醒前一小時內打開網站、而且不關掉才會響 |
| 健康記錄 | `/records` | 同一項有兩次以上的數字就能看趨勢圖（用 SVG 畫），一次看一項 |
| 病患授權 | `/consent/[token]` | 醫師給的一次性連結，預設 7 天內要用；同意後醫師可以看健康記錄，本人隨時可以撤銷 |

## 技術棧

- **Next.js 16** App Router + React 19 + TypeScript
- **Tailwind CSS v4**（`@theme` 變數體系，支援明／暗主題）
- **Supabase**（PostgreSQL + Auth + Row Level Security）
- **Google Gemini**（`gemini-3.5-flash-lite`，免費額度；醫療 OCR、症狀分析、雙語翻譯、把判讀結果寫成說明）
- **Cloudflare Workers**（OpenNext for Cloudflare 轉接器，全球 320+ 邊緣節點）
- **GitHub Actions**（每次 push 跑型別檢查和 `npm test`、定期喚醒 Supabase）

## 系統架構

```mermaid
graph TB
    User([民眾使用者]) -->|瀏覽器| Frontend[Next.js 前端<br/>35 項指標在這裡判讀]

    Frontend -->|35 項指標查詢| LocalKB[本地知識庫<br/>referenceRanges.ts<br/>長庚檢驗手冊 / KDIGO 2024 / ADA / AHA]
    LocalKB -->|結構化判定<br/>正常/偏高/偏低| Frontend

    Frontend -->|登入/讀寫個人記錄| Supabase[(Supabase PostgreSQL<br/>RLS 保護)]

    Frontend -->|判讀結果、症狀、照片| Worker[Cloudflare Worker<br/>/api/gemini<br/>邊緣節點 320+]
    Worker -->|確認登入、限制次數| Supabase
    Worker -->|代理呼叫| Gemini[Google Gemini<br/>OCR + 翻譯 + 整體建議]
    Gemini -->|生成內容| Worker
    Worker -->|文字、抄下來的數字| Frontend

    style LocalKB fill:#e1f5ff,stroke:#0369a1
    style Gemini fill:#fff4e1,stroke:#d97706
    style Supabase fill:#dcfce7,stroke:#15803d
    style Worker fill:#f3e8ff,stroke:#7c3aed
```

**設計重點**：
- 🔵 **本地優先** ── 手動輸入的數值在前端用 [`referenceRanges.ts`](src/lib/referenceRanges.ts) 判定，不會送給 Gemini（拍照辨識和簡單自查除外）
- 🟠 **AI 為輔** ── 分析 35 項指標時，Gemini 只收到判定結果，看不到原始數值
- 🟢 **資料庫層權限** ── Supabase RLS 在 PG 層保護個人健康記錄

## 知識庫優先的 Prompt 組裝策略

ClinCalc 在整合 Gemini 時採取「**先查知識庫、再交給 LLM**」的策略：

1. 使用者填的每一項指標 → 前端查 [`src/lib/referenceRanges.ts`](src/lib/referenceRanges.ts) 知識庫（中英文名、單位、男女參考區間、健康解讀、出處：高雄長庚檢驗手冊、KDIGO 2024、ADA 2026、AHA、國民健康署等）
2. 對每個欄位呼叫 `checkAbnormal()` 判定為「正常 / 偏高 / 偏低 / 嚴重偏高 / 嚴重偏低」
3. 把**結構化判定結果**（不是原始數值）組成 prompt 交給 Gemini，僅讓它做整體性評估、生活建議與要不要就醫
4. Gemini 不需要記憶各項指標的正常範圍；高低由規則決定，可以對回出處

## 送到 Gemini 的資料

ClinCalc 用的是 Gemini API 的**免費額度**（每分鐘 15 次）。依 [Google 的條款](https://aistudio.google.com/docs/terms)（2026-03-23 生效）：

- 免費額度收到的內容，Google 會用來改進產品，也可能有人工審閱。條款要求不要送敏感、機密或個人資料。
- 不能用在臨床，也不能用來提供醫療建議。

所以 ClinCalc 是專題作品，不是臨床工具。每個會呼叫 Gemini 的按鈕旁邊都寫了會送出什麼，請使用者先遮住姓名、身分證字號和生日：

| 按鈕 | 送出的內容 |
|---|---|
| 圖片掃描「開始分析」 | 照片、使用者寫的問題 |
| 逐項核對「讀取數字」 | 照片（讀兩次） |
| 醫療翻譯「開始翻譯」 | 貼上的文字 |
| 簡單自查「開始分析」 | 症狀、描述，和有填的年齡、性別、身高、體重、體溫、血壓、心跳 |
| 詳細分析「AI 深度分析」 | 每一項的判讀結果（不含使用者的數字）和參考範圍、年齡、性別、使用者寫的症狀 |
| 趨勢圖「讓小C分析此趨勢」 | 這一項每次的日期、判讀結果和升降（不含數字） |

## 本地開發

### 前置需求
- Node.js 22+ (Windows 用戶請使用 webpack 模式：`npx next dev --webpack`)
- 一個 Supabase 專案（免費方案即可）
- 一個 Google AI Studio API Key（[aistudio.google.com](https://aistudio.google.com)）

### 步驟

```bash
# 1. 安裝依賴
npm install

# 2. 建立 .env.local（複製下方範本填入你的 keys）

# 3. 初始化資料庫：在 Supabase SQL Editor 依序執行
#    supabase/health_records.sql
#    supabase/medications.sql
#    supabase/seed_medications.sql       (選用)
#    supabase/add_role.sql                (角色與 is_pro)
#    supabase/rate_limits.sql             (AI 的次數限制，沒建就不會限制)
#    supabase/seed_consumer_records.sql   (選用：示範用戶健康記錄趨勢)
#    病患授權用的 patient_consents 在 ExClinCalc 的 supabase/ 裡

# 4. 啟動 dev server
npm run dev                    # macOS / Linux
npx next dev --webpack         # Windows（避免 Turbopack WASM 問題）
# → http://localhost:3000
```

### `.env.local` 範本

```env
# Supabase（在 Dashboard → Settings → API 取得）
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_ANON_KEY

# 僅伺服器端使用，繞過 RLS；目前只用在 AI 的次數限制
SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY

# Google Gemini（aistudio.google.com；模型名稱寫在 src/app/api/gemini/route.ts）
GEMINI_API_KEY=YOUR_GEMINI_KEY
```

> ⚠️ `.env.local` 已列入 `.gitignore`，**絕對不要 commit**。`SUPABASE_SERVICE_ROLE_KEY` 擁有繞過 RLS 的完整資料庫存取權限，僅可在伺服器端使用。

## 部署到 Cloudflare Workers

目前採**本機 wrangler 直推**（非 git-connected CI）：

```bash
npm run cf:build          # OpenNext 轉譯 → .open-next/worker.js（build 走 --webpack）
npx wrangler login        # 首次
npx wrangler deploy       # 部署到 Cloudflare Workers
```

> ⚠️ 這台 Windows 的 swc 原生 binding 失效，`dev` / `build` 已固定 `--webpack`（WASM 路徑）；opennextjs-cloudflare 也無法執行 Turbopack 輸出。

### Runtime 密鑰（`wrangler secret put`）
- `GEMINI_API_KEY`、`SUPABASE_SERVICE_ROLE_KEY`（僅伺服器端，繞過 RLS）
- `NEXT_PUBLIC_*` 於 build 時烤入前端（受 RLS 保護）

> GitHub Actions 的 `deploy.yml` 需要 `CLOUDFLARE_API_TOKEN` secret，目前沒有設定，所以改成只能手動觸發；實際部署用上面的本機 wrangler。

## 自動化 Workflows

| Workflow | 觸發 | 功能 |
|---|---|---|
| `ci.yml` | push、PR | 型別檢查 + `npm test`：KDIGO 邊界值（24 個值）、拍照讀值的核對規則、判讀和建議 |
| `keep-alive.yml` | 每 3 天 | Ping Supabase REST API 防止 free tier 休眠 |
| `deploy.yml` | 手動 | 建置並部署到 Cloudflare Workers（需要 `CLOUDFLARE_API_TOKEN`）|
| `sync-references.yml` | 手動 | 將 `referenceRanges.ts` 同步到 `medical_references` 表（需要 service key secret）|

## 資料庫架構

ClinCalc 與醫事端 ExClinCalc 共用同一份 Supabase PostgreSQL，總計 **42 條 RLS policy**（由醫事端的 15 個安全 migration 建構，其中 6 條 RESTRICTIVE 閘門要求 MFA、8 條把展示帳號關在展示資料裡）。ClinCalc 主要使用 `health_records`、`patient_consents`、`medications` 三張表；`medical_references` 是從 `referenceRanges.ts` 同步過去的一份，給醫事端的管理頁看，這個網站不讀它。個人健康記錄以 RLS 綁定 `auth.uid()`，僅本人與經一次性同意書授權的醫師可讀。

完整 schema 與 RLS 定義見 [`supabase/`](supabase/) 目錄與 [ExClinCalc](https://github.com/yu8812/exclincalc) 對應 SQL。

## 程式碼導覽（給審查者）

如果你是研究所教授、招生委員或對特定模組有興趣的工程師，以下是快速導覽：

| 想看什麼 | 看哪個檔 |
|---|---|
| 35 項指標判讀邏輯 + 知識庫結構 | [`src/lib/referenceRanges.ts`](src/lib/referenceRanges.ts) |
| KDIGO 2024 慢性腎臟病分期實作 | [`src/app/check/detail/page.tsx`](src/app/check/detail/page.tsx) 的 `CKDStageCard` |
| Gemini「先規則後 LLM」prompt 組裝 | [`src/app/check/detail/page.tsx`](src/app/check/detail/page.tsx) 的 `submit`；代理在 [`src/app/api/gemini/route.ts`](src/app/api/gemini/route.ts) |
| 拍照讀值的六條核對規則 | [`src/lib/scanCheck.ts`](src/lib/scanCheck.ts) |
| 互動式身體地圖（7 部位 / 25 症狀） | [`src/app/check/simple/`](src/app/check/simple/) |
| 病患授權一次性權杖實作 | [`src/app/consent/`](src/app/consent/) + 對應 Supabase migration |
| RLS Policy 定義 | [`supabase/`](supabase/) 目錄下 SQL 檔 |
| CI 與手動部署的 workflow | [`.github/workflows/`](.github/workflows/) |
| Cloudflare Workers 適配層 | [`open-next.config.ts`](open-next.config.ts) + [`wrangler.toml`](wrangler.toml) |

## 從實作中發現的研究問題

完成 ClinCalc 後，我整理出三個值得深入研究的方向，作為碩士階段研究計畫的延伸：

1. **「先規則後 LLM」策略可推廣到模糊地帶嗎？**
   目前策略在 KDIGO 分期、單一指標判定上運作良好，但在「綜合判斷」（如「整體報告看起來怎樣」）或「症狀-診斷連結」這類本質模糊的任務上，規則引擎覆蓋不足，LLM 又被限制不能自由判斷。**怎麼設計分級的「規則 ↔ LLM」介入比例**，是值得量化研究的問題。

2. **臨床指引版本變動如何反映到 CDSS？**
   ADA 的糖尿病照護標準每年更新。KDIGO 2024 的 eGFR 分期界線和 2012 年版相同，但 2012 年的建議只有 6 條照原文保留。改版改的不一定是數字，規則要一條一條對，**手動更新規則庫無法持續**。是否可以用 RAG 把臨床指引當動態知識庫，讓 CDSS 自動同步指引變動？這需要嚴謹的版本管理研究。

3. **多模態 AI 在非專業使用者場域的應用限制**
   ClinCalc 用 Gemini 做影像 OCR 與中英翻譯，效果可用但偶有錯誤。**對沒有醫學背景的使用者，多少程度的 AI 錯誤是可容忍的？怎麼設計 disclosure 與 fallback？** 這是 trust-aware design 的研究方向。

延伸閱讀：[「先規則後 LLM」案例研究](https://github.com/yu8812/ClinCalc/blob/main/docs/case-study-rule-first-llm.md)

## 學術引用

本專題撰寫於 2026 年 2 月，相關論文：

> 江家寓，《醫療輔助系統的設計與實作——以慢性腎臟病評估為核心案例之雙層健康資訊平台》，銘傳大學生物醫學工程學系專題研究，2026。

## 我是誰

**江家寓 / Chia-Yu Chiang**
銘傳大學 生物醫學工程學系 · 2026 應屆畢業
跨領域：電腦通訊工程 → 生物醫學工程
研究興趣：醫療資訊系統 / 臨床決策支援 / LLM 安全嵌入

🌐 **個人網站**：[jiayuselfweb.pages.dev](https://jiayuselfweb.pages.dev)（含完整 case study、研究探討、Reading List）
📧 yuyulsc881209@icloud.com
💻 GitHub：[github.com/yu8812](https://github.com/yu8812)

## Clin- 生態系

本作品是 **Clin- 系列**之一。ClinCalc 和 ExClinCalc 共用同一個資料庫，病患授權後，醫師才看得到健康記錄；
clinconvert 只在瀏覽器裡跑，沒有後端；Kaizei 是另一個領域，用的是同一套做法（Cloudflare Workers + Supabase + PostgreSQL RLS）：

| 作品 | 角色 | 對應 |
|---|---|---|
| **ClinCalc**（本作品） | 民眾端 · 健康自查 + AI 解讀 | 入口：把醫療資料變得**看得懂** |
| [ExClinCalc](https://github.com/yu8812/exclincalc) | 醫事端 · 診所 CDSS | 流程：醫師 / 護理師 / 藥師完整工作流 |
| [clinconvert](https://github.com/88jiayu/clinconvert) | 互通研究 · FHIR R4 轉換 POC | 標準化：跨機構資料**可互通** |
| [Kaizei](https://jiayuselfweb.pages.dev/projects/kaizei) | 跨領域 · Personal Finance OS | 證明同套工程方法**跨領域複用** |

設計理念：**隱私先行（local 端處理）· 規則優於 LLM · 安全在資料庫層**。
詳見[個人網站](https://jiayuselfweb.pages.dev)。

歡迎研究合作、面談請益、或對任何技術細節提問。

## 開發方式

開發時使用 AI 輔助（Claude、GPT），架構決策、測試與上線驗證由我負責。

## 授權

MIT License，條款見 [LICENSE](LICENSE)。商業使用前歡迎先聯絡作者。

本系統提供之健康解讀僅供參考，**不構成任何醫療診斷或處方**，使用者應諮詢合格醫師取得正式醫療建議。
