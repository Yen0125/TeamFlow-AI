# TeamFlow v2 - 小組專案協作與任務分工追蹤平台

> 解決小組專題實作中常見的「分工不均」、「進度落差」與「搭便車」痛點，提供現代簡約體驗、AI 智慧分工輔助與雙軌成果審查機制的專案進度追蹤平台。

---

## 🌟 核心特色功能

1. **Pastel Minimalist 視覺設計**
   - 採用柔和低飽和色彩（鼠尾草綠、霧灰藍、薰衣草紫、杏桃橘），專注於高效協作。
   - 支援 6 欄看板（待分派、待處理、進行中、待審核、已完成、暫停/需協助）流暢水平滾動與拖曳互動。

2. **真實全端身份驗證與資料隔離**
   - 採用 Node.js 原生 RESTful API 與 Turso（libSQL）關聯資料庫。
   - 密碼使用 `bcryptjs` 高強度雜湊加密，以 Session Token 進行狀態保護與專案資料隔離。

3. **雙軌成果審查機制 (Two-Track Review)**
   - 任務實作完成後需提交至「待審核」。
   - **嚴格防呆規則**：主責成員不能審核自己的任務，他人接手的任務不可任意拖曳。
   - **全員審核結案**：需經由所有其他組員按下「審核通過」後，系統才會自動移至「已完成」並觸發全螢幕慶祝彩帶。

4. **AI 智慧生成與適配推薦**
   - **智慧階段規劃**：依據專案目標與現有分區，自動規劃合適之階段里程碑。
   - **智慧任務生成**：綜合考量階段架構與任務分工，自動生成具備預估工時與優先度之待辦任務。
   - **專長與負載推薦**：考量組員技能星級評等、學習目標與每週剩餘工時額度，提供最適配的主責人推薦。

5. **多人即時協同與邀請加入**
   - 專案支援專屬邀請代碼（如 `TF-CAMPUS`）與快速邀請網址。
   - 組員可透過「代碼加入專案」無縫加入協作團隊。

6. **完整資料備份與匯出**
   - 支援完整專案結構 JSON 匯出與還原。
   - 支援 Excel 相容之 UTF-8 BOM CSV 任務清單報表匯出。

---

## 🚀 快速開始

### 正式部署（Vercel 與 Turso）

Vercel 依 `vercel.json` 執行 `npm run build`，並以 `dist/` 提供前端。`/api/*` 由 Vercel Function `api/[...all].js` 轉交 `server.js` 的共用處理器，再透過 `server/db.js` 連到 Turso。

在 Vercel 專案的 **Settings → Environment Variables** 中，為 **Production** 設定 `TURSO_DATABASE_URL` 與 `TURSO_AUTH_TOKEN`。變更會套用到下一次部署。若使用 Preview 部署，替 **Preview** 設定該環境專用的資料庫網址和權杖。兩項變數都是必填，缺少任一項時，後端會在建立連線前停止。

### 啟用 Gemini 生成與 Google 登入

1. 在 Google AI Studio 建立 Gemini API 金鑰，將其儲存於 Vercel **Production** 的 `GEMINI_API_KEY`。任務與分區規劃預設使用 `gemini-3.5-flash-lite`，可用 `GEMINI_MODEL` 指定支援結構化 JSON 輸出的 Gemini 模型。
2. 在 Google Cloud 的 **Google Auth Platform** 設定同意畫面，建立類型為 **Web application** 的 OAuth 用戶端。在 **Authorized redirect URIs** 加入 `https://team-flow-three-umber.vercel.app/api/auth/google/callback`。若同意畫面仍為測試中，將要登入的 Google 帳號加入測試使用者。
3. 在 Vercel **Production** 設定 `GOOGLE_OAUTH_CLIENT_ID`、`GOOGLE_OAUTH_CLIENT_SECRET` 與 `GOOGLE_OAUTH_REDIRECT_URI`。`GOOGLE_OAUTH_REDIRECT_URI` 必須與 Google Cloud 登記的完整網址一致。儲存後部署包含新程式碼的版本。

本機開發請在啟動後端的 PowerShell 視窗設定同名變數，並將 `http://localhost:5174/api/auth/google/callback` 加入本機測試用戶端的重新導向 URI。從 `http://localhost:5174/login` 開始登入，讓 Vite 代理回呼請求。

使用 Google 登入時，如果同一個 Email 已有密碼帳號，TeamFlow 會詢問是否綁定。Gmail 或 Google Workspace 信箱可直接確認。其他信箱需在同一畫面輸入原 TeamFlow 密碼。確認後會綁定並登入原帳號，也可從「個人資料 → 登入方式」主動綁定。

初次用 Google 註冊且沒有同信箱帳號時，TeamFlow 會建立一個尚未設定密碼的帳號，登入後可在「登入方式」設定首次密碼。既有的 Google OAuth 回呼網址可以繼續使用。

### 對話證據評分

在 TeamFlow 的 Vercel **Production** 後端設定 `GEMINI_API_KEY`，並部署包含此功能的版本。評分沿用 AI 任務規劃的 `GEMINI_MODEL`，預設為 `gemini-3.5-flash-lite`。TeamFlow 後端直接向 Google Gemini 請求結構化評分，最長等待 45 秒。

登入後在專題儀表板開啟「對話證據評分」，選取專題或任務範圍，上傳單段 UTF-8 TXT、Markdown 或支援格式的 JSON。TeamFlow 僅保存評分和核對過的引文。提交者及專題組長可查閱既有和新評分。逾時時先查看紀錄，待同一提交的處理期限過後再手動重試。

執行 `node --test test/conversation-grades.test.js`，以記憶體 libSQL 和模擬 Gemini 驗證端點。

### Moru 服務串接

Moru 可繼續透過 `POST /api/moru/project-context` 查詢 TeamFlow 的專題和任務。請保留兩站既有、同名同值的兩把方向性密鑰；Moru 呼叫 TeamFlow 時使用 `MORU_TEAMFLOW_SECRET`，TeamFlow 日後呼叫 Moru 時使用 `TEAMFLOW_MORU_SECRET`。保留 `MORU_BASE_URL` 供後續服務整合。兩站服務憑證與網址都只在後端設定；對話評分僅需要 Gemini 的後端設定。

### 環境需求

- Node.js 22.12 以上
- npm 10 以上

### 安裝與啟動（Windows PowerShell）

在 TeamFlow 根目錄執行 `npm.cmd ci`。在 Turso 建立獨立的開發資料庫，並為該資料庫產生可讀寫的權杖。啟動後端前，在同一個終端機設定開發資料庫的網址和權杖。

```powershell
$env:TURSO_DATABASE_URL = '<開發用 Turso 資料庫網址>'
$env:TURSO_AUTH_TOKEN = '<開發用 Turso 權杖>'
npm.cmd run server
```

後端在 `http://localhost:5173/`，啟動時會在指定資料庫初始化 Schema 和示範資料。需要測試 AI 生成功能時，可在啟動前於同一個終端機設定 `GEMINI_API_KEY`。

另開一個終端機，在專案根目錄執行 `npm.cmd run dev`，再開啟 `http://localhost:5174/`。Vite 會把 `/api` 請求代理到後端。也可用 `npm.cmd start` 先重新建置前端，再從 `http://localhost:5173/` 使用整合版。

任務管理清單的 AI 生成會送出專案名稱、目標、簡介，以及規劃任務時選定的分區名稱與目標。專案成員可以生成任務及預覽分區建議，具有分區管理權限的組長可以直接新增生成的分區。專案還沒有分區時，先新增分區，再生成任務。

### 用 Codex 開發

在 Codex 開啟 TeamFlow 根目錄。專案規範位於 [AGENTS.md](AGENTS.md)，模組位置請見 [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md)。

下列檢查可在前後端服務關閉時執行。

```powershell
npm.cmd run type-check
$teamflowBuildDir = Join-Path ([System.IO.Path]::GetTempPath()) ('teamflow-build-' + [guid]::NewGuid().ToString('N'))
npm.cmd run build -- --outDir $teamflowBuildDir
```

### 預設示範登入帳號
空白開發資料庫初始化時會建立下列示範帳號。驗證本機登入時，也可以先在登入頁註冊一個測試帳號。

- **組長兼 UI 設計**：`lin@teamflow.app`
- **前端核心開發**：`chang@teamflow.app`
- **後端與資料整理**：`chen@teamflow.app`

---

## 📁 系統目錄結構

```text
├── AGENTS.md                     # Codex 專案規範
├── SYSTEM_ARCHITECTURE.md        # 模組與業務流程索引
├── index.html                    # Vue SPA 入口
├── server.js                     # REST API 與靜態資源託管
├── api/                          # Vercel API 請求入口
├── server/
│   └── db.js                     # Turso/libSQL 連線、Schema 與示範資料
├── css/                          # 全域樣式、設計變數與動畫
├── src/                          # Vue 3 與 TypeScript 前端
│   ├── api/                      # REST API 客戶端
│   ├── stores/                   # Pinia 狀態與同步
│   ├── types/                    # 資料型別與狀態契約
│   ├── router/                   # Vue Router 路由與守衛
│   ├── components/               # 共用元件、彈窗與看板
│   └── views/                    # 專案、任務、儀表板等頁面
└── dist/                         # Vite 建置產物
```
