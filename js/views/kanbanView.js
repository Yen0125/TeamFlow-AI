/**
 * ============================================================================
 * 模組名稱：專案工作區 - 進度看板視圖控制器 (Kanban Board View)
 * 檔案路徑：js/views/kanbanView.js
 * 核心職責：渲染 6 欄看板工作流 (待分派➜待處理➜進行中➜待審核➜已完成➜暫停/需協助)、
 *          卡片快捷狀態按鈕、HTML5 Drag and Drop 拖曳放置、卡關求助引導彈窗與雙軌審核結案。
 * 
 * 區塊導航索引 (Block Navigation Index)：
 * 1. [Line 20-30]  KANBAN_COLUMNS 6 欄位定義與色彩標籤
 * 2. [Line 32-68]  render() 狀態生命週期自動校正、欄位結構渲染與卡片過濾
 * 3. [Line 70-170] renderKanbanCard() 個別看板卡片、優先度、卡關標記、主責/協作者與快捷操作按鈕
 * 4. [Line 172-230]bindEvents() 卡片點擊、快捷按鈕 (接手、開始、提審、審核、排除) 事件監聽
 * 5. [Line 232-280]HTML5 Drag & Drop 事件 (dragstart, dragover, drop, dragleave)
 * 6. [Line 282-340]handleTaskMove() 拖曳流轉業務邏輯 (待分派自動卸除、待處理自動指派、審核防呆、結案拉炮)
 * ============================================================================
 */

import { appState } from '../state.js';
import { TASK_STATUS, TASK_PRIORITY, getDaysRemaining, generateId } from '../types.js';
import { Confetti } from '../ui/confetti.js';
import { Toast } from '../ui/toast.js';

export class KanbanView {
  static KANBAN_COLUMNS = [
    { key: 'backlog', label: '待分派', badgeClass: 'badge-slate', dotColor: 'var(--color-slate)' },
    { key: 'todo', label: '待處理', badgeClass: 'badge-lavender', dotColor: 'var(--color-lavender)' },
    { key: 'inprogress', label: '進行中', badgeClass: 'badge-apricot', dotColor: 'var(--color-apricot)' },
    { key: 'review', label: '待審核', badgeClass: 'badge-slate', dotColor: 'var(--color-slate-dark)' },
    { key: 'done', label: '已完成', badgeClass: 'badge-sage', dotColor: 'var(--color-sage)' },
    { key: 'blocked', label: '暫停/需協助', badgeClass: 'badge-rose', dotColor: 'var(--color-rose)' }
  ];

  static render(container) {
    if (!container) return;
    const project = appState.getActiveProject();

    if (!project) {
      container.innerHTML = `<div class="empty-state card"><p>請先選擇一個專案。</p></div>`;
      return;
    }

    // Auto-correct task statuses and positions according to lifecycle rules on opening/rendering
    appState.autoCorrectTaskStatuses(project, false);

    const tasks = project.tasks || [];
    const members = project.members || [];

    container.innerHTML = `
      <div class="kanban-board-container">
        ${this.KANBAN_COLUMNS.map(col => {
          const colTasks = tasks.filter(t => t.status === col.key);

          return `
            <div class="kanban-col" data-status="${col.key}">
              <div class="kanban-col-header">
                <div class="kanban-col-title">
                  <span style="display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: ${col.dotColor};"></span>
                  <span>${col.label}</span>
                  <span class="badge ${col.badgeClass}" style="font-size: 0.725rem;">${colTasks.length}</span>
                </div>
                <button class="btn btn-icon btn-sm btn-col-add-task" data-status="${col.key}" title="在此欄快速新增任務">
                  +
                </button>
              </div>

              <div class="kanban-cards-list" data-status="${col.key}">
                ${colTasks.map(task => this.renderKanbanCard(task, members)).join('')}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;

    this.bindEvents(container);
  }

  static renderKanbanCard(task, members) {
    const priorityObj = TASK_PRIORITY[Object.keys(TASK_PRIORITY).find(k => TASK_PRIORITY[k].key === task.priority)] || TASK_PRIORITY.MEDIUM;
    const assignee = members.find(m => m.id === task.assigneeId);
    const collaborator = members.find(m => m.id === task.collaboratorId);

    const currentMember = appState.getActiveMember();
    const currentUserId = currentMember ? currentMember.id : (appState.currentUser?.id || '');
    const isOwner = task.assigneeId && (task.assigneeId === currentUserId || (appState.currentUser && task.assigneeId === appState.currentUser.id));
    const isAssignedToOther = task.assigneeId && !isOwner;

    // 已經被別人接手的任務，自己不能拖曳任何地方
    const isDraggable = !isAssignedToOther;

    const checklistTotal = (task.checklist || []).length;
    const checklistDone = (task.checklist || []).filter(c => c.done).length;

    const daysLeft = getDaysRemaining(task.dueDate);
    let dueBadge = '';
    if (task.dueDate && task.status !== 'done') {
      if (daysLeft < 0) {
        dueBadge = `<span class="badge badge-rose" style="font-size: 0.7rem;">逾期 ${Math.abs(daysLeft)} 天</span>`;
      } else if (daysLeft <= 2) {
        dueBadge = `<span class="badge badge-apricot" style="font-size: 0.7rem;">${daysLeft === 0 ? '今日截止' : `${daysLeft} 天到期`}</span>`;
      }
    }

    // Contextual Action Button based on status lifecycle & user ownership
    let actionBtnHtml = '';
    if (task.status === 'backlog') {
      actionBtnHtml = `
        <button class="btn btn-primary btn-sm btn-quick-claim" data-task-id="${task.id}" style="font-size: 0.72rem; padding: 0.2rem 0.5rem;" title="由當前組員接手此任務並移至「待處理」">
          🙋 接手
        </button>
      `;
    } else if (task.status === 'todo') {
      if (isOwner) {
        actionBtnHtml = `
          <button class="btn btn-primary btn-sm btn-quick-start" data-task-id="${task.id}" style="font-size: 0.72rem; padding: 0.2rem 0.5rem; background-color: var(--color-apricot-dark);" title="開始進行此任務並移至「進行中」">
            🚀 開始
          </button>
        `;
      }
    } else if (task.status === 'inprogress') {
      if (isOwner) {
        actionBtnHtml = `
          <button class="btn btn-secondary btn-sm btn-quick-submit-review" data-task-id="${task.id}" style="font-size: 0.72rem; padding: 0.2rem 0.5rem;" title="完成任務並提交給組員進行審核">
            📤 提審
          </button>
        `;
      }
    } else if (task.status === 'review') {
      // 審核權限判斷：主責人不能審核自己的任務，只能由其他組員審核
      if (isOwner) {
        actionBtnHtml = `
          <span class="badge badge-slate" style="font-size: 0.65rem;" title="主責人無法審核自己的任務，等待其他成員審核">
            等待組員審核
          </span>
        `;
      } else {
        const hasApproved = (task.reviews || []).some(r => r.reviewerId === currentUserId && r.result === 'approved');
        if (hasApproved) {
          actionBtnHtml = `
            <span class="badge badge-sage" style="font-size: 0.65rem; padding: 0.2rem 0.45rem;" title="您已審核通過此任務">
              已審核通過 ✓
            </span>
          `;
        } else {
          actionBtnHtml = `
            <button class="btn btn-primary btn-sm btn-quick-approve-review" data-task-id="${task.id}" style="font-size: 0.72rem; padding: 0.2rem 0.5rem; background-color: var(--color-sage-dark);" title="審核通過此任務">
              ✓ 審核通過
            </button>
          `;
        }
      }
    } else if (task.status === 'blocked') {
      if (isOwner) {
        actionBtnHtml = `
          <button class="btn btn-danger btn-sm btn-quick-resolve-block" data-task-id="${task.id}" style="font-size: 0.72rem; padding: 0.2rem 0.5rem;" title="排除障礙並恢復進行中">
            🤝 排除
          </button>
        `;
      }
    }

    return `
      <div class="kanban-card ${task.status === 'blocked' ? 'pulse-stuck' : ''} ${!isDraggable ? 'is-not-draggable' : ''}" 
           draggable="${isDraggable ? 'true' : 'false'}" 
           data-task-id="${task.id}"
           ${isAssignedToOther ? 'title="此任務已由其他組員接手，您無法拖曳移動"' : ''}>
        <div class="kanban-card-meta">
          <span class="badge ${priorityObj.badgeClass}" style="font-size: 0.7rem;">
            ${priorityObj.label}優先度
          </span>
          <span style="font-size: 0.75rem; color: var(--text-muted);">⏱️ ${task.estimatedHours || 2} hr</span>
        </div>

        <div class="kanban-card-title">${this.escapeHtml(task.title)}</div>

        ${task.status === 'blocked' && task.blocker ? `
          <div class="kanban-blocker-tag">
            <span>⚠️</span>
            <div style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
              ${this.escapeHtml(task.blocker.reason)}
            </div>
          </div>
        ` : ''}

        <div class="kanban-card-footer">
          <div style="display: flex; align-items: center; gap: 0.35rem;">
            ${assignee ? `
              <div class="avatar avatar-sm" style="background-color: ${assignee.avatarColor || '#6B8F77'}; color: white;" title="主責人：${this.escapeHtml(assignee.name)}">
                ${assignee.name.charAt(0)}
              </div>
            ` : '<span class="badge badge-slate" style="font-size: 0.65rem;">無主責人</span>'}

            ${collaborator ? `
              <div class="avatar avatar-sm" style="background-color: ${collaborator.avatarColor || '#687E96'}; color: white; opacity: 0.85;" title="協作者：${this.escapeHtml(collaborator.name)}">
                ${collaborator.name.charAt(0)}
              </div>
            ` : ''}
          </div>

          <div style="display: flex; align-items: center; gap: 0.35rem;" onclick="event.stopPropagation();">
            ${checklistTotal > 0 ? `
              <span style="font-size: 0.725rem; color: var(--text-muted); margin-right: 0.2rem;">
                ☑️ ${checklistDone}/${checklistTotal}
              </span>
            ` : ''}
            ${actionBtnHtml}
            ${dueBadge}
          </div>
        </div>
      </div>
    `;
  }

  static bindEvents(container) {
    // Click card to open task modal
    container.querySelectorAll('.kanban-card').forEach(card => {
      card.addEventListener('click', () => {
        const taskId = card.dataset.taskId;
        const project = appState.getActiveProject();
        const task = (project.tasks || []).find(t => t.id === taskId);
        if (task) {
          window.openTaskModal(task);
        }
      });
    });

    // Quick Action: Claim Task (接手)
    container.querySelectorAll('.btn-quick-claim').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const taskId = btn.dataset.taskId;
        const project = appState.getActiveProject();
        if (!project) return;
        const task = (project.tasks || []).find(t => t.id === taskId);
        if (task) {
          const activeMember = appState.getActiveMember();
          task.assigneeId = activeMember ? activeMember.id : (appState.currentUser?.id || '');
          task.status = 'todo';
          appState.saveTask(task);
          const memberName = activeMember ? activeMember.name : (appState.currentUser?.name || '您');
          Toast.success(`「${task.title}」已由 ${memberName} 接手，進入「待處理」！`);
        }
      });
    });

    // Quick Action: Start Task (開始)
    container.querySelectorAll('.btn-quick-start').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const taskId = btn.dataset.taskId;
        const project = appState.getActiveProject();
        if (!project) return;
        const task = (project.tasks || []).find(t => t.id === taskId);
        if (task) {
          task.status = 'inprogress';
          appState.saveTask(task);
          Toast.success(`「${task.title}」已開始進行，進入「進行中」！🚀`);
        }
      });
    });

    // Quick Action: Submit Review (提審)
    container.querySelectorAll('.btn-quick-submit-review').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const taskId = btn.dataset.taskId;
        const project = appState.getActiveProject();
        if (!project) return;
        const task = (project.tasks || []).find(t => t.id === taskId);
        if (task) {
          task.status = 'review';
          appState.saveTask(task);
          Toast.info(`「${task.title}」成果已提交，進入「待審核」等待其他成員審核！`);
        }
      });
    });

    // Quick Action: Approve Review (審核通過)
    container.querySelectorAll('.btn-quick-approve-review').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const taskId = btn.dataset.taskId;
        const project = appState.getActiveProject();
        if (!project) return;
        const task = (project.tasks || []).find(t => t.id === taskId);
        if (!task) return;

        const currentMember = appState.getActiveMember();
        const currentUserId = currentMember ? currentMember.id : (appState.currentUser?.id || 'reviewer');
        const reviewerName = currentMember ? currentMember.name : (appState.currentUser?.name || '組員');

        // Rule 2: Cannot review own task!
        if (task.assigneeId && (task.assigneeId === currentUserId || (appState.currentUser && task.assigneeId === appState.currentUser.id))) {
          Toast.danger('⚠️ 權限限制：您是此任務的主責人，不能審核自己的任務！需由其他成員進行審核。');
          return;
        }

        if (!task.reviews) task.reviews = [];
        // Remove prior review by this reviewer if any
        task.reviews = task.reviews.filter(r => r.reviewerId !== currentUserId);

        task.reviews.unshift({
          id: generateId('rev'),
          reviewerId: currentUserId,
          reviewerName,
          result: 'approved',
          comment: '審核通過，成果符合標準！',
          date: new Date().toISOString()
        });

        // Check if all other members have approved
        const otherMembers = (project.members || []).filter(m => m.id !== task.assigneeId);
        const approvedSet = new Set(
          task.reviews.filter(r => r.result === 'approved').map(r => r.reviewerId)
        );

        const allApproved = otherMembers.length <= 1 || otherMembers.every(m => approvedSet.has(m.id));

        if (allApproved) {
          task.status = 'done';
          task.progress = 100;
          Confetti.fire(75);
          Toast.success(`所有其他組員均已審核通過，「${task.title}」正式移至「已完成」結案！🎉`);
        } else {
          task.status = 'review';
          const remainingCount = otherMembers.length - approvedSet.size;
          Toast.info(`您已審核通過「${task.title}」！目前共 ${approvedSet.size}/${otherMembers.length} 位其他組員審核通過，尚需 ${remainingCount} 位成員審核通過後自動移至已完成。`);
        }

        appState.saveTask(task);
      });
    });

    // Quick Action: Open Review (審核)
    container.querySelectorAll('.btn-quick-open-review').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const taskId = btn.dataset.taskId;
        const project = appState.getActiveProject();
        if (!project) return;
        const task = (project.tasks || []).find(t => t.id === taskId);
        if (task) {
          window.openTaskModal(task);
        }
      });
    });

    // Quick Action: Resolve Block (排除障礙)
    container.querySelectorAll('.btn-quick-resolve-block').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const taskId = btn.dataset.taskId;
        const project = appState.getActiveProject();
        if (!project) return;
        const task = (project.tasks || []).find(t => t.id === taskId);
        if (task) {
          task.status = 'inprogress';
          if (task.blocker) task.blocker.resolved = true;
          appState.saveTask(task);
          Toast.success(`「${task.title}」卡關障礙已排除，恢復為「進行中」！`);
        }
      });
    });

    // Quick add button on top of column
    container.querySelectorAll('.btn-col-add-task').forEach(btn => {
      btn.addEventListener('click', () => {
        const status = btn.dataset.status;
        window.openCreateTaskModal(null, status);
      });
    });

    // Drag and Drop
    let draggedTaskId = null;

    container.querySelectorAll('.kanban-card').forEach(card => {
      card.addEventListener('dragstart', (e) => {
        const taskId = card.dataset.taskId;
        const project = appState.getActiveProject();
        const task = (project?.tasks || []).find(t => t.id === taskId);
        const currentMember = appState.getActiveMember();
        const currentUserId = currentMember ? currentMember.id : (appState.currentUser?.id || '');

        // 已經被別人接手的任務，自己不能拖曳任何地方
        if (task && task.assigneeId && task.assigneeId !== currentUserId) {
          e.preventDefault();
          Toast.warning('⚠️ 此任務已由其他組員接手，您無法拖曳移動此任務！');
          return false;
        }

        draggedTaskId = card.dataset.taskId;
        card.classList.add('is-dragging');
        e.dataTransfer.setData('text/plain', draggedTaskId);
        e.dataTransfer.effectAllowed = 'move';
      });

      card.addEventListener('dragend', () => {
        card.classList.remove('is-dragging');
        draggedTaskId = null;
      });
    });

    container.querySelectorAll('.kanban-cards-list').forEach(list => {
      list.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        list.classList.add('drag-over');
      });

      list.addEventListener('dragleave', (e) => {
        if (!list.contains(e.relatedTarget)) {
          list.classList.remove('drag-over');
        }
      });

      list.addEventListener('drop', (e) => {
        e.preventDefault();
        list.classList.remove('drag-over');
        const taskId = e.dataTransfer.getData('text/plain') || draggedTaskId;
        const targetStatus = list.dataset.status;

        if (taskId && targetStatus) {
          this.handleTaskMove(taskId, targetStatus);
        }
      });
    });

    // Smooth horizontal scrolling with mousewheel over the board
    const boardEl = container.querySelector('.kanban-board-container');
    if (boardEl) {
      boardEl.addEventListener('wheel', (e) => {
        if (e.deltaY !== 0 && !e.shiftKey && boardEl.scrollWidth > boardEl.clientWidth) {
          boardEl.scrollLeft += e.deltaY;
        }
      }, { passive: true });
    }
  }

  static handleTaskMove(taskId, targetStatus) {
    const project = appState.getActiveProject();
    if (!project) return;
    const task = (project.tasks || []).find(t => t.id === taskId);
    if (!task) return;

    const sourceStatus = task.status || 'backlog';
    if (sourceStatus === targetStatus) return; // Same column drop, no-op

    const currentMember = appState.getActiveMember();
    const currentUserId = currentMember ? currentMember.id : (appState.currentUser?.id || '');
    const currentUserName = currentMember ? currentMember.name : (appState.currentUser?.name || '您');
    const isOwner = task.assigneeId && (task.assigneeId === currentUserId || (appState.currentUser && task.assigneeId === appState.currentUser.id));
    const isAssignedToOther = task.assigneeId && !isOwner;

    // 已經被別人接手的任務，自己不能拖曳任何地方
    if (isAssignedToOther) {
      Toast.danger('⚠️ 權限限制：此任務已由其他組員接手，您無法拖曳移動此任務！');
      return;
    }

    // 要所有除了主責成員外的人都審核通過才會自動移動到已完成
    if (targetStatus === 'done') {
      Toast.warning('⚠️ 任務不可手動拖曳至「已完成」！需由所有除了主責成員外的組員按下「審核通過」後系統才會自動移動至「已完成」。');
      return;
    }

    // =========================================================================
    // 1. From 'backlog' (待分派)
    // =========================================================================
    if (sourceStatus === 'backlog') {
      // Rule 5: Cannot drag backlog to review or done
      if (targetStatus === 'review' || targetStatus === 'done') {
        Toast.danger(`❌ 待分派任務尚未進行實作，不可直接移至「${targetStatus === 'review' ? '待審核' : '已完成'}」！`);
        return;
      }

      // Drag to blocked
      if (targetStatus === 'blocked') {
        Toast.warning('待分派任務尚未有人接手，不可設定為暫停/需協助！請先接手任務。');
        return;
      }

      // Rule 3: Dragging backlog to todo means claiming the task
      if (targetStatus === 'todo') {
        task.assigneeId = currentUserId;
        task.status = 'todo';
        appState.saveTask(task);
        Toast.success(`「${task.title}」已由 ${currentUserName} 接手，進入「待處理」！`);
        return;
      }

      // Rule 4: Dragging backlog to inprogress means claiming the task and starting immediately
      if (targetStatus === 'inprogress') {
        task.assigneeId = currentUserId;
        task.status = 'inprogress';
        appState.saveTask(task);
        Toast.success(`「${task.title}」已由 ${currentUserName} 接手並立即開始進行！🚀`);
        return;
      }
    }

    // =========================================================================
    // 2. From 'todo' (待處理)
    // =========================================================================
    if (sourceStatus === 'todo') {
      // Rule 8: Cannot drag todo to review or done
      if (targetStatus === 'review' || targetStatus === 'done') {
        Toast.danger(`❌ 任務尚未進入「進行中」完成實作，不可直接移至「${targetStatus === 'review' ? '待審核' : '已完成'}」！`);
        return;
      }

      // Rule 6: Dragging todo to backlog means giving up the task
      if (targetStatus === 'backlog') {
        task.assigneeId = null;
        task.collaboratorId = null;
        task.status = 'backlog';
        appState.saveTask(task);
        Toast.info(`已放棄接手「${task.title}」，任務已釋出並返回「待分派」！`);
        return;
      }

      // Rule 7: Dragging todo to inprogress means starting the task
      if (targetStatus === 'inprogress') {
        task.status = 'inprogress';
        appState.saveTask(task);
        Toast.success(`開始進行「${task.title}」！🚀`);
        return;
      }

      // Dragging todo to blocked
      if (targetStatus === 'blocked') {
        window.openBlockerPromptModal(task);
        return;
      }
    }

    // =========================================================================
    // 3. From 'inprogress' (進行中)
    // =========================================================================
    if (sourceStatus === 'inprogress') {
      // Rule 9: Dragging inprogress to todo means pausing/holding the task
      if (targetStatus === 'todo') {
        task.status = 'todo';
        appState.saveTask(task);
        Toast.info(`已暫緩進行「${task.title}」，任務保留由您負責並返回「待處理」！`);
        return;
      }

      // Rule 10: Dragging inprogress to backlog means not working on it and giving up the task
      if (targetStatus === 'backlog') {
        task.assigneeId = null;
        task.status = 'backlog';
        appState.saveTask(task);
        Toast.info(`已停止進行並放棄接手「${task.title}」，任務釋出至「待分派」！`);
        return;
      }

      // Rule 11: Dragging inprogress to review submits results for review
      if (targetStatus === 'review') {
        task.status = 'review';
        appState.saveTask(task);
        Toast.info(`「${task.title}」成果已提交，進入「待審核」等待其他組員把關審查！`);
        return;
      }

      // Dragging inprogress to blocked
      if (targetStatus === 'blocked') {
        window.openBlockerPromptModal(task);
        return;
      }

      // Dragging inprogress to done
      if (targetStatus === 'done') {
        if (project.requireReview !== false) {
          Toast.warning('此專案開啟了成果雙軌審核機制，任務需先移至「待審核」由其他組員審核通過才能結案！');
          task.status = 'review';
          appState.saveTask(task);
          return;
        } else {
          task.status = 'done';
          task.progress = 100;
          Confetti.fire(60);
          Toast.success(`「${task.title}」已完成結案！🎉`);
          appState.saveTask(task);
          return;
        }
      }
    }

    // =========================================================================
    // 4. From 'review' (待審核) [分析補充]
    // =========================================================================
    if (sourceStatus === 'review') {
      // Dragging review to inprogress: retract submission or return for revision
      if (targetStatus === 'inprogress') {
        task.status = 'inprogress';
        appState.saveTask(task);
        Toast.warning(`「${task.title}」已自待審核退回/收回至「進行中」重新修改！`);
        return;
      }

      // Dragging review to done:
      if (targetStatus === 'done') {
        // Rule 2: Cannot review own task!
        if (isOwner) {
          Toast.danger('⚠️ 權限限制：您是此任務的主責人，不能審核自己的任務！需由其他成員審核通過方可移至已完成。');
          return;
        }

        // Check if all other members approved
        const otherMembers = (project.members || []).filter(m => m.id !== task.assigneeId);
        const approvedSet = new Set(
          (task.reviews || []).filter(r => r.result === 'approved').map(r => r.reviewerId)
        );

        if (otherMembers.length <= 1 || otherMembers.every(m => approvedSet.has(m.id))) {
          task.status = 'done';
          task.progress = 100;
          Confetti.fire(75);
          Toast.success(`所有其他組員已審核通過，「${task.title}」正式結案！🎉`);
          appState.saveTask(task);
          return;
        } else {
          Toast.info(`🛡️ 此任務需經由其他組員完成審核程序，已為您開啟審核視窗！`);
          window.openTaskModal(task);
          return;
        }
      }

      // Dragging review to backlog or todo: invalid jump
      if (targetStatus === 'backlog' || targetStatus === 'todo') {
        Toast.danger('❌ 待審核中的任務若需調整，請移至「進行中」重新修改！');
        return;
      }

      if (targetStatus === 'blocked') {
        window.openBlockerPromptModal(task);
        return;
      }
    }

    // =========================================================================
    // 5. From 'done' (已完成) [分析補充]
    // =========================================================================
    if (sourceStatus === 'done') {
      if (targetStatus === 'inprogress' || targetStatus === 'todo') {
        if (confirm(`此任務已結案，確定要重新開啟並移至「${targetStatus === 'inprogress' ? '進行中' : '待處理'}」嗎？`)) {
          task.status = targetStatus;
          task.progress = 80;
          appState.saveTask(task);
          Toast.info(`任務「${task.title}」已重新開啟！`);
        }
        return;
      }
      Toast.danger('❌ 已完成的任務如需修改，請移至「進行中」或「待處理」重新開啟！');
      return;
    }

    // =========================================================================
    // 6. From 'blocked' (暫停/需協助) [分析補充]
    // =========================================================================
    if (sourceStatus === 'blocked') {
      if (targetStatus === 'inprogress') {
        task.status = 'inprogress';
        if (task.blocker) task.blocker.resolved = true;
        appState.saveTask(task);
        Toast.success(`障礙已排除，任務恢復為「進行中」！🚀`);
        return;
      }
      if (targetStatus === 'todo') {
        task.status = 'todo';
        appState.saveTask(task);
        Toast.info(`任務暫緩並移至「待處理」。`);
        return;
      }
      if (targetStatus === 'backlog') {
        task.assigneeId = null;
        task.status = 'backlog';
        appState.saveTask(task);
        Toast.info(`已放棄接手卡關任務，任務釋出至「待分派」！`);
        return;
      }
      if (targetStatus === 'review' || targetStatus === 'done') {
        Toast.danger(`❌ 卡關任務尚未排除障礙並完成實作，不可直接移至「${targetStatus === 'review' ? '待審核' : '已完成'}」！`);
        return;
      }
    }
  }

  static escapeHtml(str) {
    if (!str) return '';
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
}
