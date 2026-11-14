/**
 * ============================================================================
 * 模組名稱：個人中心視圖控制器 (Personal Center View)
 * 檔案路徑：js/views/personalView.js
 * 核心職責：渲染個人專長檔案與學習目標卡片、跨專案彙整「我的主責任務」與「我協作的任務」清單，
 *          並支援點擊任務卡片一鍵導航至該專案工作區並開啟任務詳情抽屜。
 * 
 * 區塊導航索引 (Block Navigation Index)：
 * 1. [Line 20-50]  render() 當前操作者身分資料解析與跨專案任務過濾 (myLeadTasks, myCollabTasks)
 * 2. [Line 52-95]  個人概覽卡片 (.personal-hero-card, 角色、每週可用工時、專長星級標籤)
 * 3. [Line 97-140] 跨專案主責任務欄與協作任務欄 (.personal-tasks-grid)
 * 4. [Line 142-175]renderPersonalTaskItem() 個別跨專案任務卡片 (所屬專案標籤、截止倒數)
 * 5. [Line 177-205]bindEvents() 點擊任務自動切換活動專案並開啟任務 Modal、編輯個人檔案入口
 * ============================================================================
 */

import { appState } from '../state.js';
import { TASK_STATUS, TASK_PRIORITY, getDaysRemaining } from '../types.js';
import { StorageService } from '../storage.js';
import { Toast } from '../ui/toast.js';

export class PersonalView {
  static render(container) {
    if (!container) return;
    const currentUser = appState.currentUser;
    if (!currentUser) {
      container.innerHTML = `
        <div class="empty-state card" style="padding: 3rem 2rem; text-align: center;">
          <div class="empty-state-icon">🔒</div>
          <h3>尚未登入帳號</h3>
          <p>請先登入組員帳號以檢視個人檔案與跨專案任務。</p>
          <button class="btn btn-primary" id="btn-personal-login" style="margin-top: 1rem;">
            <span>🔑</span> 立即登入
          </button>
        </div>
      `;
      const btnLogin = container.querySelector('#btn-personal-login');
      if (btnLogin) {
        btnLogin.addEventListener('click', () => {
          import('../ui/modal.js').then(({ Modal }) => Modal.open('modal-login'));
        });
      }
      return;
    }

    const activeMember = appState.getActiveMember();
    const currentName = currentUser.name;
    const currentRole = activeMember?.role || currentUser.role || '專案組員';
    const currentCapacity = activeMember?.weeklyCapacityHours || currentUser.weeklyCapacityHours || 15;
    const currentSkills = activeMember?.skills || currentUser.skills || [];
    const currentGoals = activeMember?.learningGoals || currentUser.learningGoals || [];
    const avatarColor = activeMember?.avatarColor || currentUser.avatarColor || '#6B8F77';

    // Cross-project aggregation only for projects the user participates in
    const userProjects = appState.getUserProjects();
    let myLeadTasks = [];
    let myCollabTasks = [];

    userProjects.forEach(proj => {
      (proj.tasks || []).forEach(task => {
        const isLead = (activeMember && task.assigneeId === activeMember.id) || 
                       (task.assigneeId === currentUser.id) ||
                       (task.assigneeId === currentUser.name);
        const isCollab = (activeMember && task.collaboratorId === activeMember.id) ||
                         (task.collaboratorId === currentUser.id) ||
                         (task.collaboratorId === currentUser.name);

        if (isLead) {
          myLeadTasks.push({ ...task, projectTitle: proj.title, projectId: proj.id });
        } else if (isCollab) {
          myCollabTasks.push({ ...task, projectTitle: proj.title, projectId: proj.id });
        }
      });
    });

    container.innerHTML = `
      <!-- Personal Hero Summary Card -->
      <div class="personal-hero-card">
        <div class="avatar avatar-lg" style="width: 64px; height: 64px; font-size: 1.5rem; background-color: ${avatarColor || '#6B8F77'}; color: white;">
          ${currentName.charAt(0)}
        </div>

        <div style="flex: 1;">
          <div style="display: flex; align-items: center; gap: 0.6rem; margin-bottom: 0.35rem;">
            <h2>${this.escapeHtml(currentName)}</h2>
            <span class="badge badge-sage">${this.escapeHtml(currentRole || '專案組員')}</span>
            <span class="badge badge-slate">每週可用 ${currentCapacity || 15} hr</span>
          </div>
          <p style="font-size: 0.85rem; color: var(--text-secondary);">
            當前操作者視角 · 跨專案彙整主責任務 (${myLeadTasks.length}) 與協作任務 (${myCollabTasks.length})
          </p>

          <div style="display: flex; gap: 0.5rem; margin-top: 0.75rem; flex-wrap: wrap;">
            ${(currentSkills || []).map(s => `
              <span class="skill-tag">
                ${this.escapeHtml(s.name)}
                <span style="color: var(--color-apricot);">${'★'.repeat(s.level || 3)}</span>
              </span>
            `).join('')}
          </div>
        </div>

        <div style="display: flex; flex-direction: column; gap: 0.5rem; align-items: flex-end;">
          <button class="btn btn-secondary btn-sm" id="btn-edit-personal-profile">
            ✏️ 編輯個人專長與學習目標
          </button>
          <button class="btn btn-sm btn-ghost btn-logout" id="btn-personal-logout" style="margin-left: 0;">
            <span>🚪</span> 登出此帳號
          </button>
        </div>
      </div>

      <!-- Cross-project Task Lists Grid -->
      <div class="personal-tasks-grid">
        <!-- My Lead Tasks Column -->
        <div class="card">
          <div class="card-header">
            <div>
              <h3>我的主責任務 (Primary Tasks)</h3>
              <p style="font-size: 0.8rem;">由您主導並需負責推動至結案的任務</p>
            </div>
            <span class="badge badge-sage">${myLeadTasks.length}</span>
          </div>

          <div style="display: flex; flex-direction: column; gap: 0.6rem;">
            ${myLeadTasks.length === 0 ? `
              <div style="text-align: center; padding: 2.5rem 1rem; color: var(--text-muted); font-size: 0.85rem;">
                目前尚無指派給您的主責任務。
              </div>
            ` : myLeadTasks.map(task => this.renderPersonalTaskItem(task)).join('')}
          </div>
        </div>

        <!-- My Collaborating Tasks Column -->
        <div class="card">
          <div class="card-header">
            <div>
              <h3>我協作的任務 (Collaborating Tasks)</h3>
              <p style="font-size: 0.8rem;">作為協同把關者、傳承或支援角色的任務</p>
            </div>
            <span class="badge badge-slate">${myCollabTasks.length}</span>
          </div>

          <div style="display: flex; flex-direction: column; gap: 0.6rem;">
            ${myCollabTasks.length === 0 ? `
              <div style="text-align: center; padding: 2.5rem 1rem; color: var(--text-muted); font-size: 0.85rem;">
                目前尚無指派給您的協作任務。
              </div>
            ` : myCollabTasks.map(task => this.renderPersonalTaskItem(task)).join('')}
          </div>
        </div>
      </div>
    `;

    this.bindEvents(container);
  }

  static renderPersonalTaskItem(task) {
    const statusObj = TASK_STATUS[Object.keys(TASK_STATUS).find(k => TASK_STATUS[k].key === task.status)] || TASK_STATUS.TODO;
    const daysLeft = getDaysRemaining(task.dueDate);
    let dueBadge = '';
    if (task.dueDate && task.status !== 'done') {
      if (daysLeft < 0) {
        dueBadge = `<span class="badge badge-rose" style="font-size: 0.7rem;">逾期 ${Math.abs(daysLeft)} 天</span>`;
      } else if (daysLeft <= 2) {
        dueBadge = `<span class="badge badge-apricot" style="font-size: 0.7rem;">${daysLeft === 0 ? '今日截止' : `${daysLeft} 天到期`}</span>`;
      }
    }

    return `
      <div class="task-row" data-task-id="${task.id}" data-project-id="${task.projectId}" style="padding: 0.85rem 1rem; border-radius: var(--radius-md); border: 1px solid var(--border-subtle); display: flex; flex-direction: column; gap: 0.4rem; cursor: pointer;">
        <div style="display: flex; align-items: center; justify-content: space-between;">
          <span style="font-size: 0.75rem; color: var(--text-muted); font-weight: 500;">
            📂 ${this.escapeHtml(task.projectTitle)}
          </span>
          <div style="display: flex; gap: 0.35rem; align-items: center;">
            <span class="badge ${statusObj.badgeClass}" style="font-size: 0.7rem;">${statusObj.label}</span>
            ${dueBadge}
          </div>
        </div>

        <div style="font-weight: 500; font-size: 0.9rem; color: var(--text-main);">
          ${this.escapeHtml(task.title)}
        </div>

        <div style="display: flex; align-items: center; justify-content: space-between; font-size: 0.75rem; color: var(--text-muted); margin-top: 0.2rem;">
          <span>進度：${task.progress || (task.status === 'done' ? 100 : 0)}% · ⏱️ ${task.estimatedHours || 2} hr</span>
          <span>截止：${task.dueDate || '未定'}</span>
        </div>
      </div>
    `;
  }

  static bindEvents(container) {
    // Click personal task navigates to that project and opens task modal
    container.querySelectorAll('.task-row').forEach(row => {
      row.addEventListener('click', () => {
        const projId = row.dataset.projectId;
        const taskId = row.dataset.taskId;

        appState.setActiveProject(projId);
        appState.setCurrentView('workspace');
        appState.setWorkspaceTab('tasks');

        setTimeout(() => {
          const proj = appState.getActiveProject();
          const task = (proj.tasks || []).find(t => t.id === taskId);
          if (task) {
            window.openTaskModal(task);
          }
        }, 150);
      });
    });

    // Edit personal profile button
    const btnEdit = container.querySelector('#btn-edit-personal-profile');
    if (btnEdit) {
      btnEdit.addEventListener('click', () => {
        window.openPersonalProfileModal();
      });
    }

    // Logout button
    const btnLogout = container.querySelector('#btn-personal-logout');
    if (btnLogout) {
      btnLogout.addEventListener('click', () => {
        appState.logout();
        Toast.info('已安全登出當前帳號！');
      });
    }
  }

  static escapeHtml(str) {
    if (!str) return '';
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
}
