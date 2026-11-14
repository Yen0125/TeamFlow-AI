/**
 * ============================================================================
 * 模組名稱：Toast 浮動微通知組件 (Toast Notifications)
 * 檔案路徑：js/ui/toast.js
 * 核心職責：動態生成淡色系輕量浮動警示通知（支援 Success、Warning、Danger、Info），
 *          控制微動畫滑入、定時自動淡出銷毀。
 * 
 * 區塊導航索引 (Block Navigation Index)：
 * 1. [Line 15-28] init() 單例 Toast 容器生成與 DOM 掛載
 * 2. [Line 30-55] show() 建立 Toast 節點、圖示映射、微動畫設定與延遲移除
 * 3. [Line 57-65] 快捷靜態呼叫 (Toast.success, Toast.warning, Toast.danger, Toast.info)
 * ============================================================================
 */

export class Toast {
  static container = null;

  static init() {
    if (!this.container) {
      let el = document.getElementById('toast-container');
      if (!el) {
        el = document.createElement('div');
        el.id = 'toast-container';
        el.className = 'toast-container';
        document.body.appendChild(el);
      }
      this.container = el;
    }
  }

  static show(message, type = 'info', duration = 3500) {
    this.init();

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;

    let icon = 'ℹ️';
    if (type === 'success') icon = '✓';
    else if (type === 'warning') icon = '⚠️';
    else if (type === 'danger') icon = '✕';

    toast.innerHTML = `
      <span class="toast-icon">${icon}</span>
      <div style="flex: 1;">${message}</div>
    `;

    this.container.appendChild(toast);

    setTimeout(() => {
      toast.style.animation = 'toastFadeOut 0.25s ease-in forwards';
      setTimeout(() => {
        toast.remove();
      }, 250);
    }, duration);
  }

  static success(msg, dur) { this.show(msg, 'success', dur); }
  static warning(msg, dur) { this.show(msg, 'warning', dur); }
  static danger(msg, dur) { this.show(msg, 'danger', dur); }
  static info(msg, dur) { this.show(msg, 'info', dur); }
}
