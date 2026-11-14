/**
 * ============================================================================
 * 模組名稱：專案工作區 - 專案設定視圖控制器 (Settings View)
 * 檔案路徑：js/views/settingsView.js
 * 核心職責：專案基本資料修改 (名稱、目標說明、時程起訖、雙軌成果審核機制開關)、
 *          多人即時邀請碼與加入網址生成、資料備份與匯出 (JSON/CSV) 以及封存/刪除專案。
 * 
 * 區塊導航索引 (Block Navigation Index)：
 * 1. [Line 20-68]  render() 專案基本設定表單 (名稱、說明、日期、雙軌成果審核開關)
 * 2. [Line 70-98]  多人即時協同與邀請碼資訊卡片 (邀請代碼、加入網址一鍵複製)
 * 3. [Line 100-125]資料備份與還原卡片 (JSON 完整備份下載、CSV 任務清單匯出、JSON 還原)
 * 4. [Line 127-148]危險操作區卡片 (專案封存/解除封存切換、永久刪除專案)
 * 5. [Line 150-250]bindEvents() 表單儲存、複製連結、匯出 CSV/JSON、上傳還原與刪除確認
 * ============================================================================
 */

import { appState } from '../state.js';
import { ExportService } from '../export.js';
import { SyncService } from '../sync.js';
import { Toast } from '../ui/toast.js';

export class SettingsView {
  static render(container) {
    if (!container) return;
    const project = appState.getActiveProject();

    if (!project) {
      container.innerHTML = `<div class="empty-state card"><p>請先選擇一個專案。</p></div>`;
      return;
    }

    const inviteData = SyncService.generateInviteData(project);

    container.innerHTML = `
      <div style="max-width: 800px; margin: 0 auto; display: flex; flex-direction: column; gap: 1.5rem;">
        <!-- Basic Info Card -->
        <div class="card">
          <div class="card-header">
            <h3>專案基本資訊設定</h3>
          </div>

          <form id="form-project-settings">
            <div class="form-group">
              <label class="form-label">專案名稱</label>
              <input type="text" id="setting-title" class="form-input" value="${this.escapeHtml(project.title)}" required>
            </div>

            <div class="form-group">
              <label class="form-label">專案目標與簡要說明</label>
              <textarea id="setting-desc" class="form-textarea">${this.escapeHtml(project.description || '')}</textarea>
            </div>

            <div class="form-row">
              <div class="form-group">
                <label class="form-label">專案起始日</label>
                <input type="date" id="setting-start-date" class="form-input" value="${project.startDate || ''}">
              </div>
              <div class="form-group">
                <label class="form-label">專案截止日</label>
                <input type="date" id="setting-due-date" class="form-input" value="${project.dueDate || ''}">
              </div>
            </div>

            <div class="form-group" style="margin-top: 0.5rem; padding: 0.85rem; background: var(--bg-subtle); border-radius: var(--radius-md);">
              <label class="form-check">
                <input type="checkbox" id="setting-require-review" ${project.requireReview !== false ? 'checked' : ''}>
                <div>
                  <strong>啟用雙軌成果審查機制 (推薦)</strong>
                  <div style="font-size: 0.775rem; color: var(--text-muted); margin-top: 0.15rem;">
                    任務完成提交後須先進入「待審核」狀態，由組長或其他成員確認審核通過後才正式結案，避免交差了事與進度認知落差。
                  </div>
                </div>
              </label>
            </div>

            <div style="display: flex; justify-content: flex-end; margin-top: 1rem;">
              <button type="submit" class="btn btn-primary">
                儲存基本設定
              </button>
            </div>
          </form>
        </div>

        <!-- Collaboration & Share Invite Card -->
        <div class="card">
          <div class="card-header">
            <div>
              <h3>多人即時協同與邀請代碼</h3>
              <p style="font-size: 0.825rem;">在同裝置多視窗或將邀請碼分享給其他組員，即時同步專案內容</p>
            </div>
          </div>

          <div class="form-group">
            <label class="form-label">專案邀請代碼</label>
            <div style="display: flex; gap: 0.5rem;">
              <input type="text" readonly id="input-invite-code" class="form-input" style="font-family: monospace; font-weight: 600; letter-spacing: 0.5px; background: var(--bg-subtle);" value="${inviteData ? inviteData.code : '產生中...'}">
              <button class="btn btn-secondary" id="btn-copy-invite-code">
                複製邀請碼
              </button>
            </div>
          </div>

          <div class="form-group">
            <label class="form-label">快速加入連結</label>
            <div style="display: flex; gap: 0.5rem;">
              <input type="text" readonly id="input-invite-url" class="form-input" style="font-size: 0.8rem; background: var(--bg-subtle);" value="${inviteData ? inviteData.url : ''}">
              <button class="btn btn-secondary" id="btn-copy-invite-link">
                複製連結
              </button>
            </div>
          </div>
        </div>

        <!-- Backup & Export Card -->
        <div class="card">
          <div class="card-header">
            <div>
              <h3>專案資料備份與匯出</h3>
              <p style="font-size: 0.825rem;">隨時將完整的專案與任務資料保存至本地，支援離線保存與跨環境還原</p>
            </div>
          </div>

          <div style="display: flex; gap: 0.75rem; flex-wrap: wrap;">
            <button class="btn btn-secondary" id="btn-export-json">
              <span>📥</span> 下載 JSON 完整備份
            </button>
            <button class="btn btn-secondary" id="btn-export-csv">
              <span>📊</span> 匯出任務清單 (CSV)
            </button>
            <label class="btn btn-subtle" style="cursor: pointer; margin: 0;">
              <span>📤</span> 匯入 JSON 備份檔還原
              <input type="file" id="input-import-json" accept=".json" style="display: none;">
            </label>
          </div>
        </div>

        <!-- Danger Zone Card -->
        <div class="card" style="border-color: rgba(var(--color-rose-rgb), 0.3);">
          <div class="card-header">
            <h3 style="color: var(--color-rose-dark);">危險操作區</h3>
          </div>
          <p style="font-size: 0.85rem; margin-bottom: 1rem;">
            封存後的專案將移至專案總覽的已封存區，任務將呈現唯讀；刪除專案將永久移除所有任務與紀錄，請審慎執行。
          </p>

          <div style="display: flex; gap: 0.75rem;">
            <button class="btn btn-secondary" id="btn-toggle-archive">
              ${project.status === 'archived' ? '解鎖並解除封存' : '📦 封存此專案'}
            </button>
            <button class="btn btn-danger" id="btn-delete-project">
              🗑️ 永久刪除專案
            </button>
          </div>
        </div>
      </div>
    `;

    this.bindEvents(container, project);
  }

  static bindEvents(container, project) {
    // Form submit
    const form = container.querySelector('#form-project-settings');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        project.title = container.querySelector('#setting-title').value.trim();
        project.description = container.querySelector('#setting-desc').value.trim();
        project.startDate = container.querySelector('#setting-start-date').value;
        project.dueDate = container.querySelector('#setting-due-date').value;
        project.requireReview = container.querySelector('#setting-require-review').checked;

        appState.updateProject(project);
        Toast.success('專案設定已更新！');
      });
    }

    // Copy invite code
    const btnCopyCode = container.querySelector('#btn-copy-invite-code');
    if (btnCopyCode) {
      btnCopyCode.addEventListener('click', () => {
        const inputCode = container.querySelector('#input-invite-code');
        const inviteData = SyncService.generateInviteData(project);
        const codeToCopy = inputCode?.value || inviteData?.code || '';
        if (codeToCopy) {
          navigator.clipboard.writeText(codeToCopy).then(() => {
            Toast.success(`專案邀請代碼已複製：${codeToCopy}`);
          }).catch(() => {
            if (inputCode) inputCode.select();
            Toast.info(`邀請代碼：${codeToCopy}`);
          });
        }
      });
    }

    // Copy invite link
    const btnCopyLink = container.querySelector('#btn-copy-invite-link');
    if (btnCopyLink) {
      btnCopyLink.addEventListener('click', () => {
        const inputUrl = container.querySelector('#input-invite-url');
        if (inputUrl && inputUrl.value) {
          navigator.clipboard.writeText(inputUrl.value).then(() => {
            Toast.success('邀請加入連結已複製到剪貼簿！');
          }).catch(() => {
            inputUrl.select();
            Toast.info('請手動選取並複製網址！');
          });
        }
      });
    }

    // Export JSON
    const btnExportJSON = container.querySelector('#btn-export-json');
    if (btnExportJSON) {
      btnExportJSON.addEventListener('click', () => {
        ExportService.exportProjectJSON(project);
        Toast.success('JSON 備份檔已開始下載！');
      });
    }

    // Export CSV
    const btnExportCSV = container.querySelector('#btn-export-csv');
    if (btnExportCSV) {
      btnExportCSV.addEventListener('click', () => {
        try {
          ExportService.exportTasksCSV(project);
          Toast.success('CSV 任務清單匯出成功！');
        } catch (err) {
          Toast.warning(err.message);
        }
      });
    }

    // Import JSON
    const inputImportJSON = container.querySelector('#input-import-json');
    if (inputImportJSON) {
      inputImportJSON.addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        try {
          const importedProject = await ExportService.importProjectJSON(file);
          appState.addProject(importedProject);
          Toast.success(`成功還原專案：「${importedProject.title}」！`);
        } catch (err) {
          Toast.danger(err.message);
        }
      });
    }

    // Archive toggle
    const btnArchive = container.querySelector('#btn-toggle-archive');
    if (btnArchive) {
      btnArchive.addEventListener('click', () => {
        const isArchived = project.status === 'archived';
        project.status = isArchived ? 'active' : 'archived';
        appState.updateProject(project);
        Toast.info(isArchived ? '專案已重新啟動為進行中' : '專案已封存');
        this.render(container);
      });
    }

    // Delete project
    const btnDelete = container.querySelector('#btn-delete-project');
    if (btnDelete) {
      btnDelete.addEventListener('click', () => {
        if (confirm(`確定要永久刪除專案「${project.title}」嗎？此操作不可逆！`)) {
          appState.deleteProject(project.id);
          Toast.success('專案已刪除');
          appState.setCurrentView('projects');
        }
      });
    }
  }

  static escapeHtml(str) {
    if (!str) return '';
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
}
