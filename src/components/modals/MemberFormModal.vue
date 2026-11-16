<template>
  <ModalWrapper name="modal-member-form" maxWidth="540px">
    <template #title>
      <span>{{ isGlobal ? '👤 編輯個人檔案' : '👥 編輯組員檔案' }}</span>
    </template>

    <form @submit.prevent="handleSubmit" class="member-form">
      <!-- Info notice for project-specific isolation -->
      <div v-if="!isGlobal" class="alert-box-info" style="font-size: 0.8rem; background: var(--bg-subtle); padding: 0.6rem 0.85rem; border-radius: var(--radius-md); border-left: 3px solid var(--color-sage);">
        💡 此處設定僅套用於目前專案「<strong>{{ projectStore.activeProject?.title }}</strong>」，不會影響全域個人檔案或其他專案。
      </div>

      <div class="form-group" v-if="isGlobal">
        <label class="form-label">顯示名稱 *</label>
        <input
          type="text"
          v-model="name"
          class="form-input"
          required
        />
      </div>

      <div class="form-row">
        <div class="form-group" style="flex: 1;">
          <label class="form-label">每週可用承載工時 (小時)</label>
          <input
            type="number"
            v-model.number="capacity"
            class="form-input"
            min="1"
            max="80"
          />
        </div>
        <div class="form-group" style="flex: 1;">
          <label class="form-label">{{ isGlobal ? '全域預設職稱' : '專案團隊角色/職稱' }}</label>
          <input
            type="text"
            v-model="role"
            class="form-input"
            placeholder="例如：前端工程師、UI 設計師"
          />
        </div>
      </div>

      <!-- Avatar color picker (only for global profile) -->
      <div class="form-group" v-if="isGlobal">
        <label class="form-label">頭像代表色</label>
        <div class="avatar-colors-picker">
          <label
            v-for="color in PASTEL_AVATAR_COLORS"
            :key="color"
            class="color-option"
            :style="{ backgroundColor: color }"
            @click="avatarColor = color"
          >
            <span v-if="avatarColor === color" class="color-check">✓</span>
          </label>
        </div>
      </div>

      <!-- Dynamic Skills List with 1-5 Star Level Selection -->
      <div class="form-group">
        <label class="form-label">具備專業技能與評級 (Skills)</label>
        <div class="tag-input-row" style="display: flex; gap: 0.5rem; align-items: center;">
          <input
            type="text"
            v-model="newSkillName"
            class="form-input"
            style="flex: 2;"
            placeholder="輸入技能名稱 (如：Vue.js, Python)..."
            @keydown.enter.prevent="addSkill"
          />
          <select v-model="newSkillLevel" class="form-select" style="flex: 1.4; font-size: 0.8rem;">
            <option :value="null">無星級</option>
            <option :value="1">⭐ 1 星 (初學)</option>
            <option :value="2">⭐⭐ 2 星 (基礎)</option>
            <option :value="3">⭐⭐⭐ 3 星 (熟練)</option>
            <option :value="4">⭐⭐⭐⭐ 4 星 (精通)</option>
            <option :value="5">⭐⭐⭐⭐⭐ 5 星 (專家)</option>
          </select>
          <button type="button" class="btn btn-secondary btn-sm" style="white-space: nowrap;" @click="addSkill">
            ＋ 新增
          </button>
        </div>

        <div class="tags-container" style="display: flex; flex-direction: row; flex-wrap: wrap; gap: 0.5rem; margin-top: 0.65rem;">
          <span
            v-for="(skill, idx) in skills"
            :key="idx"
            class="badge badge-slate tag-pill"
            style="display: inline-flex; align-items: center; gap: 0.45rem; padding: 0.35rem 0.65rem; border-radius: var(--radius-md); background: var(--bg-surface); border: 1px solid var(--border-subtle); box-shadow: var(--shadow-xs);"
          >
            <span style="font-weight: 500; color: var(--text-main);">{{ skill.name }}</span>
            <span v-if="skill.level" class="tag-stars" style="color: #E6A23C; font-size: 0.75rem;">
              {{ '⭐'.repeat(skill.level) }}
            </span>
            <button
              type="button"
              class="tag-remove-minus"
              style="display: inline-flex; align-items: center; justify-content: center; width: 18px; height: 18px; background: rgba(224, 112, 112, 0.15); color: var(--color-rose); border: 1px solid rgba(224, 112, 112, 0.3); border-radius: 50%; cursor: pointer; font-size: 0.8rem; font-weight: bold; line-height: 1; padding: 0; margin-left: 0.15rem; transition: all 0.15s ease;"
              title="刪除此技能"
              @click="skills.splice(idx, 1)"
            >
              －
            </button>
          </span>
          <span v-if="skills.length === 0" style="font-size: 0.8rem; color: var(--text-muted); padding: 0.4rem 0;">
            尚未新增技能標籤
          </span>
        </div>
      </div>

      <div class="modal-actions">
        <button type="button" class="btn btn-secondary" @click="uiStore.closeModal()">
          取消
        </button>
        <button type="submit" class="btn btn-primary" :disabled="isSubmitting">
          {{ isGlobal ? '儲存個人檔案' : '儲存組員檔案' }}
        </button>
      </div>
    </form>
  </ModalWrapper>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import { useAuthStore } from '../../stores/auth';
import { useProjectStore } from '../../stores/project';
import { useUiStore } from '../../stores/ui';
import { PASTEL_AVATAR_COLORS, type SkillItem } from '../../types';
import ModalWrapper from './ModalWrapper.vue';

const authStore = useAuthStore();
const projectStore = useProjectStore();
const uiStore = useUiStore();

const isGlobal = ref(false);
const targetUserId = ref('');
const name = ref('');
const capacity = ref(15);
const role = ref('');
const avatarColor = ref(PASTEL_AVATAR_COLORS[0]);
const skills = ref<SkillItem[]>([]);
const newSkillName = ref('');
const newSkillLevel = ref<number | null>(null);
const isSubmitting = ref(false);

function parseSkill(s: any): SkillItem {
  if (!s) return { name: '' };
  if (typeof s === 'object' && s !== null) {
    return { name: s.name || '', level: s.level ? Number(s.level) : null };
  }
  if (typeof s === 'string') {
    const trimmed = s.trim();
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        const obj = JSON.parse(trimmed);
        if (obj && typeof obj === 'object') {
          return { name: obj.name || trimmed, level: obj.level ? Number(obj.level) : null };
        }
      } catch {}
    }
    return { name: trimmed, level: null };
  }
  return { name: String(s), level: null };
}

watch(() => uiStore.activeModal, (modalName) => {
  if (modalName === 'modal-member-form') {
    const payload = uiStore.modalPayload || {};
    isGlobal.value = !!payload.isGlobal;
    const target = payload.member || authStore.currentUser;
    targetUserId.value = target?.id || authStore.currentUser?.id || '';

    name.value = target?.name || '';
    capacity.value = target?.weeklyCapacityHours || 15;
    role.value = target?.role || '';
    avatarColor.value = target?.avatarColor || PASTEL_AVATAR_COLORS[0];
    skills.value = (target?.skills || []).map(s => parseSkill(s));
    newSkillName.value = '';
    newSkillLevel.value = null;
  }
});

function addSkill() {
  const val = newSkillName.value.trim();
  if (val && !skills.value.some(s => s.name === val)) {
    skills.value.push({
      name: val,
      level: newSkillLevel.value ? Number(newSkillLevel.value) : null
    });
    newSkillName.value = '';
    newSkillLevel.value = null;
  }
}

async function handleSubmit() {
  isSubmitting.value = true;
  try {
    if (isGlobal.value) {
      // 全域個人檔案儲存
      await authStore.updateProfile({
        name: name.value.trim(),
        role: role.value.trim(),
        weeklyCapacityHours: capacity.value,
        avatarColor: avatarColor.value,
        skills: skills.value
      });
      uiStore.showToast('全域個人檔案已成功儲存！✨', 'success');
    } else {
      // 專案專屬組員檔案獨立儲存（與個人檔案隔離）
      await projectStore.updateProjectMember(targetUserId.value, {
        role: role.value.trim(),
        weeklyCapacityHours: capacity.value,
        skills: skills.value
      });
    }

    uiStore.closeModal();
  } catch (err: any) {
    uiStore.showToast('儲存失敗：' + err.message, 'danger');
  } finally {
    isSubmitting.value = false;
  }
}
</script>

<style scoped>
.member-form {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.form-row {
  display: flex;
  gap: 0.85rem;
}

.avatar-colors-picker {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.color-option {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.15s ease;
}

.color-option:hover {
  transform: scale(1.1);
}

.color-check {
  color: white;
  font-size: 0.75rem;
  font-weight: bold;
}

.tag-input-row {
  display: flex;
  gap: 0.5rem;
}

.tags-container {
  display: flex;
  gap: 0.35rem;
  flex-wrap: wrap;
  margin-top: 0.45rem;
}

.tag-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  padding: 0.2rem 0.5rem;
}

.tag-remove {
  background: none;
  border: none;
  color: inherit;
  cursor: pointer;
  font-size: 0.75rem;
  padding: 0;
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
  margin-top: 0.5rem;
}
</style>
