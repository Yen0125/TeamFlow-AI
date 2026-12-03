<template>
  <ModalWrapper name="modal-blocker-prompt" maxWidth="480px">
    <template #title>
      <span><AppIcon name="warning" /> 填寫卡關求助資訊</span>
    </template>

    <form @submit.prevent="handleSubmit" class="blocker-form">
      <p style="font-size: 0.85rem; color: var(--text-muted); line-height: 1.45;">
        任務遇到技術或資源瓶頸時，填寫清楚的卡關原因能協助專案組長與其他組員及時介入支援！
      </p>

      <div class="form-group">
        <label class="form-label">卡關原因說明 *</label>
        <textarea
          v-model="reason"
          class="form-textarea"
          rows="3"
          required
          placeholder="例如：缺少 API 規格說明、第三方服務連線失敗..."
        ></textarea>
      </div>

      <div class="form-group">
        <label class="form-label">需要何種協助或由誰支援</label>
        <textarea
          v-model="needHelpWith"
          class="form-textarea"
          rows="2"
          placeholder="例如：急需組長協助協調後端提供測試用帳號..."
        ></textarea>
      </div>

      <div class="modal-actions">
        <button type="button" class="btn btn-secondary" @click="uiStore.closeModal()">
          取消
        </button>
        <button type="submit" class="btn btn-danger" :disabled="isSubmitting">
          標記為卡關求助
        </button>
      </div>
    </form>
  </ModalWrapper>
</template>

<script setup lang="ts">
import AppIcon from '../common/AppIcon.vue';
import { ref, watch } from 'vue';
import { useProjectStore } from '../../stores/project';
import { useUiStore } from '../../stores/ui';
import type { Task } from '../../types';
import ModalWrapper from './ModalWrapper.vue';

const projectStore = useProjectStore();
const uiStore = useUiStore();

const reason = ref('');
const needHelpWith = ref('');
const isSubmitting = ref(false);

watch(() => uiStore.activeModal, (modalName) => {
  if (modalName === 'modal-blocker-prompt') {
    const task = uiStore.modalPayload as Task | null;
    reason.value = task?.blocker?.reason || '';
    needHelpWith.value = task?.blocker?.needHelpWith || '';
  }
});

async function handleSubmit() {
  const task = uiStore.modalPayload as Task | null;
  if (!task) return;
  isSubmitting.value = true;
  try {
    task.status = 'blocked';
    task.blocker = {
      reason: reason.value.trim(),
      needHelpWith: needHelpWith.value.trim(),
      reportedAt: new Date().toISOString(),
      resolved: false
    };
    await projectStore.saveTask(task);
    uiStore.showToast(`任務「${task.title}」已標記為卡關求助！`, 'warning');
    uiStore.closeModal();
  } catch (err: any) {
    uiStore.showToast('標記失敗：' + err.message, 'danger');
  } finally {
    isSubmitting.value = false;
  }
}
</script>

<style scoped>
.blocker-form {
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
