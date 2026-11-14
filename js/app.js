/**
 * ============================================================================
 * 模組名稱：全域應用程式進入點與協調控制器 (Application Orchestrator)
 * 檔案路徑：js/app.js
 * 核心職責：系統初始化、頂部導航切換、使用者真實帳號登入/登出、工作區次分頁協同、
 *          11 大 Modal 表單提交與事件綁定、任務詳細抽屜 (檢查清單/交付物/雙軌審核結案/留言)。
 * 
 * 區塊導航索引 (Block Navigation Index)：
 * 1. [Line 40-75]   init() 服務初始化 (SyncService, appState, Modal)、事件監聽與初次視圖渲染
 * 2. [Line 77-110]  setupNavigation() 頂部主分頁切換 (專案總覽 / 專案工作區 / 個人中心)
 * 3. [Line 112-215] setupAuth(), openLoginModal(), updateAuthUI() 使用者登入與帳號驗證
 * 4. [Line 217-295] renderCurrentView() 與 renderWorkspace() 工作區次導航與子視圖路由調度
 * 5. [Line 297-315] handleStateChange() 狀態響應式全域重新渲染
 * 6. [Line 317-480] setupModalForms() 專案建立、專案加入、任務新增/編輯、AI推薦、卡關求助表單綁定
 * 7. [Line 482-580] 階段分區、組員檔案、幕後隱形付出、協調留言與成果交付物表單綁定
 * 8. [Line 582-690] 雙軌成果審核 (通過結案拉炮 / 退回修改)、工時登記、討論留言與檢查清單維護
 * 9. [Line 692-810] exposeGlobalHelpers() 掛載全域彈窗呼叫函式 (openTaskModal, openLoginModal 等)
 * 10.[Line 812-1010]renderTaskDetailContent() 任務詳情抽屜渲染與生命週期狀態操作列
 * 11.[Line 1012-1040]updateChecklistProgress() 檢查清單勾選連動進度百分比與自動提審
 * ============================================================================
 */

import { appState } from './state.js';
import { SyncService } from './sync.js';
import { StorageService } from './storage.js';
import { AIRecommender } from './recommender.js';
import { generateId, TASK_STATUS, PASTEL_AVATAR_COLORS, getDaysRemaining, formatDate, formatDateTime } from './types.js';

// UI Helpers
import { Modal } from './ui/modal.js';
import { Toast } from './ui/toast.js';
import { Confetti } from './ui/confetti.js';
import { DynamicList } from './ui/dynamicList.js';

// Views
import { ProjectsView } from './views/projectsView.js';
import { DashboardView } from './views/dashboardView.js';
import { TasksView } from './views/tasksView.js';
import { MyTasksView } from './views/myTasksView.js';
import { KanbanView } from './views/kanbanView.js';
import { MembersView } from './views/membersView.js';
import { SettingsView } from './views/settingsView.js';
import { PersonalView } from './views/personalView.js';

class App {
  static currentTaskForDetail = null;
  static currentTaskForBlocker = null;
  static lastAiRecommendation = null;

  // Dynamic interactive list instances
  static createProjectPhasesList = null;
  static taskFormSkillsList = null;
  static memberSkillsList = null;
  static memberPrefsList = null;
  static memberGoalsList = null;

  static async init() {
    // 1. Initialize services
    SyncService.init();
    Modal.init();

    // 2. Setup Top Navigation & Real User Auth
    this.setupNavigation();
    this.setupAuth();

    // 2.5 Initialize Dynamic Interactive Lists
    this.initDynamicLists();

    // 3. Setup Modal Forms
    this.setupModalForms();

    // 4. Subscribe to State Changes
    appState.subscribe((event, payload) => {
      this.handleStateChange(event, payload);
    });

    // 5. Expose Global Modal Openers for Views
    this.exposeGlobalHelpers();

    // 6. Asynchronous State Initialization from Database API
    await appState.init();

    // 7. Initial Render & Check Authentication
    this.updateAuthUI();
    this.renderCurrentView();

    if (!appState.isLoggedIn()) {
      this.openLoginModal(true);
    }
  }

  // --- Top Navigation Setup ---
  static setupNavigation() {
    const navBrand = document.getElementById('nav-brand');
    if (navBrand) {
      navBrand.addEventListener('click', () => {
        appState.setCurrentView('projects');
      });
    }

    const navItems = document.querySelectorAll('.nav-menu .nav-item');
    navItems.forEach(item => {
      item.addEventListener('click', () => {
        const view = item.dataset.view;
        if (!appState.isLoggedIn()) {
          Toast.info('請先登入組員帳號！');
          this.openLoginModal(true);
          return;
        }
        if (view === 'workspace' && !appState.getActiveProject()) {
          Toast.info('請先選擇一個您參與的專案以進入工作區！');
          appState.setCurrentView('projects');
          return;
        }
        appState.setCurrentView(view);
      });
    });

    const btnQuickTask = document.getElementById('btn-quick-new-task');
    if (btnQuickTask) {
      btnQuickTask.addEventListener('click', () => {
        if (!appState.isLoggedIn()) {
          Toast.info('請先登入帳號！');
          this.openLoginModal(true);
          return;
        }
        if (!appState.getActiveProject()) {
          Toast.info('請先建立或選擇一個專案以新增任務！');
          Modal.open('modal-create-project');
          return;
        }
        window.openCreateTaskModal();
      });
    }
  }

  // --- Real User Authentication Setup (bcrypt & Database API) ---
  static setupAuth() {
    const btnLogout = document.getElementById('btn-logout');
    if (btnLogout) {
      btnLogout.addEventListener('click', async () => {
        await appState.logout();
        Toast.info('已安全登出當前帳號！');
        this.openLoginModal(true);
      });
    }

    const btnNavLogin = document.getElementById('btn-nav-login');
    if (btnNavLogin) {
      btnNavLogin.addEventListener('click', () => {
        this.openLoginModal(false);
      });
    }

    // Auth Tab Switch (登入 / 註冊)
    const tabLogin = document.getElementById('tab-auth-login');
    const tabRegister = document.getElementById('tab-auth-register');
    const formLogin = document.getElementById('form-auth-login');
    const formRegister = document.getElementById('form-auth-register');

    if (tabLogin && tabRegister && formLogin && formRegister) {
      tabLogin.addEventListener('click', () => {
        tabLogin.classList.add('active');
        tabRegister.classList.remove('active');
        formLogin.style.display = 'flex';
        formRegister.style.display = 'none';
      });

      tabRegister.addEventListener('click', () => {
        tabRegister.classList.add('active');
        tabLogin.classList.remove('active');
        formRegister.style.display = 'flex';
        formLogin.style.display = 'none';
      });
    }

    // Login Form Submit (Email & Password via backend bcrypt verification)
    if (formLogin) {
      formLogin.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('login-email').value.trim();
        const password = document.getElementById('login-password').value;
        const btnSubmit = document.getElementById('btn-submit-login');

        try {
          if (btnSubmit) btnSubmit.disabled = true;
          await appState.login(email, password);
          Modal.close('modal-login');
          formLogin.reset();
          Toast.success(`歡迎回來，${appState.currentUser.name}！已成功登入系統`);
        } catch (err) {
          Toast.danger(err.message || '帳號或密碼錯誤，請重新確認！');
        } finally {
          if (btnSubmit) btnSubmit.disabled = false;
        }
      });
    }

    // Register Form Submit (Password hashed with bcrypt on backend)
    if (formRegister) {
      formRegister.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = document.getElementById('reg-name').value.trim();
        const email = document.getElementById('reg-email').value.trim();
        const password = document.getElementById('reg-password').value;
        const role = document.getElementById('reg-role').value.trim() || '專案組員';
        const selectedColorRadio = document.querySelector('input[name="reg-avatar-color"]:checked');
        const avatarColor = selectedColorRadio ? selectedColorRadio.value : PASTEL_AVATAR_COLORS[0];
        const btnSubmit = document.getElementById('btn-submit-reg');

        try {
          if (btnSubmit) btnSubmit.disabled = true;
          await appState.register({
            name,
            email,
            password,
            role,
            avatarColor
          });
          Modal.close('modal-login');
          formRegister.reset();
          Toast.success(`註冊成功！歡迎加入 TeamFlow，${name}！`);
        } catch (err) {
          Toast.danger(err.message || '註冊失敗，請重試！');
        } finally {
          if (btnSubmit) btnSubmit.disabled = false;
        }
      });
    }
  }

  static openLoginModal(isMandatory = false) {
    const modalEl = document.getElementById('modal-login');
    if (!modalEl) return;

    if (isMandatory) {
      modalEl.dataset.preventClose = 'true';
    } else {
      modalEl.dataset.preventClose = appState.isLoggedIn() ? 'false' : 'true';
    }

    // Default to Login tab
    const tabLogin = document.getElementById('tab-auth-login');
    const tabRegister = document.getElementById('tab-auth-register');
    const formLogin = document.getElementById('form-auth-login');
    const formRegister = document.getElementById('form-auth-register');
    if (tabLogin && tabRegister && formLogin && formRegister) {
      tabLogin.classList.add('active');
      tabRegister.classList.remove('active');
      formLogin.style.display = 'flex';
      formRegister.style.display = 'none';
    }

    // Populate avatar color picker for registration
    const pickerEl = document.getElementById('reg-avatar-picker');
    if (pickerEl && pickerEl.children.length === 0) {
      pickerEl.innerHTML = PASTEL_AVATAR_COLORS.map((col, idx) => `
        <label style="cursor: pointer; display: inline-flex; align-items: center;">
          <input type="radio" name="reg-avatar-color" value="${col}" ${idx === 0 ? 'checked' : ''} style="display: none;">
          <span class="avatar-color-radio ${idx === 0 ? 'selected' : ''}" style="background-color: ${col};"></span>
        </label>
      `).join('');

      pickerEl.querySelectorAll('input[type="radio"]').forEach(radio => {
        radio.addEventListener('change', () => {
          pickerEl.querySelectorAll('.avatar-color-radio').forEach(r => r.classList.remove('selected'));
          const span = radio.nextElementSibling;
          if (span) span.classList.add('selected');
        });
      });
    }

    Modal.open('modal-login');
  }

  static updateAuthUI() {
    const badgeEl = document.getElementById('user-auth-badge');
    const btnNavLogin = document.getElementById('btn-nav-login');
    const avatarEl = document.getElementById('user-auth-avatar');
    const nameEl = document.getElementById('user-auth-name');
    const roleEl = document.getElementById('user-auth-role');

    if (appState.isLoggedIn()) {
      const user = appState.currentUser;
      const activeMember = appState.getActiveMember();
      const currentName = user.name;
      const currentRole = activeMember?.role || user.role || '組員';
      const currentColor = user.avatarColor || activeMember?.avatarColor || '#6B8F77';

      if (badgeEl) badgeEl.style.display = 'flex';
      if (btnNavLogin) btnNavLogin.style.display = 'none';

      if (avatarEl) {
        avatarEl.textContent = currentName.charAt(0);
        avatarEl.style.backgroundColor = currentColor;
      }
      if (nameEl) nameEl.textContent = currentName;
      if (roleEl) roleEl.textContent = currentRole;
    } else {
      if (badgeEl) badgeEl.style.display = 'none';
      if (btnNavLogin) btnNavLogin.style.display = 'inline-flex';
    }
  }

  // --- View Rendering Orchestration ---
  static renderCurrentView() {
    const mainContainer = document.getElementById('app-main-content');
    if (!mainContainer) return;

    // Update top nav active state
    document.querySelectorAll('.nav-menu .nav-item').forEach(item => {
      item.classList.toggle('active', item.dataset.view === appState.currentView);
    });

    if (appState.currentView === 'projects') {
      ProjectsView.render(mainContainer);
    } else if (appState.currentView === 'personal') {
      PersonalView.render(mainContainer);
    } else if (appState.currentView === 'workspace') {
      this.renderWorkspace(mainContainer);
    }
  }

  static renderWorkspace(container) {
    const project = appState.getActiveProject();
    if (!project) {
      appState.setCurrentView('projects');
      return;
    }

    const daysLeft = getDaysRemaining(project.dueDate);
    let dueBadge = '';
    if (daysLeft !== null) {
      if (daysLeft < 0) {
        dueBadge = `<span class="badge badge-rose">逾期 ${Math.abs(daysLeft)} 天</span>`;
      } else if (daysLeft === 0) {
        dueBadge = `<span class="badge badge-apricot">今日到期</span>`;
      } else {
        dueBadge = `<span class="badge badge-slate">剩餘 ${daysLeft} 天</span>`;
      }
    }

    const tasks = project.tasks || [];
    let totalEst = 0;
    let completedWeighted = 0;
    tasks.forEach(t => {
      const h = Number(t.estimatedHours || 2);
      const p = Number(t.progress || (t.status === 'done' ? 100 : 0));
      totalEst += h;
      completedWeighted += (p / 100) * h;
    });
    const weightedProgress = totalEst > 0 ? Math.round((completedWeighted / totalEst) * 100) : 0;

    container.innerHTML = `
      <!-- Workspace Header -->
      <div class="workspace-header">
        <div class="workspace-header-top">
          <div class="workspace-project-info">
            <div class="project-icon-badge">📁</div>
            <div>
              <div style="display: flex; align-items: center; gap: 0.6rem;">
                <h2>${this.escapeHtml(project.title)}</h2>
                <span class="badge ${project.status === 'completed' ? 'badge-sage' : 'badge-slate'}">
                  ${project.status === 'completed' ? '已完成' : project.status === 'archived' ? '已封存' : '進行中'}
                </span>
                ${dueBadge}
              </div>
              <p style="margin-top: 0.2rem; font-size: 0.85rem;">
                ${this.escapeHtml(project.description || '無專案說明')}
              </p>
            </div>
          </div>

          <div class="workspace-header-actions">
            <div style="text-align: right; margin-right: 1rem;">
              <div style="font-size: 0.75rem; color: var(--text-muted);">工時加權進度</div>
              <div style="font-size: 1.25rem; font-weight: 700; color: var(--color-sage-dark);">${weightedProgress}%</div>
            </div>
            <button class="btn btn-primary btn-sm" id="btn-workspace-add-task">
              <span>+</span> 新增任務
            </button>
          </div>
        </div>

        <!-- Sub Navigation Tabs -->
        <div class="subnav-tabs" style="margin-bottom: 0;">
          <button class="subnav-tab ${appState.workspaceTab === 'dashboard' ? 'active' : ''}" data-tab="dashboard">
            <span>📊</span> 專案儀表板
          </button>
          <button class="subnav-tab ${appState.workspaceTab === 'tasks' ? 'active' : ''}" data-tab="tasks">
            <span>📋</span> 任務清單管理
            <span class="tab-badge">${tasks.length}</span>
          </button>
          <button class="subnav-tab ${appState.workspaceTab === 'myTasks' ? 'active' : ''}" data-tab="myTasks">
            <span>👤</span> 個人任務管理
            ${(() => {
              const curMem = appState.getActiveMember();
              const curUid = curMem?.id || appState.currentUser?.id;
              const pendingCount = tasks.filter(t => 
                (t.assigneeId === curUid && (t.status === 'todo' || t.status === 'inprogress' || t.status === 'blocked')) ||
                (t.assigneeId !== curUid && t.status === 'review')
              ).length;
              return pendingCount > 0 ? `<span class="tab-badge">${pendingCount}</span>` : '';
            })()}
          </button>
          <button class="subnav-tab ${appState.workspaceTab === 'kanban' ? 'active' : ''}" data-tab="kanban">
            <span>📌</span> 進度看板 (6欄)
          </button>
          <button class="subnav-tab ${appState.workspaceTab === 'members' ? 'active' : ''}" data-tab="members">
            <span>👥</span> 組員與合作概況
            <span class="tab-badge">${(project.members || []).length}</span>
          </button>
          <button class="subnav-tab ${appState.workspaceTab === 'settings' ? 'active' : ''}" data-tab="settings">
            <span>⚙️</span> 專案設定
          </button>
        </div>
      </div>

      <!-- Workspace Subview Container -->
      <div id="workspace-subview-container"></div>
    `;

    // Bind subnav events
    container.querySelectorAll('.subnav-tab').forEach(tabBtn => {
      tabBtn.addEventListener('click', () => {
        appState.setWorkspaceTab(tabBtn.dataset.tab);
      });
    });

    const btnAddT = container.querySelector('#btn-workspace-add-task');
    if (btnAddT) {
      btnAddT.addEventListener('click', () => {
        window.openCreateTaskModal();
      });
    }

    // Render Subview
    const subContainer = container.querySelector('#workspace-subview-container');
    if (appState.workspaceTab === 'dashboard') {
      DashboardView.render(subContainer);
    } else if (appState.workspaceTab === 'tasks') {
      TasksView.render(subContainer);
    } else if (appState.workspaceTab === 'myTasks') {
      MyTasksView.render(subContainer);
    } else if (appState.workspaceTab === 'kanban') {
      KanbanView.render(subContainer);
    } else if (appState.workspaceTab === 'members') {
      MembersView.render(subContainer);
    } else if (appState.workspaceTab === 'settings') {
      SettingsView.render(subContainer);
    }
  }

  static handleStateChange(event, payload) {
    this.updateAuthUI();
    this.renderCurrentView();
  }

  // --- Dynamic Interactive Lists Initialization ---
  static initDynamicLists() {
    const phasesContainer = document.getElementById('create-proj-phases-container');
    if (phasesContainer && !this.createProjectPhasesList) {
      this.createProjectPhasesList = new DynamicList({
        container: phasesContainer,
        placeholder: '輸入階段分區名稱 (例如：第一階段：需求與架構)...',
        itemPrefix: '📁',
        initialItems: [
          '第一階段：需求與架構',
          '第二階段：設計與實作',
          '第三階段：整合與成果展示'
        ]
      });
    }

    const taskSkillsContainer = document.getElementById('task-form-skills-container');
    if (taskSkillsContainer && !this.taskFormSkillsList) {
      this.taskFormSkillsList = new DynamicList({
        container: taskSkillsContainer,
        placeholder: '輸入所需專長關鍵字 (例如：UI設計, Figma, API串接)...',
        itemPrefix: '🏷️',
        initialItems: []
      });
    }

    const memberSkillsContainer = document.getElementById('member-form-skills-container');
    if (memberSkillsContainer && !this.memberSkillsList) {
      this.memberSkillsList = new DynamicList({
        container: memberSkillsContainer,
        type: 'skill',
        placeholder: '輸入專長技能名稱 (例如：Figma 介面設計)...',
        itemPrefix: '⚡',
        initialItems: []
      });
    }

    const memberPrefsContainer = document.getElementById('member-form-prefs-container');
    if (memberPrefsContainer && !this.memberPrefsList) {
      this.memberPrefsList = new DynamicList({
        container: memberPrefsContainer,
        placeholder: '輸入工作偏好 (例如：視覺設計, 後端架構)...',
        itemPrefix: '💡',
        initialItems: []
      });
    }

    const memberGoalsContainer = document.getElementById('member-form-goals-container');
    if (memberGoalsContainer && !this.memberGoalsList) {
      this.memberGoalsList = new DynamicList({
        container: memberGoalsContainer,
        placeholder: '輸入學習成長目標 (例如：Docker 雲端部署)...',
        itemPrefix: '🎯',
        initialItems: []
      });
    }
  }

  // --- Modal Forms Setup ---
  static setupModalForms() {
    // 1. Create Project Form
    const formCreateProj = document.getElementById('form-create-project');
    if (formCreateProj) {
      formCreateProj.addEventListener('submit', async (e) => {
        e.preventDefault();
        const title = document.getElementById('create-proj-title').value.trim();
        const desc = document.getElementById('create-proj-desc').value.trim();
        const start = document.getElementById('create-proj-start').value;
        const due = document.getElementById('create-proj-due').value;
        const phaseNames = this.createProjectPhasesList 
          ? this.createProjectPhasesList.getItems() 
          : [];
        const requireReview = document.getElementById('create-proj-review').checked;

        const phases = phaseNames.map((name, idx) => ({
          title: name,
          order: idx + 1
        }));

        try {
          await appState.addProject({
            title,
            description: desc,
            startDate: start,
            dueDate: due,
            requireReview,
            phases: phases.length > 0 ? phases : [
              { title: '第一階段：規劃與設計', order: 1 },
              { title: '第二階段：實作與結案', order: 2 }
            ]
          });
          Modal.close('modal-create-project');
          formCreateProj.reset();
          if (this.createProjectPhasesList) {
            this.createProjectPhasesList.setItems([
              '第一階段：需求與架構',
              '第二階段：設計與實作',
              '第三階段：整合與成果展示'
            ]);
          }
          Toast.success(`成功建立專案「${title}」並已儲存至資料庫！`);
          appState.setCurrentView('workspace');
        } catch (err) {
          Toast.danger(err.message || '建立專案失敗！');
        }
      });
    }

    // 1.1 AI Phase Generation inside Create Project Modal
    const btnAiPhases = document.getElementById('btn-ai-generate-phases');
    if (btnAiPhases) {
      btnAiPhases.addEventListener('click', async () => {
        const titleInput = document.getElementById('create-proj-title');
        const descInput = document.getElementById('create-proj-desc');
        const title = titleInput ? titleInput.value.trim() : '';
        const desc = descInput ? descInput.value.trim() : '';

        if (!title) {
          Toast.warning('請先輸入專案名稱，AI 才能為您量身規劃合適的階段分區！');
          if (titleInput) titleInput.focus();
          return;
        }

        btnAiPhases.disabled = true;
        const originalHtml = btnAiPhases.innerHTML;
        btnAiPhases.innerHTML = `<span>⏳</span> AI 規劃中...`;

        // Brief AI thinking experience
        await new Promise(r => setTimeout(r, 600));

        try {
          const currentListItems = this.createProjectPhasesList ? this.createProjectPhasesList.getItems() : [];
          const evalResult = AIRecommender.evaluateAndGeneratePhases(title, desc, currentListItems);

          if (evalResult.isSufficient) {
            Toast.info(evalResult.reason, 5000);
            return;
          }

          if (this.createProjectPhasesList) {
            if (currentListItems.length === 0) {
              this.createProjectPhasesList.setItems(evalResult.newPhases.map(p => p.title));
            } else {
              const combined = [...currentListItems, ...evalResult.newPhases.map(p => p.title)];
              this.createProjectPhasesList.setItems(combined);
            }
          }
          Toast.success(evalResult.reason);
        } catch (err) {
          Toast.danger('AI 生成階段失敗，請重試！');
        } finally {
          btnAiPhases.disabled = false;
          btnAiPhases.innerHTML = originalHtml;
        }
      });
    }

    // 2. Join Project Form
    const formJoinProj = document.getElementById('form-join-project');
    if (formJoinProj) {
      formJoinProj.addEventListener('submit', async (e) => {
        e.preventDefault();
        const rawCode = document.getElementById('join-proj-code').value.trim();
        try {
          const joined = await appState.joinProject(rawCode);
          Modal.close('modal-join-project');
          formJoinProj.reset();
          Toast.success(`成功加入專案「${joined.title}」！`);
          appState.setCurrentView('workspace');
        } catch (err) {
          Toast.danger(err.message || '邀請代碼無效或加入失敗！');
        }
      });
    }

    // 3. Task Save Form
    const formTaskSave = document.getElementById('form-task-save');
    if (formTaskSave) {
      formTaskSave.addEventListener('submit', async (e) => {
        e.preventDefault();
        const project = appState.getActiveProject();
        if (!project) return;

        const taskId = document.getElementById('task-form-id').value;
        const statusVal = document.getElementById('task-form-status')?.value;
        const title = document.getElementById('task-form-title').value.trim();
        const phaseId = document.getElementById('task-form-phase').value;
        const desc = document.getElementById('task-form-desc').value.trim();
        const estHours = Number(document.getElementById('task-form-est-hours').value || 2);
        const priority = document.getElementById('task-form-priority').value;
        const difficulty = document.getElementById('task-form-difficulty').value;
        const dueDate = document.getElementById('task-form-due-date').value;
        const assigneeId = document.getElementById('task-form-assignee').value;
        const collaboratorId = document.getElementById('task-form-collaborator').value;

        let finalStatus = statusVal;
        if (!finalStatus) {
          finalStatus = assigneeId ? 'todo' : 'backlog';
        } else if (!assigneeId && finalStatus === 'todo') {
          finalStatus = 'backlog';
        }

        const requiredSkills = this.taskFormSkillsList 
          ? this.taskFormSkillsList.getItems() 
          : [];

        const taskObj = {
          id: taskId || undefined,
          phaseId: phaseId || null,
          title,
          description: desc,
          status: finalStatus,
          estimatedHours: estHours,
          priority,
          difficulty,
          dueDate,
          assigneeId: assigneeId || null,
          collaboratorId: collaboratorId || null,
          requiredSkills
        };

        try {
          await appState.saveTask(taskObj);
          Modal.close('modal-task-form');
          formTaskSave.reset();
          if (this.taskFormSkillsList) this.taskFormSkillsList.setItems([]);
          Toast.success('任務已成功儲存至資料庫！');
        } catch (err) {
          Toast.danger(err.message || '任務儲存失敗！');
        }
      });
    }

    // 4. AI Recommender Button inside Task Form
    const btnTriggerAi = document.getElementById('btn-trigger-ai-recommend');
    if (btnTriggerAi) {
      btnTriggerAi.addEventListener('click', () => {
        const project = appState.getActiveProject();
        if (!project) return;

        const title = document.getElementById('task-form-title').value.trim();
        const desc = document.getElementById('task-form-desc').value.trim();
        const skills = this.taskFormSkillsList 
          ? this.taskFormSkillsList.getItems() 
          : [];
        const estHours = Number(document.getElementById('task-form-est-hours').value || 3);
        const difficulty = document.getElementById('task-form-difficulty').value;

        if (!title) {
          Toast.warning('請先填寫任務標題，AI 才能分析任務領域！');
          return;
        }

        const taskDraft = {
          title,
          description: desc,
          requiredSkills: skills,
          estimatedHours: estHours,
          difficulty
        };

        const result = AIRecommender.recommend(taskDraft, project.members || [], project.tasks || []);
        this.lastAiRecommendation = result;

        const outputEl = document.getElementById('ai-recommend-output');
        const overrideGroup = document.getElementById('task-form-override-group');
        if (overrideGroup) overrideGroup.classList.remove('hidden');

        if (result.primary) {
          outputEl.innerHTML = `
            <div style="margin-bottom: 0.4rem;">
              <span class="ai-score-badge">適配度 ${result.score}%</span>
              <strong>最佳主責：${this.escapeHtml(result.primary.name)}</strong>
              ${result.collaborator ? ` · 建議協作：<strong>${this.escapeHtml(result.collaborator.name)}</strong>` : ''}
            </div>
            <div style="color: var(--text-secondary); line-height: 1.4;">${this.escapeHtml(result.rationale)}</div>
            ${result.gapWarning ? `<div style="color: var(--color-rose-dark); font-weight: 500; margin-top: 0.3rem;">⚠️ ${this.escapeHtml(result.gapWarning)}</div>` : ''}
            <div style="margin-top: 0.6rem;">
              <button type="button" class="btn btn-secondary btn-sm" id="btn-apply-ai-rec">
                ✓ 一鍵套用推薦指派
              </button>
            </div>
          `;

          const btnApply = document.getElementById('btn-apply-ai-rec');
          if (btnApply) {
            btnApply.addEventListener('click', () => {
              const selAssignee = document.getElementById('task-form-assignee');
              const selCollab = document.getElementById('task-form-collaborator');
              if (selAssignee) selAssignee.value = result.primary.id;
              if (selCollab && result.collaborator) selCollab.value = result.collaborator.id;
              Toast.success('已套用 AI 推薦人選！');
            });
          }
        } else {
          outputEl.innerHTML = `
            <span style="color: var(--color-rose-dark);">${result.rationale}</span>
          `;
        }
      });
    }

    // 5. Blocker Form
    const formBlocker = document.getElementById('form-blocker-report');
    if (formBlocker) {
      formBlocker.addEventListener('submit', (e) => {
        e.preventDefault();
        const taskId = document.getElementById('blocker-task-id').value;
        const reason = document.getElementById('blocker-reason').value.trim();
        const needHelp = document.getElementById('blocker-need-help').value.trim();

        const project = appState.getActiveProject();
        if (!project) return;
        const task = (project.tasks || []).find(t => t.id === taskId);
        if (task) {
          task.status = 'blocked';
          task.blocker = {
            reason,
            needHelpWith: needHelp,
            reportedAt: new Date().toISOString(),
            resolved: false
          };
          appState.saveTask(task);
          Modal.close('modal-blocker-prompt');
          Toast.warning('已發布卡關求助，任務已置頂於儀表板卡關專區！');
        }
      });
    }

    // 6. Phase Save Form
    const formPhase = document.getElementById('form-phase-save');
    if (formPhase) {
      formPhase.addEventListener('submit', async (e) => {
        e.preventDefault();
        const project = appState.getActiveProject();
        if (!project) return;

        const phaseId = document.getElementById('phase-form-id').value;
        const title = document.getElementById('phase-form-title').value.trim();
        const order = Number(document.getElementById('phase-form-order').value || 1);

        const phaseObj = {
          id: phaseId || undefined,
          projectId: project.id,
          title,
          order
        };

        try {
          await appState.savePhase(phaseObj);
          Modal.close('modal-phase-form');
          Toast.success('階段分區已成功儲存至資料庫！');
        } catch (err) {
          Toast.danger(err.message || '階段分區儲存失敗！');
        }
      });
    }

    // 7. Member Save Form
    const formMember = document.getElementById('form-member-save');
    if (formMember) {
      formMember.addEventListener('submit', async (e) => {
        e.preventDefault();
        const project = appState.getActiveProject();
        if (!project) return;

        const memberId = document.getElementById('member-form-id').value;
        const name = document.getElementById('member-form-name').value.trim();
        const capacity = Number(document.getElementById('member-form-capacity').value || 15);
        const role = document.getElementById('member-form-role').value.trim();

        // Selected avatar color
        const selectedColorRadio = document.querySelector('input[name="member-avatar-color"]:checked');
        const avatarColor = selectedColorRadio ? selectedColorRadio.value : PASTEL_AVATAR_COLORS[0];

        const skills = this.memberSkillsList ? this.memberSkillsList.getItems() : [];
        const workPreferences = this.memberPrefsList ? this.memberPrefsList.getItems() : [];
        const learningGoals = this.memberGoalsList ? this.memberGoalsList.getItems() : [];

        const memberObj = {
          id: memberId || generateId('mem'),
          name,
          role,
          avatarColor,
          weeklyCapacityHours: capacity,
          skills,
          workPreferences,
          learningGoals
        };

        appState.saveMember(memberObj);
        if (appState.currentUser && (appState.currentUser.id === memberObj.id || appState.currentUser.name === memberObj.name)) {
          appState.currentUser = { ...appState.currentUser, ...memberObj };
          await appState.updateUserProfile(appState.currentUser).catch(console.error);
          App.updateAuthUI();
        }
        Modal.close('modal-member-form');
        Toast.success(`成員「${name}」檔案已更新！`);
      });
    }

    // 8. Invisible Contribution Form
    const formInvisible = document.getElementById('form-invisible-save');
    if (formInvisible) {
      formInvisible.addEventListener('submit', async (e) => {
        e.preventDefault();
        const project = appState.getActiveProject();
        if (!project) return;

        const memberId = document.getElementById('inv-form-member').value;
        const taskId = document.getElementById('inv-form-task')?.value || null;
        const hours = Number(document.getElementById('inv-form-hours').value || 1);
        const category = document.getElementById('inv-form-category').value;
        const desc = document.getElementById('inv-form-desc').value.trim();
        const date = document.getElementById('inv-form-date').value || new Date().toISOString().split('T')[0];

        const contrib = {
          memberId,
          taskId: taskId || null,
          hours,
          category,
          description: desc,
          date
        };

        try {
          await appState.saveInvisibleContribution(contrib);
          Modal.close('modal-invisible-form');
          formInvisible.reset();
          Toast.success('幕後付出已登記並儲存至資料庫！✨');
        } catch (err) {
          Toast.danger(err.message || '登錄失敗！');
        }
      });
    }

    // 9. Collaboration Note Form
    const formNote = document.getElementById('form-note-save');
    if (formNote) {
      formNote.addEventListener('submit', async (e) => {
        e.preventDefault();
        const project = appState.getActiveProject();
        if (!project) return;

        const content = document.getElementById('note-form-content').value.trim();
        if (!content) return;

        try {
          await appState.saveCollaborationNote({ content });
          Modal.close('modal-note-form');
          formNote.reset();
          Toast.success('協調留言已成功發布並儲存至資料庫！');
        } catch (err) {
          Toast.danger(err.message || '留言發布失敗！');
        }
      });
    }

    // 10. Deliverable Form
    const formDeliv = document.getElementById('form-deliverable-save');
    if (formDeliv) {
      formDeliv.addEventListener('submit', (e) => {
        e.preventDefault();
        const title = document.getElementById('deliv-form-title').value.trim();
        const url = document.getElementById('deliv-form-url').value.trim();

        if (this.currentTaskForDetail) {
          if (!this.currentTaskForDetail.deliverables) this.currentTaskForDetail.deliverables = [];
          this.currentTaskForDetail.deliverables.push({
            id: generateId('del'),
            title,
            url,
            date: new Date().toISOString().split('T')[0]
          });
          appState.saveTask(this.currentTaskForDetail);
          Modal.close('modal-deliverable-form');
          formDeliv.reset();
          this.renderTaskDetailContent(this.currentTaskForDetail);
          Toast.success('成果檔案連結已登錄！');
        }
      });
    }

    // Detail Modal Checklist Add
    const btnAddChk = document.getElementById('btn-add-checklist-item');
    const inputChk = document.getElementById('input-new-checklist-item');
    if (btnAddChk && inputChk) {
      const addChkHandler = () => {
        const text = inputChk.value.trim();
        if (!text || !this.currentTaskForDetail) return;
        if (!this.currentTaskForDetail.checklist) this.currentTaskForDetail.checklist = [];
        this.currentTaskForDetail.checklist.push({
          id: generateId('chk'),
          text,
          done: false
        });
        inputChk.value = '';
        this.updateChecklistProgress(this.currentTaskForDetail);
        appState.saveTask(this.currentTaskForDetail);
        this.renderTaskDetailContent(this.currentTaskForDetail);
      };

      btnAddChk.addEventListener('click', addChkHandler);
      inputChk.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          addChkHandler();
        }
      });
    }

    // Detail Modal Deliverable Add Button
    const btnOpenDeliv = document.getElementById('btn-add-deliverable');
    if (btnOpenDeliv) {
      btnOpenDeliv.addEventListener('click', () => {
        Modal.open('modal-deliverable-form');
      });
    }

    // Two-track Review: Approve
    const btnApprove = document.getElementById('btn-review-approve');
    if (btnApprove) {
      btnApprove.addEventListener('click', () => {
        if (!this.currentTaskForDetail) return;
        const task = this.currentTaskForDetail;
        const project = appState.getActiveProject();
        if (!project) return;

        const currentMember = appState.getActiveMember();
        const currentUserId = currentMember ? currentMember.id : (appState.currentUser?.id || 'reviewer');
        const reviewerName = currentMember ? currentMember.name : (appState.currentUser?.name || '組員');

        // Rule 2: Cannot review own task!
        if (task.assigneeId && (task.assigneeId === currentUserId || (appState.currentUser && task.assigneeId === appState.currentUser.id))) {
          Toast.danger('⚠️ 權限限制：您是此任務的主責人，不能審核自己的任務！需由其他組員進行審核。');
          return;
        }

        const feedback = document.getElementById('review-feedback-input').value.trim();

        if (!task.reviews) task.reviews = [];
        // Remove prior review by this reviewer if any
        task.reviews = task.reviews.filter(r => r.reviewerId !== currentUserId);

        task.reviews.unshift({
          id: generateId('rev'),
          reviewerId: currentUserId,
          reviewerName,
          result: 'approved',
          comment: feedback || '審核通過，成果符合標準！',
          date: new Date().toISOString()
        });

        // Rule 11: All other members must approve
        const otherMembers = (project.members || []).filter(m => m.id !== task.assigneeId);
        const approvedSet = new Set(
          task.reviews.filter(r => r.result === 'approved').map(r => r.reviewerId)
        );

        const allApproved = otherMembers.length <= 1 || otherMembers.every(m => approvedSet.has(m.id));

        if (allApproved) {
          task.status = 'done';
          task.progress = 100;
          Confetti.fire(75);
          Toast.success('所有其他成員均已審核通過，任務正式移至「已完成」結案！🎉');
        } else {
          task.status = 'review';
          const remainingCount = otherMembers.length - approvedSet.size;
          Toast.info(`您已審核通過！目前共 ${approvedSet.size}/${otherMembers.length} 位成員審核通過，尚需 ${remainingCount} 位成員審核通過後自動結案。`);
        }

        appState.saveTask(task);
        document.getElementById('review-feedback-input').value = '';
        this.renderTaskDetailContent(task);
      });
    }

    // Two-track Review: Reject / Return for Revision
    const btnReject = document.getElementById('btn-review-reject');
    if (btnReject) {
      btnReject.addEventListener('click', () => {
        if (!this.currentTaskForDetail) return;
        const task = this.currentTaskForDetail;
        const project = appState.getActiveProject();
        if (!project) return;

        const currentMember = appState.getActiveMember();
        const currentUserId = currentMember ? currentMember.id : (appState.currentUser?.id || 'reviewer');
        const reviewerName = currentMember ? currentMember.name : (appState.currentUser?.name || '組員');

        // Rule 2: Cannot review own task!
        if (task.assigneeId && (task.assigneeId === currentUserId || (appState.currentUser && task.assigneeId === appState.currentUser.id))) {
          Toast.danger('⚠️ 權限限制：您是此任務的主責人，不能審核自己的任務！');
          return;
        }

        const feedback = document.getElementById('review-feedback-input').value.trim();
        if (!feedback) {
          Toast.warning('退回修改時，請在上方欄位填寫具體的修改建議！');
          return;
        }

        task.status = 'inprogress';
        if (!task.reviews) task.reviews = [];
        task.reviews.unshift({
          id: generateId('rev'),
          reviewerId: currentUserId,
          reviewerName,
          result: 'rejected',
          comment: feedback,
          date: new Date().toISOString()
        });

        appState.saveTask(task);
        document.getElementById('review-feedback-input').value = '';
        Toast.warning('審核未通過，已退回修改！任務狀態返回「進行中」。');
        this.renderTaskDetailContent(task);
      });
    }

    // Detail Modal Actual Hours Log
    const btnLogHours = document.getElementById('btn-submit-log-hours');
    const inputLogHours = document.getElementById('input-log-hours');
    if (btnLogHours && inputLogHours) {
      btnLogHours.addEventListener('click', () => {
        const added = Number(inputLogHours.value);
        if (!added || added <= 0 || !this.currentTaskForDetail) return;
        this.currentTaskForDetail.actualHours = Number((Number(this.currentTaskForDetail.actualHours || 0) + added).toFixed(1));
        inputLogHours.value = '';
        appState.saveTask(this.currentTaskForDetail);
        this.renderTaskDetailContent(this.currentTaskForDetail);
        Toast.success(`已累計登錄 ${added} 小時實際工時！`);
      });
    }

    // Detail Modal Comment Add
    const btnSendCmt = document.getElementById('btn-send-task-comment');
    const inputCmt = document.getElementById('input-new-task-comment');
    if (btnSendCmt && inputCmt) {
      const sendCmtHandler = () => {
        const text = inputCmt.value.trim();
        if (!text || !this.currentTaskForDetail) return;
        if (!this.currentTaskForDetail.comments) this.currentTaskForDetail.comments = [];
        this.currentTaskForDetail.comments.push({
          id: generateId('cmt'),
          memberId: appState.activeMemberId || 'me',
          text,
          date: new Date().toISOString()
        });
        inputCmt.value = '';
        appState.saveTask(this.currentTaskForDetail);
        this.renderTaskDetailContent(this.currentTaskForDetail);
      };

      btnSendCmt.addEventListener('click', sendCmtHandler);
      inputCmt.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          sendCmtHandler();
        }
      });
    }

    // Detail Modal Edit Button
    const btnDetailEdit = document.getElementById('btn-detail-edit-task');
    if (btnDetailEdit) {
      btnDetailEdit.addEventListener('click', () => {
        if (this.currentTaskForDetail) {
          Modal.close('modal-task-detail');
          window.openCreateTaskModal(this.currentTaskForDetail.phaseId, this.currentTaskForDetail.status, this.currentTaskForDetail);
        }
      });
    }

    // Detail Modal Delete Button (Rule 1)
    const btnDetailDelete = document.getElementById('btn-detail-delete-task');
    if (btnDetailDelete) {
      btnDetailDelete.addEventListener('click', async () => {
        if (!this.currentTaskForDetail) return;
        const task = this.currentTaskForDetail;
        if (confirm(`確定要永久刪除任務「${task.title}」嗎？此操作將自資料庫中移除。`)) {
          try {
            await appState.deleteTask(task.id);
            Modal.close('modal-task-detail');
            Toast.success(`任務「${task.title}」已成功刪除！`);
          } catch (err) {
            Toast.danger('刪除任務失敗！');
          }
        }
      });
    }
  }

  // --- Exposed Helpers for Views ---
  static exposeGlobalHelpers() {
    window.openCreateTaskModal = (phaseId = null, initialStatus = 'todo', existingTask = null) => {
      const project = appState.getActiveProject();
      if (!project) return;

      const modalTitle = document.getElementById('task-form-modal-title');
      const hiddenId = document.getElementById('task-form-id');
      const hiddenStatus = document.getElementById('task-form-status');
      const inputTitle = document.getElementById('task-form-title');
      const selectPhase = document.getElementById('task-form-phase');
      const textareaDesc = document.getElementById('task-form-desc');
      const inputEst = document.getElementById('task-form-est-hours');
      const selectPriority = document.getElementById('task-form-priority');
      const selectDifficulty = document.getElementById('task-form-difficulty');
      const inputDueDate = document.getElementById('task-form-due-date');
      const selectAssignee = document.getElementById('task-form-assignee');
      const selectCollab = document.getElementById('task-form-collaborator');
      const aiOutput = document.getElementById('ai-recommend-output');
      const overrideGroup = document.getElementById('task-form-override-group');

      if (modalTitle) modalTitle.innerHTML = existingTask ? '<span>✏️</span> 編輯任務' : '<span>📝</span> 建立新任務';
      if (hiddenId) hiddenId.value = existingTask ? existingTask.id : '';
      if (hiddenStatus) {
        hiddenStatus.value = existingTask ? (existingTask.status || 'backlog') : (initialStatus || 'backlog');
      }
      if (inputTitle) inputTitle.value = existingTask ? existingTask.title : '';
      if (textareaDesc) textareaDesc.value = existingTask ? (existingTask.description || '') : '';
      if (inputEst) inputEst.value = existingTask ? (existingTask.estimatedHours || 3) : 3;
      if (selectPriority) selectPriority.value = existingTask ? existingTask.priority : 'medium';
      if (selectDifficulty) selectDifficulty.value = existingTask ? existingTask.difficulty : 'medium';
      if (inputDueDate) inputDueDate.value = existingTask ? (existingTask.dueDate || '') : '';
      if (this.taskFormSkillsList) {
        this.taskFormSkillsList.setItems(existingTask ? (existingTask.requiredSkills || []) : []);
      }

      // Populate phases
      if (selectPhase) {
        selectPhase.innerHTML = (project.phases || []).map(p => `
          <option value="${p.id}" ${((existingTask && existingTask.phaseId === p.id) || (!existingTask && phaseId === p.id)) ? 'selected' : ''}>
            ${this.escapeHtml(p.title)}
          </option>
        `).join('');
      }

      // Populate assignees & collaborators
      const memberOptions = `
        <option value="">暫不指派 (待分派)</option>
        ${(project.members || []).map(m => `
          <option value="${m.id}">${this.escapeHtml(m.name)} (${this.escapeHtml(m.role || '組員')})</option>
        `).join('')}
      `;
      if (selectAssignee) {
        selectAssignee.innerHTML = memberOptions;
        selectAssignee.value = existingTask ? (existingTask.assigneeId || '') : '';
      }

      const collabOptions = `
        <option value="">無協作者</option>
        ${(project.members || []).map(m => `
          <option value="${m.id}">${this.escapeHtml(m.name)} (${this.escapeHtml(m.role || '組員')})</option>
        `).join('')}
      `;
      if (selectCollab) {
        selectCollab.innerHTML = collabOptions;
        selectCollab.value = existingTask ? (existingTask.collaboratorId || '') : '';
      }

      if (aiOutput) {
        aiOutput.innerHTML = '點擊「運算最佳人選」系統將綜合評估組員專長技能等級、本週工時飽和度與個人學習目標，產出最均衡的推薦分派！';
      }
      if (overrideGroup) overrideGroup.classList.add('hidden');
      this.lastAiRecommendation = null;

      // Handle Task Deletion inside Form Modal (Rule 1)
      const btnFormDelete = document.getElementById('btn-form-delete-task');
      if (btnFormDelete) {
        if (existingTask) {
          btnFormDelete.style.display = 'inline-flex';
          btnFormDelete.onclick = async () => {
            if (confirm(`確定要永久刪除任務「${existingTask.title}」嗎？此操作將自資料庫中移除。`)) {
              try {
                await appState.deleteTask(existingTask.id);
                Modal.close('modal-task-form');
                Toast.success(`任務「${existingTask.title}」已成功刪除！`);
              } catch (err) {
                Toast.danger('刪除任務失敗！');
              }
            }
          };
        } else {
          btnFormDelete.style.display = 'none';
          btnFormDelete.onclick = null;
        }
      }

      Modal.open('modal-task-form');
    };

    window.openTaskModal = (task) => {
      this.currentTaskForDetail = task;
      this.renderTaskDetailContent(task);
      Modal.open('modal-task-detail');
    };

    window.openBlockerPromptModal = (task) => {
      this.currentTaskForBlocker = task;
      const idInput = document.getElementById('blocker-task-id');
      const reasonInput = document.getElementById('blocker-reason');
      const helpInput = document.getElementById('blocker-need-help');

      if (idInput) idInput.value = task.id;
      if (reasonInput) reasonInput.value = task.blocker ? task.blocker.reason : '';
      if (helpInput) helpInput.value = task.blocker ? task.blocker.needHelpWith : '';

      Modal.open('modal-blocker-prompt');
    };

    window.openPhaseModal = (phase = null) => {
      const modalTitle = document.getElementById('phase-modal-title');
      const hiddenId = document.getElementById('phase-form-id');
      const titleInput = document.getElementById('phase-form-title');
      const orderInput = document.getElementById('phase-form-order');

      if (modalTitle) modalTitle.innerHTML = phase ? '<span>✏️</span> 編輯分區名稱' : '<span>📁</span> 新增階段分區';
      if (hiddenId) hiddenId.value = phase ? phase.id : '';
      if (titleInput) titleInput.value = phase ? phase.title : '';
      if (orderInput) orderInput.value = phase ? phase.order : 1;

      Modal.open('modal-phase-form');
    };

    window.openMemberModal = (member = null) => {
      const modalTitle = document.getElementById('member-modal-title');
      const hiddenId = document.getElementById('member-form-id');
      const nameInput = document.getElementById('member-form-name');
      const capacityInput = document.getElementById('member-form-capacity');
      const roleInput = document.getElementById('member-form-role');
      const colorsPicker = document.getElementById('member-avatar-colors-picker');

      if (modalTitle) modalTitle.innerHTML = member ? '<span>✏️</span> 編輯組員檔案' : '<span>👤</span> 新增團隊組員';
      if (hiddenId) hiddenId.value = member ? member.id : '';
      if (nameInput) nameInput.value = member ? member.name : '';
      if (capacityInput) capacityInput.value = member ? (member.weeklyCapacityHours || 15) : 15;
      if (roleInput) roleInput.value = member ? (member.role || '') : '';

      if (this.memberSkillsList) {
        this.memberSkillsList.setItems(member && member.skills ? member.skills : []);
      }
      if (this.memberPrefsList) {
        this.memberPrefsList.setItems(member && member.workPreferences ? member.workPreferences : []);
      }
      if (this.memberGoalsList) {
        this.memberGoalsList.setItems(member && member.learningGoals ? member.learningGoals : []);
      }

      // Avatar colors picker
      if (colorsPicker) {
        const curColor = member ? member.avatarColor : PASTEL_AVATAR_COLORS[0];
        colorsPicker.innerHTML = PASTEL_AVATAR_COLORS.map(color => `
          <label style="cursor: pointer;">
            <input type="radio" name="member-avatar-color" value="${color}" ${color === curColor ? 'checked' : ''} style="display: none;">
            <div style="width: 24px; height: 24px; border-radius: 50%; background-color: ${color}; border: 2px solid ${color === curColor ? 'var(--text-main)' : 'transparent'};"></div>
          </label>
        `).join('');

        colorsPicker.querySelectorAll('label').forEach(label => {
          label.addEventListener('click', () => {
            colorsPicker.querySelectorAll('div').forEach(d => d.style.borderColor = 'transparent');
            label.querySelector('div').style.borderColor = 'var(--text-main)';
          });
        });
      }

      Modal.open('modal-member-form');
    };

    window.openInvisibleModal = () => {
      const project = appState.getActiveProject();
      if (!project) return;
      const selectMember = document.getElementById('inv-form-member');
      const inputDate = document.getElementById('inv-form-date');
      const activeMember = appState.getActiveMember();

      if (selectMember) {
        selectMember.innerHTML = (project.members || []).map(m => `
          <option value="${m.id}" ${activeMember && m.id === activeMember.id ? 'selected' : ''}>
            ${this.escapeHtml(m.name)}
          </option>
        `).join('');
      }

      const selectTask = document.getElementById('inv-form-task');
      if (selectTask) {
        selectTask.innerHTML = `
          <option value="">（未連結特定任務 / 一般專案支援）</option>
          ${(project.tasks || []).map(t => `
            <option value="${t.id}">[★${t.difficulty || 3}] ${this.escapeHtml(t.title)}</option>
          `).join('')}
        `;
      }

      if (inputDate) {
        inputDate.value = new Date().toISOString().split('T')[0];
      }

      Modal.open('modal-invisible-form');
    };

    window.openNoteModal = () => {
      Modal.open('modal-note-form');
    };

    window.openPersonalProfileModal = () => {
      const user = appState.currentUser || StorageService.getUserProfile();
      window.openMemberModal({
        id: user.id || 'me',
        name: user.name,
        role: user.role || '專案組員',
        avatarColor: user.avatarColor || '#6B8F77',
        weeklyCapacityHours: user.weeklyCapacityHours || 16,
        skills: user.skills || [],
        workPreferences: user.workPreferences || [],
        learningGoals: user.learningGoals || []
      });
    };

    window.openLoginModal = (mandatory = false) => {
      this.openLoginModal(mandatory);
    };
  }

  // --- Task Detail Drawer Rendering ---
  static renderTaskDetailContent(task) {
    const project = appState.getActiveProject();
    if (!project) return;

    const statusObj = TASK_STATUS[Object.keys(TASK_STATUS).find(k => TASK_STATUS[k].key === task.status)] || TASK_STATUS.TODO;
    const phase = (project.phases || []).find(p => p.id === task.phaseId);
    const assignee = (project.members || []).find(m => m.id === task.assigneeId);
    const collaborator = (project.members || []).find(m => m.id === task.collaboratorId);

    // Header info
    const statusBadge = document.getElementById('detail-task-status-badge');
    if (statusBadge) {
      statusBadge.className = `badge ${statusObj.badgeClass}`;
      statusBadge.textContent = statusObj.label;
    }
    const titleEl = document.getElementById('detail-task-title');
    if (titleEl) titleEl.textContent = task.title;

    document.getElementById('detail-task-phase').textContent = phase ? phase.title : '未指定';
    document.getElementById('detail-task-assignee').textContent = assignee ? assignee.name : '未指派';
    document.getElementById('detail-task-collaborator').textContent = collaborator ? collaborator.name : '無';
    document.getElementById('detail-task-hours').textContent = `${task.actualHours || 0} / ${task.estimatedHours || 2} hr`;
    document.getElementById('detail-task-due').textContent = task.dueDate || '無';
    document.getElementById('detail-task-desc').textContent = task.description || '無詳細說明';
    document.getElementById('detail-actual-hours-sum').textContent = task.actualHours || 0;

    // Task Lifecycle Status & Action Bar
    const lifecycleBar = document.getElementById('detail-task-lifecycle-bar');
    if (lifecycleBar) {
      if (task.status === 'backlog') {
        lifecycleBar.innerHTML = `
          <div style="display: flex; align-items: center; justify-content: space-between; padding: 0.75rem 1rem; background: var(--color-slate-light); border: 1px solid rgba(var(--color-slate-rgb), 0.2); border-radius: var(--radius-md);">
            <div style="font-size: 0.85rem; color: var(--color-slate-dark);">
              📌 目前處於<strong>「待分派」</strong>，尚未有人員接手。
            </div>
            <button class="btn btn-primary btn-sm" id="btn-detail-claim-task">
              🙋 由我接手此任務
            </button>
          </div>
        `;
        const btnClaim = document.getElementById('btn-detail-claim-task');
        if (btnClaim) {
          btnClaim.addEventListener('click', () => {
            task.assigneeId = appState.activeMemberId || (project.members && project.members[0] ? project.members[0].id : '');
            task.status = 'todo';
            appState.saveTask(task);
            const memberName = (project.members || []).find(m => m.id === task.assigneeId)?.name || '成員';
            Toast.success(`「${task.title}」已由 ${memberName} 接手，進入「待處理」！`);
            this.renderTaskDetailContent(task);
          });
        }
      } else if (task.status === 'todo') {
        lifecycleBar.innerHTML = `
          <div style="display: flex; align-items: center; justify-content: space-between; padding: 0.75rem 1rem; background: var(--color-lavender-light); border: 1px solid rgba(var(--color-lavender-rgb), 0.2); border-radius: var(--radius-md);">
            <div style="font-size: 0.85rem; color: var(--color-lavender-dark);">
              ⏳ 已由 <strong>${assignee ? assignee.name : '成員'}</strong> 接手，處於<strong>「待處理」</strong>。準備就緒即可開始！
            </div>
            <button class="btn btn-primary btn-sm" id="btn-detail-start-task" style="background-color: var(--color-apricot-dark);">
              🚀 開始進行任務
            </button>
          </div>
        `;
        const btnStart = document.getElementById('btn-detail-start-task');
        if (btnStart) {
          btnStart.addEventListener('click', () => {
            task.status = 'inprogress';
            appState.saveTask(task);
            Toast.success(`「${task.title}」已開始進行，進入「進行中」！🚀`);
            this.renderTaskDetailContent(task);
          });
        }
      } else if (task.status === 'inprogress') {
        lifecycleBar.innerHTML = `
          <div style="display: flex; align-items: center; justify-content: space-between; padding: 0.75rem 1rem; background: var(--color-apricot-light); border: 1px solid rgba(var(--color-apricot-rgb), 0.25); border-radius: var(--radius-md);">
            <div style="font-size: 0.85rem; color: var(--color-apricot-dark);">
              ⚡ 任務正在<strong>「進行中」</strong>。完成後請登記成果並提交給組員進行審核！
            </div>
            <button class="btn btn-secondary btn-sm" id="btn-detail-submit-review">
              📤 提交成果審核
            </button>
          </div>
        `;
        const btnSubmit = document.getElementById('btn-detail-submit-review');
        if (btnSubmit) {
          btnSubmit.addEventListener('click', () => {
            task.status = 'review';
            appState.saveTask(task);
            Toast.info(`「${task.title}」成果已提交，進入「待審核」等待其他成員審核！`);
            this.renderTaskDetailContent(task);
          });
        }
      } else if (task.status === 'review') {
        lifecycleBar.innerHTML = `
          <div style="display: flex; align-items: center; justify-content: space-between; padding: 0.75rem 1rem; background: var(--color-slate-light); border: 1px solid rgba(var(--color-slate-rgb), 0.25); border-radius: var(--radius-md);">
            <div style="font-size: 0.85rem; color: var(--color-slate-dark);">
              🛡️ 成果已提交，處於<strong>「待審核」</strong>。請其他組員於下方檢視成果並進行雙軌審核結案！
            </div>
            <span class="badge badge-slate">等待審核中</span>
          </div>
        `;
      } else if (task.status === 'done') {
        lifecycleBar.innerHTML = `
          <div style="padding: 0.65rem 1rem; background: var(--color-sage-light); border: 1px solid rgba(var(--color-sage-rgb), 0.25); border-radius: var(--radius-md); font-size: 0.85rem; color: var(--color-sage-dark); font-weight: 600;">
            ✓ 此任務已全員審核通過正式結案 🎉
          </div>
        `;
      } else {
        lifecycleBar.innerHTML = '';
      }
    }

    // Checklist
    const checklistList = document.getElementById('detail-checklist-list');
    const checklistCounter = document.getElementById('detail-checklist-counter');
    const items = task.checklist || [];
    const doneCount = items.filter(c => c.done).length;
    const progress = items.length > 0 ? Math.round((doneCount / items.length) * 100) : (task.progress || 0);

    if (checklistCounter) {
      checklistCounter.textContent = `${doneCount}/${items.length} (${progress}%)`;
    }

    if (checklistList) {
      if (items.length === 0) {
        checklistList.innerHTML = `<span style="font-size: 0.8rem; color: var(--text-muted);">尚未新增檢查項目</span>`;
      } else {
        checklistList.innerHTML = items.map((chk, index) => `
          <div class="checklist-item ${chk.done ? 'done' : ''}">
            <label class="form-check" style="flex: 1;">
              <input type="checkbox" class="chk-box" data-chk-id="${chk.id}" ${chk.done ? 'checked' : ''}>
              <span>${this.escapeHtml(chk.text)}</span>
            </label>
            <button class="btn-icon btn-sm btn-del-chk" data-chk-id="${chk.id}" title="刪除此項">✕</button>
          </div>
        `).join('');

        checklistList.querySelectorAll('.chk-box').forEach(cb => {
          cb.addEventListener('change', (e) => {
            const chkId = cb.dataset.chkId;
            const target = items.find(c => c.id === chkId);
            if (target) {
              target.done = cb.checked;
              this.updateChecklistProgress(task);
              appState.saveTask(task);
              this.renderTaskDetailContent(task);
            }
          });
        });

        checklistList.querySelectorAll('.btn-del-chk').forEach(btn => {
          btn.addEventListener('click', () => {
            const chkId = btn.dataset.chkId;
            task.checklist = task.checklist.filter(c => c.id !== chkId);
            this.updateChecklistProgress(task);
            appState.saveTask(task);
            this.renderTaskDetailContent(task);
          });
        });
      }
    }

    // Deliverables
    const delivList = document.getElementById('detail-deliverables-list');
    if (delivList) {
      const delivs = task.deliverables || [];
      if (delivs.length === 0) {
        delivList.innerHTML = `<span style="font-size: 0.8rem; color: var(--text-muted);">尚未登錄交付成果檔案或連結</span>`;
      } else {
        delivList.innerHTML = delivs.map(del => `
          <div style="display: flex; align-items: center; justify-content: space-between; padding: 0.5rem 0.75rem; background: var(--bg-subtle); border-radius: var(--radius-sm); font-size: 0.85rem;">
            <div>
              <strong>${this.escapeHtml(del.title)}</strong>
              <div style="font-size: 0.75rem; color: var(--text-muted);">${del.date || ''}</div>
            </div>
            <a href="${del.url}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">
              開啟連結 ↗
            </a>
          </div>
        `).join('');
      }
    }

    // Blocker Section
    const blockerSec = document.getElementById('detail-blocker-section');
    if (blockerSec) {
      if (task.status === 'blocked' && task.blocker) {
        blockerSec.innerHTML = `
          <div class="stuck-tasks-banner">
            <div style="font-weight: 600; color: var(--color-rose-dark); margin-bottom: 0.35rem;">
              ⚠️ 目前處於卡關求助狀態
            </div>
            <div style="font-size: 0.85rem; color: var(--text-main); margin-bottom: 0.25rem;">
              <strong>阻礙說明：</strong> ${this.escapeHtml(task.blocker.reason)}
            </div>
            ${task.blocker.needHelpWith ? `<div style="font-size: 0.85rem; color: var(--color-rose-dark);"><strong>所需支援：</strong> ${this.escapeHtml(task.blocker.needHelpWith)}</div>` : ''}
            <div style="margin-top: 0.75rem;">
              <button class="btn btn-primary btn-sm" id="btn-resolve-blocker" style="background-color: var(--color-sage-dark);">
                ✓ 阻礙已排除，解除卡關
              </button>
            </div>
          </div>
        `;

        const btnResolve = document.getElementById('btn-resolve-blocker');
        if (btnResolve) {
          btnResolve.addEventListener('click', () => {
            task.status = 'inprogress';
            if (task.blocker) task.blocker.resolved = true;
            appState.saveTask(task);
            Toast.success('卡關狀態已解除，任務回到進行中！');
            this.renderTaskDetailContent(task);
          });
        }
      } else {
        blockerSec.innerHTML = `
          <button class="btn btn-subtle btn-sm" id="btn-trigger-stuck-from-detail" style="color: var(--color-rose-dark);">
            ⚠️ 發起卡關求助
          </button>
        `;
        const btnStuck = document.getElementById('btn-trigger-stuck-from-detail');
        if (btnStuck) {
          btnStuck.addEventListener('click', () => {
            window.openBlockerPromptModal(task);
          });
        }
      }
    }

    // Two-track Review Panel visibility and permission enforcement
    const reviewPanel = document.getElementById('detail-review-panel');
    if (reviewPanel) {
      if (project.requireReview === false) {
        reviewPanel.style.display = 'none';
      } else {
        reviewPanel.style.display = 'block';

        const currentMember = appState.getActiveMember();
        const currentUserId = currentMember ? currentMember.id : (appState.currentUser?.id || '');
        const isTaskAssignee = task.assigneeId && (task.assigneeId === currentUserId || (appState.currentUser && task.assigneeId === appState.currentUser.id));

        const otherMembers = (project.members || []).filter(m => m.id !== task.assigneeId);
        const approvedReviewers = (task.reviews || []).filter(r => r.result === 'approved');
        const approvedMemberIds = new Set(approvedReviewers.map(r => r.reviewerId));
        const hasCurrentUserApproved = approvedMemberIds.has(currentUserId) || (currentMember && approvedMemberIds.has(currentMember.id));

        const feedbackInput = document.getElementById('review-feedback-input');
        const btnApprove = document.getElementById('btn-review-approve');
        const btnReject = document.getElementById('btn-review-reject');

        let noticeHtml = '';
        if (task.status === 'done') {
          noticeHtml = `
            <div style="font-size: 0.825rem; color: var(--color-sage-dark); padding: 0.5rem 0.75rem; background: var(--color-sage-light); border-radius: var(--radius-sm); margin-bottom: 0.75rem;">
              ✓ 此任務已由審核通過並正式結案！
            </div>
          `;
          if (feedbackInput) feedbackInput.disabled = true;
          if (btnApprove) btnApprove.disabled = true;
          if (btnReject) btnReject.disabled = true;
        } else if (task.status !== 'review') {
          noticeHtml = `
            <div style="font-size: 0.825rem; color: var(--text-muted); padding: 0.5rem 0.75rem; background: var(--bg-subtle); border-radius: var(--radius-sm); margin-bottom: 0.75rem;">
              ℹ️ 任務目前為「${TASK_STATUS[task.status]?.label || task.status}」，需完成實作並提交至「待審核」後，方可由其他成員進行成果審查。
            </div>
          `;
          if (feedbackInput) feedbackInput.disabled = true;
          if (btnApprove) btnApprove.disabled = true;
          if (btnReject) btnReject.disabled = true;
        } else if (isTaskAssignee) {
          // Rule 2: Cannot review own task!
          noticeHtml = `
            <div style="font-size: 0.825rem; color: #874d00; padding: 0.6rem 0.85rem; background: #fff8e6; border: 1px solid #ffd591; border-radius: var(--radius-sm); margin-bottom: 0.75rem;">
              ⚠️ <strong>您是此任務的主責人</strong>。依據協作規範，<strong>每個人只能審核別人的任務，不能審核自己的任務</strong>。<br>
              請邀請協作者、組長或其他組員檢閱成果並執行審核！
              <div style="margin-top: 0.35rem; color: var(--text-secondary);">
                目前審核進度：<strong>${approvedMemberIds.size} / ${Math.max(1, otherMembers.length)} 位其他成員審核通過</strong>
              </div>
            </div>
          `;
          if (feedbackInput) feedbackInput.disabled = true;
          if (btnApprove) {
            btnApprove.disabled = true;
            btnApprove.style.opacity = '0.45';
          }
          if (btnReject) {
            btnReject.disabled = true;
            btnReject.style.opacity = '0.45';
          }
        } else {
          // Current user is an eligible other member
          noticeHtml = `
            <div style="font-size: 0.825rem; padding: 0.5rem 0.75rem; background: var(--bg-subtle); border-radius: var(--radius-sm); margin-bottom: 0.75rem; display: flex; justify-content: space-between; align-items: center;">
              <div>
                審核進度：<strong>${approvedMemberIds.size} / ${Math.max(1, otherMembers.length)} 位其他成員審核通過</strong>
                ${otherMembers.length > 1 ? '<span style="color: var(--text-muted); font-size: 0.75rem; margin-left: 0.3rem;">(需全員審核通過自動結案)</span>' : ''}
              </div>
              ${hasCurrentUserApproved ? '<span class="badge badge-sage">您已審查通過 ✓</span>' : '<span class="badge badge-apricot">等待您的審核</span>'}
            </div>
          `;
          if (feedbackInput) feedbackInput.disabled = false;
          if (btnApprove) {
            btnApprove.disabled = false;
            btnApprove.style.opacity = '1';
          }
          if (btnReject) {
            btnReject.disabled = false;
            btnReject.style.opacity = '1';
          }
        }

        let reviewNoticeEl = reviewPanel.querySelector('#detail-review-permission-notice');
        if (!reviewNoticeEl) {
          reviewNoticeEl = document.createElement('div');
          reviewNoticeEl.id = 'detail-review-permission-notice';
          const header = reviewPanel.querySelector('.review-panel-header');
          if (header && header.nextElementSibling) {
            header.parentNode.insertBefore(reviewNoticeEl, header.nextElementSibling.nextElementSibling);
          } else {
            reviewPanel.prepend(reviewNoticeEl);
          }
        }
        reviewNoticeEl.innerHTML = noticeHtml;
      }
    }

    // Comments & Reviews list
    const commentsContainer = document.getElementById('detail-task-comments');
    if (commentsContainer) {
      const allEvents = [];
      (task.comments || []).forEach(c => allEvents.push({ type: 'comment', ...c }));
      (task.reviews || []).forEach(r => allEvents.push({ type: 'review', ...r }));

      allEvents.sort((a, b) => new Date(a.date) - new Date(b.date));

      if (allEvents.length === 0) {
        commentsContainer.innerHTML = `<span style="font-size: 0.8rem; color: var(--text-muted);">尚無討論留言或審查歷程</span>`;
      } else {
        commentsContainer.innerHTML = allEvents.map(evt => {
          if (evt.type === 'review') {
            const isApproved = evt.result === 'approved';
            return `
              <div style="padding: 0.6rem 0.85rem; border-radius: var(--radius-sm); font-size: 0.825rem; background: ${isApproved ? 'var(--color-sage-light)' : 'var(--color-rose-light)'}; border-left: 3px solid ${isApproved ? 'var(--color-sage)' : 'var(--color-rose)'};">
                <div style="display: flex; justify-content: space-between; margin-bottom: 0.2rem;">
                  <strong>${isApproved ? '✓ 審查通過結案' : '↩️ 審查退回修改'}</strong>
                  <span style="font-size: 0.725rem; color: var(--text-muted);">${formatDateTime(evt.date)}</span>
                </div>
                <div>${this.escapeHtml(evt.comment)}</div>
              </div>
            `;
          } else {
            const author = (project.members || []).find(m => m.id === evt.memberId);
            return `
              <div style="padding: 0.55rem 0.8rem; background: var(--bg-subtle); border-radius: var(--radius-sm); font-size: 0.825rem;">
                <div style="display: flex; justify-content: space-between; margin-bottom: 0.2rem;">
                  <strong style="color: var(--text-main);">${author ? this.escapeHtml(author.name) : '成員'}</strong>
                  <span style="font-size: 0.725rem; color: var(--text-muted);">${formatDateTime(evt.date)}</span>
                </div>
                <div>${this.escapeHtml(evt.text)}</div>
              </div>
            `;
          }
        }).join('');
      }
    }
  }

  static updateChecklistProgress(task) {
    if (!task.checklist || task.checklist.length === 0) return;
    const done = task.checklist.filter(c => c.done).length;
    task.progress = Math.round((done / task.checklist.length) * 100);
    if (task.progress === 100 && task.status === 'inprogress') {
      const project = appState.getActiveProject();
      if (project && project.requireReview) {
        task.status = 'review';
        Toast.info('所有檢查項均已勾選！任務已自動切換至「待審核」等待雙軌審核。');
      } else {
        task.status = 'done';
        Confetti.fire(60);
        Toast.success('所有檢查項已完成，任務結案！🎉');
      }
    }
  }

  static escapeHtml(str) {
    if (!str) return '';
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
}

// Bootstrap on DOM loaded
document.addEventListener('DOMContentLoaded', () => {
  App.init();
});
