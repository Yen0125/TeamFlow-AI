/**
 * ============================================================================
 * 模組名稱：專案工作區 - 個人任務管理視圖 (My Tasks View)
 * 檔案路徑：js/views/myTasksView.js
 * 核心職責：專為個人工作流打造的聚焦儀表板。將個人與協同任務依三組清晰分類：
 *          1.「待我處理」：我接手/指派給我的進行中或待處理任務，附快捷流轉操作。
 *          2.「待他人審核」：我提審之任務，具體列出專案中「誰已審核通過、誰尚未審核」。
 *          3.「需要審核」：其他組員提審等待我審核的任務，附一鍵核准與成果預覽。
 * 
 * 區塊導航索引 (Block Navigation Index)：
 * 1. [Line 25-80]   render() 主入口、取得當前成員與多維任務歸類
 * 2. [Line 82-160]  renderTodoSection() 待我處理任務卡片列表
 * 3. [Line 162-250] renderPendingOthersSection() 待他人審核（顯示成員審核狀態清單）
 * 4. [Line 252-330] renderNeedMyReviewSection() 需要審核（其他組員提審、快捷核准）
 * 5. [Line 332-410] bindEvents() 快捷開始、提審、審核核准與開啟彈窗
 * ============================================================================
 */

import { appState } from '../state.js';
import { TASK_STATUS, TASK_PRIORITY, TASK_DIFFICULTY, getDaysRemaining, formatDate } from '../types.js';
import { Toast } from '../ui/toast.js';

export class MyTasksView {
  static render(container) {
    if (!container) return;
    const project = appState.getActiveProject();

    if (!project) {
      container.innerHTML = `<div class="empty-state card"><p>請先選擇一個專案。</p></div>`;
      return;
    }

    const currentMember = appState.getActiveMember();
    const currentUserId = currentMember?.id || appState.currentUser?.id;
    const members = project.members || [];
    const tasks = project.tasks || [];

    // 1. 待我處理: 主責或接手，狀態為待處理、進行中、或卡關
    const todoTasks = tasks.filter(t => 
      t.assigneeId === currentUserId && 
      (t.status === 'todo' || t.status === 'inprogress' || t.status === 'blocked')
    );

    // 2. 待他人審核: 我主責提審，等待其他人審核
    const awaitingReviewTasks = tasks.filter(t => 
      t.assigneeId === currentUserId && 
      t.status === 'review'
    );

    // 3. 需要審核: 其他人主責提審，等待我及其他組員審核
    const needReviewTasks = tasks.filter(t => 
      t.assigneeId !== currentUserId && 
      t.status === 'review'
    );

    container.innerHTML = `
      <div class="my-tasks-container" style="display: flex; flex-direction: column; gap: 1.5rem;">
        <!-- 頂部概況 Banner -->
        <div class="card" style="padding: 1.25rem 1.5rem; background: linear-gradient(135deg, rgba(107, 143, 119, 0.08) 0%, rgba(139, 154, 175, 0.08) 100%); border-left: 4px solid var(--color-sage);">
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 1rem;">
            <div>
              <h3 style="font-size: 1.15rem; font-weight: 700; color: var(--text-primary); margin-bottom: 0.25rem; display: flex; align-items: center; gap: 0.5rem;">
                <span>👤</span> ${this.escapeHtml(currentMember?.name || appState.currentUser?.name || '我')} 的專案任務工作台
              </h3>
              <p style="font-size: 0.85rem; color: var(--text-muted);">
                清晰掌握您負責處理的各項進度、追蹤夥伴對您成果的審核狀態，並即時協審同組成員的成果。
              </p>
            </div>
            <div style="display: flex; gap: 0.75rem;">
              <div class="badge badge-sage" style="padding: 0.4rem 0.75rem; font-size: 0.85rem;">
                待我處理：<strong>${todoTasks.length}</strong>
              </div>
              <div class="badge badge-apricot" style="padding: 0.4rem 0.75rem; font-size: 0.85rem;">
                待他人審核：<strong>${awaitingReviewTasks.length}</strong>
              </div>
              <div class="badge badge-lavender" style="padding: 0.4rem 0.75rem; font-size: 0.85rem;">
                需要審核：<strong>${needReviewTasks.length}</strong>
              </div>
            </div>
          </div>
        </div>

        <!-- 三欄分組佈局 -->
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 1.5rem; align-items: start;">
          <!-- 1. 待我處理 -->
          <div class="my-tasks-section card" style="padding: 1.25rem;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem; padding-bottom: 0.75rem; border-bottom: 1px solid var(--border-color);">
              <h4 style="font-size: 1rem; font-weight: 700; color: var(--text-primary); display: flex; align-items: center; gap: 0.4rem;">
                <span style="color: var(--color-sage);">⚡</span> 待我處理
                <span class="badge badge-sage" style="font-size: 0.75rem;">${todoTasks.length}</span>
              </h4>
              <span style="font-size: 0.75rem; color: var(--text-muted);">需執行或已進行中</span>
            </div>
            ${this.renderTodoSection(todoTasks, project)}
          </div>

          <!-- 2. 待他人審核 -->
          <div class="my-tasks-section card" style="padding: 1.25rem;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem; padding-bottom: 0.75rem; border-bottom: 1px solid var(--border-color);">
              <h4 style="font-size: 1rem; font-weight: 700; color: var(--text-primary); display: flex; align-items: center; gap: 0.4rem;">
                <span style="color: var(--color-apricot);">⏳</span> 待他人審核
                <span class="badge badge-apricot" style="font-size: 0.75rem;">${awaitingReviewTasks.length}</span>
              </h4>
              <span style="font-size: 0.75rem; color: var(--text-muted);">成果已送出待組員核准</span>
            </div>
            ${this.renderPendingOthersSection(awaitingReviewTasks, members, project)}
          </div>

          <!-- 3. 需要審核 -->
          <div class="my-tasks-section card" style="padding: 1.25rem;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem; padding-bottom: 0.75rem; border-bottom: 1px solid var(--border-color);">
              <h4 style="font-size: 1rem; font-weight: 700; color: var(--text-primary); display: flex; align-items: center; gap: 0.4rem;">
                <span style="color: var(--color-lavender);">🔍</span> 需要審核
                <span class="badge badge-lavender" style="font-size: 0.75rem;">${needReviewTasks.length}</span>
              </h4>
              <span style="font-size: 0.75rem; color: var(--text-muted);">其他組員提交之成果</span>
            </div>
            ${this.renderNeedMyReviewSection(needReviewTasks, members, currentUserId, project)}
          </div>
        </div>
      </div>
    `;

    this.bindEvents(container, project);
  }

  // 1. 待我處理任務卡片列表
  static renderTodoSection(tasks, project) {
    if (tasks.length === 0) {
      return `
        <div class="empty-state" style="padding: 2.5rem 1rem; text-align: center;">
          <div style="font-size: 2rem; margin-bottom: 0.5rem; opacity: 0.6;">🎉</div>
          <p style="font-size: 0.9rem; color: var(--text-muted);">目前沒有待您處理的任務！</p>
          <p style="font-size: 0.8rem; color: var(--text-muted); margin-top: 0.25rem;">可前往「進度看板」或「任務清單」接手新委託。</p>
        </div>
      `;
    }

    return `
      <div style="display: flex; flex-direction: column; gap: 0.85rem;">
        ${tasks.map(task => {
          const phase = (project.phases || []).find(p => p.id === task.phaseId);
          const daysLeft = getDaysRemaining(task.dueDate);
          let dueBadge = '';
          if (daysLeft !== null) {
            if (daysLeft < 0) dueBadge = `<span class="badge badge-rose" style="font-size: 0.7rem;">逾期 ${Math.abs(daysLeft)} 天</span>`;
            else if (daysLeft === 0) dueBadge = `<span class="badge badge-apricot" style="font-size: 0.7rem;">今日到期</span>`;
            else dueBadge = `<span class="badge badge-slate" style="font-size: 0.7rem;">剩餘 ${daysLeft} 天</span>`;
          }

          let actionBtn = '';
          if (task.status === 'todo') {
            actionBtn = `<button class="btn btn-primary btn-sm btn-action-start" data-task-id="${task.id}">🚀 開始進行</button>`;
          } else if (task.status === 'inprogress') {
            actionBtn = `<button class="btn btn-secondary btn-sm btn-action-submit" data-task-id="${task.id}">📤 提請審核</button>`;
          } else if (task.status === 'blocked') {
            actionBtn = `<button class="btn btn-rose btn-sm btn-action-resolve" data-task-id="${task.id}">🛠️ 排除障礙</button>`;
          }

          const statusBadge = task.status === 'blocked'
            ? `<span class="badge badge-rose" style="font-size: 0.7rem;">🚨 卡關</span>`
            : task.status === 'inprogress'
            ? `<span class="badge badge-sage" style="font-size: 0.7rem;">進行中</span>`
            : `<span class="badge badge-slate" style="font-size: 0.7rem;">待處理</span>`;

          return `
            <div class="task-card-mini card" data-task-id="${task.id}" style="padding: 1rem; cursor: pointer; border: 1px solid var(--border-color); transition: all 0.2s ease;">
              <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 0.5rem; margin-bottom: 0.4rem;">
                <div style="font-weight: 600; font-size: 0.95rem; color: var(--text-primary);">
                  ${this.escapeHtml(task.title)}
                </div>
                <div>${statusBadge}</div>
              </div>

              <div style="font-size: 0.8rem; color: var(--text-muted); margin-bottom: 0.6rem; display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap;">
                <span>📁 ${this.escapeHtml(phase?.title || '未分區')}</span>
                <span>⏱️ ${task.estimatedHours || 2} 小時</span>
                <span>★${task.difficulty || 3}</span>
                ${dueBadge}
              </div>

              ${task.blocker && !task.blocker.resolved ? `
                <div style="padding: 0.4rem 0.6rem; border-radius: var(--radius-sm); background-color: rgba(224, 112, 112, 0.1); color: var(--color-rose-dark); font-size: 0.75rem; margin-bottom: 0.6rem;">
                  <strong>卡關原因：</strong>${this.escapeHtml(task.blocker.reason || '遭遇阻礙')}
                </div>
              ` : ''}

              <div style="display: flex; justify-content: flex-end; align-items: center; gap: 0.5rem; margin-top: 0.5rem;" onclick="event.stopPropagation();">
                ${actionBtn}
                <button class="btn btn-subtle btn-sm btn-view-detail" data-task-id="${task.id}">詳情</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  // 2. 待他人審核（顯示具體誰審核了誰沒審核）
  static renderPendingOthersSection(tasks, members, project) {
    if (tasks.length === 0) {
      return `
        <div class="empty-state" style="padding: 2.5rem 1rem; text-align: center;">
          <div style="font-size: 2rem; margin-bottom: 0.5rem; opacity: 0.6;">📋</div>
          <p style="font-size: 0.9rem; color: var(--text-muted);">目前沒有等待他人審核的任務。</p>
          <p style="font-size: 0.8rem; color: var(--text-muted); margin-top: 0.25rem;">完成任務並提審後，將在此即時追蹤組員核准進度。</p>
        </div>
      `;
    }

    return `
      <div style="display: flex; flex-direction: column; gap: 0.85rem;">
        ${tasks.map(task => {
          const phase = (project.phases || []).find(p => p.id === task.phaseId);
          // 除主責人以外的其他組員
          const otherMembers = members.filter(m => m.id !== task.assigneeId);
          const reviews = task.reviews || [];

          // 計算誰審核通過、誰尚未審核
          const approvedMemberIds = new Set(
            reviews.filter(r => r.result === 'approved').map(r => r.reviewerId)
          );
          const approvedCount = otherMembers.filter(m => approvedMemberIds.has(m.id)).length;
          const totalRequired = otherMembers.length;
          const percent = totalRequired > 0 ? Math.round((approvedCount / totalRequired) * 100) : 0;

          return `
            <div class="task-card-mini card" data-task-id="${task.id}" style="padding: 1rem; cursor: pointer; border: 1px solid var(--border-color);">
              <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 0.5rem; margin-bottom: 0.4rem;">
                <div style="font-weight: 600; font-size: 0.95rem; color: var(--text-primary);">
                  ${this.escapeHtml(task.title)}
                </div>
                <span class="badge badge-apricot" style="font-size: 0.7rem;">審核進度 ${approvedCount}/${totalRequired}</span>
              </div>

              <div style="font-size: 0.8rem; color: var(--text-muted); margin-bottom: 0.6rem;">
                <span>📁 ${this.escapeHtml(phase?.title || '未分區')}</span>
              </div>

              <!-- 進度條 -->
              <div class="progress-bar-container" style="height: 6px; background-color: var(--border-color); border-radius: 3px; overflow: hidden; margin-bottom: 0.75rem;">
                <div style="height: 100%; width: ${percent}%; background-color: var(--color-sage); transition: width 0.3s ease;"></div>
              </div>

              <!-- 成員審核狀態徽章列表：誰審核了誰沒審核 -->
              <div style="background-color: var(--bg-hover); border-radius: var(--radius-sm); padding: 0.6rem; margin-bottom: 0.6rem;">
                <div style="font-size: 0.75rem; font-weight: 600; color: var(--text-secondary); margin-bottom: 0.4rem;">
                  組員核准進度（需全員通過）：
                </div>
                <div style="display: flex; flex-direction: column; gap: 0.35rem;">
                  ${otherMembers.length === 0 ? `
                    <span style="font-size: 0.75rem; color: var(--text-muted);">專案中暫無其他成員</span>
                  ` : otherMembers.map(m => {
                    const hasApproved = approvedMemberIds.has(m.id);
                    return `
                      <div style="display: flex; justify-content: space-between; align-items: center; font-size: 0.75rem;">
                        <span style="display: flex; align-items: center; gap: 0.35rem;">
                          <span style="display: inline-block; width: 18px; height: 18px; border-radius: 50%; background-color: ${m.avatarColor || '#6B8F77'}; color: white; text-align: center; line-height: 18px; font-size: 0.65rem; font-weight: 600;">
                            ${(m.name || '員').charAt(0)}
                          </span>
                          <span style="color: var(--text-primary); font-weight: 500;">${this.escapeHtml(m.name)}</span>
                          <span style="color: var(--text-muted); font-size: 0.7rem;">(${this.escapeHtml(m.role || '組員')})</span>
                        </span>
                        ${hasApproved ? `
                          <span class="badge badge-sage" style="font-size: 0.7rem; padding: 0.15rem 0.4rem;">
                            ✓ 已審核通過
                          </span>
                        ` : `
                          <span class="badge badge-slate" style="font-size: 0.7rem; padding: 0.15rem 0.4rem; opacity: 0.8;">
                            ⏳ 尚未審核
                          </span>
                        `}
                      </div>
                    `;
                  }).join('')}
                </div>
              </div>

              <div style="display: flex; justify-content: flex-end; align-items: center; gap: 0.5rem;" onclick="event.stopPropagation();">
                <button class="btn btn-subtle btn-sm btn-view-detail" data-task-id="${task.id}">查看交付成果與詳情</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  // 3. 需要審核（其他成員提審，等待我及其他人核准）
  static renderNeedMyReviewSection(tasks, members, currentUserId, project) {
    if (tasks.length === 0) {
      return `
        <div class="empty-state" style="padding: 2.5rem 1rem; text-align: center;">
          <div style="font-size: 2rem; margin-bottom: 0.5rem; opacity: 0.6;">✨</div>
          <p style="font-size: 0.9rem; color: var(--text-muted);">目前沒有需要您審核的任務！</p>
          <p style="font-size: 0.8rem; color: var(--text-muted); margin-top: 0.25rem;">當其他組員提交成果時，將會即時列於此處。</p>
        </div>
      `;
    }

    return `
      <div style="display: flex; flex-direction: column; gap: 0.85rem;">
        ${tasks.map(task => {
          const assignee = members.find(m => m.id === task.assigneeId);
          const reviews = task.reviews || [];
          const hasIApproved = reviews.some(r => r.reviewerId === currentUserId && r.result === 'approved');
          const otherMembers = members.filter(m => m.id !== task.assigneeId);
          const approvedCount = otherMembers.filter(m => reviews.some(r => r.reviewerId === m.id && r.result === 'approved')).length;
          const totalRequired = otherMembers.length;

          return `
            <div class="task-card-mini card" data-task-id="${task.id}" style="padding: 1rem; cursor: pointer; border: 1px solid var(--border-color);">
              <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 0.5rem; margin-bottom: 0.4rem;">
                <div style="font-weight: 600; font-size: 0.95rem; color: var(--text-primary);">
                  ${this.escapeHtml(task.title)}
                </div>
                <span class="badge ${hasIApproved ? 'badge-sage' : 'badge-lavender'}" style="font-size: 0.7rem;">
                  ${hasIApproved ? '您已審核通過 ✓' : '待您審核 ⏳'}
                </span>
              </div>

              <!-- 主責人資訊 -->
              <div style="display: flex; align-items: center; gap: 0.4rem; font-size: 0.8rem; color: var(--text-secondary); margin-bottom: 0.5rem;">
                <span style="display: inline-block; width: 20px; height: 20px; border-radius: 50%; background-color: ${assignee?.avatarColor || '#6B8F77'}; color: white; text-align: center; line-height: 20px; font-size: 0.7rem; font-weight: 600;">
                  ${(assignee?.name || '員').charAt(0)}
                </span>
                <span>主責人：<strong>${this.escapeHtml(assignee?.name || '組員')}</strong></span>
                <span style="color: var(--text-muted); font-size: 0.75rem;">(${this.escapeHtml(assignee?.role || '組員')})</span>
                <span style="margin-left: auto; color: var(--text-muted); font-size: 0.75rem;">總核准：${approvedCount}/${totalRequired}</span>
              </div>

              ${task.deliverableUrl || task.deliverableNotes ? `
                <div style="background-color: var(--bg-hover); border-radius: var(--radius-sm); padding: 0.5rem 0.6rem; font-size: 0.75rem; margin-bottom: 0.6rem;">
                  <div style="color: var(--text-muted); margin-bottom: 0.2rem;">📦 交付物摘要：</div>
                  ${task.deliverableNotes ? `<div style="color: var(--text-primary); margin-bottom: 0.2rem;">${this.escapeHtml(task.deliverableNotes)}</div>` : ''}
                  ${task.deliverableUrl ? `<a href="${encodeURI(task.deliverableUrl)}" target="_blank" rel="noopener noreferrer" style="color: var(--color-sage-dark); text-decoration: underline;" onclick="event.stopPropagation();">開啟成果連結 ↗</a>` : ''}
                </div>
              ` : ''}

              <div style="display: flex; justify-content: flex-end; align-items: center; gap: 0.5rem; margin-top: 0.5rem;" onclick="event.stopPropagation();">
                ${!hasIApproved ? `
                  <button class="btn btn-sage btn-sm btn-quick-approve" data-task-id="${task.id}" style="background-color: var(--color-sage); color: white;">
                    ✓ 審核通過
                  </button>
                ` : `
                  <span style="font-size: 0.75rem; color: var(--color-sage-dark); font-weight: 500;">✓ 您已核准</span>
                `}
                <button class="btn btn-subtle btn-sm btn-view-detail" data-task-id="${task.id}">
                  完整審核 / 留言
                </button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  static bindEvents(container, project) {
    // 點擊卡片開啟任務詳情
    container.querySelectorAll('.task-card-mini').forEach(card => {
      card.addEventListener('click', () => {
        const taskId = card.dataset.taskId;
        const task = (project.tasks || []).find(t => t.id === taskId);
        if (task && window.openTaskModal) {
          window.openTaskModal(task);
        }
      });
    });

    // 詳情按鈕
    container.querySelectorAll('.btn-view-detail').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const taskId = btn.dataset.taskId;
        const task = (project.tasks || []).find(t => t.id === taskId);
        if (task && window.openTaskModal) {
          window.openTaskModal(task);
        }
      });
    });

    // 快捷開始
    container.querySelectorAll('.btn-action-start').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const taskId = btn.dataset.taskId;
        const task = (project.tasks || []).find(t => t.id === taskId);
        if (task) {
          task.status = 'inprogress';
          await appState.saveTask(task);
          Toast.success(`「${task.title}」已開始進行！🚀`);
          this.render(container);
        }
      });
    });

    // 快捷提審
    container.querySelectorAll('.btn-action-submit').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const taskId = btn.dataset.taskId;
        const task = (project.tasks || []).find(t => t.id === taskId);
        if (task) {
          task.status = 'review';
          await appState.saveTask(task);
          Toast.info(`「${task.title}」已提交審核，等待其他成員核准！`);
          this.render(container);
        }
      });
    });

    // 快捷排除障礙
    container.querySelectorAll('.btn-action-resolve').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const taskId = btn.dataset.taskId;
        const task = (project.tasks || []).find(t => t.id === taskId);
        if (task) {
          task.status = 'inprogress';
          if (task.blocker) task.blocker.resolved = true;
          await appState.saveTask(task);
          Toast.success(`「${task.title}」卡關障礙已排除，恢復為進行中！`);
          this.render(container);
        }
      });
    });

    // 一鍵快速審核通過
    container.querySelectorAll('.btn-quick-approve').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const taskId = btn.dataset.taskId;
        const task = (project.tasks || []).find(t => t.id === taskId);
        if (!task) return;

        const currentMember = appState.getActiveMember();
        const currentUserId = currentMember?.id || appState.currentUser?.id;
        const currentUserName = currentMember?.name || appState.currentUser?.name || '組員';

        if (task.assigneeId === currentUserId) {
          Toast.warning('不能審核自己的任務！');
          return;
        }

        task.reviews = task.reviews || [];
        const existingIdx = task.reviews.findIndex(r => r.reviewerId === currentUserId);
        const reviewEntry = {
          reviewerId: currentUserId,
          reviewerName: currentUserName,
          result: 'approved',
          comment: '審核通過 (個人任務台快捷核准)',
          reviewedAt: new Date().toISOString()
        };

        if (existingIdx >= 0) {
          task.reviews[existingIdx] = reviewEntry;
        } else {
          task.reviews.push(reviewEntry);
        }

        // 檢查是否所有除主責外的成員都審核通過
        const otherMembers = (project.members || []).filter(m => m.id !== task.assigneeId);
        const approvedCount = otherMembers.filter(m => 
          task.reviews.some(r => r.reviewerId === m.id && r.result === 'approved')
        ).length;

        if (otherMembers.length > 0 && approvedCount >= otherMembers.length) {
          task.status = 'done';
          task.progress = 100;
          await appState.saveTask(task);
          Toast.success(`「${task.title}」所有其他組員已全數審核通過！任務自動移至「已完成」🎉`);
        } else {
          await appState.saveTask(task);
          Toast.success(`您已審核通過「${task.title}」！(進度: ${approvedCount}/${otherMembers.length})`);
        }

        this.render(container);
      });
    });
  }

  static escapeHtml(str) {
    if (!str) return '';
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
}