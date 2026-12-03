<template>
  <div class="view-container">
    <div class="projects-header card">
      <div>
<<<<<<< Updated upstream
        <h1 style="font-size: 1.35rem; font-weight: 700; color: var(--text-main); margin-bottom: 0.25rem;">
          專案總覽
        </h1>
        <p style="font-size: 0.85rem; color: var(--text-muted);">
          管理您所參與的小組專案、任務進度與分工狀況。
        </p>
=======
        <h1>專案總覽</h1>
        <p>檢視您參與的跨領域協作專案、里程碑進度與成員分工狀況。</p>
>>>>>>> Stashed changes
      </div>

      <div class="projects-actions">
        <button
          type="button"
          class="btn btn-secondary btn-sm"
          @click="uiStore.openModal('modal-project-join')"
        >
          <span>🔑</span> 輸入邀請碼
        </button>
        <button
          type="button"
          class="btn btn-primary btn-sm"
          @click="uiStore.openModal('modal-project-create')"
        >
          <span>✨</span> 建立新專案
        </button>
      </div>
    </div>

    <!-- Project Status Filter Tabs (需求 6: 進行中、已封存、已結案分區) -->
    <div class="projects-tabs" v-if="projectStore.projects.length > 0">
      <button
        type="button"
        :class="['tab-btn', { active: currentTab === 'active' }]"
        @click="currentTab = 'active'"
      >
        🚀 進行中 ({{ activeProjects.length }})
      </button>
      <button
        type="button"
        :class="['tab-btn', { active: currentTab === 'completed' }]"
        @click="currentTab = 'completed'"
      >
        ✅ 已結案 ({{ completedProjects.length }})
      </button>
      <button
        type="button"
        :class="['tab-btn', { active: currentTab === 'archived' }]"
        @click="currentTab = 'archived'"
      >
        📦 已封存 ({{ archivedProjects.length }})
      </button>
    </div>

    <!-- Projects Grid -->
    <div v-if="projectStore.isLoading" class="loading-state">
      正在載入專案資料...
    </div>

    <div v-else-if="projectStore.projects.length === 0" class="empty-state card">
      <div style="font-size: 2.5rem; margin-bottom: 0.5rem;">🌱</div>
      <h3 style="font-size: 1.15rem; font-weight: 600; margin-bottom: 0.5rem;">尚未加入任何專案</h3>
      <p style="color: var(--text-muted); font-size: 0.875rem; margin-bottom: 1.5rem;">
        立即建立屬於您團隊的第一個專案，或是向組長索取邀請碼加入現有專案。
      </p>
      <div style="display: flex; gap: 0.75rem; justify-content: center;">
        <button type="button" class="btn btn-primary" @click="uiStore.openModal('modal-project-create')">
          <span>✨</span> 建立新專案
        </button>
        <button type="button" class="btn btn-secondary" @click="uiStore.openModal('modal-project-join')">
          <span>🔑</span> 輸入邀請碼
        </button>
      </div>
    </div>
<<<<<<< Updated upstream
=======
    <div v-else-if="!projectStore.projects.length" class="card empty-state">
      <AppIcon name="create_new_folder" class="empty-state-icon" />
      <h2>尚未加入任何專案</h2>
      <p>建立第一個專案，或向組長索取邀請碼加入專案。</p>
    </div>
    <template v-else>
      <section v-if="featuredProjects.length" class="overview-section overview-featured" aria-labelledby="featured-heading">
        <h2 id="featured-heading">重點進行中專案</h2>
        <div class="overview-featured-grid">
          <article v-for="project in featuredProjects" :key="project.id" class="card overview-featured-card">
            <div class="overview-featured-meta">
              <span class="badge badge-sage">{{ project.createdBy === authStore.currentUser?.id ? '專案組長' : '組員' }}</span>
              <span class="mono-metadata">
                <template v-if="project.completedTaskCount != null">{{ project.completedTaskCount }} / </template>{{ project.taskCount ?? project.tasks.length }} 任務
              </span>
            </div>
            <h3><button type="button" class="text-action overview-featured-link" @click="selectProject(project.id)">{{ project.title }}</button></h3>
            <p v-if="project.description || project.goal">{{ project.description || project.goal }}</p>
            <div class="overview-featured-footer">
              <ProjectProgress :value="getProjectProgress(project)" />
              <div class="overview-featured-meta">
                <ProjectMembers :members="project.members" />
                <span v-if="project.updatedAt || project.createdAt" class="mono-metadata">更新於 {{ formatDate(project.updatedAt || project.createdAt) }}</span>
              </div>
            </div>
          </article>
        </div>
      </section>
>>>>>>> Stashed changes

    <div v-else-if="displayedProjects.length === 0" class="empty-state card" style="padding: 2.5rem;">
      <div style="font-size: 2rem; margin-bottom: 0.5rem;">{{ currentTab === 'archived' ? '📦' : currentTab === 'completed' ? '✅' : '📁' }}</div>
      <p style="color: var(--text-muted); font-size: 0.9rem;">
        {{ currentTab === 'archived' ? '目前沒有已封存的專案。' : currentTab === 'completed' ? '目前沒有已結案的專案。' : '目前沒有進行中的專案。' }}
      </p>
    </div>

    <div v-else class="projects-grid">
      <div
        v-for="project in displayedProjects"
        :key="project.id"
        class="project-card card"
      >
        <div class="project-card-header">
          <div class="project-icon">{{ project.status === 'archived' ? '📦' : project.status === 'completed' ? '✅' : '📁' }}</div>
          <div class="project-card-title-wrap">
            <h3 class="project-card-title">
              <button type="button" class="project-card-open" @click="selectProject(project.id)">
                {{ project.title }}
              </button>
            </h3>
            <div style="display: flex; gap: 0.35rem; align-items: center; margin-top: 0.15rem;">
              <span
                v-if="project.createdBy === authStore.currentUser?.id"
                class="badge badge-apricot"
                style="font-size: 0.65rem;"
              >
                👑 專案組長
              </span>
              <span v-if="project.status === 'archived'" class="badge badge-slate" style="font-size: 0.65rem;">
                📦 已封存
              </span>
              <span v-else-if="project.status === 'completed'" class="badge badge-sage" style="font-size: 0.65rem;">
                ✅ 已結案
              </span>
            </div>
          </div>
        </div>
<<<<<<< Updated upstream

        <p class="project-card-desc">
          {{ project.description || project.goal || '尚未填寫專案目標與簡介' }}
        </p>

        <!-- Progress Bar -->
        <div class="project-progress-wrap">
          <div class="progress-info">
            <span>任務完成率</span>
            <strong>{{ getProjectProgress(project) }}%</strong>
          </div>
          <div class="progress-bar">
            <div class="progress-fill" :style="{ width: `${getProjectProgress(project)}%` }"></div>
          </div>
        </div>

        <!-- Card Footer -->
        <div class="project-card-footer">
          <div class="project-members-avatars">
            <div
              v-for="member in (project.members || []).slice(0, 4)"
              :key="member.id"
              class="avatar avatar-xs"
              :style="{ backgroundColor: member.avatarColor || '#6B8F77', color: 'white' }"
              :title="member.name"
            >
              {{ member.name.charAt(0) }}
            </div>
            <span v-if="(project.members || []).length > 4" class="more-members">
              +{{ (project.members || []).length - 4 }}
            </span>
          </div>

          <div class="project-stats-pill">
            <span>📋 {{ project.taskCount ?? project.tasks.length }} 任務</span>
          </div>
=======
        <h2 class="overview-mobile-directory-title">所有{{ tabs.find(tab => tab.status === currentTab)?.label }}專案</h2>
        <div v-if="!displayedProjects.length" class="card empty-state" role="status">
          {{ searchTerm ? '此狀態沒有符合搜尋條件的專案。' : `目前沒有${tabs.find(tab => tab.status === currentTab)?.label}的專案。` }}
        </div>
        <div v-else class="card overview-directory-card">
          <table class="overview-table" aria-label="專案名稱、成員與進度">
            <thead>
              <tr><th scope="col">專案名稱</th><th scope="col">我的角色</th><th scope="col">完成進度</th><th scope="col">任務數</th><th scope="col">最近更新</th></tr>
            </thead>
            <tbody>
              <tr v-for="project in displayedProjects" :key="project.id"
                :class="{ 'overview-mobile-featured': displayedProjects.length > 1 && project.id === featuredProjects[0]?.id }">
                <td>
                  <div class="overview-project-name">
                    <span class="shell-project-dot" aria-hidden="true"></span>
                    <div>
                      <button type="button" class="text-action" @click="selectProject(project.id)">{{ project.title }}</button>
                      <small class="overview-project-description" v-if="project.description || project.goal">{{ project.description || project.goal }}</small>
                      <small class="overview-project-count">
                        {{ project.taskCount ?? project.tasks.length }} 任務<template v-if="project.updatedAt"> · 更新於 {{ formatDate(project.updatedAt) }}</template>
                      </small>
                    </div>
                  </div>
                </td>
                <td><span :class="['badge', project.createdBy === authStore.currentUser?.id ? 'badge-sage' : 'badge-slate']">
                  {{ project.createdBy === authStore.currentUser?.id ? '專案組長' : '協作成員' }}
                </span></td>
                <td><ProjectProgress :value="getProjectProgress(project)" /></td>
                <td class="mono-metadata">{{ project.taskCount ?? project.tasks.length }}</td>
                <td class="mono-metadata overview-table-date">{{ formatDate(project.updatedAt || project.createdAt) }}</td>
              </tr>
            </tbody>
          </table>
>>>>>>> Stashed changes
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import { useRouter } from 'vue-router';
import { useAuthStore } from '../stores/auth';
import { useProjectStore } from '../stores/project';
import { useUiStore } from '../stores/ui';
import type { Project } from '../types';

const router = useRouter();
const authStore = useAuthStore();
const projectStore = useProjectStore();
const uiStore = useUiStore();

const currentTab = ref<'active' | 'completed' | 'archived'>('active');

const activeProjects = computed(() => {
  return projectStore.projects.filter(p => !p.status || p.status === 'active');
});

const completedProjects = computed(() => {
  return projectStore.projects.filter(p => p.status === 'completed');
});

const archivedProjects = computed(() => {
  return projectStore.projects.filter(p => p.status === 'archived');
});

const displayedProjects = computed(() => {
  if (currentTab.value === 'archived') return archivedProjects.value;
  if (currentTab.value === 'completed') return completedProjects.value;
  return activeProjects.value;
});


function selectProject(id: string) {
  projectStore.setActiveProject(id);
<<<<<<< Updated upstream
  router.push('/dashboard');
=======
  void router.push({ name: 'Tasks' });
>>>>>>> Stashed changes
}

function getProjectProgress(project: Project): number {
  if (project.progress != null) return project.progress;
  const tasks = project.tasks;
  if (tasks.length === 0) return 0;
  const doneTasks = tasks.filter(t => t.status === 'done').length;
  return Math.round((doneTasks / tasks.length) * 100);
}
</script>

<style scoped>
.view-container {
  max-width: 1600px;
  margin: 0 auto;
  padding: 0.85rem 1rem;
  box-sizing: border-box;
}

.projects-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1.25rem 1.5rem;
  margin-bottom: 1.5rem;
  flex-wrap: wrap;
  gap: 1rem;
}

.projects-actions {
  display: flex;
  gap: 0.6rem;
}

.projects-tabs {
  display: flex;
  gap: 0.5rem;
  margin-bottom: 1.25rem;
  border-bottom: 2px solid var(--border-subtle);
  padding-bottom: 0.5rem;
  overflow-x: auto;
  white-space: nowrap;
  -webkit-overflow-scrolling: touch;
}

.tab-btn {
  background: none;
  border: none;
  font-size: 0.9rem;
  font-weight: 500;
  color: var(--text-muted);
  padding: 0.45rem 0.85rem;
  border-radius: var(--radius-md);
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
  transition: all 0.15s ease;
}

@media (max-width: 480px) {
  .projects-tabs {
    gap: 0.35rem;
    padding-bottom: 0.35rem;
  }
  .tab-btn {
    font-size: 0.8rem;
    padding: 0.35rem 0.55rem;
  }
}

.tab-btn:hover {
  background: var(--bg-subtle);
  color: var(--text-main);
}

.tab-btn.active {
  background: var(--color-sage-light);
  color: var(--color-sage-dark);
  font-weight: 600;
}

.projects-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: 1.25rem;
}

.project-card {
  padding: 1.25rem;
  cursor: pointer;
  transition: all 0.2s ease;
  display: flex;
  flex-direction: column;
}

.project-card:hover {
  transform: translateY(-2px);
  box-shadow: var(--shadow-md);
  border-color: var(--color-sage);
}

.project-card-header {
  display: flex;
  gap: 0.75rem;
  align-items: flex-start;
  margin-bottom: 0.75rem;
}

.project-icon {
  font-size: 1.75rem;
  line-height: 1;
}

.project-card-title-wrap {
  flex: 1;
  min-width: 0;
}

.project-card-title {
  font-size: 1.05rem;
  font-weight: 600;
  color: var(--text-main);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  margin: 0 0 0.25rem 0;
}

.project-card-desc {
  font-size: 0.825rem;
  color: var(--text-muted);
  line-height: 1.45;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  flex: 1;
  margin-bottom: 1rem;
}

.project-progress-wrap {
  margin-bottom: 1rem;
}

.progress-info {
  display: flex;
  justify-content: space-between;
  font-size: 0.75rem;
  color: var(--text-muted);
  margin-bottom: 0.35rem;
}

.progress-bar {
  height: 6px;
  background: var(--bg-subtle);
  border-radius: var(--radius-full);
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: var(--color-sage-dark);
  border-radius: var(--radius-full);
  transition: width 0.3s ease;
}

.project-card-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-top: 0.75rem;
  border-top: 1px solid var(--border-subtle);
}

.project-members-avatars {
  display: flex;
  align-items: center;
}

.avatar-xs {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  margin-left: -6px;
  border: 2px solid var(--bg-surface);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.65rem;
  font-weight: 600;
}

.avatar-xs:first-child {
  margin-left: 0;
}

.more-members {
  font-size: 0.7rem;
  color: var(--text-muted);
  margin-left: 0.35rem;
}

.project-stats-pill {
  font-size: 0.75rem;
  color: var(--text-muted);
}
</style>
