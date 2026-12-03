<template>
  <div class="auth-page-container">
<<<<<<< Updated upstream
    <div class="auth-card card">
      <ThemeToggle />
      <div class="auth-header">
        <span class="auth-logo">🌱</span>
        <h1 class="auth-title">TeamFlow</h1>
        <p class="auth-subtitle">小組專案協作與任務分工追蹤平台</p>
        <p v-if="uiStore.pendingProjectInvite" class="auth-subtitle">登入或註冊後，即可確認是否加入專案。</p>
      </div>

      <!-- Auth Mode Tabs -->
      <div v-if="!linkConfirmation" class="auth-tabs">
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
      <form v-if="!linkConfirmation && isLoginMode" @submit.prevent="handleLogin" class="auth-form">
        <div class="form-group">
          <label for="login-email" class="form-label">電子信箱 (Email) *</label>
          <input
            id="login-email"
            type="email"
            v-model="loginEmail"
            class="form-input"
            required
            autocomplete="username"
            placeholder="請輸入註冊信箱"
          />
=======
    <aside class="auth-editorial">
      <div class="app-brand"><BrandMark show-version /></div>
      <div class="auth-editorial-copy">
        <h2>讓跨領域團隊的每個推進，都有清楚脈絡。</h2>
        <p>從專案總覽、任務分工到即時進度追蹤，以高對比、低干擾的工作區設計，減少團隊對齊成本。</p>
        <div class="auth-workflow">
          <h3>團隊協作流程</h3>
          <ol>
            <li><AppIcon name="folder_open" /> 建立專案</li>
            <li><AppIcon name="group" /> 分配任務</li>
            <li><AppIcon name="verified" /> 審核成果</li>
          </ol>
        </div>
      </div>
      <div class="auth-editorial-caption"><span>跨領域專案協作與任務追蹤平台</span><span>{{ year }}</span></div>
    </aside>
    <div class="auth-panel">
      <div class="auth-toolbar">
        <div class="app-brand"><BrandMark show-version /></div>
        <ThemeToggle />
      </div>
      <div class="auth-content">
        <div class="auth-header">
          <h1>{{ linkConfirmation ? '綁定 Google 帳號' : isLoginMode ? '歡迎回到 TeamFlow' : '建立 TeamFlow 帳號' }}</h1>
          <p v-if="!linkConfirmation" class="auth-subtitle">{{ isLoginMode ? '登入您的工作區帳號，或使用下方展示帳號快速體驗。' : '註冊後即可建立專案或加入團隊。' }}</p>
          <p v-if="uiStore.pendingProjectInvite" class="auth-subtitle">登入或註冊後，即可確認是否加入專案。</p>
>>>>>>> Stashed changes
        </div>

        <div class="form-group">
          <label for="login-password" class="form-label">密碼 (Password) *</label>
          <input
            id="login-password"
            type="password"
            v-model="loginPassword"
            class="form-input"
            required
            autocomplete="current-password"
            placeholder="請輸入密碼"
          />
        </div>

<<<<<<< Updated upstream
        <button
          type="submit"
          class="btn btn-primary btn-block"
          :disabled="authStore.isLoading"
        >
          {{ authStore.isLoading ? '登入驗證中...' : '登入 TeamFlow' }}
        </button>

        <!-- Quick Fill for Demo -->
        <div class="demo-quick-fill">
=======
        <div class="card auth-form-card">
          <!-- Login Form -->
          <form v-if="!linkConfirmation && isLoginMode" @submit.prevent="handleLogin" class="auth-form">
            <div class="form-group">
              <label for="login-email" class="form-label">電子信箱</label>
              <input
                id="login-email"
                type="email"
                v-model="loginEmail"
                class="form-input"
                required
                autocomplete="username"
              placeholder="name@teamflow.io"
              />
            </div>

            <div class="form-group">
              <div class="auth-password-heading">
                <label for="login-password" class="form-label">密碼</label>
                <button type="button" class="text-action" @click="uiStore.openModal('modal-account-recovery')">忘記密碼？</button>
              </div>
              <div class="auth-password-control">
                <input id="login-password" :type="showPassword ? 'text' : 'password'" v-model="loginPassword"
                  class="form-input" required autocomplete="current-password" placeholder="請輸入密碼" />
                <button type="button" class="btn btn-icon" :aria-label="showPassword ? '隱藏密碼' : '顯示密碼'"
                  @click="showPassword = !showPassword">
                  <AppIcon :name="showPassword ? 'visibility_off' : 'visibility'" />
                </button>
              </div>
            </div>

            <button
              type="submit"
              class="btn btn-primary btn-block"
              :disabled="authStore.isLoading"
            >
              {{ authStore.isLoading ? '登入驗證中...' : '登入 TeamFlow' }}
            </button>

          </form>

          <!-- Register Form -->
          <form v-if="!linkConfirmation && !isLoginMode" @submit.prevent="handleRegister" class="auth-form">
            <div class="form-group">
              <label for="register-name" class="form-label">真實姓名或稱呼 *</label>
              <input
                id="register-name"
                type="text"
                v-model="regName"
                class="form-input"
                required
                autocomplete="name"
                placeholder="例如：林小明"
              />
            </div>

            <div class="form-group">
              <label for="register-email" class="form-label">電子信箱 (Email) *</label>
              <input
                id="register-email"
                type="email"
                v-model="regEmail"
                class="form-input"
                required
                autocomplete="username"
                placeholder="例如：ming@example.com"
              />
            </div>

            <div class="form-group">
              <label for="register-password" class="form-label">設定密碼 *</label>
              <input
                id="register-password"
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

          <template v-if="!linkConfirmation">
            <p class="auth-method-divider">或使用第三方帳號</p>
            <button type="button" class="btn btn-secondary btn-block" :disabled="authStore.isLoading" @click="startGoogleLogin">
              <AppIcon name="person" /> 使用 Google 帳號登入
            </button>
          </template>
          <form v-else class="auth-form" @submit.prevent="handleGoogleLinkConfirmation(true)">
            <p>此 Google 信箱已有 TeamFlow 密碼帳號。是否綁定並登入原帳號？</p>
            <div v-if="linkConfirmation === 'confirm_link_with_password'" class="form-group">
              <label for="google-link-password" class="form-label">原 TeamFlow 帳號的密碼</label>
              <input id="google-link-password" v-model="googleLinkPassword" type="password" class="form-input" autocomplete="current-password" required />
            </div>
            <button type="submit" class="btn btn-primary btn-block" :disabled="confirmationBusy">確認綁定並登入</button>
            <button type="button" class="btn btn-secondary btn-block" :disabled="confirmationBusy" @click="handleGoogleLinkConfirmation(false)">取消</button>
          </form>
        </div>
        <div v-if="!linkConfirmation && isLoginMode" class="demo-quick-fill">
>>>>>>> Stashed changes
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
      <form v-else-if="!linkConfirmation" @submit.prevent="handleRegister" class="auth-form">
        <div class="form-group">
          <label for="register-name" class="form-label">真實姓名或稱呼 *</label>
          <input
            id="register-name"
            type="text"
            v-model="regName"
            class="form-input"
            required
            autocomplete="name"
            placeholder="例如：林小明"
          />
        </div>

        <div class="form-group">
          <label for="register-email" class="form-label">電子信箱 (Email) *</label>
          <input
            id="register-email"
            type="email"
            v-model="regEmail"
            class="form-input"
            required
            autocomplete="username"
            placeholder="例如：ming@example.com"
          />
        </div>

        <div class="form-group">
          <label for="register-password" class="form-label">設定密碼 *</label>
          <input
            id="register-password"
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

      <button v-if="!linkConfirmation" type="button" class="btn btn-secondary btn-block" :disabled="authStore.isLoading" @click="startGoogleLogin">
        使用 Google 帳號登入
      </button>

      <form v-else class="auth-form" @submit.prevent="handleGoogleLinkConfirmation(true)">
        <h2 class="auth-title">綁定 Google 帳號</h2>
        <p>此 Google 信箱已有 TeamFlow 密碼帳號。是否綁定並登入原帳號？</p>
        <div v-if="linkConfirmation === 'confirm_link_with_password'" class="form-group">
          <label for="google-link-password" class="form-label">原 TeamFlow 帳號的密碼</label>
          <input id="google-link-password" v-model="googleLinkPassword" type="password" class="form-input" autocomplete="current-password" required />
        </div>
        <button type="submit" class="btn btn-primary btn-block" :disabled="confirmationBusy">確認綁定並登入</button>
        <button type="button" class="btn btn-secondary btn-block" :disabled="confirmationBusy" @click="handleGoogleLinkConfirmation(false)">取消</button>
      </form>
    </div>
  </div>
  <ModalWrapper name="modal-account-recovery" max-width="420px">
    <template #title>忘記密碼</template>
    <p>如果帳號已綁定 Google，可以使用 Google 登入。TeamFlow 目前未提供電子信箱密碼重設。</p>
    <template #footer>
      <button type="button" class="btn btn-secondary" @click="uiStore.closeModal()">返回登入</button>
      <button type="button" class="btn btn-primary" @click="startGoogleLogin">使用 Google 登入</button>
    </template>
  </ModalWrapper>
</template>

<script setup lang="ts">
import ThemeToggle from '../components/common/ThemeToggle.vue';
<<<<<<< Updated upstream
=======
import BrandMark from '../components/common/BrandMark.vue';
import AppIcon from '../components/common/AppIcon.vue';
import ModalWrapper from '../components/modals/ModalWrapper.vue';
>>>>>>> Stashed changes
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api } from '../api';
import { afterLoginLocation } from '../router/moru-link';
import { useAuthStore } from '../stores/auth';
import { useUiStore } from '../stores/ui';

const router = useRouter();
const route = useRoute();
const authStore = useAuthStore();
const uiStore = useUiStore();
const year = new Date().getFullYear();

const isLoginMode = ref(true);

const loginEmail = ref('');
const loginPassword = ref('');

const regName = ref('');
const regEmail = ref('');
const regPassword = ref('');
const googleLinkPassword = ref('');
const confirmationBusy = ref(false);
const linkConfirmation = computed(() => {
  const status = route.query.google;
  return status === 'confirm_link' || status === 'confirm_link_with_password' ? status : null;
});

function startGoogleLogin() {
  window.location.assign('/api/auth/google/start');
}

onMounted(async () => {
  const status = route.query.google;
  if (typeof status !== 'string' || linkConfirmation.value) return;
  await router.replace({ query: {} });
  if (status === 'complete') {
    try {
      await authStore.finishGoogleLogin();
      uiStore.showToast(`歡迎，${authStore.currentUser?.name}！`, 'success');
      await router.replace(afterLoginLocation());
    } catch (error) {
      uiStore.showToast(error instanceof Error ? error.message : 'Google 登入失敗，請重試。', 'danger');
    }
    return;
  }

  const messages = new Map([
    ['unavailable', 'Google 登入尚未設定，請聯絡管理員。'],
    ['email_exists', '此 Email 已有 TeamFlow 帳號。請使用原本的登入方式。'],
    ['unverified', '請使用已驗證電子郵件的 Google 帳號。'],
    ['cancelled', '已取消 Google 登入。'],
    ['invalid_state', 'Google 登入已過期或與目前視窗不符，請重新開始。']
  ]);
  uiStore.showToast(messages.get(status) || 'Google 登入失敗，請重試。', status === 'cancelled' ? 'info' : 'danger');
});

async function handleGoogleLinkConfirmation(confirm: boolean) {
  if (confirmationBusy.value) return;
  confirmationBusy.value = true;
  try {
    if (confirm) {
      await authStore.finishGoogleLogin({ password: googleLinkPassword.value || undefined });
      uiStore.showToast('Google 帳號已綁定，已登入原 TeamFlow 帳號。', 'success');
      await router.replace(afterLoginLocation());
    } else {
      await api.cancelGoogleLoginLink();
      uiStore.showToast('已取消 Google 帳號綁定。', 'info');
    }
  } catch (error) {
    uiStore.showToast(error instanceof Error ? error.message : 'Google 帳號綁定失敗，請重試。', 'danger');
  } finally {
    googleLinkPassword.value = '';
    confirmationBusy.value = false;
    if (!confirm) await router.replace({ query: { ...route.query, google: undefined } });
  }
}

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
    await router.push(afterLoginLocation());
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
    await router.push(afterLoginLocation());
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
  background: var(--bg-app);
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
