/**
 * ============================================================================
 * 模組名稱：後端 SQLite 資料庫引擎與 Schema 管理器 (Database Engine)
 * 檔案路徑：server/db.js
 * 核心職責：使用 Node.js 原生 DatabaseSync (node:sqlite) 建立本地關聯式資料庫，
 *          管理 Users (bcrypt 加密)、Projects、Tasks、Phases、ProjectMembers、
 *          Sessions、InvisibleContributions 與 CollaborationNotes 資料表與種子資料。
 * 
 * 區塊導航索引 (Block Navigation Index)：
 * 1. [Line 20-35]  資料庫檔案路徑與 DatabaseSync 連線實例建立
 * 2. [Line 37-120] initSchema() 關聯資料表建立 (users, sessions, projects, tasks 等)
 * 3. [Line 122-260]seedInitialData() 教學示範專案與 bcrypt 加密測試帳號初始化
 * 4. [Line 262-350]User & Session CRUD 查詢輔助函式
 * 5. [Line 352-450]Project & Member CRUD 查詢輔助函式 (含權限隔離比對)
 * 6. [Line 452-560]Task CRUD 查詢輔助函式 (6 欄狀態、工時、指派組員)
 * ============================================================================
 */

const { DatabaseSync } = require('node:sqlite');
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');

const DATA_DIR = path.join(__dirname, '..', 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'teamflow.db');
const db = new DatabaseSync(DB_PATH);

// Enable foreign keys, WAL journal mode, and busy timeout
db.exec('PRAGMA foreign_keys = ON;');
try {
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA busy_timeout = 5000;');
} catch (e) {
  console.warn('[SQLite PRAGMA Warning]', e.message);
}

/**
 * Initialize Database Tables
 */
function initSchema() {
  db.exec(`
    -- 1. Users Table (密碼使用 bcrypt 雜湊加密)
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT,
      avatar_color TEXT,
      weekly_capacity_hours REAL DEFAULT 15,
      skills_json TEXT DEFAULT '[]',
      learning_goals_json TEXT DEFAULT '[]',
      created_at TEXT NOT NULL
    );

    -- 2. Sessions Table (使用者工作階段 Token)
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );

    -- 3. Projects Table (專案基本資料)
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      invite_code TEXT UNIQUE,
      title TEXT NOT NULL,
      description TEXT,
      status TEXT DEFAULT 'active',
      start_date TEXT,
      due_date TEXT,
      require_review INTEGER DEFAULT 1,
      created_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL
    );

    -- 4. Project Members Table (多對多參與成員關聯與權限隔離)
    CREATE TABLE IF NOT EXISTS project_members (
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      member_role TEXT,
      joined_at TEXT NOT NULL,
      PRIMARY KEY (project_id, user_id)
    );

    -- 5. Phases Table (專案階段分區)
    CREATE TABLE IF NOT EXISTS phases (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      goal TEXT,
      phase_order INTEGER DEFAULT 1
    );

    -- 6. Tasks Table (任務與看板項目)
    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      phase_id TEXT,
      title TEXT NOT NULL,
      description TEXT,
      status TEXT DEFAULT 'backlog', -- backlog, todo, inprogress, review, done, blocked
      priority TEXT DEFAULT 'medium', -- low, medium, high, urgent
      difficulty TEXT DEFAULT 'medium', -- easy, medium, hard
      estimated_hours REAL DEFAULT 2,
      actual_hours REAL DEFAULT 0,
      progress INTEGER DEFAULT 0,
      due_date TEXT,
      assignee_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      collaborator_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      required_skills_json TEXT DEFAULT '[]',
      checklist_json TEXT DEFAULT '[]',
      blocker_json TEXT DEFAULT 'null',
      reviews_json TEXT DEFAULT '[]',
      comments_json TEXT DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    -- 7. Invisible Contributions Table (幕後付出)
    CREATE TABLE IF NOT EXISTS invisible_contributions (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      task_id TEXT,
      hours REAL NOT NULL,
      category TEXT NOT NULL,
      description TEXT,
      date TEXT NOT NULL
    );

    -- 8. Collaboration Notes Table (協同留言)
    CREATE TABLE IF NOT EXISTS collaboration_notes (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      author_name TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    -- 9. AI History Logs Table (AI 智慧分工建議與動態生成歷程 Log)
    CREATE TABLE IF NOT EXISTS ai_logs (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      action_type TEXT NOT NULL,
      title TEXT NOT NULL,
      summary TEXT NOT NULL,
      details_json TEXT DEFAULT '{}',
      created_at TEXT NOT NULL
    );
  `);

  // Migration: Ensure invite_code column exists in projects table
  try {
    db.exec('ALTER TABLE projects ADD COLUMN invite_code TEXT;');
  } catch (e) {
    // Column already exists or table was just created with it
  }

  // Migration: Ensure task_id column exists in invisible_contributions table
  try {
    db.exec('ALTER TABLE invisible_contributions ADD COLUMN task_id TEXT;');
  } catch (e) {
    // Column already exists
  }

  // Migration: Ensure goal column exists in phases table
  try {
    db.exec('ALTER TABLE phases ADD COLUMN goal TEXT;');
  } catch (e) {
    // Column already exists
  }

  // Migration: Ensure avatar column exists in users table (需求 11)
  try {
    db.exec('ALTER TABLE users ADD COLUMN avatar TEXT;');
  } catch (e) {
    // Column already exists
  }

  // Migration: Ensure project-specific member customization columns exist in project_members (需求 4 & 5)
  try {
    db.exec('ALTER TABLE project_members ADD COLUMN weekly_capacity_hours REAL;');
  } catch (e) {
    // Column already exists
  }
  try {
    db.exec('ALTER TABLE project_members ADD COLUMN skills_json TEXT;');
  } catch (e) {
    // Column already exists
  }
  try {
    db.exec('ALTER TABLE project_members ADD COLUMN learning_goals_json TEXT;');
  } catch (e) {
    // Column already exists
  }

  // Migration: Ensure activities_json and comments_json exist in tasks table
  try {
    db.exec("ALTER TABLE tasks ADD COLUMN activities_json TEXT DEFAULT '[]';");
  } catch (e) {
    // Column already exists
  }
  try {
    db.exec("ALTER TABLE tasks ADD COLUMN comments_json TEXT DEFAULT '[]';");
  } catch (e) {
    // Column already exists
  }

  // 10. Notifications Table (支援需求 2: @提及與通知中心)
  db.exec(`
    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      project_id TEXT,
      task_id TEXT,
      sender_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      sender_name TEXT,
      sender_avatar TEXT,
      sender_color TEXT,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      is_read INTEGER DEFAULT 0,
      created_at TEXT NOT NULL
    );
  `);

  // Backfill any projects that don't have an invite_code yet
  try {
    const projsWithoutCode = db.prepare("SELECT id FROM projects WHERE invite_code IS NULL OR invite_code = ''").all();
    const updateStmt = db.prepare('UPDATE projects SET invite_code = ? WHERE id = ?');
    for (const p of projsWithoutCode) {
      let code;
      if (p.id === 'proj_campus_demo') {
        code = 'TF-CAMPUS';
      } else {
        const rawPart = p.id.replace(/^proj_/, '').substring(0, 8).toUpperCase();
        code = 'TF-' + rawPart;
      }
      updateStmt.run(code, p.id);
    }
  } catch (e) {
    console.warn('[Database] Failed to backfill invite_code', e);
  }

  // Upgrade demo accounts with known breached password 'password123' to secure password
  try {
    const demoEmails = ['lin@teamflow.app', 'chang@teamflow.app', 'chen@teamflow.app'];
    const newSecureHash = bcrypt.hashSync('TeamFlow@2026', 10);
    for (const email of demoEmails) {
      const u = db.prepare('SELECT id, password_hash FROM users WHERE email = ?').get(email);
      if (u && bcrypt.compareSync('password123', u.password_hash)) {
        db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(newSecureHash, u.id);
      }
    }
  } catch (e) {
    console.warn('[Database] Failed to upgrade demo passwords', e);
  }

  seedInitialData();
}

/**
 * Seed initial users and demo project if users table is empty
 */
function seedInitialData() {
  const countRow = db.prepare('SELECT COUNT(*) as count FROM users').get();
  if (countRow.count > 0) return;

  console.log('[Database] Seeding initial users and demo project with bcrypt password hashes...');

  const defaultPassword = 'TeamFlow@2026';
  const passwordHash = bcrypt.hashSync(defaultPassword, 10);
  const now = new Date().toISOString();

  const userLinId = 'user_lin_001';
  const userChangId = 'user_chang_002';
  const userChenId = 'user_chen_003';

  const insertUser = db.prepare(`
    INSERT INTO users (id, name, email, password_hash, role, avatar_color, weekly_capacity_hours, skills_json, learning_goals_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertUser.run(
    userLinId,
    '林宜靜',
    'lin@teamflow.app',
    passwordHash,
    '組長兼 UI 設計',
    '#6B8F77',
    16,
    JSON.stringify([
      { name: 'Figma 介面設計', level: 5 },
      { name: '使用者調研', level: 4 },
      { name: '簡報製作', level: 4 }
    ]),
    JSON.stringify(['前端切版實務', '資料庫基礎']),
    now
  );

  insertUser.run(
    userChangId,
    '張皓宇',
    'chang@teamflow.app',
    passwordHash,
    '前端核心開發',
    '#687E96',
    18,
    JSON.stringify([
      { name: 'JavaScript / Vue', level: 4 },
      { name: 'CSS 視覺動畫', level: 3 },
      { name: 'API 串接', level: 4 }
    ]),
    JSON.stringify(['UI/UX 設計概念', '自動化測試']),
    now
  );

  insertUser.run(
    userChenId,
    '陳柏翰',
    'chen@teamflow.app',
    passwordHash,
    '後端與資料整理',
    '#8E7AA8',
    14,
    JSON.stringify([
      { name: 'Node.js / Express', level: 4 },
      { name: '資料庫設計', level: 3 },
      { name: '技術文件撰寫', level: 4 }
    ]),
    JSON.stringify(['雲端部署架構', '前端基礎']),
    now
  );

  // Insert Demo Project
  const projId = 'proj_campus_demo';
  const plusDays = (d) => {
    const target = new Date();
    target.setDate(target.getDate() + d);
    return target.toISOString().split('T')[0];
  };

  db.prepare(`
    INSERT INTO projects (id, invite_code, title, description, status, start_date, due_date, require_review, created_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    projId,
    'TF-CAMPUS',
    '智慧校園生活服務 App 專題實作',
    '本專題旨在解決校園二手書交換與學餐排隊問題，打造高互動性、現代簡約體驗的行動應用平台。',
    'active',
    plusDays(-7),
    plusDays(21),
    1,
    userLinId,
    now
  );

  // Add all 3 users as project members
  const insertMember = db.prepare(`
    INSERT INTO project_members (project_id, user_id, member_role, joined_at)
    VALUES (?, ?, ?, ?)
  `);
  insertMember.run(projId, userLinId, '組長兼 UI 設計', now);
  insertMember.run(projId, userChangId, '前端核心開發', now);
  insertMember.run(projId, userChenId, '後端與資料整理', now);

  // Insert Phases
  const phase1Id = 'phase_1_req';
  const phase2Id = 'phase_2_ui';
  const phase3Id = 'phase_3_dev';
  const insertPhase = db.prepare(`
    INSERT INTO phases (id, project_id, title, phase_order)
    VALUES (?, ?, ?, ?)
  `);
  insertPhase.run(phase1Id, projId, '第一階段：需求調研與架構規劃', 1);
  insertPhase.run(phase2Id, projId, '第二階段：UI 設計與原型製作', 2);
  insertPhase.run(phase3Id, projId, '第三階段：核心功能實作與整合', 3);

  // Insert Tasks
  const insertTask = db.prepare(`
    INSERT INTO tasks (
      id, project_id, phase_id, title, description, status, priority, difficulty,
      estimated_hours, actual_hours, progress, due_date, assignee_id, collaborator_id,
      required_skills_json, checklist_json, blocker_json, reviews_json, comments_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertTask.run(
    'task_001',
    projId,
    phase1Id,
    '校園二手書使用者痛點問卷調查與深度訪談',
    '針對大一到大四學生發放 150 份問卷，並進行 5 位深度訪談，分析二手書交易核心痛點。',
    'done',
    'high',
    'medium',
    8,
    8.5,
    100,
    plusDays(-2),
    userLinId,
    userChangId,
    JSON.stringify(['使用者調研', '數據整理']),
    JSON.stringify([
      { id: 'chk_1', text: '設計問卷題目並審閱', completed: true },
      { id: 'chk_2', text: '發放問卷達到 100 份有效樣本', completed: true },
      { id: 'chk_3', text: '產出洞察分析圖表報告', completed: true }
    ]),
    'null',
    JSON.stringify([{ id: 'rev_1', reviewerId: userChangId, result: 'approved', comment: '調研完整且數據具說服力', date: now }]),
    JSON.stringify([{ id: 'cmt_1', author: '林宜靜', text: '已收到 162 份問卷回饋，準備彙整報告！', date: now }]),
    now,
    now
  );

  insertTask.run(
    'task_002',
    projId,
    phase2Id,
    '繪製 Figma 高保真 UI 介面與點擊互動原型',
    '完成二手書搜尋、刊登、學餐即時排隊燈號等核心畫面之高保真設計規範與可點擊原型。',
    'inprogress',
    'urgent',
    'hard',
    12,
    7,
    65,
    plusDays(5),
    userLinId,
    userChangId,
    JSON.stringify(['Figma 介面設計', '視覺美學']),
    JSON.stringify([
      { id: 'chk_4', text: '確立 Pastel Minimalist 配色規範', completed: true },
      { id: 'chk_5', text: '二手書交易核心主頁與列表頁', completed: true },
      { id: 'chk_6', text: '學餐排隊取號即時看板介面', completed: false }
    ]),
    'null',
    '[]',
    JSON.stringify([{ id: 'cmt_2', author: '張皓宇', text: '鼠尾草綠的色彩對比很舒適，按鈕元件已在前端準備好容器！', date: now }]),
    now,
    now
  );

  insertTask.run(
    'task_003',
    projId,
    phase3Id,
    '二手書刊登與搜尋篩選 API 串接',
    '完成書籍刊登、類別過濾、關鍵字模糊搜尋及圖片上傳的前後端 API 整合。',
    'todo',
    'high',
    'hard',
    8,
    0,
    0,
    plusDays(9),
    userChangId,
    userChenId,
    JSON.stringify(['JavaScript', 'API 串接']),
    JSON.stringify([
      { id: 'chk_7', text: '定義 API Request / Response 規格', completed: false },
      { id: 'chk_8', text: '前端表單驗證與圖片預覽', completed: false }
    ]),
    'null',
    '[]',
    '[]',
    now,
    now
  );

  insertTask.run(
    'task_004',
    projId,
    phase3Id,
    '學餐人流即時預估演算法設計',
    '利用歷史用餐時段數據與即時排隊通報，預估等候時間。目前缺乏足夠的店家歷史交易數據。',
    'blocked',
    'urgent',
    'hard',
    10,
    3,
    30,
    plusDays(3),
    userChenId,
    null,
    JSON.stringify(['資料庫設計', '演算法']),
    JSON.stringify([
      { id: 'chk_9', text: '收集學餐店家菜單與出餐平均時間', completed: true },
      { id: 'chk_10', text: '建構等候時間線性回歸模型', completed: false }
    ]),
    JSON.stringify({
      text: '缺少校園學餐過去一個月的尖峰出餐時間數據，需請組長協助向學務處或店家調閱歷史報表。',
      reportedAt: now,
      resolved: false
    }),
    '[]',
    '[]',
    now,
    now
  );

  // Insert an invisible contribution
  db.prepare(`
    INSERT INTO invisible_contributions (id, project_id, user_id, hours, category, description, date)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    'inv_001',
    projId,
    userChangId,
    2.5,
    '除錯與疑難排解',
    '協助排解二手書圖片跨域上傳與 CSS Grid 響應式捲軸跑版問題',
    plusDays(-1)
  );

  console.log('[Database] Seed completed successfully!');
}

module.exports = {
  db,
  initSchema
};
