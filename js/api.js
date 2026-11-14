/**
 * ============================================================================
 * 模組名稱：前端 API 通訊客戶端服務 (API Client Service)
 * 檔案路徑：js/api.js
 * 核心職責：封裝前後端分離之 HTTP RESTful API 呼叫，集中管理 Bearer Token 授權、
 *          使用者 bcrypt 認證、專案與任務資料庫 CRUD、階段分區及協同付出通訊。
 * 
 * 區塊導航索引 (Block Navigation Index)：
 * 1. [Line 20-40]  常數定義、Token 本地讀寫 (getToken, setToken, clearToken)
 * 2. [Line 42-80]  request() 核心 Fetch 封裝與 401 攔截跳轉
 * 3. [Line 82-140] Auth API (login, register, getMe, logout, updateProfile)
 * 4. [Line 142-210]Projects API (getProjects, createProject, getProject, updateProject, deleteProject, joinProject)
 * 5. [Line 212-250]Tasks API (createTask, updateTask, deleteTask)
 * 6. [Line 252-290]Phases, Invisible & Notes API (savePhase, deletePhase, saveInvisible, saveNote)
 * ============================================================================
 */

const TOKEN_KEY = 'teamflow_v2_auth_token';

export class Api {
  static getToken() {
    return localStorage.getItem(TOKEN_KEY) || null;
  }

  static setToken(token) {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  }

  static clearToken() {
    localStorage.removeItem(TOKEN_KEY);
  }

  /**
   * Centralized HTTP Request Wrapper
   */
  static async request(endpoint, options = {}) {
    const headers = {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    };

    const token = this.getToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    try {
      const response = await fetch(endpoint, {
        ...options,
        headers
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        // If 401 Unauthorized, notify auth expired
        if (response.status === 401) {
          this.clearToken();
          window.dispatchEvent(new CustomEvent('teamflow:unauthorized'));
        }
        const errorMsg = data.error || `HTTP ${response.status}: 操作失敗`;
        throw new Error(errorMsg);
      }

      return data;
    } catch (err) {
      console.error(`[API Error] ${options.method || 'GET'} ${endpoint}:`, err);
      throw err;
    }
  }

  // --- Auth APIs ---
  static async login(email, password) {
    const data = await this.request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
    if (data.token) {
      this.setToken(data.token);
    }
    return data;
  }

  static async register(userData) {
    const data = await this.request('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(userData)
    });
    if (data.token) {
      this.setToken(data.token);
    }
    return data;
  }

  static async getMe() {
    return await this.request('/api/auth/me');
  }

  static async logout() {
    try {
      await this.request('/api/auth/logout', { method: 'POST' });
    } finally {
      this.clearToken();
    }
  }

  static async updateProfile(profileData) {
    return await this.request('/api/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(profileData)
    });
  }

  // --- Projects APIs ---
  static async getProjects() {
    const data = await this.request('/api/projects');
    return data.projects || [];
  }

  static async createProject(projectData) {
    const data = await this.request('/api/projects', {
      method: 'POST',
      body: JSON.stringify(projectData)
    });
    return data.project;
  }

  static async getProject(projectId) {
    const data = await this.request(`/api/projects/${projectId}`);
    return data.project;
  }

  static async updateProject(projectId, updateData) {
    const data = await this.request(`/api/projects/${projectId}`, {
      method: 'PUT',
      body: JSON.stringify(updateData)
    });
    return data.project;
  }

  static async deleteProject(projectId) {
    return await this.request(`/api/projects/${projectId}`, {
      method: 'DELETE'
    });
  }

  static async joinProject(inviteCode) {
    const data = await this.request('/api/projects/join', {
      method: 'POST',
      body: JSON.stringify({ inviteCode })
    });
    return data.project;
  }

  // --- Tasks APIs ---
  static async createTask(projectId, taskData) {
    const data = await this.request(`/api/projects/${projectId}/tasks`, {
      method: 'POST',
      body: JSON.stringify(taskData)
    });
    return data.task;
  }

  static async createTasksBatch(projectId, tasks) {
    const data = await this.request(`/api/projects/${projectId}/tasks/batch`, {
      method: 'POST',
      body: JSON.stringify({ tasks })
    });
    return data.tasks;
  }

  static async updateTask(taskId, taskData) {
    return await this.request(`/api/tasks/${taskId}`, {
      method: 'PUT',
      body: JSON.stringify(taskData)
    });
  }

  static async deleteTask(taskId) {
    return await this.request(`/api/tasks/${taskId}`, {
      method: 'DELETE'
    });
  }

  // --- Phases APIs ---
  static async savePhase(projectId, phaseData) {
    return await this.request(`/api/projects/${projectId}/phases`, {
      method: 'POST',
      body: JSON.stringify(phaseData)
    });
  }

  static async savePhasesBatch(projectId, phases) {
    return await this.request(`/api/projects/${projectId}/phases`, {
      method: 'POST',
      body: JSON.stringify({ phases })
    });
  }

  static async deletePhase(phaseId) {
    return await this.request(`/api/phases/${phaseId}`, {
      method: 'DELETE'
    });
  }

  // --- Invisible Contributions & Notes APIs ---
  static async saveInvisibleContribution(projectId, contributionData) {
    return await this.request(`/api/projects/${projectId}/invisible`, {
      method: 'POST',
      body: JSON.stringify(contributionData)
    });
  }

  static async saveCollaborationNote(projectId, noteData) {
    return await this.request(`/api/projects/${projectId}/notes`, {
      method: 'POST',
      body: JSON.stringify(noteData)
    });
  }
}
