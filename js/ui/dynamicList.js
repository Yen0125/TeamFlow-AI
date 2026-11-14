/**
 * ============================================================================
 * 模組名稱：動態互動式清單元件管理器 (Dynamic Interactive List Component)
 * 檔案路徑：js/ui/dynamicList.js
 * 核心職責：廢棄手動逗號/分號格式輸入，提供一鍵「＋」新增項目與「－」移除項目之
 *          動態互動方框元件，支援純文字標籤與專長五星評級兩種模式。
 * 
 * 區塊導航索引 (Block Navigation Index)：
 * 1. [Line 20-45]  constructor() 實例初始化、參數設定與容器綁定
 * 2. [Line 47-85]  render() 渲染「輸入列 (Input + ＋按鈕)」與「已加入項目清單 (帶 －按鈕)」
 * 3. [Line 87-140] bindEvents() 監聽 ＋ 按鈕點擊、Enter 鍵快捷新增與 － 刪除按鈕
 * 4. [Line 142-180]getItems() 與 setItems() 資料存取與回傳 (支援標準陣列與物件格式)
 * ============================================================================
 */

export class DynamicList {
  /**
   * @param {Object} options
   * @param {HTMLElement} options.container - 欲掛載的 DOM 容器
   * @param {string} [options.placeholder] - 輸入框預設提示文字
   * @param {'text'|'skill'} [options.type='text'] - 元件模式 ('text' 為單純文字/標籤，'skill' 附帶 1~5 星級評等)
   * @param {Array} [options.initialItems=[]] - 初始項目陣列
   * @param {string} [options.itemPrefix='•'] - 項目開頭符號
   * @param {Function} [options.onChange] - 當項目增刪時的回呼函式
   */
  constructor(options) {
    this.container = options.container;
    this.placeholder = options.placeholder || '請輸入項目名稱...';
    this.type = options.type || 'text';
    this.itemPrefix = options.itemPrefix || '•';
    this.onChange = options.onChange || null;
    this.items = [];

    if (Array.isArray(options.initialItems)) {
      this.setItems(options.initialItems, false);
    } else {
      this.render();
    }
  }

  render() {
    if (!this.container) return;

    this.container.innerHTML = `
      <div class="dynamic-list-wrapper">
        <!-- Input Row with ＋ Button -->
        <div class="dynamic-list-input-row">
          <input type="text" class="form-input dynamic-list-input" placeholder="${this.escapeHtml(this.placeholder)}">
          ${this.type === 'skill' ? `
            <select class="form-select dynamic-list-skill-level" style="width: 155px; flex-shrink: 0; font-size: 0.85rem;">
              <option value="5">★★★★★ (5星)</option>
              <option value="4" selected>★★★★☆ (4星)</option>
              <option value="3">★★★☆☆ (3星)</option>
              <option value="2">★★☆☆☆ (2星)</option>
              <option value="1">★☆☆☆☆ (1星)</option>
            </select>
          ` : ''}
          <button type="button" class="btn-dynamic-add" title="新增此項目" aria-label="新增此項目">
            <span style="font-size: 1.15rem; line-height: 1; font-weight: 700;">＋</span>
          </button>
        </div>

        <!-- Added Items List (Each with － Button) -->
        <div class="dynamic-list-items">
          ${this.items.length === 0 ? `
            <div class="dynamic-list-empty">尚無項目，請於上方輸入後點擊「＋」新增</div>
          ` : this.items.map((item, idx) => this.renderItem(item, idx)).join('')}
        </div>
      </div>
    `;

    this.bindEvents();
  }

  renderItem(item, index) {
    if (this.type === 'skill') {
      const name = typeof item === 'object' ? item.name : item;
      const level = typeof item === 'object' ? (Number(item.level) || 3) : 3;
      const stars = '★'.repeat(level) + '☆'.repeat(5 - level);
      return `
        <div class="dynamic-list-item" data-index="${index}">
          <div class="dynamic-list-item-content">
            <span class="dynamic-list-item-bullet">${this.itemPrefix}</span>
            <span class="dynamic-list-item-text" style="font-weight: 600;">${this.escapeHtml(name)}</span>
            <span class="skill-stars-badge" style="color: var(--color-apricot); font-size: 0.825rem; margin-left: 0.4rem;">${stars}</span>
          </div>
          <button type="button" class="btn-dynamic-remove" data-remove-index="${index}" title="按此刪除" aria-label="刪除">
            <span style="font-size: 1.15rem; line-height: 1; font-weight: 700;">－</span>
          </button>
        </div>
      `;
    }

    const text = typeof item === 'string' ? item : (item.title || item.name || JSON.stringify(item));
    return `
      <div class="dynamic-list-item" data-index="${index}">
        <div class="dynamic-list-item-content">
          <span class="dynamic-list-item-bullet">${this.itemPrefix}</span>
          <span class="dynamic-list-item-text">${this.escapeHtml(text)}</span>
        </div>
        <button type="button" class="btn-dynamic-remove" data-remove-index="${index}" title="按此刪除" aria-label="刪除">
          <span style="font-size: 1.15rem; line-height: 1; font-weight: 700;">－</span>
        </button>
      </div>
    `;
  }

  bindEvents() {
    const inputEl = this.container.querySelector('.dynamic-list-input');
    const addBtn = this.container.querySelector('.btn-dynamic-add');
    const levelSelect = this.container.querySelector('.dynamic-list-skill-level');

    const handleAdd = () => {
      const val = inputEl.value.trim();
      if (!val) {
        inputEl.focus();
        return;
      }

      if (this.type === 'skill') {
        const level = Number(levelSelect?.value || 3);
        // If skill already exists, update level or skip duplicate
        const existingIdx = this.items.findIndex(it => (typeof it === 'object' ? it.name : it).toLowerCase() === val.toLowerCase());
        if (existingIdx >= 0) {
          this.items[existingIdx] = { name: val, level };
        } else {
          this.items.push({ name: val, level });
        }
      } else {
        // Plain text: avoid exact duplicate
        if (!this.items.includes(val)) {
          this.items.push(val);
        }
      }

      this.render();
      if (this.onChange) this.onChange(this.getItems());

      // Focus input again for seamless multi-item input
      const newInput = this.container.querySelector('.dynamic-list-input');
      if (newInput) newInput.focus();
    };

    if (addBtn) {
      addBtn.addEventListener('click', (e) => {
        e.preventDefault();
        handleAdd();
      });
    }

    if (inputEl) {
      inputEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          handleAdd();
        }
      });
    }

    // Remove buttons
    this.container.querySelectorAll('.btn-dynamic-remove').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const idx = Number(btn.dataset.removeIndex);
        if (!isNaN(idx) && idx >= 0 && idx < this.items.length) {
          this.items.splice(idx, 1);
          this.render();
          if (this.onChange) this.onChange(this.getItems());
        }
      });
    });
  }

  getItems() {
    return [...this.items];
  }

  setItems(newItems, triggerChange = true) {
    if (!Array.isArray(newItems)) {
      this.items = [];
    } else {
      this.items = newItems.filter(Boolean);
    }
    this.render();
    if (triggerChange && this.onChange) {
      this.onChange(this.getItems());
    }
  }

  escapeHtml(str) {
    if (typeof str !== 'string') return String(str || '');
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
}
