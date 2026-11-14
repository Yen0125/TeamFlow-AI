# 專案程式碼檢索與分析規範 (Code Navigation Guidelines)

為提升開發效率並大幅節省 AI Token 消耗，於本專案進行任何檔案搜尋、除錯、重構或功能擴充時，必須嚴格遵守以下行為守則：

## 1. 架構優先原則 (Architecture-First Navigation)
- 在執行全域搜尋或尋找實作程式碼之前，**必須優先讀取根目錄之 `SYSTEM_ARCHITECTURE.md`**。
- 透過架構文件快速定位功能所屬之檔案路徑，嚴格禁止進行盲目、跨所有檔案的廣域全文搜尋。

## 2. 頭部註解快速檢索原則 (Header-First Reading)
- 在開啟或分析任何程式碼檔案時，**必須優先讀取檔案頂部之「區塊導航索引 (Block Navigation Index)」**。
- 依據頭部註解之行號索引，直接使用精確行號範圍（`StartLine` / `EndLine`）讀取目標區塊，避免一次載入整份大型檔案以減少 Context 消耗。

## 3. 模組職責邊界原則 (Separation of Concerns)
- **視覺美學與樣式**：修改樣式時前往 `css/`，禁止在 JS 視圖中插入大型行內樣式。
- **資料存取與模型**：LocalStorage 持久化位於 `js/storage.js`，型態定義位於 `js/types.js`。
- **演算法與狀態流轉**：AI 分工推薦位於 `js/recommender.js`，狀態與自動校正位於 `js/state.js`。
- **視圖介面渲染**：各業務視圖獨立位於 `js/views/`。
- **核心協同與彈窗**：應用程式初始化與彈窗表單處理位於 `js/app.js` 與 `js/ui/`。
