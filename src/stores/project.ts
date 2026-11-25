import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { api, type GeneratedTask, type GeneratedPhase } from '../api';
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
  let reconnectTimer: any = null;
  let reconnectAttempts = 0;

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

  async function fetchProjects(forceRefresh = false) {
    // 優先查看快取
    if (!forceRefresh) {
      const cached = api.getCachedData<{ success: boolean; projects: Project[] }>('/api/projects');
      if (cached && cached.success && cached.projects) {
        projects.value = cached.projects;
        if (projects.value.length > 0 && !activeProjectId.value) {
          setActiveProject(projects.value[0].id);
        }
      }
      if (projects.value.length > 0) {
        if (activeProjectId.value && !activeProject.value) {
          await fetchActiveProject(activeProjectId.value);
        }
        // 背景靜默更新 (SWR)
        api.getProjects().then(res => {
          if (res && res.success) {
            projects.value = res.projects;
          }
        }).catch(() => {});
        return;
      }
    }

    isLoading.value = projects.value.length === 0;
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

  async function fetchActiveProject(projectId: string, isSilent = false) {
    if (!projectId) return;

    // SWR 機制：若記憶體中有快取資料，先立即回填，避免切換頁面時呈現空白卡頓
    const cached = api.getCachedData<{ success: boolean; project: Project }>(`/api/projects/${projectId}`);
    if (cached && cached.success && cached.project) {
      if (activeProjectId.value === cached.project.id || !activeProjectId.value) {
        activeProject.value = cached.project;
        activeProjectId.value = cached.project.id;
      }
    }

    try {
      const res = await api.getProject(projectId);
      if (res && res.success && res.project) {
        // 確保返回的專案與當前選取的 ID 相符，防止競態條件覆蓋
        if (activeProjectId.value === res.project.id || !activeProjectId.value) {
          activeProject.value = res.project;
          activeProjectId.value = res.project.id;
          localStorage.setItem('teamflow_active_project_id', res.project.id);
          autoCorrectTasks();
          syncProjectSummary(res.project.id);
        }
      }
    } catch (err: any) {
      if (err.name !== 'AbortError' && !isSilent) {
        uiStore.showToast('載入專案失敗：' + err.message, 'danger');
      }
    }
  }

  function setActiveProject(projectId: string) {
    if (activeProjectId.value !== projectId) {
      activeProjectId.value = projectId;
      localStorage.setItem('teamflow_active_project_id', projectId);

      // 若快取中已有目標專案，直接毫秒級切換；若無快取才暫時將 activeProject 置為 null 以便呈現 skeleton
      const cached = api.getCachedData<{ success: boolean; project: Project }>(`/api/projects/${projectId}`);
      if (cached && cached.success && cached.project) {
        activeProject.value = cached.project;
      } else {
        activeProject.value = null;
      }
    }
    fetchActiveProject(projectId);
  }

  function resetAll() {
    stopRealtimeSync();
    projects.value = [];
    activeProject.value = null;
    activeProjectId.value = null;
    notifications.value = [];
    isLoading.value = false;
    localStorage.removeItem('teamflow_active_project_id');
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

  function syncProjectSummary(projectId?: string) {
    const targetId = projectId || activeProjectId.value;
    if (!targetId) return;
    const projIdx = projects.value.findIndex(p => p.id === targetId);
    if (projIdx < 0) return;

    if (activeProject.value && activeProject.value.id === targetId) {
      const tasks = activeProject.value.tasks || [];
      const doneCount = tasks.filter(t => t.status === 'done').length;
      projects.value[projIdx].tasks = tasks;
      projects.value[projIdx].taskCount = tasks.length;
      projects.value[projIdx].progress = tasks.length > 0 ? Math.round((doneCount / tasks.length) * 100) : 0;
    }
  }

  // --- Task Operations (支援樂觀更新與失敗回滾) ---
  async function saveTask(taskData: Partial<Task> & { id?: string }) {
    if (!activeProject.value) return;
    let savedTask: Task | undefined;

    if (taskData.id) {
      const idx = activeProject.value.tasks.findIndex(t => t.id === taskData.id);
      const originalTask = idx >= 0 ? { ...activeProject.value.tasks[idx] } : null;

      // 樂觀更新：先更新記憶體畫面
      if (idx >= 0) {
        activeProject.value.tasks[idx] = { ...activeProject.value.tasks[idx], ...taskData } as Task;
        syncProjectSummary();
      }

      try {
        const res = await api.updateTask(taskData.id, taskData);
        if (res && res.success && res.task) {
          if (idx >= 0) {
            activeProject.value.tasks[idx] = res.task;
          }
          savedTask = res.task;
        }
      } catch (err: any) {
        // 失敗回滾
        if (originalTask && idx >= 0) {
          activeProject.value.tasks[idx] = originalTask;
          syncProjectSummary();
        }
        uiStore.showToast('更新任務失敗：' + err.message, 'danger');
        throw err;
      }
    } else {
      const res = await api.createTask(activeProject.value.id, taskData);
      if (res && res.success && res.task) {
        activeProject.value.tasks.push(res.task);
        savedTask = res.task;
      }
    }
    syncProjectSummary();
    return savedTask;
  }

  async function deleteTask(taskId: string) {
    if (!activeProject.value) return;
    const res = await api.deleteTask(taskId);
    if (res && res.success) {
      activeProject.value.tasks = activeProject.value.tasks.filter(t => t.id !== taskId);
      syncProjectSummary();
      uiStore.showToast('任務已成功刪除！', 'info');
    }
  }

  async function moveTask(taskId: string, targetStatus: Task['status']) {
    if (!activeProject.value) return false;
    const task = activeProject.value.tasks.find(t => t.id === taskId);
    if (!task) return false;

    if (task.status === targetStatus) return true;

    const currentUserId = authStore.currentUser?.id;
    const isRequireReview = activeProject.value.requireReview !== false;

    // --- 權限檢查：一般組員不可拖曳已被其他組員接手的任務 ---
    if (!isLeader.value && task.assigneeId && task.assigneeId !== currentUserId) {
      uiStore.showToast('⚠️ 權限限制：此任務已由其他組員接手，僅該主責成員或專案組長可變更進度！', 'warning');
      return false;
    }

    const sourceStatus = task.status;

    // --- 來源 1: 待分派 (backlog) ---
    if (sourceStatus === 'backlog') {
      if (targetStatus === 'todo') {
        // 規則 3: 拖到待處理表示自己接手此委託
        task.assigneeId = currentUserId || null;
        task.status = 'todo';
        await saveTask(task);
        uiStore.showToast(`您已成功接手任務「${task.title}」，已排入「待處理」清單！`, 'success');
        return true;
      }
      if (targetStatus === 'inprogress') {
        // 規則 4: 拖到進行中表示自己接手此委託並馬上進行
        task.assigneeId = currentUserId || null;
        task.status = 'inprogress';
        await saveTask(task);
        uiStore.showToast(`您已成功接手任務「${task.title}」並立即開始進行！`, 'success');
        return true;
      }
      if (targetStatus === 'review' || targetStatus === 'done') {
        // 規則 5: 不可以將待分派任務拖到待審核或是已完成
        uiStore.showToast(
          `⚠️ 規則限制：尚未指派的任務無法直接跳過執行階段移至「${targetStatus === 'review' ? '待審核' : '已完成'}」，請先接手並開始進行！`,
          'warning'
        );
        return false;
      }
      if (targetStatus === 'blocked') {
        uiStore.showToast('⚠️ 規則限制：尚未有人接手的任務無法設定為卡關，請先接手任務後再回報障礙。', 'warning');
        return false;
      }
    }

    // --- 來源 2: 待處理 (todo) ---
    if (sourceStatus === 'todo') {
      if (targetStatus === 'backlog') {
        // 規則 6: 將待處理任務拖到待分派表示自己放棄接手該任務
        task.assigneeId = null;
        task.status = 'backlog';
        await saveTask(task);
        uiStore.showToast(`您已放棄接手任務「${task.title}」，已釋回「待分派」池供其他組員領取。`, 'info');
        return true;
      }
      if (targetStatus === 'inprogress') {
        // 規則 7: 將待處理任務拖到進行中表示自己要進行該任務
        if (!task.assigneeId && currentUserId) {
          task.assigneeId = currentUserId;
        }
        task.status = 'inprogress';
        await saveTask(task);
        uiStore.showToast(`任務「${task.title}」已開始進行！`, 'success');
        return true;
      }
      if (targetStatus === 'review' || targetStatus === 'done') {
        // 規則 8: 不可以將待處理任務拖到待審核或是已完成
        uiStore.showToast(
          `⚠️ 規則限制：待處理任務尚未進行，無法直接提交審核或結案，請先切換至「進行中」完成成果！`,
          'warning'
        );
        return false;
      }
      if (targetStatus === 'blocked') {
        uiStore.openModal('modal-blocker-prompt', task);
        return true;
      }
    }

    // --- 來源 3: 進行中 (inprogress) ---
    if (sourceStatus === 'inprogress') {
      if (targetStatus === 'todo') {
        // 規則 9: 將進行中任務拖曳到待處理表示暫時不進行該任務 (保留接手人)
        task.status = 'todo';
        await saveTask(task);
        uiStore.showToast(`任務「${task.title}」已暫時擱置，移回「待處理」清單。`, 'info');
        return true;
      }
      if (targetStatus === 'backlog') {
        // 規則 10: 將進行中任務拖曳到待分派中表示不進行該任務且放棄接手該任務
        task.assigneeId = null;
        task.status = 'backlog';
        await saveTask(task);
        uiStore.showToast(`您已取消接手任務「${task.title}」，已釋回「待分派」供其他成員領取。`, 'info');
        return true;
      }
      if (targetStatus === 'review') {
        // 驗收條件檢查防呆：若有驗收要件未完成，提示確認
        const unfinishedChecklist = (task.checklist || []).filter(c => !c.done);
        if (unfinishedChecklist.length > 0) {
          const proceed = confirm(`任務「${task.title}」尚有 ${unfinishedChecklist.length} 項驗收條件未勾選完成，請問是否確定仍要提審？`);
          if (!proceed) return false;
        }

        // 規則 11: 進行中拖曳到待審核表示提交結果，由協作者、組長或其他成員進行成果審核
        task.status = 'review';
        await saveTask(task);
        uiStore.showToast(`任務「${task.title}」已提交審核！等待其他組員或組長進行成果審查。`, 'success');
        return true;
      }
      if (targetStatus === 'done') {
        // 未提及情境：進行中直接拖至已完成
        if (isRequireReview) {
          uiStore.showToast('⚠️ 規則限制：此專案已啟用同儕審核機制，進行中任務必須先拖至「待審核」由其他組員確認成果，無法直接結案！', 'warning');
          return false;
        } else {
          const unfinishedChecklist = (task.checklist || []).filter(c => !c.done);
          if (unfinishedChecklist.length > 0) {
            const proceed = confirm(`任務「${task.title}」尚有 ${unfinishedChecklist.length} 項驗收條件未勾選完成，請問是否確定直接結案？`);
            if (!proceed) return false;
          }
          task.status = 'done';
          task.progress = 100;
          uiStore.fireConfetti();
          await saveTask(task);
          uiStore.showToast(`任務「${task.title}」已正式結案！🎉`, 'success');
          return true;
        }
      }
      if (targetStatus === 'blocked') {
        uiStore.openModal('modal-blocker-prompt', task);
        return true;
      }
    }

    // --- 來源 4: 待審核 (review) ---
    if (sourceStatus === 'review') {
      if (targetStatus === 'inprogress') {
        // 撤回審核或退回修改
        task.status = 'inprogress';
        await saveTask(task);
        uiStore.showToast(`任務「${task.title}」已返回進行中狀態。`, 'info');
        return true;
      }
      if (targetStatus === 'done') {
        // 規則 11: 經過所有其他成員審核通過後自動移至已完成
        // 主責人不可自行拖入已完成結案（防自審自批）
        if (task.assigneeId === currentUserId) {
          uiStore.showToast('⚠️ 規則限制：負責人不可自行批准自己的任務！須由其他組員於審核抽屜中審核通過。', 'warning');
          return false;
        }
        // 若為其他成員或組長，開啟審核抽屜引導審核
        uiStore.openModal('modal-task-detail', task);
        uiStore.showToast('請於右側審核面板輸入審核意見並確認核准。', 'info');
        return false;
      }
      if (targetStatus === 'backlog' || targetStatus === 'todo') {
        uiStore.showToast('⚠️ 規則限制：待審核任務須先退回或撤回至「進行中」方可重新調整。', 'warning');
        return false;
      }
    }

    // --- 來源 5: 暫停/需協助 (blocked) ---
    if (sourceStatus === 'blocked') {
      if (targetStatus === 'inprogress') {
        // 障礙排除，恢復進行
        task.blocker = null as any;
        task.status = 'inprogress';
        await saveTask(task);
        uiStore.showToast(`太棒了！任務「${task.title}」阻礙已排除，已恢復進行！`, 'success');
        return true;
      }
      if (targetStatus === 'todo') {
        task.blocker = null as any;
        task.status = 'todo';
        await saveTask(task);
        uiStore.showToast(`任務「${task.title}」已移回待處理。`, 'info');
        return true;
      }
      if (targetStatus === 'backlog') {
        task.blocker = null as any;
        task.assigneeId = null;
        task.status = 'backlog';
        await saveTask(task);
        uiStore.showToast(`您已放棄接手卡關任務「${task.title}」，已釋回待分派。`, 'info');
        return true;
      }
      if (targetStatus === 'review' || targetStatus === 'done') {
        uiStore.showToast('⚠️ 規則限制：暫停中的任務需先排除問題並回到「進行中」完成成果後方可提審或結案！', 'warning');
        return false;
      }
    }

    // --- 來源 6: 已完成 (done) ---
    if (sourceStatus === 'done') {
      if (!isLeader.value && task.assigneeId !== currentUserId) {
        uiStore.showToast('⚠️ 權限限制：僅專案組長或原主責人可重啟已結案任務！', 'warning');
        return false;
      }
      if (targetStatus === 'review') {
        uiStore.showToast('⚠️ 規則限制：已完成之任務不可直接移回「待審核」，若需修改請先移至進行中或待處理！', 'warning');
        return false;
      }
      // 重置審核狀態
      task.reviews = [];
      if (targetStatus === 'inprogress') {
        task.status = 'inprogress';
        task.progress = 80;
        await saveTask(task);
        uiStore.showToast(`任務「${task.title}」已重啟進行！`, 'info');
        return true;
      }
      if (targetStatus === 'backlog') {
        if (!isLeader.value) {
          uiStore.showToast('⚠️ 權限限制：僅專案組長有權將已結案任務打回原型重新派工！', 'warning');
          return false;
        }
        task.assigneeId = null;
        task.status = 'backlog';
        task.progress = 0;
        await saveTask(task);
        uiStore.showToast(`任務「${task.title}」已重設並釋回待分派池。`, 'info');
        return true;
      }
      if (targetStatus === 'todo') {
        task.status = 'todo';
        task.progress = 50;
        await saveTask(task);
        uiStore.showToast(`任務「${task.title}」已重啟並排入待處理。`, 'info');
        return true;
      }
    }

    task.status = targetStatus;
    if (targetStatus === 'done') {
      task.progress = 100;
      uiStore.fireConfetti();
    }

    await saveTask(task);
    uiStore.showToast(`任務「${task.title}」已移至 ${targetStatus}`, 'success');
    return true;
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

  async function deleteTaskComment(taskId: string, commentId: string) {
    if (!activeProject.value) return;
    const res = await api.deleteTaskComment(taskId, commentId);
    if (res && res.success) {
      const task = activeProject.value.tasks.find(t => t.id === taskId);
      if (task && task.comments) {
        task.comments = task.comments.filter(c => c.id !== commentId);
      }
      uiStore.showToast('留言已成功刪除！', 'info');
      return true;
    }
  }

  // --- Task Reviews ---
  async function approveTaskReview(taskId: string, feedback: string = '審核通過結案！') {
    if (!activeProject.value) return;
    const task = activeProject.value.tasks.find(t => t.id === taskId);
    if (!task) return;

    const currentUserId = authStore.currentUser?.id;
    if (task.assigneeId === currentUserId) {
      uiStore.showToast('⚠️ 權限限制：您是本任務的負責人，依分工規範不可自審自批！', 'warning');
      return false;
    }

    if (!task.reviews) task.reviews = [];
    const existingRev = task.reviews.find(r => r.reviewerId === currentUserId);
    if (existingRev) {
      existingRev.result = 'approved';
      existingRev.comment = feedback;
      existingRev.date = new Date().toISOString();
    } else {
      task.reviews.push({
        id: 'rev_' + Math.random().toString(36).substring(2, 9),
        reviewerId: currentUserId || '',
        reviewerName: authStore.currentUser?.name || '成員',
        result: 'approved',
        comment: feedback,
        date: new Date().toISOString()
      });
    }

    const currentMembers = activeProject.value.members || [];
    const otherMembers = currentMembers.filter(m => m.id !== task.assigneeId);
    const approvedReviewerIds = new Set(
      task.reviews.filter(r => r.result === 'approved').map(r => r.reviewerId)
    );

    const isAllApproved = otherMembers.length === 0 || otherMembers.every(m => approvedReviewerIds.has(m.id));

    if (isAllApproved) {
      task.status = 'done';
      task.progress = 100;
      uiStore.fireConfetti();
      uiStore.showToast(`🎉 全員審核一致通過！任務「${task.title}」正式結案！`, 'success');
    } else {
      const approvedCount = otherMembers.filter(m => approvedReviewerIds.has(m.id)).length;
      uiStore.showToast(
        `已記錄您的核准！目前審核進度：${approvedCount}/${otherMembers.length} 人通過，待全員審核完成後系統將自動結案。`,
        'info'
      );
    }

    await saveTask(task);
    return true;
  }

  async function rejectTaskReview(taskId: string, feedback: string = '請重新檢視交付物品質。') {
    if (!activeProject.value) return;
    const task = activeProject.value.tasks.find(t => t.id === taskId);
    if (!task) return;

    const currentUserId = authStore.currentUser?.id;
    if (task.assigneeId === currentUserId) {
      uiStore.showToast('⚠️ 權限限制：您是本任務的負責人，不可操作退回審核！', 'warning');
      return false;
    }

    if (!task.reviews) task.reviews = [];
    task.reviews.push({
      id: 'rev_' + Math.random().toString(36).substring(2, 9),
      reviewerId: currentUserId || '',
      reviewerName: authStore.currentUser?.name || '成員',
      result: 'rejected',
      comment: feedback,
      date: new Date().toISOString()
    });

    task.status = 'inprogress';
    uiStore.showToast(`任務「${task.title}」已退回修改。`, 'warning');
    await saveTask(task);
    return true;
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

  async function addGeneratedTasks(projectId: string, tasks: GeneratedTask[]) {
    const result = await api.createGeneratedTasks(projectId, tasks);
    const project = activeProject.value;
    if (project?.id === projectId) {
      const currentIds = new Set(project.tasks.map(task => task.id));
      project.tasks.push(...result.tasks.filter(task => !currentIds.has(task.id)));
      syncProjectSummary();
    }
  }

  async function addGeneratedPhases(projectId: string, phases: GeneratedPhase[]) {
    const result = await api.createGeneratedPhases(projectId, phases);
    const project = activeProject.value;
    if (project?.id === projectId) {
      const currentIds = new Set(project.phases.map(phase => phase.id));
      project.phases.push(...result.phases.filter(phase => !currentIds.has(phase.id)));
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
  async function startRealtimeSync() {
    // 頁面處於隱藏狀態 (使用者切換分頁/最小化) 或未登入時，暫停啟動連線，避免無人操作時背景打爆後端
    if (typeof document !== 'undefined' && document.hidden) {
      return;
    }
    if (!authStore.isLoggedIn) {
      return;
    }

    if (eventSource && eventSource.readyState !== EventSource.CLOSED) {
      return; // 全域單例保護：已存在運行中連線則不重複建立
    }
    stopRealtimeSync();
    if (typeof EventSource === 'undefined') return;

    try {
      // 透過授權 Header 交換短效一次性 Ticket，降低 Session Token 暴露於 Query 參數之風險
      const ticket = await api.getSyncTicket();
      const query = ticket
        ? `?ticket=${encodeURIComponent(ticket)}`
        : (authStore.token ? `?token=${encodeURIComponent(authStore.token)}` : '');

      eventSource = new EventSource(`/api/sync/events${query}`);
      eventSource.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          // 收到後端正常連線或循環訊息，重置退避嘗試計數
          if (payload && (payload.type === 'CONNECTED' || payload.type === 'CYCLE')) {
            reconnectAttempts = 0;
          }
          if (payload && payload.type === 'CYCLE') {
            // 後端安全結束連線以避免 Vercel 15s 逾時，主動以新 Ticket 平滑重新連線
            if (eventSource) {
              eventSource.close();
              eventSource = null;
            }
            if (typeof document !== 'undefined' && !document.hidden && authStore.isLoggedIn) {
              setTimeout(() => {
                if (!eventSource) startRealtimeSync();
              }, 1000);
            }
            return;
          }
          handleSyncEvent(payload);
        } catch {}
      };

      eventSource.onerror = (_err) => {
        // 連線異常或後端斷開時，進行乾淨清理與退避重連
        if (eventSource) {
          eventSource.close();
          eventSource = null;
        }

        // 若頁面已隱藏或已登出，不再排程重連
        if (typeof document !== 'undefined' && document.hidden) return;
        if (!authStore.isLoggedIn) return;

        // 指數退避重連機制 (3s -> 6s -> 12s -> 24s -> 最大 30s)
        reconnectAttempts++;
        const backoffDelay = Math.min(3000 * Math.pow(1.8, Math.min(reconnectAttempts - 1, 4)), 30000);

        if (reconnectTimer) clearTimeout(reconnectTimer);
        reconnectTimer = setTimeout(() => {
          reconnectTimer = null;
          if (!eventSource && authStore.isLoggedIn && (typeof document === 'undefined' || !document.hidden)) {
            startRealtimeSync();
          }
        }, backoffDelay);
      };
    } catch {}

    // Polling fallback / background health sync (智慧頻率控制：放寬至 20 秒，僅在頁面可見時定期檢查未讀通知或備援同步)
    pollingTimer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) {
        return; // 背景閒置時不執行輪詢
      }
      if (activeProjectId.value) {
        if (eventSource && eventSource.readyState === EventSource.OPEN) {
          // SSE 運作正常時由即時推播事件更新，僅定期檢查未讀通知
          fetchNotifications();
        } else {
          // SSE 未就緒或斷線時才執行備援輪詢
          fetchActiveProject(activeProjectId.value, true);
          fetchNotifications();
        }
      }
    }, 20000);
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
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  }

  function handleSyncEvent(event: any) {
    if (!event || !event.type) return;

    if (event.type === 'TASK_MUTATED' || event.type === 'PROJECT_MUTATED') {
      // 若該操作為當前使用者自身觸發（已在前端樂觀更新），則不重複全量請求
      if (event.updatedBy && authStore.currentUser && event.updatedBy === authStore.currentUser.id) {
        return;
      }
      if (activeProjectId.value && event.projectId === activeProjectId.value) {
        fetchActiveProject(activeProjectId.value, true);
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
    deleteTaskComment,
    approveTaskReview,
    rejectTaskReview,
    savePhase,
    addGeneratedTasks,
    addGeneratedPhases,
    deletePhase,
    updateProjectMember,
    recordInvisibleContribution,
    archiveProject,
    unarchiveProject,
    fetchNotifications,
    markNotificationRead,
    markAllNotificationsRead,
    startRealtimeSync,
    stopRealtimeSync,
    resetAll
  };
});
