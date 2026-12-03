<template>
  <div class="view-container">
    <WorkspaceHeader />

    <div v-if="projectStore.activeProject" class="my-tasks-container">
<<<<<<< Updated upstream
      <!-- 3 Buckets Layout: 待我處理、待他人審核、需要我審核 -->
      <div class="my-tasks-columns">
        <!-- Bucket 1: 待我處理 (Todo, InProgress, Blocked) -->
        <div class="my-tasks-bucket card">
          <div class="bucket-header">
            <div style="display: flex; align-items: center; gap: 0.4rem;">
              <span>🚀</span>
              <h3 style="font-size: 0.95rem; font-weight: 600; margin: 0;">待我處理</h3>
            </div>
            <span class="badge badge-apricot">{{ myActiveTasks.length }}</span>
          </div>

          <div v-if="myActiveTasks.length === 0" class="bucket-empty">
            目前無待處理的任務
          </div>

          <div v-else class="bucket-cards">
            <div
              v-for="task in myActiveTasks"
              :key="task.id"
              class="task-card-mini card"
              @click="uiStore.openModal('modal-task-detail', task)"
            >
              <div style="display: flex; justify-content: space-between; margin-bottom: 0.25rem;">
                <span :class="['badge', getStatusBadge(task.status).badgeClass]" style="font-size: 0.65rem;">
                  {{ getStatusBadge(task.status).label }}
                </span>
                <span style="font-size: 0.725rem; color: var(--text-muted);">⏱️ {{ task.estimatedHours }} hr</span>
              </div>
              <strong style="font-size: 0.85rem; color: var(--text-main);">{{ task.title }}</strong>
            </div>
          </div>
        </div>

        <!-- Bucket 2: 待他人審核 (My Review Tasks) -->
        <div class="my-tasks-bucket card">
          <div class="bucket-header">
            <div style="display: flex; align-items: center; gap: 0.4rem;">
              <span>⏳</span>
              <h3 style="font-size: 0.95rem; font-weight: 600; margin: 0;">待他人審核</h3>
            </div>
            <span class="badge badge-lavender">{{ mySubmittedReviews.length }}</span>
          </div>

          <div v-if="mySubmittedReviews.length === 0" class="bucket-empty">
            目前無等待審核的任務
          </div>

          <div v-else class="bucket-cards">
            <div
              v-for="task in mySubmittedReviews"
              :key="task.id"
              class="task-card-mini card"
              @click="uiStore.openModal('modal-task-detail', task)"
            >
              <div style="display: flex; justify-content: space-between; margin-bottom: 0.25rem;">
                <span class="badge badge-slate" style="font-size: 0.65rem;">待審核中</span>
                <span style="font-size: 0.725rem; color: var(--text-muted);">等待組員審查</span>
              </div>
              <strong style="font-size: 0.85rem; color: var(--text-main);">{{ task.title }}</strong>
            </div>
          </div>
        </div>

        <!-- Bucket 3: 需要我審核 (Others' Review Tasks) -->
        <div class="my-tasks-bucket card">
          <div class="bucket-header">
            <div style="display: flex; align-items: center; gap: 0.4rem;">
              <span>🔍</span>
              <h3 style="font-size: 0.95rem; font-weight: 600; margin: 0;">需要我審核</h3>
            </div>
            <span class="badge badge-sage">{{ othersPendingReviews.length }}</span>
          </div>

          <div v-if="othersPendingReviews.length === 0" class="bucket-empty">
            目前無需要您審核的任務
          </div>

          <div v-else class="bucket-cards">
            <div
              v-for="task in othersPendingReviews"
              :key="task.id"
              class="task-card-mini card"
              style="border-left: 3px solid var(--color-sage);"
              @click="uiStore.openModal('modal-task-detail', task)"
            >
              <div style="display: flex; justify-content: space-between; margin-bottom: 0.25rem;">
                <span class="badge badge-sage" style="font-size: 0.65rem;">待您審查</span>
                <span style="font-size: 0.725rem; color: var(--text-muted);">
                  主責人：{{ getAssigneeName(task.assigneeId) }}
                </span>
              </div>
              <strong style="font-size: 0.85rem; color: var(--text-main);">{{ task.title }}</strong>
            </div>
          </div>
        </div>
      </div>
=======
      <section v-for="group in personalGroups" :key="group.title" class="card personal-task-section">
        <h2>{{ group.title }} ({{ group.tasks.length }})</h2>
        <p v-if="!group.tasks.length" class="personal-task-empty">{{ group.empty }}</p>
        <ul v-else>
          <li v-for="task in group.tasks" :key="task.id">
            <button type="button" class="personal-task-row" @click="uiStore.openModal('modal-task-detail', task)">
              <span class="mono-metadata personal-task-code">{{ taskLabel(task.id) }}</span>
              <span>{{ task.title }}</span>
              <span class="mono-metadata personal-task-timing">{{ task.estimatedHours }} hr<template v-if="task.dueDate"> · {{ task.dueDate.slice(5).replace('-', '/') }}</template></span>
            </button>
          </li>
        </ul>
      </section>
>>>>>>> Stashed changes

      <ConversationGradePanel
        class="my-tasks-conversation-panel"
        :key="projectStore.activeProject.id"
        :project="projectStore.activeProject"
      />

      <!-- 幕後付出登記與歷史紀錄面板 (需求 8) -->
      <div class="invisible-contrib-section card" style="margin-top: 1.5rem;">
        <div class="section-header" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem; border-bottom: 1px solid var(--border-subtle); padding-bottom: 0.75rem;">
          <div style="display: flex; align-items: center; gap: 0.5rem;">
            <span style="font-size: 1.25rem;">✨</span>
            <h3 style="font-size: 1.05rem; font-weight: 600; margin: 0;">幕後隱形投入紀錄（幕後付出登記）</h3>
          </div>
          <span class="badge badge-sage">我的累計幕後工時：{{ myTotalInvisibleHours }} hr</span>
        </div>

        <!-- 登記表單 -->
        <form @submit.prevent="handleRecordContribution" class="contrib-form" style="background: var(--bg-subtle); padding: 1rem; border-radius: var(--radius-md); margin-bottom: 1.25rem;">
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 0.85rem; margin-bottom: 0.85rem;">
            <div class="form-group">
              <label class="form-label" style="font-size: 0.8rem;">投入類別 *</label>
              <select v-model="contribForm.category" class="form-select" required>
                <option value="協同支援">🤝 協同支援組員</option>
                <option value="Code Review">👀 審查他人成果 (Code Review)</option>
                <option value="疑難排解">🛠️ 技術疑難除錯</option>
                <option value="跨組員諮詢">💬 跨領域諮詢討論</option>
                <option value="資料蒐集">📚 前置資料調研</option>
                <option value="會議紀錄">📝 會議統整與文件</option>
                <option value="架構設計">📐 系統雛型架構</option>
              </select>
            </div>

            <div class="form-group">
              <label class="form-label" style="font-size: 0.8rem;">投入時數 (小時) *</label>
              <input
                type="number"
                step="0.5"
                min="0.5"
                max="40"
                v-model.number="contribForm.hours"
                class="form-input"
                required
              />
            </div>

            <div class="form-group">
              <label class="form-label" style="font-size: 0.8rem;">關聯專案任務 (選填)</label>
              <select v-model="contribForm.taskId" class="form-select">
                <option value="">-- 不指定特定任務 --</option>
                <option
                  v-for="task in formattedProjectTasks"
                  :key="task.id"
                  :value="task.id"
                >
                  {{ task.displayTitle }}
                </option>
              </select>
            </div>

            <div class="form-group">
              <label class="form-label" style="font-size: 0.8rem;">登記日期 *</label>
              <input
                type="date"
                v-model="contribForm.date"
                class="form-input"
                required
              />
            </div>
          </div>

          <div class="form-group" style="margin-bottom: 0.85rem;">
            <label class="form-label" style="font-size: 0.8rem;">具體投入事項與貢獻說明 *</label>
            <input
              type="text"
              v-model="contribForm.description"
              class="form-input"
              placeholder="簡要描述您幕後協助的內容，例如：協助組員排查 API 跨域問題、撰寫測試案例..."
              required
            />
          </div>

          <div style="display: flex; justify-content: flex-end;">
            <button type="submit" class="btn btn-primary btn-sm" :disabled="isSubmittingContrib">
              <span>➕</span> 登錄幕後付出
            </button>
          </div>
        </form>

        <!-- 我的幕後付出歷史紀錄 -->
        <div class="my-contrib-history">
          <h4 style="font-size: 0.9rem; font-weight: 600; margin-bottom: 0.65rem; color: var(--text-secondary);">
            📋 本專案我所登記的幕後投入紀錄
          </h4>

          <div v-if="myInvisibleContributions.length === 0" style="text-align: center; padding: 1.5rem; color: var(--text-muted); font-size: 0.85rem;">
            目前尚無幕後付出紀錄，若您曾私下協助組員、審查程式或做前置調研，歡迎隨時登記！
          </div>

          <div v-else class="contrib-list" style="display: flex; flex-direction: column; gap: 0.5rem;">
            <div
              v-for="inv in myInvisibleContributions"
              :key="inv.id"
              class="contrib-row"
              style="display: flex; justify-content: space-between; align-items: center; padding: 0.65rem 0.85rem; background: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: var(--radius-md);"
            >
              <div style="display: flex; align-items: center; gap: 0.65rem;">
                <span class="badge badge-lavender" style="font-size: 0.75rem;">
                  {{ formatCategory(inv.category) }}
                </span>
                <div>
                  <div style="font-size: 0.85rem; font-weight: 500; color: var(--text-main);">{{ inv.description }}</div>
                  <div style="font-size: 0.72rem; color: var(--text-muted);">
                    {{ inv.date }}
                    <span v-if="inv.taskId && getTaskTitle(inv.taskId)"> · 關聯任務：{{ getTaskTitle(inv.taskId) }}</span>
                  </div>
                </div>
              </div>

              <div style="font-size: 0.825rem; font-weight: 600; color: var(--color-sage-dark); white-space: nowrap;">
                ⏱️ {{ inv.hours }} hr
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import { useAuthStore } from '../stores/auth';
import { useProjectStore } from '../stores/project';
import { useUiStore } from '../stores/ui';
import { taskLabel } from '../utils/task-label';
import WorkspaceHeader from '../components/layout/WorkspaceHeader.vue';
import ConversationGradePanel from '../components/dashboard/ConversationGradePanel.vue';

const authStore = useAuthStore();
const projectStore = useProjectStore();
const uiStore = useUiStore();

const currentUserId = computed(() => authStore.currentUser?.id);

const myActiveTasks = computed(() => {
  return (projectStore.activeProject?.tasks || []).filter(t =>
    t.assigneeId === currentUserId.value && (t.status === 'todo' || t.status === 'inprogress' || t.status === 'blocked')
  );
});

const mySubmittedReviews = computed(() => {
  return (projectStore.activeProject?.tasks || []).filter(t =>
    t.assigneeId === currentUserId.value && t.status === 'review'
  );
});

const othersPendingReviews = computed(() => {
  return (projectStore.activeProject?.tasks || []).filter(t =>
    t.assigneeId !== currentUserId.value && t.status === 'review'
  );
});

const personalGroups = computed(() => [
  { title: `指派給${authStore.currentUser?.name ?? '我的'}的任務`, tasks: [...myActiveTasks.value, ...mySubmittedReviews.value], empty: '目前沒有待處理或待審核的指派任務。' },
  { title: '需要我審核', tasks: othersPendingReviews.value, empty: '目前沒有需要您審核的任務。' }
]);

// 幕後付出登記表單與歷史紀錄 (需求 8)
const contribForm = ref({
  category: '協同支援',
  hours: 1,
  taskId: '',
  date: new Date().toISOString().split('T')[0],
  description: ''
});
const isSubmittingContrib = ref(false);

const myInvisibleContributions = computed(() => {
  return (projectStore.activeProject?.invisibleContributions || []).filter(
    (inv: any) => inv.userId === currentUserId.value || inv.user_id === currentUserId.value || inv.memberId === currentUserId.value
  );
});

const myTotalInvisibleHours = computed(() => {
  return myInvisibleContributions.value.reduce((sum: number, inv: any) => sum + (Number(inv.hours) || 0), 0);
});

const CATEGORY_MAP: Record<string, string> = {
  'debug': '🛠️ 技術疑難除錯',
  '疑難排解': '🛠️ 技術疑難除錯',
  'review': '👀 審查他人成果',
  'Code Review': '👀 審查他人成果',
  'help': '🤝 協同支援組員',
  '協同支援': '🤝 協同支援組員',
  'consult': '💬 跨領域諮詢討論',
  '跨組員諮詢': '💬 跨領域諮詢討論',
  'research': '📚 前置資料調研',
  '資料蒐集': '📚 前置資料調研',
  'meeting': '📝 會議統整與文件',
  '會議紀錄': '📝 會議統整與文件',
  'architecture': '📐 系統雛型架構',
  '架構設計': '📐 系統雛型架構'
};

function formatCategory(cat?: string | null): string {
  if (!cat) return '🤝 協同支援組員';
  return CATEGORY_MAP[cat] || cat;
}

const formattedProjectTasks = computed(() => {
  const tasks = projectStore.activeProject?.tasks || [];
  const phases = projectStore.activeProject?.phases || [];
  const phaseMap = new Map<string, string>();
  phases.forEach(p => phaseMap.set(p.id, p.title));

  return tasks.map(t => {
    const phaseName = t.phaseId ? (phaseMap.get(t.phaseId) || '未知分區') : '未指定分區';
    return {
      ...t,
      displayTitle: `[${phaseName}] ${t.title}`
    };
  });
});

function getTaskTitle(taskId: string) {
  const t = projectStore.activeProject?.tasks.find(t => t.id === taskId);
  if (!t) return '';
  const phase = projectStore.activeProject?.phases.find(p => p.id === t.phaseId);
  return phase ? `[${phase.title}] ${t.title}` : t.title;
}

async function handleRecordContribution() {
  if (!contribForm.value.description.trim()) return;
  isSubmittingContrib.value = true;
  try {
    await projectStore.recordInvisibleContribution({
      category: contribForm.value.category,
      hours: Number(contribForm.value.hours),
      taskId: contribForm.value.taskId || null,
      date: contribForm.value.date,
      description: contribForm.value.description.trim()
    });
    contribForm.value.description = '';
    contribForm.value.hours = 1;
  } catch (err: any) {
    uiStore.showToast('登記失敗：' + err.message, 'danger');
  } finally {
    isSubmittingContrib.value = false;
  }
}


</script>
<<<<<<< Updated upstream

<style scoped>
.view-container {
  max-width: 1600px;
  margin: 0 auto;
  padding: 0.85rem 1rem;
  box-sizing: border-box;
}

.my-tasks-columns {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
  gap: 1.25rem;
}

.my-tasks-bucket {
  padding: 1rem;
  display: flex;
  flex-direction: column;
}

.bucket-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-bottom: 0.65rem;
  border-bottom: 1px solid var(--border-subtle);
  margin-bottom: 0.85rem;
}

.bucket-empty {
  padding: 2.5rem 1rem;
  text-align: center;
  color: var(--text-muted);
  font-size: 0.85rem;
}

.bucket-cards {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}

.task-card-mini {
  padding: 0.85rem 1rem;
  cursor: pointer;
  border: 1px solid var(--border-subtle);
  transition: all 0.15s ease;
}

.task-card-mini:hover {
  transform: translateY(-2px);
  border-color: var(--color-sage);
  box-shadow: var(--shadow-xs);
}
</style>
=======
>>>>>>> Stashed changes
