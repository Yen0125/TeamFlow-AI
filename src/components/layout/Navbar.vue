<template>
<<<<<<< Updated upstream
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
=======
  <div class="shell-navigation">
    <aside id="desktop-sidebar" class="shell-sidebar" aria-label="桌面側邊欄">
      <div class="shell-sidebar-header">
        <RouterLink class="app-brand" to="/projects" aria-label="TeamFlow 專案總覽" title="TeamFlow 專案總覽"><BrandMark show-version /></RouterLink>
        <button type="button" class="btn btn-icon shell-sidebar-toggle"
          :aria-label="sidebarToggleLabel" :title="sidebarToggleLabel" :aria-expanded="!uiStore.isSidebarCollapsed"
          aria-controls="desktop-sidebar" @click="uiStore.toggleSidebar">
          <AppIcon :name="uiStore.isSidebarCollapsed ? 'chevron_right' : 'chevron_left'" />
        </button>
      </div>
      <nav class="shell-primary-nav" aria-label="主要導覽">
        <RouterLink
          v-for="item in navigation" :key="item.to" :to="item.to" class="shell-link"
          :class="{ 'is-active': item.to === '/tasks' && isWorkspace }"
          :aria-label="item.label" :title="uiStore.isSidebarCollapsed ? item.label : undefined"
>>>>>>> Stashed changes
        >
          <span>📌</span> 專案工作區
        </router-link>
        <router-link to="/profile" class="nav-link" active-class="active">
          <span>👤</span> 個人中心
        </router-link>
      </nav>

<<<<<<< Updated upstream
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
=======
      <section v-if="quickProjects.length" class="shell-quick-projects" aria-labelledby="quick-projects-title">
        <h2 id="quick-projects-title">釘選專案</h2>
        <button v-for="project in quickProjects" :key="project.id" type="button" class="shell-link"
          :aria-current="isWorkspace && project.id === projectStore.activeProjectId ? 'true' : undefined"
          :title="project.title" @click="openProject(project.id)">
          <span class="shell-project-dot" aria-hidden="true"></span>
          <span class="shell-truncate">{{ project.title }}</span>
        </button>
      </section>

      <div v-if="authStore.currentUser" class="shell-account">
        <RouterLink to="/profile" class="shell-account-link" aria-label="我的個人中心" :title="authStore.currentUser.name">
          <UserAvatar :name="authStore.currentUser.name" :avatar-url="authStore.currentUser.avatar"
            :avatar-color="authStore.currentUser.avatarColor" />
          <span class="shell-account-info">
            <strong class="shell-truncate">{{ authStore.currentUser.name }}</strong>
            <small v-if="accountRole">{{ accountRole }}</small>
          </span>
        </RouterLink>
        <button type="button" class="btn btn-icon" aria-label="登出" title="登出" @click="handleLogout">
          <AppIcon name="logout" />
        </button>
      </div>
    </aside>

    <header class="shell-topbar">
      <div class="shell-breadcrumb">
        <span v-if="!isWorkspace" class="brand-mark shell-mobile-brand"><AppIcon name="layers" /></span>
        <RouterLink v-if="isWorkspace" to="/projects" class="shell-back-link" aria-label="返回專案總覽">
          <AppIcon name="arrow_back" /><span>專案總覽</span>
        </RouterLink>
        <AppIcon v-if="isWorkspace" name="chevron_right" class="shell-crumb-divider" />
        <span class="shell-truncate">{{ title }}</span>
      </div>

      <div class="shell-tools">
        <div v-if="route.name === 'Projects' || isWorkspace" class="shell-search"
          :class="{ 'shell-search--open': searchOpen, 'shell-search--workspace': isWorkspace }">
          <AppIcon name="search" />
          <input ref="searchInput" v-model="searchText" type="search"
            :aria-label="searchLabel" :placeholder="`${searchLabel}…`" @keydown.esc.stop="closeSearch" />
          <kbd aria-hidden="true">{{ searchShortcut }}</kbd>
        </div>
        <button v-if="route.name === 'Projects'" ref="searchButton" type="button" class="btn btn-icon shell-search-toggle"
          :aria-label="searchOpen ? '關閉搜尋' : '搜尋專案'" :aria-expanded="searchOpen"
          @click="searchOpen ? closeSearch() : focusSearch()">
          <AppIcon :name="searchOpen ? 'close' : 'search'" />
        </button>
        <ThemeToggle />
        <button v-if="isWorkspace && projectStore.activeProject" type="button" class="btn btn-primary shell-mobile-create"
          aria-label="新增任務" @click="uiStore.openModal('modal-task-form')">
          <AppIcon name="add" />
        </button>
        <div class="shell-notifications" :class="{ 'shell-notifications--workspace': isWorkspace }">
          <button ref="notificationButton" type="button" class="btn btn-icon shell-notification-button"
>>>>>>> Stashed changes
            :aria-label="projectStore.unreadNotificationCount ? `通知中心，${projectStore.unreadNotificationCount} 則未讀` : '通知中心'"
            :aria-expanded="isNotifOpen"
            @click="isNotifOpen = !isNotifOpen"
          >
            <span>🔔</span>
            <span v-if="projectStore.unreadNotificationCount > 0" class="notif-badge">
              {{ projectStore.unreadNotificationCount }}
            </span>
          </button>

<<<<<<< Updated upstream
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
=======
    <nav class="shell-mobile-nav" aria-label="主要導覽">
      <RouterLink v-for="item in navigation" :key="item.to" :to="item.to"
        :class="{ 'is-active': item.to === '/tasks' && isWorkspace }">
        <AppIcon :name="item.icon" /> {{ item.to === '/tasks' ? '工作區' : item.label }}
      </RouterLink>
    </nav>
  </div>
>>>>>>> Stashed changes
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
<<<<<<< Updated upstream

const isNotifOpen = ref(false);
const notificationButton = ref<HTMLButtonElement | null>(null);
=======
const sidebarToggleLabel = computed(() => uiStore.isSidebarCollapsed ? '展開側邊欄' : '收合側邊欄');

const navigation = [
  { to: '/projects', icon: 'folder_open', label: '專案總覽' },
  { to: '/tasks', icon: 'view_kanban', label: '專案工作區' },
  { to: '/profile', icon: 'person', label: '個人中心' }
];
const isWorkspace = computed(() => ['Kanban', 'Tasks', 'Dashboard', 'MyTasks', 'Members', 'Settings'].some(name => route.name === name));
const title = computed(() => {
  if (isWorkspace.value) return projectStore.activeProject?.title || '專案工作區';
  if (route.name === 'Profile') return '個人中心';
  if (route.name === 'MoruConnect') return 'Moru 授權';
  return '專案總覽';
});
const quickProjects = computed(() => projectStore.projects.filter(project => projectStore.pinnedProjectIds.includes(project.id)));
const accountRole = computed(() => {
  if (isWorkspace.value && projectStore.activeProject) return projectStore.isLeader ? '專案組長' : '協作成員';
  if (!projectStore.projects.length) return '';
  return projectStore.projects.some(project => project.createdBy === authStore.currentUser?.id) ? '專案組長' : '協作成員';
});

const searchLabel = computed(() => isWorkspace.value ? '搜尋任務編號或標題' : '搜尋專案名稱');
const searchShortcut = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘K' : 'Ctrl K';
const searchText = computed({
  get: () => isWorkspace.value ? uiStore.taskSearch : uiStore.projectSearch,
  set(value: string) {
    if (isWorkspace.value) {
      uiStore.taskSearch = value;
      if (route.name !== 'Tasks' || route.query.phase) void router.push({ name: 'Tasks' });
    } else {
      uiStore.projectSearch = value;
    }
  }
});

const isNotifOpen = ref(false);
const notificationButton = ref<HTMLButtonElement | null>(null);
const searchButton = ref<HTMLButtonElement | null>(null);
const searchInput = ref<HTMLInputElement | null>(null);
const searchOpen = ref(false);

watch(() => route.name, () => {
  isNotifOpen.value = false;
  searchOpen.value = false;
  if (route.name !== 'Projects') uiStore.projectSearch = '';
  if (!isWorkspace.value) uiStore.taskSearch = '';
});
>>>>>>> Stashed changes

function closeNotifications() {
  isNotifOpen.value = false;
  notificationButton.value?.focus();
}

<<<<<<< Updated upstream
const isWorkspaceRoute = computed(() => {
  const path = route.path;
  return path.startsWith('/board') || path.startsWith('/tasks') || path.startsWith('/dashboard') ||
         path.startsWith('/my-tasks') || path.startsWith('/members') || path.startsWith('/settings');
});
=======
async function focusSearch() {
  searchOpen.value = true;
  await nextTick();
  searchInput.value?.focus();
}

function closeSearch() {
  searchOpen.value = false;
  if (isWorkspace.value) uiStore.taskSearch = '';
  else uiStore.projectSearch = '';
  if (searchButton.value?.getClientRects().length) searchButton.value.focus();
}

function handleShortcut(event: KeyboardEvent) {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k'
    && (route.name === 'Projects' || isWorkspace.value) && !uiStore.activeModal
    && (route.name === 'Projects' || window.matchMedia('(min-width: 901px)').matches)) {
    event.preventDefault();
    void focusSearch();
  }
}

onMounted(() => window.addEventListener('keydown', handleShortcut));
onUnmounted(() => window.removeEventListener('keydown', handleShortcut));

function openProject(id: string) {
  projectStore.setActiveProject(id);
  void router.push({ name: 'Tasks' });
}
>>>>>>> Stashed changes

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
