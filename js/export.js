/**
 * ============================================================================
 * 模組名稱：資料匯入與匯出服務 (Export & Import Service)
 * 檔案路徑：js/export.js
 * 核心職責：處理完整專案資料下載為 JSON 備份檔、上傳 JSON 還原專案，
 *          以及將任務清單匯出為包含 UTF-8 BOM 之 Excel 相容 CSV 格式。
 * 
 * 區塊導航索引 (Block Navigation Index)：
 * 1. [Line 18-35] exportProjectJSON() 完整專案結構下載為 .json 檔案
 * 2. [Line 37-55] importProjectJSON() 本地上傳讀取 .json 檔案與結構解析
 * 3. [Line 57-125] exportTasksCSV() 任務清單欄位映射、CSV 特殊字元跳脫、UTF-8 BOM 注入與下載
 * ============================================================================
 */

import { TASK_STATUS, TASK_PRIORITY } from './types.js';

export class ExportService {
  /**
   * Export full project data as JSON file
   */
  static exportProjectJSON(project) {
    if (!project) return;
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(project, null, 2));
    const downloadAnchor = document.createElement('a');
    const filename = `${project.title.replace(/[^a-zA-Z0-9_\u4e00-\u9fa5]/g, '_')}_備份_${new Date().toISOString().split('T')[0]}.json`;
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', filename);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  }

  /**
   * Import project from a JSON file
   */
  static importProjectJSON(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const project = JSON.parse(e.target.result);
          if (!project || !project.id || !project.title) {
            reject(new Error('檔案格式不相符，缺少必要的專案欄位。'));
            return;
          }
          resolve(project);
        } catch (err) {
          reject(new Error('無法解析 JSON 檔案內容，請確認格式。'));
        }
      };
      reader.onerror = () => reject(new Error('讀取檔案失敗'));
      reader.readAsText(file);
    });
  }

  /**
   * Export tasks as CSV with UTF-8 BOM
   */
  static exportTasksCSV(project) {
    if (!project || !project.tasks || project.tasks.length === 0) {
      throw new Error('此專案目前尚無任何任務可供匯出。');
    }

    const headers = [
      '任務標題',
      '所屬階段',
      '主責人',
      '協作者',
      '當前狀態',
      '優先度',
      '難度',
      '預估工時(hr)',
      '實際工時(hr)',
      '完成進度(%)',
      '截止日期',
      '卡關狀況與求助'
    ];

    const phaseMap = (project.phases || []).reduce((acc, p) => {
      acc[p.id] = p.title;
      return acc;
    }, {});

    const memberMap = (project.members || []).reduce((acc, m) => {
      acc[m.id] = m.name;
      return acc;
    }, {});

    const rows = project.tasks.map(t => {
      const statusLabel = Object.values(TASK_STATUS).find(s => s.key === t.status)?.label || t.status;
      const priorityLabel = Object.values(TASK_PRIORITY).find(p => p.key === t.priority)?.label || t.priority;
      const phaseTitle = phaseMap[t.phaseId] || '未分類階段';
      const assigneeName = memberMap[t.assigneeId] || '未指派';
      const collaboratorName = memberMap[t.collaboratorId] || '無';
      const blockerInfo = t.blocker ? `[卡關: ${t.blocker.reason}] 需協助: ${t.blocker.needHelpWith}` : '無';

      return [
        t.title,
        phaseTitle,
        assigneeName,
        collaboratorName,
        statusLabel,
        priorityLabel,
        t.difficulty,
        t.estimatedHours || 0,
        t.actualHours || 0,
        t.progress || 0,
        t.dueDate || '',
        blockerInfo
      ].map(field => `"${String(field || '').replace(/"/g, '""')}"`);
    });

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const downloadAnchor = document.createElement('a');
    const filename = `${project.title.replace(/[^a-zA-Z0-9_\u4e00-\u9fa5]/g, '_')}_任務清單_${new Date().toISOString().split('T')[0]}.csv`;
    downloadAnchor.setAttribute('href', url);
    downloadAnchor.setAttribute('download', filename);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    URL.revokeObjectURL(url);
  }
}
