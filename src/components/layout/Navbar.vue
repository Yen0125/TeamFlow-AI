<template>
  <header class="navbar">
    <div class="navbar-container">
      <!-- Brand Logo -->
      <router-link to="/projects" class="navbar-brand">
        <span class="brand-icon">🌱</span>
        <span class="brand-title">TeamFlow</span>
        <span class="badge badge-sage brand-badge">v2.0</span>
      </router-link>

      <!-- Desktop Nav Links -->
      <nav class="navbar-nav">
        <router-link to="/projects" class="nav-link" active-class="active">
          <span>📁</span> 專案總覽
        </router-link>
        <router-link
          to="/board"
          :class="['nav-link', { active: isWorkspaceRoute }]"
        >
          <span>📌</span> 專案工作區
        </router-link>
        <router-link to="/profile" class="nav-link" active-class="active">
          <span>👤</span> 個人中心
        </router-link>
      </nav>

      <!-- Right User & Actions -->
      <div class="navbar-actions">
        <ThemeToggle />
        <!-- Notification Bell -->
        <div class="notif-wrapper" style="position: relative;">
          <button
            ref="notificationButton"
            type="button"
            class="btn btn-icon btn-subtle notif-btn"
            title="通知中心"
            :aria-label="projectStore.unreadNotificationCount ? `通知中心，${projectStore.unreadNotificationCount} 則未讀` : '通知中心'"
            :aria-expanded="isNotifOpen"
            @click="isNotifOpen = !isNotifOpen"
          >
            <span>🔔</span>
            <span v-if="projectStore.unreadNotificationCount > 0" class="notif-badge">
              {{ projectStore.unreadNotificationCount }}
            </span>
          </button>

          <NotificationsDropdown
            v-if="isNotifOpen"
            @close="closeNotifications"
          />
        </div>

        <!-- User Profile Pill -->
        <router-link to="/profile" class="user-pill" v-if="authStore.currentUser">
          <UserAvatar
            :name="authStore.currentUser.name"
            :avatar-url="authStore.currentUser.avatar"
            :avatar-color="authStore.currentUser.avatarColor"
            size="sm"
            class="user-avatar"
          />
          <span class="user-name">{{ authStore.currentUser.name }}</span>
        </router-link>

        <!-- Logout button -->
        <button
          type="button"
          class="btn btn-subtle btn-sm btn-logout"
          title="登出系統"
          @click="handleLogout"
        >
          登出
        </button>

        <!-- Mobile Hamburger Toggle -->
        <button
          type="button"
          class="btn btn-icon btn-subtle hamburger-btn"
          aria-label="選單"
          @click="uiStore.isMobileNavOpen = !uiStore.isMobileNavOpen"
        >
          ☰
        </button>
      </div>
    </div>

    <!-- Mobile Dropdown Menu -->
    <div v-if="uiStore.isMobileNavOpen" class="mobile-nav-menu">
      <router-link
        to="/projects"
        class="mobile-nav-link"
        active-class="active"
        @click="uiStore.isMobileNavOpen = false"
      >
        <span>📁</span> 專案總覽
      </router-link>
      <router-link
        to="/board"
        :class="['mobile-nav-link', { active: isWorkspaceRoute }]"
        @click="uiStore.isMobileNavOpen = false"
      >
        <span>📌</span> 專案工作區
      </router-link>
      <router-link
        to="/profile"
        class="mobile-nav-link"
        active-class="active"
        @click="uiStore.isMobileNavOpen = false"
      >
        <span>👤</span> 個人中心
      </router-link>
      <div style="border-top: 1px solid var(--border-subtle); margin: 0.5rem 0;"></div>
      <div class="mobile-nav-user" v-if="authStore.currentUser">
        <span>登入身分：<strong>{{ authStore.currentUser.name }}</strong></span>
        <button type="button" class="btn btn-danger btn-sm" @click="handleLogout">
          登出帳號
        </button>
      </div>
    </div>
  </header>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAuthStore } from '../../stores/auth';
import { useProjectStore } from '../../stores/project';
import { useUiStore } from '../../stores/ui';
import ThemeToggle from '../common/ThemeToggle.vue';
import NotificationsDropdown from './NotificationsDropdown.vue';
import UserAvatar from '../common/UserAvatar.vue';

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();
const projectStore = useProjectStore();
const uiStore = useUiStore();

const isNotifOpen = ref(false);
const notificationButton = ref<HTMLButtonElement | null>(null);

function closeNotifications() {
  isNotifOpen.value = false;
  notificationButton.value?.focus();
}

const isWorkspaceRoute = computed(() => {
  const path = route.path;
  return path.startsWith('/board') || path.startsWith('/tasks') || path.startsWith('/dashboard') ||
         path.startsWith('/my-tasks') || path.startsWith('/members') || path.startsWith('/settings');
});

async function handleLogout() {
  uiStore.isMobileNavOpen = false;
  await authStore.logout();
  router.push('/login');
  uiStore.showToast('您已成功安全登出！', 'info');
}
</script>

<style scoped>
.navbar {
  position: sticky;
  top: 0;
  z-index: 100;
  width: 100% !important;
  background: var(--bg-surface);
  border-bottom: 1px solid var(--border-subtle);
  box-shadow: var(--shadow-xs);
  display: block !important;
}

.navbar-container {
  width: 100% !important;
  max-width: 100% !important;
  margin: 0 !important;
  padding: 0 1.5rem !important;
  height: 60px;
  display: grid !important;
  grid-template-columns: 1fr auto 1fr !important;
  align-items: center !important;
  box-sizing: border-box !important;
}

.navbar-brand {
  justify-self: start;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  text-decoration: none;
  color: var(--text-main);
  font-weight: 700;
  font-size: 1.15rem;
  white-space: nowrap;
}

.brand-icon {
  font-size: 1.35rem;
}

.brand-badge {
  font-size: 0.65rem;
  padding: 0.15rem 0.4rem;
}

.navbar-nav {
  justify-self: center;
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.nav-link {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.45rem 0.9rem;
  border-radius: var(--radius-md);
  text-decoration: none;
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--text-secondary);
  transition: all 0.15s ease;
  white-space: nowrap;
}

.nav-link:hover {
  background: var(--bg-subtle);
  color: var(--text-main);
}

.nav-link.active {
  background: var(--color-sage-light);
  color: var(--color-sage-dark);
  font-weight: 600;
}

.navbar-actions {
  justify-self: end;
  display: flex;
  align-items: center;
  gap: 0.65rem;
  white-space: nowrap;
}

.notif-btn {
  position: relative;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
}

.notif-badge {
  position: absolute;
  top: 2px;
  right: 2px;
  background: var(--color-rose);
  color: var(--text-inverse);
  border-radius: 50%;
  width: 16px;
  height: 16px;
  font-size: 0.65rem;
  font-weight: bold;
  display: flex;
  align-items: center;
  justify-content: center;
}

.user-pill {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  text-decoration: none;
  padding: 0.25rem 0.5rem;
  border-radius: var(--radius-full);
  background: var(--bg-subtle);
  transition: all 0.15s ease;
}

.user-pill:hover {
  background: var(--border-subtle);
}

.user-avatar {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  color: white;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.75rem;
  font-weight: 600;
}

.user-name {
  font-size: 0.825rem;
  font-weight: 600;
  color: var(--text-main);
}

.hamburger-btn {
  display: none;
  font-size: 1.25rem;
}

.mobile-nav-menu {
  display: none;
  padding: 0.75rem 1.25rem 1.25rem;
  background: var(--bg-surface);
  border-bottom: 1px solid var(--border-subtle);
  flex-direction: column;
  gap: 0.4rem;
}

.mobile-nav-link {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.6rem 0.85rem;
  border-radius: var(--radius-md);
  text-decoration: none;
  color: var(--text-main);
  font-size: 0.95rem;
}

.mobile-nav-link.active {
  background: var(--color-sage-light);
  color: var(--color-sage-dark);
  font-weight: 600;
}

.mobile-nav-user {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.5rem 0.25rem 0;
  font-size: 0.85rem;
}

@media (max-width: 768px) {
  .navbar-container {
    display: flex !important;
    justify-content: space-between !important;
    padding: 0 1rem !important;
  }
  .navbar-nav {
    display: none !important;
  }
  .user-pill .user-name {
    display: none;
  }
  .btn-logout {
    display: none;
  }
  .hamburger-btn {
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .mobile-nav-menu {
    display: flex;
  }
}
</style>
