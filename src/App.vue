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

// 監聽網頁能見度切換：使用者切換分頁或背景閒置時斷開連線，重新切回時自動同步
function handleVisibilityChange() {
  if (document.hidden) {
    projectStore.stopRealtimeSync();
  } else if (authStore.isLoggedIn) {
    if (projectStore.activeProjectId) {
      projectStore.fetchActiveProject(projectStore.activeProjectId);
    }
    projectStore.fetchNotifications();
    projectStore.startRealtimeSync();
  }
}

onMounted(async () => {
  document.addEventListener('visibilitychange', handleVisibilityChange);
  await authStore.initAuth();
  if (authStore.isLoggedIn) {
    await projectStore.fetchProjects();
    await projectStore.fetchNotifications();
    projectStore.startRealtimeSync();
  }
});

onUnmounted(() => {
  document.removeEventListener('visibilitychange', handleVisibilityChange);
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
