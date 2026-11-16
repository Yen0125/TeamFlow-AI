import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { api } from '../api';
import type { User } from '../types';

export const useAuthStore = defineStore('auth', () => {
  const currentUser = ref<User | null>(null);
  const token = ref<string | null>(api.getToken());
  const isLoading = ref(false);

  const isLoggedIn = computed(() => !!currentUser.value && !!token.value);

  async function initAuth() {
    const savedToken = api.getToken();
    if (!savedToken) {
      currentUser.value = null;
      return;
    }
    try {
      isLoading.value = true;
      const res = await api.getMe();
      if (res && res.success && res.user) {
        currentUser.value = res.user;
        token.value = savedToken;
      } else {
        currentUser.value = null;
        token.value = null;
        api.setToken(null);
      }
    } catch {
      currentUser.value = null;
      token.value = null;
      api.setToken(null);
    } finally {
      isLoading.value = false;
    }
  }

  async function login(credentials: { email: string; password: string }) {
    isLoading.value = true;
    try {
      const res = await api.login(credentials);
      if (res && res.success) {
        currentUser.value = res.user;
        token.value = res.token;
        return res;
      }
      throw new Error('登入失敗');
    } finally {
      isLoading.value = false;
    }
  }

  async function register(userData: { name: string; email: string; password: string; avatarColor?: string }) {
    isLoading.value = true;
    try {
      const res = await api.register(userData);
      if (res && res.success) {
        currentUser.value = res.user;
        token.value = res.token;
        return res;
      }
      throw new Error('註冊失敗');
    } finally {
      isLoading.value = false;
    }
  }

  async function logout() {
    try {
      await api.logout();
    } finally {
      currentUser.value = null;
      token.value = null;
    }
  }

  async function updateProfile(data: Partial<User>) {
    const res = await api.updateMe(data);
    if (res && res.success && res.user) {
      currentUser.value = res.user;
    }
    return res;
  }

  return {
    currentUser,
    token,
    isLoading,
    isLoggedIn,
    initAuth,
    login,
    register,
    logout,
    updateProfile
  };
});
