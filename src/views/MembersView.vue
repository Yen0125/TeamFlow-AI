<template>
  <div class="view-container">
    <WorkspaceHeader />

    <div v-if="projectStore.activeProject" class="members-view-content">
      <!-- Members Grid -->
      <div class="section-title-row">
        <h3>👥 專案成員與權限分工概況</h3>
        <span class="badge badge-slate">{{ projectStore.activeProject.members.length }} 位成員</span>
      </div>

      <div class="members-grid">
        <div
          v-for="member in projectStore.activeProject.members"
          :key="member.id"
          class="member-card card"
        >
          <div class="member-card-header">
            <div
              class="avatar avatar-md"
              :style="{ backgroundColor: member.avatarColor || '#6B8F77', color: 'white' }"
            >
              {{ member.name.charAt(0) }}
            </div>

            <div class="member-header-info">
              <div style="display: flex; align-items: center; gap: 0.4rem; white-space: nowrap; overflow: hidden;">
                <h4 class="member-name">{{ member.name }}</h4>
                <span
                  v-if="member.id === projectStore.activeProject.createdBy"
                  class="badge badge-apricot"
                  style="font-size: 0.65rem; white-space: nowrap;"
                >
                  👑 專案組長
                </span>
                <span v-else class="badge badge-slate" style="font-size: 0.65rem; white-space: nowrap;">
                  組員
                </span>
              </div>
              <div class="member-role" style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                {{ member.role || '專案組員' }}
              </div>
            </div>

            <!-- Edit button: Can edit member profile in this project -->
            <button
              v-if="member.id === authStore.currentUser?.id || projectStore.isLeader"
              type="button"
              class="btn btn-subtle btn-sm btn-edit-own"
              @click="uiStore.openModal('modal-member-form', { member, isGlobal: false })"
            >
              ✏️ 編輯組員檔案
            </button>
          </div>

          <div class="member-card-body">
            <div class="member-meta-item">
              <span class="meta-label">每週可用承載工時</span>
              <span class="meta-val">{{ member.weeklyCapacityHours || 15 }} hr / 週</span>
            </div>

            <div class="member-meta-item" v-if="member.skills && member.skills.length > 0">
              <span class="meta-label">專業技能與特長</span>
              <div class="skills-tags">
                <span v-for="(skill, idx) in member.skills" :key="idx" class="badge badge-slate skill-pill">
                  <span>{{ parseSkill(skill).name }}</span>
                  <span v-if="parseSkill(skill).level" class="skill-star-rating" style="margin-left: 0.25rem; font-size: 0.7rem; color: #E6A23C;">
                    {{ '⭐'.repeat(parseSkill(skill).level || 0) }}
                  </span>
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useAuthStore } from '../stores/auth';
import { useProjectStore } from '../stores/project';
import { useUiStore } from '../stores/ui';
import WorkspaceHeader from '../components/layout/WorkspaceHeader.vue';

const authStore = useAuthStore();
const projectStore = useProjectStore();
const uiStore = useUiStore();

function parseSkill(skill: any): { name: string; level?: number | null } {
  if (!skill) return { name: '' };
  if (typeof skill === 'object' && skill !== null) {
    return { name: skill.name || '', level: skill.level || null };
  }
  if (typeof skill === 'string') {
    const trimmed = skill.trim();
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        const obj = JSON.parse(trimmed);
        if (obj && typeof obj === 'object') {
          return { name: obj.name || trimmed, level: obj.level || null };
        }
      } catch {}
    }
    return { name: trimmed, level: null };
  }
  return { name: String(skill), level: null };
}
</script>

<style scoped>
.view-container {
  max-width: 1600px;
  margin: 0 auto;
  padding: 0.85rem 1rem;
  box-sizing: border-box;
}

.section-title-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1rem;
}

.section-title-row h3 {
  font-size: 1.15rem;
  font-weight: 600;
  margin: 0;
}

.members-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: 1.25rem;
}

.member-card {
  padding: 1.25rem;
  display: flex;
  flex-direction: column;
}

.member-card-header {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin-bottom: 1rem;
}

.member-header-info {
  flex: 1;
  min-width: 0;
}

.member-name {
  font-size: 1rem;
  font-weight: 600;
  color: var(--text-main);
  margin: 0;
  white-space: nowrap !important;
  overflow: hidden;
  text-overflow: ellipsis;
}

.member-role {
  font-size: 0.8rem;
  color: var(--text-muted);
  margin-top: 0.15rem;
}

.btn-edit-own {
  font-size: 0.75rem;
  padding: 0.25rem 0.6rem;
  white-space: nowrap;
}

.member-card-body {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}

.member-meta-item {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.meta-label {
  font-size: 0.725rem;
  color: var(--text-muted);
}

.meta-val {
  font-size: 0.85rem;
  font-weight: 500;
}

.skills-tags {
  display: flex;
  gap: 0.35rem;
  flex-wrap: wrap;
}

.skill-pill {
  font-size: 0.725rem;
  padding: 0.15rem 0.45rem;
}
</style>
