<template>
  <div class="app-root">
    <!-- Top Navigation Bar -->
    <Navbar v-if="authStore.isLoggedIn && route.name !== 'Auth'" />

    <!-- Main View Viewport -->
    <main class="app-main">
      <router-view v-slot="{ Component }">
        <keep-alive>
          <component :is="Component" />
        </keep-alive>
      </router-view>
    </main>

    <!-- Global Modals Container -->
    <TaskDetailModal />
    <TaskFormModal />
    <PhaseFormModal />
    <BlockerModal />
    <MemberFormModal />
    <ProjectCreateModal />
    <ProjectJoinModal />

    <!-- Global Visual Feedbacks -->
    <ToastContainer />
    <ConfettiCanvas />
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue';
import { useRoute } from 'vue-router';
import { useAuthStore } from './stores/auth';
import { useProjectStore } from './stores/project';

import Navbar from './components/layout/Navbar.vue';
import ToastContainer from './components/common/ToastContainer.vue';
import ConfettiCanvas from './components/common/ConfettiCanvas.vue';

// Modals
import TaskDetailModal from './components/modals/TaskDetailModal.vue';
import TaskFormModal from './components/modals/TaskFormModal.vue';
import PhaseFormModal from './components/modals/PhaseFormModal.vue';
import BlockerModal from './components/modals/BlockerModal.vue';
import MemberFormModal from './components/modals/MemberFormModal.vue';
import ProjectCreateModal from './components/modals/ProjectCreateModal.vue';
import ProjectJoinModal from './components/modals/ProjectJoinModal.vue';

const route = useRoute();
const authStore = useAuthStore();
const projectStore = useProjectStore();

// 2 分鐘無操作自動閒置休眠機制（Idle Tracker）
let idleTimer: any = null;
let isIdle = false;
const IDLE_TIMEOUT_MS = 2 * 60 * 1000; // 2 分鐘

function resetIdleTimer() {
  if (isIdle) {
    // 從閒置中喚醒：若分頁可見且已登入，立即恢復同步並更新資料
    isIdle = false;
    if (!document.hidden && authStore.isLoggedIn) {
      if (projectStore.activeProjectId) {
        projectStore.fetchActiveProject(projectStore.activeProjectId, true);
      }
      projectStore.fetchNotifications();
      projectStore.startRealtimeSync();
    }
  }

  if (idleTimer) clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    // 超過 2 分鐘無操作，自動進入休眠狀態並暫停背景連線
    isIdle = true;
    projectStore.stopRealtimeSync();
  }, IDLE_TIMEOUT_MS);
}

const userActivityEvents = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'];

// 監聽網頁能見度切換：使用者切換分頁或背景時斷開連線，重新切回時自動同步
function handleVisibilityChange() {
  if (document.hidden) {
    projectStore.stopRealtimeSync();
  } else if (!isIdle && authStore.isLoggedIn) {
    if (projectStore.activeProjectId) {
      projectStore.fetchActiveProject(projectStore.activeProjectId, true);
    }
    projectStore.fetchNotifications();
    projectStore.startRealtimeSync();
  }
}

onMounted(async () => {
  document.addEventListener('visibilitychange', handleVisibilityChange);
  userActivityEvents.forEach(evt => window.addEventListener(evt, resetIdleTimer, { passive: true }));
  resetIdleTimer();

  await authStore.initAuth();
  if (authStore.isLoggedIn) {
    await projectStore.fetchProjects();
    await projectStore.fetchNotifications();
    projectStore.startRealtimeSync();
  }
});

onUnmounted(() => {
  document.removeEventListener('visibilitychange', handleVisibilityChange);
  userActivityEvents.forEach(evt => window.removeEventListener(evt, resetIdleTimer));
  if (idleTimer) clearTimeout(idleTimer);
  projectStore.stopRealtimeSync();
});
</script>

<style>
.app-root {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

.app-main {
  flex: 1;
}
</style>
