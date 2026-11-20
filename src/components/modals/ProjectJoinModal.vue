<template>
  <ModalWrapper name="modal-project-join" maxWidth="440px">
    <template #title>
      <span>🔑 加入專案</span>
    </template>

    <form @submit.prevent="handleSubmit" class="project-join-form">
      <p style="font-size: 0.85rem; color: var(--text-muted); line-height: 1.45;">
        請輸入專案組長所分享的 6 位數邀請碼或完整邀請連結加入團隊：
      </p>

      <div class="form-group">
        <label class="form-label">專案邀請碼 *</label>
        <input
          type="text"
          v-model="inviteCode"
          class="form-input"
          required
          placeholder="例如：TF-8899 或 完整連結"
        />
      </div>

      <div class="modal-actions">
        <button type="button" class="btn btn-secondary" @click="uiStore.closeModal()">
          取消
        </button>
        <button type="submit" class="btn btn-primary" :disabled="isSubmitting || !inviteCode.trim()">
          {{ isSubmitting ? '驗證加入中...' : '加入專案' }}
        </button>
      </div>
    </form>
  </ModalWrapper>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { useProjectStore } from '../../stores/project';
import { useUiStore } from '../../stores/ui';
import ModalWrapper from './ModalWrapper.vue';

const router = useRouter();
const projectStore = useProjectStore();
const uiStore = useUiStore();

const inviteCode = ref('');
const isSubmitting = ref(false);

async function handleSubmit() {
  let code = inviteCode.value.trim();
  if (!code) return;
  // If full link pasted, extract code param
  if (code.includes('invite=')) {
    code = code.split('invite=')[1].split('&')[0];
  }

  isSubmitting.value = true;
  try {
    const proj = await projectStore.joinProject(code);
    uiStore.closeModal();
    if (proj) {
      router.push('/board');
    }
  } catch (err: any) {
    uiStore.showToast('加入失敗：' + err.message, 'danger');
  } finally {
    isSubmitting.value = false;
  }
}
</script>

<style scoped>
.project-join-form {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
  margin-top: 0.5rem;
}
</style>
