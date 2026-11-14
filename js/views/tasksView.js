/**
 * ============================================================================
 * 模組名稱：專案工作區 - 任務清單管理控制器 (Tasks List View)
 * 檔案路徑：js/views/tasksView.js
 * 核心職責：渲染階段分區 (Phases) 群組、分區展開/折疊、分區刪除防呆、多維度即時過濾
 *          (關鍵字、成員、狀態、優先度、難度)，以及提供表格內快捷生命週期流轉按鈕。
 * 
 * 區塊導航索引 (Block Navigation Index)：
 * 1. [Line 20-55]   render() 生命週期自動校正、階段排序與多維條件過濾
 * 2. [Line 57-115]  多維篩選控制列 (.tasks-control-bar, 搜尋、負責人、狀態、優先度、難度)
 * 3. [Line 117-185] 階段分區群組結構 (.phase-group, .phase-header, 快速新增任務)
 * 4. [Line 187-285] renderTaskRow() 任務列表行渲染、狀態/優先度徽章、主責人頭像、快捷流轉按鈕
 * 5. [Line 287-355] 分區折疊、新增分區、編輯分區與刪除分區防呆檢查 (有任務禁止刪除)
 * 6. [Line 357-430] 快捷按鈕事件監聽 (接手、開始、提審、審核、排除障礙) 與篩選即時響應
 * ============================================================================
 */

import { appState } from '../state.js';
import { TASK_STATUS, TASK_PRIORITY, TASK_DIFFICULTY, getDaysRemaining } from '../types.js';
import { Modal } from '../ui/modal.js';
import { Toast } from '../ui/toast.js';
import { AIRecommender } from '../recommender.js';

export class TasksView {
  static collapsedPhases = new Set();

  static render(container) {
    if (!container) return;
    const project = appState.getActiveProject();

    if (!project) {
      container.innerHTML = `<div class="empty-state card"><p>請先選擇一個專案。</p></div>`;
      return;
    }

    // Auto-correct task statuses and positions according to lifecycle rules on rendering
    appState.autoCorrectTaskStatuses(project, false);

    const phases = [...(project.phases || [])].sort((a, b) => (a.order || 0) - (b.order || 0));
    const tasks = project.tasks || [];
    const members = project.members || [];
    const filter = appState.taskFilter;

    // Filter tasks
    const filteredTasks = tasks.filter(task => {
      // Keyword
      if (filter.keyword) {
        const kw = filter.keyword.toLowerCase();
        const titleMatch = (task.title || '').toLowerCase().includes(kw);
        const descMatch = (task.description || '').toLowerCase().includes(kw);
        if (!titleMatch && !descMatch) return false;
      }
      // Assignee
      if (filter.assigneeId !== 'all') {
        if (task.assigneeId !== filter.assigneeId && task.collaboratorId !== filter.assigneeId) {
          return false;
        }
      }
      // Status
      if (filter.status !== 'all' && task.status !== filter.status) {
        return false;
      }
      // Difficulty
      if (filter.difficulty !== 'all' && task.difficulty !== filter.difficulty) {
        return false;
      }
      // Priority
      if (filter.priority !== 'all' && task.priority !== filter.priority) {
        return false;
      }
      return true;
    });

    // If control bar already exists in this container, update ONLY the phases wrapper to avoid recreating input & losing focus!
    const existingWrapper = container.querySelector('#tasks-phases-wrapper');
    const existingControlBar = container.querySelector('.tasks-control-bar');
    if (existingWrapper && existingControlBar) {
      existingWrapper.innerHTML = `
        ${phases.length === 0 ? `
          <div class="empty-state card" style="padding: 3rem 1.5rem; text-align: center;">
            <div class="empty-state-icon">📁</div>
            <h3 style="font-size: 1.15rem; font-weight: 600; color: var(--text-primary); margin-bottom: 0.5rem;">尚未建立階段分區</h3>
            <p style="color: var(--text-muted); font-size: 0.9rem; margin-bottom: 1.5rem;">
              專案尚未建立階段分區，可直接點擊「AI 智慧生成階段」自動規劃里程碑，或手動新增分區（例如：需求分析、介面設計、功能實作）。
            </p>
            <div style="display: flex; gap: 0.75rem; justify-content: center; align-items: center; flex-wrap: wrap;">
              <button class="btn btn-ai-sparkle" id="btn-empty-ai-generate-phases">
                <span>✨</span> AI 智慧生成階段
              </button>
              <button class="btn btn-secondary" id="btn-empty-add-phase">
                <span>📁</span> 新增分區
              </button>
            </div>
          </div>
        ` : ''}

        <div class="phases-container">
          ${phases.map(phase => this.renderPhaseGroup(phase, filteredTasks, tasks, members)).join('')}
        </div>
      `;

      // Update reset filter button visibility dynamically
      const hasFilter = filter.keyword || filter.assigneeId !== 'all' || filter.status !== 'all' || filter.priority !== 'all' || filter.difficulty !== 'all';
      let resetBtn = container.querySelector('#btn-reset-filters');
      if (hasFilter && !resetBtn) {
        resetBtn = document.createElement('button');
        resetBtn.className = 'btn btn-subtle btn-sm';
        resetBtn.id = 'btn-reset-filters';
        resetBtn.textContent = '重設篩選';
        resetBtn.addEventListener('click', () => {
          appState.resetTaskFilter();
          const kwEl = container.querySelector('#task-filter-keyword');
          if (kwEl) kwEl.value = '';
          const asEl = container.querySelector('#task-filter-assignee');
          if (asEl) asEl.value = 'all';
          const stEl = container.querySelector('#task-filter-status');
          if (stEl) stEl.value = 'all';
          const prEl = container.querySelector('#task-filter-priority');
          if (prEl) prEl.value = 'all';
          const dfEl = container.querySelector('#task-filter-difficulty');
          if (dfEl) dfEl.value = 'all';
          this.render(container);
        });
        container.querySelector('.filters-group')?.appendChild(resetBtn);
      } else if (!hasFilter && resetBtn) {
        resetBtn.remove();
      }

      this.bindPhaseAndTaskEvents(container);
      return;
    }

    container.innerHTML = `
      <!-- Multi-dimensional Filter Bar -->
      <div class="tasks-control-bar">
        <div class="filters-group">
          <!-- Keyword -->
          <div class="search-input-wrapper">
            <span class="search-icon">🔍</span>
            <input type="text" id="task-filter-keyword" class="form-input" placeholder="搜尋任務名稱或說明..." value="${this.escapeHtml(filter.keyword)}">
          </div>

          <!-- Assignee -->
          <select id="task-filter-assignee" class="form-select" style="width: auto; font-size: 0.85rem; padding: 0.45rem 0.75rem;">
            <option value="all" ${filter.assigneeId === 'all' ? 'selected' : ''}>所有成員</option>
            ${members.map(m => `
              <option value="${m.id}" ${filter.assigneeId === m.id ? 'selected' : ''}>${this.escapeHtml(m.name)}</option>
            `).join('')}
          </select>

          <!-- Status -->
          <select id="task-filter-status" class="form-select" style="width: auto; font-size: 0.85rem; padding: 0.45rem 0.75rem;">
            <option value="all" ${filter.status === 'all' ? 'selected' : ''}>所有狀態</option>
            ${Object.values(TASK_STATUS).map(s => `
              <option value="${s.key}" ${filter.status === s.key ? 'selected' : ''}>${s.label}</option>
            `).join('')}
          </select>

          <!-- Priority -->
          <select id="task-filter-priority" class="form-select" style="width: auto; font-size: 0.85rem; padding: 0.45rem 0.75rem;">
            <option value="all" ${filter.priority === 'all' ? 'selected' : ''}>所有優先度</option>
            ${Object.values(TASK_PRIORITY).map(p => `
              <option value="${p.key}" ${filter.priority === p.key ? 'selected' : ''}>優先度：${p.label}</option>
            `).join('')}
          </select>

          <!-- Difficulty -->
          <select id="task-filter-difficulty" class="form-select" style="width: auto; font-size: 0.85rem; padding: 0.45rem 0.75rem;">
            <option value="all" ${filter.difficulty === 'all' ? 'selected' : ''}>所有難度</option>
            ${Object.values(TASK_DIFFICULTY).map(d => `
              <option value="${d.key}" ${filter.difficulty === d.key ? 'selected' : ''}>${d.label}</option>
            `).join('')}
          </select>

          ${(filter.keyword || filter.assigneeId !== 'all' || filter.status !== 'all' || filter.priority !== 'all' || filter.difficulty !== 'all') ? `
            <button class="btn btn-subtle btn-sm" id="btn-reset-filters">重設篩選</button>
          ` : ''}
        </div>

        <div style="display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap;">
          <button class="btn btn-ai-sparkle btn-sm" id="btn-ai-generate-phases" title="AI 自動依據專案目標與簡介規劃合適的階段分區">
            <span>✨</span> AI 智慧生成階段
          </button>
          <button class="btn btn-ai-sparkle btn-sm" id="btn-ai-generate-all-tasks" title="AI 自動依據專案目標與所有階段規劃具體任務">
            <span>✨</span> AI 智慧生成任務
          </button>
          <button class="btn btn-secondary btn-sm" id="btn-add-phase-modal">
            <span>📁</span> 新增分區
          </button>
          <button class="btn btn-primary btn-sm" id="btn-new-task-top">
            <span>+</span> 新增任務
          </button>
        </div>
      </div>

      <!-- Phase Sections Wrapper -->
      <div id="tasks-phases-wrapper">
        ${phases.length === 0 ? `
          <div class="empty-state card" style="padding: 3rem 1.5rem; text-align: center;">
            <div class="empty-state-icon">📁</div>
            <h3 style="font-size: 1.15rem; font-weight: 600; color: var(--text-primary); margin-bottom: 0.5rem;">尚未建立階段分區</h3>
            <p style="color: var(--text-muted); font-size: 0.9rem; margin-bottom: 1.5rem;">
              專案尚未建立階段分區，可直接點擊「AI 智慧生成階段」自動規劃里程碑，或手動新增分區（例如：需求分析、介面設計、功能實作）。
            </p>
            <div style="display: flex; gap: 0.75rem; justify-content: center; align-items: center; flex-wrap: wrap;">
              <button class="btn btn-ai-sparkle" id="btn-empty-ai-generate-phases">
                <span>✨</span> AI 智慧生成階段
              </button>
              <button class="btn btn-secondary" id="btn-empty-add-phase">
                <span>📁</span> 新增分區
              </button>
            </div>
          </div>
        ` : ''}

        <div class="phases-container">
          ${phases.map(phase => this.renderPhaseGroup(phase, filteredTasks, tasks, members)).join('')}
        </div>
      </div>
    `;

    this.bindEvents(container);
  }

  static renderPhaseGroup(phase, filteredTasks, tasks, members) {
    const phaseTasks = filteredTasks.filter(t => t.phaseId === phase.id);
    const allPhaseTasks = tasks.filter(t => t.phaseId === phase.id);
    const isCollapsed = this.collapsedPhases.has(phase.id);

    return `
      <div class="phase-group" data-phase-id="${phase.id}">
        <div class="phase-header" data-phase-toggle="${phase.id}">
          <div class="phase-title-left">
            <span>${isCollapsed ? '▶' : '▼'}</span>
            <span>${this.escapeHtml(phase.title)}</span>
            <span class="badge badge-slate" style="font-size: 0.75rem;">${allPhaseTasks.length} 任務</span>
          </div>

          <div class="phase-header-actions" onclick="event.stopPropagation();">
            <button class="btn btn-subtle btn-sm btn-quick-add-task" data-phase-id="${phase.id}">
              + 快速建立
            </button>
            <button class="btn btn-subtle btn-sm btn-ai-generate-phase-tasks" data-phase-id="${phase.id}" title="AI 自動為此階段生成待辦任務">
              ✨ AI 生成
            </button>
            <button class="btn btn-icon btn-sm btn-edit-phase" data-phase-id="${phase.id}" title="編輯分區名稱">
              ✏️
            </button>
            <button class="btn btn-icon btn-sm btn-delete-phase" data-phase-id="${phase.id}" title="刪除此分區">
              🗑️
            </button>
          </div>
        </div>

        ${!isCollapsed ? `
          <div class="phase-content">
            ${phaseTasks.length === 0 ? `
              <div style="padding: 1.25rem; text-align: center; color: var(--text-muted); font-size: 0.85rem; background: var(--bg-surface); border-radius: var(--radius-md); border: 1px dashed var(--border-subtle); margin-bottom: 0.5rem;">
                ${allPhaseTasks.length > 0 ? '此分區內無符合篩選條件的任務' : '此階段目前尚無任務，點擊「+ 快速建立」開始新增'}
              </div>
            ` : `
              <table class="task-table">
                <tbody>
                  ${phaseTasks.map(task => this.renderTaskRow(task, members)).join('')}
                </tbody>
              </table>
            `}
          </div>
        ` : ''}
      </div>
    `;
  }

  static renderTaskRow(task, members) {
    const statusObj = TASK_STATUS[Object.keys(TASK_STATUS).find(k => TASK_STATUS[k].key === task.status)] || TASK_STATUS.TODO;
    const priorityObj = TASK_PRIORITY[Object.keys(TASK_PRIORITY).find(k => TASK_PRIORITY[k].key === task.priority)] || TASK_PRIORITY.MEDIUM;
    const assignee = members.find(m => m.id === task.assigneeId);
    const collaborator = members.find(m => m.id === task.collaboratorId);

    const checklistTotal = (task.checklist || []).length;
    const checklistDone = (task.checklist || []).filter(c => c.done).length;

    const daysLeft = getDaysRemaining(task.dueDate);
    let dueHtml = `<span style="color: var(--text-muted); font-size: 0.8rem;">${task.dueDate || '無期限'}</span>`;
    if (task.dueDate && task.status !== 'done') {
      if (daysLeft < 0) {
        dueHtml = `<span class="badge badge-rose" style="font-size: 0.725rem;">逾期 ${Math.abs(daysLeft)} 天</span>`;
      } else if (daysLeft <= 2) {
        dueHtml = `<span class="badge badge-apricot" style="font-size: 0.725rem;">${daysLeft === 0 ? '今日截止' : `${daysLeft} 天到期`}</span>`;
      }
    }

    // Contextual Action Button
    let actionBtnHtml = '';
    if (task.status === 'backlog') {
      actionBtnHtml = `
        <button class="btn btn-primary btn-sm btn-quick-claim" data-task-id="${task.id}" style="font-size: 0.72rem; padding: 0.2rem 0.5rem;" title="接手此任務">
          🙋 接手
        </button>
      `;
    } else if (task.status === 'todo') {
      actionBtnHtml = `
        <button class="btn btn-primary btn-sm btn-quick-start" data-task-id="${task.id}" style="font-size: 0.72rem; padding: 0.2rem 0.5rem; background-color: var(--color-apricot-dark);" title="開始進行">
          🚀 開始
        </button>
      `;
    } else if (task.status === 'inprogress') {
      actionBtnHtml = `
        <button class="btn btn-secondary btn-sm btn-quick-submit-review" data-task-id="${task.id}" style="font-size: 0.72rem; padding: 0.2rem 0.5rem;" title="提交成果審核">
          📤 提審
        </button>
      `;
    } else if (task.status === 'review') {
      actionBtnHtml = `
        <button class="btn btn-primary btn-sm btn-quick-open-review" data-task-id="${task.id}" style="font-size: 0.72rem; padding: 0.2rem 0.5rem; background-color: var(--color-sage-dark);" title="審核結案">
          ✓ 審核
        </button>
      `;
    } else if (task.status === 'blocked') {
      actionBtnHtml = `
        <button class="btn btn-danger btn-sm btn-quick-resolve-block" data-task-id="${task.id}" style="font-size: 0.72rem; padding: 0.2rem 0.5rem;" title="排除障礙">
          🤝 排除
        </button>
      `;
    }

    return `
      <tr class="task-row" data-task-id="${task.id}">
        <!-- Status Badge -->
        <td class="task-cell" style="width: 110px;">
          <span class="badge ${statusObj.badgeClass}">
            <span class="badge-dot"></span>
            ${statusObj.label}
          </span>
        </td>

        <!-- Task Title & Badges -->
        <td class="task-cell">
          <div class="task-cell-title">
            <span>${this.escapeHtml(task.title)}</span>
            ${task.status === 'blocked' ? '<span class="badge badge-rose" style="font-size: 0.7rem;">⚠️ 卡關求助</span>' : ''}
            <span class="badge ${priorityObj.badgeClass}" style="font-size: 0.7rem;">${priorityObj.label}</span>
          </div>
          ${task.description ? `<div style="font-size: 0.78rem; color: var(--text-muted); margin-top: 0.15rem; max-width: 480px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${this.escapeHtml(task.description)}</div>` : ''}
        </td>

        <!-- Checklist count -->
        <td class="task-cell" style="width: 90px; text-align: center; color: var(--text-muted); font-size: 0.8rem;">
          ${checklistTotal > 0 ? `☑️ ${checklistDone}/${checklistTotal}` : '—'}
        </td>

        <!-- Hours -->
        <td class="task-cell" style="width: 100px; text-align: center; font-size: 0.8rem; color: var(--text-secondary);">
          ⏱️ ${task.estimatedHours || 2} hr
          ${task.actualHours ? `<span style="font-size: 0.725rem; color: var(--text-muted);">(實${task.actualHours})</span>` : ''}
        </td>

        <!-- Assignee & Collaborator -->
        <td class="task-cell" style="width: 120px;">
          <div style="display: flex; align-items: center; gap: 0.4rem;">
            ${assignee ? `
              <div class="avatar avatar-sm" style="background-color: ${assignee.avatarColor || '#6B8F77'}; color: white;" title="主責人：${this.escapeHtml(assignee.name)}">
                ${assignee.name.charAt(0)}
              </div>
            ` : '<span style="font-size: 0.75rem; color: var(--text-muted);">未指派</span>'}

            ${collaborator ? `
              <div class="avatar avatar-sm" style="background-color: ${collaborator.avatarColor || '#687E96'}; color: white; opacity: 0.85;" title="協作者：${this.escapeHtml(collaborator.name)}">
                ${collaborator.name.charAt(0)}
              </div>
            ` : ''}
          </div>
        </td>

        <!-- Due Date -->
        <td class="task-cell" style="width: 100px; text-align: right;">
          ${dueHtml}
        </td>

        <!-- Quick Action Button & Delete -->
        <td class="task-cell" style="width: 130px; text-align: right;" onclick="event.stopPropagation();">
          <div style="display: flex; gap: 0.35rem; justify-content: flex-end; align-items: center;">
            ${actionBtnHtml}
            <button class="btn btn-icon btn-sm btn-delete-task" data-task-id="${task.id}" title="刪除此任務" style="color: var(--color-rose); opacity: 0.8; font-size: 0.85rem;">
              🗑️
            </button>
          </div>
        </td>
      </tr>
    `;
  }

  static bindEvents(container) {
    this.bindControlBarEvents(container);
    this.bindPhaseAndTaskEvents(container);
  }

  static bindControlBarEvents(container) {
    // Top new task button
    const btnNewTop = container.querySelector('#btn-new-task-top');
    if (btnNewTop) {
      btnNewTop.addEventListener('click', () => {
        window.openCreateTaskModal();
      });
    }

    // AI Generate Phases button (Toolbar)
    const btnAiPhases = container.querySelector('#btn-ai-generate-phases');
    if (btnAiPhases) {
      btnAiPhases.addEventListener('click', () => {
        this.handleAiGeneratePhases(container, btnAiPhases);
      });
    }

    // AI Generate All Tasks across phases
    const btnAiAllTasks = container.querySelector('#btn-ai-generate-all-tasks');
    if (btnAiAllTasks) {
      btnAiAllTasks.addEventListener('click', async () => {
        const project = appState.getActiveProject();
        if (!project || !project.phases || project.phases.length === 0) {
          Toast.warning('專案尚無階段分區，請先新增分區或使用 AI 生成階段！');
          return;
        }

        btnAiAllTasks.disabled = true;
        const originalHtml = btnAiAllTasks.innerHTML;
        btnAiAllTasks.innerHTML = `<span>⏳</span> AI 評估與生成中...`;

        await new Promise(r => setTimeout(r, 650));

        try {
          const evalResult = AIRecommender.evaluateAndGenerateTasks(project);
          if (evalResult.isSufficient) {
            Toast.info(evalResult.reason, 6000);
            return;
          }
          if (!evalResult.newTasks || evalResult.newTasks.length === 0) {
            Toast.warning('未能生成新任務，請確認階段分區設定。');
            return;
          }
          await appState.addTasks(evalResult.newTasks);
          Toast.success(evalResult.reason);
        } catch (err) {
          console.error(err);
          Toast.danger('AI 任務評估與生成失敗，請重試！');
        } finally {
          btnAiAllTasks.disabled = false;
          btnAiAllTasks.innerHTML = originalHtml;
        }
      });
    }

    // Add phase button
    const btnAddPhase = container.querySelector('#btn-add-phase-modal');
    if (btnAddPhase) {
      btnAddPhase.addEventListener('click', () => {
        window.openPhaseModal();
      });
    }

    // Filter controls
    const inputKeyword = container.querySelector('#task-filter-keyword');
    if (inputKeyword) {
      inputKeyword.addEventListener('input', (e) => {
        appState.taskFilter.keyword = e.target.value;
        this.render(container);
      });
    }

    const selectAssignee = container.querySelector('#task-filter-assignee');
    if (selectAssignee) {
      selectAssignee.addEventListener('change', (e) => {
        appState.taskFilter.assigneeId = e.target.value;
        this.render(container);
      });
    }

    const selectStatus = container.querySelector('#task-filter-status');
    if (selectStatus) {
      selectStatus.addEventListener('change', (e) => {
        appState.taskFilter.status = e.target.value;
        this.render(container);
      });
    }

    const selectPriority = container.querySelector('#task-filter-priority');
    if (selectPriority) {
      selectPriority.addEventListener('change', (e) => {
        appState.taskFilter.priority = e.target.value;
        this.render(container);
      });
    }

    const selectDifficulty = container.querySelector('#task-filter-difficulty');
    if (selectDifficulty) {
      selectDifficulty.addEventListener('change', (e) => {
        appState.taskFilter.difficulty = e.target.value;
        this.render(container);
      });
    }

    const btnReset = container.querySelector('#btn-reset-filters');
    if (btnReset) {
      btnReset.addEventListener('click', () => {
        appState.taskFilter = {
          keyword: '',
          assigneeId: 'all',
          status: 'all',
          difficulty: 'all',
          priority: 'all'
        };
        const kwEl = container.querySelector('#task-filter-keyword');
        if (kwEl) kwEl.value = '';
        const asEl = container.querySelector('#task-filter-assignee');
        if (asEl) asEl.value = 'all';
        const stEl = container.querySelector('#task-filter-status');
        if (stEl) stEl.value = 'all';
        const prEl = container.querySelector('#task-filter-priority');
        if (prEl) prEl.value = 'all';
        const dfEl = container.querySelector('#task-filter-difficulty');
        if (dfEl) dfEl.value = 'all';
        this.render(container);
      });
    }
  }

  static bindPhaseAndTaskEvents(container) {
    // Phase header collapse toggle
    container.querySelectorAll('[data-phase-toggle]').forEach(el => {
      el.addEventListener('click', () => {
        const phaseId = el.dataset.phaseToggle;
        if (this.collapsedPhases.has(phaseId)) {
          this.collapsedPhases.delete(phaseId);
        } else {
          this.collapsedPhases.add(phaseId);
        }
        this.render(container);
      });
    });

    // Quick add task button inside phase
    container.querySelectorAll('.btn-quick-add-task').forEach(btn => {
      btn.addEventListener('click', () => {
        const phaseId = btn.dataset.phaseId;
        window.openCreateTaskModal(phaseId);
      });
    });

    // AI Generate Phases button (Empty State)
    const btnEmptyAiPhases = container.querySelector('#btn-empty-ai-generate-phases');
    if (btnEmptyAiPhases) {
      btnEmptyAiPhases.addEventListener('click', () => {
        this.handleAiGeneratePhases(container, btnEmptyAiPhases);
      });
    }

    // Empty state Add Phase button
    const btnEmptyAddPhase = container.querySelector('#btn-empty-add-phase');
    if (btnEmptyAddPhase) {
      btnEmptyAddPhase.addEventListener('click', () => {
        window.openPhaseModal();
      });
    }

    // AI Generate Tasks for specific phase
    container.querySelectorAll('.btn-ai-generate-phase-tasks').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const phaseId = btn.dataset.phaseId;
        const project = appState.getActiveProject();
        if (!project) return;
        const phase = (project.phases || []).find(p => p.id === phaseId);
        if (!phase) return;

        btn.disabled = true;
        const originalHtml = btn.innerHTML;
        btn.innerHTML = `<span>⏳</span> 評估中...`;

        await new Promise(r => setTimeout(r, 500));

        try {
          const evalResult = AIRecommender.evaluateAndGenerateTasks(project, phaseId);
          if (evalResult.isSufficient) {
            Toast.info(evalResult.reason, 5000);
            return;
          }
          if (!evalResult.newTasks || evalResult.newTasks.length === 0) {
            Toast.warning('未能生成新任務，請確認此階段任務設定。');
            return;
          }
          await appState.addTasks(evalResult.newTasks);
          Toast.success(evalResult.reason);
        } catch (err) {
          console.error(err);
          Toast.danger('AI 階段任務評估與生成失敗！');
        } finally {
          btn.disabled = false;
          btn.innerHTML = originalHtml;
        }
      });
    });

    // Edit phase button
    container.querySelectorAll('.btn-edit-phase').forEach(btn => {
      btn.addEventListener('click', () => {
        const phaseId = btn.dataset.phaseId;
        const project = appState.getActiveProject();
        const phase = (project.phases || []).find(p => p.id === phaseId);
        if (phase) {
          window.openPhaseModal(phase);
        }
      });
    });

    // Delete single task button
    container.querySelectorAll('.btn-delete-task').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const taskId = btn.dataset.taskId;
        const project = appState.getActiveProject();
        const task = (project?.tasks || []).find(t => t.id === taskId);
        if (confirm(`確定要刪除任務「${task?.title || ''}」嗎？此操作將自資料庫中移除。`)) {
          try {
            await appState.deleteTask(taskId);
            Toast.success(`任務「${task?.title || ''}」已成功刪除！`);
          } catch (err) {
            Toast.danger('刪除任務失敗！');
          }
        }
      });
    });

    // Delete phase button with foolproof check
    container.querySelectorAll('.btn-delete-phase').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const phaseId = btn.dataset.phaseId;
        const project = appState.getActiveProject();
        if (!project) return;
        const phase = (project.phases || []).find(p => p.id === phaseId);
        const taskCount = (project.tasks || []).filter(t => t.phaseId === phaseId).length;

        const confirmMsg = taskCount > 0
          ? `確定要刪除階段分區「${phase?.title || ''}」嗎？此階段內的 ${taskCount} 項任務也將一併刪除。`
          : `確定要刪除階段分區「${phase?.title || ''}」嗎？`;

        if (confirm(confirmMsg)) {
          try {
            await appState.deletePhase(phaseId);
            Toast.success(`已成功刪除階段分區「${phase?.title || ''}」！`);
          } catch (err) {
            Toast.danger(err.message || '刪除階段分區失敗！');
          }
        }
      });
    });

    // Task row click opens task modal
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

    // Quick Action: Claim (接手)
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

    // Quick Action: Start (開始)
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
  }

  static async handleAiGeneratePhases(container, triggerBtn) {
    const project = appState.getActiveProject();
    if (!project) return;

    if (triggerBtn) {
      triggerBtn.disabled = true;
      triggerBtn.dataset.originalHtml = triggerBtn.innerHTML;
      triggerBtn.innerHTML = `<span>⏳</span> AI 評估階段中...`;
    }

    await new Promise(r => setTimeout(r, 650));

    try {
      const evalResult = AIRecommender.evaluateAndGeneratePhases(project);

      // 若 AI 評估現有階段分區已涵蓋完整生命週期且充足
      if (evalResult.isSufficient) {
        Toast.info(evalResult.reason, 6000);
        return;
      }

      if (!evalResult.newPhases || evalResult.newPhases.length === 0) {
        Toast.warning('AI 未能規劃出新階段分區，請確認專案名稱與簡介。');
        return;
      }

      await appState.savePhasesBatch(evalResult.newPhases);
      Toast.success(evalResult.reason);
      this.render(container);
    } catch (err) {
      console.error(err);
      Toast.danger('AI 規劃階段分區失敗，請重試！');
    } finally {
      if (triggerBtn && triggerBtn.dataset.originalHtml) {
        triggerBtn.disabled = false;
        triggerBtn.innerHTML = triggerBtn.dataset.originalHtml;
      }
    }
  }

  static escapeHtml(str) {
    if (!str) return '';
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
}
