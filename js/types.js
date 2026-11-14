/**
 * ============================================================================
 * 模組名稱：型態常數與工具函式 (Types, Constants & Utilities)
 * 檔案路徑：js/types.js
 * 核心職責：定義 6 欄看板任務狀態、任務優先度、難易度星級、隱形投入分類、
 *          淡色系頭像調色盤，以及 ID 生成、日期格式化與倒數計算等通用工具。
 * 
 * 區塊導航索引 (Block Navigation Index)：
 * 1. [Line 18-28]  TASK_STATUS 常數定義 (待分派、待處理、進行中、待審核、已完成、暫停/需協助)
 * 2. [Line 30-38]  TASK_PRIORITY 優先度定義 (低、中、高、緊急)
 * 3. [Line 40-47]  TASK_DIFFICULTY 難易度星級定義 (簡單 1★、中等 2★、困難 3★)
 * 4. [Line 49-60]  INVISIBLE_CATEGORIES 幕後隱形投入類別映射 (除錯/排版/審核/會議/支援)
 * 5. [Line 62-75]  PASTEL_AVATAR_COLORS 淡色系頭像色票池 (Sage, Slate, Lavender 等)
 * 6. [Line 77-85]  generateId() 唯一識別碼產生器
 * 7. [Line 87-110] formatDate(), formatDateTime(), getDaysRemaining() 日期格式與到期倒數計算
 * ============================================================================
 */

export const TASK_STATUS = {
  BACKLOG: { key: 'backlog', label: '待分派', badgeClass: 'badge-slate' },
  TODO: { key: 'todo', label: '待處理', badgeClass: 'badge-lavender' },
  INPROGRESS: { key: 'inprogress', label: '進行中', badgeClass: 'badge-apricot' },
  REVIEW: { key: 'review', label: '待審核', badgeClass: 'badge-slate' },
  DONE: { key: 'done', label: '已完成', badgeClass: 'badge-sage' },
  BLOCKED: { key: 'blocked', label: '暫停/需協助', badgeClass: 'badge-rose' }
};

export const TASK_PRIORITY = {
  LOW: { key: 'low', label: '低', badgeClass: 'badge-slate' },
  MEDIUM: { key: 'medium', label: '中', badgeClass: 'badge-sage' },
  HIGH: { key: 'high', label: '高', badgeClass: 'badge-apricot' },
  URGENT: { key: 'urgent', label: '緊急', badgeClass: 'badge-rose' }
};

export const TASK_DIFFICULTY = {
  EASY: { key: 'easy', label: '簡單 (Easy)', stars: 1 },
  MEDIUM: { key: 'medium', label: '中等 (Medium)', stars: 2 },
  HARD: { key: 'hard', label: '困難 (Hard)', stars: 3 }
};

export const INVISIBLE_CATEGORIES = {
  debug: '協同除錯 / 排錯支援',
  format: '簡報排版 / 文件潤飾',
  review: '成果審查 / 代為校對',
  meeting: '會議主持 / 記錄整理',
  docs: '架構規劃 / 規格制定',
  support: '組員輔助 / 情緒支援',
  other: '其他幕後貢獻'
};

export const PASTEL_AVATAR_COLORS = [
  '#6B8F77', // Sage
  '#687E96', // Slate
  '#8E7AA8', // Lavender
  '#D49B65', // Apricot
  '#CD7373', // Rose
  '#5E9985', // Emerald
  '#86968B', // Moss
  '#7C7BA0'  // Indigo pastel
];

export function generateId(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 6)}`;
}

export function formatDate(dateString) {
  if (!dateString) return '無日期';
  const d = new Date(dateString);
  if (isNaN(d.getTime())) return dateString;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatDateTime(dateString) {
  if (!dateString) return '';
  const d = new Date(dateString);
  if (isNaN(d.getTime())) return dateString;
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hours = String(d.getHours()).padStart(2, '0');
  const mins = String(d.getMinutes()).padStart(2, '0');
  return `${month}/${day} ${hours}:${mins}`;
}

export function getDaysRemaining(dueDateStr) {
  if (!dueDateStr) return null;
  const due = new Date(dueDateStr);
  const now = new Date();
  due.setHours(23, 59, 59, 999);
  now.setHours(0, 0, 0, 0);
  const diffTime = due.getTime() - now.getTime();
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
}
