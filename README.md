# TeamFlow v2 - 小組專案協作與任務分工追蹤平台

> 解決小組專題實作中常見的「分工不均」、「進度落差」與「搭便車」痛點，提供現代簡約體驗、AI 智慧分工輔助與雙軌成果審查機制的專案進度追蹤平台。

---

## 🌟 核心特色功能

1. **Pastel Minimalist 視覺設計**
   - 採用柔和低飽和色彩（鼠尾草綠、霧灰藍、薰衣草紫、杏桃橘），專注於高效協作。
   - 支援 6 欄看板（待分派、待處理、進行中、待審核、已完成、暫停/需協助）流暢水平滾動與拖曳互動。

2. **真實全端身份驗證與資料隔離**
   - 採用 Node.js 原生 RESTful API 與 SQLite (`node:sqlite`) 關聯資料庫。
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

### 環境需求
- **Node.js**: v22+ (建議使用支援原生 `node:sqlite` 之版本)
- **npm**: v10+

### 安裝與啟動
```bash
# 1. 複製儲存庫
git clone https://github.com/<您的使用者名稱>/<儲存庫名稱>.git
cd <儲存庫名稱>

# 2. 安裝後端相依套件
npm install

# 3. 啟動伺服器 (自動建立並初始化 SQLite 資料庫與示範資料)
npm start
```

伺服器啟動後，請於瀏覽器開啟：`http://localhost:5173/`

### 預設示範登入帳號
系統首次啟動時會自動寫入以下種子帳號（密碼皆為 `password123`）：
- **組長兼 UI 設計**：`lin@teamflow.app`
- **前端核心開發**：`chang@teamflow.app`
- **後端與資料整理**：`chen@teamflow.app`

---

## 📁 系統目錄結構

```text
├── index.html                    # SPA 單頁面骨幹與語意化 Modal 模板
├── server.js                     # RESTful API 伺服器與靜態資源託管
├── package.json                  # Node.js 專案設定與依賴
├── server/
│   └── db.js                     # SQLite Schema、密碼雜湊與資料種子
├── data/
│   └── teamflow.db               # 本地 SQLite 資料庫實體
├── css/                          # Pastel Minimalist 樣式系統
│   ├── variables.css             # 設計 Token (色彩、陰影、圓角)
│   ├── base.css                  # CSS Reset、按鈕與表單控制項
│   ├── components.css           # 跨視圖通用組件 (導航列、徽章、Toast)
│   ├── views.css                 # 業務專屬版面 (卡片網格、儀表板、看板)
│   └── animations.css            # 動畫效果 (呼吸燈、彩帶、Toast 淡入)
└── js/                           # 前端 ES6 模組邏輯
    ├── api.js                    # 前端 API 客戶端 (RESTful 請求封裝)
    ├── state.js                  # 狀態中心 (Pub/Sub Store)
    ├── types.js                  # 型態常數與工具函式
    ├── sync.js                   # 協同邀請碼與廣播匯流排
    ├── recommender.js            # AI 智慧推薦與生成引擎
    ├── export.js                 # JSON 備份還原與 CSV 匯出
    ├── ui/                       # 動態清單、彈窗、Toast 與 Confetti
    └── views/                    # 6 大獨立視圖控制器 (總覽/儀表板/看板等)
```
