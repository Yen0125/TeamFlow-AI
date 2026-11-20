<template>
  <div class="notifications-dropdown card" @click.stop>
    <div class="notif-header">
      <div style="font-weight: 600; font-size: 0.9rem;">🔔 訊息中心</div>
      <button
        v-if="projectStore.unreadNotificationCount > 0"
        type="button"
        class="btn-mark-all"
        @click="projectStore.markAllNotificationsRead()"
      >
        全部標為已讀
      </button>
    </div>

    <div class="notif-list">
      <div v-if="projectStore.notifications.length === 0" class="notif-empty">
        目前尚無通知訊息
      </div>

      <div
        v-for="notif in projectStore.notifications"
        :key="notif.id"
        :class="['notif-item', { unread: !notif.isRead }]"
        @click="handleNotificationClick(notif)"
      >
        <div class="notif-avatar" :style="{ backgroundColor: notif.senderColor || '#6B8F77' }">
          {{ notif.senderName?.charAt(0) || '通' }}
        </div>
        <div class="notif-content">
          <div class="notif-title">{{ notif.title }}</div>
          <div class="notif-text">{{ notif.content }}</div>
          <div class="notif-time">{{ formatDateTime(notif.createdAt) }}</div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue';
import { useRouter } from 'vue-router';
import { useProjectStore } from '../../stores/project';
import { useUiStore } from '../../stores/ui';
import { formatDateTime, type NotificationItem } from '../../types';

const router = useRouter();
const projectStore = useProjectStore();
const uiStore = useUiStore();

const emit = defineEmits(['close']);

function handleKeyDown(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    emit('close');
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeyDown);
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeyDown);
});

async function handleNotificationClick(notif: NotificationItem) {
  if (!notif.isRead) {
    await projectStore.markNotificationRead(notif.id);
  }

  if (notif.projectId && notif.projectId !== projectStore.activeProjectId) {
    projectStore.setActiveProject(notif.projectId);
  }

  if (notif.taskId) {
    router.push('/board');
    // Open task detail
    const task = projectStore.activeProject?.tasks.find(t => t.id === notif.taskId);
    if (task) {
      uiStore.openModal('modal-task-detail', task);
    }
  }

  emit('close');
}
</script>

<style scoped>
.notifications-dropdown {
  position: absolute;
  top: 100%;
  right: 0;
  margin-top: 0.5rem;
  width: 320px;
  max-width: 90vw;
  box-shadow: var(--shadow-lg);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-lg);
  background: var(--bg-surface);
  z-index: 1000;
  overflow: hidden;
}

.notif-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.75rem 1rem;
  border-bottom: 1px solid var(--border-subtle);
  background: var(--bg-subtle);
}

.btn-mark-all {
  background: none;
  border: none;
  color: var(--color-sage-dark);
  font-size: 0.75rem;
  cursor: pointer;
}

.btn-mark-all:hover {
  text-decoration: underline;
}

.notif-list {
  max-height: 380px;
  overflow-y: auto;
}

.notif-empty {
  padding: 2rem 1rem;
  text-align: center;
  color: var(--text-muted);
  font-size: 0.85rem;
}

.notif-item {
  display: flex;
  gap: 0.65rem;
  padding: 0.75rem 1rem;
  border-bottom: 1px solid var(--border-subtle);
  cursor: pointer;
  transition: background 0.15s ease;
}

.notif-item:hover {
  background: var(--bg-subtle);
}

.notif-item.unread {
  background: var(--color-sage-light);
  border-left: 3px solid var(--color-sage);
}

.notif-avatar {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  color: white;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.75rem;
  font-weight: 600;
  flex-shrink: 0;
}

.notif-content {
  flex: 1;
  min-width: 0;
}

.notif-title {
  font-size: 0.825rem;
  font-weight: 600;
  color: var(--text-main);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.notif-text {
  font-size: 0.775rem;
  color: var(--text-secondary);
  line-height: 1.35;
  margin-top: 0.15rem;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.notif-time {
  font-size: 0.7rem;
  color: var(--text-muted);
  margin-top: 0.25rem;
}
</style>
