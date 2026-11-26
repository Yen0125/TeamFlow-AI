<template>
  <div class="auth-page-container">
    <div class="auth-card card">
      <div class="auth-header">
        <span class="auth-logo">🌱</span>
        <h1 class="auth-title">TeamFlow</h1>
        <p class="auth-subtitle">小組專案協作與任務分工追蹤平台</p>
      </div>

      <!-- Auth Mode Tabs -->
      <div class="auth-tabs">
        <button
          type="button"
          :class="['auth-tab', { active: isLoginMode }]"
          @click="switchMode(true)"
        >
          登入帳號
        </button>
        <button
          type="button"
          :class="['auth-tab', { active: !isLoginMode }]"
          @click="switchMode(false)"
        >
          註冊新帳號
        </button>
      </div>

      <!-- Login Form -->
      <form v-if="isLoginMode" @submit.prevent="handleLogin" class="auth-form">
        <div class="form-group">
          <label class="form-label">電子信箱 (Email) *</label>
          <input
            type="email"
            v-model="loginEmail"
            class="form-input"
            required
            autocomplete="username"
            placeholder="請輸入註冊信箱"
          />
        </div>

        <div class="form-group">
          <label class="form-label">密碼 (Password) *</label>
          <input
            type="password"
            v-model="loginPassword"
            class="form-input"
            required
            autocomplete="current-password"
            placeholder="請輸入密碼"
          />
        </div>

        <button
          type="submit"
          class="btn btn-primary btn-block"
          :disabled="authStore.isLoading"
        >
          {{ authStore.isLoading ? '登入驗證中...' : '登入 TeamFlow' }}
        </button>

        <!-- Quick Fill for Demo -->
        <div class="demo-quick-fill">
          <span>展示帳號快捷填入：</span>
          <button
            type="button"
            class="btn-demo-pill"
            @click="quickFill('lin@teamflow.app', 'TeamFlow@2026')"
          >
            林宜靜 (專案組長)
          </button>
          <button
            type="button"
            class="btn-demo-pill"
            @click="quickFill('chang@teamflow.app', 'TeamFlow@2026')"
          >
            張皓宇 (組員)
          </button>
          <button
            type="button"
            class="btn-demo-pill"
            @click="quickFill('chen@teamflow.app', 'TeamFlow@2026')"
          >
            陳柏翰 (組員)
          </button>
        </div>
      </form>

      <!-- Register Form -->
      <form v-else @submit.prevent="handleRegister" class="auth-form">
        <div class="form-group">
          <label class="form-label">真實姓名或稱呼 *</label>
          <input
            type="text"
            v-model="regName"
            class="form-input"
            required
            autocomplete="name"
            placeholder="例如：林小明"
          />
        </div>

        <div class="form-group">
          <label class="form-label">電子信箱 (Email) *</label>
          <input
            type="email"
            v-model="regEmail"
            class="form-input"
            required
            autocomplete="username"
            placeholder="例如：ming@example.com"
          />
        </div>

        <div class="form-group">
          <label class="form-label">設定密碼 *</label>
          <input
            type="password"
            v-model="regPassword"
            class="form-input"
            required
            minlength="6"
            autocomplete="new-password"
            placeholder="至少 6 位字元"
          />
        </div>

        <button
          type="submit"
          class="btn btn-primary btn-block"
          :disabled="authStore.isLoading"
        >
          {{ authStore.isLoading ? '註冊帳號中...' : '完成註冊並登入' }}
        </button>
      </form>

      <button type="button" class="btn btn-secondary btn-block" :disabled="authStore.isLoading" @click="startGoogleLogin">
        使用 Google 帳號登入
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAuthStore } from '../stores/auth';
import { useUiStore } from '../stores/ui';

const router = useRouter();
const route = useRoute();
const authStore = useAuthStore();
const uiStore = useUiStore();

const isLoginMode = ref(true);

const loginEmail = ref('lin@teamflow.app');
const loginPassword = ref('password123');

const regName = ref('');
const regEmail = ref('');
const regPassword = ref('');

function startGoogleLogin() {
  window.location.assign('/api/auth/google/start');
}

onMounted(async () => {
  const status = route.query.google;
  if (typeof status !== 'string') return;
  await router.replace({ query: {} });
  if (status === 'complete') {
    try {
      await authStore.finishGoogleLogin();
      uiStore.showToast(`歡迎，${authStore.currentUser?.name}！`, 'success');
      await router.replace('/projects');
    } catch (error) {
      uiStore.showToast(error instanceof Error ? error.message : 'Google 登入失敗，請重試。', 'danger');
    }
    return;
  }

  const messages = new Map([
    ['unavailable', 'Google 登入尚未設定，請聯絡管理員。'],
    ['email_exists', '此 Email 已有 TeamFlow 帳號。請先用密碼登入，再到個人資料綁定 Google。'],
    ['unverified', '請使用已驗證電子郵件的 Google 帳號。'],
    ['cancelled', '已取消 Google 登入。'],
    ['invalid_state', 'Google 登入已過期或與目前視窗不符，請重新開始。']
  ]);
  uiStore.showToast(messages.get(status) || 'Google 登入失敗，請重試。', status === 'cancelled' ? 'info' : 'danger');
});

function switchMode(login: boolean) {
  isLoginMode.value = login;
  loginPassword.value = '';
  regPassword.value = '';
  // 清理可能殘留的登入錯誤 Toast，避免堆積遮擋操作
  uiStore.toasts = [];
}

function quickFill(email: string, pass: string) {
  loginEmail.value = email;
  loginPassword.value = pass;
}

async function handleLogin() {
  try {
    uiStore.toasts = []; // 清理舊的 Toast
    await authStore.login({
      email: loginEmail.value.trim(),
      password: loginPassword.value
    });
    uiStore.showToast(`歡迎回來，${authStore.currentUser?.name}！👋`, 'success');
    router.push('/projects');
  } catch (err: any) {
    uiStore.showToast('登入失敗：' + err.message, 'danger');
  }
}

async function handleRegister() {
  try {
    uiStore.toasts = []; // 清理舊的 Toast
    await authStore.register({
      name: regName.value.trim(),
      email: regEmail.value.trim(),
      password: regPassword.value
    });
    uiStore.showToast(`註冊成功，歡迎加入 TeamFlow，${authStore.currentUser?.name}！🎉`, 'success');
    router.push('/projects');
  } catch (err: any) {
    uiStore.showToast('註冊失敗：' + err.message, 'danger');
  }
}
</script>

<style scoped>
.auth-page-container {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1.5rem;
  background: var(--bg-main);
}

.auth-card {
  width: 100%;
  max-width: 440px;
  padding: 2.25rem 2rem;
  box-shadow: var(--shadow-lg);
  border-radius: var(--radius-xl);
}

.auth-header {
  text-align: center;
  margin-bottom: 1.5rem;
}

.auth-logo {
  font-size: 2.5rem;
  display: inline-block;
  margin-bottom: 0.25rem;
}

.auth-title {
  font-size: 1.65rem;
  font-weight: 700;
  color: var(--text-main);
  margin: 0;
}

.auth-subtitle {
  font-size: 0.85rem;
  color: var(--text-muted);
  margin-top: 0.35rem;
}

.auth-tabs {
  display: flex;
  background: var(--bg-subtle);
  padding: 0.25rem;
  border-radius: var(--radius-md);
  margin-bottom: 1.5rem;
}

.auth-tab {
  flex: 1;
  background: none;
  border: none;
  padding: 0.55rem;
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--text-secondary);
  border-radius: var(--radius-sm);
  cursor: pointer;
  transition: all 0.15s ease;
}

.auth-tab.active {
  background: var(--bg-surface);
  color: var(--text-main);
  font-weight: 600;
  box-shadow: var(--shadow-xs);
}

.auth-form {
  display: flex;
  flex-direction: column;
  gap: 1.15rem;
}

.btn-block {
  width: 100%;
  padding: 0.65rem;
  font-size: 0.95rem;
  margin-top: 0.5rem;
}

.demo-quick-fill {
  margin-top: 1.25rem;
  padding-top: 1rem;
  border-top: 1px dashed var(--border-subtle);
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  font-size: 0.775rem;
  color: var(--text-muted);
}

.btn-demo-pill {
  background: var(--bg-subtle);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-sm);
  padding: 0.35rem 0.65rem;
  font-size: 0.75rem;
  color: var(--text-main);
  cursor: pointer;
  text-align: left;
  transition: all 0.15s ease;
}

.btn-demo-pill:hover {
  background: var(--color-sage-light);
  border-color: var(--color-sage);
}
</style>
