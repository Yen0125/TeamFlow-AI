# 小組專案協作與任務分工追蹤平台 (TeamFlow v2) - 系統檔案架構指南

本文件記錄平台的整體架構設計、模組職責劃分 (Separation of Concerns) 與各檔案的所處位置及導航索引。在進行任何功能查找、除錯或擴充前，請優先閱讀本文件以快速定位目標檔案。

---

## 📁 系統目錄樹概覽 (Directory Map)

```text
d:\學校\專題實作\分工不均\小組分工進度追蹤平台v2/
├── SYSTEM_ARCHITECTURE.md        # [本文件] 全系統架構與檔案功能索引指南
├── GEMINI.md                     # AI 工作區行為守則（架構優先檢索與頭部註解閱讀原則）
├── package.json                  # 全端專案依賴 (Vue 3, Vite, Pinia, Vue Router, TypeScript, bcryptjs)
├── vite.config.ts                # Vite 建置與 Dev Proxy 代理設定 (@/ -> src/*)
├── tsconfig.json                 # TypeScript 編譯與路徑映射
├── index.html                    # SPA 單頁面進入點 (<div id="app"></div>)
├── server.js                     # 全端整合 RESTful API 與 dist/ 靜態資源託管伺服器
│
├── server/                       # 後端資料庫引擎
│   └── db.js                     # SQLite (node:sqlite) 關聯資料庫 Schema 與種子資料
├── data/                         # 資料庫實體儲存目錄
│   └── teamflow.db               # SQLite 永久化資料庫檔案
│
├── css/                          # 視覺樣式設計系統 (Pastel Minimalist 視覺設計 Token)
│   ├── variables.css             # 設計 Token：淡色系配色 (鼠尾草綠/霧灰藍/薰衣草紫/杏桃粉)
│   ├── base.css                  # CSS Reset、字型排版規範、全域按鈕與表單控制項
│   ├── components.css           # 跨視圖通用組件：導航列、頭像組、狀態徽章、進度條、Toast
│   ├── views.css                 # 業務專屬版面：專案卡片網格、看板 6 欄網格、RWD 響應式斷點
│   └── animations.css            # 動畫效果：滑動轉場動畫、卡關求助呼吸燈、視窗淡入微互動
│
├── src/                          # 【核心前端】Vue 3 + Vite + TypeScript 前端模組架構
│   ├── main.ts                   # 應用程式進入點 (createApp, Pinia, Vue Router, 全域樣式注入)
│   ├── App.vue                   # 根組件 (Navbar, RouterView, 全域彈窗容器, Toast, Confetti)
│   ├── types/                    # TypeScript 型態定義 (User, Project, Task, Phase, Member)
│   │   └── index.ts              # 集中定義全系統資料契約與狀態常數
│   ├── api/                      # RESTful API 客戶端 (Bearer 認證自動注入、端點封裝)
│   │   └── index.ts              # Fetch API 封裝 (Auth, Projects, Tasks, Phases, Realtime Sync)
│   ├── stores/                   # Pinia 集中狀態管理
│   │   ├── auth.ts               # 使用者認證 Store (Token, 登入/註冊/登出, 權限判定)
│   │   ├── project.ts            # 專案與任務 Store (CRUD, 權限隔離, 狀態自動校正, SSE 即時同步)
│   │   └── ui.ts                 # 介面回饋 Store (彈窗狀態, 微通知, 彩帶動畫觸發)
│   ├── router/                   # Vue Router 路由系統
│   │   └── index.ts              # (/projects, /board, /tasks, /dashboard, /my-tasks, /profile, /login)
│   ├── components/               # 可複用 UI 組件庫
│   │   ├── layout/               # 頁面骨幹組件 (Navbar, WorkspaceHeader, NotificationsDropdown)
│   │   ├── modals/               # 模態彈窗 (TaskDetailModal, TaskFormModal, PhaseFormModal, etc.)
│   │   ├── kanban/               # 看板組件 (KanbanBoard, KanbanCard, 觸控拖曳)
│   │   └── common/               # 通用反饋 (ToastContainer, ConfettiCanvas)
│   └── views/                    # 獨立路由頁面 (ProjectsView, KanbanView, TasksView, etc.)
│
├── dist/                         # Vite 生產環境優化打包產物目錄 (由 server.js 自動優先託管)
│   ├── index.html                # 壓縮優化之 SPA HTML 產物
│   └── assets/                   # JS Chunks 與 CSS Bundle
│
└── archive/                      # 歷史舊版封存目錄 (不參與生產運行)
    └── legacy_vanilla/           # 舊版原生前端 (Vanilla JS) 歷史檔案封存區
        ├── README.md             # 封存說明文件
        ├── index.vanilla.html    # 舊版單頁 HTML 結構
        └── js/                   # 舊版原生 JS 檔案 (app.js, state.js, recommender.js 等)
```

---

## 🧭 各檔案核心職責與定位索引 (File Directory & Exports Index)

| 檔案路徑 | 模組名稱 | 核心責任與重要函式 / 常數 | 依賴項 |
| :--- | :--- | :--- | :--- |
| `index.html` | SPA 進入點 | 應用程式進入 HTML、`<div id="app"></div>`、掛載 `/src/main.ts` | Vite |
| `server.js` | 全端伺服器 | 整合 RESTful API 路由 (/api/*) 與 dist/ 靜態資源託管，支援 Bearer Token 驗證與 SSE 即時同步 | `server/db.js`, `bcryptjs` |
| `server/db.js` | 資料庫引擎 | 使用 `node:sqlite` 建立關聯資料庫 Schema (users, projects, tasks, sessions 等) 與 bcrypt 種子 | `node:sqlite`, `bcryptjs` |
| `src/main.ts` | 前端啟動主檔 | 初始化 Vue 3 應用、註冊 Pinia 與 Vue Router、引入全域 CSS 設計系統 | `vue`, `pinia`, `vue-router` |
| `src/App.vue` | 前端根組件 | 佈局 Navbar、`<router-view>`、集中掛載 7 大全域彈窗、Toast 通知容器與彩帶 Canvas | `vue-router`, 各彈窗組件 |
| `src/types/index.ts` | 型態常數契約 | `User`, `Project`, `Task`, `Phase`, `TASK_STATUS_CONFIG`, `TASK_PRIORITY_CONFIG` 等 | 無 |
| `src/api/index.ts` | 前端 API 客戶端 | 集中封裝 `/api/*` REST 請求、管理 Token 與 401 攔截跳轉 | 原生 Fetch API |
| `src/stores/auth.ts` | 認證狀態 Store | 管理 Token、目前登入者、登入/註冊/登出、個人檔案修改 | `api`, `uiStore` |
| `src/stores/project.ts` | 專案狀態 Store | 專案與任務 CRUD、生命週期自動校正、SSE 即時協同同步與輪詢備援 | `api`, `uiStore`, `authStore` |
| `src/stores/ui.ts` | UI 互動 Store | 全域 Toast 訊息堆疊、彈窗開關控制 (`activeModal`)、彩帶發射觸發 | 無 |
| `src/router/index.ts` | 前端路由引擎 | 歷史紀錄路由設定、路由守衛（Auth Guard 阻斷未登入存取） | `vue-router`, `authStore` |
| `src/views/ProjectsView.vue` | 專案總覽頁 | 登入者參與專案列表、建立/加入專案、加權完成進度、成員大頭貼 | `projectStore`, `uiStore` |
| `src/views/KanbanView.vue` | 任務看板頁 | 6 欄看板（含拖曳、手機版單欄滑動切換、快速流轉按鈕） | `projectStore`, `uiStore` |
| `src/views/TasksView.vue` | 任務清單管理頁 | 階段分區摺疊展開、任務搜尋與多重篩選、次要資訊橫向並排、AI 分區與任務生成 | `projectStore`, `uiStore` |
| `src/views/DashboardView.vue` | 專案儀表板頁 | 加權進度統計、卡關求助專區置頂、時程警示、工作負荷分配 | `projectStore` |
| `src/views/MyTasksView.vue` | 個人任務台 | 「待我處理」「待他人審核」「需要審核」分組工作台、幕後付出紀錄 | `projectStore`, `uiStore` |
| `src/views/MembersView.vue` | 組員與合作頁 | 成員技能專長評級、週可用工時、任務分工分佈 | `projectStore` |
| `src/views/SettingsView.vue` | 專案設定頁 | 專案基本資料修改、雙軌成果審核開關、專案邀請碼產生、封存/刪除 | `projectStore`, `uiStore` |
| `src/views/ProfileView.vue` | 個人中心頁 | 個人基本資料檢視、修改職稱/工時/代表色/技能 | `authStore`, `uiStore` |
| `src/views/AuthView.vue` | 登入與註冊頁 | 登入/註冊模式切換、展示帳號快捷填入按鈕 | `authStore`, `uiStore` |
| `css/variables.css` | 設計變數 | Pastel Minimalist 色彩系統 (`--color-sage`, `--color-slate` 等)、陰影、圓角 | 無 |
| `css/base.css` | 基礎樣式 | 標籤重置、滾動條樣式、按鈕 (`.btn-primary`, `.btn-secondary`)、表單控制項 | `variables.css` |
| `css/components.css` | 組件樣式 | `.navbar`, `.user-auth-badge`, `.btn-logout`, `.avatar`, `.badge`, `.card`, `.modal-*`, `.toast-*` | `variables.css` |
| `css/views.css` | 視圖樣式 | 專案卡片佈局、儀表板格線 (`.dashboard-grid`)、看板網格 (`.kanban-board-container`) | `variables.css` |
| `css/animations.css` | 動畫效果 | `@keyframes pulseHelp`, `@keyframes toastSlideIn`, `#confetti-canvas` | `variables.css` |

---

## 🔄 任務生命週期流轉與狀態校正 (Task Status Lifecycle)

```mermaid
flowchart LR
    A["待分派 (Backlog)<br/>無主責人"] -->|"🙋 接手 (指派組員)"| B["待處理 (To Do)<br/>已有人員接手"]
    B -->|"🚀 開始進行"| C["進行中 (In Progress)<br/>推進進度/填寫工時"]
    C -->|"⚠️ 遭遇瓶頸"| F["暫停/需協助 (Blocked)<br/>卡關求助專區置頂"]
    F -->|"🤝 排除障礙"| C
    C -->|"📤 提交成果審核"| D["待審核 (Review)<br/>雙軌審核機制把關"]
    D -->|"↩️ 退回修改 (附改善建議)"| C
    D -->|"✓ 審核通過結案"| E["已完成 (Done)<br/>觸發全螢幕彩帶慶祝 🎉"]
```

---

## ⚡ 檔案閱讀與開發規範 (Developer Guidelines)

1. **先查架構再開檔案**：查找特定功能時，先查閱本文件定位檔案路徑，嚴格禁止盲目全域搜尋。
2. **先讀頭部區塊註解**：開啟任何程式碼檔案時，先檢視檔案頂部的「區塊導航索引」，獲取行號範圍後精準定位。
3. **維持高內聚低耦合**：視圖修改請至 `src/views/`，狀態邏輯請至 `src/stores/`，型態定義請至 `src/types/`，避免跨層污染。
