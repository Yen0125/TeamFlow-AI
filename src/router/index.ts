import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router';
import { useAuthStore } from '../stores/auth';

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    redirect: '/projects'
  },
  {
    path: '/projects',
    name: 'Projects',
    component: () => import('../views/ProjectsView.vue')
  },
  {
    path: '/board',
    name: 'Kanban',
    component: () => import('../views/KanbanView.vue')
  },
  {
    path: '/tasks',
    name: 'Tasks',
    component: () => import('../views/TasksView.vue')
  },
  {
    path: '/dashboard',
    name: 'Dashboard',
    component: () => import('../views/DashboardView.vue')
  },
  {
    path: '/my-tasks',
    name: 'MyTasks',
    component: () => import('../views/MyTasksView.vue')
  },
  {
    path: '/members',
    name: 'Members',
    component: () => import('../views/MembersView.vue')
  },
  {
    path: '/settings',
    name: 'Settings',
    component: () => import('../views/SettingsView.vue')
  },
  {
    path: '/profile',
    name: 'Profile',
    component: () => import('../views/ProfileView.vue')
  },
  {
    path: '/login',
    name: 'Auth',
    component: () => import('../views/AuthView.vue')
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
