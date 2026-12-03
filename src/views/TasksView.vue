<template>
  <div class="view-container task-workspace-view">
    <WorkspaceHeader />

    <div v-if="projectStore.activeProject" class="tasks-management-wrapper">
<<<<<<< Updated upstream
      <!-- Tasks Control & Filter Bar -->
      <div class="tasks-control-bar card">
        <div class="filters-group">
          <!-- Keyword search -->
          <div class="search-input-wrapper">
            <span class="search-icon">🔍</span>
            <input
              type="text"
              v-model="filterKeyword"
              class="form-input"
              aria-label="搜尋任務名稱或說明"
              placeholder="搜尋任務名稱或說明關鍵字..."
            />
          </div>

          <!-- 搜尋列下方三個下拉選取框橫向並排排列 (Flexbox) -->
          <div class="filter-selects-row">
            <!-- Member Filter -->
            <select v-model="filterMember" class="form-select" aria-label="依負責成員篩選">
              <option value="all">所有負責成員</option>
              <option
                v-for="member in projectStore.activeProject.members"
                :key="member.id"
                :value="member.id"
              >
                {{ member.name }}
              </option>
            </select>

            <!-- Status Filter -->
            <select v-model="filterStatus" class="form-select" aria-label="依任務狀態篩選">
              <option value="all">所有任務狀態</option>
              <option value="backlog">待分派</option>
              <option value="todo">待處理</option>
              <option value="inprogress">進行中</option>
              <option value="review">待審核</option>
              <option value="done">已完成</option>
              <option value="blocked">暫停/需協助</option>
            </select>

            <!-- Priority Filter -->
            <select v-model="filterPriority" class="form-select" aria-label="依優先度篩選">
              <option value="all">所有優先度</option>
              <option value="urgent">🔴 緊急優先</option>
              <option value="high">🟠 高優先度</option>
              <option value="medium">🟡 中優先度</option>
              <option value="low">🟢 低優先度</option>
            </select>
          </div>
        </div>

        <div class="top-action-buttons">
          <button
            type="button"
            class="btn btn-ai-sparkle btn-sm"
            :disabled="isGenerating"
            @click="handleAIGeneratePhases"
          >
            <span>✨</span> AI 智慧生成分區
          </button>
          <button
            type="button"
            class="btn btn-ai-sparkle btn-sm"
            :disabled="isGenerating"
            @click="handleAIGenerateTasks()"
          >
            <span>✨</span> AI 智慧生成任務
          </button>
          <button
            v-if="canManagePhases"
            type="button"
            class="btn btn-secondary btn-sm"
            @click="uiStore.openModal('modal-phase-form')"
          >
            <span>📁</span> 新增分區
          </button>
          <button
            type="button"
            class="btn btn-primary btn-sm"
            @click="uiStore.openModal('modal-task-form')"
          >
            <span>+</span> 新增任務
          </button>
=======
      <details class="task-view-tools">
        <summary><AppIcon name="settings" /> 篩選與分區管理</summary>
        <div class="tasks-control-bar card">
          <div class="filters-group">
            <!-- Keyword search -->
            <div class="search-input-wrapper">
              <AppIcon name="search" class="search-icon" />
              <input
                type="text"
                v-model="filterKeyword"
                class="form-input"
                aria-label="搜尋任務名稱或說明"
                placeholder="搜尋任務編號、標題或說明…"
              />
            </div>

            <!-- 搜尋列下方三個下拉選取框橫向並排排列 (Flexbox) -->
            <div class="filter-selects-row">
              <!-- Member Filter -->
              <select v-model="filterMember" class="form-select" aria-label="依負責成員篩選">
                <option value="all">所有負責成員</option>
                <option
                  v-for="member in projectStore.activeProject.members"
                  :key="member.id"
                  :value="member.id"
                >{{ member.name }}
                </option>
              </select>

              <!-- Status Filter -->
              <select v-model="filterStatus" class="form-select" aria-label="依任務狀態篩選">
                <option value="all">所有任務狀態</option>
                <option value="backlog">待分派</option>
                <option value="todo">待處理</option>
                <option value="inprogress">進行中</option>
                <option value="review">待審核</option>
                <option value="done">已完成</option>
                <option value="blocked">暫停/需協助</option>
              </select>

              <!-- Priority Filter -->
              <select v-model="filterPriority" class="form-select" aria-label="依優先度篩選">
                <option value="all">所有優先度</option>
                <option value="urgent">緊急優先</option>
                <option value="high">高優先度</option>
                <option value="medium">中優先度</option>
                <option value="low">低優先度</option>
              </select>
            </div>
          </div>

          <div class="top-action-buttons">
            <button
              type="button"
              class="btn btn-ai-sparkle btn-sm"
              :disabled="isGenerating"
              @click="handleAIGeneratePhases"
            >
              <span><AppIcon name="auto_awesome" /></span> AI 智慧生成分區
            </button>
            <button
              type="button"
              class="btn btn-ai-sparkle btn-sm"
              :disabled="isGenerating"
              @click="handleAIGenerateTasks()"
            >
              <span><AppIcon name="auto_awesome" /></span> AI 智慧生成任務
            </button>
            <button
              v-if="canManagePhases"
              type="button"
              class="btn btn-secondary btn-sm"
              @click="uiStore.openModal('modal-phase-form')"
            >
              <span><AppIcon name="folder_open" /></span> 新增分區
            </button>
          </div>
        </div>
        <div class="segmented-control task-grouping-options" role="group" aria-label="任務分組方式">
          <button type="button" :aria-pressed="!isPhaseView" @click="changeGrouping(false)">依狀態</button>
          <button type="button" :aria-pressed="isPhaseView" @click="changeGrouping(true)">依分區</button>
>>>>>>> Stashed changes
        </div>
      </details>

      <div v-if="selectedPhase" class="task-phase-selection">
        <span>任務分區：<strong>{{ selectedPhase.title }}</strong></span>
        <RouterLink :to="{ name: 'Tasks' }" class="btn btn-secondary btn-sm">查看所有分區</RouterLink>
      </div>

      <TaskStatusList v-if="!isPhaseView && matchingTasks.length"
        :key="projectStore.activeProject.id" :project="projectStore.activeProject" :tasks="matchingTasks" />
      <div v-else class="phases-container">
        <!-- 專案尚未有任何分區或任務之初始空狀態 -->
        <div v-if="projectStore.activeProject.phases.length === 0 && unphasedTasks.length === 0" class="empty-state card">
          <div style="font-size: 2rem; margin-bottom: 0.5rem;">📁</div>
          <h3 style="font-size: 1.15rem; font-weight: 600; margin-bottom: 0.5rem;">尚未建立階段分區</h3>
          <p style="color: var(--text-muted); font-size: 0.9rem; margin-bottom: 1.25rem;">
            先產生分區建議，再依分區規劃任務。
          </p>
          <div style="display: flex; gap: 0.75rem; justify-content: center;">
            <button type="button" class="btn btn-ai-sparkle" :disabled="isGenerating" @click="handleAIGeneratePhases">
              <span>✨</span> AI 智慧生成分區
            </button>
            <button v-if="canManagePhases" type="button" class="btn btn-secondary" @click="uiStore.openModal('modal-phase-form')">
              <span>📁</span> 新增分區
            </button>
          </div>
        </div>

        <!-- 搜尋/篩選無任何相符結果時的全局單一空狀態 (避免各分區重複出現 6 個空提示) -->
<<<<<<< Updated upstream
        <div v-else-if="isFiltering && totalFilteredTasksCount === 0" class="empty-state card" style="padding: 2.5rem 1rem;">
          <div style="font-size: 2rem; margin-bottom: 0.5rem;">🔍</div>
          <h3 style="font-size: 1.1rem; font-weight: 600; margin-bottom: 0.35rem;">查無符合條件的任務</h3>
          <p style="color: var(--text-muted); font-size: 0.85rem;">
=======
        <div v-else-if="!matchingTasks.length && (isFiltering || !isPhaseView)" class="empty-state card" style="padding: 2.5rem 1rem;">
          <div style="font-size: 2rem; margin-bottom: 0.5rem;"><AppIcon name="search" /></div>
          <h3 style="font-size: 1.1rem; font-weight: 600; margin-bottom: 0.35rem;">{{ isFiltering ? '查無符合條件的任務' : '尚未新增任務' }}</h3>
          <p v-if="isFiltering" style="color: var(--text-muted); font-size: 0.85rem;">
>>>>>>> Stashed changes
            目前設定之關鍵字或篩選條件未找到任何任務，請嘗試清除關鍵字或調整篩選項目。
          </p>
        </div>

        <div
          v-for="phase in visiblePhases"
          :key="phase.id"
          class="phase-group"
          v-show="getFilteredPhaseTasks(phase.id).length > 0 || !isFiltering"
        >
          <!-- Phase Header -->
          <div class="phase-header" @click="togglePhaseCollapse(phase.id)">
            <div class="phase-title-left">
              <div style="display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap;">
                <span>{{ collapsedPhases.has(phase.id) ? '▶' : '▼' }}</span>
                <span style="font-weight: 600;">{{ phase.title }}</span>
                <span class="badge badge-slate" style="font-size: 0.75rem;">
                  {{ isFiltering ? `${getFilteredPhaseTasks(phase.id).length} / ${getPhaseTasks(phase.id).length}` : getPhaseTasks(phase.id).length }} 任務
                </span>
              </div>
              <div v-if="phase.goal" class="phase-goal">
                🎯 分區目標：{{ phase.goal }}
              </div>
            </div>

            <div class="phase-header-actions" @click.stop>
              <!-- 為目前的分區生成任務 -->
              <button
                type="button"
                class="btn btn-secondary btn-sm"
                title="針對此階段分區智慧生成任務"
                :disabled="isGenerating"
                @click="handleAIGenerateTasks(phase)"
              >
                ✨ AI 智慧生成任務
              </button>
              <button
                type="button"
                class="btn btn-subtle btn-sm"
                @click="uiStore.openModal('modal-task-form', { phaseId: phase.id })"
              >
                + 快速建立
              </button>
              <button
                v-if="projectStore.isLeader"
                type="button"
                class="btn btn-icon btn-sm"
                title="編輯分區"
                @click="uiStore.openModal('modal-phase-form', phase)"
              >
                ✏️
              </button>
              <button
                v-if="projectStore.isLeader"
                type="button"
                class="btn btn-icon btn-sm"
                title="刪除分區"
                @click="handleDeletePhase(phase)"
              >
                🗑️
              </button>
            </div>
          </div>

          <!-- Phase Content -->
          <div v-show="!collapsedPhases.has(phase.id)" class="phase-content">
            <div v-if="getFilteredPhaseTasks(phase.id).length === 0" class="phase-empty-note">
              {{ getPhaseTasks(phase.id).length > 0 ? '此分區內無符合篩選條件的任務' : '此階段目前尚無任務，點擊「+ 快速建立」開始新增' }}
            </div>

            <div v-else class="tasks-table-responsive">
              <div
                v-for="task in getFilteredPhaseTasks(phase.id)"
                :key="task.id"
                class="task-row card"
                @click="uiStore.openModal('modal-task-detail', task)"
              >
                <!-- Top: Status badge & Title & Priority -->
                <div class="task-row-main">
                  <div class="task-row-header">
                    <span :class="['badge', getStatusBadge(task.status).badgeClass]">
                      <span class="badge-dot"></span>
                      {{ getStatusBadge(task.status).label }}
                    </span>
                    <span class="task-title-text">{{ task.title }}</span>
                    <span v-if="task.status === 'blocked'" class="badge badge-rose" style="font-size: 0.7rem;">
                      ⚠️ 卡關求助
                    </span>
                    <span :class="['badge', getPriorityBadge(task.priority).badgeClass]" style="font-size: 0.7rem;">
                      {{ getPriorityBadge(task.priority).label }}
                    </span>
                  </div>
                  <div v-if="task.description" class="task-row-desc">
                    {{ task.description }}
                  </div>
                </div>

                <!-- Bottom: Metadata row + Quick Action next to Due Date + Edit & Delete on far right -->
                <div class="task-row-footer" @click.stop>
                  <div class="task-meta-group">
                    <span class="task-cell-checklist" :title="`檢驗項目完成度`">
                      {{ task.checklist && task.checklist.length > 0 ? `☑️ ${task.checklist.filter(c => c.done).length}/${task.checklist.length}` : '—' }}
                    </span>

                    <span class="task-cell-hours">
                      ⏱️ {{ task.estimatedHours || 2 }} hr
                    </span>

                    <span class="task-cell-assignee">
                      <div v-if="getAssignee(task.assigneeId)" class="assignee-wrap">
                        <UserAvatar
                          :name="getAssignee(task.assigneeId)?.name"
                          :avatar-url="getAssignee(task.assigneeId)?.avatar"
                          :avatar-color="getAssignee(task.assigneeId)?.avatarColor || '#6B8F77'"
                          size="sm"
                          :title="getAssignee(task.assigneeId)?.name"
                        />
                      </div>
                      <span v-else style="font-size: 0.75rem; color: var(--text-muted);">未指派</span>
                    </span>

                    <span class="task-cell-due">
                      <span style="font-size: 0.8rem; color: var(--text-muted);">
                        {{ task.dueDate || '無期限' }}
                      </span>
                    </span>

                    <!-- (例如: 接手、提審) 等按鈕移動到截止日期的右邊 -->
                    <div class="task-quick-action-slot">
                      <button
                        v-if="task.status === 'backlog'"
                        type="button"
                        class="btn btn-primary btn-sm btn-quick"
                        @click.stop="projectStore.moveTask(task.id, 'todo')"
                      >
                        🙋 接手
                      </button>
                      <button
                        v-else-if="task.status === 'todo' && (projectStore.isLeader || task.assigneeId === authStore.currentUser?.id || task.collaboratorId === authStore.currentUser?.id)"
                        type="button"
                        class="btn btn-primary btn-sm btn-quick"
                        style="background-color: var(--color-apricot-dark);"
                        @click.stop="projectStore.moveTask(task.id, 'inprogress')"
                      >
                        🚀 開始
                      </button>
                      <button
                        v-else-if="task.status === 'inprogress' && (projectStore.isLeader || task.assigneeId === authStore.currentUser?.id || task.collaboratorId === authStore.currentUser?.id)"
                        type="button"
                        class="btn btn-secondary btn-sm btn-quick"
                        @click.stop="projectStore.moveTask(task.id, 'review')"
                      >
                        {{ projectStore.activeProject?.requireReview === false ? '✓ 完成' : '📤 提審' }}
                      </button>
                      <template v-else-if="task.status === 'review'">
                        <button
                          v-if="task.assigneeId === authStore.currentUser?.id"
                          type="button"
                          class="btn btn-sm btn-quick"
                          disabled
                          style="opacity: 0.65; cursor: not-allowed; background-color: var(--color-slate-light); color: var(--text-muted);"
                          title="您是本任務主責人，依規定不可自審自批，請等待其他組員審核"
                        >
                          ⏳ 待他人審核
                        </button>
                        <button
                          v-else
                          type="button"
                          class="btn btn-primary btn-sm btn-quick"
                          style="background-color: var(--color-sage-dark);"
                          title="審查通過結案"
                          @click.stop="projectStore.approveTaskReview(task.id)"
                        >
                          ✓ 審核通過
                        </button>
                      </template>
                    </div>
                  </div>

                  <!-- 編輯跟刪除的按鈕放在橫條右邊 -->
                  <div class="task-ops-group">
                    <button
                      v-if="canManageTask(task)"
                      type="button"
                      class="btn btn-subtle btn-sm btn-quick"
                      title="編輯任務內容"
                      @click.stop="uiStore.openModal('modal-task-form', task)"
                    >
                      ✏️ 編輯
                    </button>

                    <button
                      v-if="projectStore.isLeader || task.assigneeId === authStore.currentUser?.id"
                      type="button"
                      class="btn btn-icon btn-sm btn-delete-task"
                      title="刪除任務"
                      @click.stop="handleDeleteTask(task)"
                    >
                      🗑️
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
        <!-- Uncategorized Tasks (未指派分區的任務) -->
        <div v-if="!selectedPhase && filteredUnphasedTasks.length > 0" class="phase-group">
          <div class="phase-header" style="background-color: var(--color-warm-gray);">
            <div class="phase-title-left">
              <div style="display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap;">
                <span>📌</span>
                <span style="font-weight: 600;">未指定分區任務</span>
                <span class="badge badge-slate" style="font-size: 0.75rem;">
                  {{ filteredUnphasedTasks.length }} 任務
                </span>
              </div>
            </div>
          </div>
          <div class="phase-content">
            <div class="tasks-table-responsive">
              <div
                v-for="task in filteredUnphasedTasks"
                :key="task.id"
                class="task-row card"
                @click="uiStore.openModal('modal-task-detail', task)"
              >
                <!-- Top: Status badge & Title & Priority -->
                <div class="task-row-main">
                  <div class="task-row-header">
                    <span :class="['badge', getStatusBadge(task.status).badgeClass]">
                      <span class="badge-dot"></span>
                      {{ getStatusBadge(task.status).label }}
                    </span>
                    <span class="task-title-text">{{ task.title }}</span>
                    <span v-if="task.status === 'blocked'" class="badge badge-rose" style="font-size: 0.7rem;">
                      ⚠️ 卡關求助
                    </span>
                    <span :class="['badge', getPriorityBadge(task.priority).badgeClass]" style="font-size: 0.7rem;">
                      {{ getPriorityBadge(task.priority).label }}
                    </span>
                  </div>
                  <div v-if="task.description" class="task-row-desc">
                    {{ task.description }}
                  </div>
                </div>

                <!-- Bottom: Metadata row + Quick Action next to Due Date + Edit & Delete on far right -->
                <div class="task-row-footer" @click.stop>
                  <div class="task-meta-group">
                    <span class="task-cell-checklist" :title="`檢驗項目完成度`">
                      {{ task.checklist && task.checklist.length > 0 ? `☑️ ${task.checklist.filter(c => c.done).length}/${task.checklist.length}` : '—' }}
                    </span>

                    <span class="task-cell-hours">
                      ⏱️ {{ task.estimatedHours || 2 }} hr
                    </span>

                    <span class="task-cell-assignee">
                      <div v-if="getAssignee(task.assigneeId)" class="assignee-wrap">
                        <UserAvatar
                          :name="getAssignee(task.assigneeId)?.name"
                          :avatar-url="getAssignee(task.assigneeId)?.avatar"
                          :avatar-color="getAssignee(task.assigneeId)?.avatarColor || '#6B8F77'"
                          size="sm"
                          :title="getAssignee(task.assigneeId)?.name"
                        />
                      </div>
                      <span v-else style="font-size: 0.75rem; color: var(--text-muted);">未指派</span>
                    </span>

                    <span class="task-cell-due">
                      <span style="font-size: 0.8rem; color: var(--text-muted);">
                        {{ task.dueDate || '無期限' }}
                      </span>
                    </span>

                    <!-- (例如: 接手、提審) 等按鈕移動到截止日期的右邊 -->
                    <div class="task-quick-action-slot">
                      <button
                        v-if="task.status === 'backlog'"
                        type="button"
                        class="btn btn-primary btn-sm btn-quick"
                        @click.stop="projectStore.moveTask(task.id, 'todo')"
                      >
                        🙋 接手
                      </button>
                      <button
                        v-else-if="task.status === 'todo' && (projectStore.isLeader || task.assigneeId === authStore.currentUser?.id || task.collaboratorId === authStore.currentUser?.id)"
                        type="button"
                        class="btn btn-primary btn-sm btn-quick"
                        style="background-color: var(--color-apricot-dark);"
                        @click.stop="projectStore.moveTask(task.id, 'inprogress')"
                      >
                        🚀 開始
                      </button>
                      <button
                        v-else-if="task.status === 'inprogress' && (projectStore.isLeader || task.assigneeId === authStore.currentUser?.id || task.collaboratorId === authStore.currentUser?.id)"
                        type="button"
                        class="btn btn-secondary btn-sm btn-quick"
                        @click.stop="projectStore.moveTask(task.id, 'review')"
                      >
                        {{ projectStore.activeProject?.requireReview === false ? '✓ 完成' : '📤 提審' }}
                      </button>
                      <template v-else-if="task.status === 'review'">
                        <button
                          v-if="task.assigneeId === authStore.currentUser?.id"
                          type="button"
                          class="btn btn-sm btn-quick"
                          disabled
                          style="opacity: 0.65; cursor: not-allowed; background-color: var(--color-slate-light); color: var(--text-muted);"
                          title="您是本任務主責人，依規定不可自審自批，請等待其他組員審核"
                        >
                          ⏳ 待他人審核
                        </button>
                        <button
                          v-else
                          type="button"
                          class="btn btn-primary btn-sm btn-quick"
                          style="background-color: var(--color-sage-dark);"
                          title="審查通過結案"
                          @click.stop="projectStore.approveTaskReview(task.id)"
                        >
                          ✓ 審核通過
                        </button>
                      </template>
                    </div>
                  </div>

                  <!-- 編輯跟刪除的按鈕放在橫條右邊 -->
                  <div class="task-ops-group">
                    <button
                      v-if="canManageTask(task)"
                      type="button"
                      class="btn btn-subtle btn-sm btn-quick"
                      title="編輯任務內容"
                      @click.stop="uiStore.openModal('modal-task-form', task)"
                    >
                      ✏️ 編輯
                    </button>

                    <button
                      v-if="projectStore.isLeader || task.assigneeId === authStore.currentUser?.id"
                      type="button"
                      class="btn btn-icon btn-sm btn-delete-task"
                      title="刪除任務"
                      @click.stop="handleDeleteTask(task)"
                    >
                      🗑️
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Empty Project Fallback (修復找不到專案時全空白跑版) -->
    <div v-else class="empty-state card" style="margin-top: 1rem; text-align: center; padding: 2.5rem 1.5rem;">
      <div style="font-size: 2.5rem; margin-bottom: 0.5rem;">📁</div>
      <h3 style="font-size: 1.15rem; font-weight: 600; margin-bottom: 0.5rem;">尚未選擇專案</h3>
      <p style="color: var(--text-muted); font-size: 0.9rem; margin-bottom: 1.25rem;">
        請先由「專案總覽」建立或進入一個專案，即可在此管理該專案的所有分區與任務清單。
      </p>
      <router-link to="/projects" class="btn btn-primary">前往專案總覽</router-link>
    </div>

    <ModalWrapper name="modal-ai-phase-suggestions">
      <template #title>Gemini 分區建議</template>
      <p>分區需由組長新增到專案。</p>
      <ol>
        <li v-for="phase in phaseSuggestions" :key="phase.order">
          <strong>{{ phase.title }}</strong>
          <p>{{ phase.goal }}</p>
        </li>
      </ol>
    </ModalWrapper>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
<<<<<<< Updated upstream
import { useRoute } from 'vue-router';
import { useAuthStore } from '../stores/auth';
=======
import { storeToRefs } from 'pinia';
import { useRoute, useRouter } from 'vue-router';
>>>>>>> Stashed changes
import { useProjectStore } from '../stores/project';
import { useUiStore } from '../stores/ui';
import { api, type GeneratedPhase } from '../api';
import { TASK_STATUS_CONFIG, TASK_PRIORITY_CONFIG, type Task, type TaskStatusKey, type TaskPriorityKey, type Phase } from '../types';
import WorkspaceHeader from '../components/layout/WorkspaceHeader.vue';
import ModalWrapper from '../components/modals/ModalWrapper.vue';
<<<<<<< Updated upstream
import UserAvatar from '../components/common/UserAvatar.vue';
=======
import AppIcon from '../components/common/AppIcon.vue';
import TaskListRow from '../components/tasks/TaskListRow.vue';
import TaskStatusList from '../components/tasks/TaskStatusList.vue';
import { taskLabel } from '../utils/task-label';
>>>>>>> Stashed changes

const authStore = useAuthStore();
const projectStore = useProjectStore();
const uiStore = useUiStore();
const route = useRoute();
const router = useRouter();


const { taskSearch: filterKeyword } = storeToRefs(uiStore);
const filterMember = ref('all');
const filterStatus = ref('all');
const filterPriority = ref('all');
const isGenerating = ref(false);
const phaseSuggestions = ref<GeneratedPhase[]>([]);
const canManagePhases = computed(() => projectStore.activeProject?.canManagePhases ?? projectStore.isLeader);

const isFiltering = computed(() => {
  return !!filterKeyword.value.trim() || filterMember.value !== 'all' || filterStatus.value !== 'all' || filterPriority.value !== 'all';
});

const collapsedPhases = ref(new Set<string>());
const groupByPhase = ref(false);

function canManageTask(task: Task): boolean {
  if (projectStore.isLeader) return true;
  const currentUserId = authStore.currentUser?.id;
  return task.assigneeId === currentUserId || task.collaboratorId === currentUserId;
}

const sortedPhases = computed(() => {
  return [...(projectStore.activeProject?.phases || [])].sort((a, b) => (a.order || 0) - (b.order || 0));
});

const selectedPhase = computed(() => sortedPhases.value.find(phase => phase.id === route.query.phase));
const visiblePhases = computed(() => selectedPhase.value ? [selectedPhase.value] : sortedPhases.value);
const isPhaseView = computed(() => groupByPhase.value || !!selectedPhase.value);

function changeGrouping(byPhase: boolean) {
  groupByPhase.value = byPhase;
  if (!byPhase && selectedPhase.value) void router.replace({ name: 'Tasks' });
}

function togglePhaseCollapse(phaseId: string) {
  if (collapsedPhases.value.has(phaseId)) {
    collapsedPhases.value.delete(phaseId);
  } else {
    collapsedPhases.value.add(phaseId);
  }
}

function getPhaseTasks(phaseId: string): Task[] {
  return (projectStore.activeProject?.tasks || []).filter(t => t.phaseId === phaseId);
}

const unphasedTasks = computed<Task[]>(() => {
  return (projectStore.activeProject?.tasks || []).filter(t => !t.phaseId);
});

const matchingTasks = computed(() => {
  const keyword = filterKeyword.value.trim().toLowerCase();
  const tasks = projectStore.activeProject?.tasks ?? [];
  return tasks.filter(task =>
    (!selectedPhase.value || task.phaseId === selectedPhase.value.id) &&
    (!keyword || [task.title, task.description, task.id, taskLabel(task.id)].some(value => value?.toLowerCase().includes(keyword))) &&
    (filterMember.value === 'all' || [task.assigneeId, task.collaboratorId].includes(filterMember.value)) &&
    (filterStatus.value === 'all' || task.status === filterStatus.value) &&
    (filterPriority.value === 'all' || task.priority === filterPriority.value)
  );
});

const filteredUnphasedTasks = computed(() => matchingTasks.value.filter(task => !task.phaseId));

function getFilteredPhaseTasks(phaseId: string): Task[] {
  return matchingTasks.value.filter(task => task.phaseId === phaseId);
}

function getAssignee(id?: string | null) {
  if (!id) return null;
  const found = projectStore.activeProject?.members.find(m => m.id === id);
  if (found) return found;
  // Fallback: 成員已被移除或歷史殘留 ID (例如 ccc)，保證頭像與名稱不破版
  return {
    id,
    name: id,
    avatarColor: '#8E9AAF',
    avatar: null
  };
}

function getStatusBadge(status: TaskStatusKey) {
  return TASK_STATUS_CONFIG[status] || TASK_STATUS_CONFIG.todo;
}

function getPriorityBadge(priority: TaskPriorityKey) {
  return TASK_PRIORITY_CONFIG[priority] || TASK_PRIORITY_CONFIG.medium;
}

async function handleDeletePhase(phase: Phase) {
  const count = (projectStore.activeProject?.tasks || []).filter(t => t.phaseId === phase.id).length;
  let confirmMsg = `確定要刪除階段分區「${phase.title}」嗎？`;
  if (count > 0) {
    confirmMsg = `刪除分區時會一併刪除其中的 ${count} 個任務，請問是否確認刪除？`;
  }
  if (confirm(confirmMsg)) {
    await projectStore.deletePhase(phase.id);
  }
}

async function handleDeleteTask(task: Task) {
  if (confirm(`確定要刪除任務「${task.title}」嗎？`)) {
    await projectStore.deleteTask(task.id);
  }
}

async function handleAIGeneratePhases() {
  const project = projectStore.activeProject;
  if (!project || isGenerating.value) return;
  const canSave = canManagePhases.value;

  isGenerating.value = true;
  uiStore.showToast('Gemini 正在規劃階段分區…', 'info');
  try {
    const { source, phases } = await api.aiGeneratePhases(project.id);
    if (source !== 'gemini') throw new Error('伺服器未回報 Gemini 生成結果，請確認部署版本。');
    if (!canSave) {
      if (projectStore.activeProject?.id === project.id) {
        phaseSuggestions.value = phases;
        uiStore.openModal('modal-ai-phase-suggestions');
      }
      return;
    }
    await projectStore.addGeneratedPhases(project.id, phases);
    uiStore.showToast(`「${project.title}」已新增 ${phases.length} 個 AI 分區。`, 'success');
  } catch (error) {
    uiStore.showToast(error instanceof Error ? error.message : 'AI 分區生成失敗，請重試。', 'danger');
  } finally {
    isGenerating.value = false;
  }
}

async function handleAIGenerateTasks(phase?: Phase) {
  const project = projectStore.activeProject;
  if (!project || isGenerating.value) return;
  if (!project.phases.length) {
    uiStore.showToast('請先建立分區，再使用 AI 規劃任務。', 'warning');
    return;
  }

  const target = phase?.title || project.title;
  isGenerating.value = true;
  uiStore.showToast(`Gemini 正在為「${target}」規劃任務…`, 'info');
  try {
    const { source, tasks } = await api.aiGenerateTasks(project.id, phase?.id);
    if (source !== 'gemini') throw new Error('伺服器未回報 Gemini 生成結果，請確認部署版本。');
    await projectStore.addGeneratedTasks(project.id, tasks);
    uiStore.showToast(`「${target}」已新增 ${tasks.length} 項 AI 任務。`, 'success');
  } catch (error) {
    uiStore.showToast(error instanceof Error ? error.message : 'AI 任務生成失敗，請重試。', 'danger');
  } finally {
    isGenerating.value = false;
  }
}
</script>

<style scoped>
.view-container {
  max-width: 1600px;
  margin: 0 auto;
  padding: 0.85rem 1rem;
  box-sizing: border-box;
}

.tasks-control-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.85rem;
  padding: 0.85rem 1rem;
  margin-bottom: 1.25rem;
  flex-wrap: wrap;
}

.filters-group {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  flex: 1;
  min-width: 280px;
}

.search-input-wrapper {
  position: relative;
  width: 100%;
}

.search-icon {
  position: absolute;
  left: 10px;
  top: 50%;
  transform: translateY(-50%);
  font-size: 0.8rem;
  color: var(--text-muted);
}

.search-input-wrapper .form-input {
  padding-left: 2rem;
  width: 100%;
  box-sizing: border-box;
}

.filter-selects-row {
  display: flex !important;
  flex-direction: row !important;
  align-items: center !important;
  gap: 0.5rem !important;
  width: 100% !important;
}

.filter-selects-row .form-select {
  flex: 1 !important;
  min-width: 0 !important;
  font-size: 0.825rem;
}

.top-action-buttons {
  display: flex;
  gap: 0.5rem;
  align-items: center;
  flex-wrap: wrap;
}

.phase-group {
  margin-bottom: 1.25rem;
}

.phase-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.75rem 1rem;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  cursor: pointer;
  margin-bottom: 0.5rem;
}

.phase-goal {
  font-size: 0.8rem;
  color: var(--text-muted);
  margin-left: 1.25rem;
  line-height: 1.4;
}

.phase-header-actions {
  display: flex;
  gap: 0.35rem;
  align-items: center;
}

.phase-empty-note {
  padding: 1.25rem;
  text-align: center;
  color: var(--text-muted);
  font-size: 0.85rem;
  background: var(--bg-surface);
  border: 1px dashed var(--border-subtle);
  border-radius: var(--radius-md);
  margin-bottom: 0.5rem;
}

.tasks-table-responsive {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.75rem;
}

@media (max-width: 900px) {
  .tasks-table-responsive {
    grid-template-columns: minmax(0, 1fr);
  }
}

.task-row {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 0.85rem 1rem;
  cursor: pointer;
  transition: all 0.15s ease;
  min-height: 84px;
  min-width: 0;
  width: 100%;
  box-sizing: border-box;
  overflow: hidden;
}

.task-row:hover {
  background: var(--bg-tinted);
  border-color: var(--border-medium);
  box-shadow: var(--shadow-xs);
}

.task-row-main {
  width: 100%;
  min-width: 0;
  margin-bottom: 0.5rem;
}

.task-row-header {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  flex-wrap: wrap;
  min-width: 0;
}

.task-title-text {
  font-weight: 600;
  color: var(--text-main);
  font-size: 0.925rem;
  word-break: break-word;
  overflow-wrap: break-word;
}

.task-row-desc {
  font-size: 0.78rem;
  color: var(--text-muted);
  margin-top: 0.25rem;
  line-height: 1.4;
  white-space: pre-wrap;
  word-break: break-word;
  overflow-wrap: break-word;
}

.task-row-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.task-meta-group {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  flex-wrap: wrap;
  font-size: 0.8rem;
  color: var(--text-secondary);
}

.task-cell-checklist,
.task-cell-hours,
.task-cell-assignee,
.task-cell-due {
  display: inline-flex;
  align-items: center;
  font-size: 0.8rem;
  color: var(--text-secondary);
}

.task-quick-action-slot {
  display: inline-flex;
  align-items: center;
}

.task-ops-group {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  margin-left: auto;
}

.btn-quick {
  font-size: 0.72rem;
  padding: 0.2rem 0.5rem;
  white-space: nowrap;
}

.btn-delete-task {
  color: var(--color-rose);
  opacity: 0.8;
}
</style>
