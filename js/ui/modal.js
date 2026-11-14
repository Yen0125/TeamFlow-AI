/**
 * ============================================================================
 * 模組名稱：模態彈窗生命週期管理器 (Modal Manager)
 * 檔案路徑：js/ui/modal.js
 * 核心職責：全域模態視窗的開啟 (open)、關閉 (close)、背景遮罩點擊關閉、
 *          ESC 鍵監聽退出，以及自動將焦點移動至第一項輸入框。
 * 
 * 區塊導航索引 (Block Navigation Index)：
 * 1. [Line 15-38] init() 全域點擊遮罩、ESC 鍵與 [data-modal-close] 事件監聽
 * 2. [Line 40-58] open() 顯示指定 Modal ID、鎖定 body 滾動、首個 input 自動 focus
 * 3. [Line 60-78] close() 與 closeAll() 隱藏彈窗並恢復頁面滾動
 * ============================================================================
 */

export class Modal {
  static activeModal = null;

  static init() {
    // Backdrop click listener to close
    document.addEventListener('click', (e) => {
      if (e.target.classList.contains('modal-backdrop')) {
        if (e.target.dataset.preventClose === 'true') return;
        this.closeAll();
      }
    });

    // Escape key listener
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.activeModal) {
        if (this.activeModal.dataset.preventClose === 'true') return;
        this.closeAll();
      }
    });

    // Close buttons listener
    document.addEventListener('click', (e) => {
      const closeBtn = e.target.closest('[data-modal-close]');
      if (closeBtn) {
        const modalBackdrop = closeBtn.closest('.modal-backdrop');
        if (modalBackdrop) {
          this.close(modalBackdrop.id);
        }
      }
    });
  }

  static open(modalId) {
    const modalEl = document.getElementById(modalId);
    if (!modalEl) {
      console.warn(`Modal element #${modalId} not found`);
      return;
    }
    modalEl.classList.add('open');
    this.activeModal = modalEl;
    document.body.style.overflow = 'hidden';

    // Focus first input if available
    const firstInput = modalEl.querySelector('input:not([type="hidden"]), textarea, select');
    if (firstInput) {
      setTimeout(() => firstInput.focus(), 100);
    }
  }

  static close(modalId) {
    const modalEl = document.getElementById(modalId);
    if (modalEl) {
      modalEl.classList.remove('open');
    }
    this.activeModal = null;
    document.body.style.overflow = '';
  }

  static closeAll() {
    document.querySelectorAll('.modal-backdrop.open').forEach(el => {
      el.classList.remove('open');
    });
    this.activeModal = null;
    document.body.style.overflow = '';
  }
}
