/**
 * ============================================================================
 * 模組名稱：專案工作區 - 儀表板視圖控制器 (Dashboard View)
 * 檔案路徑：js/views/dashboardView.js
 * 核心職責：計算總體工時加權進度、總累計與預估工時、置頂呈現卡關求助專區 (含前往支援通道)、
 *          組員每週工時負載飽和度分佈圖、時程逾期告警，以及 AI 分工推薦歷程日誌。
 * 
 * 區塊導航索引 (Block Navigation Index)：
 * 1. [Line 20-80]   render() 核心工時指標、卡關任務過濾與組員負荷比率試算
 * 2. [Line 82-145]  四大核心統計指標卡 (加權進度、預估/實際工時、卡關求助數、逾期數)
 * 3. [Line 147-195] 置頂卡關求助專區橫幅 (Stuck Tasks Banner) 與「🤝 前往支援」按鈕
 * 4. [Line 197-245] 組員工作量與負載分佈條狀圖 (超過 80% 警告、100% 危險警示)
 * 5. [Line 247-290] 時程警示清單 (已逾期標記、3 天內即將到期提醒)
 * 6. [Line 292-340] AI 智慧分工建議歷史紀錄 Log (推薦理由、適配度、微調原因)
 * 7. [Line 342-370] bindEvents() 前往支援與時程告警點擊開啟任務詳細彈窗
 * ============================================================================
 */

import { appState } from '../state.js';
import { getDaysRemaining, formatDate, formatDateTime } from '../types.js';
import { Modal } from '../ui/modal.js';
import { Toast } from '../ui/toast.js';

export class DashboardView {
  static render(container) {
    if (!container) return;
    const project = appState.getActiveProject();

    if (!project) {
      container.innerHTML = `<div class="empty-state card"><p>請先選擇一個專案。</p></div>`;
      return;
    }

    const tasks = project.tasks || [];
    const members = project.members || [];

    // Calculate metrics
    let totalEstHours = 0;
    let totalActualHours = 0;
    let completedWeightedHours = 0;
    let blockedTasks = [];
    let overdueTasks = [];
    let upcomingTasks = [];

    const now = new Date();
    tasks.forEach(task => {
      const est = Number(task.estimatedHours || 2);
      const actual = Number(task.actualHours || 0);
      const progress = Number(task.progress || (task.status === 'done' ? 100 : 0));

      totalEstHours += est;
      totalActualHours += actual;
      completedWeightedHours += (progress / 100) * est;

      if (task.status === 'blocked') {
        blockedTasks.push(task);
      }

      if (task.dueDate && task.status !== 'done') {
        const days = getDaysRemaining(task.dueDate);
        if (days !== null) {
          if (days < 0) {
            overdueTasks.push({ ...task, days });
          } else if (days <= 3) {
            upcomingTasks.push({ ...task, days });
          }
        }
      }
    });

    const weightedProgress = totalEstHours > 0 
      ? Math.round((completedWeightedHours / totalEstHours) * 100) 
      : 0;

    const completedTasksCount = tasks.filter(t => t.status === 'done').length;

    // Workload calculation for each member
    const memberWorkloads = members.map(m => {
      let assignedHours = 0;
      let activeTasksCount = 0;

      tasks.forEach(t => {
        if (t.status !== 'done') {
          if (t.assigneeId === m.id) {
            assignedHours += Number(t.estimatedHours || 2);
            activeTasksCount++;
          } else if (t.collaboratorId === m.id) {
            assignedHours += Number((t.estimatedHours || 2) * 0.4);
          }
        }
      });

      const capacity = Number(m.weeklyCapacityHours || 15);
      const ratio = Math.round((assignedHours / capacity) * 100);

      return {
        member: m,
        assignedHours: Math.round(assignedHours * 10) / 10,
        capacity,
        activeTasksCount,
        ratio
      };
    });

    container.innerHTML = `
      <!-- Stats Cards Row -->
      <div class="stat-cards-row">
        <div class="stat-card">
          <div class="stat-card-icon" style="background: var(--color-sage-light); color: var(--color-sage-dark);">
            🎯
          </div>
          <div class="stat-card-content">
            <h4>工時加權進度</h4>
            <div class="stat-card-value">${weightedProgress}%</div>
            <div class="stat-card-sub">已結案 ${completedTasksCount} / ${tasks.length} 任務</div>
          </div>
        </div>

        <div class="stat-card">
          <div class="stat-card-icon" style="background: var(--color-slate-light); color: var(--color-slate-dark);">
            ⏱️
          </div>
          <div class="stat-card-content">
            <h4>預估 / 實際工時</h4>
            <div class="stat-card-value">${Math.round(totalActualHours)} <span style="font-size: 0.9rem; font-weight: normal; color: var(--text-muted);">/ ${totalEstHours} hr</span></div>
            <div class="stat-card-sub">累計投入工時比例</div>
          </div>
        </div>

        <div class="stat-card">
          <div class="stat-card-icon" style="background: var(--color-rose-light); color: var(--color-rose-dark);">
            🆘
          </div>
          <div class="stat-card-content">
            <h4>卡關求助</h4>
            <div class="stat-card-value" style="color: ${blockedTasks.length > 0 ? 'var(--color-rose-dark)' : 'var(--text-main)'};">
              ${blockedTasks.length}
            </div>
            <div class="stat-card-sub">亟需組員支援通道</div>
          </div>
        </div>

        <div class="stat-card">
          <div class="stat-card-icon" style="background: var(--color-apricot-light); color: var(--color-apricot-dark);">
            ⏳
          </div>
          <div class="stat-card-content">
            <h4>即將到期 / 逾期</h4>
            <div class="stat-card-value">${upcomingTasks.length + overdueTasks.length}</div>
            <div class="stat-card-sub">逾期 ${overdueTasks.length} 項 · 3天內到期 ${upcomingTasks.length} 項</div>
          </div>
        </div>
      </div>

      <!-- Stuck/Blocked Tasks Spotlight Section -->
      ${blockedTasks.length > 0 ? `
        <div class="stuck-tasks-banner pulse-stuck">
          <div class="stuck-header">
            <h4>
              <span>⚠️</span> 卡關求助專區 (共 ${blockedTasks.length} 項任務受阻)
            </h4>
            <span style="font-size: 0.8rem; color: var(--color-rose-dark);">隨時支援彼此，消除進度瓶頸</span>
          </div>

          <div style="display: flex; flex-direction: column; gap: 0.5rem;">
            ${blockedTasks.map(t => {
              const assignee = members.find(m => m.id === t.assigneeId);
              return `
                <div class="stuck-item-card">
                  <div class="stuck-item-info">
                    <div style="display: flex; align-items: center; gap: 0.5rem; margin-bottom: 0.2rem;">
                      <h5>${this.escapeHtml(t.title)}</h5>
                      <span class="badge badge-rose">卡關求助</span>
                      ${assignee ? `<span style="font-size: 0.75rem; color: var(--text-secondary);">負責人：${this.escapeHtml(assignee.name)}</span>` : ''}
                    </div>
                    <div class="stuck-item-reason">
                      <strong>阻礙說明：</strong> ${this.escapeHtml(t.blocker ? t.blocker.reason : '未註明')}
                      ${t.blocker && t.blocker.needHelpWith ? `<br><strong>所需支援：</strong> ${this.escapeHtml(t.blocker.needHelpWith)}` : ''}
                    </div>
                  </div>
                  <div>
                    <button class="btn btn-primary btn-sm btn-support-task" data-task-id="${t.id}" style="background-color: var(--color-rose-dark);">
                      🤝 前往支援
                    </button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      ` : ''}

      <!-- Main Dashboard Grid -->
      <div class="dashboard-grid">
        <!-- Left: Workload & Capacity -->
        <div class="col-span-6">
          <div class="card" style="height: 100%;">
            <div class="card-header">
              <h3>組員工作量與負載分佈</h3>
              <span style="font-size: 0.8rem; color: var(--text-muted);">本週工時飽和度分析</span>
            </div>

            <div style="display: flex; flex-direction: column;">
              ${memberWorkloads.length === 0 ? '<p style="color: var(--text-muted); font-size: 0.85rem;">尚無組員資料，請先新增組員。</p>' : ''}
              ${memberWorkloads.map(item => {
                let statusClass = '';
                if (item.ratio > 100) statusClass = 'danger';
                else if (item.ratio > 80) statusClass = 'warning';

                return `
                  <div class="workload-item">
                    <div class="workload-info">
                      <div class="workload-user">
                        <div class="avatar avatar-sm" style="background-color: ${item.member.avatarColor || '#6B8F77'}; color: white;">
                          ${item.member.name.charAt(0)}
                        </div>
                        <span>${this.escapeHtml(item.member.name)}</span>
                        <span style="font-size: 0.75rem; color: var(--text-muted);">(${this.escapeHtml(item.member.role || '成員')})</span>
                      </div>
                      <div class="workload-numbers">
                        <strong>${item.assignedHours} hr</strong> / 週額度 ${item.capacity} hr (${item.ratio}%)
                      </div>
                    </div>
                    <div class="progress-bar-container">
                      <div class="progress-bar-fill ${statusClass}" style="width: ${Math.min(100, item.ratio)}%;"></div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        </div>

        <!-- Right: Urgent & Overdue Timeline Alerts -->
        <div class="col-span-6">
          <div class="card" style="height: 100%;">
            <div class="card-header">
              <h3>時程警示與即將到期</h3>
              <span class="badge badge-apricot">${overdueTasks.length + upcomingTasks.length} 項需注意</span>
            </div>

            <div style="display: flex; flex-direction: column; gap: 0.6rem;">
              ${overdueTasks.length === 0 && upcomingTasks.length === 0 ? `
                <div style="text-align: center; padding: 2rem; color: var(--text-muted); font-size: 0.85rem;">
                  🎉 目前無逾期或急迫任務，時程掌控極佳！
                </div>
              ` : ''}

              ${overdueTasks.map(t => `
                <div class="task-row" data-task-id="${t.id}" style="display: flex; align-items: center; justify-content: space-between; padding: 0.65rem 0.85rem; border-left: 3px solid var(--color-rose);">
                  <div>
                    <div style="font-weight: 500; font-size: 0.875rem;">${this.escapeHtml(t.title)}</div>
                    <div style="font-size: 0.75rem; color: var(--color-rose-dark);">截止日：${t.dueDate} (已逾期 ${Math.abs(t.days)} 天)</div>
                  </div>
                  <span class="badge badge-rose">逾期</span>
                </div>
              `).join('')}

              ${upcomingTasks.map(t => `
                <div class="task-row" data-task-id="${t.id}" style="display: flex; align-items: center; justify-content: space-between; padding: 0.65rem 0.85rem; border-left: 3px solid var(--color-apricot);">
                  <div>
                    <div style="font-weight: 500; font-size: 0.875rem;">${this.escapeHtml(t.title)}</div>
                    <div style="font-size: 0.75rem; color: var(--color-apricot-dark);">截止日：${t.dueDate} (${t.days === 0 ? '今日截止' : `剩餘 ${t.days} 天`})</div>
                  </div>
                  <span class="badge badge-apricot">近到期</span>
                </div>
              `).join('')}
            </div>
          </div>
        </div>

        <!-- Full width: AI Allocation History Log -->
        <div class="col-span-12">
          <div class="card">
            <div class="card-header">
              <h3>AI 智慧分工建議歷史歷程 Log</h3>
              <span style="font-size: 0.8rem; color: var(--text-muted);">透明記錄演算法推薦依據與團隊微調原因</span>
            </div>

            ${(project.aiRecommendationLogs && project.aiRecommendationLogs.length > 0) ? `
              <div style="display: flex; flex-direction: column; gap: 0.6rem;">
                ${project.aiRecommendationLogs.slice(0, 5).map(log => `
                  <div style="background: var(--bg-subtle); padding: 0.85rem 1rem; border-radius: var(--radius-md); font-size: 0.85rem; border-left: 3px solid var(--color-sage);">
                    <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 0.35rem;">
                      <strong>${this.escapeHtml(log.taskTitle)}</strong>
                      <span style="font-size: 0.75rem; color: var(--text-muted);">${formatDateTime(log.timestamp)}</span>
                    </div>
                    <div style="color: var(--text-secondary); margin-bottom: 0.25rem;">
                      推薦主責：<strong style="color: var(--color-sage-dark);">${this.escapeHtml(log.suggestedAssignee)}</strong> (匹配度 ${log.matchScore}%)
                      ${log.suggestedCollaborator ? ` · 協作者：<strong>${this.escapeHtml(log.suggestedCollaborator)}</strong>` : ''}
                      ${log.actualAssignee && log.actualAssignee !== log.suggestedAssignee ? ` ➜ 實際指派：<span style="color: var(--color-apricot-dark);">${this.escapeHtml(log.actualAssignee)}</span>` : ''}
                    </div>
                    <div style="font-size: 0.8rem; color: var(--text-muted);">${this.escapeHtml(log.rationale)}</div>
                    ${log.gapWarning ? `<div style="font-size: 0.75rem; color: var(--color-rose-dark); margin-top: 0.2rem;">⚠️ ${this.escapeHtml(log.gapWarning)}</div>` : ''}
                    ${log.overrideReason ? `<div style="font-size: 0.75rem; color: var(--color-apricot-dark); margin-top: 0.2rem;">✏️ 團隊微調原因：${this.escapeHtml(log.overrideReason)}</div>` : ''}
                  </div>
                `).join('')}
              </div>
            ` : `
              <div style="text-align: center; padding: 2rem; color: var(--text-muted); font-size: 0.85rem;">
                尚無 AI 分工建議歷程。在建立或編輯任務時，點擊「AI 智慧分工建議」即可產出推薦並記錄於此！
              </div>
            `}
          </div>
        </div>
      </div>
    `;

    this.bindEvents(container);
  }

  static bindEvents(container) {
    // Click on support button opens the task modal directly
    container.querySelectorAll('.btn-support-task').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const taskId = btn.dataset.taskId;
        const project = appState.getActiveProject();
        const task = (project.tasks || []).find(t => t.id === taskId);
        if (task) {
          window.openTaskModal(task);
        }
      });
    });

    // Click on task alert item opens the task modal
    container.querySelectorAll('.task-row').forEach(row => {
      row.addEventListener('click', () => {
        const taskId = row.dataset.taskId;
        const project = appState.getActiveProject();
        const task = (project.tasks || []).find(t => t.id === taskId);
        if (task) {
          window.openTaskModal(task);
        }
      });
    });
  }

  static escapeHtml(str) {
    if (!str) return '';
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
}
