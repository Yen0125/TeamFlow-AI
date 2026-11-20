import { defineStore } from 'pinia';
import { ref } from 'vue';

export interface ToastItem {
  id: string;
  message: string;
  type: 'success' | 'warning' | 'danger' | 'info';
  duration?: number;
}

export const useUiStore = defineStore('ui', () => {
  const toasts = ref<ToastItem[]>([]);
  const activeModal = ref<string | null>(null);
  const modalPayload = ref<any>(null);
  const isMobileNavOpen = ref(false);
  const confettiTrigger = ref(0);

  function showToast(message: string, type: 'success' | 'warning' | 'danger' | 'info' = 'info', duration = 3000) {
    const id = 'toast_' + Math.random().toString(36).substring(2, 9);
    toasts.value.push({ id, message, type, duration });

    setTimeout(() => {
      removeToast(id);
    }, duration);
  }

  function removeToast(id: string) {
    toasts.value = toasts.value.filter(t => t.id !== id);
  }

  function openModal(name: string, payload: any = null) {
    activeModal.value = name;
    modalPayload.value = payload;
  }

  function closeModal() {
    activeModal.value = null;
    modalPayload.value = null;
  }

  function fireConfetti() {
    confettiTrigger.value++;
  }

  return {
    toasts,
    activeModal,
    modalPayload,
    isMobileNavOpen,
    confettiTrigger,
    showToast,
    removeToast,
    openModal,
    closeModal,
    fireConfetti
  };
});
