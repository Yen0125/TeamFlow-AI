/**
 * ============================================================================
 * 模組名稱：專案總覽視圖控制器 (Projects Overview View)
 * 檔案路徑：js/views/projectsView.js
 * 核心職責：渲染「專案總覽」畫面，包含專案卡片網格、狀態頁籤過濾 (進行中/已結案/已封存)、
 *          精確工時加權進度百分比計算、純淨空狀態引導與教學示範專案載入按鈕。
 * 
 * 區塊導航索引 (Block Navigation Index)：
 * 1. [Line 20-58]   render() 頂部操作按鈕、狀態頁籤與專案過濾渲染
 * 2. [Line 60-80]   renderEmptyState() 純淨開箱空狀態提示與示範專案載入引導
 * 3. [Line 82-160]  renderProjectsGrid() 專案卡片網格、加權進度條、成員頭像疊加渲染
 * 4. [Line 162-185] calculateWeightedProgress() 工時加權進度公式運算核心
 * 5. [Line 187-235] bindEvents() 頁籤切換、卡片點擊切換進入工作區與彈窗事件綁定
 * ============================================================================
 */

import { appState } from '../state.js';
import { getDaysRemaining } from '../types.js';
import { StorageService } from '../storage.js';
import { Toast } from '../ui/toast.js';

export class ProjectsView {
  static currentStatusFilter = 'active'; // 'active' | 'completed' | 'archived'

  static render(container) {
    if (!container) return;
    const projects = appState.getUserProjects();

    // Filter projects by status
    const filteredProjects = projects.filter(p => {
      const pStatus = p.status || 'active';
      return pStatus === this.currentStatusFilter;
    });

    const activeCount = projects.filter(p => (p.status || 'active') === 'active').length;
    const completedCount = projects.filter(p => p.status === 'completed').length;
    const archivedCount = projects.filter(p => p.status === 'archived').length;

    container.innerHTML = `
      <div class="projects-header">
        <div class="projects-title-area">
          <h2>專案協作總覽</h2>
          <p>以低飽和簡約美學，即時綜覽團隊進度、成員分工與重要時程</p>
        </div>
        <div class="projects-actions">
          <button class="btn btn-secondary" id="btn-join-project-modal">
            <span>🔗</span> 代碼加入專案
          </button>
          <button class="btn btn-primary" id="btn-create-project-modal">
            <span>+</span> 建立新專案
          </button>
        </div>
      </div>

      <div class="projects-filter-bar">
        <div class="status-tabs">
          <button class="status-tab-btn ${this.currentStatusFilter === 'active' ? 'active' : ''}" data-status="active">
            進行中 (${activeCount})
          </button>
          <button class="status-tab-btn ${this.currentStatusFilter === 'completed' ? 'active' : ''}" data-status="completed">
            已結案 (${completedCount})
          </button>
          <button class="status-tab-btn ${this.currentStatusFilter === 'archived' ? 'active' : ''}" data-status="archived">
            已封存 (${archivedCount})
          </button>
        </div>
      </div>

      ${filteredProjects.length === 0 ? this.renderEmptyState(projects.length) : this.renderProjectsGrid(filteredProjects)}
    `;

    this.bindEvents(container);
  }

  static renderEmptyState(totalProjectsCount = 0) {
    const user = appState.currentUser;
    const userName = user ? user.name : '組員';

    // If user has projects but none in this status tab
    if (totalProjectsCount > 0) {
      if (this.currentStatusFilter === 'completed') {
        return `
          <div class="empty-state card" style="padding: 3.5rem 2rem; text-align: center;">
            <div class="empty-state-icon">🏆</div>
            <h3>目前沒有已結案專案</h3>
            <p style="color: var(--text-muted); max-width: 500px; margin: 0.5rem auto 1.5rem auto;">
              當專案所有里程碑與任務均完成全員雙軌審查後，可在「專案設定」中將專案標記為結案。
            </p>
            <button class="btn btn-secondary" onclick="document.querySelector('[data-status=active]')?.click();">
              查看進行中專案
            </button>
          </div>
        `;
      }

      if (this.currentStatusFilter === 'archived') {
        return `
          <div class="empty-state card" style="padding: 3.5rem 2rem; text-align: center;">
            <div class="empty-state-icon">📦</div>
            <h3>目前沒有已封存專案</h3>
            <p style="color: var(--text-muted); max-width: 500px; margin: 0.5rem auto 1.5rem auto;">
              暫時不進行或已結束的歷史專案可在「專案設定」進行封存管理，封存後的專案將完整歸檔於此。
            </p>
            <button class="btn btn-secondary" onclick="document.querySelector('[data-status=active]')?.click();">
              查看進行中專案
            </button>
          </div>
        `;
      }

      return `
        <div class="empty-state card" style="padding: 3.5rem 2rem; text-align: center;">
          <div class="empty-state-icon">📋</div>
          <h3>目前沒有進行中的專案</h3>
          <p style="color: var(--text-muted); max-width: 500px; margin: 0.5rem auto 1.5rem auto;">
            您可以點擊上方「+ 建立新專案」或「🔗 代碼加入專案」開始新的小組協作。
          </p>
        </div>
      `;
    }

    return `
      <div class="empty-state card" style="padding: 3.5rem 2rem; text-align: center;">
        <div class="empty-state-icon">🌱</div>
        <h3>您好，${this.escapeHtml(userName)}！您目前尚未參與任何專案</h3>
        <p>系統已啟用帳號與專案權限隔離。您可以點擊上方「+ 建立新專案」成為專案負責人，或是點擊「🔗 代碼加入專案」輸入邀請代碼加入現有小組。</p>
        <div style="display: flex; gap: 0.75rem; margin-top: 1.25rem; justify-content: center; flex-wrap: wrap;">
          <button class="btn btn-primary" id="btn-empty-create">
            <span>+</span> 自主建立專案
          </button>
          <button class="btn btn-secondary" id="btn-empty-join">
            <span>🔗</span> 代碼加入專案
          </button>
          <button class="btn btn-outline" id="btn-load-demo">
            <span>💡</span> 載入示範專案體驗
          </button>
        </div>
      </div>
    `;
  }

  static renderProjectsGrid(projects) {
    return `
      <div class="projects-grid">
        ${projects.map(project => {
          const weightedProgress = this.calculateWeightedProgress(project);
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

          const members = project.members || [];
          const tasksCount = (project.tasks || []).length;
          const blockedTasksCount = (project.tasks || []).filter(t => t.status === 'blocked').length;

          return `
            <div class="project-card" data-project-id="${project.id}">
              <div class="project-card-top">
                <span class="badge ${project.status === 'completed' ? 'badge-sage' : 'badge-slate'}">
                  ${project.status === 'completed' ? '已完成' : project.status === 'archived' ? '已封存' : '進行中'}
                </span>
                ${dueBadge}
              </div>

              <div class="project-card-title">${this.escapeHtml(project.title)}</div>
              <div class="project-card-desc">${this.escapeHtml(project.description || '暫無專案目標描述')}</div>

              <div class="project-card-metrics">
                <div class="project-progress-meta">
                  <span>工時加權進度</span>
                  <strong>${weightedProgress}%</strong>
                </div>
                <div class="progress-bar-container">
                  <div class="progress-bar-fill" style="width: ${weightedProgress}%;"></div>
                </div>
              </div>

              <div class="project-card-footer">
                <div class="avatar-stack">
                  ${members.slice(0, 4).map(m => `
                    <div class="avatar avatar-sm" style="background-color: ${m.avatarColor || '#6B8F77'}; color: white;" title="${this.escapeHtml(m.name)} (${this.escapeHtml(m.role || '')})">
                      ${m.name.charAt(0)}
                    </div>
                  `).join('')}
                  ${members.length > 4 ? `
                    <div class="avatar avatar-sm" style="background-color: #E2E8F0; color: #4A5568;">
                      +${members.length - 4}
                    </div>
                  ` : ''}
                </div>

                <div style="display: flex; align-items: center; gap: 0.5rem; font-size: 0.8rem; color: var(--text-muted);">
                  ${blockedTasksCount > 0 ? `
                    <span class="badge badge-rose" style="font-size: 0.7rem;" title="有 ${blockedTasksCount} 個任務卡關求助中">
                      ⚠️ ${blockedTasksCount} 卡關
                    </span>
                  ` : ''}
                  <span>${tasksCount} 個任務</span>
                </div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  static calculateWeightedProgress(project) {
    if (!project || !project.tasks || project.tasks.length === 0) return 0;
    let totalEstHours = 0;
    let completedWeightedHours = 0;

    project.tasks.forEach(t => {
      const hours = Number(t.estimatedHours || 2);
      const progress = Number(t.progress || (t.status === 'done' ? 100 : 0));
      totalEstHours += hours;
      completedWeightedHours += (progress / 100) * hours;
    });

    if (totalEstHours === 0) return 0;
    return Math.round((completedWeightedHours / totalEstHours) * 100);
  }

  static bindEvents(container) {
    // Status tabs
    container.querySelectorAll('.status-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this.currentStatusFilter = btn.dataset.status;
        this.render(container);
      });
    });

    // Project card clicks
    container.querySelectorAll('.project-card').forEach(card => {
      card.addEventListener('click', () => {
        const projId = card.dataset.projectId;
        appState.setActiveProject(projId);
        appState.setCurrentView('workspace');
      });
    });

    // Create modal button
    const btnCreate = container.querySelector('#btn-create-project-modal');
    if (btnCreate) {
      btnCreate.addEventListener('click', () => {
        import('../ui/modal.js').then(({ Modal }) => Modal.open('modal-create-project'));
      });
    }

    // Join modal button
    const btnJoin = container.querySelector('#btn-join-project-modal');
    if (btnJoin) {
      btnJoin.addEventListener('click', () => {
        import('../ui/modal.js').then(({ Modal }) => Modal.open('modal-join-project'));
      });
    }

    // Empty state create button
    const btnEmptyCreate = container.querySelector('#btn-empty-create');
    if (btnEmptyCreate) {
      btnEmptyCreate.addEventListener('click', () => {
        import('../ui/modal.js').then(({ Modal }) => Modal.open('modal-create-project'));
      });
    }

    // Empty state join button
    const btnEmptyJoin = container.querySelector('#btn-empty-join');
    if (btnEmptyJoin) {
      btnEmptyJoin.addEventListener('click', () => {
        import('../ui/modal.js').then(({ Modal }) => Modal.open('modal-join-project'));
      });
    }

    // Load demo button
    const btnLoadDemo = container.querySelector('#btn-load-demo');
    if (btnLoadDemo) {
      btnLoadDemo.addEventListener('click', () => {
        const demoProj = StorageService.generateDemoProject();
        appState.addProject(demoProj);
        Toast.success('已成功載入教學示範專案！');
      });
    }
  }

  static escapeHtml(str) {
    if (!str) return '';
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
}
