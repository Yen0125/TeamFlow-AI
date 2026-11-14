/**
 * ============================================================================
 * 模組名稱：應用程式核心狀態中心 (State Store & API Integrator)
 * 檔案路徑：js/state.js
 * 核心職責：管理全域專案清單、活動專案、當前登入者身分 (currentUser)、專案權限動態隔離，
 *          全面介接後端 SQLite RESTful API (Api.js) 達成全端資料庫持久化，
 *          並提供響應式 Pub/Sub 監聽機制與生命週期狀態自動校正 (autoCorrectTaskStatuses)。
 * 
 * 區塊導航索引 (Block Navigation Index)：
 * 1. [Line 20-50]  constructor() 初始狀態、currentUser 與篩選器初始化
 * 2. [Line 52-95]  init() 非同步 API 認證檢查、資料庫專案載入與權限初始化
 * 3. [Line 97-120] subscribe() 與 notify() 響應式事件派發系統
 * 4. [Line 122-185]真實帳號登入、註冊與登出 (login, register, logout, isLoggedIn, getUserProjects)
 * 5. [Line 187-240]getActiveProject() 與 autoCorrectTaskStatuses() 生命週期自動校正
 * 6. [Line 242-275]視圖與工作區切換 (setCurrentView, setWorkspaceTab, getActiveMember)
 * 7. [Line 277-330]專案 CRUD (addProject, joinProject, updateProject, deleteProject 介接 API)
 * 8. [Line 332-400]任務 CRUD 與狀態更新 (saveTask, deleteTask, updateTaskStatus 介接 API)
 * 9. [Line 402-440]階段分區 CRUD (savePhase, deletePhase 介接 API 防呆)
 * 10.[Line 442-480]幕後隱形付出與留言發佈 (saveInvisibleContribution, saveCollaborationNote)
 * ============================================================================
 */

import { Api } from './api.js';
import { SyncService } from './sync.js';

class StateStore {
  constructor() {
    this.projects = [];
    this.activeProjectId = null;
    this.currentUser = null;
    this.isLoading = false;
    
    // View state
    this.currentView = 'projects'; // 'projects' | 'workspace' | 'personal'
    this.workspaceTab = 'dashboard'; // 'dashboard' | 'tasks' | 'kanban' | 'members' | 'settings'

    // Task Filter State
    this.taskFilter = {
      keyword: '',
      assigneeId: 'all',
      status: 'all',
      difficulty: 'all',
      priority: 'all'
    };

    this.subscribers = new Set();
  }

  async init() {
    this.isLoading = true;
    this.notify('LOADING_START');

    // Handle 401 Unauthorized event from Api
    window.addEventListener('teamflow:unauthorized', () => {
      this.currentUser = null;
      this.projects = [];
      this.activeProjectId = null;
      this.notify('AUTH_CHANGED', { user: null });
      this.notify('PROJECTS_UPDATED');
    });

    const token = Api.getToken();
    if (token) {
      try {
        const meRes = await Api.getMe();
        if (meRes && meRes.user) {
          this.currentUser = meRes.user;
          this.projects = await Api.getProjects();

          const savedActiveId = localStorage.getItem('teamflow_v2_active_proj');
          if (savedActiveId && this.projects.some(p => p.id === savedActiveId)) {
            this.activeProjectId = savedActiveId;
          } else {
            this.activeProjectId = this.projects.length > 0 ? this.projects[0].id : null;
          }
        }
      } catch (err) {
        console.warn('Initial session expired or invalid:', err.message);
        Api.clearToken();
        this.currentUser = null;
        this.projects = [];
        this.activeProjectId = null;
      }
    }

    this.isLoading = false;
    this.notify('LOADING_END');
    this.notify('AUTH_CHANGED', { user: this.currentUser });
    this.notify('PROJECTS_UPDATED');

    // Subscribe to cross-tab updates
    SyncService.subscribe((msg) => {
      this.handleExternalSync(msg);
    });
  }

  subscribe(listener) {
    this.subscribers.add(listener);
    return () => this.subscribers.delete(listener);
  }

  notify(event, payload = {}) {
    this.subscribers.forEach(listener => {
      try {
        listener(event, payload);
      } catch (e) {
        console.error('Subscriber error:', e);
      }
    });
  }

  // --- Real User Authentication & Permission Isolation ---
  isLoggedIn() {
    return !!this.currentUser;
  }

  async login(email, password) {
    const data = await Api.login(email, password);
    this.currentUser = data.user;
    this.projects = await Api.getProjects();
    this.activeProjectId = this.projects.length > 0 ? this.projects[0].id : null;
    localStorage.setItem('teamflow_v2_active_proj', this.activeProjectId || '');

    this.notify('AUTH_CHANGED', { user: this.currentUser });
    this.notify('PROJECTS_UPDATED');
    this.notify('VIEW_CHANGED', { view: this.currentView });
    return data;
  }

  async register(userData) {
    const data = await Api.register(userData);
    this.currentUser = data.user;
    this.projects = [];
    this.activeProjectId = null;
    localStorage.removeItem('teamflow_v2_active_proj');

    this.notify('AUTH_CHANGED', { user: this.currentUser });
    this.notify('PROJECTS_UPDATED');
    this.notify('VIEW_CHANGED', { view: 'projects' });
    return data;
  }

  async logout() {
    await Api.logout();
    this.currentUser = null;
    this.projects = [];
    this.activeProjectId = null;
    localStorage.removeItem('teamflow_v2_active_proj');
    this.currentView = 'projects';

    this.notify('AUTH_CHANGED', { user: null });
    this.notify('PROJECTS_UPDATED');
    this.notify('VIEW_CHANGED', { view: 'projects' });
  }

  async updateUserProfile(profile) {
    const data = await Api.updateProfile(profile);
    this.currentUser = data.user;
    this.notify('AUTH_CHANGED', { user: this.currentUser });
    return data;
  }

  /**
   * Filter and return ONLY projects that the logged-in user participates in
   */
  getUserProjects() {
    return this.projects;
  }

  // --- Getters ---
  getActiveProject() {
    if (!this.currentUser || !this.activeProjectId) return null;
    const project = this.projects.find(p => p.id === this.activeProjectId) || null;
    if (project) {
      this.autoCorrectTaskStatuses(project, false);
    }
    return project;
  }

  /**
   * Auto-correct task statuses and positions according to lifecycle rules:
   * 1. If task has no assignee and is in 'todo' -> must be in 'backlog' (待分派)
   * 2. If task has an assignee and is in 'backlog' -> move to 'todo' (有人員接手)
   */
  autoCorrectTaskStatuses(project, shouldNotify = true) {
    if (!project || !project.tasks || project.tasks.length === 0) return false;
    let changed = false;

    project.tasks.forEach(task => {
      // Ensure status is never undefined or empty
      if (!task.status) {
        task.status = task.assigneeId ? 'todo' : 'backlog';
        changed = true;
      }
      // Rule 1: No assignee -> if status is todo, must be backlog
      if (!task.assigneeId) {
        if (task.status === 'todo') {
          task.status = 'backlog';
          changed = true;
          Api.updateTask(task.id, { status: 'backlog' }).catch(console.error);
        }
      } 
      // Rule 2: Has assignee, but still in backlog -> move to todo (有人員接手)
      else if (task.status === 'backlog') {
        task.status = 'todo';
        changed = true;
        Api.updateTask(task.id, { status: 'todo' }).catch(console.error);
      }
    });

    if (changed && shouldNotify) {
      this.notify('TASKS_UPDATED');
    }

    return changed;
  }

  getActiveMember() {
    if (!this.currentUser) return null;
    const project = this.getActiveProject();
    if (project && project.members) {
      const found = project.members.find(m => 
        (m.id && this.currentUser.id && m.id === this.currentUser.id) ||
        (m.name && this.currentUser.name && m.name === this.currentUser.name)
      );
      if (found) return found;
    }
    return {
      id: this.currentUser.id,
      name: this.currentUser.name,
      role: this.currentUser.role || '組員',
      avatarColor: this.currentUser.avatarColor || '#6B8F77',
      weeklyCapacityHours: this.currentUser.weeklyCapacityHours || 15,
      skills: this.currentUser.skills || [],
      learningGoals: this.currentUser.learningGoals || []
    };
  }

  // --- View Control ---
  setCurrentView(view) {
    this.currentView = view;
    this.notify('VIEW_CHANGED', { view });
  }

  setWorkspaceTab(tab) {
    this.workspaceTab = tab;
    const project = this.getActiveProject();
    if (project) {
      this.autoCorrectTaskStatuses(project, false);
    }
    this.notify('TAB_CHANGED', { tab });
  }

  setActiveProject(projectId) {
    if (projectId && !this.projects.some(p => p.id === projectId)) {
      console.warn(`User does not have access to project ${projectId}`);
      return;
    }

    this.activeProjectId = projectId;
    localStorage.setItem('teamflow_v2_active_proj', projectId || '');
    this.notify('ACTIVE_PROJECT_CHANGED', { projectId });
  }

  // --- Project CRUD via Backend API ---
  async addProject(projectData) {
    const newProject = await Api.createProject(projectData);
    this.projects.unshift(newProject);
    this.setActiveProject(newProject.id);
    this.notify('PROJECTS_UPDATED');
    return newProject;
  }

  async joinProject(inviteCode) {
    const joinedProject = await Api.joinProject(inviteCode);
    const idx = this.projects.findIndex(p => p.id === joinedProject.id);
    if (idx >= 0) {
      this.projects[idx] = joinedProject;
    } else {
      this.projects.unshift(joinedProject);
    }
    this.setActiveProject(joinedProject.id);
    this.notify('PROJECTS_UPDATED');
    return joinedProject;
  }

  async updateProject(updatedProject) {
    const idx = this.projects.findIndex(p => p.id === updatedProject.id);
    if (idx >= 0) {
      this.projects[idx] = updatedProject;
    }
    await Api.updateProject(updatedProject.id, updatedProject);
    this.notify('PROJECT_UPDATED', { project: updatedProject });
  }

  async deleteProject(projectId) {
    await Api.deleteProject(projectId);
    this.projects = this.projects.filter(p => p.id !== projectId);
    if (this.activeProjectId === projectId) {
      this.activeProjectId = this.projects.length > 0 ? this.projects[0].id : null;
      localStorage.setItem('teamflow_v2_active_proj', this.activeProjectId || '');
    }
    this.notify('PROJECTS_UPDATED');
  }

  // --- Task CRUD via Backend API ---
  async saveTask(task) {
    const project = this.getActiveProject();
    if (!project) return;
    if (!project.tasks) project.tasks = [];

    const isExisting = project.tasks.some(t => t.id === task.id);
    if (isExisting) {
      // Optimistic update
      const idx = project.tasks.findIndex(t => t.id === task.id);
      project.tasks[idx] = { ...project.tasks[idx], ...task };
      this.autoCorrectTaskStatuses(project, false);
      this.notify('TASKS_UPDATED', { task: project.tasks[idx] });
      await Api.updateTask(task.id, task);
    } else {
      // Create new task via API
      const created = await Api.createTask(project.id, task);
      if (!created.status) {
        created.status = task.status || (task.assigneeId ? 'todo' : 'backlog');
      }
      project.tasks.unshift(created);
      this.autoCorrectTaskStatuses(project, false);
      this.notify('TASKS_UPDATED', { task: created });
    }
  }

  async addTasks(tasksArray) {
    const project = this.getActiveProject();
    if (!project || !Array.isArray(tasksArray) || tasksArray.length === 0) return [];
    if (!project.tasks) project.tasks = [];

    let createdList = [];
    try {
      createdList = await Api.createTasksBatch(project.id, tasksArray);
      project.tasks.unshift(...createdList);
    } catch (err) {
      console.warn('Batch task creation failed, falling back to individual calls:', err);
      for (const t of tasksArray) {
        try {
          const created = await Api.createTask(project.id, t);
          project.tasks.unshift(created);
          createdList.push(created);
        } catch (e) {
          console.error('Failed to create task:', e);
        }
      }
    }

    this.autoCorrectTaskStatuses(project, false);
    this.notify('TASKS_UPDATED', { tasks: createdList });
    return createdList;
  }

  async deleteTask(taskId) {
    const project = this.getActiveProject();
    if (!project || !project.tasks) return;
    project.tasks = project.tasks.filter(t => t.id !== taskId);
    this.notify('TASKS_UPDATED');
    await Api.deleteTask(taskId);
  }

  async updateTaskStatus(taskId, newStatus) {
    const project = this.getActiveProject();
    if (!project || !project.tasks) return;
    const task = project.tasks.find(t => t.id === taskId);
    if (!task) return;

    const oldStatus = task.status;
    task.status = newStatus;
    if (newStatus === 'done') {
      task.progress = 100;
    }

    this.notify('TASKS_UPDATED', { task, oldStatus, newStatus });
    await Api.updateTask(taskId, { status: newStatus, progress: task.progress });
  }

  // --- Phase Operations via API ---
  async savePhase(phase) {
    const project = this.getActiveProject();
    if (!project) return;
    const res = await Api.savePhase(project.id, phase);
    if (!project.phases) project.phases = [];
    const idx = project.phases.findIndex(p => p.id === res.phase.id);
    if (idx >= 0) {
      project.phases[idx] = res.phase;
    } else {
      project.phases.push(res.phase);
    }
    this.notify('PHASES_UPDATED');
  }

  async savePhasesBatch(phasesList) {
    const project = this.getActiveProject();
    if (!project) return [];
    const res = await Api.savePhasesBatch(project.id, phasesList);
    if (!project.phases) project.phases = [];
    if (res && res.phases && Array.isArray(res.phases)) {
      project.phases.push(...res.phases);
    }
    this.notify('PHASES_UPDATED');
    return res?.phases || [];
  }

  async deletePhase(phaseId) {
    const project = this.getActiveProject();
    if (!project || !project.phases) return;

    await Api.deletePhase(phaseId);
    project.phases = project.phases.filter(p => p.id !== phaseId);
    if (project.tasks) {
      project.tasks = project.tasks.filter(t => t.phaseId !== phaseId);
    }
    this.notify('PHASES_UPDATED');
    this.notify('TASKS_UPDATED');
  }

  // --- Members, Invisible Contributions & Notes via API ---
  async saveMember(member) {
    // Save member profile
    const project = this.getActiveProject();
    if (!project || !project.members) return;
    const idx = project.members.findIndex(m => m.id === member.id);
    if (idx >= 0) {
      project.members[idx] = { ...project.members[idx], ...member };
    } else {
      project.members.push(member);
    }
    this.notify('MEMBERS_UPDATED');
  }

  async saveInvisibleContribution(contrib) {
    const project = this.getActiveProject();
    if (!project) return;
    await Api.saveInvisibleContribution(project.id, contrib);
    if (!project.invisibleContributions) project.invisibleContributions = [];
    project.invisibleContributions.unshift(contrib);
    this.notify('CONTRIBUTIONS_UPDATED');
  }

  async saveCollaborationNote(note) {
    const project = this.getActiveProject();
    if (!project) return;
    await Api.saveCollaborationNote(project.id, note);
    if (!project.collaborationNotes) project.collaborationNotes = [];
    project.collaborationNotes.unshift({
      id: `note_${Date.now()}`,
      author: this.currentUser?.name || '我',
      content: note.content,
      createdAt: new Date().toISOString()
    });
    this.notify('NOTES_UPDATED');
  }

  // --- External Sync Handler ---
  async handleExternalSync(msg) {
    try {
      this.projects = await Api.getProjects();
      this.notify('SYNC_RECEIVED', msg);
    } catch (e) {
      console.warn('Sync refresh failed:', e);
    }
  }
}

export const appState = new StateStore();
