<template>
  <ModalWrapper name="modal-task-detail" maxWidth="720px">
    <template #title>
      <span
        v-if="task"
        :class="['badge', statusConfig.badgeClass]"
        style="white-space: nowrap !important; flex-shrink: 0 !important;"
      >
        {{ statusConfig.label }}
      </span>
      <span class="detail-title-text" v-if="task">{{ task.title }}</span>
    </template>

    <div v-if="task" class="task-detail-container">
      <!-- Metadata Grid -->
      <div class="task-meta-grid">
        <div class="meta-item">
          <span class="meta-label">階段分區</span>
          <span class="meta-val">{{ phaseTitle }}</span>
        </div>
        <div class="meta-item">
          <span class="meta-label">負責人員</span>
          <span class="meta-val">{{ assigneeName }}</span>
        </div>
        <div class="meta-item">
          <span class="meta-label">協同成員</span>
          <span class="meta-val">{{ collaboratorName }}</span>
        </div>
        <div class="meta-item">
          <span class="meta-label">工時狀況</span>
          <span class="meta-val">{{ task.actualHours || 0 }} / {{ task.estimatedHours || 2 }} hr</span>
        </div>
        <div class="meta-item">
          <span class="meta-label">截止日期</span>
          <span class="meta-val">{{ task.dueDate || '無期限' }}</span>
        </div>
      </div>

      <!-- Description -->
      <div class="desc-box card" v-if="task.description">
        {{ task.description }}
      </div>

      <!-- Lifecycle Action Bar -->
      <div class="lifecycle-bar card" v-if="task.status === 'backlog'">
        <div>📌 目前處於<strong>「待分派」</strong>，尚未有人員接手。</div>
        <button type="button" class="btn btn-primary btn-sm" @click="handleClaimTask">
          🙋 由我接手此任務
        </button>
      </div>

      <div class="lifecycle-bar card" v-else-if="task.status === 'todo'">
        <div>⏳ 已由 <strong>{{ assigneeName }}</strong> 接手，處於<strong>「待處理」</strong>。準備就緒即可開始！</div>
        <button
          v-if="canManage"
          type="button"
          class="btn btn-primary btn-sm"
          style="background-color: var(--color-apricot-dark);"
          @click="handleStartTask"
        >
          🚀 開始進行任務
        </button>
      </div>

      <div class="lifecycle-bar card" v-else-if="task.status === 'inprogress'">
        <div>⚡ 任務正在<strong>「進行中」</strong>。完成後請登記成果並提交給組員進行審核！</div>
        <button
          v-if="canManage"
          type="button"
          class="btn btn-secondary btn-sm"
          @click="handleSubmitReview"
        >
          📤 提交成果審核
        </button>
      </div>

      <!-- Blocker Alert Box -->
      <div class="blocker-box card" v-if="task.status === 'blocked' && task.blocker">
        <div class="blocker-title">⚠️ 卡關求助說明</div>
        <div class="blocker-reason"><strong>原因：</strong>{{ task.blocker.reason }}</div>
        <div class="blocker-help" v-if="task.blocker.needHelpWith">
          <strong>需要協助：</strong>{{ task.blocker.needHelpWith }}
        </div>
        <button
          v-if="canManage"
          type="button"
          class="btn btn-success btn-sm"
          style="margin-top: 0.5rem;"
          @click="handleResolveBlocker"
        >
          ✓ 排除障礙並恢復進行
        </button>
      </div>

      <!-- Review Action Panel -->
      <div class="review-panel card" v-if="task.status === 'review'">
        <div class="review-header">
          <strong>📋 成果雙軌審核結案</strong>
          <span class="badge badge-slate">待審核中</span>
        </div>
        <p style="font-size: 0.8rem; color: var(--text-muted); margin: 0.35rem 0 0.75rem;">
          為落實團隊分工不均防治，任務成果需經由其他成員審核核准後方可結案。
        </p>

        <div class="review-form">
          <textarea
            v-model="reviewFeedback"
            class="form-textarea"
            placeholder="請輸入審查意見或退回修改說明..."
            style="min-height: 56px; font-size: 0.825rem; margin-bottom: 0.5rem;"
          ></textarea>
          <div class="review-action-buttons">
            <button
              type="button"
              class="btn btn-outline-danger btn-sm"
              :disabled="isSubmittingReview"
              @click="handleReviewAction('rejected')"
            >
              ↩️ 審查退回修改
            </button>
            <button
              type="button"
              class="btn btn-primary btn-sm"
              style="background-color: var(--color-sage-dark);"
              :disabled="isSubmittingReview"
              @click="handleReviewAction('approved')"
            >
              ✓ 審查通過結案
            </button>
          </div>
        </div>
      </div>

      <!-- Checklist Section -->
      <div class="section-container">
        <div class="section-header">
          <span style="font-weight: 600; font-size: 0.9rem;">☑️ 驗收檢查清單 (Checklist)</span>
          <span class="badge badge-slate" v-if="checklistTotal > 0">
            {{ checklistDone }}/{{ checklistTotal }} ({{ checklistPercent }}%)
          </span>
        </div>

        <div class="checklist-items">
          <div
            v-for="(item, idx) in (task.checklist || [])"
            :key="item.id || idx"
            class="checklist-item"
          >
            <label class="checklist-label">
              <input
                type="checkbox"
                :checked="item.done"
                @change="toggleChecklistItem(item)"
              />
              <span :class="{ 'done-text': item.done }">{{ item.text }}</span>
            </label>
            <button
              type="button"
              class="btn-remove-item"
              @click="removeChecklistItem(idx)"
            >✕</button>
          </div>
        </div>

        <!-- Add checklist item -->
        <div class="add-checklist-row">
          <input
            type="text"
            v-model="newChecklistText"
            class="form-input"
            placeholder="新增檢查項目並按 Enter..."
            @keydown.enter.prevent="addChecklistItem"
          />
          <button type="button" class="btn btn-secondary btn-sm" @click="addChecklistItem">
            新增
          </button>
        </div>
      </div>

      <!-- Actual Hours Logging -->
      <div class="section-container">
        <div class="section-header">
          <span style="font-weight: 600; font-size: 0.9rem;">⏱️ 實際工時回報 (Actual Hours)</span>
          <span style="font-size: 0.8rem; color: var(--text-muted);">
            已累計：<strong>{{ task.actualHours || 0 }} hr</strong>
          </span>
        </div>
        <div class="hours-row">
          <input
            type="number"
            v-model.number="logHoursInput"
            class="form-input"
            min="0.5"
            step="0.5"
            placeholder="增加工時 (hr)"
            style="width: 140px;"
          />
          <button type="button" class="btn btn-secondary btn-sm" @click="handleAddActualHours">
            登記工時
          </button>
        </div>
      </div>

      <!-- Comments & Activity Stream -->
      <div class="section-container">
        <div class="stream-header-row">
          <span style="font-weight: 600; font-size: 0.9rem;">💬 任務討論與活動日誌</span>
          <div class="stream-tabs">
            <button
              type="button"
              :class="['stream-tab', { active: streamFilter === 'all' }]"
              @click="streamFilter = 'all'"
            >
              全部歷程
            </button>
            <button
              type="button"
              :class="['stream-tab', { active: streamFilter === 'comments' }]"
              @click="streamFilter = 'comments'"
            >
              💬 留言
            </button>
            <button
              type="button"
              :class="['stream-tab', { active: streamFilter === 'activities' }]"
              @click="streamFilter = 'activities'"
            >
              📜 日誌
            </button>
          </div>
        </div>

        <!-- Comment Input Box -->
        <div class="comment-input-box card">
          <textarea
            v-model="commentTextInput"
            class="form-textarea comment-textarea"
            placeholder="輸入留言、提問或回報進度，輸入 @ 可提及組員..."
            @keydown="handleCommentKeyDown"
          ></textarea>

          <!-- Attachment Preview Bar -->
          <div v-if="stagedAttachment" class="attachment-preview">
            <span>📎 {{ stagedAttachment.name }} ({{ formatFileSize(stagedAttachment.size) }})</span>
            <button type="button" class="btn-remove-attach" @click="stagedAttachment = null">✕</button>
          </div>

          <div class="comment-input-footer">
            <div style="display: flex; gap: 0.4rem; align-items: center;">
              <input
                type="file"
                ref="fileInputRef"
                style="display: none;"
                @change="handleFileChange"
              />
              <button
                type="button"
                class="btn btn-xs btn-subtle"
                @click="fileInputRef?.click()"
              >
                📎 附件
              </button>
            </div>

            <button
              type="button"
              class="btn btn-primary btn-sm"
              :disabled="isSubmittingComment"
              @click="handleSendComment"
            >
              <span>💬</span> 發送留言
            </button>
          </div>
        </div>

        <!-- Events List -->
        <div class="events-list">
          <div v-if="filteredEvents.length === 0" class="events-empty">
            目前尚無討論留言或活動日誌
          </div>

          <div
            v-for="evt in filteredEvents"
            :key="evt.id"
            class="event-wrapper"
          >
            <!-- Review card -->
            <div
              v-if="evt.eventCategory === 'review'"
              :class="['review-card', evt.result === 'approved' ? 'approved' : 'rejected']"
            >
              <div style="display: flex; justify-content: space-between;">
                <strong>{{ evt.result === 'approved' ? '✓ 審查通過結案' : '↩️ 審查退回修改' }}</strong>
                <span style="font-size: 0.725rem; color: var(--text-muted);">{{ formatDateTime(evt.date) }}</span>
              </div>
              <div style="margin-top: 0.25rem;">{{ evt.comment }}</div>
            </div>

            <!-- Activity item -->
            <div
              v-else-if="evt.eventCategory === 'activity'"
              class="activity-log-item"
            >
              <span class="activity-icon">📜</span>
              <div class="activity-content">
                <div>
                  <span class="activity-actor">{{ evt.actorName || '成員' }}</span>
                  <span>{{ evt.action || '更新了任務' }}</span>
                </div>
                <div v-if="evt.details" class="activity-details">{{ evt.details }}</div>
              </div>
              <span style="font-size: 0.7rem; color: var(--text-muted); white-space: nowrap;">
                {{ formatDateTime(evt.date) }}
              </span>
            </div>

            <!-- Comment Card -->
            <div
              v-else-if="evt.eventCategory === 'comment'"
              class="comment-card"
            >
              <div
                class="comment-avatar"
                :style="{ backgroundColor: evt.authorColor || '#6B8F77' }"
              >
                {{ evt.authorName?.charAt(0) || '成' }}
              </div>
              <div class="comment-body">
                <div class="comment-header">
                  <div style="display: flex; align-items: center; gap: 0.35rem;">
                    <span class="comment-author-name">{{ evt.authorName || '成員' }}</span>
                    <span
                      v-if="isMemberLeader(evt.memberId)"
                      class="badge badge-apricot"
                      style="font-size: 0.65rem; padding: 0.1rem 0.35rem;"
                    >
                      👑 組長
                    </span>
                  </div>
                  <span class="comment-time">{{ formatDateTime(evt.date) }}</span>
                </div>
                <div class="comment-text">{{ evt.text }}</div>

                <div v-if="evt.attachment" style="margin-top: 0.35rem;">
                  <a
                    :href="evt.attachment.data || '#'"
                    :download="evt.attachment.name || 'attachment'"
                    class="comment-attachment-pill"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <span>📎</span>
                    <span>{{ evt.attachment.name }}</span>
                    <span style="color: var(--text-muted);">({{ formatFileSize(evt.attachment.size) }})</span>
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <template #footer>
      <div style="display: flex; justify-content: space-between; width: 100%;">
        <button
          v-if="canManage"
          type="button"
          class="btn btn-danger btn-sm"
          @click="handleDeleteTask"
        >
          🗑️ 刪除任務
        </button>
        <button type="button" class="btn btn-secondary" @click="uiStore.closeModal()">
          關閉
        </button>
      </div>
    </template>
  </ModalWrapper>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import { useAuthStore } from '../../stores/auth';
import { useProjectStore } from '../../stores/project';
import { useUiStore } from '../../stores/ui';
import { TASK_STATUS_CONFIG, formatDateTime, type Task } from '../../types';
import ModalWrapper from './ModalWrapper.vue';

const authStore = useAuthStore();
const projectStore = useProjectStore();
const uiStore = useUiStore();

const task = computed<Task | null>(() => {
  if (uiStore.activeModal !== 'modal-task-detail' || !uiStore.modalPayload) return null;
  const targetId = (uiStore.modalPayload as Task).id;
  return projectStore.activeProject?.tasks.find(t => t.id === targetId) || (uiStore.modalPayload as Task);
});

const statusConfig = computed(() => {
  const st = task.value?.status || 'todo';
  return TASK_STATUS_CONFIG[st] || TASK_STATUS_CONFIG.todo;
});

const phaseTitle = computed(() => {
  if (!projectStore.activeProject || !task.value) return '未指定';
  return projectStore.activeProject.phases.find(p => p.id === task.value?.phaseId)?.title || '未指定';
});

const assigneeName = computed(() => {
  if (!projectStore.activeProject || !task.value) return '未指派';
  return projectStore.activeProject.members.find(m => m.id === task.value?.assigneeId)?.name || '未指派';
});

const collaboratorName = computed(() => {
  if (!projectStore.activeProject || !task.value) return '無';
  return projectStore.activeProject.members.find(m => m.id === task.value?.collaboratorId)?.name || '無';
});

const canManage = computed(() => {
  if (!task.value || !authStore.currentUser) return false;
  return projectStore.isLeader || task.value.assigneeId === authStore.currentUser.id;
});

function isMemberLeader(memberId: string): boolean {
  return projectStore.activeProject?.createdBy === memberId;
}

// --- Checklist ---
const newChecklistText = ref('');

const checklistTotal = computed(() => task.value?.checklist?.length || 0);
const checklistDone = computed(() => task.value?.checklist?.filter(c => c.done).length || 0);
const checklistPercent = computed(() => {
  if (checklistTotal.value === 0) return 0;
  return Math.round((checklistDone.value / checklistTotal.value) * 100);
});

async function toggleChecklistItem(item: any) {
  if (!task.value) return;
  item.done = !item.done;
  task.value.progress = checklistPercent.value;
  await projectStore.saveTask(task.value);
}

async function addChecklistItem() {
  const text = newChecklistText.value.trim();
  if (!text || !task.value) return;
  if (!task.value.checklist) task.value.checklist = [];
  task.value.checklist.push({
    id: 'chk_' + Math.random().toString(36).substring(2, 9),
    text,
    done: false
  });
  newChecklistText.value = '';
  task.value.progress = checklistPercent.value;
  await projectStore.saveTask(task.value);
}

async function removeChecklistItem(idx: number) {
  if (!task.value || !task.value.checklist) return;
  task.value.checklist.splice(idx, 1);
  task.value.progress = checklistPercent.value;
  await projectStore.saveTask(task.value);
}

// --- Hours ---
const logHoursInput = ref<number | ''>('');

async function handleAddActualHours() {
  const hours = Number(logHoursInput.value);
  if (!hours || hours <= 0 || !task.value) return;
  task.value.actualHours = Number((Number(task.value.actualHours || 0) + hours).toFixed(1));
  logHoursInput.value = '';
  await projectStore.saveTask(task.value);
  uiStore.showToast(`已登記投入工時 +${hours} hr！`, 'success');
}

// --- Lifecycle Actions ---
async function handleClaimTask() {
  if (!task.value) return;
  await projectStore.moveTask(task.value.id, 'todo');
}

async function handleStartTask() {
  if (!task.value) return;
  await projectStore.moveTask(task.value.id, 'inprogress');
}

async function handleSubmitReview() {
  if (!task.value) return;
  await projectStore.moveTask(task.value.id, 'review');
}

async function handleResolveBlocker() {
  if (!task.value) return;
  task.value.blocker = null;
  await projectStore.moveTask(task.value.id, 'inprogress');
}

// --- Review ---
const reviewFeedback = ref('');
const isSubmittingReview = ref(false);

async function handleReviewAction(result: 'approved' | 'rejected') {
  if (!task.value) return;
  isSubmittingReview.value = true;
  try {
    if (!task.value.reviews) task.value.reviews = [];
    task.value.reviews.push({
      id: 'rev_' + Math.random().toString(36).substring(2, 9),
      reviewerId: authStore.currentUser?.id || '',
      reviewerName: authStore.currentUser?.name || '成員',
      result,
      comment: reviewFeedback.value.trim() || (result === 'approved' ? '審核通過結案！' : '請重新檢視交付物品質。'),
      date: new Date().toISOString()
    });

    if (result === 'approved') {
      task.value.status = 'done';
      task.value.progress = 100;
      uiStore.fireConfetti();
      uiStore.showToast(`任務「${task.value.title}」審核通過，正式結案！🎉`, 'success');
    } else {
      task.value.status = 'inprogress';
      uiStore.showToast(`任務「${task.value.title}」已退回修改。`, 'warning');
    }

    reviewFeedback.value = '';
    await projectStore.saveTask(task.value);
  } finally {
    isSubmittingReview.value = false;
  }
}

// --- Comments & Activity Stream ---
const streamFilter = ref<'all' | 'comments' | 'activities'>('all');
const commentTextInput = ref('');
const stagedAttachment = ref<any>(null);
const fileInputRef = ref<HTMLInputElement | null>(null);
const isSubmittingComment = ref(false);

function handleFileChange(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (!file) return;
  if (file.size > 8 * 1024 * 1024) {
    uiStore.showToast('附件檔案請勿超過 8MB！', 'warning');
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    stagedAttachment.value = {
      name: file.name,
      size: file.size,
      type: file.type,
      data: reader.result
    };
  };
  reader.readAsDataURL(file);
}

function handleCommentKeyDown(e: KeyboardEvent) {
  // 防呆：中文輸入法選字時不發送
  if (e.isComposing || e.keyCode === 229) return;
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    handleSendComment();
  }
}

async function handleSendComment() {
  if (isSubmittingComment.value || !task.value) return;
  const text = commentTextInput.value.trim();
  const attachment = stagedAttachment.value;

  if (!text && !attachment) {
    uiStore.showToast('請輸入留言內容或上傳附件！', 'warning');
    return;
  }

  isSubmittingComment.value = true;
  commentTextInput.value = '';
  stagedAttachment.value = null;

  try {
    const res = await projectStore.saveTaskComment(task.value.id, { text, attachment });
    uiStore.showToast('留言已發布！💬', 'success');
  } catch (err: any) {
    commentTextInput.value = text;
    stagedAttachment.value = attachment;
    uiStore.showToast('發布失敗：' + err.message, 'danger');
  } finally {
    isSubmittingComment.value = false;
  }
}

const filteredEvents = computed(() => {
  if (!task.value) return [];
  const all: any[] = [];

  (task.value.comments || []).forEach(c => {
    if (!c.text?.trim() && !c.attachment) return;
    all.push({ ...c, eventCategory: 'comment' });
  });

  (task.value.activities || []).forEach(a => {
    all.push({ ...a, eventCategory: 'activity' });
  });

  (task.value.reviews || []).forEach(r => {
    all.push({ ...r, eventCategory: 'review' });
  });

  let events = all;
  if (streamFilter.value === 'comments') {
    events = all.filter(e => e.eventCategory === 'comment');
  } else if (streamFilter.value === 'activities') {
    events = all.filter(e => e.eventCategory === 'activity' || e.eventCategory === 'review');
  } else {
    // 全部歷程：過濾純為留言記錄的重複活動日誌
    events = all.filter(e => {
      if (e.eventCategory === 'activity' && (e.type === 'comment' || (e.action && (e.action.includes('留言') || e.action.includes('發表'))))) {
        return false;
      }
      return true;
    });
  }

  return events.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
});

function formatFileSize(bytes: number) {
  if (!bytes) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

async function handleDeleteTask() {
  if (!task.value) return;
  if (confirm(`確定要刪除任務「${task.value.title}」嗎？此操作無法還原。`)) {
    await projectStore.deleteTask(task.value.id);
    uiStore.closeModal();
  }
}
</script>

<style scoped>
.task-detail-container {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.detail-title-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.task-meta-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
  gap: 0.65rem;
  background: var(--bg-subtle);
  padding: 0.75rem 1rem;
  border-radius: var(--radius-md);
}

.meta-item {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
}

.meta-label {
  font-size: 0.725rem;
  color: var(--text-muted);
}

.meta-val {
  font-size: 0.825rem;
  font-weight: 600;
  color: var(--text-main);
}

.desc-box {
  padding: 0.75rem 1rem;
  font-size: 0.85rem;
  color: var(--text-secondary);
  line-height: 1.5;
  background: var(--bg-surface);
}

.lifecycle-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.75rem 1rem;
  background: var(--color-slate-light);
  border: 1px solid rgba(104, 126, 150, 0.2);
  border-radius: var(--radius-md);
  font-size: 0.85rem;
  gap: 0.75rem;
}

.blocker-box {
  background: var(--color-rose-light);
  border-left: 4px solid var(--color-rose);
  padding: 0.85rem 1rem;
  font-size: 0.85rem;
}

.blocker-title {
  font-weight: 600;
  color: var(--color-rose-dark);
  margin-bottom: 0.35rem;
}

.review-panel {
  padding: 1rem;
  background: var(--bg-subtle);
  border: 1px solid var(--border-medium);
}

.review-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.review-action-buttons {
  display: flex;
  justify-content: flex-end;
  gap: 0.6rem;
}

.section-container {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.checklist-items {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}

.checklist-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.4rem 0.65rem;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-sm);
}

.checklist-label {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  cursor: pointer;
  font-size: 0.85rem;
}

.done-text {
  text-decoration: line-through;
  color: var(--text-muted);
}

.btn-remove-item {
  background: none;
  border: none;
  color: var(--text-muted);
  cursor: pointer;
  font-size: 0.8rem;
}

.add-checklist-row {
  display: flex;
  gap: 0.5rem;
  margin-top: 0.25rem;
}

.hours-row {
  display: flex;
  gap: 0.5rem;
  align-items: center;
}

.stream-header-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.stream-tabs {
  display: flex;
  gap: 0.25rem;
  background: var(--bg-subtle);
  padding: 0.15rem;
  border-radius: var(--radius-md);
}

.stream-tab {
  background: none;
  border: none;
  padding: 0.25rem 0.6rem;
  font-size: 0.75rem;
  border-radius: var(--radius-sm);
  color: var(--text-secondary);
  cursor: pointer;
}

.stream-tab.active {
  background: var(--bg-surface);
  color: var(--text-main);
  font-weight: 600;
  box-shadow: var(--shadow-xs);
}

.comment-input-box {
  padding: 0.75rem 0.85rem;
  background: var(--bg-surface);
  border: 1px solid var(--border-medium);
}

.comment-textarea {
  min-height: 52px;
  font-size: 0.85rem;
  border: none;
  background: transparent;
  padding: 0;
  box-shadow: none;
  resize: vertical;
}

.comment-input-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 0.5rem;
  padding-top: 0.4rem;
  border-top: 1px solid var(--border-subtle);
}

.attachment-preview {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.35rem 0.6rem;
  background: var(--bg-subtle);
  border: 1px dashed var(--color-slate);
  border-radius: var(--radius-sm);
  font-size: 0.8rem;
  margin-top: 0.4rem;
}

.btn-remove-attach {
  background: none;
  border: none;
  color: var(--color-rose-dark);
  cursor: pointer;
  font-weight: bold;
}

.events-list {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
  max-height: 320px;
  overflow-y: auto;
  margin-top: 0.4rem;
}

.events-empty {
  text-align: center;
  padding: 1.5rem;
  color: var(--text-muted);
  font-size: 0.825rem;
}

.review-card {
  padding: 0.6rem 0.85rem;
  border-radius: var(--radius-sm);
  font-size: 0.825rem;
}

.review-card.approved {
  background: var(--color-sage-light);
  border-left: 3px solid var(--color-sage);
}

.review-card.rejected {
  background: var(--color-rose-light);
  border-left: 3px solid var(--color-rose);
}

.activity-log-item {
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
  padding: 0.5rem 0.75rem;
  background: var(--bg-subtle);
  border-radius: var(--radius-sm);
  font-size: 0.8rem;
}

.activity-actor {
  font-weight: 600;
  margin-right: 0.35rem;
}

.activity-details {
  font-size: 0.75rem;
  color: var(--text-muted);
  margin-top: 0.15rem;
}

.comment-card {
  display: flex;
  gap: 0.65rem;
  padding: 0.65rem 0.85rem;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
}

.comment-avatar {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  color: white;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.75rem;
  font-weight: 600;
  flex-shrink: 0;
}

.comment-body {
  flex: 1;
  min-width: 0;
}

.comment-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.25rem;
}

.comment-author-name {
  font-size: 0.825rem;
  font-weight: 600;
}

.comment-time {
  font-size: 0.7rem;
  color: var(--text-muted);
}

.comment-text {
  font-size: 0.85rem;
  line-height: 1.45;
  color: var(--text-main);
  word-break: break-word;
}

.comment-attachment-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.25rem 0.5rem;
  background: var(--bg-subtle);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-sm);
  font-size: 0.75rem;
  text-decoration: none;
  color: var(--text-main);
}
</style>
