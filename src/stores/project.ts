import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { api } from '../api';
import { useAuthStore } from './auth';
import { useUiStore } from './ui';
import type { Project, Task, Phase, InvisibleContribution, NotificationItem } from '../types';

export const useProjectStore = defineStore('project', () => {
  const authStore = useAuthStore();
  const uiStore = useUiStore();

  const projects = ref<Project[]>([]);
  const activeProjectId = ref<string | null>(localStorage.getItem('teamflow_active_project_id') || null);
  const activeProject = ref<Project | null>(null);
  const notifications = ref<NotificationItem[]>([]);
  const isLoading = ref(false);

  // SSE Sync
  let eventSource: EventSource | null = null;
  let pollingTimer: any = null;

  const currentMember = computed(() => {
    if (!activeProject.value || !authStore.currentUser) return null;
    return activeProject.value.members.find(m => m.id === authStore.currentUser?.id || m.name === authStore.currentUser?.name) || null;
  });

  const isLeader = computed(() => {
    if (!activeProject.value || !authStore.currentUser) return false;
    return activeProject.value.createdBy === authStore.currentUser.id;
  });

  const unreadNotificationCount = computed(() => {
    return notifications.value.filter(n => !n.isRead).length;
  });

  async function fetchProjects() {
    isLoading.value = true;
    try {
      const res = await api.getProjects();
      if (res && res.success) {
        projects.value = res.projects;
        if (projects.value.length > 0) {
          if (!activeProjectId.value || !projects.value.some(p => p.id === activeProjectId.value)) {
            setActiveProject(projects.value[0].id);
          } else {
            await fetchActiveProject(activeProjectId.value);
          }
        } else {
          activeProject.value = null;
          activeProjectId.value = null;
        }
      }
    } finally {
      isLoading.value = false;
    }
  }

  async function fetchActiveProject(projectId: string) {
    try {
      const res = await api.getProject(projectId);
      if (res && res.success && res.project) {
        activeProject.value = res.project;
        activeProjectId.value = res.project.id;
        localStorage.setItem('teamflow_active_project_id', res.project.id);
        autoCorrectTasks();
      }
    } catch (err: any) {
      uiStore.showToast('載入專案失敗：' + err.message, 'danger');
    }
  }

  function setActiveProject(projectId: string) {
    activeProjectId.value = projectId;
    localStorage.setItem('teamflow_active_project_id', projectId);
    fetchActiveProject(projectId);
  }

  async function createProject(projectData: Partial<Project>) {
    const res = await api.createProject(projectData);
    if (res && res.success && res.project) {
      projects.value.push(res.project);
      setActiveProject(res.project.id);
      uiStore.showToast(`專案「${res.project.title}」建立成功！✨`, 'success');
      return res.project;
    }
  }

  async function updateProject(projectData: Partial<Project>) {
    if (!activeProject.value) return;
    const res = await api.updateProject(activeProject.value.id, projectData);
    if (res && res.success && res.project) {
      activeProject.value = res.project;
      const idx = projects.value.findIndex(p => p.id === res.project.id);
      if (idx >= 0) projects.value[idx] = res.project;
      uiStore.showToast('專案設定已儲存！', 'success');
    }
  }

  async function deleteProject(projectId: string) {
    const res = await api.deleteProject(projectId);
    if (res && res.success) {
      projects.value = projects.value.filter(p => p.id !== projectId);
      if (activeProjectId.value === projectId) {
        if (projects.value.length > 0) {
          setActiveProject(projects.value[0].id);
        } else {
          activeProject.value = null;
          activeProjectId.value = null;
        }
      }
      uiStore.showToast('專案已成功刪除！', 'info');
    }
  }

  async function joinProject(inviteCode: string) {
    const res = await api.joinProject(inviteCode);
    if (res && res.success && res.project) {
      const exists = projects.value.some(p => p.id === res.project.id);
      if (!exists) projects.value.push(res.project);
      setActiveProject(res.project.id);
      uiStore.showToast(`成功加入專案「${res.project.title}」！🎉`, 'success');
      return res.project;
    }
  }

  // --- Task Operations ---
  async function saveTask(taskData: Partial<Task> & { id?: string }) {
    if (!activeProject.value) return;
    if (taskData.id) {
      const res = await api.updateTask(taskData.id, taskData);
      if (res && res.success && res.task) {
        const idx = activeProject.value.tasks.findIndex(t => t.id === res.task.id);
        if (idx >= 0) {
          activeProject.value.tasks[idx] = res.task;
        }
        return res.task;
      }
    } else {
      const res = await api.createTask(activeProject.value.id, taskData);
      if (res && res.success && res.task) {
        activeProject.value.tasks.push(res.task);
        return res.task;
      }
    }
  }

  async function deleteTask(taskId: string) {
    if (!activeProject.value) return;
    const res = await api.deleteTask(taskId);
    if (res && res.success) {
      activeProject.value.tasks = activeProject.value.tasks.filter(t => t.id !== taskId);
      uiStore.showToast('任務已成功刪除！', 'info');
    }
  }

  async function moveTask(taskId: string, targetStatus: Task['status']) {
    if (!activeProject.value) return;
    const task = activeProject.value.tasks.find(t => t.id === taskId);
    if (!task) return;

    if (task.status === targetStatus) return;

    // Permissions check: If assigned to other member and current user is not leader
    const currentUserId = authStore.currentUser?.id;
    if (!isLeader.value && task.assigneeId && task.assigneeId !== currentUserId) {
      uiStore.showToast('權限限制：此任務已由其他組員接手，僅專案組長有權跨成員重新分派！', 'warning');
      return;
    }

    // Auto-assign when moving from backlog to todo
    if (targetStatus === 'todo' && task.status === 'backlog') {
      task.assigneeId = currentUserId || (activeProject.value.members[0]?.id ?? null);
    }

    // Blocker prompt when moving to blocked
    if (targetStatus === 'blocked') {
      uiStore.openModal('modal-blocker-prompt', task);
      return;
    }

    task.status = targetStatus;
    if (targetStatus === 'done') {
      task.progress = 100;
      uiStore.fireConfetti();
    }

    await saveTask(task);
    uiStore.showToast(`任務「${task.title}」已移至 ${targetStatus}`, 'success');
  }

  // --- Task Comments ---
  async function saveTaskComment(taskId: string, commentData: { text: string; attachment?: any; mentions?: string[] }) {
    if (!activeProject.value) return;
    const res = await api.addTaskComment(taskId, commentData);
    if (res && res.success) {
      const task = activeProject.value.tasks.find(t => t.id === taskId);
      if (task) {
        if (!task.comments) task.comments = [];
        if (!task.activities) task.activities = [];
        if (res.comment && !task.comments.some(c => c.id === res.comment.id)) {
          task.comments.push(res.comment);
        }
        if (res.activity && !task.activities.some(a => a.id === res.activity.id)) {
          task.activities.push(res.activity);
        }
      }
      return res;
    }
  }

  // --- Phase Operations ---
  async function savePhase(phaseData: Partial<Phase> & { id?: string }) {
    if (!activeProject.value) return;
    if (phaseData.id) {
      const res = await api.updatePhase(phaseData.id, phaseData);
      if (res && res.success && res.phase) {
        const idx = activeProject.value.phases.findIndex(p => p.id === res.phase.id);
        if (idx >= 0) activeProject.value.phases[idx] = res.phase;
        uiStore.showToast('階段分區已更新！', 'success');
      }
    } else {
      const res = await api.createPhase(activeProject.value.id, phaseData);
      if (res && res.success && res.phase) {
        activeProject.value.phases.push(res.phase);
        uiStore.showToast(`階段分區「${res.phase.title}」新增成功！`, 'success');
      }
    }
  }

  async function deletePhase(phaseId: string) {
    if (!activeProject.value) return;
    const res = await api.deletePhase(phaseId);
    if (res && res.success) {
      activeProject.value.phases = activeProject.value.phases.filter(p => p.id !== phaseId);
      activeProject.value.tasks = activeProject.value.tasks.filter(t => t.phaseId !== phaseId);
      uiStore.showToast('階段分區及所屬任務已成功刪除！', 'info');
    }
  }

  // --- Project Members ---
  async function updateProjectMember(userId: string, data: any) {
    if (!activeProject.value) return;
    const res = await api.updateProjectMember(activeProject.value.id, userId, data);
    if (res && res.success && res.project) {
      activeProject.value = res.project;
      const idx = projects.value.findIndex(p => p.id === res.project.id);
      if (idx !== -1) projects.value[idx] = res.project;
      uiStore.showToast('專案組員檔案已成功儲存！✨', 'success');
    }
    return res;
  }

  // --- Invisible Contributions ---
  async function recordInvisibleContribution(contribData: any) {
    if (!activeProject.value) return;
    const res = await api.addInvisibleContribution(activeProject.value.id, contribData);
    if (res && res.success) {
      uiStore.showToast('幕後付出紀錄已成功登錄！✨', 'success');
      await fetchActiveProject(activeProject.value.id);
    }
    return res;
  }

  // --- Project Status (Archive / Unarchive) ---
  async function archiveProject(id?: string) {
    const targetId = id || activeProject.value?.id;
    if (!targetId) return;
    const res = await api.updateProject(targetId, { status: 'archived' });
    if (res && res.success && res.project) {
      if (activeProject.value?.id === targetId) activeProject.value = res.project;
      const idx = projects.value.findIndex(p => p.id === targetId);
      if (idx !== -1) projects.value[idx] = res.project;
      uiStore.showToast('專案已成功封存！📦', 'info');
    }
  }

  async function unarchiveProject(id?: string) {
    const targetId = id || activeProject.value?.id;
    if (!targetId) return;
    const res = await api.updateProject(targetId, { status: 'active' });
    if (res && res.success && res.project) {
      if (activeProject.value?.id === targetId) activeProject.value = res.project;
      const idx = projects.value.findIndex(p => p.id === targetId);
      if (idx !== -1) projects.value[idx] = res.project;
      uiStore.showToast('專案已恢復為進行中！🚀', 'success');
    }
  }

  // --- Notifications ---
  async function fetchNotifications() {
    if (!authStore.isLoggedIn) return;
    try {
      const res = await api.getNotifications();
      if (res && res.success) {
        notifications.value = res.notifications;
      }
    } catch {}
  }

  async function markNotificationRead(id: string) {
    await api.markNotificationRead(id);
    const notif = notifications.value.find(n => n.id === id);
    if (notif) notif.isRead = true;
  }

  async function markAllNotificationsRead() {
    await api.markAllNotificationsRead();
    notifications.value.forEach(n => n.isRead = true);
  }

  // Auto-correct task statuses and positions according to lifecycle rules
  function autoCorrectTasks() {
    if (!activeProject.value) return;
    const isReviewRequired = activeProject.value.requireReview !== false;
    let modified = false;

    activeProject.value.tasks.forEach(task => {
      // Rule: Backlog tasks must have no assignee
      if (task.status === 'backlog' && task.assigneeId) {
        task.assigneeId = null;
        modified = true;
      }
      // Rule: If review is disabled, review tasks move to done
      if (!isReviewRequired && task.status === 'review') {
        task.status = 'done';
        task.progress = 100;
        modified = true;
      }
    });

    if (modified) {
      activeProject.value.tasks.forEach(t => saveTask(t));
    }
  }

  // --- Real-time SSE Sync Service ---
  function startRealtimeSync() {
    stopRealtimeSync();
    if (typeof EventSource === 'undefined') return;

    try {
      eventSource = new EventSource('/api/sync/events');
      eventSource.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          handleSyncEvent(payload);
        } catch {}
      };
      eventSource.onerror = () => {
        if (eventSource) {
          eventSource.close();
          eventSource = null;
        }
      };
    } catch {}

    // Polling fallback
    pollingTimer = setInterval(() => {
      if (activeProjectId.value && document.visibilityState === 'visible') {
        fetchActiveProject(activeProjectId.value);
        fetchNotifications();
      }
    }, 4000);
  }

  function stopRealtimeSync() {
    if (eventSource) {
      eventSource.close();
      eventSource = null;
    }
    if (pollingTimer) {
      clearInterval(pollingTimer);
      pollingTimer = null;
    }
  }

  function handleSyncEvent(event: any) {
    if (!event || !event.type) return;

    if (event.type === 'TASK_MUTATED' || event.type === 'PROJECT_MUTATED') {
      if (activeProjectId.value && event.projectId === activeProjectId.value) {
        fetchActiveProject(activeProjectId.value);
      }
    } else if (event.type === 'NOTIFICATION_CREATED') {
      if (event.targetUserId === authStore.currentUser?.id) {
        notifications.value.unshift(event.notification);
        uiStore.showToast(`🔔 ${event.notification.title}`, 'info');
      }
    }
  }

  return {
    projects,
    activeProjectId,
    activeProject,
    notifications,
    isLoading,
    currentMember,
    isLeader,
    unreadNotificationCount,
    fetchProjects,
    fetchActiveProject,
    setActiveProject,
    createProject,
    updateProject,
    deleteProject,
    joinProject,
    saveTask,
    deleteTask,
    moveTask,
    saveTaskComment,
    savePhase,
    deletePhase,
    updateProjectMember,
    recordInvisibleContribution,
    archiveProject,
    unarchiveProject,
    fetchNotifications,
    markNotificationRead,
    markAllNotificationsRead,
    startRealtimeSync,
    stopRealtimeSync
  };
});
