<template>
  <div class="toast-container" id="toast-container">
    <div
      v-for="toast in uiStore.toasts"
      :key="toast.id"
      :class="['toast', `toast-${toast.type}`]"
      style="animation: fadeIn 0.3s ease-out;"
    >
      <span class="toast-icon">
        <template v-if="toast.type === 'success'">✓</template>
        <template v-else-if="toast.type === 'warning'">⚠️</template>
        <template v-else-if="toast.type === 'danger'">✕</template>
        <template v-else>ℹ️</template>
      </span>
      <div class="toast-message">{{ toast.message }}</div>
      <button type="button" class="toast-close" @click="uiStore.removeToast(toast.id)">✕</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useUiStore } from '../../stores/ui';

const uiStore = useUiStore();
</script>

<style scoped>
.toast-container {
  position: fixed;
  bottom: 1.5rem;
  right: 1.5rem;
  z-index: 9999;
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
  max-width: 360px;
  pointer-events: none;
}

.toast {
  pointer-events: auto;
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
  background: none;
  border: none;
  font-size: 0.85rem;
  color: var(--text-muted);
  cursor: pointer;
  padding: 0 0.2rem;
}
</style>
