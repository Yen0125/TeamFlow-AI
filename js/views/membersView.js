/**
 * ============================================================================
 * 模組名稱：專案工作區 - 組員檔案與合作概況視圖 (Members & Collaboration View)
 * 檔案路徑：js/views/membersView.js
 * 核心職責：渲染組員檔案卡片 (五星技能等級、每週可用工時、個人學習成長目標、任務統計)、
 *          幕後隱形投入紀錄表 (Invisible Contributions: 除錯/排版/代審查/會議主持等) 與合作氣氛留言板。
 * 
 * 區塊導航索引 (Block Navigation Index)：
 * 1. [Line 20-55]  render() 成員統計數據預計算 (主責數、結案數、協作數、累計隱形工時)
 * 2. [Line 57-115] 組員檔案卡片網格 (.members-grid, 五星技能標籤、學習成長意願)
 * 3. [Line 117-175]幕後隱形投入紀錄表格 (.invisible-contrib-table, 記錄付出類別與工時)
 * 4. [Line 177-220]合作滿意度與協調事項留言板 (心情表情圖示與留言卡片)
 * 5. [Line 222-260]bindEvents() 新增組員、編輯檔案、登記隱形付出與填寫留言彈窗綁定
 * ============================================================================
 */

import { appState } from '../state.js';
import { INVISIBLE_CATEGORIES, formatDate } from '../types.js';
import { Modal } from '../ui/modal.js';
import { Toast } from '../ui/toast.js';

export class MembersView {
  static render(container) {
    if (!container) return;
    const project = appState.getActiveProject();

    if (!project) {
      container.innerHTML = `<div class="empty-state card"><p>請先選擇一個專案。</p></div>`;
      return;
    }

    const members = project.members || [];
    const tasks = project.tasks || [];
    const invisibles = project.invisibleContributions || [];
    const notes = project.collaborationNotes || [];

    // Calculate member assigned tasks
    const memberStats = members.map(m => {
      const primaryTasks = tasks.filter(t => t.assigneeId === m.id);
      const collabTasks = tasks.filter(t => t.collaboratorId === m.id);
      const completedTasks = primaryTasks.filter(t => t.status === 'done');
      const invisibleHours = invisibles
        .filter(inv => inv.memberId === m.id)
        .reduce((sum, inv) => sum + Number(inv.hours || 0), 0);

      return {
        member: m,
        primaryCount: primaryTasks.length,
        collabCount: collabTasks.length,
        completedCount: completedTasks.length,
        invisibleHours: Math.round(invisibleHours * 10) / 10
      };
    });

    const totalInvisibleHours = invisibles.reduce((sum, inv) => sum + Number(inv.hours || 0), 0);

    container.innerHTML = `
      <!-- Members Section Header -->
      <div class="flex-between" style="margin-bottom: 1.25rem;">
        <div>
          <h3>團隊組員檔案與專長管理</h3>
          <p style="font-size: 0.85rem;">透明化每位成員的專業技能等級、每週可用工時與成長學習意向</p>
        </div>
        <button class="btn btn-primary btn-sm" id="btn-add-member-modal">
          <span>+</span> 新增組員
        </button>
      </div>

      <!-- Members Grid -->
      <div class="members-grid">
        ${members.length === 0 ? `
          <div class="empty-state card col-span-12" style="grid-column: 1 / -1; padding: 2.5rem;">
            <div class="empty-state-icon">👥</div>
            <h3>目前尚無組員</h3>
            <p>點擊上方「新增組員」為小組團隊加入第一位夥伴！</p>
          </div>
        ` : ''}

        ${memberStats.map(({ member, primaryCount, collabCount, completedCount, invisibleHours }) => `
          <div class="member-card">
            <div class="member-card-header">
              <div class="avatar avatar-lg" style="background-color: ${member.avatarColor || '#6B8F77'}; color: white;">
                ${member.name.charAt(0)}
              </div>
              <div class="member-card-info" style="flex: 1;">
                <h4>${this.escapeHtml(member.name)}</h4>
                <p>${this.escapeHtml(member.role || '專案組員')} · 每週可用 ${member.weeklyCapacityHours || 15} hr</p>
              </div>
              <button class="btn btn-icon btn-sm btn-edit-member" data-member-id="${member.id}" title="編輯成員檔案">
                ✏️
              </button>
            </div>

            <!-- Skills -->
            <div>
              <div class="form-label" style="margin-bottom: 0.4rem;">
                <span>專長技能與等級</span>
              </div>
              <div class="skills-tags-wrap">
                ${(member.skills && member.skills.length > 0) ? member.skills.map(s => `
                  <span class="skill-tag">
                    <strong>${this.escapeHtml(s.name)}</strong>
                    <span style="color: var(--color-apricot);">${'★'.repeat(s.level || 3)}</span>
                  </span>
                `).join('') : '<span style="font-size: 0.75rem; color: var(--text-muted);">尚未登錄專長</span>'}
              </div>
            </div>

            <!-- Learning Goals -->
            <div>
              <div class="form-label" style="margin-bottom: 0.4rem;">
                <span>學習成長目標 (AI 推薦考量)</span>
              </div>
              <div style="font-size: 0.8rem; color: var(--color-lavender-dark); background: var(--color-lavender-light); padding: 0.4rem 0.6rem; border-radius: var(--radius-sm);">
                ${(member.learningGoals && member.learningGoals.length > 0) ? this.escapeHtml(member.learningGoals.join('、')) : '尚未設定'}
              </div>
            </div>

            <!-- Contribution stats summary -->
            <div style="margin-top: auto; padding-top: 0.75rem; border-top: 1px dashed var(--border-subtle); display: flex; justify-content: space-between; font-size: 0.75rem; color: var(--text-muted);">
              <span>主責 <strong>${primaryCount}</strong> (結案 ${completedCount})</span>
              <span>協作 <strong>${collabCount}</strong></span>
              <span style="color: var(--color-sage-dark);">幕後付出 <strong>${invisibleHours}</strong> hr</span>
            </div>
          </div>
        `).join('')}
      </div>

      <!-- Invisible Contributions Section -->
      <div class="card" style="margin-bottom: 2rem;">
        <div class="card-header">
          <div>
            <h3>幕後隱形投入紀錄 (Invisible Contributions)</h3>
            <p style="font-size: 0.825rem;">看見那些未被正式列為獨立任務的付出：除錯、排版美化、代審查、會議主持與情緒支持</p>
          </div>
          <button class="btn btn-secondary btn-sm" id="btn-add-invisible-modal">
            <span>✨</span> 登記隱形付出
          </button>
        </div>

        ${invisibles.length === 0 ? `
          <div style="text-align: center; padding: 2rem; color: var(--text-muted); font-size: 0.85rem;">
            尚無隱形付出記錄。隨時為隊友或自己登記幕後協同付出，讓每一次默默貢獻都被團隊看見！
          </div>
        ` : `
          <div style="overflow-x: auto;">
            <table class="invisible-contrib-table">
              <thead>
                <tr>
                  <th>貢獻成員</th>
                  <th>付出類別</th>
                  <th>詳細說明</th>
                  <th>投入工時</th>
                  <th>發生日期</th>
                </tr>
              </thead>
              <tbody>
                ${invisibles.map(inv => {
                  const m = members.find(mem => mem.id === inv.memberId);
                  const catLabel = INVISIBLE_CATEGORIES[inv.category] || inv.category;

                  return `
                    <tr>
                      <td>
                        <div style="display: flex; align-items: center; gap: 0.4rem;">
                          <div class="avatar avatar-sm" style="background-color: ${m ? m.avatarColor : '#6B8F77'}; color: white;">
                            ${m ? m.name.charAt(0) : '?'}
                          </div>
                          <strong>${m ? this.escapeHtml(m.name) : '未知成員'}</strong>
                        </div>
                      </td>
                      <td>
                        <span class="badge badge-sage" style="font-size: 0.725rem;">${catLabel}</span>
                      </td>
                      <td style="max-width: 400px; color: var(--text-main);">
                        ${this.escapeHtml(inv.description)}
                      </td>
                      <td>
                        <strong>${inv.hours} hr</strong>
                      </td>
                      <td style="color: var(--text-muted); font-size: 0.8rem;">
                        ${formatDate(inv.date)}
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>

      <!-- Collaboration Satisfaction & Coordination Notes -->
      <div class="card">
        <div class="card-header">
          <div>
            <h3>合作滿意度與協調事項回報</h3>
            <p style="font-size: 0.825rem;">即時交流小組氣氛與合作反思，防範溝通斷層</p>
          </div>
          <button class="btn btn-subtle btn-sm" id="btn-add-note-modal">
            <span>💬</span> 填寫協調留言
          </button>
        </div>

        <div style="display: flex; flex-direction: column; gap: 0.75rem;">
          ${notes.length === 0 ? `
            <div style="text-align: center; padding: 2rem; color: var(--text-muted); font-size: 0.85rem;">
              目前無協調留言。歡迎隨時發表合作感受或需要團隊一起討論的事項！
            </div>
          ` : notes.map(note => {
            const m = members.find(mem => mem.id === note.memberId);
            let sentimentIcon = '😊';
            if (note.sentiment === 'concerned') sentimentIcon = '😟';
            else if (note.sentiment === 'neutral') sentimentIcon = '😐';

            return `
              <div style="background: var(--bg-subtle); border-radius: var(--radius-md); padding: 0.85rem 1.15rem; font-size: 0.85rem;">
                <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 0.35rem;">
                  <div style="display: flex; align-items: center; gap: 0.45rem;">
                    <span>${sentimentIcon}</span>
                    <strong>${m ? this.escapeHtml(m.name) : '組員'}</strong>
                  </div>
                  <span style="font-size: 0.75rem; color: var(--text-muted);">${formatDate(note.date)}</span>
                </div>
                <div style="color: var(--text-secondary); line-height: 1.4;">${this.escapeHtml(note.content)}</div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;

    this.bindEvents(container);
  }

  static bindEvents(container) {
    // Add member modal
    const btnAddMember = container.querySelector('#btn-add-member-modal');
    if (btnAddMember) {
      btnAddMember.addEventListener('click', () => {
        window.openMemberModal();
      });
    }

    // Edit member buttons
    container.querySelectorAll('.btn-edit-member').forEach(btn => {
      btn.addEventListener('click', () => {
        const memberId = btn.dataset.memberId;
        const project = appState.getActiveProject();
        const member = (project.members || []).find(m => m.id === memberId);
        if (member) {
          window.openMemberModal(member);
        }
      });
    });

    // Add invisible contribution modal
    const btnAddInv = container.querySelector('#btn-add-invisible-modal');
    if (btnAddInv) {
      btnAddInv.addEventListener('click', () => {
        window.openInvisibleModal();
      });
    }

    // Add note modal
    const btnAddNote = container.querySelector('#btn-add-note-modal');
    if (btnAddNote) {
      btnAddNote.addEventListener('click', () => {
        window.openNoteModal();
      });
    }
  }

  static escapeHtml(str) {
    if (!str) return '';
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
}
