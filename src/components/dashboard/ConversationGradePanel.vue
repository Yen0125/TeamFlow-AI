<template>
  <details class="conversation-panel" open @toggle="loadOnOpen">
    <summary class="conversation-banner">
      <span class="conversation-banner-icon" aria-hidden="true"><i></i></span>
      <span class="conversation-banner-copy">
        <h2>對話證據評分</h2>
        <span>評分反映對話中的證據，供成果審核參考。</span>
      </span>
      <span class="conversation-banner-toggle">
        <span class="conversation-expand">展開</span>
        <span class="conversation-collapse">收合</span>
        <span class="conversation-chevron" aria-hidden="true"></span>
      </span>
    </summary>

    <div class="conversation-workspace">
      <form class="conversation-form" aria-labelledby="conversation-form-heading" @submit.prevent="submit">
        <div class="conversation-section-heading">
          <h3 id="conversation-form-heading">提交對話</h3>
          <p class="conversation-project">{{ project.title }}</p>
        </div>
        <fieldset class="conversation-fields" :disabled="reading || submitting">
          <div class="form-group">
            <label for="conversation-task" class="form-label">評分範圍</label>
            <select id="conversation-task" v-model="taskId" class="form-select" @change="submissionId = null">
              <option value="">整個專題</option>
              <option v-for="task in project.tasks" :key="task.id" :value="task.id">{{ task.title }}</option>
            </select>
          </div>

          <fieldset class="conversation-source">
            <legend class="form-label">對話來源</legend>
            <div class="conversation-source-options">
              <label>
                <input v-model="source" type="radio" name="conversation-source" value="link" @change="resetSubmission" />
                <span>公開分享連結</span>
              </label>
              <label>
                <input v-model="source" type="radio" name="conversation-source" value="file" @change="resetSubmission" />
                <span>上傳檔案</span>
              </label>
            </div>
          </fieldset>

          <div v-if="source === 'link'" class="form-group">
            <label for="conversation-share-url" class="form-label">Gemini 或 ChatGPT 分享連結</label>
            <input id="conversation-share-url" v-model.trim="shareUrl" type="url" maxlength="2048"
                   class="form-input conversation-url" placeholder="https://chatgpt.com/share/…" autocomplete="off"
                   aria-describedby="conversation-link-help conversation-disclosure" @input="resetSubmission" />
            <p id="conversation-link-help" class="conversation-note">請貼上登出後也能開啟的公開分享連結。每段上限 40,000 個 JavaScript 字元。</p>
          </div>
          <div v-else class="form-group">
            <label for="conversation-file" class="form-label">單段 UTF-8 對話檔</label>
            <input id="conversation-file" ref="fileInput" type="file" accept=".txt,.md,.json" class="form-input conversation-file"
                   aria-describedby="conversation-format conversation-disclosure" @change="readFile" />
            <p id="conversation-format" class="conversation-note">支援 TXT、Markdown 和 JSON，每段上限 40,000 個 JavaScript 字元。</p>
            <details class="conversation-file-help">
              <summary>查看格式要求</summary>
              <p class="conversation-note">
                TXT／Markdown 請標明「使用者：」「助理：」，也接受 User／Assistant、You said／ChatGPT said。
                JSON 接受 messages 格式或 ChatGPT 單一對話（可用單元素陣列包裝）。請從整包匯出檔抽出一段。
              </p>
            </details>
          </div>

          <div id="conversation-disclosure" class="conversation-disclosure">
            <strong>資料使用</strong>
            <p>對話和專題脈絡會傳給 Google Gemini。TeamFlow 僅儲存評分與引文，供提交者及專題組長查閱。</p>
          </div>
          <button type="submit" class="btn btn-primary conversation-submit" :disabled="!canSubmit"
                  aria-describedby="conversation-disclosure">
            {{ submitting ? '評分中…' : '送出評分' }}
            <span v-if="!submitting" aria-hidden="true">→</span>
          </button>
        </fieldset>
        <p v-if="statusMessage" class="conversation-feedback" role="status">{{ statusMessage }}</p>
        <p v-if="submissionError" class="conversation-feedback conversation-error" role="alert">{{ submissionError }}</p>
      </form>

      <section class="conversation-history" aria-labelledby="conversation-history-heading" :aria-busy="loading">
        <div class="conversation-section-heading conversation-history-heading">
          <h3 id="conversation-history-heading">評分紀錄</h3>
          <button type="button" class="btn btn-secondary" :disabled="loading" @click="loadHistory()">
            <span aria-hidden="true">↻</span> 重新整理
          </button>
        </div>
        <p v-if="loading" class="conversation-feedback" role="status">載入評分紀錄中…</p>
        <p v-if="historyError" class="conversation-feedback conversation-error" role="alert">{{ historyError }}</p>
        <div v-else-if="!loading && !grades.length" class="conversation-empty">
          <span class="conversation-banner-icon" aria-hidden="true"><i></i></span>
          <p><strong>目前沒有評分紀錄</strong></p>
          <p>送出一段對話後，評分與引文會顯示在這裡。</p>
        </div>

        <div v-if="grades.length" class="conversation-records">
          <details v-for="grade in grades" :key="grade.submissionId" class="conversation-grade"
                   :open="grade.submissionId === openedGrade || undefined">
            <summary class="conversation-grade-heading">
              <span v-if="grade.score !== null" class="conversation-score" :style="{ '--score-angle': (grade.score / grade.maxScore) + 'turn' }">
                <strong>{{ grade.score }}</strong><small>／{{ grade.maxScore }}</small>
              </span>
              <span v-else class="conversation-score conversation-score-pending">證據<br />不足</span>
              <span class="conversation-record-info">
                <strong>{{ taskName(grade.taskId) }}</strong>
                <span>{{ memberName(grade.memberId) }} <span aria-hidden="true">·</span>
                  <time :datetime="grade.gradedAt">{{ formatDate(grade.gradedAt) }}</time>
                </span>
              </span>
              <span class="conversation-chevron" aria-hidden="true"></span>
            </summary>
            <div class="conversation-grade-body">
              <div class="conversation-grade-overview">
                <h4>評分摘要</h4>
                <p class="conversation-grade-text">{{ grade.summary }}</p>
              </div>
              <ul class="conversation-criteria">
                <li v-for="criterion in grade.criteria" :key="criterion.id">
                  <div class="conversation-criterion-heading">
                    <h4>{{ criterionNames[criterion.id] }}</h4>
                    <span><strong>{{ criterion.score }}</strong> / 25</span>
                  </div>
                  <div class="conversation-criterion-track" aria-hidden="true">
                    <span :style="{ width: (criterion.score / 25 * 100) + '%' }"></span>
                  </div>
                  <p class="conversation-grade-text">{{ criterion.reason }}</p>
                  <blockquote v-if="criterion.evidence !== null" class="conversation-grade-text">
                    {{ criterion.evidence }}
                  </blockquote>
                </li>
              </ul>
              <p class="conversation-grade-meta">評分規準 {{ grade.rubricVersion }} <span aria-hidden="true">·</span> 模型 {{ grade.model }}</p>
            </div>
          </details>
        </div>
        <button v-if="nextCursor" type="button" class="btn btn-secondary conversation-more" :disabled="loading" @click="loadHistory(true)">
          載入更多紀錄
        </button>
      </section>
    </div>
  </details>
</template>

<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { api } from '../../api';
import type { ConversationCriterionId, ConversationGrade, ConversationSubmission, ConversationTranscript, Project } from '../../types';

const props = defineProps<{ project: Project }>();
const criterionNames: Record<ConversationCriterionId, string> = {
  relevance: '專題相關性',
  initiative: '主動推進',
  verification: '驗證與修正',
  deliverable: '可追溯成果'
};

const taskId = ref('');
const source = ref<'link' | 'file'>('link');
const shareUrl = ref('');
const fileInput = ref<HTMLInputElement | null>(null);
const transcript = ref<ConversationTranscript | null>(null);
const submissionId = ref<string | null>(null);
const reading = ref(false);
const submitting = ref(false);
const canSubmit = computed(() => !reading.value && !submitting.value &&
  (source.value === 'link' ? Boolean(shareUrl.value) : Boolean(transcript.value)));
const statusMessage = ref('');
const submissionError = ref('');
const grades = ref<ConversationGrade[]>([]);
const openedGrade = ref<string | null>(null);
const nextCursor = ref<string | null>(null);
const loading = ref(false);
const historyError = ref('');
let opened = false;

const formatDate = (date: string) => new Date(date).toLocaleString('zh-TW', {
  dateStyle: 'medium', timeStyle: 'short', hourCycle: 'h23'
});
const taskName = (id: string | null) => id === null ? '整個專題' : props.project.tasks.find(task => task.id === id)?.title || '已移除的任務';
const memberName = (id: string) => props.project.members.find(member => member.id === id)?.name || '已離開的成員';

function resetSubmission() {
  submissionId.value = null;
  statusMessage.value = '';
  submissionError.value = '';
  transcript.value = null;
}

async function readFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  transcript.value = null;
  submissionId.value = null;
  statusMessage.value = '';
  submissionError.value = '';
  if (!file) return;
  reading.value = true;
  statusMessage.value = '正在讀取對話檔…';
  try {
    if (!/\.(txt|md|json)$/i.test(file.name) || file.name.length > 200) {
      throw new Error('請選擇 .txt、.md 或 .json 檔案，檔名上限為 200 字元。');
    }
    // UTF-8 needs at most three bytes per UTF-16 code unit, plus an optional BOM.
    if (file.size > 120_003) throw new Error('對話已超過 40,000 個 JavaScript 字元。');
    let text: string;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
    } catch {
      throw new Error('無法以 UTF-8 讀取檔案。請重新存成 UTF-8 後再選擇。');
    }
    if (text.length > 40_000) throw new Error('對話已超過 40,000 個 JavaScript 字元。');
    if (!text.trim()) throw new Error('對話檔沒有文字。');
    transcript.value = { fileName: file.name, text };
    statusMessage.value = '檔案已讀取，可以送出。';
  } catch (error) {
    input.value = '';
    statusMessage.value = '';
    submissionError.value = (error as Error).message;
  } finally {
    reading.value = false;
  }
}

function loadOnOpen(event: Event) {
  if (opened || !(event.target as HTMLDetailsElement).open) return;
  opened = true;
  void loadHistory();
}

async function loadHistory(more = false) {
  if (loading.value) return;
  loading.value = true;
  historyError.value = '';
  if (!more) {
    grades.value = [];
    nextCursor.value = null;
  }
  try {
    const page = await api.getConversationGrades(props.project.id, more ? nextCursor.value : null);
    const known = new Set(grades.value.map(grade => grade.submissionId));
    grades.value.push(...page.grades.filter(grade => !known.has(grade.submissionId)));
    if (!more && !openedGrade.value) openedGrade.value = grades.value[0]?.submissionId ?? null;
    nextCursor.value = page.nextCursor;
  } catch (error) {
    historyError.value = (error as Error).message || '無法載入評分紀錄。';
  } finally {
    loading.value = false;
  }
}

async function submit() {
  const input = source.value === 'link'
    ? (shareUrl.value ? { shareUrl: shareUrl.value } : null)
    : (transcript.value ? { transcript: transcript.value } : null);
  if (!input || reading.value || submitting.value) return;
  submitting.value = true;
  submissionError.value = '';
  statusMessage.value = '正在送出對話…';
  try {
    submissionId.value ||= crypto.randomUUID();
    const submission: ConversationSubmission = { submissionId: submissionId.value, taskId: taskId.value || null, ...input };
    if (new TextEncoder().encode(JSON.stringify(submission)).length > 256 * 1024) {
      throw new Error('JSON 請求超過 256 KiB。請縮短對話後再送出。');
    }
    await nextTick();
    const pending = api.submitConversationGrade(props.project.id, submission);
    statusMessage.value = source.value === 'link' ? '正在讀取公開對話並等待 Gemini 評分…' : '正在等待 Gemini 評分…';
    const grade = await pending;
    const existing = grades.value.findIndex(item => item.submissionId === grade.submissionId);
    if (existing < 0) grades.value.unshift(grade);
    openedGrade.value = grade.submissionId;
    statusMessage.value = grade.status === 'insufficient_evidence' ? '證據不足，結果已保存。' : '評分完成，結果已保存。';
    submissionId.value = null;
    transcript.value = null;
    shareUrl.value = '';
    if (fileInput.value) fileInput.value.value = '';
  } catch (error) {
    statusMessage.value = '';
    submissionError.value = (error as Error).message || '送出評分失敗，請稍後手動重試。';
  } finally {
    submitting.value = false;
  }
}
</script>
