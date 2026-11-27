// 學習歷程紀錄器
// 每筆紀錄都會先存在瀏覽器（localStorage，可用「下載紀錄」匯出）；
// 若 js/config.js 有設定後端，也會自動上傳。斷線時先排隊，恢復連線後再補送，不會漏掉。
(function (global) {
  const CODE_KEY = 'ai-edu-code';
  const LOG_KEY = 'ai-edu-log';
  const OUTBOX_KEY = 'ai-edu-outbox'; // 還沒上傳成功的紀錄
  const PREV_KEY = 'ai-edu-prev-code'; // 換學號前的舊學號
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

  // 首頁的位置（實驗室頁面都在 modules/ 底下）
  const HOME = new URL('../index.html', location.href).href;

  // 學號旁的「更換學號」按鈕：回首頁重新輸入（同一台電腦換人用、或打錯學號時）
  function addChangeButton() {
    const who = document.querySelector('.who');
    if (!who || document.getElementById('changeCode')) return;
    const btn = document.createElement('button');
    btn.id = 'changeCode';
    btn.className = 'ghost';
    btn.textContent = '更換學號';
    btn.addEventListener('click', () => location.assign(HOME + '?switch=1&next=' + encodeURIComponent(currentPage())));
    const dl = document.getElementById('dl');
    dl ? who.insertBefore(btn, dl) : who.appendChild(btn);
  }
  function currentPage() {
    return 'modules/' + location.pathname.split('/').pop();
  }

  // 學號整理：全形轉半形、去空白、英文轉大寫（避免 b1234 和 B1234 被當成兩個人）
  function normalizeCode(s) {
    return String(s || '')
      .replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
      .replace(/\s+/g, '')
      .toUpperCase();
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

    // 實驗室頁面呼叫：還沒輸入學號就先回首頁輸入，輸入完會自動回到這一頁
    init(moduleName, onReady) {
      this.module = moduleName;
      if (!this.code) {
        location.replace(HOME + '?next=' + encodeURIComponent(currentPage()));
        return;
      }
      addChangeButton();
      const prev = load(PREV_KEY, null); // 剛從別的學號換過來的話，記下來方便追蹤
      try { localStorage.removeItem(PREV_KEY); } catch (e) {}
      this.log('session_start', prev && prev !== this.code ? { switched_from: prev } : {});
      onReady && onReady(this.code);
      showSync();
    },

    normalizeCode,

    // 首頁呼叫：設定學號
    setCode(code) {
      const c = normalizeCode(code);
      if (this.code && this.code !== c) save(PREV_KEY, this.code);
      this.code = c;
      save(CODE_KEY, c);
      return c;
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
