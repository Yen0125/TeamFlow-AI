<template>
  <div
    :class="[
      'kanban-card',
      { 'pulse-stuck': task.status === 'blocked', 'is-not-draggable': !isDraggable }
    ]"
    :draggable="isDraggable"
    @dragstart="handleDragStart"
    @dragend="handleDragEnd"
    @click="handleClick"
    :title="isAssignedToOther && !isLeader ? '此任務已由其他組員接手，您無法拖曳移動' : ''"
  >
    <div class="kanban-card-meta">
      <span :class="['badge', priorityConfig.badgeClass]" style="font-size: 0.7rem;">
        {{ priorityConfig.label }}優先度
      </span>
      <span style="font-size: 0.75rem; color: var(--text-muted);">
        ⏱️ {{ task.estimatedHours || 2 }} hr
      </span>
    </div>

    <div class="kanban-card-title">{{ task.title }}</div>

    <div v-if="task.status === 'blocked' && task.blocker" class="kanban-blocker-tag">
      <span>⚠️</span>
      <div style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
        {{ task.blocker.reason }}
      </div>
    </div>

    <div class="kanban-card-footer">
      <!-- Assignee / Collaborator avatars -->
      <div style="display: flex; align-items: center; gap: 0.35rem;">
        <div
          v-if="assignee"
          class="avatar avatar-sm"
          :style="{ backgroundColor: assignee.avatarColor || '#6B8F77', color: 'white' }"
          :title="`主責人：${assignee.name}`"
        >
          {{ assignee.name.charAt(0) }}
        </div>
        <span v-else class="badge badge-slate" style="font-size: 0.65rem;">無主責人</span>

        <div
          v-if="collaborator"
          class="avatar avatar-sm"
          :style="{ backgroundColor: collaborator.avatarColor || '#687E96', color: 'white', opacity: 0.85 }"
          :title="`協作者：${collaborator.name}`"
        >
          {{ collaborator.name.charAt(0) }}
        </div>
      </div>

      <!-- Checklist & due badge -->
      <div style="display: flex; align-items: center; gap: 0.35rem;" @click.stop>
        <span
          v-if="checklistTotal > 0"
          style="font-size: 0.725rem; color: var(--text-muted); margin-right: 0.2rem;"
        >
          ☑️ {{ checklistDone }}/{{ checklistTotal }}
        </span>

        <!-- Quick lifecycle buttons -->
        <button
          v-if="task.status === 'backlog'"
          type="button"
          class="btn btn-primary btn-sm btn-quick"
          @click="projectStore.moveTask(task.id, 'todo')"
        >
          🙋 接手
        </button>
        <button
          v-else-if="task.status === 'todo' && (isLeader || task.assigneeId === currentUserId || task.collaboratorId === currentUserId)"
          type="button"
          class="btn btn-primary btn-sm btn-quick"
          style="background-color: var(--color-apricot-dark);"
          @click="projectStore.moveTask(task.id, 'inprogress')"
        >
          🚀 開始
        </button>
        <button
          v-else-if="task.status === 'inprogress' && (isLeader || task.assigneeId === currentUserId || task.collaboratorId === currentUserId)"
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
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useAuthStore } from '../../stores/auth';
import { useProjectStore } from '../../stores/project';
import { useUiStore } from '../../stores/ui';
import { TASK_PRIORITY_CONFIG, type Task } from '../../types';

const props = defineProps<{
  task: Task;
}>();

const authStore = useAuthStore();
const projectStore = useProjectStore();
const uiStore = useUiStore();

const priorityConfig = computed(() => {
  return TASK_PRIORITY_CONFIG[props.task.priority] || TASK_PRIORITY_CONFIG.medium;
});

const assignee = computed(() => {
  return projectStore.activeProject?.members.find(m => m.id === props.task.assigneeId);
});

const collaborator = computed(() => {
  return projectStore.activeProject?.members.find(m => m.id === props.task.collaboratorId);
});

const checklistTotal = computed(() => props.task.checklist?.length || 0);
const checklistDone = computed(() => props.task.checklist?.filter(c => c.done).length || 0);

const isLeader = computed(() => projectStore.isLeader);
const currentUserId = computed(() => authStore.currentUser?.id);

const isAssignedToOther = computed(() => {
  if (!props.task.assigneeId) return false;
  return props.task.assigneeId !== currentUserId.value && props.task.collaboratorId !== currentUserId.value;
});

const isDraggable = computed(() => {
  if (isLeader.value) return true;
  return !isAssignedToOther.value;
});

function handleClick() {
  uiStore.openModal('modal-task-detail', props.task);
}

function handleDragStart(e: DragEvent) {
  if (!isDraggable.value) {
    e.preventDefault();
    uiStore.showToast('⚠️ 權限限制：此任務已由其他組員接手，僅專案組長有權跨成員重新分派！', 'warning');
    return;
  }
  if (e.dataTransfer) {
    e.dataTransfer.setData('text/plain', props.task.id);
    e.dataTransfer.effectAllowed = 'move';
  }
  (e.target as HTMLElement).classList.add('is-dragging');
}

function handleDragEnd(e: DragEvent) {
  (e.target as HTMLElement).classList.remove('is-dragging');
}
</script>

<style scoped>
.btn-quick {
  font-size: 0.72rem;
  padding: 0.2rem 0.5rem;
}
</style>
