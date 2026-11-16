<template>
  <div class="view-container">
    <WorkspaceHeader />

    <div v-if="projectStore.activeProject" class="tasks-management-wrapper">
      <!-- Tasks Control & Filter Bar -->
      <div class="tasks-control-bar card">
        <div class="filters-group">
          <!-- Keyword search -->
          <div class="search-input-wrapper">
            <span class="search-icon">🔍</span>
            <input
              type="text"
              v-model="filterKeyword"
              class="form-input"
              placeholder="搜尋任務名稱或說明關鍵字..."
            />
          </div>

          <!-- 搜尋列下方三個下拉選取框橫向並排排列 (Flexbox) -->
          <div class="filter-selects-row">
            <!-- Member Filter -->
            <select v-model="filterMember" class="form-select">
              <option value="all">所有負責成員</option>
              <option
                v-for="member in projectStore.activeProject.members"
                :key="member.id"
                :value="member.id"
              >
                {{ member.name }}
              </option>
            </select>

            <!-- Status Filter -->
            <select v-model="filterStatus" class="form-select">
              <option value="all">所有任務狀態</option>
              <option value="backlog">待分派</option>
              <option value="todo">待處理</option>
              <option value="inprogress">進行中</option>
              <option value="review">待審核</option>
              <option value="done">已完成</option>
              <option value="blocked">暫停/需協助</option>
            </select>

            <!-- Priority Filter -->
            <select v-model="filterPriority" class="form-select">
              <option value="all">所有優先度</option>
              <option value="urgent">🔴 緊急優先</option>
              <option value="high">🟠 高優先度</option>
              <option value="medium">🟡 中優先度</option>
              <option value="low">🟢 低優先度</option>
            </select>
          </div>
        </div>

        <div class="top-action-buttons">
          <button
            type="button"
            class="btn btn-ai-sparkle btn-sm"
            @click="handleAIGeneratePhases"
          >
            <span>✨</span> AI 智慧生成分區
          </button>
          <button
            type="button"
            class="btn btn-ai-sparkle btn-sm"
            @click="handleAIGenerateAllTasks"
          >
            <span>✨</span> AI 智慧生成任務
          </button>
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            @click="uiStore.openModal('modal-phase-form')"
          >
            <span>📁</span> 新增分區
          </button>
          <button
            type="button"
            class="btn btn-primary btn-sm"
            @click="uiStore.openModal('modal-task-form')"
          >
            <span>+</span> 新增任務
          </button>
        </div>
      </div>

      <!-- Phases & Tasks Stream -->
      <div class="phases-container">
        <div v-if="projectStore.activeProject.phases.length === 0" class="empty-state card">
          <div style="font-size: 2rem; margin-bottom: 0.5rem;">📁</div>
          <h3 style="font-size: 1.15rem; font-weight: 600; margin-bottom: 0.5rem;">尚未建立階段分區</h3>
          <p style="color: var(--text-muted); font-size: 0.9rem; margin-bottom: 1.25rem;">
            專案尚未建立階段分區，可點擊「AI 智慧生成分區」自動規劃里程碑與各分區目標，或手動新增分區。
          </p>
          <div style="display: flex; gap: 0.75rem; justify-content: center;">
            <button type="button" class="btn btn-ai-sparkle" @click="handleAIGeneratePhases">
              <span>✨</span> AI 智慧生成分區
            </button>
            <button type="button" class="btn btn-secondary" @click="uiStore.openModal('modal-phase-form')">
              <span>📁</span> 新增分區
            </button>
          </div>
        </div>

        <div
          v-for="phase in sortedPhases"
          :key="phase.id"
          class="phase-group"
        >
          <!-- Phase Header -->
          <div class="phase-header" @click="togglePhaseCollapse(phase.id)">
            <div class="phase-title-left">
              <div style="display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap;">
                <span>{{ collapsedPhases.has(phase.id) ? '▶' : '▼' }}</span>
                <span style="font-weight: 600;">{{ phase.title }}</span>
                <span class="badge badge-slate" style="font-size: 0.75rem;">
                  {{ getPhaseTasks(phase.id).length }} 任務
                </span>
              </div>
              <div v-if="phase.goal" class="phase-goal">
                🎯 分區目標：{{ phase.goal }}
              </div>
            </div>

            <div class="phase-header-actions" @click.stop>
              <!-- 獨立 AI 智慧生成任務按鈕 (需求 7) -->
              <button
                type="button"
                class="btn btn-secondary btn-sm"
                title="針對此階段分區智慧生成任務"
                @click="handleAIGeneratePhaseTasks(phase)"
              >
                ✨ AI 智慧生成任務
              </button>
              <button
                type="button"
                class="btn btn-subtle btn-sm"
                @click="uiStore.openModal('modal-task-form', { phaseId: phase.id })"
              >
                + 快速建立
              </button>
              <button
                type="button"
                class="btn btn-icon btn-sm"
                title="編輯分區"
                @click="uiStore.openModal('modal-phase-form', phase)"
              >
                ✏️
              </button>
              <button
                type="button"
                class="btn btn-icon btn-sm"
                title="刪除分區"
                @click="handleDeletePhase(phase)"
              >
                🗑️
              </button>
            </div>
          </div>

          <!-- Phase Content -->
          <div v-show="!collapsedPhases.has(phase.id)" class="phase-content">
            <div v-if="getFilteredPhaseTasks(phase.id).length === 0" class="phase-empty-note">
              {{ getPhaseTasks(phase.id).length > 0 ? '此分區內無符合篩選條件的任務' : '此階段目前尚無任務，點擊「+ 快速建立」開始新增' }}
            </div>

            <div v-else class="tasks-table-responsive">
              <div
                v-for="task in getFilteredPhaseTasks(phase.id)"
                :key="task.id"
                class="task-row card"
                @click="uiStore.openModal('modal-task-detail', task)"
              >
                <!-- Row 1: Status badge -->
                <div class="task-cell-status">
                  <span :class="['badge', getStatusBadge(task.status).badgeClass]">
                    <span class="badge-dot"></span>
                    {{ getStatusBadge(task.status).label }}
                  </span>
                </div>

                <!-- Row 2: Title & description -->
                <div class="task-cell-content">
                  <div class="task-cell-title">
                    <span>{{ task.title }}</span>
                    <span v-if="task.status === 'blocked'" class="badge badge-rose" style="font-size: 0.7rem;">
                      ⚠️ 卡關求助
                    </span>
                    <span :class="['badge', getPriorityBadge(task.priority).badgeClass]" style="font-size: 0.7rem;">
                      {{ getPriorityBadge(task.priority).label }}
                    </span>
                  </div>
                  <div v-if="task.description" class="task-cell-desc">
                    {{ task.description }}
                  </div>
                </div>

                <!-- Row 3: Horizontal metadata flex row (Checklist, Hours, Assignee, Due) -->
                <div class="task-cell-checklist">
                  {{ task.checklist && task.checklist.length > 0 ? `☑️ ${task.checklist.filter(c => c.done).length}/${task.checklist.length}` : '—' }}
                </div>

                <div class="task-cell-hours">
                  ⏱️ {{ task.estimatedHours || 2 }} hr
                </div>

                <div class="task-cell-assignee">
                  <div v-if="getAssignee(task.assigneeId)" class="assignee-wrap">
                    <div
                      class="avatar avatar-sm"
                      :style="{ backgroundColor: getAssignee(task.assigneeId)?.avatarColor || '#6B8F77', color: 'white' }"
                      :title="getAssignee(task.assigneeId)?.name"
                    >
                      {{ getAssignee(task.assigneeId)?.name.charAt(0) }}
                    </div>
                  </div>
                  <span v-else style="font-size: 0.75rem; color: var(--text-muted);">未指派</span>
                </div>

                <div class="task-cell-due">
                  <span style="font-size: 0.8rem; color: var(--text-muted);">
                    {{ task.dueDate || '無期限' }}
                  </span>
                </div>

                <!-- Row 4: Action buttons divider & Quick actions -->
                <div class="task-cell-actions" @click.stop>
                  <div class="actions-wrapper">
                    <!-- Quick lifecycle button -->
                    <button
                      v-if="task.status === 'backlog'"
                      type="button"
                      class="btn btn-primary btn-sm btn-quick"
                      @click="projectStore.moveTask(task.id, 'todo')"
                    >
                      🙋 接手
                    </button>
                    <button
                      v-else-if="task.status === 'todo' && (projectStore.isLeader || task.assigneeId === authStore.currentUser?.id || task.collaboratorId === authStore.currentUser?.id)"
                      type="button"
                      class="btn btn-primary btn-sm btn-quick"
                      style="background-color: var(--color-apricot-dark);"
                      @click="projectStore.moveTask(task.id, 'inprogress')"
                    >
                      🚀 開始
                    </button>
                    <button
                      v-else-if="task.status === 'inprogress' && (projectStore.isLeader || task.assigneeId === authStore.currentUser?.id || task.collaboratorId === authStore.currentUser?.id)"
                      type="button"
                      class="btn btn-secondary btn-sm btn-quick"
                      @click="projectStore.moveTask(task.id, 'review')"
                    >
                      📤 提審
                    </button>
                    <button
                      v-else-if="task.status === 'review'"
                      type="button"
                      class="btn btn-primary btn-sm btn-quick"
                      style="background-color: var(--color-sage-dark);"
                      @click="uiStore.openModal('modal-task-detail', task)"
                    >
                      ✓ 審核
                    </button>

                    <button
                      v-if="projectStore.isLeader || task.assigneeId === authStore.currentUser?.id"
                      type="button"
                      class="btn btn-icon btn-sm btn-delete-task"
                      title="刪除任務"
                      @click="handleDeleteTask(task)"
                    >
                      🗑️
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import { useProjectStore } from '../stores/project';
import { useUiStore } from '../stores/ui';
import { api } from '../api';
import { TASK_STATUS_CONFIG, TASK_PRIORITY_CONFIG, type Task, type TaskStatusKey, type TaskPriorityKey } from '../types';
import WorkspaceHeader from '../components/layout/WorkspaceHeader.vue';

const projectStore = useProjectStore();
const uiStore = useUiStore();

const filterKeyword = ref('');
const filterMember = ref('all');
const filterStatus = ref('all');
const filterPriority = ref('all');

const collapsedPhases = ref(new Set<string>());

const sortedPhases = computed(() => {
  return [...(projectStore.activeProject?.phases || [])].sort((a, b) => (a.order || 0) - (b.order || 0));
});

function togglePhaseCollapse(phaseId: string) {
  if (collapsedPhases.value.has(phaseId)) {
    collapsedPhases.value.delete(phaseId);
  } else {
    collapsedPhases.value.add(phaseId);
  }
}

function getPhaseTasks(phaseId: string): Task[] {
  return (projectStore.activeProject?.tasks || []).filter(t => t.phaseId === phaseId);
}

function getFilteredPhaseTasks(phaseId: string): Task[] {
  return getPhaseTasks(phaseId).filter(task => {
    if (filterKeyword.value.trim()) {
      const kw = filterKeyword.value.trim().toLowerCase();
      const match = (task.title || '').toLowerCase().includes(kw) || (task.description || '').toLowerCase().includes(kw);
      if (!match) return false;
    }
    if (filterMember.value !== 'all') {
      if (task.assigneeId !== filterMember.value && task.collaboratorId !== filterMember.value) {
        return false;
      }
    }
    if (filterStatus.value !== 'all' && task.status !== filterStatus.value) {
      return false;
    }
    if (filterPriority.value !== 'all' && task.priority !== filterPriority.value) {
      return false;
    }
    return true;
  });
}

function getAssignee(id?: string | null) {
  return projectStore.activeProject?.members.find(m => m.id === id);
}

function getStatusBadge(status: TaskStatusKey) {
  return TASK_STATUS_CONFIG[status] || TASK_STATUS_CONFIG.todo;
}

function getPriorityBadge(priority: TaskPriorityKey) {
  return TASK_PRIORITY_CONFIG[priority] || TASK_PRIORITY_CONFIG.medium;
}

async function handleDeletePhase(phase: Phase) {
  const count = (projectStore.activeProject?.tasks || []).filter(t => t.phaseId === phase.id).length;
  let confirmMsg = `確定要刪除階段分區「${phase.title}」嗎？`;
  if (count > 0) {
    confirmMsg = `刪除分區時會一併刪除其中的 ${count} 個任務，請問是否確認刪除？`;
  }
  if (confirm(confirmMsg)) {
    await projectStore.deletePhase(phase.id);
  }
}

async function handleAIGeneratePhaseTasks(phase: Phase) {
  if (!projectStore.activeProject) return;
  const proj = projectStore.activeProject;
  uiStore.showToast(`AI 正在為「${phase.title}」規劃任務中...⏳`, 'info');
  try {
    const res = await api.aiGenerateTasks(
      proj.title,
      proj.goal || proj.description || '',
      phase.title,
      phase.goal || ''
    );
    if (res && res.success && res.tasks) {
      for (const t of res.tasks) {
        t.phaseId = phase.id;
        await projectStore.saveTask(t);
      }
      uiStore.showToast(`「${phase.title}」AI 任務規劃完成！✨`, 'success');
    }
  } catch (err: any) {
    uiStore.showToast('AI 生成失敗：' + err.message, 'danger');
  }
}

async function handleDeleteTask(task: Task) {
  if (confirm(`確定要刪除任務「${task.title}」嗎？`)) {
    await projectStore.deleteTask(task.id);
  }
}

async function handleAIGeneratePhases() {
  if (!projectStore.activeProject) return;
  const proj = projectStore.activeProject;
  uiStore.showToast('AI 正在依據專案目標規劃階段分區中...⏳', 'info');
  try {
    const res = await api.aiGeneratePhases(proj.title, proj.goal || proj.description || '');
    if (res && res.success && res.phases) {
      for (const p of res.phases) {
        await projectStore.savePhase(p);
      }
      uiStore.showToast('AI 階段分區生成完成！✨', 'success');
    }
  } catch (err: any) {
    uiStore.showToast('AI 生成失敗：' + err.message, 'danger');
  }
}

async function handleAIGenerateAllTasks() {
  if (!projectStore.activeProject) return;
  const proj = projectStore.activeProject;
  if (proj.phases.length === 0) {
    uiStore.showToast('請先建立或由 AI 生成階段分區後，再規劃任務！', 'warning');
    return;
  }
  uiStore.showToast('AI 正在為專案所有分區規劃具體任務...⏳', 'info');
  try {
    const res = await api.aiGenerateAllTasks(proj.title, proj.goal || proj.description || '', proj.phases);
    if (res && res.success && res.tasks) {
      for (const t of res.tasks) {
        await projectStore.saveTask(t);
      }
      uiStore.showToast('AI 任務自動規劃完成！✨', 'success');
    }
  } catch (err: any) {
    uiStore.showToast('AI 任務生成失敗：' + err.message, 'danger');
  }
}
</script>

<style scoped>
.view-container {
  max-width: 1600px;
  margin: 0 auto;
  padding: 0.85rem 1rem;
  box-sizing: border-box;
}

.tasks-control-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.85rem;
  padding: 0.85rem 1rem;
  margin-bottom: 1.25rem;
  flex-wrap: wrap;
}

.filters-group {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  flex: 1;
  min-width: 280px;
}

.search-input-wrapper {
  position: relative;
  width: 100%;
}

.search-icon {
  position: absolute;
  left: 10px;
  top: 50%;
  transform: translateY(-50%);
  font-size: 0.8rem;
  color: var(--text-muted);
}

.search-input-wrapper .form-input {
  padding-left: 2rem;
  width: 100%;
  box-sizing: border-box;
}

.filter-selects-row {
  display: flex !important;
  flex-direction: row !important;
  align-items: center !important;
  gap: 0.5rem !important;
  width: 100% !important;
}

.filter-selects-row .form-select {
  flex: 1 !important;
  min-width: 0 !important;
  font-size: 0.825rem;
}

.top-action-buttons {
  display: flex;
  gap: 0.5rem;
  align-items: center;
  flex-wrap: wrap;
}

.phase-group {
  margin-bottom: 1.25rem;
}

.phase-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.75rem 1rem;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  cursor: pointer;
  margin-bottom: 0.5rem;
}

.phase-goal {
  font-size: 0.8rem;
  color: var(--text-muted);
  margin-left: 1.25rem;
  line-height: 1.4;
}

.phase-header-actions {
  display: flex;
  gap: 0.35rem;
  align-items: center;
}

.phase-empty-note {
  padding: 1.25rem;
  text-align: center;
  color: var(--text-muted);
  font-size: 0.85rem;
  background: var(--bg-surface);
  border: 1px dashed var(--border-subtle);
  border-radius: var(--radius-md);
  margin-bottom: 0.5rem;
}

.tasks-table-responsive {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.task-row {
  display: flex;
  flex-direction: row;
  flex-wrap: wrap;
  align-items: center;
  padding: 0.85rem 1rem;
  cursor: pointer;
  transition: all 0.15s ease;
}

.task-row:hover {
  background: #FCFDFB;
  border-color: var(--border-medium);
  box-shadow: var(--shadow-xs);
}

.task-cell-status {
  width: 100%;
  flex: 0 0 100%;
  margin-bottom: 0.35rem;
}

.task-cell-content {
  width: 100%;
  flex: 0 0 100%;
  margin-bottom: 0.45rem;
}

.task-cell-title {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  font-weight: 600;
  color: var(--text-main);
  flex-wrap: wrap;
}

.task-cell-desc {
  font-size: 0.78rem;
  color: var(--text-muted);
  margin-top: 0.2rem;
  line-height: 1.4;
}

/* Horizontal Metadata Flex Row (Checklist, Hours, Assignee, Due) */
.task-cell-checklist,
.task-cell-hours,
.task-cell-assignee,
.task-cell-due {
  display: inline-flex !important;
  width: auto !important;
  flex: 0 0 auto !important;
  align-items: center !important;
  margin-right: 0.75rem !important;
  font-size: 0.8rem !important;
  color: var(--text-secondary);
}

.task-cell-actions {
  width: 100%;
  flex: 0 0 100%;
  margin-top: 0.4rem;
  padding-top: 0.5rem;
  border-top: 1px dashed var(--border-subtle);
}

.actions-wrapper {
  display: flex;
  justify-content: space-between;
  align-items: center;
  width: 100%;
}

.btn-quick {
  font-size: 0.72rem;
  padding: 0.2rem 0.5rem;
}

.btn-delete-task {
  color: var(--color-rose);
  opacity: 0.8;
}
</style>
