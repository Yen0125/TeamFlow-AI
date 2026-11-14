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
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { db, initSchema } = require('./server/db.js');

// Initialize Database Schema and Seeds
initSchema();

const PORT = 5173;
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml'
};

/**
 * Helper: Parse JSON Request Body
 */
function parseJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk.toString();
    });
    req.on('end', () => {
      if (!body) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(body));
      } catch (err) {
        reject(new Error('Invalid JSON format'));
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
 * Helper: Sanitize User (Never return password_hash!)
 */
function sanitizeUser(userRow) {
  if (!userRow) return null;
  return {
    id: userRow.id,
    name: userRow.name,
    email: userRow.email,
    role: userRow.role || '專案組員',
    avatarColor: userRow.avatar_color || '#6B8F77',
    weeklyCapacityHours: userRow.weekly_capacity_hours || 15,
    skills: JSON.parse(userRow.skills_json || '[]'),
    learningGoals: JSON.parse(userRow.learning_goals_json || '[]'),
    createdAt: userRow.created_at
  };
}

/**
 * Helper: Authenticate Request via Bearer Token
 */
function getAuthUser(req) {
  const authHeader = req.headers['authorization'];
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.substring(7).trim();
  const sessionRow = db.prepare('SELECT user_id, expires_at FROM sessions WHERE token = ?').get(token);
  if (!sessionRow) return null;

  if (new Date(sessionRow.expires_at) < new Date()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }

  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(sessionRow.user_id);
  return userRow ? sanitizeUser(userRow) : null;
}

/**
 * Helper: Check if user has access to a project
 */
function userHasProjectAccess(userId, projectId) {
  const memberRow = db.prepare('SELECT 1 FROM project_members WHERE project_id = ? AND user_id = ?').get(projectId, userId);
  return !!memberRow;
}

/**
 * Helper: Build full project object for frontend
 */
function getFullProject(projectId) {
  const projectRow = db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId);
  if (!projectRow) return null;

  // Members
  const memberRows = db.prepare(`
    SELECT u.id, u.name, u.email, pm.member_role as role, u.avatar_color, u.weekly_capacity_hours, u.skills_json, u.learning_goals_json
    FROM project_members pm
    JOIN users u ON pm.user_id = u.id
    WHERE pm.project_id = ?
    ORDER BY pm.joined_at ASC
  `).all(projectId);

  const members = memberRows.map(m => ({
    id: m.id,
    name: m.name,
    email: m.email,
    role: m.role || '專案組員',
    avatarColor: m.avatar_color || '#6B8F77',
    weeklyCapacityHours: m.weekly_capacity_hours || 15,
    skills: JSON.parse(m.skills_json || '[]'),
    learningGoals: JSON.parse(m.learning_goals_json || '[]')
  }));

  // Phases
  const phaseRows = db.prepare('SELECT * FROM phases WHERE project_id = ? ORDER BY phase_order ASC').all(projectId);
  const phases = phaseRows.map(p => ({
    id: p.id,
    projectId: p.project_id,
    title: p.title,
    order: p.phase_order
  }));

  // Tasks
  const taskRows = db.prepare('SELECT * FROM tasks WHERE project_id = ? ORDER BY created_at DESC').all(projectId);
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
    createdAt: t.created_at,
    updatedAt: t.updated_at
  }));

  // Invisible Contributions
  const invRows = db.prepare(`
    SELECT ic.*, u.name as member_name, t.title as task_title, t.difficulty as task_difficulty
    FROM invisible_contributions ic
    JOIN users u ON ic.user_id = u.id
    LEFT JOIN tasks t ON ic.task_id = t.id
    WHERE ic.project_id = ?
    ORDER BY ic.date DESC
  `).all(projectId);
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

  // Collaboration Notes
  const noteRows = db.prepare('SELECT * FROM collaboration_notes WHERE project_id = ? ORDER BY created_at DESC').all(projectId);
  const collaborationNotes = noteRows.map(n => ({
    id: n.id,
    projectId: n.project_id,
    author: n.author_name,
    content: n.content,
    createdAt: n.created_at
  }));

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
    members,
    phases,
    tasks,
    invisibleContributions,
    collaborationNotes
  };
}

/**
 * Main HTTP Server Request Handler
 */
const server = http.createServer(async (req, res) => {
  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost:5173'}`);
  const pathname = parsedUrl.pathname;
  const method = req.method.toUpperCase();

  // Handle CORS preflight
  if (method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS'
    });
    res.end();
    return;
  }

  // ==========================================================================
  // API ROUTE HANDLER
  // ==========================================================================
  if (pathname.startsWith('/api/')) {
    try {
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

        const cleanEmail = email.trim().toLowerCase();
        const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
        if (existing) {
          sendJson(res, 409, { success: false, error: '此 Email 已被註冊，請直接登入！' });
          return;
        }

        const userId = 'user_' + crypto.randomBytes(8).toString('hex');
        const passwordHash = bcrypt.hashSync(password, 10);
        const now = new Date().toISOString();

        db.prepare(`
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
        db.prepare('INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').run(
          token,
          userId,
          now,
          expiresAt
        );

        const newUser = sanitizeUser(db.prepare('SELECT * FROM users WHERE id = ?').get(userId));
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
        const userRow = db.prepare('SELECT * FROM users WHERE email = ?').get(cleanEmail);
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
        db.prepare('INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').run(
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
        const user = getAuthUser(req);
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
          db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
        }
        sendJson(res, 200, { success: true, message: '已成功登出！' });
        return;
      }

      // 5. Auth: Update User Profile
      if (pathname === '/api/auth/profile' && method === 'PUT') {
        const user = getAuthUser(req);
        if (!user) {
          sendJson(res, 401, { success: false, error: '未授權存取！' });
          return;
        }
        const body = await parseJsonBody(req);
        const { name, role, avatarColor, weeklyCapacityHours, skills, learningGoals } = body;

        db.prepare(`
          UPDATE users SET
            name = COALESCE(?, name),
            role = COALESCE(?, role),
            avatar_color = COALESCE(?, avatar_color),
            weekly_capacity_hours = COALESCE(?, weekly_capacity_hours),
            skills_json = COALESCE(?, skills_json),
            learning_goals_json = COALESCE(?, learning_goals_json)
          WHERE id = ?
        `).run(
          name ? name.trim() : null,
          role ? role.trim() : null,
          avatarColor || null,
          weeklyCapacityHours ? Number(weeklyCapacityHours) : null,
          skills ? JSON.stringify(skills) : null,
          learningGoals ? JSON.stringify(learningGoals) : null,
          user.id
        );

        const updatedUser = sanitizeUser(db.prepare('SELECT * FROM users WHERE id = ?').get(user.id));
        sendJson(res, 200, { success: true, user: updatedUser });
        return;
      }

      // Check Authentication for all other API endpoints
      const authUser = getAuthUser(req);
      if (!authUser) {
        sendJson(res, 401, { success: false, error: '未登入或憑證已過期，請重新登入！' });
        return;
      }

      // 6. Projects: List (Only projects current user belongs to)
      if (pathname === '/api/projects' && method === 'GET') {
        const projectRows = db.prepare(`
          SELECT p.id FROM projects p
          JOIN project_members pm ON p.id = pm.project_id
          WHERE pm.user_id = ?
          ORDER BY p.created_at DESC
        `).all(authUser.id);

        const projects = projectRows.map(r => getFullProject(r.id)).filter(Boolean);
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

        const projId = 'proj_' + crypto.randomBytes(8).toString('hex');
        const inviteCode = 'TF-' + crypto.randomBytes(4).toString('hex').toUpperCase();
        const now = new Date().toISOString();

        db.prepare(`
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
        db.prepare(`
          INSERT INTO project_members (project_id, user_id, member_role, joined_at)
          VALUES (?, ?, ?, ?)
        `).run(projId, authUser.id, authUser.role || '專案負責人', now);

        // Insert phases
        const phaseList = Array.isArray(phases) && phases.length > 0 ? phases : [
          { title: '第一階段：規劃與設計', order: 1 },
          { title: '第二階段：實作與整合', order: 2 }
        ];

        const insertPhaseStmt = db.prepare('INSERT INTO phases (id, project_id, title, phase_order) VALUES (?, ?, ?, ?)');
        phaseList.forEach((p, idx) => {
          insertPhaseStmt.run(
            'phase_' + crypto.randomBytes(6).toString('hex'),
            projId,
            typeof p === 'string' ? p : p.title,
            p.order || idx + 1
          );
        });

        const createdProject = getFullProject(projId);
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
          projectRow = db.prepare('SELECT id, title FROM projects WHERE id = ? OR invite_code = ? COLLATE NOCASE').get(base64DecodedId, base64DecodedId);
        }

        // Strategy 2: Direct match by id or invite_code (case-insensitive)
        if (!projectRow) {
          projectRow = db.prepare('SELECT id, title FROM projects WHERE id = ? OR invite_code = ? COLLATE NOCASE').get(code, code);
        }

        // Strategy 3: Match with or without 'TF-' prefix or 'proj_' prefix
        if (!projectRow) {
          const stripped = code.replace(/^TF-/i, '').trim();
          projectRow = db.prepare(`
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
            const allProjects = db.prepare('SELECT id, title, invite_code FROM projects').all();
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

        const alreadyIn = db.prepare('SELECT 1 FROM project_members WHERE project_id = ? AND user_id = ?').get(projectRow.id, authUser.id);
        if (!alreadyIn) {
          db.prepare('INSERT INTO project_members (project_id, user_id, member_role, joined_at) VALUES (?, ?, ?, ?)').run(
            projectRow.id,
            authUser.id,
            authUser.role || '專案組員',
            new Date().toISOString()
          );
        }

        const fullProject = getFullProject(projectRow.id);
        sendJson(res, 200, { success: true, project: fullProject, message: `已成功加入專案「${projectRow.title}」！` });
        return;
      }

      // Dynamic Project routes /api/projects/:id
      const projectMatch = pathname.match(/^\/api\/projects\/([^/]+)$/);
      if (projectMatch) {
        const projId = projectMatch[1];

        // Permission check
        if (!userHasProjectAccess(authUser.id, projId)) {
          sendJson(res, 403, { success: false, error: '您尚未加入此專案，無權限存取！' });
          return;
        }

        if (method === 'GET') {
          const project = getFullProject(projId);
          if (!project) {
            sendJson(res, 404, { success: false, error: '專案不存在' });
            return;
          }
          sendJson(res, 200, { success: true, project });
          return;
        }

        if (method === 'PUT') {
          const body = await parseJsonBody(req);
          db.prepare(`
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

          sendJson(res, 200, { success: true, project: getFullProject(projId) });
          return;
        }

        if (method === 'DELETE') {
          db.prepare('DELETE FROM projects WHERE id = ?').run(projId);
          sendJson(res, 200, { success: true, message: '專案已成功刪除！' });
          return;
        }
      }

      // 8.5 Tasks: Batch Create /api/projects/:id/tasks/batch
      const batchTasksMatch = pathname.match(/^\/api\/projects\/([^/]+)\/tasks\/batch$/);
      if (batchTasksMatch && method === 'POST') {
        const projId = batchTasksMatch[1];
        if (!userHasProjectAccess(authUser.id, projId)) {
          sendJson(res, 403, { success: false, error: '無權限操作此專案任務！' });
          return;
        }

        const body = await parseJsonBody(req);
        const { tasks } = body;
        if (!Array.isArray(tasks) || tasks.length === 0) {
          sendJson(res, 400, { success: false, error: '任務清單不能為空！' });
          return;
        }

        const insertStmt = db.prepare(`
          INSERT INTO tasks (
            id, project_id, phase_id, title, description, status, priority, difficulty,
            estimated_hours, actual_hours, progress, due_date, assignee_id, collaborator_id,
            required_skills_json, checklist_json, blocker_json, reviews_json, comments_json, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        const createdTasks = [];
        db.exec('BEGIN');
        try {
          for (const t of tasks) {
            const taskId = 'task_' + crypto.randomBytes(8).toString('hex');
            const now = new Date().toISOString();
            insertStmt.run(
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
            );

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
          db.exec('COMMIT');
        } catch (dbErr) {
          db.exec('ROLLBACK');
          throw dbErr;
        }
        sendJson(res, 201, { success: true, tasks: createdTasks });
        return;
      }

      // 9. Tasks: Create /api/projects/:id/tasks
      const projectTasksMatch = pathname.match(/^\/api\/projects\/([^/]+)\/tasks$/);
      if (projectTasksMatch && method === 'POST') {
        const projId = projectTasksMatch[1];
        if (!userHasProjectAccess(authUser.id, projId)) {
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

        db.prepare(`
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
            createdAt: now,
            updatedAt: now
          }
        });
        return;
      }

      // 10. Tasks: Update /api/tasks/:id
      const taskMatch = pathname.match(/^\/api\/tasks\/([^/]+)$/);
      if (taskMatch) {
        const taskId = taskMatch[1];
        const taskRow = db.prepare('SELECT project_id FROM tasks WHERE id = ?').get(taskId);
        if (!taskRow) {
          sendJson(res, 404, { success: false, error: '找不到該任務！' });
          return;
        }

        if (!userHasProjectAccess(authUser.id, taskRow.project_id)) {
          sendJson(res, 403, { success: false, error: '無權限操作此任務！' });
          return;
        }

        if (method === 'PUT') {
          const body = await parseJsonBody(req);
          const now = new Date().toISOString();

          db.prepare(`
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
            now,
            taskId
          );

          sendJson(res, 200, { success: true, message: '任務更新成功！' });
          return;
        }

        if (method === 'DELETE') {
          db.prepare('DELETE FROM tasks WHERE id = ?').run(taskId);
          sendJson(res, 200, { success: true, message: '任務已刪除！' });
          return;
        }
      }

      // 11. Phases: Save & Delete
      const projectPhasesMatch = pathname.match(/^\/api\/projects\/([^/]+)\/phases$/);
      if (projectPhasesMatch && method === 'POST') {
        const projId = projectPhasesMatch[1];
        if (!userHasProjectAccess(authUser.id, projId)) {
          sendJson(res, 403, { success: false, error: '無權限操作此專案階段！' });
          return;
        }

        const body = await parseJsonBody(req);

        // Support batch creation
        if (Array.isArray(body.phases)) {
          const insertStmt = db.prepare(`
            INSERT INTO phases (id, project_id, title, phase_order)
            VALUES (?, ?, ?, ?)
          `);
          const createdPhases = [];
          db.exec('BEGIN');
          try {
            body.phases.forEach((p, idx) => {
              const pTitle = typeof p === 'string' ? p : p.title;
              if (pTitle && pTitle.trim()) {
                const pid = (typeof p === 'object' && p.id) ? p.id : 'phase_' + crypto.randomBytes(6).toString('hex');
                const pOrder = (typeof p === 'object' && p.order !== undefined) ? Number(p.order) : (idx + 1);
                insertStmt.run(pid, projId, pTitle.trim(), pOrder);
                createdPhases.push({ id: pid, projectId: projId, title: pTitle.trim(), order: pOrder });
              }
            });
            db.exec('COMMIT');
            sendJson(res, 200, { success: true, phases: createdPhases });
            return;
          } catch (e) {
            db.exec('ROLLBACK');
            sendJson(res, 500, { success: false, error: e.message });
            return;
          }
        }

        const { id, title, order } = body;
        if (!title || !title.trim()) {
          sendJson(res, 400, { success: false, error: '階段名稱為必填！' });
          return;
        }

        const phaseId = id || 'phase_' + crypto.randomBytes(6).toString('hex');
        db.prepare(`
          INSERT INTO phases (id, project_id, title, phase_order)
          VALUES (?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            title = excluded.title,
            phase_order = excluded.phase_order
        `).run(phaseId, projId, title.trim(), Number(order) || 1);

        sendJson(res, 200, { success: true, phase: { id: phaseId, projectId: projId, title, order } });
        return;
      }

      const phaseDeleteMatch = pathname.match(/^\/api\/phases\/([^/]+)$/);
      if (phaseDeleteMatch && method === 'DELETE') {
        const phaseId = phaseDeleteMatch[1];
        const phaseRow = db.prepare('SELECT project_id FROM phases WHERE id = ?').get(phaseId);
        if (!phaseRow) {
          sendJson(res, 200, { success: true, message: '階段已刪除或不存在！' });
          return;
        }

        if (!userHasProjectAccess(authUser.id, phaseRow.project_id)) {
          sendJson(res, 403, { success: false, error: '無權限操作此專案階段！' });
          return;
        }

        // Cascade delete all tasks in this phase, then delete the phase
        db.prepare('DELETE FROM tasks WHERE phase_id = ?').run(phaseId);
        db.prepare('DELETE FROM phases WHERE id = ?').run(phaseId);
        sendJson(res, 200, { success: true, message: '階段分區及所屬任務已成功刪除！' });
        return;
      }

      // 12. Invisible Contributions: Add
      const invisibleMatch = pathname.match(/^\/api\/projects\/([^/]+)\/invisible$/);
      if (invisibleMatch && method === 'POST') {
        const projId = invisibleMatch[1];
        if (!userHasProjectAccess(authUser.id, projId)) {
          sendJson(res, 403, { success: false, error: '無權限操作！' });
          return;
        }
        const body = await parseJsonBody(req);
        const { memberId, taskId, hours, category, description, date } = body;
        const invId = 'inv_' + crypto.randomBytes(6).toString('hex');

        db.prepare(`
          INSERT INTO invisible_contributions (id, project_id, user_id, task_id, hours, category, description, date)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          invId,
          projId,
          memberId || authUser.id,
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
        if (!userHasProjectAccess(authUser.id, projId)) {
          sendJson(res, 403, { success: false, error: '無權限操作！' });
          return;
        }
        const body = await parseJsonBody(req);
        const { content } = body;
        const noteId = 'note_' + crypto.randomBytes(6).toString('hex');
        const now = new Date().toISOString();

        db.prepare(`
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

      // 404 for Unknown API
      sendJson(res, 404, { success: false, error: `API endpoint ${method} ${pathname} not found` });
      return;
    } catch (err) {
      console.error('[API Error]', err);
      sendJson(res, 500, { success: false, error: '內部伺服器錯誤: ' + err.message });
      return;
    }
  }

  // ==========================================================================
  // STATIC FILE SERVER
  // ==========================================================================
  let reqPath = pathname;
  if (reqPath === '/') reqPath = '/index.html';

  const filePath = path.join(__dirname, reqPath);
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';

  fs.readFile(filePath, (err, content) => {
    if (err) {
      if (err.code === 'ENOENT') {
        // Fallback to index.html for SPA client-side routes
        fs.readFile(path.join(__dirname, 'index.html'), (spaErr, spaContent) => {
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
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[TeamFlow Server] Running with SQLite Database:`);
  console.log(`  - Local:   http://localhost:${PORT}/`);
  console.log(`  - Network: http://192.168.1.105:${PORT}/`);
});
