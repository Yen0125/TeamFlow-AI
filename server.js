/**
 * ============================================================================
 * 模組名稱：前後端整合全端伺服器 (Fullstack Application Server & REST API)
 * 檔案路徑：server.js
 * 核心職責：整合 Node.js 原生 HTTP 伺服器、靜態前端資源託管、SQLite 資料庫 (node:sqlite)
 *          以及完整的 RESTful API 端點 (使用者 bcrypt 註冊/登入驗證、專案與任務 CRUD、權限隔離)。
 * 
 * 區塊導航索引 (Block Navigation Index)：
 * 1. [Line 25-50]  模組匯入、常數定義 (PORT: 5173, MIME_TYPES) 與 DB 連線
 * 2. [Line 52-95]  共用工具函式 (parseJsonBody, sendJson, getAuthUser, sanitizeUser)
 * 3. [Line 97-200] 身份驗證 API 路由 (/api/auth/register, /api/auth/login, /api/auth/me, /api/auth/logout)
 * 4. [Line 202-360]專案管理 API 路由 (GET /api/projects, POST /api/projects, GET /api/projects/:id, PUT, DELETE, join)
 * 5. [Line 362-460]任務管理 API 路由 (POST /api/projects/:id/tasks, PUT /api/tasks/:id, DELETE /api/tasks/:id)
 * 6. [Line 462-520]階段分區、幕後投入與留言 API 路由 (/api/projects/:id/phases, invisible, notes)
 * 7. [Line 522-570]前端靜態資源託管 (MIME-type 映射、SPA 路由 Fallback) 與伺服器監聽啟動
 * ============================================================================
 */

const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { db, initSchema } = require('./server/db.js');

// Initialize Turso Cloud Database Schema and Seeds
initSchema().catch(err => console.error('[Turso Init Error]', err));

const PORT = 5173;
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json; charset=utf-8'
};

/**
 * Helper: Parse JSON Request Body (相容原生 HTTP 串流與 Vercel Serverless Function 預先解析)
 */
function parseJsonBody(req) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'object') return Promise.resolve(req.body);
    if (typeof req.body === 'string') {
      const trimmed = req.body.trim();
      if (!trimmed || trimmed === 'undefined' || trimmed === 'null') {
        return Promise.resolve({});
      }
      try {
        const parsed = JSON.parse(trimmed);
        return Promise.resolve(typeof parsed === 'object' && parsed !== null ? parsed : {});
      } catch (err) {
        // Fallback to stream parsing if string was invalid or partial
      }
    }
  }

  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk.toString();
    });
    req.on('end', () => {
      const trimmed = (body || '').trim();
      // 空內容、純空白字元、null 或 undefined 均安全解析為空物件
      if (!trimmed || trimmed === 'undefined' || trimmed === 'null') {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(trimmed);
        resolve(typeof parsed === 'object' && parsed !== null ? parsed : {});
      } catch (err) {
        const snippet = trimmed.length > 80 ? trimmed.substring(0, 80) + '...' : trimmed;
        console.warn(`[JSON Parse Warning] ${req.method} ${req.url} - 請求內容非合法 JSON (${snippet})`);
        const parseErr = new Error('無效的 JSON 請求格式 (Invalid JSON)');
        parseErr.statusCode = 400;
        reject(parseErr);
      }
    });
    req.on('error', reject);
  });
}

/**
 * Helper: Send JSON Response
 */
function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS'
  });
  res.end(JSON.stringify(data));
}

/**
 * ============================================================================
 * AI 大模型動態生成服務 (Gemini API & Dynamic Semantic Engine)
 * ============================================================================
 */
async function callGeminiApi(prompt, systemInstruction = '', apiKey = null) {
  const key = apiKey || process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!key) return null;

  const requestBody = JSON.stringify({
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    systemInstruction: systemInstruction ? { parts: [{ text: systemInstruction }] } : undefined,
    generationConfig: {
      temperature: 0.7,
      responseMimeType: 'application/json'
    }
  });

  return new Promise((resolve) => {
    try {
      const u = new URL(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${key}`);
      const req = https.request(u, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(requestBody)
        },
        timeout: 10000
      }, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          if (res.statusCode >= 200 && res.statusCode < 300) {
            try {
              const parsed = JSON.parse(data);
              const text = parsed?.candidates?.[0]?.content?.parts?.[0]?.text;
              resolve(text ? JSON.parse(text) : null);
            } catch (e) {
              console.warn('[Gemini Parse Error]', e.message);
              resolve(null);
            }
          } else {
            console.warn('[Gemini API Response Status]', res.statusCode, data.substring(0, 200));
            resolve(null);
          }
        });
      });

      req.on('error', (e) => {
        console.warn('[Gemini Request Error]', e.message);
        resolve(null);
      });

      req.on('timeout', () => {
        req.destroy();
        resolve(null);
      });

      req.write(requestBody);
      req.end();
    } catch (e) {
      resolve(null);
    }
  });
}

/**
 * 智慧動態生成階段分區 (依據專案名稱與簡介動態產生分區名稱與分區目標) (需求 2: 完整動態生成)
 */
async function generatePhasesDynamic(title, description, apiKey = null) {
  // 1. 嘗試呼叫真實 Gemini API
  const prompt = `你是專業專案管理顧問與系統架構師。請針對以下專案：
專案名稱：「${title}」
專案目標與簡介：「${description}」

請依據此專案的實際業務與技術脈絡，量身動態規劃 4 個核心任務分區 (Phases)。
分區必須高度契合專案主題，不可給予通用或套版內容，每次規劃請提供富有創意且針對該題目的不同切角。
每個分區必須包含：
1. title: 分區名稱 (包含階段序號與專屬主題名稱，如「第一階段：...」)
2. goal: 分區目標 (具體說明此階段預計達成的核心里程碑產出、技術規格與驗收標準)
3. order: 數字順序 (1, 2, 3, 4)

請嚴格輸出符合以下 JSON 格式：
{
  "phases": [
    { "title": "第一階段：...", "goal": "...", "order": 1 },
    { "title": "第二階段：...", "goal": "...", "order": 2 },
    { "title": "第三階段：...", "goal": "...", "order": 3 },
    { "title": "第四階段：...", "goal": "...", "order": 4 }
  ]
}`;

  const aiResult = await callGeminiApi(prompt, '你是一名嚴謹的專案架構師，產出高品質且富含題目特點的繁體中文 JSON。', apiKey);
  if (aiResult && Array.isArray(aiResult.phases) && aiResult.phases.length > 0) {
    return sanitizePhasesOutput(aiResult.phases, title);
  }

  // 2. 本地高階語意動態生成器 (Deep Dynamic Combinatorial Semantic Generator)
  const fullText = `${title} ${description}`.trim();
  const cleanTitle = (title || '').replace(/^(專案|開發|建立|設計|實作)/, '').replace(/未命名專案/g, '').trim() || '核心業務';

  // 提取具體關鍵名詞
  const extractedWords = [];
  const keywordRegexes = [
    /(二手書|書籍|二手|校園|學生|面交|拍賣|市集|交易|商品)/g,
    /(介面|原型|體驗|互動|前端|web|網頁|設計|ui|ux|figma)/g,
    /(平台|軟體|api|前後端|資料庫|後端|伺服器|node|架構)/g,
    /(ai|機器學習|資料|數據|分析|模型|預測|演算法|智慧|推薦)/g,
    /(社群|聊天|通訊|訊息|通知|推播|分工|小組|協同|團隊)/g,
    /(行銷|品牌|營運|電商|推廣|活動|市場|企劃|商業|金流)/g,
    /(健康|醫療|手環|iot|物聯網|硬體|感測|即時|監控)/g,
    /(遊戲|美術|動畫|影音|關卡|劇情|角色|3d)/g
  ];

  keywordRegexes.forEach(rx => {
    const matches = fullText.match(rx);
    if (matches) {
      matches.forEach(m => {
        if (!extractedWords.includes(m)) extractedWords.push(m);
      });
    }
  });

  const coreTopic = extractedWords.length > 0 
    ? extractedWords.slice(0, 3).join('與') 
    : cleanTitle;

  // 隨機選擇切角典範 (Paradigm) 以達成每次生成都不相同
  const paradigms = [
    // 典範 A: 精實敏捷與 MVP 驗證路徑
    [
      {
        action: '痛點洞察與核心假說驗證',
        goal: `針對「${cleanTitle}」的目標使用者進行深度情境調研，釐清 ${coreTopic} 之核心需求，產出驗收規格說明書 (SRS) 與使用者旅程地圖。`
      },
      {
        action: `${coreTopic} 關鍵流程與互動原型設計`,
        goal: `繪製高保真 Figma 線框圖與可點擊互動原型，確立設計規範庫 (Design System)，並通過第一輪同儕易用性走查。`
      },
      {
        action: '最小可行產品 (MVP) 核心功能實作',
        goal: `實作前後端 RESTful API、資料庫關聯表與業務核心邏輯，確保「${cleanTitle}」關鍵使用路徑可順暢端到端運作。`
      },
      {
        action: '全面整合驗收、成果部署與結案報告',
        goal: `執行整體系統邊界與異常壓力測試，完成雙軌成果同儕審核，編撰期末成果發表簡報並完成生產環境部署。`
      }
    ],
    // 典範 B: 現代全端系統工程與架構實踐
    [
      {
        action: '系統架構設計與資料實體建模',
        goal: `完成「${cleanTitle}」全域架構拓撲規劃、資料庫實體關聯圖 (ERD) 與 API 端點規格制定，確保系統高可擴展性。`
      },
      {
        action: `${coreTopic} 核心業務服務與資料持久化開發`,
        goal: `實作關聯式資料庫 Migration、CRUD 核心邏輯與後端安全驗證機制，落實「${cleanTitle}」之數據處理管線。`
      },
      {
        action: '響應式前端介面切版與動態狀態串接',
        goal: `依照設計原型開發跨平台響應式 UI 元件，對接後端 API 實現即時非同步狀態流轉與防呆回饋提示。`
      },
      {
        action: '效能調優、安全性稽核與成果展示發表',
        goal: `排查頁面載入速度瓶頸，進行資料安全防護檢驗與權限邊界測試，並製作完整專案結案操作手冊與展示 Slide。`
      }
    ],
    // 典範 C: 使用者體驗與產品閉環迭代
    [
      {
        action: '使用者故事挖掘與功能邊界界定',
        goal: `梳理「${cleanTitle}」各類利害關係人需求要點，定義關鍵功能優先級與各里程碑驗收指標 (KPI)。`
      },
      {
        action: `${coreTopic} 視覺風格定調與高保真介面設計`,
        goal: `建立色票與排版層級規範，輸出高質感 Figma 原型並進行組內走查，優化資訊架構與視覺易讀性。`
      },
      {
        action: '核心功能模組模組化研發與跨端整合',
        goal: `完成「${cleanTitle}」之核心功能模組開發、前後端非同步資料整合與例外錯誤處理機制。`
      },
      {
        action: '同儕雙軌審核驗收、使用者回饋與成效總結',
        goal: `邀請目標族群進行操作測試並收集優化反饋，落實全員審核結案，完成最終專案成果發表與歸檔。`
      }
    ],
    // 典範 D: 數據驅動與智慧協同整合
    [
      {
        action: '業務問題定義與技術選型評估',
        goal: `針對「${cleanTitle}」目標，評估第三方套件與架構可行性，產出技術規格手冊與時程甘特圖。`
      },
      {
        action: `${coreTopic} 模組開發與邏輯演算驗證`,
        goal: `建置資料處理與業務核心演算模組，編寫單元測試以確保 ${coreTopic} 之準確性與穩定度。`
      },
      {
        action: '前後端互動式視圖整合與即時通知機制',
        goal: `串接客戶端介面與即時狀態更新，打造流暢直覺的操作反饋與視覺化狀態呈現。`
      },
      {
        action: '系統整合壓測、部署發布與專題成果總結',
        goal: `完成生產環境部署、資料備份機制測試與雙軌審查結案，整理展示簡報與操作教學。`
      }
    ]
  ];

  // 隨機選取一個典範
  const selectedParadigm = paradigms[Math.floor(Math.random() * paradigms.length)];

  // 加入時間戳變異詞彙，確保每次產出文字具備隨機性與多樣性
  const stageOrdinals = ['第一階段', '第二階段', '第三階段', '第四階段'];
  
  const localPhases = selectedParadigm.map((p, idx) => ({
    title: `${stageOrdinals[idx]}：${cleanTitle} ${p.action}`,
    goal: p.goal,
    order: idx + 1
  }));
  return sanitizePhasesOutput(localPhases, title);
}

/**
 * 智慧動態生成任務檢查清單 (依據任務標題、所屬分區與任務說明) (需求 9)
 */
async function generateChecklistDynamic(taskTitle, taskDescription, phaseTitle, phaseGoal, apiKey = null) {
  const prompt = `你是敏捷專案的技術主管。針對以下任務：
任務名稱：「${taskTitle}」
所屬分區：「${phaseTitle || '專案分區'}」
分區目標：「${phaseGoal || '達成階段里程碑'}」
任務說明：「${taskDescription || '無特別說明'}」

請針對此任務的技術與驗收細節，拆解出 3 到 6 項條理分明、可獨立勾選執行的步驟檢查清單 (Checklist items)。
每項檢查清單應為精簡的具體行動敘述（例如：「定義資料表關聯與建立索引結構」或「完成高保真 Mockup 並匯出設計元件標記」）。

請嚴格輸出符合以下 JSON 格式：
{
  "checklist": [
    "步驟一...",
    "步驟二...",
    "步驟三...",
    "步驟四..."
  ]
}`;

  const aiResult = await callGeminiApi(prompt, '你是一名嚴謹的技術指導，產出繁體中文 JSON 檢查清單。', apiKey);
  if (aiResult && Array.isArray(aiResult.checklist) && aiResult.checklist.length > 0) {
    return aiResult.checklist;
  }

  // 本地高階語意動態生成
  const cleanTitle = (taskTitle || '任務實作').trim();
  const fullContext = cleanTitle + ' ' + (taskDescription || '');
  const isDesign = /(設計|ui|ux|介面|原型|figma|視覺)/i.test(fullContext);
  const isBackend = /(api|後端|資料庫|sql|伺服器|架構|模組)/i.test(fullContext);
  const isFrontend = /(前端|畫面|組件|css|html|畫面|點擊)/i.test(fullContext);
  const isSpec = /(規格|需求|訪談|調研|文件|手冊|報告)/i.test(fullContext);

  if (isDesign) {
    return [
      `梳理「${cleanTitle}」的目標使用者流程與視覺層級規範`,
      `於 Figma 建立標準色票、字型階層與可複用組件庫`,
      `繪製高保真操作畫面並配置元件懸浮與點擊互動狀態`,
      `執行組內同儕介面走查，針對反饋微調間距與易讀性`,
      `匯出標註規格與切圖資源，登錄交付連結`
    ];
  }

  if (isBackend) {
    return [
      `確認「${cleanTitle}」之資料欄位模型與 API 請求/回應規格`,
      `撰寫關聯資料表 Schema，配置索引約束與外鍵關聯`,
      `實作後端 Controller 與 Service 業務處理邏輯`,
      `加入邊界條件檢核、防呆機制與標準錯誤代碼`,
      `執行本機端到端 API 呼叫測試並驗證回應結構`
    ];
  }

  if (isFrontend) {
    return [
      `分析「${cleanTitle}」所需的前端狀態流轉與視覺佈局結構`,
      `編寫語意化 HTML 骨幹並套用響應式 CSS 樣式規範`,
      `封裝資料綁定與事件監聽處理器，接入非同步 API`,
      `驗證跨尺寸裝置 (手機/平板/桌面) 排版一致性`,
      `測試極端長文字與空狀態視覺呈現`
    ];
  }

  if (isSpec) {
    return [
      `收集與歸納「${cleanTitle}」的利害關係人需求要點`,
      `撰寫條理清晰的章節大綱與專案功能邊界說明`,
      `繪製輔助示意圖表 (如流程圖、時序圖或線框圖)`,
      `組織小組共同檢閱會議並修正模糊用詞`,
      `定稿文件版本並匯出標準 PDF/Markdown 交付成果`
    ];
  }

  return [
    `確認「${cleanTitle}」之先備規格要求與驗收指標`,
    `擬定詳細執行步驟並準備所需之工具與參考資源`,
    `落實核心工作項目並進行階段性自我功能檢視`,
    `排查潛在異常與邊界問題，確保符合小組品質水準`,
    `上傳成果交付物或檔案連結，提請組員雙軌審查`
  ];
}

/**
 * 智慧動態生成所需專長關鍵字 (依據任務內容與說明) (需求 10)
 */
async function generateKeywordsDynamic(taskTitle, taskDescription, phaseTitle = '', apiKey = null) {
  const prompt = `你是技術主管。針對以下任務：
任務名稱：「${taskTitle}」
任務說明：「${taskDescription || ''}」
所屬分區：「${phaseTitle || ''}」

請分析此任務所需的最核心 2 到 4 項專業技能關鍵字標籤（例如：["UI設計", "Figma", "使用者研究"] 或 ["Node.js", "RESTful API", "資料庫設計"]）。
請嚴格輸出符合以下 JSON 格式：
{
  "keywords": ["技能一", "技能二", "技能三"]
}`;

  const aiResult = await callGeminiApi(prompt, '你是一名資深專案技術主管，產出繁體中文 JSON 關鍵字陣列。', apiKey);
  if (aiResult && Array.isArray(aiResult.keywords) && aiResult.keywords.length > 0) {
    return aiResult.keywords;
  }

  // 本地高階語意動態技能擷取
  const text = `${taskTitle} ${taskDescription} ${phaseTitle}`.toLowerCase();
  const skillDict = [
    { name: 'UI設計', pattern: /(ui|介面|版面|視覺|排版)/i },
    { name: 'UX研究', pattern: /(ux|體驗|易用性|旅程|調研|訪談)/i },
    { name: 'Figma', pattern: /(figma|原型|mockup|prototype)/i },
    { name: '前端開發', pattern: /(前端|frontend|html|css|javascript|vue|react)/i },
    { name: '後端開發', pattern: /(後端|backend|server|伺服器|node|express|python)/i },
    { name: 'API設計', pattern: /(api|rest|crud|端點|串接)/i },
    { name: '資料庫', pattern: /(資料庫|sql|sqlite|schema|erd|關聯)/i },
    { name: '測試驗收', pattern: /(測試|test|驗收|qa|除錯|debug)/i },
    { name: '規格制定', pattern: /(規格|srs|需求|分析|架構)/i },
    { name: '專案管理', pattern: /(專案|進度|時程|甘特圖|協調)/i },
    { name: '簡報文檔', pattern: /(簡報|文檔|報告|手冊|展示|slide)/i },
    { name: '雲端部署', pattern: /(部署|雲端|上線|devops|docker|環境)/i }
  ];

  const matched = [];
  skillDict.forEach(s => {
    if (s.pattern.test(text)) matched.push(s.name);
  });

  if (matched.length === 0) {
    matched.push('專案實作', '團隊協同');
  }

  return matched.slice(0, 4);
}

/**
 * 智慧動態生成待辦任務 (依據專案目標與簡介 + 分區名稱 + 分區目標動態產生) (需求 2: 完整動態生成)
 */
async function generateTasksDynamic(projectTitle, projectDescription, phaseTitle, phaseGoal, existingTasks = [], apiKey = null) {
  // 1. 嘗試呼叫真實 Gemini API
  const existingTitles = existingTasks.map(t => typeof t === 'string' ? t : (t.title || '')).filter(Boolean);
  const prompt = `你是敏捷專案的技術主管。
專案名稱：「${projectTitle}」
專案目標與簡介：「${projectDescription}」
當前分區名稱 (sectionName)：「${phaseTitle}」
當前分區目標 (sectionGoal)：「${phaseGoal || '達成此階段預期里程碑成果'}」
已存在的任務清單：${existingTitles.length > 0 ? existingTitles.join('、') : '尚無'}

請緊扣該分區的「分區目標」與「專案簡介」，為該分區規劃 3 到 4 項最具體、可獨立執行且未與已存在任務重複的待辦任務 (Tasks)。
請確保任務每次呼叫皆提供不同之具體執行視角與子模組。
每項任務必須包含：
- title: 任務名稱 (具體動詞+成果，例如「設計二手書照片上傳與書況標註組件」)
- description: 任務說明 (清晰描述執行步驟與驗收標準)
- estimatedHours: 預估工時 (數字，建議 2~8 小時)
- difficulty: 難度 ("easy" | "medium" | "hard")
- priority: 優先級 ("low" | "medium" | "high" | "urgent")
- requiredSkills: 所需技能標籤陣列 (例如 ["UI設計", "Figma"] 或 ["Node.js", "API串接"])

請嚴格輸出符合以下 JSON 格式：
{
  "tasks": [
    {
      "title": "...",
      "description": "...",
      "estimatedHours": 4,
      "difficulty": "medium",
      "priority": "high",
      "requiredSkills": ["..."]
    }
  ]
}`;

  const aiResult = await callGeminiApi(prompt, '你是一名資深敏捷技術架構師，產出高品質、高度具體且未重複的繁體中文 JSON 任務清單。', apiKey);
  if (aiResult && Array.isArray(aiResult.tasks) && aiResult.tasks.length > 0) {
    return sanitizeTasksOutput(aiResult.tasks, projectTitle, phaseTitle);
  }

  // 2. 本地高階語意動態任務生成器 (Dynamic Semantic Combinatorial Generator)
  const cleanProj = (projectTitle || '專案').replace(/^(專案|開發|建立|設計|實作)/, '').replace(/未命名專案/g, '').trim() || '專案核心';
  const cleanPhase = (phaseTitle || '').replace(/^(第[一二三四五六七八九十0-9]+階段[：:]|\s*)/g, '').trim() || '核心任務';
  const goalContext = (phaseGoal || '').trim() || cleanPhase;

  // 判定所屬分區屬性
  const isReq = /(需求|規格|規劃|訪談|調研|目標|第一階段|分析|定義)/i.test(cleanPhase + ' ' + goalContext);
  const isDesign = /(設計|ui|ux|介面|原型|視覺|風格|第二階段|線框|figma)/i.test(cleanPhase + ' ' + goalContext);
  const isDev = /(實作|開發|功能|api|前後端|資料庫|串接|模組|第三階段|邏輯|架構)/i.test(cleanPhase + ' ' + goalContext);
  const isTest = /(測試|整合|驗收|部署|發布|上線|第四階段|優化|調優|結案)/i.test(cleanPhase + ' ' + goalContext);

  // 候選任務產生池
  let candidates = [];

  if (isReq) {
    candidates = [
      {
        title: `梳理「${cleanProj}」使用者痛點與繪製旅程地圖`,
        description: `依據「${goalContext}」，訪談目標族群並梳理操作痛點，繪製使用者旅程地圖 (User Journey Map)。`,
        estimatedHours: 4,
        difficulty: 'medium',
        priority: 'high',
        requiredSkills: ['使用者研究', '需求分析']
      },
      {
        title: `撰寫「${cleanProj}」核心功能規格說明書 (SRS)`,
        description: `明確界定主要模組之功能邊界、輸入限制與異常防呆流程，作為後續開發驗收依據。`,
        estimatedHours: 6,
        difficulty: 'medium',
        priority: 'urgent',
        requiredSkills: ['規格書撰寫', '系統分析']
      },
      {
        title: `制定「${cleanProj}」資料欄位實體規格與 ERD 架構`,
        description: `定義各主要資料實體關係、主鍵外鍵約束與關聯型態，落實「${goalContext}」。`,
        estimatedHours: 5,
        difficulty: 'hard',
        priority: 'high',
        requiredSkills: ['資料庫設計', 'ERD建模']
      },
      {
        title: `擬定「${cleanProj}」專案時程甘特圖與驗收 KPI 指標`,
        description: `拆解每週里程碑交付物，評估各模組人力負載並設定雙軌審查檢核點。`,
        estimatedHours: 3,
        difficulty: 'easy',
        priority: 'medium',
        requiredSkills: ['專案管理', '時程規劃']
      },
      {
        title: `進行「${cleanProj}」競品功能調研與差異化定位分析`,
        description: `調研現有類似平台之優劣勢，提出本專案之核心特色功能與防弊策略。`,
        estimatedHours: 4,
        difficulty: 'easy',
        priority: 'medium',
        requiredSkills: ['競品分析', '市場調研']
      }
    ];
  } else if (isDesign) {
    candidates = [
      {
        title: `設計「${cleanProj}」主視覺色票規範與 UI 元件庫`,
        description: `依照「${goalContext}」，在 Figma 建立標準色系、排版字級、按鈕與輸入框等共用 Design Tokens。`,
        estimatedHours: 5,
        difficulty: 'medium',
        priority: 'high',
        requiredSkills: ['UI設計', '設計系統', 'Figma']
      },
      {
        title: `繪製「${cleanProj}」核心流程高保真操作原型 (Mockup)`,
        description: `完成使用者最主要使用動線之高保真互動畫面，配置各元件懸浮與點擊回饋效果。`,
        estimatedHours: 8,
        difficulty: 'hard',
        priority: 'urgent',
        requiredSkills: ['Figma', 'UX互動', '原型製作']
      },
      {
        title: `組織「${cleanProj}」介面易用性評估與組內設計走查`,
        description: `邀請同組成員進行操作走查，收集反饋並調整視覺層次與手機端觸控按鈕間距。`,
        estimatedHours: 3,
        difficulty: 'easy',
        priority: 'medium',
        requiredSkills: ['易用性測試', '設計審查']
      },
      {
        title: `建立「${cleanProj}」空狀態 (Empty State) 與異常引導插畫視覺`,
        description: `設計無資料時之友善提示畫面、網路中斷圖示與表單錯誤警示回饋。`,
        estimatedHours: 4,
        difficulty: 'medium',
        priority: 'low',
        requiredSkills: ['視覺設計', '插畫排版']
      },
      {
        title: `輸出「${cleanProj}」切圖資產與前端標註規格手冊`,
        description: `整理各尺寸 SVG 圖示、標註各間距 Padding/Margin 數值，供前端開發精確還原。`,
        estimatedHours: 3,
        difficulty: 'easy',
        priority: 'medium',
        requiredSkills: ['前端標註', '資產整理']
      }
    ];
  } else if (isDev) {
    candidates = [
      {
        title: `建置「${cleanProj}」資料庫 Schema 與資料表關聯實體`,
        description: `依照「${goalContext}」，編寫關聯式資料庫 Migration 腳本，配置外鍵約束與檢索索引。`,
        estimatedHours: 6,
        difficulty: 'medium',
        priority: 'high',
        requiredSkills: ['資料庫設計', 'SQL', '後端開發']
      },
      {
        title: `實作「${cleanProj}」核心 RESTful API 與業務控制器`,
        description: `編寫主要 CRUD 業務邏輯、身份鑑權中介層、異常處理防呆與標準 JSON 回應。`,
        estimatedHours: 8,
        difficulty: 'hard',
        priority: 'urgent',
        requiredSkills: ['後端開發', 'API設計', 'Node.js']
      },
      {
        title: `開發「${cleanProj}」前端響應式視圖元件與互動綁定`,
        description: `將 Figma 原型還原為語意化組件，封裝動態清單、彈窗互動並落實 RWD 自適應。`,
        estimatedHours: 7,
        difficulty: 'medium',
        priority: 'high',
        requiredSkills: ['前端開發', 'JavaScript', 'CSS']
      },
      {
        title: `對接「${cleanProj}」前後端非同步 API 資料串接與狀態同步`,
        description: `串聯非同步請求，加入 Loading 骨架屏、Toast 微通知反饋與斷網錯誤容錯。`,
        estimatedHours: 6,
        difficulty: 'medium',
        priority: 'urgent',
        requiredSkills: ['API串接', '非同步處理']
      },
      {
        title: `實作「${cleanProj}」資料驗證、權限隔離與安全防護機制`,
        description: `加入後端參數安全檢驗、防止非法越權操作，落實組長與組員權限分離。`,
        estimatedHours: 5,
        difficulty: 'hard',
        priority: 'high',
        requiredSkills: ['資訊安全', '權限控管']
      }
    ];
  } else {
    // 測試、收尾或自訂階段
    candidates = [
      {
        title: `執行「${cleanProj}」端到端功能整合與異常路徑測試`,
        description: `對應「${goalContext}」，逐一驗證主流程、極端邊界數值與防呆阻斷邏輯。`,
        estimatedHours: 5,
        difficulty: 'medium',
        priority: 'high',
        requiredSkills: ['軟體測試', '功能驗證']
      },
      {
        title: `進行「${cleanProj}」系統效能調優、代碼重構與資料庫索引優化`,
        description: `分析載入效能瓶頸，重構冗餘邏輯並優化查詢，確保系統在高負載下順暢回應。`,
        estimatedHours: 5,
        difficulty: 'hard',
        priority: 'medium',
        requiredSkills: ['效能調優', '代碼審查']
      },
      {
        title: `建置「${cleanProj}」生產伺服器部署與資料持久化備份機制`,
        description: `配置服務守護進程、外部連線端口映射與定期資料庫備份任務。`,
        estimatedHours: 6,
        difficulty: 'hard',
        priority: 'urgent',
        requiredSkills: ['雲端部署', 'DevOps']
      },
      {
        title: `編撰「${cleanProj}」成果展示簡報、操作教學手冊與結案檔案`,
        description: `整理專案亮點特色、架構圖解與展示影片，完成雙軌審核結案與文檔歸檔。`,
        estimatedHours: 4,
        difficulty: 'easy',
        priority: 'high',
        requiredSkills: ['成果簡報', '文檔撰寫']
      },
      {
        title: `組織「${cleanProj}」成果發表模擬彩排與雙軌審核評量`,
        description: `邀請組員與外部同儕進行模擬驗收，記錄改善建議並微調展示節奏。`,
        estimatedHours: 3,
        difficulty: 'easy',
        priority: 'medium',
        requiredSkills: ['口語表達', '成果發表']
      }
    ];
  }

  // 排除已存在的任務標題，確保多次生成絕不重複
  const existingTitlesLower = existingTitles.map(t => t.toLowerCase());
  const freshCandidates = candidates.filter(c => {
    const cLower = c.title.toLowerCase();
    return !existingTitlesLower.some(et => et.includes(cLower) || cLower.includes(et));
  });

  // 若候選池皆已存在，動態生成進階增量任務
  if (freshCandidates.length === 0) {
    const randId = Math.floor(Math.random() * 900) + 100;
    const fallbackTasks = [
      {
        title: `優化「${cleanProj}」${cleanPhase}細部體驗 #${randId}`,
        description: `深化「${goalContext}」，針對現有功能進行使用者操作微調與回饋強化。`,
        estimatedHours: 4,
        difficulty: 'medium',
        priority: 'medium',
        requiredSkills: ['使用者體驗', '前端調優']
      },
      {
        title: `實作「${cleanProj}」${cleanPhase}自動化檢驗與防呆 #${randId}`,
        description: `加入例外情境處理、跨裝置相容性檢視與邊界防護。`,
        estimatedHours: 5,
        difficulty: 'hard',
        priority: 'high',
        requiredSkills: ['自動化測試', '品質驗收']
      }
    ];
    return sanitizeTasksOutput(fallbackTasks, projectTitle, phaseTitle);
  }

  // 隨機打亂並取 3~4 項
  const shuffled = [...freshCandidates].sort(() => Math.random() - 0.5);
  const picked = shuffled.slice(0, Math.min(4, Math.max(3, shuffled.length)));
  return sanitizeTasksOutput(picked, projectTitle, phaseTitle);
}

function sanitizeUser(userRow) {
  if (!userRow) return null;
  return {
    id: userRow.id,
    name: userRow.name,
    email: userRow.email,
    role: userRow.role || '專案組員',
    avatar: userRow.avatar || null,
    avatarColor: userRow.avatar_color || '#6B8F77',
    weeklyCapacityHours: userRow.weekly_capacity_hours || 15,
    skills: JSON.parse(userRow.skills_json || '[]'),
    learningGoals: JSON.parse(userRow.learning_goals_json || '[]'),
    createdAt: userRow.created_at
  };
}

/**
 * Fast In-Memory Session Cache (有效減少跨國雲端資料庫往返延遲)
 */
const userSessionCache = new Map(); // token -> { user, expiresAt, cacheUntil }

/**
 * Helper: Authenticate User by Token (單一 JOIN 查詢 + 記憶體快取加速)
 */
async function getUserByToken(token) {
  if (!token) return null;
  const now = Date.now();
  const cached = userSessionCache.get(token);
  if (cached && cached.cacheUntil > now) {
    if (new Date(cached.expiresAt).getTime() > now) {
      return cached.user;
    } else {
      userSessionCache.delete(token);
      await db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
      return null;
    }
  }

  // 透過單一 JOIN 查詢在 1 次資料庫往返內同時驗證 Session 與讀取使用者資料
  const row = await db.prepare(`
    SELECT u.*, s.expires_at as session_expires_at 
    FROM sessions s 
    JOIN users u ON s.user_id = u.id 
    WHERE s.token = ?
  `).get(token);

  if (!row) {
    userSessionCache.delete(token);
    return null;
  }

  if (new Date(row.session_expires_at).getTime() < now) {
    userSessionCache.delete(token);
    await db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }

  const sanitized = sanitizeUser(row);
  userSessionCache.set(token, {
    user: sanitized,
    expiresAt: row.session_expires_at,
    cacheUntil: now + 15000 // 快取 15 秒，消除頻繁輪詢時的重複 DB 連線往返
  });

  return sanitized;
}

/**
 * Helper: Authenticate Request via Bearer Token
 */
async function getAuthUser(req) {
  const authHeader = req.headers['authorization'];
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.substring(7).trim();
  return await getUserByToken(token);
}

/**
 * Helper: Check if user has access to a project
 */
async function userHasProjectAccess(userId, projectId) {
  const memberRow = await db.prepare('SELECT 1 FROM project_members WHERE project_id = ? AND user_id = ?').get(projectId, userId);
  return !!memberRow;
}

/**
 * Helper: Check if user is the project leader (Creator or Leader role)
 */
async function isProjectLeader(userId, projectId) {
  if (!userId || !projectId) return false;
  const projectRow = await db.prepare('SELECT created_by FROM projects WHERE id = ?').get(projectId);
  if (projectRow && projectRow.created_by === userId) return true;
  const pm = await db.prepare('SELECT member_role FROM project_members WHERE project_id = ? AND user_id = ?').get(projectId, userId);
  if (pm && pm.member_role) {
    const roleLower = String(pm.member_role).toLowerCase();
    if (roleLower.includes('組長') || roleLower.includes('負責人') || roleLower.includes('leader')) {
      return true;
    }
  }
  return false;
}

/**
 * Helper: Deduplicate Activity Logs (Filter duplicate activities within 3s window)
 */
function deduplicateActivities(activitiesList) {
  if (!Array.isArray(activitiesList)) return [];
  const result = [];
  for (const act of activitiesList) {
    if (!act || typeof act !== 'object') continue;
    const isDup = result.some(prev => {
      if (prev.id && act.id && prev.id === act.id) return true;
      if (prev.actorId === act.actorId && prev.action === act.action) {
        const t1 = new Date(prev.date || 0).getTime();
        const t2 = new Date(act.date || 0).getTime();
        if (Math.abs(t1 - t2) < 3000) return true;
      }
      return false;
    });
    if (!isDup) {
      result.push(act);
    }
  }
  return result;
}

/**
 * Helper: Sanitize AI generated phases output (normalize order, clean quotes and redundant titles)
 */
function sanitizePhasesOutput(phases, projectTitle = '') {
  if (!Array.isArray(phases)) return [];
  const cleanProj = (projectTitle || '').trim().replace(/^['"「」『』“”\s]+|['"「」『』“”\s]+$/g, '');
  return phases.map((p, idx) => {
    let rawTitle = typeof p === 'string' ? p : (p.title || '');
    rawTitle = rawTitle.replace(/^['"「」『』“”\s]+|['"「」『』“”\s]+$/g, '').trim();
    if (cleanProj && cleanProj.length > 2) {
      const doubleRegex = new RegExp(`(${cleanProj})[\\s:：\\-_]+(${cleanProj})`, 'gi');
      rawTitle = rawTitle.replace(doubleRegex, '$1');
    }
    rawTitle = rawTitle.replace(/未命名專案/g, '核心模組');

    let rawGoal = typeof p === 'object' ? (p.goal || '') : '';
    rawGoal = String(rawGoal).replace(/^['"「」『』“”\s]+|['"「」『』“”\s]+$/g, '').trim();

    return {
      id: (typeof p === 'object' && p.id) ? p.id : undefined,
      title: rawTitle || `第${idx + 1}階段：核心規劃與交付`,
      goal: rawGoal,
      order: idx + 1
    };
  });
}

/**
 * Helper: Sanitize AI generated tasks output
 */
function sanitizeTasksOutput(tasks, projectTitle = '', phaseTitle = '') {
  if (!Array.isArray(tasks)) return [];
  const cleanProj = (projectTitle || '').trim().replace(/^['"「」『』“”\s]+|['"「」『』“”\s]+$/g, '');
  return tasks.map(t => {
    let rawTitle = (t.title || '').trim().replace(/^['"「」『』“”\s]+|['"「」『』“”\s]+$/g, '');
    if (cleanProj && cleanProj.length > 2) {
      const prefixRegex = new RegExp(`^實作[「『"“]${cleanProj}[」』"”](之)?`, 'i');
      rawTitle = rawTitle.replace(prefixRegex, '實作');
    }
    rawTitle = rawTitle.replace(/未命名專案/g, '核心模組');

    let rawDesc = (t.description || '').trim().replace(/^['"「」『』“”\s]+|['"「」『』“”\s]+$/g, '');
    const validPriorities = ['low', 'medium', 'high', 'urgent'];
    const validDifficulties = ['easy', 'medium', 'hard'];

    return {
      title: rawTitle || '具體實作任務',
      description: rawDesc,
      estimatedHours: Math.max(1, Math.min(40, Number(t.estimatedHours) || 4)),
      priority: validPriorities.includes(t.priority) ? t.priority : 'medium',
      difficulty: validDifficulties.includes(t.difficulty) ? t.difficulty : 'medium',
      requiredSkills: Array.isArray(t.requiredSkills) ? t.requiredSkills.map(s => String(s).trim()).filter(Boolean) : []
    };
  });
}

/**
 * Helper: Build full project object for frontend
 */
async function getFullProject(projectId, requestingUserId = null) {
  const projectRow = await db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId);
  if (!projectRow) return null;

  let invQuery = `
    SELECT ic.*, u.name as member_name, t.title as task_title, t.difficulty as task_difficulty
    FROM invisible_contributions ic
    JOIN users u ON ic.user_id = u.id
    LEFT JOIN tasks t ON ic.task_id = t.id
    WHERE ic.project_id = ?
  `;
  const invParams = [projectId];
  if (requestingUserId) {
    invQuery += ' AND ic.user_id = ?';
    invParams.push(requestingUserId);
  }
  invQuery += ' ORDER BY ic.date DESC';

  // 核心效能優化：使用 Promise.all 同時並行發送 6 個獨立查詢，大幅縮減遠端網路往返時間
  const [memberRows, phaseRows, taskRows, invRows, noteRows, aiLogRows] = await Promise.all([
    db.prepare(`
      SELECT u.id, u.name, u.email, u.avatar, u.avatar_color,
             COALESCE(pm.member_role, u.role, '專案組員') as role,
             COALESCE(pm.weekly_capacity_hours, u.weekly_capacity_hours, 15) as weekly_capacity_hours,
             COALESCE(pm.skills_json, u.skills_json, '[]') as skills_json,
             COALESCE(pm.learning_goals_json, u.learning_goals_json, '[]') as learning_goals_json
      FROM project_members pm
      JOIN users u ON pm.user_id = u.id
      WHERE pm.project_id = ?
      ORDER BY pm.joined_at ASC
    `).all(projectId),
    db.prepare('SELECT * FROM phases WHERE project_id = ? ORDER BY phase_order ASC').all(projectId),
    db.prepare('SELECT * FROM tasks WHERE project_id = ? ORDER BY created_at DESC').all(projectId),
    db.prepare(invQuery).all(...invParams),
    db.prepare('SELECT * FROM collaboration_notes WHERE project_id = ? ORDER BY created_at DESC').all(projectId),
    db.prepare('SELECT * FROM ai_logs WHERE project_id = ? ORDER BY created_at DESC').all(projectId)
  ]);

  const members = memberRows.map(m => ({
    id: m.id,
    name: m.name,
    email: m.email,
    role: m.role || '專案組員',
    avatar: m.avatar || null,
    avatarColor: m.avatar_color || '#6B8F77',
    weeklyCapacityHours: Number(m.weekly_capacity_hours) || 15,
    skills: JSON.parse(m.skills_json || '[]'),
    learningGoals: JSON.parse(m.learning_goals_json || '[]')
  }));

  const phases = phaseRows.map(p => ({
    id: p.id,
    projectId: p.project_id,
    title: p.title,
    goal: p.goal || '',
    order: p.phase_order
  }));

  const tasks = taskRows.map(t => ({
    id: t.id,
    projectId: t.project_id,
    phaseId: t.phase_id,
    title: t.title,
    description: t.description || '',
    status: t.status,
    priority: t.priority,
    difficulty: t.difficulty,
    estimatedHours: t.estimated_hours,
    actualHours: t.actual_hours,
    progress: t.progress,
    dueDate: t.due_date || '',
    assigneeId: t.assignee_id || '',
    collaboratorId: t.collaborator_id || '',
    requiredSkills: JSON.parse(t.required_skills_json || '[]'),
    checklist: JSON.parse(t.checklist_json || '[]'),
    blocker: JSON.parse(t.blocker_json || 'null'),
    reviews: JSON.parse(t.reviews_json || '[]'),
    comments: JSON.parse(t.comments_json || '[]'),
    activities: JSON.parse(t.activities_json || '[]'),
    createdAt: t.created_at,
    updatedAt: t.updated_at
  }));

  const invisibleContributions = invRows.map(inv => ({
    id: inv.id,
    projectId: inv.project_id,
    taskId: inv.task_id || '',
    taskTitle: inv.task_title || '',
    taskDifficulty: inv.task_difficulty || '',
    memberId: inv.user_id,
    memberName: inv.member_name,
    hours: inv.hours,
    category: inv.category,
    description: inv.description,
    date: inv.date
  }));

  const collaborationNotes = noteRows.map(n => ({
    id: n.id,
    projectId: n.project_id,
    author: n.author_name,
    content: n.content,
    createdAt: n.created_at
  }));

  const aiLogs = aiLogRows.map(l => ({
    id: l.id,
    projectId: l.project_id,
    actionType: l.action_type,
    title: l.title,
    summary: l.summary,
    details: JSON.parse(l.details_json || '{}'),
    createdAt: l.created_at
  }));

  const taskCount = tasks.length;
  const doneTasksCount = tasks.filter(t => t.status === 'done').length;
  const progress = taskCount > 0 ? Math.round((doneTasksCount / taskCount) * 100) : 0;

  return {
    id: projectRow.id,
    inviteCode: projectRow.invite_code || ('TF-' + projectRow.id.replace(/^proj_/, '').substring(0, 8).toUpperCase()),
    title: projectRow.title,
    description: projectRow.description || '',
    status: projectRow.status,
    startDate: projectRow.start_date || '',
    dueDate: projectRow.due_date || '',
    requireReview: Boolean(projectRow.require_review),
    createdBy: projectRow.created_by,
    createdAt: projectRow.created_at,
    taskCount,
    progress,
    members,
    phases,
    tasks,
    invisibleContributions,
    collaborationNotes,
    aiLogs,
    aiRecommendationLogs: aiLogs
  };
}

// ============================================================================
// Real-time Collaboration Event Bus (Server-Sent Events)
// ============================================================================
const sseClients = new Set();
const sseTickets = new Map(); // ticket -> { userId, expiresAt }

function cleanExpiredTickets() {
  const now = Date.now();
  for (const [t, data] of sseTickets.entries()) {
    if (data.expiresAt <= now) {
      sseTickets.delete(t);
    }
  }
}
setInterval(cleanExpiredTickets, 60000);

function broadcastSyncEvent(eventData) {
  const payload = `data: ${JSON.stringify(eventData)}\n\n`;
  for (const client of sseClients) {
    try {
      if (!client.res.destroyed && !client.res.writableEnded) {
        client.res.write(payload);
        if (typeof client.res.flush === 'function') {
          client.res.flush();
        }
      } else {
        sseClients.delete(client);
      }
    } catch (e) {
      sseClients.delete(client);
    }
  }
}

/**
 * Main HTTP Server Request Handler
 */
async function handleRequest(req, res) {
  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost:5173'}`);
  const pathname = parsedUrl.pathname;
  const method = req.method.toUpperCase();

  // Handle CORS preflight
  if (method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Credentials': 'true'
    });
    res.end();
    return;
  }

  // ==========================================================================
  // API ROUTE HANDLER
  // ==========================================================================
  if (pathname.startsWith('/api/')) {
    try {
      // 0.0 Issue Short-lived One-time Ticket for SSE: POST /api/sync/ticket
      if (pathname === '/api/sync/ticket' && method === 'POST') {
        const authUser = await getAuthUser(req);
        if (!authUser) {
          sendJson(res, 401, { success: false, error: '未授權存取，無法發行連線 Ticket！' });
          return;
        }
        cleanExpiredTickets();
        const ticket = 'sct_' + crypto.randomBytes(16).toString('hex');
        sseTickets.set(ticket, {
          userId: authUser.id,
          expiresAt: Date.now() + 30000 // 30 秒短效一次性
        });
        sendJson(res, 200, { success: true, ticket });
        return;
      }

      // 0.1 Real-time Collaboration SSE Stream: GET /api/sync/events
      if (pathname === '/api/sync/events' && method === 'GET') {
        const ticketParam = parsedUrl.searchParams.get('ticket');
        let user = null;

        // 優先以短效一次性 Ticket 驗證（用完即焚）
        if (ticketParam && sseTickets.has(ticketParam)) {
          const ticketData = sseTickets.get(ticketParam);
          sseTickets.delete(ticketParam);
          if (ticketData && ticketData.expiresAt > Date.now()) {
            const rawUser = await db.prepare('SELECT * FROM users WHERE id = ?').get(ticketData.userId);
            if (rawUser) user = sanitizeUser(rawUser);
          }
        }

        // 備援方案 1：Authorization Header
        if (!user) {
          const authHeader = req.headers['authorization'];
          if (authHeader && authHeader.startsWith('Bearer ')) {
            user = await getUserByToken(authHeader.substring(7).trim());
          }
        }

        // 備援方案 2：HttpOnly Cookie (teamflow_token)
        if (!user && req.headers.cookie) {
          const match = req.headers.cookie.match(/teamflow_token=([^;]+)/);
          if (match) user = await getUserByToken(match[1].trim());
        }

        // 備援方案 3：舊版 Query token 相容
        if (!user) {
          const queryToken = parsedUrl.searchParams.get('token');
          if (queryToken) user = await getUserByToken(queryToken);
        }

        if (!user) {
          sendJson(res, 401, { success: false, error: 'SSE 連線認證失敗：未提供有效之連線 Ticket 或憑證！' });
          return;
        }

        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          'Connection': 'keep-alive',
          'X-Accel-Buffering': 'no',
          'Access-Control-Allow-Origin': '*'
        });
        if (typeof res.flushHeaders === 'function') {
          res.flushHeaders();
        }
        if (req.socket) {
          req.socket.setNoDelay(true);
        }

        // Send retry directive and initial connect ping to establish instant tunnel flow
        res.write('retry: 1500\n\n');
        res.write(`: open connection padding ${' '.repeat(1024)}\n\n`);
        res.write(`data: ${JSON.stringify({ type: 'CONNECTED', userId: user ? user.id : null, time: Date.now() })}\n\n`);
        if (typeof res.flush === 'function') {
          res.flush();
        }

        const client = {
          id: crypto.randomBytes(8).toString('hex'),
          userId: user ? user.id : null,
          res
        };
        sseClients.add(client);

        let heartbeat = null;
        let safeTimeout = null;

        const cleanupClient = () => {
          if (heartbeat) {
            clearInterval(heartbeat);
            heartbeat = null;
          }
          if (safeTimeout) {
            clearTimeout(safeTimeout);
            safeTimeout = null;
          }
          sseClients.delete(client);
        };

        // 心跳機制（每 6 秒一次）
        heartbeat = setInterval(() => {
          try {
            if (!client.res.destroyed && !client.res.writableEnded) {
              client.res.write(': ping\n\n');
              if (typeof client.res.flush === 'function') {
                client.res.flush();
              }
            } else {
              cleanupClient();
            }
          } catch (e) {
            cleanupClient();
          }
        }, 6000);

        // Vercel Serverless Function 逾時保護（預設 15 秒限制，設定 9 秒安全上限以優雅結束回應，避免 15s Task timed out 報錯）
        const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
        const maxDurationMs = isServerless ? 9000 : 55000;

        safeTimeout = setTimeout(() => {
          try {
            if (!client.res.destroyed && !client.res.writableEnded) {
              // 發送連線優雅循環指示，並安全結束 HTTP 回應 (狀態碼 200)
              client.res.write(`data: ${JSON.stringify({ type: 'CYCLE', message: 'SSE connection cycle reached safe limit.' })}\n\n`);
              if (typeof client.res.flush === 'function') {
                client.res.flush();
              }
              client.res.end();
            }
          } catch (e) {
            // 忽略結束時可能已斷開的錯誤
          } finally {
            cleanupClient();
          }
        }, maxDurationMs);

        req.on('close', () => {
          cleanupClient();
        });
        return;
      }
      // 1. Auth: Register
      if (pathname === '/api/auth/register' && method === 'POST') {
        const body = await parseJsonBody(req);
        const { name, email, password, role, avatarColor, weeklyCapacityHours } = body;

        if (!name || !email || !password) {
          sendJson(res, 400, { success: false, error: '姓名、Email 與密碼為必填欄位！' });
          return;
        }

        if (password.length < 6) {
          sendJson(res, 400, { success: false, error: '密碼長度至少需 6 個字元！' });
          return;
        }

        if (weeklyCapacityHours !== undefined && (isNaN(Number(weeklyCapacityHours)) || Number(weeklyCapacityHours) < 1)) {
          sendJson(res, 400, { success: false, error: '每週可用承載工時必須至少為 1 小時！' });
          return;
        }

        const cleanEmail = email.trim().toLowerCase();
        const existing = await db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
        if (existing) {
          sendJson(res, 409, { success: false, error: '此 Email 已被註冊，請直接登入！' });
          return;
        }

        const userId = 'user_' + crypto.randomBytes(8).toString('hex');
        const passwordHash = bcrypt.hashSync(password, 10);
        const now = new Date().toISOString();

        await db.prepare(`
          INSERT INTO users (id, name, email, password_hash, role, avatar_color, weekly_capacity_hours, skills_json, learning_goals_json, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          userId,
          name.trim(),
          cleanEmail,
          passwordHash,
          role ? role.trim() : '專案組員',
          avatarColor || '#6B8F77',
          Number(weeklyCapacityHours) || 15,
          '[]',
          '[]',
          now
        );

        // Generate session token
        const token = crypto.randomBytes(32).toString('hex');
        const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
        await db.prepare('INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').run(
          token,
          userId,
          now,
          expiresAt
        );

        const newUser = sanitizeUser(await db.prepare('SELECT * FROM users WHERE id = ?').get(userId));
        sendJson(res, 201, { success: true, token, user: newUser });
        return;
      }

      // 2. Auth: Login
      if (pathname === '/api/auth/login' && method === 'POST') {
        const body = await parseJsonBody(req);
        const { email, password } = body;

        if (!email || !password) {
          sendJson(res, 400, { success: false, error: '請輸入 Email 與密碼！' });
          return;
        }

        const cleanEmail = email.trim().toLowerCase();
        const userRow = await db.prepare('SELECT * FROM users WHERE email = ?').get(cleanEmail);
        if (!userRow) {
          sendJson(res, 401, { success: false, error: '帳號或密碼錯誤，請確認後重試！' });
          return;
        }

        const isMatch = bcrypt.compareSync(password, userRow.password_hash);
        if (!isMatch) {
          sendJson(res, 401, { success: false, error: '帳號或密碼錯誤，請確認後重試！' });
          return;
        }

        const token = crypto.randomBytes(32).toString('hex');
        const now = new Date().toISOString();
        const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
        await db.prepare('INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').run(
          token,
          userRow.id,
          now,
          expiresAt
        );

        sendJson(res, 200, { success: true, token, user: sanitizeUser(userRow) });
        return;
      }

      // 3. Auth: Current User Profile
      if (pathname === '/api/auth/me' && method === 'GET') {
        const user = await getAuthUser(req);
        if (!user) {
          sendJson(res, 401, { success: false, error: '未登入或認證工作階段已過期！' });
          return;
        }
        sendJson(res, 200, { success: true, user });
        return;
      }

      // 4. Auth: Logout
      if (pathname === '/api/auth/logout' && method === 'POST') {
        const authHeader = req.headers['authorization'];
        if (authHeader && authHeader.startsWith('Bearer ')) {
          const token = authHeader.substring(7).trim();
          userSessionCache.delete(token);
          await db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
        }
        sendJson(res, 200, { success: true, message: '已成功登出！' });
        return;
      }

      // 5. Auth: Update User Profile (支援 PUT /api/auth/me 與 PUT /api/auth/profile)
      if ((pathname === '/api/auth/me' || pathname === '/api/auth/profile') && method === 'PUT') {
        const user = await getAuthUser(req);
        if (!user) {
          sendJson(res, 401, { success: false, error: '未授權存取，請重新登入！' });
          return;
        }
        const body = await parseJsonBody(req);
        const { name, role, avatar, avatarColor, weeklyCapacityHours, skills, learningGoals } = body;

        const resolvedAvatarColor = avatarColor || body.avatar_color || null;
        const resolvedCapacity = weeklyCapacityHours !== undefined ? Number(weeklyCapacityHours) : (body.weekly_capacity_hours !== undefined ? Number(body.weekly_capacity_hours) : null);

        if (resolvedCapacity !== null && (isNaN(resolvedCapacity) || resolvedCapacity < 1)) {
          sendJson(res, 400, { success: false, error: '每週可用承載工時必須至少為 1 小時！' });
          return;
        }

        const resolvedSkills = skills !== undefined ? (typeof skills === 'string' ? skills : JSON.stringify(skills)) : (body.skills_json ? (typeof body.skills_json === 'string' ? body.skills_json : JSON.stringify(body.skills_json)) : null);
        const resolvedGoals = learningGoals !== undefined ? (typeof learningGoals === 'string' ? learningGoals : JSON.stringify(learningGoals)) : (body.learning_goals_json ? (typeof body.learning_goals_json === 'string' ? body.learning_goals_json : JSON.stringify(body.learning_goals_json)) : null);

        await db.prepare(`
          UPDATE users SET
            name = COALESCE(?, name),
            role = COALESCE(?, role),
            avatar = COALESCE(?, avatar),
            avatar_color = COALESCE(?, avatar_color),
            weekly_capacity_hours = COALESCE(?, weekly_capacity_hours),
            skills_json = COALESCE(?, skills_json),
            learning_goals_json = COALESCE(?, learning_goals_json)
          WHERE id = ?
        `).run(
          name ? name.trim() : null,
          role ? role.trim() : null,
          avatar !== undefined ? avatar : null,
          resolvedAvatarColor,
          resolvedCapacity,
          resolvedSkills,
          resolvedGoals,
          user.id
        );

        const updatedUser = sanitizeUser(await db.prepare('SELECT * FROM users WHERE id = ?').get(user.id));
        const authHeader = req.headers['authorization'];
        if (authHeader && authHeader.startsWith('Bearer ')) {
          userSessionCache.delete(authHeader.substring(7).trim());
        }
        sendJson(res, 200, { success: true, user: updatedUser });
        return;
      }

      // Check Authentication for all other API endpoints
      const authUser = await getAuthUser(req);
      if (!authUser) {
        sendJson(res, 401, { success: false, error: '未登入或憑證已過期，請重新登入！' });
        return;
      }

      // ======================================================================
      // 5.1 Notifications: List
      // ======================================================================
      if (pathname === '/api/notifications' && method === 'GET') {
        const notifs = await db.prepare(`
          SELECT * FROM notifications
          WHERE user_id = ?
          ORDER BY created_at DESC
          LIMIT 50
        `).all(authUser.id);

        const unreadCount = (await db.prepare(`
          SELECT COUNT(*) as cnt FROM notifications
          WHERE user_id = ? AND is_read = 0
        `).get(authUser.id))?.cnt || 0;

        sendJson(res, 200, {
          success: true,
          notifications: notifs.map(n => ({
            id: n.id,
            userId: n.user_id,
            projectId: n.project_id,
            taskId: n.task_id,
            senderId: n.sender_id,
            senderName: n.sender_name,
            senderAvatar: n.sender_avatar,
            senderColor: n.sender_color,
            title: n.title,
            content: n.content,
            isRead: Boolean(n.is_read),
            createdAt: n.created_at
          })),
          unreadCount
        });
        return;
      }

      // 5.2 Notifications: Mark Read All
      if (pathname === '/api/notifications/read-all' && method === 'PUT') {
        await db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(authUser.id);
        sendJson(res, 200, { success: true, message: '已全部標示為已讀！' });
        return;
      }

      // 5.3 Notifications: Mark Single Read
      const notifReadMatch = pathname.match(/^\/api\/notifications\/([^/]+)\/read$/);
      if (notifReadMatch && method === 'PUT') {
        const notifId = notifReadMatch[1];
        await db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(notifId, authUser.id);
        sendJson(res, 200, { success: true, message: '已標示為已讀！' });
        return;
      }

      // 6. Projects: List (Only projects current user belongs to - 高效單次查詢消除 N+1)
      if (pathname === '/api/projects' && method === 'GET') {
        const projectRows = await db.prepare(`
          SELECT p.id, p.invite_code, p.title, p.description, p.status,
                 p.start_date, p.due_date, p.require_review, p.created_by, p.created_at
          FROM projects p
          JOIN project_members pm ON p.id = pm.project_id
          WHERE pm.user_id = ?
          ORDER BY p.created_at DESC
        `).all(authUser.id);

        if (projectRows.length === 0) {
          sendJson(res, 200, { success: true, projects: [] });
          return;
        }

        const projectIds = projectRows.map(p => p.id);
        const placeholders = projectIds.map(() => '?').join(',');

        // 批次查詢任務統計 (完成數與總數)
        const taskStatsRows = await db.prepare(`
          SELECT project_id,
                 COUNT(*) as total_tasks,
                 SUM(CASE WHEN status = 'done' THEN 1 ELSE 0 END) as done_tasks
          FROM tasks
          WHERE project_id IN (${placeholders})
          GROUP BY project_id
        `).all(...projectIds);

        const statsMap = new Map();
        for (const s of taskStatsRows) {
          statsMap.set(s.project_id, {
            total: Number(s.total_tasks) || 0,
            done: Number(s.done_tasks) || 0
          });
        }

        // 批次查詢成員清單 (頭像與名稱)
        const memberRows = await db.prepare(`
          SELECT pm.project_id, u.id, u.name, u.email, u.avatar, u.avatar_color,
                 COALESCE(pm.member_role, u.role, '專案組員') as role
          FROM project_members pm
          JOIN users u ON pm.user_id = u.id
          WHERE pm.project_id IN (${placeholders})
          ORDER BY pm.joined_at ASC
        `).all(...projectIds);

        const membersMap = new Map();
        for (const m of memberRows) {
          if (!membersMap.has(m.project_id)) {
            membersMap.set(m.project_id, []);
          }
          membersMap.get(m.project_id).push({
            id: m.id,
            name: m.name,
            email: m.email,
            role: m.role || '專案組員',
            avatar: m.avatar || null,
            avatarColor: m.avatar_color || '#6B8F77'
          });
        }

        const projects = projectRows.map(p => {
          const stats = statsMap.get(p.id) || { total: 0, done: 0 };
          const progress = stats.total > 0 ? Math.round((stats.done / stats.total) * 100) : 0;
          const members = membersMap.get(p.id) || [];

          return {
            id: p.id,
            inviteCode: p.invite_code || ('TF-' + p.id.replace(/^proj_/, '').substring(0, 8).toUpperCase()),
            title: p.title,
            description: p.description || '',
            status: p.status,
            startDate: p.start_date || '',
            dueDate: p.due_date || '',
            requireReview: Boolean(p.require_review),
            createdBy: p.created_by,
            createdAt: p.created_at,
            taskCount: stats.total,
            progress,
            members,
            tasks: [],
            phases: []
          };
        });

        sendJson(res, 200, { success: true, projects });
        return;
      }

      // 7. Projects: Create
      if (pathname === '/api/projects' && method === 'POST') {
        const body = await parseJsonBody(req);
        const { title, description, startDate, dueDate, requireReview, phases } = body;

        if (!title || !title.trim()) {
          sendJson(res, 400, { success: false, error: '專案名稱為必填！' });
          return;
        }

        if (startDate && dueDate) {
          if (new Date(dueDate) < new Date(startDate)) {
            sendJson(res, 400, { success: false, error: '預計結案日期 (dueDate) 不得早於起始日期 (startDate)！' });
            return;
          }
        }

        const projId = 'proj_' + crypto.randomBytes(8).toString('hex');
        const inviteCode = 'TF-' + crypto.randomBytes(4).toString('hex').toUpperCase();
        const now = new Date().toISOString();

        await db.prepare(`
          INSERT INTO projects (id, invite_code, title, description, status, start_date, due_date, require_review, created_by, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          projId,
          inviteCode,
          title.trim(),
          description ? description.trim() : '',
          'active',
          startDate || '',
          dueDate || '',
          requireReview !== false ? 1 : 0,
          authUser.id,
          now
        );

        // Creator is automatically member and leader
        await db.prepare(`
          INSERT INTO project_members (project_id, user_id, member_role, joined_at)
          VALUES (?, ?, ?, ?)
        `).run(projId, authUser.id, authUser.role || '專案負責人', now);

        // Insert phases (若使用者有提供 phases 則寫入，預設保持為 0 分區，不預設建立任何分區)
        const phaseList = Array.isArray(phases) ? phases : [];

        if (phaseList.length > 0) {
          const insertPhaseStmt = db.prepare('INSERT INTO phases (id, project_id, title, goal, phase_order) VALUES (?, ?, ?, ?, ?)');
          for (let idx = 0; idx < phaseList.length; idx++) {
            const p = phaseList[idx];
            await insertPhaseStmt.run(
              'phase_' + crypto.randomBytes(6).toString('hex'),
              projId,
              typeof p === 'string' ? p : p.title,
              typeof p === 'object' ? (p.goal || '') : '',
              p.order || idx + 1
            );
          }
        }

        const createdProject = await getFullProject(projId, authUser.id);
        sendJson(res, 201, { success: true, project: createdProject });
        return;
      }

      // 8. Projects: Join via Invite Code
      if (pathname === '/api/projects/join' && method === 'POST') {
        const body = await parseJsonBody(req);
        let code = (body.inviteCode || '').trim();
        if (!code) {
          sendJson(res, 400, { success: false, error: '請輸入專案邀請代碼！' });
          return;
        }

        // Support URL links (e.g. http://localhost:5173/#invite=TF-XXXX or ?invite=...)
        if (code.includes('#invite=')) {
          code = code.split('#invite=')[1].split('&')[0];
        } else if (code.includes('?invite=')) {
          code = code.split('?invite=')[1].split('&')[0];
        } else if (code.includes('code=')) {
          code = code.split('code=')[1].split('&')[0];
        }
        code = code.trim();

        let base64DecodedId = null;
        try {
          let decodedStr = Buffer.from(code, 'base64').toString('utf-8');
          if (decodedStr.startsWith('%')) {
            try { decodedStr = decodeURIComponent(decodedStr); } catch (e) {}
          }
          const parsed = JSON.parse(decodedStr);
          if (parsed && typeof parsed === 'object') {
            if (parsed.id) base64DecodedId = parsed.id;
            if (parsed.inviteCode) base64DecodedId = base64DecodedId || parsed.inviteCode;
          }
        } catch (e) {
          // Not base64 JSON payload, normal
        }

        let projectRow = null;

        // Strategy 1: Match by base64 decoded id/inviteCode if present
        if (base64DecodedId) {
          projectRow = await db.prepare('SELECT id, title FROM projects WHERE id = ? OR invite_code = ? COLLATE NOCASE').get(base64DecodedId, base64DecodedId);
        }

        // Strategy 2: Direct match by id or invite_code (case-insensitive)
        if (!projectRow) {
          projectRow = await db.prepare('SELECT id, title FROM projects WHERE id = ? OR invite_code = ? COLLATE NOCASE').get(code, code);
        }

        // Strategy 3: Match with or without 'TF-' prefix or 'proj_' prefix
        if (!projectRow) {
          const stripped = code.replace(/^TF-/i, '').trim();
          projectRow = await db.prepare(`
            SELECT id, title FROM projects 
            WHERE id = ? 
               OR id = ? 
               OR invite_code = ? COLLATE NOCASE 
               OR invite_code = ? COLLATE NOCASE
          `).get(stripped, 'proj_' + stripped, 'TF-' + stripped, stripped);
        }

        // Strategy 4: Legacy hash match fallback (e.g. TF-XXXXXX-YYYY where XXXXXX is id slice)
        if (!projectRow && code.toUpperCase().startsWith('TF-')) {
          const parts = code.split('-');
          if (parts.length >= 2) {
            const middle = parts[1].toUpperCase();
            const allProjects = await db.prepare('SELECT id, title, invite_code FROM projects').all();
            projectRow = allProjects.find(p => 
              p.id.toUpperCase().endsWith(middle) || 
              (p.invite_code && p.invite_code.toUpperCase().includes(middle)) ||
              p.id.toUpperCase().includes(middle)
            );
          }
        }

        if (!projectRow) {
          sendJson(res, 404, { success: false, error: '找不到指定的邀請專案，代碼無效！' });
          return;
        }

        const alreadyIn = await db.prepare('SELECT 1 FROM project_members WHERE project_id = ? AND user_id = ?').get(projectRow.id, authUser.id);
        if (!alreadyIn) {
          await db.prepare('INSERT INTO project_members (project_id, user_id, member_role, joined_at) VALUES (?, ?, ?, ?)').run(
            projectRow.id,
            authUser.id,
            authUser.role || '專案組員',
            new Date().toISOString()
          );
        }

        const fullProject = await getFullProject(projectRow.id, authUser.id);
        sendJson(res, 200, { success: true, project: fullProject, message: `已成功加入專案「${projectRow.title}」！` });
        return;
      }

      // Dynamic Project routes /api/projects/:id
      const projectMatch = pathname.match(/^\/api\/projects\/([^/]+)$/);
      if (projectMatch) {
        const projId = projectMatch[1];

        // Permission check
        if (!(await userHasProjectAccess(authUser.id, projId))) {
          sendJson(res, 403, { success: false, error: '您尚未加入此專案，無權限存取！' });
          return;
        }

        if (method === 'GET') {
          const project = await getFullProject(projId, authUser.id);
          if (!project) {
            sendJson(res, 404, { success: false, error: '專案不存在' });
            return;
          }
          sendJson(res, 200, { success: true, project });
          return;
        }

        if (method === 'PUT') {
          const body = await parseJsonBody(req);

          const currentProj = await db.prepare('SELECT start_date, due_date FROM projects WHERE id = ?').get(projId);
          const effectiveStartDate = body.startDate !== undefined ? body.startDate : (currentProj ? currentProj.start_date : '');
          const effectiveDueDate = body.dueDate !== undefined ? body.dueDate : (currentProj ? currentProj.due_date : '');

          if (effectiveStartDate && effectiveDueDate) {
            if (new Date(effectiveDueDate) < new Date(effectiveStartDate)) {
              sendJson(res, 400, { success: false, error: '預計結案日期 (dueDate) 不得早於起始日期 (startDate)！' });
              return;
            }
          }

          await db.prepare(`
            UPDATE projects SET
              title = COALESCE(?, title),
              description = COALESCE(?, description),
              status = COALESCE(?, status),
              start_date = COALESCE(?, start_date),
              due_date = COALESCE(?, due_date),
              require_review = COALESCE(?, require_review)
            WHERE id = ?
          `).run(
            body.title || null,
            body.description !== undefined ? body.description : null,
            body.status || null,
            body.startDate !== undefined ? body.startDate : null,
            body.dueDate !== undefined ? body.dueDate : null,
            body.requireReview !== undefined ? (body.requireReview ? 1 : 0) : null,
            projId
          );

          sendJson(res, 200, { success: true, project: await getFullProject(projId, authUser.id) });
          return;
        }

        if (method === 'DELETE') {
          await db.prepare('DELETE FROM projects WHERE id = ?').run(projId);
          sendJson(res, 200, { success: true, message: '專案已成功刪除！' });
          return;
        }
      }

      // 8.5 Tasks: Batch Create /api/projects/:id/tasks/batch
      const batchTasksMatch = pathname.match(/^\/api\/projects\/([^/]+)\/tasks\/batch$/);
      if (batchTasksMatch && method === 'POST') {
        const projId = batchTasksMatch[1];
        if (!(await userHasProjectAccess(authUser.id, projId))) {
          sendJson(res, 403, { success: false, error: '無權限操作此專案任務！' });
          return;
        }

        const body = await parseJsonBody(req);
        const { tasks } = body;
        if (!Array.isArray(tasks) || tasks.length === 0) {
          sendJson(res, 400, { success: false, error: '任務清單不能為空！' });
          return;
        }

        const createdTasks = [];
        const batchStatements = [];
        for (const t of tasks) {
          const taskId = 'task_' + crypto.randomBytes(8).toString('hex');
          const now = new Date().toISOString();
          batchStatements.push({
            sql: `
              INSERT INTO tasks (
                id, project_id, phase_id, title, description, status, priority, difficulty,
                estimated_hours, actual_hours, progress, due_date, assignee_id, collaborator_id,
                required_skills_json, checklist_json, blocker_json, reviews_json, comments_json, created_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `,
            args: [
              taskId,
              projId,
              t.phaseId || null,
              (t.title || '新任務').trim(),
              t.description || '',
              t.status || (t.assigneeId ? 'todo' : 'backlog'),
              t.priority || 'medium',
              t.difficulty || 'medium',
              Number(t.estimatedHours) || 3,
              0,
              0,
              t.dueDate || '',
              t.assigneeId || null,
              t.collaboratorId || null,
              JSON.stringify(t.requiredSkills || []),
              JSON.stringify(t.checklist || []),
              'null',
              '[]',
              '[]',
              now,
              now
            ]
          });

          createdTasks.push({
            id: taskId,
            projectId: projId,
            phaseId: t.phaseId || null,
            title: (t.title || '新任務').trim(),
            description: t.description || '',
            status: t.status || (t.assigneeId ? 'todo' : 'backlog'),
            priority: t.priority || 'medium',
            difficulty: t.difficulty || 'medium',
            estimatedHours: Number(t.estimatedHours) || 3,
            actualHours: 0,
            progress: 0,
            dueDate: t.dueDate || '',
            assigneeId: t.assigneeId || null,
            collaboratorId: t.collaboratorId || null,
            requiredSkills: t.requiredSkills || [],
            checklist: t.checklist || [],
            blocker: null,
            reviews: [],
            comments: [],
            createdAt: now,
            updatedAt: now
          });
        }

        await db.batch(batchStatements, 'write');
        sendJson(res, 201, { success: true, tasks: createdTasks });
        broadcastSyncEvent({
          type: 'TASK_MUTATED',
          projectId: projId,
          action: 'create',
          updatedBy: authUser.id,
          timestamp: new Date().toISOString()
        });
        return;
      }

      // 9. Tasks: Create /api/projects/:id/tasks
      const projectTasksMatch = pathname.match(/^\/api\/projects\/([^/]+)\/tasks$/);
      if (projectTasksMatch && method === 'POST') {
        const projId = projectTasksMatch[1];
        if (!(await userHasProjectAccess(authUser.id, projId))) {
          sendJson(res, 403, { success: false, error: '無權限操作此專案任務！' });
          return;
        }

        const body = await parseJsonBody(req);
        const {
          title, phaseId, description, status, priority, difficulty,
          estimatedHours, dueDate, assigneeId, collaboratorId, requiredSkills, checklist
        } = body;

        if (!title || !title.trim()) {
          sendJson(res, 400, { success: false, error: '任務名稱為必填！' });
          return;
        }

        const taskId = 'task_' + crypto.randomBytes(8).toString('hex');
        const now = new Date().toISOString();
        const finalStatus = status || (assigneeId ? 'todo' : 'backlog');

        await db.prepare(`
          INSERT INTO tasks (
            id, project_id, phase_id, title, description, status, priority, difficulty,
            estimated_hours, actual_hours, progress, due_date, assignee_id, collaborator_id,
            required_skills_json, checklist_json, blocker_json, reviews_json, comments_json, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          taskId,
          projId,
          phaseId || null,
          title.trim(),
          description || '',
          finalStatus,
          priority || 'medium',
          difficulty || 'medium',
          Number(estimatedHours) || 2,
          0,
          0,
          dueDate || '',
          assigneeId || null,
          collaboratorId || null,
          JSON.stringify(requiredSkills || []),
          JSON.stringify(checklist || []),
          'null',
          '[]',
          '[]',
          now,
          now
        );

        sendJson(res, 201, {
          success: true,
          task: {
            id: taskId,
            projectId: projId,
            phaseId: phaseId || null,
            title: title.trim(),
            description: description || '',
            status: finalStatus,
            priority: priority || 'medium',
            difficulty: difficulty || 'medium',
            estimatedHours: Number(estimatedHours) || 2,
            actualHours: 0,
            progress: 0,
            dueDate: dueDate || '',
            assigneeId: assigneeId || null,
            collaboratorId: collaboratorId || null,
            requiredSkills: requiredSkills || [],
            checklist: checklist || [],
            blocker: null,
            reviews: [],
            comments: [],
            activities: [],
            createdAt: now,
            updatedAt: now
          }
        });

        broadcastSyncEvent({
          type: 'TASK_MUTATED',
          projectId: projId,
          taskId,
          action: 'create',
          updatedBy: authUser.id,
          timestamp: now
        });
        return;
      }

      // 9.5 Tasks: Add Comment & Activity Log /api/tasks/:id/comments
      const taskCommentsMatch = pathname.match(/^\/api\/tasks\/([^/]+)\/comments$/);
      if (taskCommentsMatch && method === 'POST') {
        const taskId = taskCommentsMatch[1];
        const taskRow = await db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId);
        if (!taskRow) {
          sendJson(res, 404, { success: false, error: '找不到該任務！' });
          return;
        }

        if (!(await userHasProjectAccess(authUser.id, taskRow.project_id))) {
          sendJson(res, 403, { success: false, error: '無權限操作此任務！' });
          return;
        }

        const body = await parseJsonBody(req);
        const trimmedText = (body.text || '').trim();
        if (!trimmedText && !body.attachment) {
          sendJson(res, 400, { success: false, error: '留言內容或附件不可為空！' });
          return;
        }

        const now = new Date().toISOString();
        const commentId = 'cmt_' + crypto.randomBytes(6).toString('hex');
        const activityId = 'act_' + crypto.randomBytes(6).toString('hex');

        const existingComments = JSON.parse(taskRow.comments_json || '[]');
        const existingActivities = JSON.parse(taskRow.activities_json || '[]');

        const newComment = {
          id: commentId,
          memberId: authUser.id,
          authorName: authUser.name,
          authorAvatar: authUser.avatar || null,
          authorColor: authUser.avatar_color || '#6B8F77',
          text: trimmedText,
          attachment: body.attachment || null,
          mentions: Array.isArray(body.mentions) ? body.mentions : [],
          date: now
        };

        const newActivity = {
          id: activityId,
          type: 'comment',
          actorId: authUser.id,
          actorName: authUser.name,
          actorAvatar: authUser.avatar || null,
          actorColor: authUser.avatar_color || '#6B8F77',
          action: body.attachment ? `發表了留言並上傳附件：${body.attachment.name}` : '發表了討論留言',
          details: (body.text || '').substring(0, 100),
          date: now
        };

        existingComments.push(newComment);
        existingActivities.push(newActivity);

        await db.prepare(`
          UPDATE tasks SET
            comments_json = ?,
            activities_json = ?,
            updated_at = ?
          WHERE id = ?
        `).run(JSON.stringify(existingComments), JSON.stringify(existingActivities), now, taskId);

        // Member resolution for @mentions
        const memberRows = await db.prepare(`
          SELECT u.id, u.name, u.email
          FROM project_members pm
          JOIN users u ON pm.user_id = u.id
          WHERE pm.project_id = ?
        `).all(taskRow.project_id);

        const projectRow = await db.prepare('SELECT title FROM projects WHERE id = ?').get(taskRow.project_id);
        const projectTitle = projectRow ? projectRow.title : '專案';

        const mentionedUserIds = new Set(newComment.mentions);
        const mentionMatches = (body.text || '').match(/@([\w\u4e00-\u9fa5]+)/g) || [];
        for (const rawM of mentionMatches) {
          const cleanName = rawM.replace(/^@/, '').trim();
          const matchedMember = memberRows.find(m => m.name === cleanName || m.email?.split('@')[0] === cleanName);
          if (matchedMember) {
            mentionedUserIds.add(matchedMember.id);
          }
        }

        // Notify mentioned members
        for (const targetUserId of mentionedUserIds) {
          if (targetUserId === authUser.id) continue;
          const notifId = 'notif_' + crypto.randomBytes(8).toString('hex');
          const notifTitle = `${authUser.name} 在任務中提及了你`;
          const notifContent = `在專案「${projectTitle}」的任務「${taskRow.title}」留言中提及了你：\n"${(body.text || '').substring(0, 80)}"`;

          await db.prepare(`
            INSERT INTO notifications (id, user_id, project_id, task_id, sender_id, sender_name, sender_avatar, sender_color, title, content, is_read, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
          `).run(
            notifId,
            targetUserId,
            taskRow.project_id,
            taskId,
            authUser.id,
            authUser.name,
            authUser.avatar || null,
            authUser.avatar_color || '#6B8F77',
            notifTitle,
            notifContent,
            now
          );

          broadcastSyncEvent({
            type: 'NOTIFICATION_CREATED',
            targetUserId,
            notification: {
              id: notifId,
              userId: targetUserId,
              projectId: taskRow.project_id,
              taskId: taskId,
              senderId: authUser.id,
              senderName: authUser.name,
              senderAvatar: authUser.avatar || null,
              senderColor: authUser.avatar_color || '#6B8F77',
              title: notifTitle,
              content: notifContent,
              isRead: false,
              createdAt: now
            }
          });
        }

        // Also notify task assignee if someone else left a comment
        if (taskRow.assignee_id && taskRow.assignee_id !== authUser.id && !mentionedUserIds.has(taskRow.assignee_id)) {
          const notifId = 'notif_' + crypto.randomBytes(8).toString('hex');
          const notifTitle = `${authUser.name} 於你的任務中回覆留言`;
          const notifContent = `在任務「${taskRow.title}」發表了留言：\n"${(body.text || '').substring(0, 80)}"`;

          await db.prepare(`
            INSERT INTO notifications (id, user_id, project_id, task_id, sender_id, sender_name, sender_avatar, sender_color, title, content, is_read, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
          `).run(
            notifId,
            taskRow.assignee_id,
            taskRow.project_id,
            taskId,
            authUser.id,
            authUser.name,
            authUser.avatar || null,
            authUser.avatar_color || '#6B8F77',
            notifTitle,
            notifContent,
            now
          );

          broadcastSyncEvent({
            type: 'NOTIFICATION_CREATED',
            targetUserId: taskRow.assignee_id,
            notification: {
              id: notifId,
              userId: taskRow.assignee_id,
              projectId: taskRow.project_id,
              taskId: taskId,
              senderId: authUser.id,
              senderName: authUser.name,
              senderAvatar: authUser.avatar || null,
              senderColor: authUser.avatar_color || '#6B8F77',
              title: notifTitle,
              content: notifContent,
              isRead: false,
              createdAt: now
            }
          });
        }

        // Broadcast real-time sync event
        broadcastSyncEvent({
          type: 'TASK_MUTATED',
          projectId: taskRow.project_id,
          taskId,
          action: 'comment',
          updatedBy: authUser.id,
          timestamp: now
        });

        sendJson(res, 201, {
          success: true,
          message: '留言已發布！',
          comment: newComment,
          activity: newActivity
        });
        return;
      }

      // 9.6 Tasks: Delete Comment /api/tasks/:taskId/comments/:commentId (需求 3: 留言刪除權限)
      const taskCommentDeleteMatch = pathname.match(/^\/api\/tasks\/([^/]+)\/comments\/([^/]+)$/);
      if (taskCommentDeleteMatch && method === 'DELETE') {
        const taskId = taskCommentDeleteMatch[1];
        const commentId = taskCommentDeleteMatch[2];
        const taskRow = await db.prepare('SELECT project_id, comments_json, activities_json FROM tasks WHERE id = ?').get(taskId);
        if (!taskRow) {
          sendJson(res, 404, { success: false, error: '找不到該任務！' });
          return;
        }

        const existingComments = JSON.parse(taskRow.comments_json || '[]');
        const existingActivities = JSON.parse(taskRow.activities_json || '[]');
        const targetComment = existingComments.find(c => c.id === commentId);
        if (!targetComment) {
          sendJson(res, 404, { success: false, error: '找不到該留言！' });
          return;
        }

        const projRow = await db.prepare('SELECT created_by FROM projects WHERE id = ?').get(taskRow.project_id);
        const pmRow = await db.prepare('SELECT member_role FROM project_members WHERE project_id = ? AND user_id = ?').get(taskRow.project_id, authUser.id);
        const isLeader = projRow?.created_by === authUser.id || pmRow?.member_role === 'leader' || pmRow?.member_role === '專案負責人';
        if (!isLeader && targetComment.memberId !== authUser.id) {
          sendJson(res, 403, { success: false, error: '權限不足：一般成員僅能刪除自己的留言，專案組長方可刪除所有人的留言！' });
          return;
        }

        const updatedComments = existingComments.filter(c => c.id !== commentId);
        const deleteActivity = {
          id: 'act_' + crypto.randomBytes(6).toString('hex'),
          type: 'activity',
          actorId: authUser.id,
          actorName: authUser.name,
          actorAvatar: authUser.avatar || null,
          actorColor: authUser.avatar_color || '#6B8F77',
          action: `刪除了一則留言`,
          date: new Date().toISOString()
        };
        existingActivities.push(deleteActivity);

        await db.prepare('UPDATE tasks SET comments_json = ?, activities_json = ?, updated_at = ? WHERE id = ?')
          .run(JSON.stringify(updatedComments), JSON.stringify(existingActivities), new Date().toISOString(), taskId);

        broadcastSyncEvent({
          type: 'task_comment_deleted',
          projectId: taskRow.project_id,
          taskId,
          commentId,
          updatedBy: authUser.id,
          timestamp: new Date().toISOString()
        });

        sendJson(res, 200, { success: true, message: '留言已成功刪除！', commentId });
        return;
      }

      // 10. Tasks: Update /api/tasks/:id
      const taskMatch = pathname.match(/^\/api\/tasks\/([^/]+)$/);
      if (taskMatch) {
        const taskId = taskMatch[1];
        const taskRow = await db.prepare('SELECT project_id, comments_json, activities_json FROM tasks WHERE id = ?').get(taskId);
        if (!taskRow) {
          sendJson(res, 404, { success: false, error: '找不到該任務！' });
          return;
        }

        if (!(await userHasProjectAccess(authUser.id, taskRow.project_id))) {
          sendJson(res, 403, { success: false, error: '無權限操作此任務！' });
          return;
        }

        const currentTask = await db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId);
        const isLeader = await isProjectLeader(authUser.id, taskRow.project_id);
        const isOwner = currentTask && (currentTask.assignee_id === authUser.id || currentTask.collaborator_id === authUser.id);
        const isUnassigned = currentTask && !currentTask.assignee_id;

        if (method === 'PUT') {
          const body = await parseJsonBody(req);
          const now = new Date().toISOString();

          // RBAC 角色權限檢查：若任務已由他人接手且當前使用者非組長，禁止竄改他人任務核心欄位
          if (!isLeader && !isOwner && !isUnassigned) {
            const modifyingCoreFields = 
              (body.title !== undefined && body.title !== currentTask.title) ||
              (body.phaseId !== undefined && body.phaseId !== currentTask.phase_id) ||
              (body.description !== undefined && body.description !== currentTask.description) ||
              (body.estimatedHours !== undefined && Number(body.estimatedHours) !== Number(currentTask.estimated_hours)) ||
              (body.dueDate !== undefined && body.dueDate !== currentTask.due_date) ||
              (body.assigneeId !== undefined && body.assigneeId !== currentTask.assignee_id);

            if (modifyingCoreFields) {
              sendJson(res, 403, { success: false, error: '權限限制：此任務已由其他組員負責，您無權修改他人任務！' });
              return;
            }
          }

          // 活動紀錄寫入去重：防範短時間內重複寫入一模一樣的 Activity Log
          let existingActivities = JSON.parse(currentTask.activities_json || '[]');
          if (Array.isArray(body.activities)) {
            existingActivities = deduplicateActivities(body.activities);
          }
          if (body.activityLog) {
            const newAct = {
              id: 'act_' + crypto.randomBytes(6).toString('hex'),
              type: body.activityLog.type || 'status',
              actorId: authUser.id,
              actorName: authUser.name,
              actorAvatar: authUser.avatar || null,
              actorColor: authUser.avatar_color || '#6B8F77',
              action: body.activityLog.action || '更新了任務',
              details: body.activityLog.details || '',
              date: now
            };
            existingActivities = deduplicateActivities([...existingActivities, newAct]);
          }
          let updatedActivitiesJson = JSON.stringify(existingActivities);

          await db.prepare(`
            UPDATE tasks SET
              title = COALESCE(?, title),
              phase_id = COALESCE(?, phase_id),
              description = COALESCE(?, description),
              status = COALESCE(?, status),
              priority = COALESCE(?, priority),
              difficulty = COALESCE(?, difficulty),
              estimated_hours = COALESCE(?, estimated_hours),
              actual_hours = COALESCE(?, actual_hours),
              progress = COALESCE(?, progress),
              due_date = COALESCE(?, due_date),
              assignee_id = CASE WHEN ? = 1 THEN ? ELSE assignee_id END,
              collaborator_id = CASE WHEN ? = 1 THEN ? ELSE collaborator_id END,
              required_skills_json = COALESCE(?, required_skills_json),
              checklist_json = COALESCE(?, checklist_json),
              blocker_json = COALESCE(?, blocker_json),
              reviews_json = COALESCE(?, reviews_json),
              comments_json = COALESCE(?, comments_json),
              activities_json = COALESCE(?, activities_json),
              updated_at = ?
            WHERE id = ?
          `).run(
            body.title || null,
            body.phaseId !== undefined ? body.phaseId : null,
            body.description !== undefined ? body.description : null,
            body.status || null,
            body.priority || null,
            body.difficulty || null,
            body.estimatedHours !== undefined ? Number(body.estimatedHours) : null,
            body.actualHours !== undefined ? Number(body.actualHours) : null,
            body.progress !== undefined ? Number(body.progress) : null,
            body.dueDate !== undefined ? body.dueDate : null,
            body.assigneeId !== undefined ? 1 : 0,
            body.assigneeId || null,
            body.collaboratorId !== undefined ? 1 : 0,
            body.collaboratorId || null,
            body.requiredSkills ? JSON.stringify(body.requiredSkills) : null,
            body.checklist ? JSON.stringify(body.checklist) : null,
            body.blocker !== undefined ? JSON.stringify(body.blocker) : null,
            body.reviews ? JSON.stringify(body.reviews) : null,
            body.comments ? JSON.stringify(body.comments) : null,
            updatedActivitiesJson,
            now,
            taskId
          );

          broadcastSyncEvent({
            type: 'TASK_MUTATED',
            projectId: taskRow.project_id,
            taskId,
            action: 'update',
            updatedBy: authUser.id,
            timestamp: now
          });

          sendJson(res, 200, { success: true, message: '任務更新成功！' });
          return;
        }

        if (method === 'DELETE') {
          // RBAC 權限：僅組長或該任務主責人可刪除任務
          if (!isLeader && !isOwner) {
            sendJson(res, 403, { success: false, error: '權限限制：僅專案組長或該任務負責人可刪除此任務！' });
            return;
          }

          await db.prepare('DELETE FROM tasks WHERE id = ?').run(taskId);
          broadcastSyncEvent({
            type: 'TASK_MUTATED',
            projectId: taskRow.project_id,
            taskId,
            action: 'delete',
            updatedBy: authUser.id,
            timestamp: new Date().toISOString()
          });
          sendJson(res, 200, { success: true, message: '任務已刪除！' });
          return;
        }
      }

      // 11. Phases: Save & Delete
      const projectPhasesMatch = pathname.match(/^\/api\/projects\/([^/]+)\/phases$/);
      if (projectPhasesMatch && method === 'POST') {
        const projId = projectPhasesMatch[1];
        if (!(await userHasProjectAccess(authUser.id, projId))) {
          sendJson(res, 403, { success: false, error: '無權限操作此專案階段！' });
          return;
        }

        // RBAC 權限保護：僅專案組長有權建立、排序與規劃分區
        if (!(await isProjectLeader(authUser.id, projId))) {
          sendJson(res, 403, { success: false, error: '權限限制：僅專案組長有權規劃與變更階段分區！' });
          return;
        }

        const body = await parseJsonBody(req);

        // Support batch creation
        if (Array.isArray(body.phases)) {
          const batchStatements = [];
          const createdPhases = [];
          body.phases.forEach((p, idx) => {
            const pTitle = typeof p === 'string' ? p : p.title;
            const pGoal = (typeof p === 'object' && p.goal) ? p.goal.trim() : '';
            if (pTitle && pTitle.trim()) {
              const pid = (typeof p === 'object' && p.id) ? p.id : 'phase_' + crypto.randomBytes(6).toString('hex');
              const pOrder = (typeof p === 'object' && p.order !== undefined) ? Number(p.order) : (idx + 1);
              batchStatements.push({
                sql: `
                  INSERT INTO phases (id, project_id, title, goal, phase_order)
                  VALUES (?, ?, ?, ?, ?)
                `,
                args: [pid, projId, pTitle.trim(), pGoal, pOrder]
              });
              createdPhases.push({ id: pid, projectId: projId, title: pTitle.trim(), goal: pGoal, order: pOrder });
            }
          });
          if (batchStatements.length > 0) {
            await db.batch(batchStatements, 'write');
          }
          sendJson(res, 200, { success: true, phases: createdPhases });
          return;
        }

        const { id, title, goal, order } = body;
        if (!title || !title.trim()) {
          sendJson(res, 400, { success: false, error: '階段名稱為必填！' });
          return;
        }

        const phaseId = id || 'phase_' + crypto.randomBytes(6).toString('hex');
        const phaseGoal = goal ? goal.trim() : '';
        await db.prepare(`
          INSERT INTO phases (id, project_id, title, goal, phase_order)
          VALUES (?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            title = excluded.title,
            goal = excluded.goal,
            phase_order = excluded.phase_order
        `).run(phaseId, projId, title.trim(), phaseGoal, Number(order) || 1);

        sendJson(res, 200, { success: true, phase: { id: phaseId, projectId: projId, title, goal: phaseGoal, order } });
        return;
      }

      const phaseDeleteMatch = pathname.match(/^\/api\/phases\/([^/]+)$/);
      if (phaseDeleteMatch && method === 'DELETE') {
        const phaseId = phaseDeleteMatch[1];
        const phaseRow = await db.prepare('SELECT project_id FROM phases WHERE id = ?').get(phaseId);
        if (!phaseRow) {
          sendJson(res, 200, { success: true, message: '階段已刪除或不存在！' });
          return;
        }

        if (!(await userHasProjectAccess(authUser.id, phaseRow.project_id))) {
          sendJson(res, 403, { success: false, error: '無權限操作此專案階段！' });
          return;
        }

        // RBAC 權限保護：僅專案組長有權刪除階段分區
        if (!(await isProjectLeader(authUser.id, phaseRow.project_id))) {
          sendJson(res, 403, { success: false, error: '權限限制：僅專案組長有權刪除階段分區！' });
          return;
        }

        // Cascade delete all tasks in this phase, then delete the phase
        await db.prepare('DELETE FROM tasks WHERE phase_id = ?').run(phaseId);
        await db.prepare('DELETE FROM phases WHERE id = ?').run(phaseId);
        sendJson(res, 200, { success: true, message: '階段分區及所屬任務已成功刪除！' });
        return;
      }

      // 12. Invisible Contributions: Add
      const invisibleMatch = pathname.match(/^\/api\/projects\/([^/]+)\/(invisible|invisible-contributions)$/);
      if (invisibleMatch && method === 'POST') {
        const projId = invisibleMatch[1];
        if (!(await userHasProjectAccess(authUser.id, projId))) {
          sendJson(res, 403, { success: false, error: '無權限操作！' });
          return;
        }
        const body = await parseJsonBody(req);
        const { taskId, hours, category, description, date } = body;
        const invId = 'inv_' + crypto.randomBytes(6).toString('hex');

        // Enforce Rule 4: Users can only record invisible contributions for themselves
        await db.prepare(`
          INSERT INTO invisible_contributions (id, project_id, user_id, task_id, hours, category, description, date)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          invId,
          projId,
          authUser.id,
          taskId || null,
          Number(hours) || 1,
          category || '協同支援',
          description || '',
          date || new Date().toISOString().split('T')[0]
        );

        sendJson(res, 201, { success: true, message: '隱形付出紀錄已登錄！' });
        return;
      }

      // 13. Collaboration Notes: Add
      const notesMatch = pathname.match(/^\/api\/projects\/([^/]+)\/notes$/);
      if (notesMatch && method === 'POST') {
        const projId = notesMatch[1];
        if (!(await userHasProjectAccess(authUser.id, projId))) {
          sendJson(res, 403, { success: false, error: '無權限操作！' });
          return;
        }
        const body = await parseJsonBody(req);
        const { content } = body;
        const noteId = 'note_' + crypto.randomBytes(6).toString('hex');
        const now = new Date().toISOString();

        await db.prepare(`
          INSERT INTO collaboration_notes (id, project_id, user_id, author_name, content, created_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `).run(
          noteId,
          projId,
          authUser.id,
          authUser.name,
          content ? content.trim() : '',
          now
        );

        sendJson(res, 201, { success: true, message: '留言已發佈！' });
        return;
      }

      // 13.5 Project Member Profile Update: PUT /api/projects/:id/members/:userId (需求 4 & 5)
      const memberUpdateMatch = pathname.match(/^\/api\/projects\/([^/]+)\/members\/([^/]+)$/);
      if (memberUpdateMatch && method === 'PUT') {
        const projId = memberUpdateMatch[1];
        const targetUserId = memberUpdateMatch[2];

        if (!(await userHasProjectAccess(authUser.id, projId))) {
          sendJson(res, 403, { success: false, error: '無權限操作此專案成員！' });
          return;
        }

        // 嚴格落實權限控管：即使身為組長，也僅能編輯自己的組員檔案，嚴禁修改其他組員之檔案
        if (authUser.id !== targetUserId) {
          sendJson(res, 403, { success: false, error: '權限限制：即使身為組長，也僅能編輯自己的組員檔案，無法修改他人檔案！' });
          return;
        }

        const body = await parseJsonBody(req);
        const { role, weeklyCapacityHours, skills, learningGoals } = body;

        if (weeklyCapacityHours !== undefined && (isNaN(Number(weeklyCapacityHours)) || Number(weeklyCapacityHours) < 1)) {
          sendJson(res, 400, { success: false, error: '每週可用承載工時必須至少為 1 小時！' });
          return;
        }

        await db.prepare(`
          UPDATE project_members SET
            member_role = COALESCE(?, member_role),
            weekly_capacity_hours = COALESCE(?, weekly_capacity_hours),
            skills_json = COALESCE(?, skills_json),
            learning_goals_json = COALESCE(?, learning_goals_json)
          WHERE project_id = ? AND user_id = ?
        `).run(
          role !== undefined ? (role ? role.trim() : '專案組員') : null,
          weeklyCapacityHours !== undefined ? Number(weeklyCapacityHours) : null,
          skills !== undefined ? JSON.stringify(skills) : null,
          learningGoals !== undefined ? JSON.stringify(learningGoals) : null,
          projId,
          targetUserId
        );

        sendJson(res, 200, { success: true, project: await getFullProject(projId, authUser.id) });
        return;
      }

      // 13.6 AI History Logs: Add /api/projects/:id/ai-logs (需求 7)
      const aiLogsMatch = pathname.match(/^\/api\/projects\/([^/]+)\/ai-logs$/);
      if (aiLogsMatch && method === 'POST') {
        const projId = aiLogsMatch[1];
        if (!(await userHasProjectAccess(authUser.id, projId))) {
          sendJson(res, 403, { success: false, error: '無權限記錄此專案 AI 歷程！' });
          return;
        }
        const body = await parseJsonBody(req);
        const { actionType, title, summary, details } = body;
        const logId = 'ailog_' + crypto.randomBytes(6).toString('hex');
        const now = new Date().toISOString();

        await db.prepare(`
          INSERT INTO ai_logs (id, project_id, action_type, title, summary, details_json, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(
          logId,
          projId,
          actionType || 'ai_action',
          title || 'AI 操作紀錄',
          summary || '',
          JSON.stringify(details || {}),
          now
        );

        sendJson(res, 201, { success: true, logId });
        return;
      }

      // 14. AI Dynamic Generation: Phases /api/ai/generate-phases (需求 3 & 5)
      if (pathname === '/api/ai/generate-phases' && method === 'POST') {
        const body = await parseJsonBody(req);
        const { title, description, projectTitle, projectGoal, projectDescription, apiKey } = body;

        let effectiveTitle = (projectTitle || title || '').trim();
        if (!effectiveTitle || effectiveTitle === '未命名專案') {
          effectiveTitle = '小組合作專題實作';
        }
        const effectiveDesc = (projectGoal || projectDescription || description || '').trim() || '推進專案核心成果與團隊分工合作';

        const phases = await generatePhasesDynamic(effectiveTitle, effectiveDesc, apiKey);
        sendJson(res, 200, { success: true, phases: sanitizePhasesOutput(phases, effectiveTitle) });
        return;
      }

      // 15. AI Dynamic Generation: Tasks /api/ai/generate-tasks (需求 2 & 5)
      if (pathname === '/api/ai/generate-tasks' && method === 'POST') {
        const body = await parseJsonBody(req);
        const { projectTitle, title, projectDescription, description, projectGoal, phaseTitle, phaseGoal, sectionName, sectionGoal, existingTasks, apiKey } = body;

        let effectiveProjTitle = (projectTitle || title || '').trim();
        if (!effectiveProjTitle || effectiveProjTitle === '未命名專案') {
          effectiveProjTitle = '專案核心實作';
        }
        const effectiveProjDesc = (projectGoal || projectDescription || description || '').trim();
        const effectivePhaseTitle = (sectionName || phaseTitle || '').trim() || '專案階段';
        const effectivePhaseGoal = (sectionGoal || phaseGoal || '').trim();

        const tasks = await generateTasksDynamic(
          effectiveProjTitle,
          effectiveProjDesc,
          effectivePhaseTitle,
          effectivePhaseGoal,
          Array.isArray(existingTasks) ? existingTasks : [],
          apiKey
        );
        sendJson(res, 200, { success: true, tasks: sanitizeTasksOutput(tasks, effectiveProjTitle, effectivePhaseTitle) });
        return;
      }

      // 15.1 AI Dynamic Generation: All Tasks /api/ai/generate-all-tasks (需求 5, 8 & 9)
      if (pathname === '/api/ai/generate-all-tasks' && method === 'POST') {
        const body = await parseJsonBody(req);
        const { projectTitle, title, projectGoal, projectDescription, description, phases, apiKey } = body;

        let effectiveTitle = (projectTitle || title || '').trim();
        if (!effectiveTitle || effectiveTitle === '未命名專案') {
          effectiveTitle = '專案核心實作';
        }
        const effectiveGoal = (projectGoal || projectDescription || description || '').trim();
        const allTasks = [];

        if (Array.isArray(phases) && phases.length > 0) {
          for (const phase of phases) {
            const phaseTasks = await generateTasksDynamic(
              effectiveTitle,
              effectiveGoal,
              phase.title || '階段分區',
              phase.goal || '',
              [],
              apiKey
            );
            if (Array.isArray(phaseTasks)) {
              phaseTasks.forEach(t => {
                t.phaseId = phase.id;
              });
              allTasks.push(...phaseTasks);
            }
          }
        } else {
          const generalTasks = await generateTasksDynamic(effectiveTitle, effectiveGoal, '核心任務', '', [], apiKey);
          if (Array.isArray(generalTasks)) {
            allTasks.push(...generalTasks);
          }
        }

        sendJson(res, 200, { success: true, tasks: sanitizeTasksOutput(allTasks, effectiveTitle) });
        return;
      }

      // 16. AI Dynamic Generation: Checklist /api/ai/generate-checklist (需求 9)
      if (pathname === '/api/ai/generate-checklist' && method === 'POST') {
        const body = await parseJsonBody(req);
        const { taskTitle, taskDescription, phaseTitle, phaseGoal, apiKey } = body;

        const checklist = await generateChecklistDynamic(
          (taskTitle || '').trim() || '任務實作',
          (taskDescription || '').trim(),
          (phaseTitle || '').trim(),
          (phaseGoal || '').trim(),
          apiKey
        );
        sendJson(res, 200, { success: true, checklist });
        return;
      }

      // 17. AI Dynamic Generation: Keywords /api/ai/generate-keywords (需求 10)
      if (pathname === '/api/ai/generate-keywords' && method === 'POST') {
        const body = await parseJsonBody(req);
        const { taskTitle, taskDescription, phaseTitle, apiKey } = body;

        const keywords = await generateKeywordsDynamic(
          (taskTitle || '').trim() || '任務',
          (taskDescription || '').trim(),
          (phaseTitle || '').trim(),
          apiKey
        );
        sendJson(res, 200, { success: true, keywords });
        return;
      }

      // 404 for Unknown API
      sendJson(res, 404, { success: false, error: `API endpoint ${method} ${pathname} not found` });
      return;
    } catch (err) {
      const status = err.statusCode || 500;
      if (status === 400) {
        sendJson(res, 400, { success: false, error: err.message });
      } else {
        console.error('[API Error]', err);
        sendJson(res, 500, { success: false, error: '內部伺服器錯誤: ' + err.message });
      }
      return;
    }
  }

  // ==========================================================================
  // STATIC FILE SERVER (支援 Vue 3 dist/ 打包產物優先託管與 SPA Fallback)
  // ==========================================================================
  let reqPath = pathname;
  if (reqPath === '/') reqPath = '/index.html';

  const distDir = path.join(__dirname, 'dist');
  const hasDist = fs.existsSync(distDir) && fs.existsSync(path.join(distDir, 'index.html'));
  const staticRoot = hasDist ? distDir : __dirname;

  const filePath = path.join(staticRoot, reqPath);
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';

  fs.readFile(filePath, (err, content) => {
    if (err) {
      if (err.code === 'ENOENT') {
        // Fallback to index.html for SPA client-side routes
        fs.readFile(path.join(staticRoot, 'index.html'), (spaErr, spaContent) => {
          if (spaErr) {
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('404 Not Found');
          } else {
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end(spaContent);
          }
        });
      } else {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('500 Internal Server Error: ' + err.code);
      }
    } else {
      res.writeHead(200, { 'Content-Type': contentType });
      res.end(content);
    }
  });
}

const server = http.createServer(handleRequest);

process.on('uncaughtException', (err) => {
  console.error('[Uncaught Exception]', err);
});
process.on('unhandledRejection', (reason) => {
  console.error('[Unhandled Rejection]', reason);
});

if (require.main === module) {
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`[TeamFlow Server] Running with Turso (libSQL) Cloud Database:`);
    console.log(`  - Local:   http://localhost:${PORT}/`);
    console.log(`  - Network: http://192.168.1.105:${PORT}/`);
  });
}

module.exports = handleRequest;
