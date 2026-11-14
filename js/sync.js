/**
 * ============================================================================
 * 模組名稱：即時協同同步與邀請匯流排 (Sync Service)
 * 檔案路徑：js/sync.js
 * 核心職責：利用 BroadcastChannel 提供跨瀏覽器視窗/分頁的即時資料同步匯流排，
 *          並支援將專案結構編碼為 base64 邀請碼與 URL Hash 加入連結。
 * 
 * 區塊導航索引 (Block Navigation Index)：
 * 1. [Line 18-38]  init() 廣播通道與 Storage Event 跨分頁事件監聽初始化
 * 2. [Line 40-58]  subscribe() 與 notifyListeners() 發布/訂閱事件管理
 * 3. [Line 60-75]  broadcast() 跨視窗廣播訊息發送
 * 4. [Line 77-110] generateInviteData() 專案邀請代碼與分享網址封裝產生
 * 5. [Line 112-130]parseInviteData() 邀請碼解碼與結構驗證
 * 6. [Line 132-145]checkInviteUrlHash() 頁面載入時解析 URL #invite= 自動加入專案
 * ============================================================================
 */

import { StorageService } from './storage.js';

export class SyncService {
  static channel = null;
  static listeners = [];

  static init() {
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.channel = new BroadcastChannel('teamflow_collaboration_bus');
        this.channel.onmessage = (event) => {
          this.handleIncomingMessage(event.data);
        };
      } catch (e) {
        console.warn('BroadcastChannel not supported or error:', e);
      }
    }

    // Also fallback to localStorage storage event for older environments
    window.addEventListener('storage', (e) => {
      if (e.key === 'teamflow_v2_projects') {
        this.notifyListeners({ type: 'PROJECTS_UPDATED' });
      }
    });

    // Check URL hash for invite link on page load
    this.checkInviteUrlHash();
  }

  static subscribe(callback) {
    this.listeners.push(callback);
    return () => {
      this.listeners = this.listeners.filter(cb => cb !== callback);
    };
  }

  static notifyListeners(data) {
    this.listeners.forEach(cb => {
      try {
        cb(data);
      } catch (err) {
        console.error('Error in sync listener', err);
      }
    });
  }

  static broadcast(action, payload) {
    if (this.channel) {
      try {
        this.channel.postMessage({ action, payload, timestamp: Date.now() });
      } catch (e) {
        console.warn('Failed to broadcast message', e);
      }
    }
  }

  static handleIncomingMessage(msg) {
    if (!msg || !msg.action) return;
    this.notifyListeners(msg);
  }

  /**
   * Generates a sharable clean project invite code / link
   */
  static generateInviteData(project) {
    if (!project) return null;
    try {
      const code = project.inviteCode || (project.id ? `TF-${project.id.replace(/^proj_/, '').toUpperCase()}` : 'TF-INVITE');
      return {
        code,
        payload: code,
        url: `${window.location.origin}${window.location.pathname}#invite=${code}`
      };
    } catch (e) {
      console.error('Failed to generate invite data', e);
      return null;
    }
  }

  /**
   * Parse project from invite encoded string or code
   */
  static parseInviteData(encodedStr) {
    if (!encodedStr) return null;
    try {
      let raw = encodedStr.trim();
      if (raw.startsWith('%')) {
        try { raw = decodeURIComponent(raw); } catch (e) {}
      }
      try {
        const decoded = decodeURIComponent(atob(raw));
        const project = JSON.parse(decoded);
        if (project && project.id && project.title) {
          return project;
        }
      } catch (e) {
        // Not a base64 project JSON, it's a code
      }
      return { id: raw, code: raw };
    } catch (e) {
      console.error('Invalid invite payload', e);
      return null;
    }
  }

  static checkInviteUrlHash() {
    const hash = window.location.hash;
    if (hash && hash.startsWith('#invite=')) {
      const code = hash.replace('#invite=', '').trim();
      if (code) {
        history.replaceState(null, '', window.location.pathname);
        setTimeout(async () => {
          if (window.appState && typeof window.appState.joinProject === 'function') {
            try {
              await window.appState.joinProject(code);
            } catch (err) {
              console.warn('Auto join via invite URL failed:', err);
            }
          }
        }, 600);
      }
    }
  }
}
