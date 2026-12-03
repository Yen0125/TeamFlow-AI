<template>
  <article class="task-list-row">
    <div class="task-list-summary">
      <div class="task-list-titleline">
        <button type="button" class="text-action" @click="uiStore.openModal('modal-task-detail', task)">{{ task.title }}</button>
        <span :class="['badge', status.badgeClass]"><span class="badge-dot"></span>{{ status.label }}</span>
        <span :class="['badge', priority.badgeClass]">{{ priority.label }}優先度</span>
      </div>
      <p v-if="task.description" class="task-list-description">{{ task.description }}</p>
    </div>
    <div class="task-list-details">
      <div class="task-list-metadata">
        <UserAvatar v-if="assignee" :name="assignee.name" :avatar-url="assignee.avatar"
          :avatar-color="assignee.avatarColor" size="xs" />
        <span v-else>未指派</span>
        <span v-if="task.checklist?.length" class="mono-metadata" title="檢驗項目完成度">
          <AppIcon name="checklist" /> {{ task.checklist.filter(item => item.done).length }}/{{ task.checklist.length }}
        </span>
        <span class="mono-metadata"><AppIcon name="schedule" /> {{ task.estimatedHours || 2 }} hr</span>
        <span class="mono-metadata"><AppIcon name="calendar_today" /> {{ task.dueDate || '無期限' }}</span>
      </div>
      <div class="task-list-actions">
        <button v-if="task.status === 'backlog'" type="button" class="btn btn-primary btn-sm" :disabled="isMoving" @click="moveTask('todo')">接手</button>
        <button v-else-if="task.status === 'todo' && canManage" type="button" class="btn btn-secondary btn-sm" :disabled="isMoving" @click="moveTask('inprogress')">開始</button>
        <button v-else-if="task.status === 'inprogress' && canManage" type="button" class="btn btn-secondary btn-sm" :disabled="isMoving" @click="moveTask('review')">
          {{ projectStore.activeProject?.requireReview === false ? '完成' : '提審' }}
        </button>
        <template v-else-if="task.status === 'review'">
          <span v-if="isAssignee" class="badge badge-slate" title="主責人需等待其他組員審核">待他人審核</span>
          <button v-else type="button" class="btn btn-primary btn-sm" :disabled="isMoving" @click="projectStore.approveTaskReview(task.id)">審核通過</button>
        </template>
        <button v-if="canManage" type="button" class="btn btn-icon" aria-label="編輯任務" title="編輯任務" :disabled="isMoving"
          @click="uiStore.openModal('modal-task-form', task)"><AppIcon name="edit" /></button>
        <button v-if="projectStore.isLeader || isAssignee" type="button" class="btn btn-icon task-delete-button"
          aria-label="刪除任務" title="刪除任務" :disabled="isMoving" @click="emit('delete', task)"><AppIcon name="delete" /></button>
      </div>
    </div>
  </article>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useAuthStore } from '../../stores/auth';
import { useProjectStore } from '../../stores/project';
import { useUiStore } from '../../stores/ui';
import { TASK_PRIORITY_CONFIG, TASK_STATUS_CONFIG, type Task } from '../../types';
import AppIcon from '../common/AppIcon.vue';
import UserAvatar from '../common/UserAvatar.vue';

const { task } = defineProps<{ task: Task }>();
const emit = defineEmits<{ delete: [task: Task] }>();
const authStore = useAuthStore();
const projectStore = useProjectStore();
const uiStore = useUiStore();
const isMoving = ref(false);
const status = computed(() => TASK_STATUS_CONFIG[task.status] ?? TASK_STATUS_CONFIG.todo);
const priority = computed(() => TASK_PRIORITY_CONFIG[task.priority] ?? TASK_PRIORITY_CONFIG.medium);
const isAssignee = computed(() => task.assigneeId === authStore.currentUser?.id);
const canManage = computed(() => projectStore.isLeader || isAssignee.value || task.collaboratorId === authStore.currentUser?.id);
const assignee = computed(() => {
  if (!task.assigneeId) return null;
  return projectStore.activeProject?.members.find(member => member.id === task.assigneeId) ?? {
    name: task.assigneeId,
    avatarColor: '#8E9AAF',
    avatar: null
  };
});

async function moveTask(status: Task['status']) {
  isMoving.value = true;
  try {
    await projectStore.moveTask(task.id, status);
  } catch {
    // The store restores the task and shows the API error.
  } finally {
    isMoving.value = false;
  }
}
</script>
