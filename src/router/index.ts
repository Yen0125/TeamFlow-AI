import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router';
import { useAuthStore } from '../stores/auth';

import ProjectsView from '../views/ProjectsView.vue';
import KanbanView from '../views/KanbanView.vue';
import TasksView from '../views/TasksView.vue';
import DashboardView from '../views/DashboardView.vue';
import MyTasksView from '../views/MyTasksView.vue';
import MembersView from '../views/MembersView.vue';
import SettingsView from '../views/SettingsView.vue';
import ProfileView from '../views/ProfileView.vue';
import AuthView from '../views/AuthView.vue';

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    redirect: '/projects'
  },
  {
    path: '/projects',
    name: 'Projects',
    component: ProjectsView
  },
  {
    path: '/board',
    name: 'Kanban',
    component: KanbanView
  },
  {
    path: '/tasks',
    name: 'Tasks',
    component: TasksView
  },
  {
    path: '/dashboard',
    name: 'Dashboard',
    component: DashboardView
  },
  {
    path: '/my-tasks',
    name: 'MyTasks',
    component: MyTasksView
  },
  {
    path: '/members',
    name: 'Members',
    component: MembersView
  },
  {
    path: '/settings',
    name: 'Settings',
    component: SettingsView
  },
  {
    path: '/profile',
    name: 'Profile',
    component: ProfileView
  },
  {
    path: '/login',
    name: 'Auth',
    component: AuthView
  },
  {
    path: '/:pathMatch(.*)*',
    redirect: '/projects'
  }
];

const router = createRouter({
  history: createWebHistory(),
  routes
});

router.beforeEach(async (to, _from, next) => {
  const authStore = useAuthStore();
  if (!authStore.currentUser && authStore.token) {
    await authStore.initAuth();
  }

  // Public routes
  if (to.name === 'Auth') {
    if (authStore.isLoggedIn) {
      return next('/projects');
    }
    return next();
  }

  // Protected routes require login
  if (!authStore.isLoggedIn) {
    return next('/login');
  }

  next();
});

export default router;
