/**
 * ============================================================================
 * 模組名稱：AI 智慧分工推薦運算引擎 (AI Allocation Engine)
 * 檔案路徑：js/recommender.js
 * 核心職責：多維度智慧分工加權評分（專長五星匹配最高 50 分、每週工時負荷均衡度最高 30 分、
 *          個人成長學習目標最高 20 分），產出最佳主責人、協作者、推薦理由與技能缺口警示。
 * 
 * 區塊導航索引 (Block Navigation Index)：
 * 1. [Line 20-40]   推薦防呆與輸入驗證 (成員清單非空檢查)
 * 2. [Line 42-60]   組員現有活躍任務總工時累計運算 (memberLoadMap)
 * 3. [Line 62-120]  候選人三大維度計分 (專長等級匹配、工時過載懲罰、學習成長意願)
 * 4. [Line 122-150] 最佳主責人與協同把關者 (師徒傳承配搭) 排序挑選
 * 5. [Line 152-180] 技能缺口警示 (gapWarning) 與透明化推薦理由 (rationale) 生成
 * 6. [Line 182-205] extractKeywords() 任務標題與說明之專業領域關鍵字擷取器
 * 7. [Line 207-260] generatePhases() AI 自動規劃專案階段分區
 * 8. [Line 262-420] generateTasksForProject() AI 依據階段自動生成待辦任務
 * ============================================================================
 */

export class AIRecommender {
  /**
   * Calculate member recommendation for a task
   * @param {Object} task
   * @param {Array} members
   * @param {Array} allProjectTasks
   * @returns {Object} recommendation result
   */
  static recommend(task, members, allProjectTasks = []) {
    if (!members || members.length === 0) {
      return {
        primary: null,
        collaborator: null,
        score: 0,
        rationale: '專案目前尚無成員可供推薦。',
        gapWarning: '請先至「組員與合作概況」新增成員！',
        candidates: []
      };
    }

    // 1. Calculate each member's current active workload hours
    const memberLoadMap = {};
    members.forEach(m => {
      memberLoadMap[m.id] = 0;
    });

    allProjectTasks.forEach(t => {
      // Only count active/incomplete tasks
      if (t.status !== 'done' && t.id !== task.id) {
        if (t.assigneeId && memberLoadMap[t.assigneeId] !== undefined) {
          memberLoadMap[t.assigneeId] += Number(t.estimatedHours || 2);
        }
        if (t.collaboratorId && memberLoadMap[t.collaboratorId] !== undefined) {
          memberLoadMap[t.collaboratorId] += Number((t.estimatedHours || 2) * 0.4); // collaborator partial weight
        }
      }
    });

    // 2. Extract task skill keywords
    const taskSkillKeywords = (task.requiredSkills && task.requiredSkills.length > 0)
      ? [...task.requiredSkills]
      : this.extractKeywords(task.title + ' ' + (task.description || ''));

    const taskEstHours = Number(task.estimatedHours || 3);

    // 3. Score each member
    const candidates = members.map(member => {
      let skillScore = 0;
      let matchedSkills = [];
      let maxPossibleSkillScore = Math.max(1, taskSkillKeywords.length) * 10;

      // Evaluate Skill Match (Max 50 pts)
      taskSkillKeywords.forEach(keyword => {
        const found = (member.skills || []).find(s => 
          s.name.toLowerCase().includes(keyword.toLowerCase()) || 
          keyword.toLowerCase().includes(s.name.toLowerCase())
        );
        if (found) {
          skillScore += (found.level / 5) * 10;
          matchedSkills.push(`${found.name}(${found.level}★)`);
        } else {
          // Check work preferences match
          const prefFound = (member.workPreferences || []).some(p => 
            p.toLowerCase().includes(keyword.toLowerCase()) || keyword.toLowerCase().includes(p.toLowerCase())
          );
          if (prefFound) {
            skillScore += 5;
            matchedSkills.push(`${keyword}(工作偏好)`);
          }
        }
      });

      const normalizedSkillScore = Math.min(50, Math.round((skillScore / maxPossibleSkillScore) * 50));

      // Evaluate Workload & Capacity (Max 30 pts)
      const currentLoad = memberLoadMap[member.id] || 0;
      const capacity = Number(member.weeklyCapacityHours || 15);
      const afterLoadRatio = (currentLoad + taskEstHours) / capacity;

      let workloadScore = 30;
      if (afterLoadRatio <= 0.6) {
        workloadScore = 30; // Very healthy capacity
      } else if (afterLoadRatio <= 0.85) {
        workloadScore = 22; // Moderate load
      } else if (afterLoadRatio <= 1.0) {
        workloadScore = 14; // Near full load
      } else {
        workloadScore = Math.max(0, 30 - Math.round(afterLoadRatio * 20)); // Overloaded penalty
      }

      // Evaluate Learning Goal Match (Max 20 pts)
      let learningScore = 0;
      let matchedLearningGoals = [];
      (member.learningGoals || []).forEach(goal => {
        const goalMatched = taskSkillKeywords.some(kw => 
          goal.toLowerCase().includes(kw.toLowerCase()) || kw.toLowerCase().includes(goal.toLowerCase())
        );
        if (goalMatched) {
          learningScore += 10;
          matchedLearningGoals.push(goal);
        }
      });
      learningScore = Math.min(20, learningScore);

      const totalScore = Math.min(100, normalizedSkillScore + workloadScore + learningScore);

      return {
        member,
        totalScore,
        normalizedSkillScore,
        workloadScore,
        learningScore,
        currentLoad,
        capacity,
        afterLoadRatio: Math.round(afterLoadRatio * 100),
        matchedSkills,
        matchedLearningGoals
      };
    });

    // Sort descending by total score
    candidates.sort((a, b) => b.totalScore - a.totalScore);

    const primaryCandidate = candidates[0];
    let collaboratorCandidate = null;

    if (candidates.length > 1) {
      // Find collaborator: either someone with high learning goal interest to pair with the expert,
      // or the second highest score with healthy capacity
      const learners = candidates.slice(1).filter(c => c.learningScore > 0);
      if (learners.length > 0) {
        collaboratorCandidate = learners[0];
      } else {
        collaboratorCandidate = candidates[1];
      }
    }

    // Generate Skill Gap Warning
    let gapWarning = '';
    const hasProficientMember = candidates.some(c => c.matchedSkills.length > 0 && c.normalizedSkillScore >= 25);
    if (!hasProficientMember && taskSkillKeywords.length > 0) {
      gapWarning = `小組內目前尚無成員精通「${taskSkillKeywords.join('、')}」，屬於技能薄弱環節。建議安排雙人結對研究，或儘早尋求指導老師諮詢！`;
    }

    // Build Rationale text
    let rationale = '';
    if (primaryCandidate) {
      const p = primaryCandidate;
      const skillText = p.matchedSkills.length > 0 
        ? `具備專長【${p.matchedSkills.join('、')}】` 
        : `具有相關專案工作偏好`;
      const loadText = `當前負荷率 ${p.afterLoadRatio}% (${p.currentLoad}hr / 上限${p.capacity}hr)`;
      rationale = `推薦 ${p.member.name} 作為主責人：${skillText}，${loadText}。`;

      if (collaboratorCandidate) {
        const c = collaboratorCandidate;
        if (c.learningScore > 0) {
          rationale += ` 建議配搭 ${c.member.name} 擔任協作者，因其學習目標包含相關領域，形成「老帶新/互補協同」學習效益！`;
        } else {
          rationale += ` 建議配搭 ${c.member.name} 擔任協作者共同分擔支援與成果把關。`;
        }
      }
    }

    return {
      primary: primaryCandidate ? primaryCandidate.member : null,
      collaborator: collaboratorCandidate ? collaboratorCandidate.member : null,
      score: primaryCandidate ? primaryCandidate.totalScore : 0,
      rationale,
      gapWarning,
      candidates
    };
  }

  static extractKeywords(text) {
    if (!text) return [];
    const commonDomainTerms = [
      'UI', 'UX', 'Figma', '介面', '設計', '切版', 'CSS', 'HTML',
      'JavaScript', '前端', 'Vue', 'React', 'API', '後端', 'Node.js',
      '資料庫', 'SQL', '演算法', '問卷', '調研', '簡報', '投影片', '文檔', '測試'
    ];
    const found = [];
    commonDomainTerms.forEach(term => {
      if (text.toLowerCase().includes(term.toLowerCase()) && !found.includes(term)) {
        found.push(term);
      }
    });
    return found.length > 0 ? found : ['專案實作'];
  }

  /**
   * 根據專案領域產出標準階段生命週期建議
   * @param {string} title 專案名稱
   * @param {string} description 專案目標與簡介
   * @returns {Array<string>} 建議階段名稱清單
   */
  static getStandardPhasesForDomain(title = '', description = '') {
    const text = `${title} ${description}`.toLowerCase();

    // 1. Mobile App / Software / Web / Platform / Tech
    if (/(app|應用|軟體|系統|網站|平台|前端|後端|api|程式|資訊|校園|服務|智慧|網路)/i.test(text)) {
      return [
        '第一階段：使用者痛點訪談與需求規格書 (SRS) 制定',
        '第二階段：UI/UX 介面原型設計與設計規範定調',
        '第三階段：資料庫 Schema 設計與前後端 API 核心實作',
        '第四階段：系統端到端整合測試、效能調校與成果部署'
      ];
    }

    // 2. Data Science / AI / Machine Learning
    if (/(ai|人工智慧|機器學習|深度學習|資料|數據|分析|演算法|模型|預測|爬蟲)/i.test(text)) {
      return [
        '第一階段：研究問題定義、文獻調查與資料集蒐集',
        '第二階段：資料清理轉換、特徵工程與探索性資料分析 (EDA)',
        '第三階段：模型架構設計、訓練調優與驗證評估',
        '第四階段：可視化互動儀表板建置與研究成果彙整'
      ];
    }

    // 3. Research / Academic / Graduation Project
    if (/(專題|論文|研究|實驗|文獻|調查|問卷|探討|分析)/i.test(text)) {
      return [
        '第一階段：研究背景動機梳理與國內外文獻探討',
        '第二階段：研究架構設計、問卷編製與樣本資料蒐集',
        '第三階段：實證分析、統計檢定與研究發現討論',
        '第四階段：專題論文總結編撰與口試審查簡報製作'
      ];
    }

    // 4. Marketing / E-commerce / Campaign / Business
    if (/(行銷|社群|活動|電商|推廣|品牌|營運|企劃|商業|市場|商品)/i.test(text)) {
      return [
        '第一階段：市場競品調查、目標受眾 (TA) 定位與核心賣點規劃',
        '第二階段：行銷活動企劃撰寫與主視覺宣傳素材製作',
        '第三階段：多管道社群推廣發布與活動即時互動執行',
        '第四階段：行銷成效數據追蹤 (ROI/轉化率) 與結案檢討報告'
      ];
    }

    // 5. Game / Multimedia / Design / Animation
    if (/(遊戲|美術|動畫|影音|設計|多媒體|3d|分鏡|劇本|角色)/i.test(text)) {
      return [
        '第一階段：核心企劃發想、世界觀設定與分鏡劇本制定',
        '第二階段：角色美術、場景視覺與音效配樂風格定調',
        '第三階段：核心玩法機制實作、關卡搭建與特效整合',
        '第四階段：玩家試玩體驗盲測、細部手感調校與成果發布'
      ];
    }

    // Default professional project phases
    return [
      '第一階段：專案目標確認與需求規格書定義',
      '第二階段：方案架構規劃與詳細設計審查',
      '第三階段：核心成果實作與模組化整合',
      '第四階段：成果展示驗收、雙軌審查與結案歸檔'
    ];
  }

  /**
   * AI 自動規劃專案階段分區（向下相容標準介面）
   * @param {string} title 專案名稱
   * @param {string} description 專案目標與簡介
   * @returns {Array<string>} 建議階段名稱清單
   */
  static generatePhases(title = '', description = '') {
    return this.getStandardPhasesForDomain(title, description);
  }

  /**
   * AI 深度評估現有階段分區與任務，智能判斷是否足夠或需要追加補足
   * @param {Object|string} projectOrTitle 專案物件或標題
   * @param {string} description 專案簡介
   * @param {Array} existingPhases 現有階段清單
   * @param {Array} existingTasks 現有任務清單
   * @returns {Object} { isSufficient: boolean, reason: string, newPhases: Array<Object> }
   */
  static evaluateAndGeneratePhases(projectOrTitle, description = '', existingPhases = [], existingTasks = []) {
    let title = '';
    let desc = '';
    let phases = [];
    let tasks = [];

    if (typeof projectOrTitle === 'object' && projectOrTitle !== null) {
      title = projectOrTitle.title || '';
      desc = projectOrTitle.description || '';
      phases = projectOrTitle.phases || [];
      tasks = projectOrTitle.tasks || [];
    } else {
      title = projectOrTitle || '';
      desc = description || '';
      phases = existingPhases || [];
      tasks = existingTasks || [];
    }

    const existingTitles = phases.map(p => typeof p === 'string' ? p : (p.title || ''));
    const standardPhases = this.getStandardPhasesForDomain(title, desc);

    // 若完全尚未建立任何階段，則完整規劃全生命週期階段
    if (existingTitles.length === 0) {
      const newPhases = standardPhases.map((t, idx) => ({ title: t, order: idx + 1 }));
      return {
        isSufficient: false,
        reason: `✨ AI 已依據「${title || '專案'}」目標，完整規劃出 ${newPhases.length} 個核心里程碑階段！`,
        newPhases
      };
    }

    // 專案生命週期四大核心維度
    const categories = [
      {
        name: '需求分析與規格規劃',
        regex: /(需求|規格|規劃|訪談|調研|背景|動機|目標|定義|企劃|srs)/i,
        fallbackTitle: '需求規格書制定與工作拆解規劃'
      },
      {
        name: 'UI/UX 介面設計與原型定調',
        regex: /(設計|ui|ux|介面|原型|視覺|風格|美術|選型)/i,
        fallbackTitle: 'UI/UX 介面原型設計與設計規範定調'
      },
      {
        name: '核心功能實作與前後端開發',
        regex: /(實作|開發|功能|核心|程式|api|前後端|資料庫|模組|編程|串接|演算法|模型)/i,
        fallbackTitle: '核心功能實作與資料庫前後端串接'
      },
      {
        name: '系統測試整合與成果驗收',
        regex: /(測試|整合|除錯|部署|上線|驗收|成果|結案|報告|發布|展示|維護)/i,
        fallbackTitle: '端到端整合測試、效能調校與成果驗收'
      }
    ];

    const coveredCategories = [];
    const missingCategories = [];

    categories.forEach((cat, idx) => {
      const isCovered = existingTitles.some(t => cat.regex.test(t));
      if (isCovered) {
        coveredCategories.push(cat.name);
      } else {
        missingCategories.push({
          category: cat.name,
          title: standardPhases[idx] || cat.fallbackTitle
        });
      }
    });

    // 評估是否已充裕：
    // 1. 所有核心維度皆已覆蓋，或
    // 2. 現有階段已有 4 個以上且僅缺 1 個以內維度（說明拆解已非常細緻）
    if (missingCategories.length === 0 || (existingTitles.length >= 4 && missingCategories.length <= 1)) {
      return {
        isSufficient: true,
        reason: `💡 AI 智慧評估結果：目前專案已規劃 ${existingTitles.length} 個階段分區，涵蓋完整專案生命週期（${coveredCategories.join('、')}），任務架構完整且充裕，目前無需額外增加階段分區！`,
        newPhases: []
      };
    }

    // 若有缺失關鍵階段，僅針對缺失項目進行智慧追加
    const currentMaxOrder = phases.reduce((max, p) => Math.max(max, (typeof p === 'object' && p.order) ? Number(p.order) : 0), 0);
    const startNum = existingTitles.length + 1;
    const chineseNums = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];

    const newPhases = missingCategories.map((item, idx) => {
      const cleanTitle = item.title.replace(/^(第[一二三四五六七八九十\d]+階段[：:\s]*)/, '');
      const phaseNumStr = chineseNums[startNum + idx - 1] || (startNum + idx);
      return {
        title: `第${phaseNumStr}階段：${cleanTitle}`,
        order: currentMaxOrder + idx + 1
      };
    });

    const missingNames = missingCategories.map(m => m.category).join('、');
    return {
      isSufficient: false,
      reason: `✨ AI 檢視現有 ${existingTitles.length} 個階段後，評估尚缺「${missingNames}」，已為您智慧補足 ${newPhases.length} 個關鍵階段分區！`,
      newPhases
    };
  }

  /**
   * 取得特定階段之標準任務範本清單
   * @param {Object} project
   * @param {Object} phase
   * @returns {Array<Object>}
   */
  static getTaskTemplatesForPhase(project, phase) {
    const pTitle = (phase.title || '').toLowerCase();
    const projTitle = project?.title || '專案';

    if (/(需求|規格|規劃|訪談|調研|背景|動機|架構|啟動)/i.test(pTitle)) {
      return [
        {
          title: `梳理使用者需求與撰寫功能規格書 (SRS)`,
          description: `針對「${projTitle}」之核心目標，訪談使用者並整理需求優先級與驗收指標。`,
          estimatedHours: 4,
          priority: 'high',
          difficulty: 'medium',
          requiredSkills: ['需求分析', '規格制定', '文檔撰寫'],
          checklist: ['列舉核心使用者故事', '定義各功能優先級與邊界', '組內確認驗收標準']
        },
        {
          title: `繪製系統架構流程圖與技術選型評估`,
          description: `評估技術棧與套件相容性，繪製前後端與資料流拓撲結構圖。`,
          estimatedHours: 6,
          priority: 'high',
          difficulty: 'hard',
          requiredSkills: ['架構規劃', '流程圖繪製', '技術選型'],
          checklist: ['繪製架構流程圖', '技術選型可行性評估', '建立代碼倉庫與環境規格']
        },
        {
          title: `訂定專案甘特圖與團隊里程碑分工`,
          description: `排定每週工作檢查點、組員主要職責與預估工時分配。`,
          estimatedHours: 3,
          priority: 'medium',
          difficulty: 'easy',
          requiredSkills: ['專案管理', '時程規劃'],
          checklist: ['設定各階段交付截止日', '初版組員分工對齊會議']
        }
      ];
    }

    if (/(設計|ui|ux|介面|原型|視覺|風格|美術|定調)/i.test(pTitle)) {
      return [
        {
          title: `繪製 Figma 高保真 UI 介面與點擊互動原型`,
          description: `依照規格設計「${projTitle}」之核心頁面，呈現完整的視覺排版與互動流程。`,
          estimatedHours: 8,
          priority: 'urgent',
          difficulty: 'medium',
          requiredSkills: ['UI設計', 'Figma', 'UX互動'],
          checklist: ['定義色彩規範與文字階層', '完成核心畫面高保真 Mockup', '設定可點擊之跳轉 Prototype']
        },
        {
          title: `建立共用設計規範庫 (Design System Tokens)`,
          description: `抽離按鈕、表單輸入框、卡片、狀態標籤等組件樣式，確保介面一致性。`,
          estimatedHours: 4,
          priority: 'medium',
          difficulty: 'easy',
          requiredSkills: ['設計規範', 'CSS樣式'],
          checklist: ['制定調色盤與圓角陰影 Token', '設計表單與按鈕各種互動狀態']
        },
        {
          title: `執行介面易用性測試 (Usability Testing) 與微調`,
          description: `邀請同儕操作點擊原型，觀察使用者痛點並依反饋優化佈局。`,
          estimatedHours: 4,
          priority: 'low',
          difficulty: 'medium',
          requiredSkills: ['使用者調研', '易用性評估'],
          checklist: ['擬定 3 項使用者核心任務', '記錄操作瓶頸並調整 UI']
        }
      ];
    }

    if (/(實作|開發|功能|api|前後端|資料庫|模型|程式|串接)/i.test(pTitle)) {
      return [
        {
          title: `設計資料庫 Schema 結構與 RESTful API 規格`,
          description: `建置資料表關聯、主鍵外鍵索引，並撰寫 API 請求與回應欄位定義。`,
          estimatedHours: 6,
          priority: 'high',
          difficulty: 'hard',
          requiredSkills: ['資料庫設計', 'API規劃', 'SQL'],
          checklist: ['繪製 ER Model 資料實體關聯圖', '實作 API 路由端點與錯誤防呆', '建置測試用種子資料']
        },
        {
          title: `實作核心業務邏輯與前端響應式視圖`,
          description: `依照 UI 原型切版實作視圖頁面，整合狀態管理並確保跨裝置自適應。`,
          estimatedHours: 10,
          priority: 'urgent',
          difficulty: 'medium',
          requiredSkills: ['前端開發', 'JavaScript', 'CSS切版'],
          checklist: ['完成主要視圖佈局與元件綁定', '實作動態清單與彈窗互動', '完成手機與平板 RWD 自適應']
        },
        {
          title: `前後端 API 串接整合與狀態即時同步`,
          description: `串接後端資料傳輸，達成即時狀態更新、Token 驗證與操作反饋。`,
          estimatedHours: 8,
          priority: 'high',
          difficulty: 'hard',
          requiredSkills: ['API串接', '全端開發', '非同步處理'],
          checklist: ['串接核心 CRUD 端點', '加入 Loading 與 Toast 操作提示', '撰寫例外錯誤捕獲處理']
        }
      ];
    }

    if (/(測試|整合|除錯|部署|上線|驗收|成果|結案|報告|發布)/i.test(pTitle)) {
      return [
        {
          title: `執行全功能整合測試與跨瀏覽器相容性驗證`,
          description: `檢驗各功能情境操作流暢度，進行邊界條件測試並排查修復 Bug。`,
          estimatedHours: 6,
          priority: 'high',
          difficulty: 'medium',
          requiredSkills: ['系統測試', '除錯排錯', '品質把關'],
          checklist: ['列出關鍵功能測試清單', '測試各種極端與例外輸入', '確認已知問題皆已修復完成']
        },
        {
          title: `成果環境部署上線與雲端服務設定`,
          description: `建置生產伺服器環境、設定服務守護進程，確保平台穩定運作。`,
          estimatedHours: 5,
          priority: 'medium',
          difficulty: 'hard',
          requiredSkills: ['雲端部署', '環境配置', 'DevOps'],
          checklist: ['建立生產環境設定檔', '配置持久化資料庫備份', '確認外部網址可穩定連線']
        },
        {
          title: `彙整專案結案成果報告與期末展示簡報`,
          description: `整理專案亮點數據、功能截圖與技術架構，製作期末展示 Slide。`,
          estimatedHours: 6,
          priority: 'medium',
          difficulty: 'easy',
          requiredSkills: ['簡報製作', '成果彙整', '口語表達'],
          checklist: ['整理專案背景與效益成果', '製作高質感發表簡報', '組內進行模擬發表彩排']
        }
      ];
    }

    // Generic tasks for custom phase
    return [
      {
        title: `【${phase.title}】任務規劃與規格制定`,
        description: `針對「${phase.title}」階段之工作目標，拆解細部執行步驟與所需資源。`,
        estimatedHours: 4,
        priority: 'medium',
        difficulty: 'medium',
        requiredSkills: ['規格制定', '專案管理'],
        checklist: ['確認階段交付目標', '擬定工作拆解項目']
      },
      {
        title: `【${phase.title}】核心內容實作與推進`,
        description: `落實「${phase.title}」階段關鍵成果產出，定期於組內同步進度。`,
        estimatedHours: 8,
        priority: 'high',
        difficulty: 'medium',
        requiredSkills: ['專案實作', '問題解決'],
        checklist: ['完成主要實作內容', '進行階段性成果自我檢驗']
      },
      {
        title: `【${phase.title}】成果檢視與組內雙軌審查`,
        description: `檢驗成果品質，提交成果檔案或連結供組員共同把關審查。`,
        estimatedHours: 4,
        priority: 'medium',
        difficulty: 'easy',
        requiredSkills: ['成果審查', '品質把關'],
        checklist: ['登錄成果交付物連結', '完成同儕反饋修改']
      }
    ];
  }

  /**
   * AI 智慧評估現有任務覆蓋率，判斷是否充足或補足缺失任務
   * @param {Object} project 專案物件 (含 title, description, phases, members, tasks)
   * @param {string|null} targetPhaseId 特定階段ID（若為 null 則為所有階段規劃）
   * @returns {Object} { isSufficient: boolean, reason: string, newTasks: Array<Object> }
   */
  static evaluateAndGenerateTasks(project, targetPhaseId = null) {
    if (!project || !project.phases || project.phases.length === 0) {
      return {
        isSufficient: false,
        reason: '專案目前尚無任何階段分區，請先建立階段分區！',
        newTasks: []
      };
    }

    const phases = targetPhaseId 
      ? project.phases.filter(p => p.id === targetPhaseId)
      : project.phases;

    const existingTasks = project.tasks || [];
    const newTasks = [];
    const sufficientPhases = [];
    const supplementedPhases = [];

    // 比對範本任務是否已存在於此階段中（語意與關鍵字防重複）
    const isTemplateCovered = (tpl, phaseExistingTasks) => {
      const tplTitle = tpl.title.toLowerCase();
      return phaseExistingTasks.some(existing => {
        const extTitle = (existing.title || '').toLowerCase();
        if (extTitle.includes(tplTitle) || tplTitle.includes(extTitle)) return true;
        
        const extSkills = (existing.requiredSkills || []).map(s => s.toLowerCase());
        const tplSkills = (tpl.requiredSkills || []).map(s => s.toLowerCase());
        const skillOverlap = tplSkills.filter(s => extSkills.includes(s)).length;
        if (skillOverlap >= 2) return true;

        if (/(srs|規格|需求|訪談)/i.test(tplTitle) && /(srs|規格|需求|訪談)/i.test(extTitle)) return true;
        if (/(架構|技術選型|拓撲)/i.test(tplTitle) && /(架構|技術選型|拓撲)/i.test(extTitle)) return true;
        if (/(甘特圖|里程碑|時程)/i.test(tplTitle) && /(甘特圖|里程碑|時程)/i.test(extTitle)) return true;
        if (/(figma|原型|mockup|介面)/i.test(tplTitle) && /(figma|原型|mockup|介面)/i.test(extTitle)) return true;
        if (/(規範|tokens|樣式庫)/i.test(tplTitle) && /(規範|tokens|樣式庫)/i.test(extTitle)) return true;
        if (/(易用性|可用性|痛點訪談)/i.test(tplTitle) && /(易用性|可用性|痛點訪談)/i.test(extTitle)) return true;
        if (/(資料庫|schema|er)/i.test(tplTitle) && /(資料庫|schema|er)/i.test(extTitle)) return true;
        if (/(前端|切版|視圖|元件)/i.test(tplTitle) && /(前端|切版|視圖|元件)/i.test(extTitle)) return true;
        if (/(api|串接|後端|endpoint)/i.test(tplTitle) && /(api|串接|後端|endpoint)/i.test(extTitle)) return true;
        if (/(測試|相容性|除錯|bug)/i.test(tplTitle) && /(測試|相容性|除錯|bug)/i.test(extTitle)) return true;
        if (/(部署|上線|雲端|環境)/i.test(tplTitle) && /(部署|上線|雲端|環境)/i.test(extTitle)) return true;
        if (/(簡報|展示|期末|報告|彩排)/i.test(tplTitle) && /(簡報|展示|期末|報告|彩排)/i.test(extTitle)) return true;
        return false;
      });
    };

    phases.forEach(phase => {
      const phaseExistingTasks = existingTasks.filter(t => t.phaseId === phase.id);
      const allTemplates = this.getTaskTemplatesForPhase(project, phase);

      // 若階段已有 3 項以上任務且關鍵交付項目已覆蓋，視為規劃充足
      if (phaseExistingTasks.length >= 3) {
        sufficientPhases.push(phase.title);
        return;
      }

      // 過濾出尚未被涵蓋的範本任務
      const uncoveredTemplates = allTemplates.filter(tpl => !isTemplateCovered(tpl, phaseExistingTasks));

      if (uncoveredTemplates.length === 0) {
        sufficientPhases.push(phase.title);
        return;
      }

      // 需要補足任務（最多補至 3 項，至少補 1 項）
      const tasksNeededCount = Math.max(1, 3 - phaseExistingTasks.length);
      const templatesToUse = uncoveredTemplates.slice(0, tasksNeededCount);

      supplementedPhases.push({
        phaseTitle: phase.title,
        existingCount: phaseExistingTasks.length,
        addedCount: templatesToUse.length
      });

      templatesToUse.forEach(tpl => {
        newTasks.push({
          phaseId: phase.id,
          title: tpl.title,
          description: tpl.description,
          estimatedHours: tpl.estimatedHours,
          priority: tpl.priority,
          difficulty: tpl.difficulty,
          dueDate: project.dueDate || '',
          requiredSkills: tpl.requiredSkills,
          assigneeId: null, // AI 初始生成之任務主責成員為「無 (暫不指派)」
          collaboratorId: null,
          status: 'backlog', // 初始位於「待分派」
          checklist: (tpl.checklist || []).map((text, idx) => ({
            id: `chk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}_${idx}`,
            text,
            done: false
          }))
        });
      });
    });

    // 檢查整體評估結果
    if (newTasks.length === 0) {
      const targetMsg = targetPhaseId
        ? `💡 階段「${phases[0]?.title || ''}」目前已有 ${existingTasks.filter(t => t.phaseId === targetPhaseId).length} 項任務，規劃已相當完整充裕，暫無需額外增加重複任務！`
        : `💡 AI 智慧評估結果：目前專案各階段內已有共 ${existingTasks.length} 項任務，各階段關鍵交付項目已全面涵蓋，評估任務規劃相當充裕，目前無需額外增加重複任務！`;

      return {
        isSufficient: true,
        reason: targetMsg,
        newTasks: []
      };
    }

    // 有需要補足之任務
    let summaryMsg = '';
    if (targetPhaseId) {
      const p = phases[0];
      const existingInTarget = existingTasks.filter(t => t.phaseId === targetPhaseId).length;
      summaryMsg = existingInTarget > 0
        ? `✨ AI 評估分析：保留「${p.title}」現有 ${existingInTarget} 項任務，智慧補足 ${newTasks.length} 項未涵蓋之關鍵任務！`
        : `✨ AI 已為「${p.title}」智慧規劃並建立 ${newTasks.length} 項具體任務！`;
    } else {
      if (sufficientPhases.length > 0 && supplementedPhases.length > 0) {
        summaryMsg = `✨ AI 智慧評估完成：已確認 ${sufficientPhases.length} 個階段任務已充足，針對尚缺任務的階段智慧補足 ${newTasks.length} 項具體任務！`;
      } else {
        summaryMsg = `✨ AI 已為 ${phases.length} 個階段智慧生成共 ${newTasks.length} 項具體任務！`;
      }
    }

    return {
      isSufficient: false,
      reason: summaryMsg,
      newTasks
    };
  }

  /**
   * AI 自動依據專案目標與階段分區規劃具體任務（向下相容標準介面）
   * @param {Object} project 專案物件 (含 title, description, phases, members, tasks)
   * @param {string|null} targetPhaseId 特定階段ID（若為 null 則為所有階段規劃）
   * @returns {Array<Object>} 生成的任務物件陣列
   */
  static generateTasksForProject(project, targetPhaseId = null) {
    const evalResult = this.evaluateAndGenerateTasks(project, targetPhaseId);
    return evalResult.newTasks || [];
  }
}
