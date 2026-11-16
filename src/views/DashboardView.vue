<template>
  <div class="view-container">
    <WorkspaceHeader />

    <div v-if="projectStore.activeProject" class="dashboard-content">
      <!-- 4 Stat Cards -->
      <div class="stat-cards-row">
        <div class="stat-card card">
          <div class="stat-icon" style="background: var(--color-slate-light); color: var(--color-slate-dark);">📋</div>
          <div>
            <div class="stat-num">{{ allTasks.length }}</div>
            <div class="stat-label">專案總任務數</div>
          </div>
        </div>

        <div class="stat-card card">
          <div class="stat-icon" style="background: var(--color-apricot-light); color: var(--color-apricot-dark);">⚡</div>
          <div>
            <div class="stat-num">{{ inProgressTasks.length }}</div>
            <div class="stat-label">進行中任務</div>
          </div>
        </div>

        <div class="stat-card card">
          <div class="stat-icon" style="background: var(--color-sage-light); color: var(--color-sage-dark);">✓</div>
          <div>
            <div class="stat-num">{{ doneTasks.length }}</div>
            <div class="stat-label">已完成結案</div>
          </div>
        </div>

        <div class="stat-card card">
          <div class="stat-icon" style="background: var(--color-rose-light); color: var(--color-rose-dark);">⚠️</div>
          <div>
            <div class="stat-num">{{ blockedTasks.length }}</div>
            <div class="stat-label">卡關求助中</div>
          </div>
        </div>
      </div>

      <!-- Main 2-column layout: Left (Workload & Progress), Right (Blockers & Recent Activity) -->
      <div class="dashboard-grid">
        <!-- Workload Distribution -->
        <div class="card dashboard-panel">
          <div class="panel-header">
            <h3>👥 組員負載與分工均衡分佈</h3>
            <span class="badge badge-sage">防止分工不均</span>
          </div>

          <div class="member-load-list">
            <div
              v-for="member in projectStore.activeProject.members"
              :key="member.id"
              class="member-load-item"
            >
              <div class="member-load-top">
                <div style="display: flex; align-items: center; gap: 0.5rem;">
                  <div
                    class="avatar avatar-sm"
                    :style="{ backgroundColor: member.avatarColor || '#6B8F77', color: 'white' }"
                  >
                    {{ member.name.charAt(0) }}
                  </div>
                  <strong>{{ member.name }}</strong>
                  <span v-if="member.id === projectStore.activeProject.createdBy" class="badge badge-apricot" style="font-size: 0.65rem;">
                    👑 組長
                  </span>
                </div>

                <div class="load-hours-text">
                  <strong>{{ getMemberHours(member.id) }}</strong> / {{ member.weeklyCapacityHours || 15 }} hr
                  <span style="color: var(--text-muted); font-size: 0.75rem;">
                    ({{ Math.round((getMemberHours(member.id) / (member.weeklyCapacityHours || 15)) * 100) }}%)
                  </span>
                </div>
              </div>

              <!-- Progress bar -->
              <div class="load-bar">
                <div
                  :class="['load-fill', getLoadBarClass(member.id, member.weeklyCapacityHours || 15)]"
                  :style="{ width: `${Math.min(100, Math.round((getMemberHours(member.id) / (member.weeklyCapacityHours || 15)) * 100))}%` }"
                ></div>
              </div>
            </div>
          </div>
        </div>

        <!-- Blocker & Support Area -->
        <div class="card dashboard-panel">
          <div class="panel-header">
            <h3>🚨 卡關求助專區 (Blockers)</h3>
            <span :class="['badge', blockedTasks.length > 0 ? 'badge-rose' : 'badge-sage']">
              {{ blockedTasks.length }} 待協助
            </span>
          </div>

          <div v-if="blockedTasks.length === 0" class="empty-blockers">
            🎉 太棒了！目前專案內無任何卡關求助中的任務，團隊運作順暢！
          </div>

          <div v-else class="blockers-list">
            <div
              v-for="task in blockedTasks"
              :key="task.id"
              class="blocker-item card"
              @click="uiStore.openModal('modal-task-detail', task)"
            >
              <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 0.35rem;">
                <strong style="color: var(--text-main); font-size: 0.9rem;">{{ task.title }}</strong>
                <span class="badge badge-rose" style="font-size: 0.7rem;">卡關求助</span>
              </div>
              <div style="font-size: 0.8rem; color: var(--color-rose-dark); margin-bottom: 0.25rem;">
                <strong>原因：</strong>{{ task.blocker?.reason }}
              </div>
              <div v-if="task.blocker?.needHelpWith" style="font-size: 0.775rem; color: var(--text-secondary);">
                <strong>需要協助：</strong>{{ task.blocker?.needHelpWith }}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useProjectStore } from '../stores/project';
import { useUiStore } from '../stores/ui';
import WorkspaceHeader from '../components/layout/WorkspaceHeader.vue';

const projectStore = useProjectStore();
const uiStore = useUiStore();

const allTasks = computed(() => projectStore.activeProject?.tasks || []);
const inProgressTasks = computed(() => allTasks.value.filter(t => t.status === 'inprogress'));
const doneTasks = computed(() => allTasks.value.filter(t => t.status === 'done'));
const blockedTasks = computed(() => allTasks.value.filter(t => t.status === 'blocked'));

function getMemberHours(memberId: string): number {
  return allTasks.value
    .filter(t => t.assigneeId === memberId)
    .reduce((sum, t) => sum + (t.actualHours || t.estimatedHours || 0), 0);
}

function getLoadBarClass(memberId: string, capacity: number): string {
  const hours = getMemberHours(memberId);
  const ratio = hours / capacity;
  if (ratio > 1) return 'load-overload';
  if (ratio > 0.8) return 'load-warning';
  return 'load-normal';
}
</script>

<style scoped>
.view-container {
  max-width: 1600px;
  margin: 0 auto;
  padding: 0.85rem 1rem;
  box-sizing: border-box;
}

.stat-cards-row {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 1rem;
  margin-bottom: 1.5rem;
}

.stat-card {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 1.25rem;
}

.stat-icon {
  width: 48px;
  height: 48px;
  border-radius: var(--radius-md);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 1.35rem;
}

.stat-num {
  font-size: 1.65rem;
  font-weight: 700;
  color: var(--text-main);
  line-height: 1.1;
}

.stat-label {
  font-size: 0.775rem;
  color: var(--text-muted);
  margin-top: 0.2rem;
}

.dashboard-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(420px, 1fr));
  gap: 1.25rem;
}

.dashboard-panel {
  padding: 1.25rem;
}

.panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1rem;
  padding-bottom: 0.5rem;
  border-bottom: 1px solid var(--border-subtle);
}

.panel-header h3 {
  font-size: 1rem;
  font-weight: 600;
  margin: 0;
}

.member-load-list {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.member-load-item {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.member-load-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 0.85rem;
}

.load-bar {
  height: 8px;
  background: var(--bg-subtle);
  border-radius: var(--radius-full);
  overflow: hidden;
}

.load-fill {
  height: 100%;
  border-radius: var(--radius-full);
  transition: width 0.3s ease;
}

.load-normal { background: var(--color-sage-dark); }
.load-warning { background: var(--color-apricot-dark); }
.load-overload { background: var(--color-rose-dark); }

.empty-blockers {
  padding: 2.5rem 1rem;
  text-align: center;
  color: var(--text-muted);
  font-size: 0.85rem;
}

.blockers-list {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}

.blocker-item {
  padding: 0.85rem 1rem;
  cursor: pointer;
  border-left: 3px solid var(--color-rose);
  transition: transform 0.15s ease;
}

.blocker-item:hover {
  transform: translateX(2px);
}
</style>
