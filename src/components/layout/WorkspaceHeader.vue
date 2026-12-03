<template>
  <div class="workspace-header card" v-if="projectStore.activeProject">
    <div class="workspace-header-top">
      <div class="workspace-project-info">
        <div class="workspace-project-title-row">
          <span style="font-size: 1.5rem;">📁</span>
          <h2>{{ projectStore.activeProject.title }}</h2>
          <span :class="['badge', projectStatus.badgeClass]">{{ projectStatus.label }}</span>
          <span class="mono-metadata" :title="deadlineLabel">{{ progress }}% 完成</span>
        </div>
        <p class="workspace-project-desc" v-if="projectStore.activeProject.description || projectStore.activeProject.goal">
          {{ projectStore.activeProject.description || projectStore.activeProject.goal }}
        </p>
      </div>

      <div class="workspace-header-actions">
        <button
          type="button"
          class="btn btn-primary btn-sm"
          @click="uiStore.openModal('modal-task-form')"
        >
          <span>+</span> 新增任務
        </button>
      </div>
    </div>

<<<<<<< Updated upstream
    <!-- Workspace Subnav Tabs -->
    <div class="subnav-tabs">
      <router-link to="/dashboard" class="subnav-tab" active-class="active">
        <span>📊</span> 專案儀表板
      </router-link>
      <router-link to="/tasks" class="subnav-tab" active-class="active">
        <span>📋</span> 任務清單管理
        <span class="tab-badge">{{ projectStore.activeProject.tasks.length }}</span>
      </router-link>
      <router-link to="/my-tasks" class="subnav-tab" active-class="active">
        <span>👤</span> 個人任務管理
        <span class="tab-badge" v-if="myPendingCount > 0">{{ myPendingCount }}</span>
      </router-link>
      <router-link to="/board" class="subnav-tab" active-class="active">
        <span>📌</span> 任務看板
      </router-link>
      <router-link to="/members" class="subnav-tab" active-class="active">
        <span>👥</span> 組員與合作概況
      </router-link>
      <router-link to="/settings" class="subnav-tab" active-class="active">
        <span>⚙️</span> 專案設定
      </router-link>
    </div>
  </div>
=======
    <nav ref="tabBar" class="workspace-tabs" aria-label="專案工作區分頁">
      <RouterLink v-for="tab in tabs" :key="tab.path" :to="tab.path" class="workspace-tab">
        <AppIcon :name="tab.icon" />
        <span class="workspace-label-full">{{ tab.label }}</span>
        <span class="workspace-label-short">{{ tab.short }}</span>
        <span v-if="tab.path === '/tasks'" class="tab-badge">{{ projectStore.activeProject.tasks.length }}</span>
        <span v-else-if="tab.path === '/my-tasks' && myPendingCount" class="tab-badge">{{ myPendingCount }}</span>
      </RouterLink>
    </nav>
    <details v-if="route.name === 'Dashboard'" class="project-workspace-disclosure">
      <summary>專案資訊 <span :class="['badge', projectStatus.badgeClass]">{{ projectStatus.label }}</span></summary>
      <p v-if="projectStore.activeProject.description || projectStore.activeProject.goal">
        {{ projectStore.activeProject.description || projectStore.activeProject.goal }}
      </p>
      <p>{{ progress }}% 完成 <template v-if="deadlineLabel">· {{ deadlineLabel }}</template></p>
    </details>
  </header>
>>>>>>> Stashed changes
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useAuthStore } from '../../stores/auth';
import { useProjectStore } from '../../stores/project';
import { useUiStore } from '../../stores/ui';
import { getDaysRemaining } from '../../types';

const authStore = useAuthStore();
const projectStore = useProjectStore();
const uiStore = useUiStore();

const projectStatus = computed(() => {
  switch (projectStore.activeProject?.status) {
    case 'archived': return { label: '已封存', badgeClass: 'badge-slate' };
    case 'completed': return { label: '已結案', badgeClass: 'badge-sage' };
    default: return { label: '進行中', badgeClass: 'badge-sage' };
  }
});

const daysRemaining = computed(() => {
  return getDaysRemaining(projectStore.activeProject?.dueDate);
});
const deadlineLabel = computed(() => {
  if (daysRemaining.value === 999) return '';
  return daysRemaining.value >= 0 ? `剩餘 ${daysRemaining.value} 天` : `已逾期 ${Math.abs(daysRemaining.value)} 天`;
});
const progress = computed(() => {
  const tasks = projectStore.activeProject?.tasks || [];
  return Math.round(tasks.filter(task => task.status === 'done').length / Math.max(1, tasks.length) * 100);
});

const myPendingCount = computed(() => {
  if (!projectStore.activeProject || !authStore.currentUser) return 0;
  const uid = authStore.currentUser.id;
  return projectStore.activeProject.tasks.filter(t =>
    (t.assigneeId === uid && (t.status === 'todo' || t.status === 'inprogress' || t.status === 'blocked')) ||
    (t.assigneeId !== uid && t.status === 'review')
  ).length;
});
</script>

<style scoped>
.workspace-header {
  margin-bottom: 1.5rem;
  padding: 1.25rem 1.5rem 0;
}

.workspace-header-top {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 1rem;
  margin-bottom: 1rem;
}

.workspace-project-title-row {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  flex-wrap: wrap;
}

.workspace-project-title-row h2 {
  font-size: 1.35rem;
  font-weight: 700;
  color: var(--text-main);
  margin: 0;
}

.workspace-project-desc {
  font-size: 0.875rem;
  color: var(--text-muted);
  margin-top: 0.45rem;
  line-height: 1.5;
  max-width: 800px;
}

.subnav-tabs {
  display: flex;
  gap: 0.5rem;
  overflow-x: auto;
  white-space: nowrap;
  -webkit-overflow-scrolling: touch;
  padding-bottom: 0.75rem;
}

.subnav-tab {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.45rem 0.85rem;
  border-radius: var(--radius-md);
  text-decoration: none;
  font-size: 0.85rem;
  font-weight: 500;
  color: var(--text-secondary);
  white-space: nowrap;
  transition: all 0.15s ease;
}

.subnav-tab:hover {
  background: var(--bg-subtle);
  color: var(--text-main);
}

.subnav-tab.active {
  background: var(--color-sage-light);
  color: var(--color-sage-dark);
  font-weight: 600;
}

.tab-badge {
  background: rgba(0, 0, 0, 0.08);
  padding: 0.1rem 0.4rem;
  border-radius: var(--radius-full);
  font-size: 0.7rem;
}
</style>
