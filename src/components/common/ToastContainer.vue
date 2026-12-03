<template>
  <div class="toast-container" id="toast-container" aria-live="polite">
    <div
      v-for="toast in uiStore.toasts"
      :key="toast.id"
      :class="['toast', `toast-${toast.type}`]"
      style="animation: fadeIn 0.3s ease-out;"
    >
      <span class="toast-icon">
        <template v-if="toast.type === 'success'"><AppIcon name="check" /></template>
        <template v-else-if="toast.type === 'warning'"><AppIcon name="warning" /></template>
        <template v-else-if="toast.type === 'danger'"><AppIcon name="close" /></template>
        <template v-else><AppIcon name="info" /></template>
      </span>
      <div class="toast-message">{{ toast.message }}</div>
      <button type="button" class="toast-close" aria-label="關閉通知" @click="uiStore.removeToast(toast.id)"><AppIcon name="close" /></button>
    </div>
  </div>
</template>

<script setup lang="ts">
import AppIcon from './AppIcon.vue';
import { useUiStore } from '../../stores/ui';

const uiStore = useUiStore();
</script>

<style scoped>
.toast-container {
  position: fixed;
  bottom: calc(1rem + var(--toast-bottom-offset, env(safe-area-inset-bottom)));
  right: 1rem;
  z-index: 9999;
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
  max-width: min(360px, calc(100vw - 2rem));
  pointer-events: none;
}

.toast {
  pointer-events: none;
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.75rem 1rem;
  border-radius: var(--radius-md);
  background: var(--bg-surface);
  box-shadow: var(--shadow-md);
  font-size: 0.875rem;
  color: var(--text-main);
  border-left: 4px solid var(--color-slate);
}

.toast-success { border-left-color: var(--color-sage-dark); }
.toast-warning { border-left-color: var(--color-apricot-dark); }
.toast-danger { border-left-color: var(--color-rose-dark); }
.toast-info { border-left-color: var(--color-lavender-dark); }

.toast-icon { font-size: 1rem; }
.toast-message { flex: 1; word-break: break-word; }
.toast-close {
  pointer-events: auto;
  background: none;
  border: none;
  font-size: 0.85rem;
  color: var(--text-muted);
  cursor: pointer;
  padding: 0 0.2rem;
}
</style>
