// 學習歷程紀錄器
// 目前先存在瀏覽器（localStorage），並可下載 JSON；之後再改送到 Google Sheet 或 Firebase。
(function (global) {
  const CODE_KEY = 'ai-edu-code';
  const LOG_KEY = 'ai-edu-log';

  function load(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v ? JSON.parse(v) : fallback;
    } catch (e) {
      return fallback;
    }
  }
  function save(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      /* 無痕模式等情況下無法儲存，紀錄仍保留在記憶體中 */
    }
  }

  const Logger = {
    code: load(CODE_KEY, null),
    module: null,
    events: load(LOG_KEY, []),

    // 顯示匿名代碼輸入框；已輸入過則直接開始
    init(moduleName, onReady) {
      this.module = moduleName;
      if (this.code) {
        this.log('session_start');
        onReady && onReady(this.code);
        return;
      }
      const overlay = document.createElement('div');
      overlay.className = 'code-overlay';
      overlay.innerHTML =
        '<form class="code-box"><h2>請輸入你的匿名代碼</h2>' +
        '<p>代碼由老師發放，只用來對應研究資料，不會記錄你的姓名。</p>' +
        '<input name="code" autocomplete="off" required placeholder="例如 A07" />' +
        '<button type="submit">開始</button></form>';
      document.body.appendChild(overlay);
      const form = overlay.querySelector('form');
      form.code.focus();
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        this.code = form.code.value.trim();
        save(CODE_KEY, this.code);
        overlay.remove();
        this.log('session_start');
        onReady && onReady(this.code);
      });
    },

    log(action, detail) {
      const ev = {
        code: this.code,
        module: this.module,
        time: new Date().toISOString(),
        action,
        detail: detail || {},
      };
      this.events.push(ev);
      save(LOG_KEY, this.events);
    },

    download() {
      const blob = new Blob([JSON.stringify(this.events, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `log-${this.code || 'unknown'}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
    },

    reset() {
      this.code = null;
      this.events = [];
      try {
        localStorage.removeItem(CODE_KEY);
        localStorage.removeItem(LOG_KEY);
      } catch (e) {}
    },
  };

  global.Logger = Logger;
})(window);
