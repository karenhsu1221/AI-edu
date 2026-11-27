// 學習歷程紀錄器
// 每筆紀錄都會先存在瀏覽器（localStorage，可用「下載紀錄」匯出）；
// 若 js/config.js 有設定後端，也會自動上傳。斷線時先排隊，恢復連線後再補送，不會漏掉。
(function (global) {
  const CODE_KEY = 'ai-edu-code';
  const LOG_KEY = 'ai-edu-log';
  const OUTBOX_KEY = 'ai-edu-outbox'; // 還沒上傳成功的紀錄
  const BATCH = 50;
  const cfg = global.AI_EDU_CONFIG || {};
  const remote = cfg.backend === 'supabase' && cfg.supabaseUrl && cfg.supabaseKey;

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
  function uuid() {
    if (global.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
    });
  }

  // ---------- 上傳到 Supabase（PostgreSQL） ----------
  const outbox = load(OUTBOX_KEY, []);
  let sending = false, timer = null, failed = false;

  function headers() {
    const h = { apikey: cfg.supabaseKey, 'Content-Type': 'application/json', Prefer: 'return=minimal' };
    if (cfg.supabaseKey.startsWith('eyJ')) h.Authorization = 'Bearer ' + cfg.supabaseKey; // 舊版 anon key
    return h;
  }
  function toRow(ev) {
    return { event_id: ev.id, client_time: ev.time, code: ev.code, module: ev.module, action: ev.action, detail: ev.detail };
  }
  function post(rows, keepalive) {
    return fetch(cfg.supabaseUrl.replace(/\/$/, '') + '/rest/v1/events', {
      method: 'POST', headers: headers(), body: JSON.stringify(rows), keepalive: !!keepalive,
    });
  }

  async function flush(keepalive) {
    if (!remote || sending || !outbox.length) return showSync();
    if (!navigator.onLine) { failed = true; return showSync(); }
    sending = true;
    showSync();
    const batch = outbox.slice(0, BATCH);
    try {
      let res = await post(batch.map(toRow), keepalive);
      // 409 = 這批裡有已經送過的紀錄（上次送出後沒收到回應）。改成一筆一筆送，重複的直接略過。
      // 網頁的金鑰沒有讀取權限，所以不能用資料庫的「略過重複」功能，只能這樣處理。
      if (res.status === 409) {
        for (const ev of batch) {
          const r = await post([toRow(ev)], keepalive);
          if (!r.ok && r.status !== 409) { res = r; break; }
          res = r.status === 409 ? new Response(null, { status: 201 }) : r;
        }
      }
      if (res.ok || (res.status >= 400 && res.status < 500 && ![401, 403, 408, 429].includes(res.status))) {
        // 成功；或資料格式被資料庫拒絕（重送也不會成功），從待上傳移除，本機仍保留一份
        if (!res.ok) console.warn('學習紀錄被資料庫拒絕：', res.status, await res.text());
        outbox.splice(0, batch.length);
        save(OUTBOX_KEY, outbox);
        failed = false;
      } else {
        failed = true;
        console.warn('學習紀錄上傳失敗，稍後重試：', res.status);
      }
    } catch (e) {
      failed = true;
    }
    sending = false;
    showSync();
    if (outbox.length && !failed) flush(keepalive);
  }
  function scheduleFlush() {
    clearTimeout(timer);
    timer = setTimeout(flush, 1500);
  }

  // 右上角的小字：讓老師和學生知道紀錄有沒有送出
  function showSync() {
    if (!remote) return;
    let el = document.getElementById('sync');
    if (!el) {
      const who = document.querySelector('.who');
      if (!who) return;
      el = document.createElement('span');
      el.id = 'sync';
      el.style.marginRight = '14px';
      who.prepend(el);
    }
    if (!outbox.length) { el.textContent = '☁ 紀錄已上傳'; el.style.color = '#2a8a4a'; }
    else if (failed) { el.textContent = `⚠ 尚未連線，${outbox.length} 筆待上傳`; el.style.color = '#b00020'; }
    else { el.textContent = '☁ 上傳中…'; el.style.color = ''; }
  }

  // 代碼旁的「更換代碼」按鈕：同一台電腦換人使用、或輸入錯誤時用
  function addChangeButton() {
    const who = document.querySelector('.who');
    if (!who || document.getElementById('changeCode')) return;
    const btn = document.createElement('button');
    btn.id = 'changeCode';
    btn.className = 'ghost';
    btn.textContent = '更換代碼';
    btn.addEventListener('click', () => Logger.askCode(Logger.code));
    const dl = document.getElementById('dl');
    dl ? who.insertBefore(btn, dl) : who.appendChild(btn);
  }

  if (remote) {
    setInterval(() => flush(), 20000);
    global.addEventListener('online', () => flush());
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(true); });
  }

  const Logger = {
    code: load(CODE_KEY, null),
    module: null,
    events: load(LOG_KEY, []),

    // 顯示匿名代碼輸入框；這台電腦輸入過則直接沿用（可按「更換代碼」重新輸入）
    init(moduleName, onReady) {
      this.module = moduleName;
      this.onReady = onReady;
      addChangeButton();
      if (this.code) {
        this.log('session_start');
        onReady && onReady(this.code);
        showSync();
        return;
      }
      this.askCode();
    },

    askCode(oldCode) {
      const overlay = document.createElement('div');
      overlay.className = 'code-overlay';
      overlay.innerHTML =
        '<form class="code-box"><h2>請輸入你的匿名代碼</h2>' +
        '<p>代碼由老師發放，只用來對應研究資料，不會記錄你的姓名。</p>' +
        '<input name="code" autocomplete="off" required maxlength="32" placeholder="例如 A07" />' +
        '<button type="submit">開始</button>' +
        (oldCode ? ' <button type="button" class="ghost" data-cancel>取消</button>' : '') +
        '</form>';
      document.body.appendChild(overlay);
      const form = overlay.querySelector('form');
      form.code.focus();
      form.querySelector('[data-cancel]')?.addEventListener('click', () => overlay.remove());
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const code = form.code.value.trim();
        if (!code) return;
        if (oldCode && code !== oldCode) this.log('code_change', { to: code }); // 記在舊代碼名下
        this.code = code;
        save(CODE_KEY, this.code);
        overlay.remove();
        this.log('session_start');
        this.onReady && this.onReady(this.code);
        showSync();
      });
    },

    log(action, detail) {
      const ev = {
        id: uuid(),
        code: this.code,
        module: this.module,
        time: new Date().toISOString(),
        action,
        detail: detail || {},
      };
      this.events.push(ev);
      save(LOG_KEY, this.events);
      if (remote && ev.code) {
        outbox.push(ev);
        save(OUTBOX_KEY, outbox);
        scheduleFlush();
      }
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
