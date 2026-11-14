/**
 * ============================================================================
 * 模組名稱：本地儲存與持久化服務 (Storage Service)
 * 檔案路徑：js/storage.js
 * 核心職責：封裝 LocalStorage 專案資料 CRUD、真實使用者登入狀態持久化、
 *          活動專案存取、個人帳號名冊，以及教學示範專案產生器。
 * 
 * 區塊導航索引 (Block Navigation Index)：
 * 1. [Line 18-30]  STORAGE_KEYS 本地儲存鍵名定義 (專案、活動專案、登入者身分、帳號名冊)
 * 2. [Line 32-70]  專案資料讀取與儲存 (getProjects, saveProjects, getProjectById, saveProject)
 * 3. [Line 72-90]  專案刪除與活動專案 ID 存取 (deleteProject, getActiveProjectId, setActiveProjectId)
 * 4. [Line 92-160] 真實使用者登入與帳號名冊 (getCurrentUser, setCurrentUser, clearCurrentUser, getAllKnownUsers)
 * 5. [Line 162-185]使用者個人中心設定檔讀寫 (getUserProfile, saveUserProfile)
 * 6. [Line 187-420]generateDemoProject() 完整教學示範專案產生器 (含3位組員、3階段、4任務、幕後付出與 AI Log)
 * ============================================================================
 */

import { generateId, PASTEL_AVATAR_COLORS } from './types.js';

const STORAGE_KEYS = {
  PROJECTS: 'teamflow_v2_projects',
  ACTIVE_PROJECT_ID: 'teamflow_v2_active_proj',
  CURRENT_USER: 'teamflow_v2_current_user',
  REGISTERED_USERS: 'teamflow_v2_registered_users',
  ACTIVE_MEMBER_ID: 'teamflow_v2_active_member', // legacy fallback
  USER_PROFILE: 'teamflow_v2_user_profile'
};

export class StorageService {
  /**
   * Load all projects from local storage.
   * Default is empty [] (Clean state without fake templates).
   */
  static getProjects() {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.PROJECTS);
      return data ? JSON.parse(data) : [];
    } catch (e) {
      console.error('Failed to parse projects from localStorage', e);
      return [];
    }
  }

  static saveProjects(projects) {
    try {
      localStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify(projects));
      return true;
    } catch (e) {
      console.error('Failed to save projects to localStorage', e);
      return false;
    }
  }

  static getProjectById(projectId) {
    const projects = this.getProjects();
    return projects.find(p => p.id === projectId) || null;
  }

  static saveProject(project) {
    const projects = this.getProjects();
    const index = projects.findIndex(p => p.id === project.id);
    if (index >= 0) {
      projects[index] = project;
    } else {
      projects.unshift(project);
    }
    this.saveProjects(projects);
  }

  static deleteProject(projectId) {
    let projects = this.getProjects();
    projects = projects.filter(p => p.id !== projectId);
    this.saveProjects(projects);

    if (this.getActiveProjectId() === projectId) {
      this.setActiveProjectId(projects.length > 0 ? projects[0].id : null);
    }
  }

  static getActiveProjectId() {
    return localStorage.getItem(STORAGE_KEYS.ACTIVE_PROJECT_ID) || null;
  }

  static setActiveProjectId(id) {
    if (id) {
      localStorage.setItem(STORAGE_KEYS.ACTIVE_PROJECT_ID, id);
    } else {
      localStorage.removeItem(STORAGE_KEYS.ACTIVE_PROJECT_ID);
    }
  }

  static getActiveMemberId() {
    return localStorage.getItem(STORAGE_KEYS.ACTIVE_MEMBER_ID) || null;
  }

  static setActiveMemberId(id) {
    if (id) {
      localStorage.setItem(STORAGE_KEYS.ACTIVE_MEMBER_ID, id);
    } else {
      localStorage.removeItem(STORAGE_KEYS.ACTIVE_MEMBER_ID);
    }
  }

  // --- Real User Authentication & Accounts Storage ---
  static getCurrentUser() {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.CURRENT_USER);
      return data ? JSON.parse(data) : null;
    } catch (e) {
      console.error('Failed to parse current user from localStorage', e);
      return null;
    }
  }

  static setCurrentUser(user) {
    try {
      if (user) {
        localStorage.setItem(STORAGE_KEYS.CURRENT_USER, JSON.stringify(user));
        this.saveUser(user);
        this.setActiveMemberId(user.id);
      } else {
        localStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
        this.setActiveMemberId(null);
      }
      return true;
    } catch (e) {
      console.error('Failed to save current user to localStorage', e);
      return false;
    }
  }

  static clearCurrentUser() {
    localStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
    this.setActiveMemberId(null);
  }

  static getRegisteredUsers() {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.REGISTERED_USERS);
      return data ? JSON.parse(data) : [];
    } catch (e) {
      console.error('Failed to parse registered users from localStorage', e);
      return [];
    }
  }

  static saveUser(user) {
    if (!user || !user.name) return;
    const users = this.getRegisteredUsers();
    const idx = users.findIndex(u => (u.id && user.id && u.id === user.id) || u.name === user.name);
    if (idx >= 0) {
      users[idx] = { ...users[idx], ...user };
    } else {
      users.push(user);
    }
    try {
      localStorage.setItem(STORAGE_KEYS.REGISTERED_USERS, JSON.stringify(users));
    } catch (e) {
      console.error('Failed to save registered users to localStorage', e);
    }
  }

  static getAllKnownUsers() {
    const registered = this.getRegisteredUsers();
    const userMap = new Map();

    // 1. Registered users
    registered.forEach(u => {
      if (u && u.name) userMap.set(u.name, u);
    });

    // 2. Members from existing projects
    const projects = this.getProjects();
    projects.forEach(p => {
      (p.members || []).forEach(m => {
        if (!userMap.has(m.name)) {
          userMap.set(m.name, {
            id: m.id || generateId('mem'),
            name: m.name,
            role: m.role || '組員',
            avatarColor: m.avatarColor || PASTEL_AVATAR_COLORS[0],
            weeklyCapacityHours: m.weeklyCapacityHours || 15,
            skills: m.skills || [],
            learningGoals: m.learningGoals || []
          });
        }
      });
    });

    // 3. Fallback default members if empty
    if (userMap.size === 0) {
      const defaultUsers = [
        {
          id: 'mem_lin',
          name: '林宜靜',
          role: '組長兼 UI 設計',
          avatarColor: '#6B8F77',
          weeklyCapacityHours: 16,
          skills: [{ name: 'Figma 介面設計', level: 5 }, { name: '使用者調研', level: 4 }]
        },
        {
          id: 'mem_chang',
          name: '張皓宇',
          role: '前端核心開發',
          avatarColor: '#687E96',
          weeklyCapacityHours: 18,
          skills: [{ name: 'JavaScript / Vue', level: 4 }, { name: 'API 串接', level: 4 }]
        },
        {
          id: 'mem_chen',
          name: '陳柏翰',
          role: '後端與資料整理',
          avatarColor: '#8E7AA8',
          weeklyCapacityHours: 14,
          skills: [{ name: 'Node.js / Express', level: 4 }, { name: '資料庫設計', level: 3 }]
        }
      ];
      defaultUsers.forEach(u => userMap.set(u.name, u));
    }

    return Array.from(userMap.values());
  }

  static getUserProfile() {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.USER_PROFILE);
      if (data) return JSON.parse(data);
    } catch (e) {
      console.error('Failed to parse user profile', e);
    }
    // Default personal profile
    return {
      name: '我 (當前組員)',
      role: '專案成員',
      avatarColor: PASTEL_AVATAR_COLORS[0],
      weeklyCapacityHours: 15,
      skills: [
        { name: '介面設計', level: 4 },
        { name: '前端邏輯', level: 3 }
      ],
      workPreferences: ['視覺設計', '功能實作'],
      learningGoals: ['專案管理流程', '性能優化']
    };
  }

  static saveUserProfile(profile) {
    try {
      localStorage.setItem(STORAGE_KEYS.USER_PROFILE, JSON.stringify(profile));
      return true;
    } catch (e) {
      console.error('Failed to save user profile', e);
      return false;
    }
  }

  /**
   * Optional Demo Project Generator (Invoked ONLY if user chooses to load demo)
   */
  static generateDemoProject() {
    const projId = generateId('proj');
    const member1Id = generateId('mem');
    const member2Id = generateId('mem');
    const member3Id = generateId('mem');

    const phase1Id = generateId('phase');
    const phase2Id = generateId('phase');
    const phase3Id = generateId('phase');

    const today = new Date();
    const plusDays = (d) => {
      const target = new Date(today);
      target.setDate(target.getDate() + d);
      return target.toISOString().split('T')[0];
    };

    return {
      id: projId,
      title: '智慧校園生活服務 App 專題實作',
      description: '本專題旨在解決校園二手書交換與學餐排隊問題，打造高互動性、現代簡約體驗的行動應用平台。',
      status: 'active',
      startDate: plusDays(-7),
      dueDate: plusDays(21),
      requireReview: true,
      members: [
        {
          id: member1Id,
          name: '林宜靜',
          role: '組長兼 UI 設計',
          avatarColor: '#6B8F77',
          weeklyCapacityHours: 16,
          skills: [
            { name: 'Figma 介面設計', level: 5 },
            { name: '使用者調研', level: 4 },
            { name: '簡報製作', level: 4 }
          ],
          workPreferences: ['UI原型繪製', '專案進度管控'],
          learningGoals: ['前端切版實務', '資料庫基礎']
        },
        {
          id: member2Id,
          name: '張皓宇',
          role: '前端核心開發',
          avatarColor: '#687E96',
          weeklyCapacityHours: 18,
          skills: [
            { name: 'JavaScript / Vue', level: 4 },
            { name: 'CSS 視覺動畫', level: 3 },
            { name: 'API 串接', level: 4 }
          ],
          workPreferences: ['前端架構', '元件庫撰寫'],
          learningGoals: ['UI/UX 設計概念', '自動化測試']
        },
        {
          id: member3Id,
          name: '陳柏翰',
          role: '後端與資料整理',
          avatarColor: '#8E7AA8',
          weeklyCapacityHours: 14,
          skills: [
            { name: 'Node.js / Express', level: 4 },
            { name: '資料庫設計', level: 3 },
            { name: '技術文件撰寫', level: 4 }
          ],
          workPreferences: ['後端邏輯', 'API 規格文檔'],
          learningGoals: ['雲端部署架構', '前端基礎']
        }
      ],
      phases: [
        { id: phase1Id, projectId: projId, title: '第一階段：需求調研與架構規劃', order: 1 },
        { id: phase2Id, projectId: projId, title: '第二階段：UI 設計與原型製作', order: 2 },
        { id: phase3Id, projectId: projId, title: '第三階段：核心功能實作與整合', order: 3 }
      ],
      tasks: [
        {
          id: generateId('task'),
          projectId: projId,
          phaseId: phase1Id,
          title: '校園學生痛點問卷調查與深度訪談統計',
          description: '發放至少 100 份問卷並進行 5 位同學深度訪談，分析目前學餐排隊最大的困擾。',
          assigneeId: member1Id,
          collaboratorId: member3Id,
          status: 'done',
          priority: 'high',
          difficulty: 'medium',
          estimatedHours: 6,
          actualHours: 7,
          progress: 100,
          dueDate: plusDays(-2),
          requiredSkills: ['使用者調研', '技術文件撰寫'],
          checklist: [
            { id: generateId('chk'), text: '設計問卷題目與評估標準', done: true },
            { id: generateId('chk'), text: '在校園社團發布問卷', done: true },
            { id: generateId('chk'), text: '產出分析圖表總結', done: true }
          ],
          deliverables: [
            { id: generateId('del'), title: '訪談統計報告.pdf', url: 'https://docs.google.com/sample', date: plusDays(-2) }
          ],
          blocker: null,
          reviews: [
            { id: generateId('rev'), reviewerId: member2Id, result: 'approved', comment: '數據詳實，可以直接作為第二階段設計依據！', date: plusDays(-2) }
          ],
          comments: [],
          logs: []
        },
        {
          id: generateId('task'),
          projectId: projId,
          phaseId: phase2Id,
          title: '繪製 Figma 高保真 UI 介面與點擊互動原型',
          description: '完成首頁、二手書刊登、學餐菜單預覽共 12 個畫面的設計規範與響應式原型。',
          assigneeId: member1Id,
          collaboratorId: member2Id,
          status: 'review',
          priority: 'urgent',
          difficulty: 'hard',
          estimatedHours: 12,
          actualHours: 10,
          progress: 90,
          dueDate: plusDays(2),
          requiredSkills: ['Figma 介面設計', 'UI原型繪製'],
          checklist: [
            { id: generateId('chk'), text: '色彩規範與字型排版制定', done: true },
            { id: generateId('chk'), text: '主視覺與元件庫建立', done: true },
            { id: generateId('chk'), text: '動態點擊原型串接', done: false }
          ],
          deliverables: [
            { id: generateId('del'), title: 'Figma 設計檔案連結', url: 'https://figma.com/file/sample', date: plusDays(0) }
          ],
          blocker: null,
          reviews: [],
          comments: [
            { id: generateId('cmt'), memberId: member2Id, text: '色系很舒服！切版時再確認各元件尺寸。', date: plusDays(-1) }
          ],
          logs: []
        },
        {
          id: generateId('task'),
          projectId: projId,
          phaseId: phase3Id,
          title: '二手書刊登與搜尋篩選 API 串接',
          description: '實作關鍵字搜尋、類別篩選與分頁載入功能，並與後端 RESTful API 整合。',
          assigneeId: member2Id,
          collaboratorId: member3Id,
          status: 'inprogress',
          priority: 'high',
          difficulty: 'medium',
          estimatedHours: 8,
          actualHours: 4,
          progress: 50,
          dueDate: plusDays(5),
          requiredSkills: ['API 串接', 'JavaScript / Vue'],
          checklist: [
            { id: generateId('chk'), text: '介面表單綁定與驗證', done: true },
            { id: generateId('chk'), text: '篩選防抖 (Debounce) 處理', done: true },
            { id: generateId('chk'), text: '分頁滾動載入與空狀態展示', done: false }
          ],
          deliverables: [],
          blocker: null,
          reviews: [],
          comments: [],
          logs: []
        },
        {
          id: generateId('task'),
          projectId: projId,
          phaseId: phase3Id,
          title: '學餐即時排隊人流預測演算法與資料庫表結構設計',
          description: '設計每 10 分鐘排隊人數統計結構，由於缺乏實體感應器資料，目前演算法參數校正受阻。',
          assigneeId: member3Id,
          collaboratorId: member2Id,
          status: 'blocked',
          priority: 'urgent',
          difficulty: 'hard',
          estimatedHours: 10,
          actualHours: 6,
          progress: 40,
          dueDate: plusDays(1),
          requiredSkills: ['資料庫設計', 'Node.js / Express'],
          checklist: [
            { id: generateId('chk'), text: '資料庫 ER Diagram 建立', done: true },
            { id: generateId('chk'), text: '歷史排隊時段模擬資料產出', done: false }
          ],
          deliverables: [],
          blocker: {
            reason: '缺少校園學餐過去一學期的歷史收銀時段資料，預測模型常態分佈參數無法校正。',
            needHelpWith: '急需組長協助聯繫學務處或學餐廠商取得脫敏的排隊時段歷史樣本。',
            reportedAt: plusDays(-1),
            resolved: false
          },
          reviews: [],
          comments: [
            { id: generateId('cmt'), memberId: member1Id, text: '我今天下午會去學務處詢問資料申請流程！', date: plusDays(0) }
          ],
          logs: []
        }
      ],
      invisibleContributions: [
        {
          id: generateId('inv'),
          projectId: projId,
          memberId: member2Id,
          category: 'debug',
          description: '花了 3 小時遠端連線協助柏翰解決資料庫 Docker 容器端口衝突問題。',
          hours: 3,
          date: plusDays(-3)
        },
        {
          id: generateId('inv'),
          projectId: projId,
          memberId: member1Id,
          category: 'format',
          description: '協助全組期中進度簡報美化與統一色彩字型排版，調整投影片動態。',
          hours: 2.5,
          date: plusDays(-2)
        }
      ],
      aiRecommendationLogs: [
        {
          id: generateId('log'),
          taskId: 'task_demo_1',
          taskTitle: '繪製 Figma 高保真 UI 介面與點擊互動原型',
          suggestedAssignee: '林宜靜',
          suggestedCollaborator: '張皓宇',
          actualAssignee: '林宜靜',
          matchScore: 94,
          rationale: '林宜靜具備 Figma 5 星等級專長；張皓宇具備前端動畫基礎，可協同確認元件切版可行性。',
          gapWarning: '',
          overrideReason: '',
          timestamp: new Date().toISOString()
        }
      ],
      collaborationNotes: [
        {
          id: generateId('note'),
          memberId: member1Id,
          content: '目前整體進度符合預期，大家配合度非常高，卡關時也都很即時在群組求助！',
          sentiment: 'happy',
          date: plusDays(-1)
        }
      ]
    };
  }
}
