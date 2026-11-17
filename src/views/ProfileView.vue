<template>
  <div class="view-container">
    <div class="profile-layout">
      <!-- User Info Card -->
      <div class="card profile-card" v-if="authStore.currentUser">
        <div class="profile-header">
          <div class="profile-avatar-container" style="position: relative; display: inline-block;">
            <img
              v-if="authStore.currentUser.avatar"
              :src="authStore.currentUser.avatar"
              class="avatar avatar-lg"
              style="object-fit: cover;"
              :alt="authStore.currentUser.name"
            />
            <div
              v-else
              class="avatar avatar-lg"
              :style="{ backgroundColor: authStore.currentUser.avatarColor || '#6B8F77', color: 'white' }"
            >
              {{ authStore.currentUser.name.charAt(0) }}
            </div>
            <button
              type="button"
              class="avatar-upload-badge"
              title="上傳新頭像"
              @click="avatarFileInputRef?.click()"
            >
              📷
            </button>
            <input
              type="file"
              ref="avatarFileInputRef"
              accept="image/png,image/jpeg,image/webp,image/gif"
              style="display: none;"
              @change="handleAvatarFileChange"
            />
          </div>

          <div class="profile-info-wrap">
            <h2 class="profile-name">{{ authStore.currentUser.name }}</h2>
            <div class="profile-email">{{ authStore.currentUser.email }}</div>
            <button
              type="button"
              class="btn btn-subtle btn-xs"
              style="margin-top: 0.35rem;"
              @click="avatarFileInputRef?.click()"
            >
              📷 上傳自定義頭像
            </button>
          </div>

          <button
            type="button"
            class="btn btn-secondary btn-sm"
            @click="uiStore.openModal('modal-member-form', { isGlobal: true })"
          >
            ✏️ 編輯個人檔案
          </button>
        </div>

        <div class="profile-details-grid">
          <div class="detail-box">
            <div class="detail-label">每週可用承載工時</div>
            <div class="detail-val">{{ authStore.currentUser.weeklyCapacityHours || 15 }} hr / 週</div>
          </div>

          <div class="detail-box">
            <div class="detail-label">參與專案總數</div>
            <div class="detail-val">{{ projectStore.projects.length }} 個專案</div>
          </div>
        </div>

        <div class="skills-section" v-if="authStore.currentUser.skills && authStore.currentUser.skills.length > 0">
          <div class="section-sub-label">專業技能與個人特長</div>
          <div class="skills-wrap">
            <span v-for="(skill, idx) in authStore.currentUser.skills" :key="idx" class="badge badge-slate skill-pill">
              <span>{{ parseSkill(skill).name }}</span>
              <span v-if="parseSkill(skill).level" class="skill-star-rating" style="margin-left: 0.25rem; font-size: 0.7rem; color: #E6A23C;">
                {{ '⭐'.repeat(parseSkill(skill).level || 0) }}
              </span>
            </span>
          </div>
        </div>

        <div class="profile-footer-actions">
          <button type="button" class="btn btn-danger btn-sm" @click="handleLogout">
            登出此帳號
          </button>
        </div>
      </div>

      <!-- My Projects List -->
      <div class="card my-projects-panel">
        <h3 class="panel-title">📁 我所參與的專案清單</h3>

        <div v-if="projectStore.projects.length === 0" class="empty-list">
          尚未加入任何專案
        </div>

        <div v-else class="project-items-list">
          <div
            v-for="project in projectStore.projects"
            :key="project.id"
            class="project-item-row"
            @click="handleSelectProject(project.id)"
          >
            <div style="display: flex; align-items: center; gap: 0.65rem;">
              <span>📁</span>
              <div>
                <strong>{{ project.title }}</strong>
                <div style="font-size: 0.75rem; color: var(--text-muted);">
                  {{ (project.members || []).length }} 位成員 · {{ (project.tasks || []).length }} 項任務
                </div>
              </div>
            </div>

            <button type="button" class="btn btn-subtle btn-sm">進入工作區 ➜</button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { useAuthStore } from '../stores/auth';
import { useProjectStore } from '../stores/project';
import { useUiStore } from '../stores/ui';

const router = useRouter();
const authStore = useAuthStore();
const projectStore = useProjectStore();
const uiStore = useUiStore();

const avatarFileInputRef = ref<HTMLInputElement | null>(null);

function handleAvatarFileChange(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (!file) return;
  if (!file.type.startsWith('image/')) {
    uiStore.showToast('請選擇常見圖片格式 (PNG, JPG, WebP, GIF)！', 'warning');
    return;
  }
  if (file.size > 2 * 1024 * 1024) {
    uiStore.showToast('圖片大小請勿超過 2MB！', 'warning');
    return;
  }

  const reader = new FileReader();
  reader.onload = async () => {
    const dataUrl = reader.result as string;
    try {
      await authStore.updateProfile({ avatar: dataUrl });
      uiStore.showToast('個人頭像上傳成功！全站各處已同步更新。✨', 'success');
    } catch (err: any) {
      uiStore.showToast('頭像更新失敗：' + err.message, 'danger');
    }
  };
  reader.readAsDataURL(file);
}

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

function handleSelectProject(id: string) {
  projectStore.setActiveProject(id);
  router.push('/dashboard');
}

async function handleLogout() {
  await authStore.logout();
  router.push('/login');
  uiStore.showToast('已成功登出系統！', 'info');
}
</script>

<style scoped>
.view-container {
  max-width: 1000px;
  margin: 0 auto;
  padding: 1.5rem 1.25rem;
}

.profile-layout {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.profile-card {
  padding: 1.5rem;
}

.profile-header {
  display: flex;
  align-items: center;
  gap: 1.25rem;
  margin-bottom: 1.25rem;
  flex-wrap: wrap;
}

.avatar-lg {
  width: 56px;
  height: 56px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 1.5rem;
  font-weight: 700;
}

.avatar-upload-badge {
  position: absolute;
  bottom: -2px;
  right: -2px;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: white;
  border: 1px solid var(--border-subtle, #ddd);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.75rem;
  cursor: pointer;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.15);
  transition: transform 0.15s;
}

.avatar-upload-badge:hover {
  transform: scale(1.15);
}

.profile-info-wrap {
  flex: 1;
  min-width: 0;
}

.profile-name {
  font-size: 1.35rem;
  font-weight: 700;
  margin: 0;
}

.profile-email {
  font-size: 0.85rem;
  color: var(--text-muted);
  margin-top: 0.2rem;
}

.profile-details-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 1rem;
  margin-bottom: 1.25rem;
}

.detail-box {
  padding: 0.85rem 1rem;
  background: var(--bg-subtle);
  border-radius: var(--radius-md);
}

.detail-label {
  font-size: 0.75rem;
  color: var(--text-muted);
}

.detail-val {
  font-size: 1rem;
  font-weight: 600;
  margin-top: 0.25rem;
}

.skills-section {
  margin-bottom: 1.25rem;
}

.section-sub-label {
  font-size: 0.8rem;
  color: var(--text-muted);
  margin-bottom: 0.45rem;
}

.skills-wrap {
  display: flex;
  gap: 0.35rem;
  flex-wrap: wrap;
}

.profile-footer-actions {
  display: flex;
  justify-content: flex-end;
  padding-top: 1rem;
  border-top: 1px solid var(--border-subtle);
}

.my-projects-panel {
  padding: 1.5rem;
}

.panel-title {
  font-size: 1.05rem;
  font-weight: 600;
  margin: 0 0 1rem 0;
  padding-bottom: 0.5rem;
  border-bottom: 1px solid var(--border-subtle);
}

.empty-list {
  padding: 2rem;
  text-align: center;
  color: var(--text-muted);
  font-size: 0.85rem;
}

.project-items-list {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}

.project-item-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.85rem 1rem;
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  cursor: pointer;
  transition: all 0.15s ease;
}

.project-item-row:hover {
  background: var(--bg-subtle);
  border-color: var(--color-sage);
}
</style>
