# 小組專案協作與任務分工追蹤平台 (TeamFlow v2) - 系統檔案架構指南

本文件記錄平台的整體架構設計、模組職責劃分 (Separation of Concerns) 與各檔案的所處位置及導航索引。在進行任何功能查找、除錯或擴充前，請優先閱讀本文件以快速定位目標檔案。

---

## 📁 系統目錄樹概覽 (Directory Map)

```text
d:\學校\專題實作\分工不均\TeamFlow/
├── SYSTEM_ARCHITECTURE.md        # [本文件] 全系統架構與檔案功能索引指南
├── GEMINI.md                     # AI 工作區行為守則（架構優先檢索與頭部註解閱讀原則）
├── package.json                  # Node.js 專案依賴 (bcryptjs, node:sqlite)
├── index.html                    # 系統單頁面視圖骨幹、頂部全域導航與純淨彈窗模板
├── server.js                     # 全端整合 RESTful API 伺服器 (Auth / Projects / Tasks CRUD)
│
├── server/                       # 後端資料庫引擎
│   └── db.js                     # SQLite (node:sqlite) 關聯資料庫 Schema 與 bcrypt 雜湊種子
├── data/                         # 資料庫實體儲存目錄
│   └── teamflow.db               # SQLite 永久化資料庫檔案
│
├── css/                          # 視覺樣式模組 (Pastel Minimalist 視覺系統)
│   ├── variables.css             # 設計 Token：淡色系配色 (鼠尾草綠/霧灰藍/薰衣草紫)、圓角、陰影
│   ├── base.css                  # CSS Reset、字型排版規範、全域按鈕與表單控制項
│   ├── components.css           # 跨視圖通用組件：導航列、Auth Tabs、頭像組、狀態徽章、進度條、Toast
│   ├── views.css                 # 業務專屬版面：專案卡片網格、儀表板佈局、看板 6 欄網格、組員檔案卡
│   └── animations.css            # 動畫效果：結案彩帶動畫、卡關求助呼吸燈、視窗淡入微互動
│
└── js/                           # 前端程式邏輯模組 (ES6 Modules)
    ├── api.js                    # 前端 API 客戶端 (Bearer Token 認證、RESTful 通訊封裝)
    ├── types.js                  # 核心資料常數：6 欄任務狀態 (待分派至已完成)、優先度、星級、日期工具
    ├── storage.js                # 本地輔助管理 (Token、備份還原)
    ├── sync.js                   # 協同同步匯流排 (BroadcastChannel 跨視窗即時同步、邀請碼編解碼)
    ├── export.js                 # 匯入與匯出服務 (完整專案 JSON 備份/還原、Excel 相容 UTF-8 BOM CSV 匯出)
    ├── recommender.js            # AI 智慧分工推薦與生成引擎 (階段分區自動規劃、待辦任務自動生成、專長與工時適配推薦)
    ├── state.js                  # 核心狀態中心 (Pub/Sub Store、全面介接 Api.js 與生命週期狀態自動校正)
    │
    ├── ui/                       # 視覺回饋與互動視窗控制
    │   ├── toast.js              # 淡色系微通知提示元件 (Success / Warning / Danger / Info)
    │   ├── confetti.js           # 結案雙軌審核通過全螢幕 Canvas 慶祝彩帶粒子系統
    │   ├── modal.js              # 彈窗生命週期管理器 (開啟、關閉、背景點擊防呆、ESC 鍵監聽)
    │   └── dynamicList.js        # 動態互動式清單元件 (廢棄手動逗號格式，支援 ＋ 新增與 － 刪除方框)
    │
    ├── views/                    # 獨立視圖控制器 (View Renderers)
    │   ├── projectsView.js       # 專案總覽視圖：依 API 權限過濾專案、加權進度計算、空狀態引導
    │   ├── dashboardView.js      # 專案儀表板：工時進度環、卡關求助專區置頂、組員負載分佈、AI 歷程 Log
    │   ├── tasksView.js          # 任務清單管理：階段分區折疊、刪除防呆、多維度即時篩選、快捷流轉按鈕
    │   ├── myTasksView.js        # 個人任務管理：依「待我處理」「待他人審核 (具體成員核准名單)」「需要審核」三組聚光呈現
    │   ├── kanbanView.js         # 進度看板：6 欄工作流 (待分派/待處理/進行中/待審核/已完成/暫停)、拖曳放置
    │   ├── membersView.js        # 組員與合作概況：專長五星評級、負責任務與難度工時、幕後除錯/審查支援連結
    │   ├── settingsView.js       # 專案設定：專案資料修改、雙軌成果審核開關、專案封存、JSON/CSV 備份
    │   └── personalView.js       # 個人中心：跨專案彙整我的主責任務與我協作的任務、登出按鈕
    │
    └── app.js                    # 核心應用程式進入點：API 認證流程、表單提交綁定、任務詳情抽屜
```

---

## 🧭 各檔案核心職責與定位索引 (File Directory & Exports Index)

| 檔案路徑 | 模組名稱 | 核心責任與重要函式 / 常數 | 依賴項 |
| :--- | :--- | :--- | :--- |
| `index.html` | 視圖骨幹 | 應用程式進入 HTML、頂部導航骨幹、登入者身分徽章與登出、11 個語意化 Modal 模板、Confetti Canvas | `css/*`, `js/app.js` |
| `server.js` | 全端伺服器 | 整合 RESTful API 路由 (/api/*) 與靜態資源服務，支援 Bearer Token 驗證 | `server/db.js`, `bcryptjs` |
| `server/db.js` | 資料庫引擎 | 使用 `node:sqlite` 建立關聯資料庫 Schema (users, projects, tasks, sessions 等) 與 bcrypt 種子 | `node:sqlite`, `bcryptjs` |
| `js/api.js` | 前端 API 客戶端 | 集中封裝 `/api/*` REST 請求、管理 Token 與 401 攔截跳轉 | 原生 Fetch API |
| `css/variables.css` | 設計變數 | Pastel Minimalist 色彩系統 (`--color-sage`, `--color-slate` 等)、陰影、圓角 | 無 |
| `css/base.css` | 基礎樣式 | 標籤重置、滾動條樣式、按鈕 (`.btn-primary`, `.btn-secondary`)、表單控制項 | `variables.css` |
| `css/components.css` | 組件樣式 | `.navbar`, `.user-auth-badge`, `.btn-logout`, `.avatar`, `.badge`, `.card`, `.modal-*`, `.toast-*` | `variables.css` |
| `css/views.css` | 視圖樣式 | 專案卡片佈局、儀表板格線 (`.dashboard-grid`)、看板網格 (`.kanban-board-container`) | `variables.css` |
| `css/animations.css` | 動畫效果 | `@keyframes pulseHelp`, `@keyframes toastSlideIn`, `#confetti-canvas` | `variables.css` |
| `js/types.js` | 型態常數 | `TASK_STATUS` (含待審核)、`TASK_PRIORITY`、`TASK_DIFFICULTY`、`formatDate()`、`generateId()` | 無 |
| `js/storage.js` | 資料持久化 | `StorageService`: `getCurrentUser()`, `setCurrentUser()`, `getAllKnownUsers()`, `getProjects()`, `saveProject()` | `types.js` |
| `js/sync.js` | 跨窗即時同步 | `SyncService`: `BroadcastChannel`, `generateInviteData()`, `parseInviteData()` | `storage.js` |
| `js/export.js` | 資料備份匯出 | `ExportService`: `exportProjectJSON()`, `importProjectJSON()`, `exportTasksCSV()` (含 UTF-8 BOM) | `types.js` |
| `js/recommender.js` | AI 分工推薦 | `AIRecommender`: `recommend()`, 技能星級算分、週剩餘工時負載均衡、學習目標加分、技能缺口警示 | 無 |
| `js/state.js` | 狀態中心 | `appState`: Pub/Sub 模式、真實帳號登入/登出 (`login()`, `logout()`)、專案權限動態隔離 (`getUserProjects()`) | `storage.js`, `sync.js` |
| `js/ui/toast.js` | 微通知元件 | `Toast`: `Toast.success()`, `Toast.warning()`, `Toast.danger()`, `Toast.info()` | 無 |
| `js/ui/confetti.js` | 彩帶動畫 | `Confetti`: `Confetti.fire()`, Canvas 粒子物理運算 | 無 |
| `js/ui/modal.js` | 彈窗管理器 | `Modal`: `Modal.open()`, `Modal.close()`, `data-prevent-close` 登入強制鎖定 | 無 |
| `js/views/projectsView.js` | 專案總覽控制器 | `ProjectsView`: 動態依登入者過濾參與專案、工時加權進度、權限隔離空狀態 | `state.js`, `types.js` |
| `js/views/dashboardView.js` | 儀表板控制器 | `DashboardView`: 加權進度統計、卡關專區置頂、時程警示、負載飽和圖、AI 歷程 Log | `state.js`, `types.js` |
| `js/views/tasksView.js` | 任務清單控制器 | `TasksView`: 階段分區、刪除防呆、多維即時篩選、以登入者接手/開始/提審/審核 | `state.js`, `types.js` |
| `js/views/kanbanView.js` | 進度看板控制器 | `KanbanView`: 6 欄看板 (待分派➜待處理➜進行中➜待審核➜已完成➜暫停)、卡片操作與拖曳 | `state.js`, `types.js` |
| `js/views/membersView.js` | 組員檔案控制器 | `MembersView`: 組員五星專長清單、每週可用工時、幕後隱形投入紀錄表、協調留言板 | `state.js`, `types.js` |
| `js/views/settingsView.js` | 專案設定控制器 | `SettingsView`: 專案基本設定修改、雙軌成果審核開關、JSON 備份還原、CSV 匯出、封存與刪除 | `state.js`, `export.js` |
| `js/views/personalView.js` | 個人中心控制器 | `PersonalView`: 跨專案彙整登入者主責任務與協作任務、個人專長與學習目標修改入口、登出按鈕 | `state.js`, `types.js` |
| `js/app.js` | 核心協同控制器 | `App`: `init()`, 登入驗證彈窗與權限狀態監聽、11 大 Modal 表單提交綁定、任務詳情雙軌審核抽屜流程 | 全部模組 |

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
3. **維持高內聚低耦合**：視圖修改請至 `js/views/`，資料運算請至 `js/recommender.js` 或 `js/state.js`，避免跨層污染。
