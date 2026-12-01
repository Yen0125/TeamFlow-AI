<template>
  <div class="app-root">
    <!-- Top Navigation Bar -->
    <Navbar v-if="authStore.isLoggedIn && route.name !== 'Auth'" :inert="!!uiStore.activeModal" />

    <!-- Main View Viewport -->
    <main class="app-main" :inert="!!uiStore.activeModal">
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

    <ChatWidget
      v-if="authStore.isLoggedIn && route.name !== 'Auth'"
      id="moru-chat-widget"
      :class="{ 'chat-widget-above-task': isTaskDetailOpen }"
      :inert="!!uiStore.activeModal && !isTaskDetailOpen"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, watch } from 'vue';
import { useRoute } from 'vue-router';
import { useAuthStore } from './stores/auth';
import { useProjectStore } from './stores/project';
import { useUiStore } from './stores/ui';

import Navbar from './components/layout/Navbar.vue';
import ChatWidget from './components/common/ChatWidget.vue';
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
const uiStore = useUiStore();
const isTaskDetailOpen = computed(() => uiStore.activeModal === 'modal-task-detail');

watch(
  [() => route.name, () => authStore.isLoggedIn, () => uiStore.pendingProjectInvite],
  ([routeName, isLoggedIn, inviteCode]) => {
    if (routeName === 'Projects' && isLoggedIn && inviteCode) {
      uiStore.openModal('modal-project-join', { inviteCode });
    } else if (routeName !== 'Projects' && uiStore.activeModal === 'modal-project-join') {
      uiStore.closeModal();
    }
  },
  { immediate: true, flush: 'post' }
);

let modalOpener: HTMLElement | null = null;
watch(() => uiStore.activeModal, async (modal, previousModal) => {
  if (modal && !previousModal) {
    const focused = document.activeElement;
    modalOpener = focused instanceof HTMLElement ? focused : null;
  } else if (!modal) {
    const opener = modalOpener;
    modalOpener = null;
    await nextTick();
    if (!uiStore.activeModal && opener?.isConnected) {
      opener.focus({ preventScroll: true });
    }
  }
});

// 2 分鐘無操作自動閒置休眠機制（Idle Tracker）
let idleTimer: any = null;
let isIdle = false;
const IDLE_TIMEOUT_MS = 2 * 60 * 1000; // 2 分鐘

function resetIdleTimer() {
  if (isIdle) {
    // 從閒置中喚醒：若分頁可見且已登入，立即恢復同步並更新資料
    isIdle = false;
    if (!document.hidden && authStore.isLoggedIn) {
      void projectStore.refreshCurrentView().catch(() => {});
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

const projectPage = computed(() => {
  if (!authStore.isLoggedIn || !route.name || route.name === 'Auth' || route.name === 'MoruConnect') return null;
  return route.name === 'Projects' || route.name === 'Profile' ? 'summary' : 'detail';
});

watch(projectPage, page => {
  projectStore.needsProjectDetails = page === 'detail';
  if (page) void projectStore.fetchProjects().catch(error => {
    if (error.name !== 'AbortError') uiStore.showToast('載入專案清單失敗：' + error.message, 'danger');
  });
}, { immediate: true });

const detailProjectId = computed(() => {
  if (projectPage.value !== 'detail') return null;
  return projectStore.projects.find(project => project.id === projectStore.activeProjectId)?.id;
});

watch(detailProjectId, id => {
  if (id) void projectStore.fetchActiveProject(id);
}, { immediate: true });

watch(() => authStore.isLoggedIn, (isLoggedIn) => {
  if (!isLoggedIn) {
    projectStore.stopRealtimeSync();
    return;
  }

  void projectStore.fetchNotifications();
  void projectStore.startRealtimeSync();
}, { immediate: true });

// 監聽網頁能見度切換：使用者切換分頁或背景時斷開連線，重新切回時自動同步
function handleVisibilityChange() {
  if (document.hidden) {
    projectStore.stopRealtimeSync();
  } else if (!isIdle && authStore.isLoggedIn) {
    void projectStore.refreshCurrentView().catch(() => {});
    projectStore.fetchNotifications();
    projectStore.startRealtimeSync();
  }
}

onMounted(() => {
  document.addEventListener('visibilitychange', handleVisibilityChange);
  userActivityEvents.forEach(evt => window.addEventListener(evt, resetIdleTimer, { passive: true }));
  resetIdleTimer();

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
