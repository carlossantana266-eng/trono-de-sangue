(function () {
  'use strict';

  if (window.__TDS_ONLINE_LOADED__) return;
  window.__TDS_ONLINE_LOADED__ = true;

  var DEFAULT_SERVER_URL = 'https://trono-de-sangue.onrender.com';
  var KEY_URL = 'tds_online_url';
  var KEY_TOKEN = 'tds_online_token';

  var FALLBACK_CATALOG_BRL = {
    brl_1000: { label: '1.000 Ouro Real', amountCents: 490, gold: 1000 },
    brl_5000: { label: '5.000 Ouro Real', amountCents: 1990, gold: 5000 },
    brl_15000: { label: '15.000 Ouro Real + VIP', amountCents: 4990, gold: 15000, vip: true }
  };

  var SOCIAL_META = [
    { id: 'google', label: 'Google', icon: 'G', cls: 'tdso-soc-google', envHint: 'GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET' },
    { id: 'discord', label: 'Discord', icon: '◈', cls: 'tdso-soc-discord', envHint: 'DISCORD_CLIENT_ID e DISCORD_CLIENT_SECRET' },
    { id: 'github', label: 'GitHub', icon: '⌘', cls: 'tdso-soc-github', envHint: 'GITHUB_CLIENT_ID e GITHUB_CLIENT_SECRET' }
  ];

  var state = {
    url: cleanUrl(readStorage(KEY_URL)) || DEFAULT_SERVER_URL,
    token: readStorage(KEY_TOKEN) || '',
    connected: false,
    connecting: false,
    pagbankReady: false,
    oauth: { google: false, discord: false, github: false },
    user: null,
    catalogBrl: FALLBACK_CATALOG_BRL,
    chat: [],
    ranking: [],
    tab: 'chat',
    open: false,
    statusText: 'Pronto para ligar ao servidor.',
    statusKind: 'info',
    chatPollTimer: null,
    busyPix: false,
    pixOrder: null,
    lastKnownEmail: '',
    lastGoldBeforePix: null,
    lastVipBeforePix: null,
    pendingHashMsg: null
  };

  var els = {};

  function readStorage(key) {
    try { return window.localStorage.getItem(key) || ''; } catch (_) { return ''; }
  }

  function writeStorage(key, val) {
    try {
      if (val) window.localStorage.setItem(key, val);
      else window.localStorage.removeItem(key);
    } catch (_) {}
  }

  function cleanUrl(u) {
    return String(u || '').trim().replace(/\/+$/, '');
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatBRL(cents) {
    var val = (Number(cents) || 0) / 100;
    try {
      return val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    } catch (_) {
      return 'R$ ' + val.toFixed(2).replace('.', ',');
    }
  }

  function formatNum(n) {
    var v = Number(n) || 0;
    try { return v.toLocaleString('pt-BR'); } catch (_) { return String(v); }
  }

  function formatTime(ts) {
    if (!ts) return '';
    try {
      var d = new Date(ts);
      var hh = String(d.getHours()).padStart(2, '0');
      var mm = String(d.getMinutes()).padStart(2, '0');
      return hh + ':' + mm;
    } catch (_) { return ''; }
  }

  function formatCpfInput(val) {
    var d = String(val || '').replace(/\D/g, '').slice(0, 11);
    if (d.length > 9) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{1,2})/, '$1.$2.$3-$4');
    if (d.length > 6) return d.replace(/(\d{3})(\d{3})(\d{1,3})/, '$1.$2.$3');
    if (d.length > 3) return d.replace(/(\d{3})(\d{1,3})/, '$1.$2');
    return d;
  }

  function setStatus(text, kind) {
    state.statusText = text;
    state.statusKind = kind || 'info';
    if (!els.status) return;
    els.status.textContent = text;
    els.status.className = 'tdso-status tdso-status-' + state.statusKind;
  }

  function updateFab() {
    if (!els.fab) return;
    var dotClass = state.connected ? 'ok' : (state.connecting ? 'wait' : 'off');
    els.fab.innerHTML = '<span class="tdso-dot ' + dotClass + '"></span><span>🌐 Online</span>';
    repositionFab();
  }

  function repositionFab() {
    if (!els.fab) return;
    var hasAdm = false;
    var buttons = document.querySelectorAll('button, a');
    for (var i = 0; i < buttons.length; i++) {
      var b = buttons[i];
      if (b === els.fab || (els.overlay && els.overlay.contains(b))) continue;
      var txt = (b.textContent || '').trim().toUpperCase();
      if (txt === 'ADM') {
        var r = b.getBoundingClientRect();
        if (r.width > 0 && r.height > 0 && r.left < 160 && r.bottom > window.innerHeight - 170) {
          hasAdm = true;
          break;
        }
      }
    }
    els.fab.style.bottom = hasAdm ? '124px' : '78px';
  }

  function consumeHashReturn() {
    var h = window.location.hash || '';
    if (h.indexOf('tdso_token=') === -1 && h.indexOf('tdso_err=') === -1) return;
    var raw = h.replace(/^#/, '');
    var params = {};
    raw.split('&').forEach(function (part) {
      var eq = part.indexOf('=');
      if (eq !== -1) {
        params[decodeURIComponent(part.slice(0, eq))] = decodeURIComponent(part.slice(eq + 1));
      }
    });
    if (window.history && typeof window.history.replaceState === 'function') {
      window.history.replaceState(null, document.title, window.location.pathname + window.location.search);
    } else {
      window.location.hash = '';
    }
    if (params.tdso_token) {
      state.token = params.tdso_token;
      writeStorage(KEY_TOKEN, state.token);
      state.pendingHashMsg = {
        text: params.tdso_new === '1' ? 'Conta criada via rede social!' : 'Login social concluído!',
        kind: 'ok',
        openAccount: true
      };
    } else if (params.tdso_err) {
      state.pendingHashMsg = {
        text: params.tdso_err,
        kind: 'err',
        openAccount: true
      };
    }
  }

  function apiFetch(path, options, timeoutMs) {
    options = options || {};
    var headers = Object.assign({}, options.headers || {});
    if (options.body && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    if (state.token && !headers.Authorization) {
      headers.Authorization = 'Bearer ' + state.token;
    }

    var controller = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = null;
    var wakeTimer = null;
    if (controller) {
      timer = setTimeout(function () { controller.abort(); }, timeoutMs || 65000);
    }
    if (options.showWakeHint) {
      wakeTimer = setTimeout(function () {
        setStatus('Acordando servidor no Render (pode levar ~60s)...', 'warn');
      }, 3200);
    }

    var fetchOpts = {
      method: options.method || 'GET',
      headers: headers
    };
    if (options.body !== undefined) {
      fetchOpts.body = typeof options.body === 'string' ? options.body : JSON.stringify(options.body);
    }
    if (controller) fetchOpts.signal = controller.signal;

    return fetch(state.url + path, fetchOpts)
      .then(function (res) {
        return res.text().then(function (raw) {
          var data = {};
          if (raw) {
            try { data = JSON.parse(raw); } catch (_) { data = { error: raw }; }
          }
          if (!res.ok) {
            var errMsg = data.error || ('HTTP ' + res.status);
            if (data.detail && Array.isArray(data.detail.error_messages) && data.detail.error_messages[0]) {
              var pb = data.detail.error_messages[0];
              errMsg += ': ' + (pb.description || pb.error || pb.parameter_name || '');
            }
            var err = new Error(errMsg);
            err.status = res.status;
            err.data = data;
            throw err;
          }
          return data;
        });
      })
      .catch(function (err) {
        if (err && err.name === 'AbortError') {
          throw new Error('Tempo esgotado ao contactar o servidor. Tente novamente.');
        }
        throw err;
      })
      .finally(function () {
        if (timer) clearTimeout(timer);
        if (wakeTimer) clearTimeout(wakeTimer);
      });
  }

  function handleAuthError(err) {
    if (err && err.status === 401 && state.token) {
      state.token = '';
      state.user = null;
      state.pixOrder = null;
      writeStorage(KEY_TOKEN, '');
      renderAccount();
      renderChatComposer();
    }
  }

  function connectServer(silent) {
    var inputUrl = els.urlInput ? cleanUrl(els.urlInput.value) : state.url;
    if (!inputUrl) {
      setStatus('Informe a URL do backend no Render.', 'err');
      return Promise.resolve(false);
    }
    if (!/^https?:\/\/.+/i.test(inputUrl)) {
      setStatus('A URL deve começar com https:// ou http://', 'err');
      return Promise.resolve(false);
    }

    state.url = inputUrl;
    writeStorage(KEY_URL, state.url);
    if (els.urlInput) els.urlInput.value = state.url;

    state.connecting = true;
    updateFab();
    if (!silent) setStatus('Conectando ao servidor...', 'info');

    return apiFetch('/health', { showWakeHint: !silent }, 65000)
      .then(function (data) {
        state.connected = !!data.ok;
        state.connecting = false;
        state.pagbankReady = !!data.pagbankReady;
        if (data.oauth && typeof data.oauth === 'object') {
          state.oauth = {
            google: !!data.oauth.google,
            discord: !!data.oauth.discord,
            github: !!data.oauth.github
          };
        }
        updateFab();
        if (!silent) {
          setStatus(
            state.pagbankReady ? 'Conectado ✅ (Pix pronto)' : 'Conectado ✅',
            'ok'
          );
        }
        var tasks = [loadChat(true), loadRanking(true)];
        if (state.token) tasks.push(loadState(true));
        return Promise.all(tasks).then(function () {
          renderAccount();
          return true;
        });
      })
      .catch(function (err) {
        state.connected = false;
        state.connecting = false;
        updateFab();
        setStatus('Falha ao ligar: ' + err.message, 'err');
        return false;
      });
  }

  function loadState(silent) {
    if (!state.token) return Promise.resolve(null);
    return apiFetch('/api/state', {}, 25000)
      .then(function (data) {
        if (data.user) {
          state.user = data.user;
          if (data.user.email && !state.lastKnownEmail) {
            state.lastKnownEmail = data.user.email;
          }
        }
        if (data.catalogBrl && typeof data.catalogBrl === 'object') {
          state.catalogBrl = data.catalogBrl;
        }
        renderAccount();
        renderChatComposer();
        return data;
      })
      .catch(function (err) {
        handleAuthError(err);
        if (!silent) setStatus('Erro ao atualizar conta: ' + err.message, 'err');
        return null;
      });
  }

  function loadChat(silent) {
    if (!state.url) return Promise.resolve();
    return apiFetch('/api/chat', {}, 20000)
      .then(function (data) {
        state.chat = Array.isArray(data.messages) ? data.messages : [];
        renderChat();
      })
      .catch(function (err) {
        if (!silent) setStatus('Erro ao carregar chat: ' + err.message, 'err');
      });
  }

  function loadRanking(silent) {
    if (!state.url) return Promise.resolve();
    return apiFetch('/api/ranking', {}, 20000)
      .then(function (data) {
        state.ranking = Array.isArray(data.ranking) ? data.ranking : [];
        renderRanking();
      })
      .catch(function (err) {
        if (!silent) setStatus('Erro ao carregar ranking: ' + err.message, 'err');
      });
  }

  function startChatPolling() {
    stopChatPolling();
    if (!state.open || state.tab !== 'chat') return;
    state.chatPollTimer = setInterval(function () {
      if (state.open && state.tab === 'chat' && state.connected) {
        loadChat(true);
      }
    }, 6000);
  }

  function stopChatPolling() {
    if (state.chatPollTimer) {
      clearInterval(state.chatPollTimer);
      state.chatPollTimer = null;
    }
  }

  function injectStyles() {
    if (document.getElementById('tdso-styles')) return;
    var css = [
      '#tdso-fab{position:fixed;left:12px;bottom:78px;z-index:950;display:inline-flex;align-items:center;gap:6px;padding:8px 13px;border-radius:999px;border:1px solid #38bdf8;background:linear-gradient(135deg,#0f2944,#164e63);color:#e0f2fe;font:600 13px/1 system-ui,-apple-system,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.45);cursor:pointer;transition:bottom .18s ease,transform .12s ease;}',
      '#tdso-fab:active{transform:scale(.96);}',
      '.tdso-dot{width:8px;height:8px;border-radius:50%;display:inline-block;flex-shrink:0;}',
      '.tdso-dot.ok{background:#22c55e;box-shadow:0 0 8px #22c55e;}',
      '.tdso-dot.wait{background:#f59e0b;box-shadow:0 0 8px #f59e0b;}',
      '.tdso-dot.off{background:#64748b;}',
      '#tdso-overlay{position:fixed;inset:0;z-index:99999;background:rgba(3,7,18,.76);display:none;align-items:center;justify-content:center;padding:12px;backdrop-filter:blur(3px);font-family:system-ui,-apple-system,sans-serif;}',
      '#tdso-overlay.open{display:flex;}',
      '#tdso-modal{width:100%;max-width:440px;max-height:88vh;display:flex;flex-direction:column;background:#0b1729;border:1px solid #2b6cb0;border-radius:16px;color:#e2e8f0;box-shadow:0 20px 50px rgba(0,0,0,.65);overflow:hidden;}',
      '.tdso-head{display:flex;align-items:center;justify-content:space-between;padding:12px 14px;background:#0f223d;border-bottom:1px solid #1e3a5f;}',
      '.tdso-title{font-weight:700;font-size:15px;color:#f8fafc;}',
      '.tdso-close{width:32px;height:32px;border-radius:8px;border:1px solid #334155;background:#1e293b;color:#e2e8f0;font-size:18px;line-height:1;cursor:pointer;}',
      '.tdso-body{padding:12px 14px;overflow-y:auto;-webkit-overflow-scrolling:touch;display:flex;flex-direction:column;gap:10px;}',
      '.tdso-row{display:flex;gap:8px;align-items:center;}',
      '.tdso-col{display:flex;flex-direction:column;gap:8px;}',
      '.tdso-input,.tdso-textarea{width:100%;box-sizing:border-box;padding:9px 11px;border-radius:10px;border:1px solid #334155;background:#0f172a;color:#f8fafc;font-size:14px;outline:none;}',
      '.tdso-input:focus,.tdso-textarea:focus{border-color:#38bdf8;}',
      '.tdso-textarea{resize:none;font-family:ui-monospace,SFMono-Regular,monospace;font-size:12px;word-break:break-all;}',
      '.tdso-btn{padding:9px 13px;border-radius:10px;border:1px solid transparent;font-weight:700;font-size:13px;cursor:pointer;white-space:nowrap;transition:opacity .15s ease;}',
      '.tdso-btn:disabled{opacity:.48;cursor:not-allowed;}',
      '.tdso-btn-primary{background:linear-gradient(135deg,#0284c7,#0ea5e9);color:#041527;}',
      '.tdso-btn-gold{background:linear-gradient(135deg,#d97706,#facc15);color:#231400;}',
      '.tdso-btn-ghost{background:#1e293b;border-color:#334155;color:#e2e8f0;}',
      '.tdso-btn-danger{background:#3b1620;border-color:#7f1d1d;color:#fecaca;}',
      '.tdso-status{font-size:12.5px;min-height:17px;color:#93c5fd;}',
      '.tdso-status-ok{color:#4ade80;}',
      '.tdso-status-warn{color:#fbbf24;}',
      '.tdso-status-err{color:#f87171;}',
      '.tdso-tabs{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;}',
      '.tdso-tab{padding:8px 6px;border-radius:10px;border:1px solid #264166;background:#10223b;color:#cbd5e1;font-weight:700;font-size:13px;cursor:pointer;}',
      '.tdso-tab.active{background:#0ea5e9;border-color:#38bdf8;color:#041527;}',
      '.tdso-panel{display:none;flex-direction:column;gap:10px;}',
      '.tdso-panel.active{display:flex;}',
      '.tdso-card{background:#0f1f36;border:1px solid #1e3a5f;border-radius:12px;padding:10px 12px;display:flex;flex-direction:column;gap:8px;}',
      '.tdso-card-title{font-weight:700;font-size:13.5px;color:#f8fafc;display:flex;align-items:center;justify-content:space-between;gap:8px;}',
      '.tdso-chat-box{background:#081220;border:1px solid #1e3a5f;border-radius:12px;padding:10px;height:210px;overflow-y:auto;display:flex;flex-direction:column;gap:7px;}',
      '.tdso-msg{font-size:13px;line-height:1.35;background:#10223b;border-radius:8px;padding:6px 8px;word-wrap:break-word;}',
      '.tdso-msg-user{font-weight:700;color:#7dd3fc;margin-right:4px;}',
      '.tdso-msg-user.vip{color:#facc15;}',
      '.tdso-msg-time{font-size:10.5px;color:#64748b;float:right;margin-left:6px;}',
      '.tdso-rank-item{display:flex;align-items:center;justify-content:space-between;padding:8px 10px;background:#0f1f36;border:1px solid #1e3a5f;border-radius:10px;font-size:13px;}',
      '.tdso-rank-pos{font-weight:800;color:#facc15;min-width:28px;}',
      '.tdso-rank-meta{font-size:12px;color:#94a3b8;}',
      '.tdso-badge-admin{font-size:11px;font-weight:800;color:#38bdf8;margin-left:4px;}',
      '.tdso-note{font-size:11.5px;line-height:1.35;color:#94a3b8;}',
      '.tdso-note-warn{background:#2e1f05;border:1px solid #92400e;color:#fde68a;border-radius:9px;padding:7px 9px;font-size:12px;line-height:1.35;}',
      '.tdso-pkg{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 10px;border-radius:10px;background:#0b1729;border:1px solid #264166;}',
      '.tdso-pkg-name{font-weight:700;font-size:13px;color:#f1f5f9;}',
      '.tdso-pkg-price{font-size:12px;color:#4ade80;font-weight:700;margin-top:2px;}',
      '.tdso-pix-box{background:#081220;border:1px solid #22c55e;border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:8px;align-items:center;text-align:center;}',
      '.tdso-pix-qr{width:190px;height:190px;object-fit:contain;background:#fff;border-radius:10px;padding:6px;box-sizing:border-box;}',
      '.tdso-empty{font-size:13px;color:#94a3b8;text-align:center;padding:14px 6px;}',
      '.tdso-divider{display:flex;align-items:center;gap:8px;font-size:11.5px;color:#94a3b8;margin:2px 0;}',
      '.tdso-divider::before,.tdso-divider::after{content:"";flex:1;height:1px;background:#1e3a5f;}',
      '.tdso-soc-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;}',
      '.tdso-soc-btn{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;padding:9px 6px;border-radius:10px;border:1px solid #334155;font-weight:700;font-size:12px;cursor:pointer;transition:transform .12s ease,opacity .15s ease;}',
      '.tdso-soc-btn:active{transform:scale(.97);}',
      '.tdso-soc-icon{width:22px;height:22px;border-radius:999px;display:inline-flex;align-items:center;justify-content:center;font-weight:900;font-size:12px;}',
      '.tdso-soc-google{background:#f8fafc;color:#0f172a;border-color:#cbd5e1;}',
      '.tdso-soc-google .tdso-soc-icon{background:#ea4335;color:#fff;}',
      '.tdso-soc-discord{background:#5865f2;color:#fff;border-color:#7983f5;}',
      '.tdso-soc-discord .tdso-soc-icon{background:rgba(0,0,0,.22);color:#fff;}',
      '.tdso-soc-github{background:#1e293b;color:#f8fafc;border-color:#475569;}',
      '.tdso-soc-github .tdso-soc-icon{background:#0f172a;color:#f8fafc;}',
      '.tdso-soc-tag{font-size:10px;font-weight:600;opacity:.82;}'
    ].join('');
    var style = document.createElement('style');
    style.id = 'tdso-styles';
    style.textContent = css;
    document.head.appendChild(style);
  }

  function buildUi() {
    injectStyles();

    var fab = document.createElement('button');
    fab.id = 'tdso-fab';
    fab.type = 'button';
    fab.setAttribute('aria-label', 'Abrir painel Trono Online');
    fab.addEventListener('click', function () { openModal(); });
    document.body.appendChild(fab);
    els.fab = fab;

    var overlay = document.createElement('div');
    overlay.id = 'tdso-overlay';
    overlay.innerHTML = [
      '<div id="tdso-modal" role="dialog" aria-modal="true" aria-label="Trono Online">',
      '  <div class="tdso-head">',
      '    <div class="tdso-title">🌐 Trono Online (Render)</div>',
      '    <button type="button" class="tdso-close" id="tdso-close" aria-label="Fechar">×</button>',
      '  </div>',
      '  <div class="tdso-body">',
      '    <div class="tdso-row">',
      '      <input id="tdso-url" class="tdso-input" type="url" placeholder="https://seu-servico.onrender.com" autocomplete="off" />',
      '      <button type="button" class="tdso-btn tdso-btn-primary" id="tdso-connect">Ligar</button>',
      '    </div>',
      '    <div id="tdso-status" class="tdso-status tdso-status-info"></div>',
      '    <div class="tdso-tabs">',
      '      <button type="button" class="tdso-tab active" data-tab="chat">💬 Chat</button>',
      '      <button type="button" class="tdso-tab" data-tab="ranking">🏆 Ranking</button>',
      '      <button type="button" class="tdso-tab" data-tab="account">👤 Conta</button>',
      '    </div>',
      '    <div id="tdso-panel-chat" class="tdso-panel active">',
      '      <div id="tdso-chat-box" class="tdso-chat-box"><div class="tdso-empty">Sem mensagens ainda.</div></div>',
      '      <form id="tdso-chat-form" class="tdso-row">',
      '        <input id="tdso-chat-input" class="tdso-input" type="text" maxlength="180" placeholder="Faça login na aba Conta" disabled />',
      '        <button id="tdso-chat-send" type="submit" class="tdso-btn tdso-btn-primary" disabled>Enviar</button>',
      '      </form>',
      '    </div>',
      '    <div id="tdso-panel-ranking" class="tdso-panel">',
      '      <div class="tdso-row" style="justify-content:space-between;">',
      '        <span class="tdso-note">Top 20 jogadores online</span>',
      '        <button type="button" id="tdso-rank-refresh" class="tdso-btn tdso-btn-ghost" style="padding:6px 10px;font-size:12px;">↻ Atualizar</button>',
      '      </div>',
      '      <div id="tdso-rank-list" class="tdso-col"><div class="tdso-empty">Sem dados de ranking.</div></div>',
      '    </div>',
      '    <div id="tdso-panel-account" class="tdso-panel"></div>',
      '  </div>',
      '</div>'
    ].join('');
    document.body.appendChild(overlay);
    els.overlay = overlay;
    els.urlInput = overlay.querySelector('#tdso-url');
    els.connectBtn = overlay.querySelector('#tdso-connect');
    els.status = overlay.querySelector('#tdso-status');
    els.chatBox = overlay.querySelector('#tdso-chat-box');
    els.chatForm = overlay.querySelector('#tdso-chat-form');
    els.chatInput = overlay.querySelector('#tdso-chat-input');
    els.chatSend = overlay.querySelector('#tdso-chat-send');
    els.rankList = overlay.querySelector('#tdso-rank-list');
    els.rankRefresh = overlay.querySelector('#tdso-rank-refresh');
    els.accountPanel = overlay.querySelector('#tdso-panel-account');

    els.urlInput.value = state.url;
    setStatus(state.statusText, state.statusKind);
    updateFab();

    overlay.querySelector('#tdso-close').addEventListener('click', closeModal);
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) closeModal();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && state.open) closeModal();
    });

    els.connectBtn.addEventListener('click', function () { connectServer(false); });
    els.rankRefresh.addEventListener('click', function () { loadRanking(false); });

    var tabs = overlay.querySelectorAll('.tdso-tab');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].addEventListener('click', function () {
        switchTab(this.getAttribute('data-tab'));
      });
    }

    els.chatForm.addEventListener('submit', function (e) {
      e.preventDefault();
      sendChat();
    });

    window.addEventListener('message', handleOAuthMessage);

    renderAccount();
    renderChatComposer();
    window.addEventListener('resize', repositionFab);
  }

  function handleOAuthMessage(event) {
    var msg = event && event.data;
    if (!msg || msg.type !== 'tds_oauth') return;
    if (state.url) {
      try {
        if (event.origin !== new URL(state.url).origin) return;
      } catch (_) {}
    }

    if (!msg.ok || !msg.token) {
      setStatus(msg.error || 'Falha no login social.', 'err');
      return;
    }

    state.token = msg.token;
    state.user = msg.user || state.user;
    state.connected = true;
    if (state.user && state.user.email) {
      state.lastKnownEmail = state.user.email;
    }
    writeStorage(KEY_TOKEN, state.token);
    updateFab();
    setStatus(msg.isNew ? 'Conta criada via rede social!' : 'Login social concluído!', 'ok');
    renderAccount();
    renderChatComposer();
    loadState(true);
    loadRanking(true);
    loadChat(true);
  }

  function openModal() {
    state.open = true;
    els.overlay.classList.add('open');
    if (!state.connected && !state.connecting) {
      connectServer(false);
    } else {
      if (state.tab === 'chat') loadChat(true);
      if (state.tab === 'ranking') loadRanking(true);
      if (state.tab === 'account' && state.token) loadState(true);
    }
    startChatPolling();
  }

  function closeModal() {
    state.open = false;
    els.overlay.classList.remove('open');
    stopChatPolling();
  }

  function switchTab(tab) {
    state.tab = tab;
    var tabs = els.overlay.querySelectorAll('.tdso-tab');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].classList.toggle('active', tabs[i].getAttribute('data-tab') === tab);
    }
    els.overlay.querySelector('#tdso-panel-chat').classList.toggle('active', tab === 'chat');
    els.overlay.querySelector('#tdso-panel-ranking').classList.toggle('active', tab === 'ranking');
    els.overlay.querySelector('#tdso-panel-account').classList.toggle('active', tab === 'account');

    if (state.connected) {
      if (tab === 'chat') loadChat(true);
      if (tab === 'ranking') loadRanking(true);
      if (tab === 'account' && state.token) loadState(true);
    }
    startChatPolling();
  }

  function renderChat() {
    if (!els.chatBox) return;
    if (!state.chat.length) {
      els.chatBox.innerHTML = '<div class="tdso-empty">Sem mensagens ainda.</div>';
      return;
    }
    var html = state.chat.map(function (m) {
      var crown = m.vip ? '👑 ' : '';
      var cls = m.vip ? 'tdso-msg-user vip' : 'tdso-msg-user';
      return '<div class="tdso-msg">' +
        '<span class="tdso-msg-time">' + esc(formatTime(m.at)) + '</span>' +
        '<span class="' + cls + '">' + crown + esc(m.user) + ':</span>' +
        '<span>' + esc(m.text) + '</span>' +
        '</div>';
    }).join('');
    els.chatBox.innerHTML = html;
    els.chatBox.scrollTop = els.chatBox.scrollHeight;
  }

  function renderChatComposer() {
    if (!els.chatInput || !els.chatSend) return;
    var logged = !!state.token;
    els.chatInput.disabled = !logged;
    els.chatSend.disabled = !logged;
    els.chatInput.placeholder = logged ? 'Escreva sua mensagem...' : 'Faça login na aba Conta';
  }

  function sendChat() {
    if (!state.token) {
      setStatus('Faça login na aba Conta primeiro.', 'warn');
      return;
    }
    var text = (els.chatInput.value || '').trim();
    if (!text) return;
    els.chatSend.disabled = true;
    apiFetch('/api/chat', { method: 'POST', body: { text: text } }, 20000)
      .then(function (data) {
        els.chatInput.value = '';
        if (Array.isArray(data.messages)) {
          state.chat = data.messages;
          renderChat();
        } else {
          loadChat(true);
        }
        setStatus('Mensagem enviada!', 'ok');
      })
      .catch(function (err) {
        handleAuthError(err);
        setStatus(err.message, 'err');
      })
      .finally(function () {
        renderChatComposer();
      });
  }

  function renderRanking() {
    if (!els.rankList) return;
    if (!state.ranking.length) {
      els.rankList.innerHTML = '<div class="tdso-empty">Nenhum jogador no ranking ainda.</div>';
      return;
    }
    els.rankList.innerHTML = state.ranking.map(function (r, idx) {
      return '<div class="tdso-rank-item">' +
        '<div><span class="tdso-rank-pos">#' + (idx + 1) + '</span><strong>' + esc(r.username) + '</strong></div>' +
        '<div class="tdso-rank-meta">⚔️ ' + formatNum(r.power) + ' · 🪙 ' + formatNum(r.gold) + '</div>' +
        '</div>';
    }).join('');
  }

  function renderSocialButtonsHtml(linkedProviders) {
    var linked = Array.isArray(linkedProviders) ? linkedProviders : [];
    return [
      '<div class="tdso-soc-grid">',
      SOCIAL_META.map(function (p) {
        var ready = !!state.oauth[p.id];
        var isLinked = linked.indexOf(p.id) !== -1;
        var tag = isLinked ? 'Vinculado ✓' : (ready ? '1 toque' : 'Configurar');
        return '<button type="button" class="tdso-soc-btn ' + p.cls + '" data-oauth="' + esc(p.id) + '">' +
          '<span class="tdso-soc-icon">' + esc(p.icon) + '</span>' +
          '<span>' + esc(p.label) + '</span>' +
          '<span class="tdso-soc-tag">' + esc(tag) + '</span>' +
          '</button>';
      }).join(''),
      '</div>'
    ].join('');
  }

  function bindSocialButtons(container) {
    var btns = container.querySelectorAll('[data-oauth]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].addEventListener('click', function () {
        startSocialAuth(this.getAttribute('data-oauth'));
      });
    }
  }

  function startSocialAuth(providerId) {
    var meta = null;
    for (var i = 0; i < SOCIAL_META.length; i++) {
      if (SOCIAL_META[i].id === providerId) { meta = SOCIAL_META[i]; break; }
    }
    if (!meta) return;

    var baseUrl = els.urlInput ? cleanUrl(els.urlInput.value) : state.url;
    if (!baseUrl) {
      setStatus('Informe a URL do servidor no Render primeiro.', 'err');
      return;
    }
    state.url = baseUrl;
    writeStorage(KEY_URL, state.url);

    if (state.connected && !state.oauth[providerId]) {
      setStatus('Ative ' + meta.label + ' no Render definindo ' + meta.envHint + '.', 'warn');
      return;
    }

    var returnUrl = window.location.origin + window.location.pathname + window.location.search;
    var startUrl = state.url + '/api/auth/oauth/' + encodeURIComponent(providerId) +
      '/start?return_url=' + encodeURIComponent(returnUrl);
    if (state.token) {
      startUrl += '&link_token=' + encodeURIComponent(state.token);
    }

    setStatus('Abrindo autenticação com ' + meta.label + '...', 'info');
    var popup = window.open(startUrl, 'tdso_oauth_' + providerId, 'width=500,height=660,menubar=no,toolbar=no,status=no');
    if (!popup) {
      // Fallback direto na mesma aba caso o navegador bloqueie popup
      window.location.href = startUrl;
    }
  }

  function renderAccount() {
    var box = els.accountPanel;
    if (!box) return;

    if (!state.token || !state.user) {
      box.innerHTML = [
        '<div class="tdso-card">',
        '  <div class="tdso-card-title">Entrar ou criar conta com rede social</div>',
        renderSocialButtonsHtml([]),
        '  <div class="tdso-note">Cria sua conta automaticamente no primeiro acesso ou conecta à sua conta existente pelo mesmo e-mail.</div>',
        '  <div class="tdso-divider">ou com usuário e senha</div>',
        '  <input id="tdso-auth-user" class="tdso-input" type="text" placeholder="Usuário (ex.: @carlosp1985)" autocapitalize="none" autocomplete="username" />',
        '  <input id="tdso-auth-email" class="tdso-input" type="email" placeholder="E-mail (opcional no login, útil no cadastro/Pix)" autocapitalize="none" autocomplete="email" />',
        '  <input id="tdso-auth-pass" class="tdso-input" type="password" placeholder="Senha (mínimo 6 caracteres)" autocomplete="current-password" />',
        '  <div class="tdso-row">',
        '    <button type="button" id="tdso-btn-login" class="tdso-btn tdso-btn-primary" style="flex:1;">Entrar</button>',
        '    <button type="button" id="tdso-btn-register" class="tdso-btn tdso-btn-ghost" style="flex:1;">Criar conta</button>',
        '  </div>',
        '  <div class="tdso-note">Usuário aceita 3 a 32 caracteres: letras, números, @, _, . e -.</div>',
        '</div>'
      ].join('');

      bindSocialButtons(box);
      box.querySelector('#tdso-btn-login').addEventListener('click', function () { doAuth('login'); });
      box.querySelector('#tdso-btn-register').addEventListener('click', function () { doAuth('register'); });
      return;
    }

    var u = state.user;
    var crown = u.vip ? '👑 ' : '';
    var adminBadge = u.isAdmin ? '<span class="tdso-badge-admin">[ADMIN]</span>' : '';
    var catalog = state.catalogBrl || FALLBACK_CATALOG_BRL;
    var pkgKeys = Object.keys(catalog);

    var pixHtml = '';
    if (state.pixOrder) {
      var po = state.pixOrder;
      pixHtml = [
        '<div class="tdso-pix-box">',
        '  <div style="font-weight:700;font-size:13.5px;color:#4ade80;">Pix gerado · ' + esc(po.label) + ' (' + esc(po.priceText) + ')</div>',
        po.qrImg ? '  <img class="tdso-pix-qr" src="' + esc(po.qrImg) + '" alt="QR Code Pix" />' : '  <div class="tdso-note">QR Code em imagem não retornado — use o código Copia e Cola abaixo.</div>',
        po.qrText ? '  <textarea id="tdso-pix-code" class="tdso-textarea" rows="3" readonly>' + esc(po.qrText) + '</textarea>' : '',
        '  <div class="tdso-note">Pedido: <strong>' + esc(po.referenceId) + '</strong></div>',
        '  <div class="tdso-row" style="width:100%;flex-wrap:wrap;justify-content:center;">',
        po.qrText ? '    <button type="button" id="tdso-pix-copy" class="tdso-btn tdso-btn-primary">Copiar Pix</button>' : '',
        '    <button type="button" id="tdso-pix-check" class="tdso-btn tdso-btn-gold">Verificar pagamento</button>',
        '    <button type="button" id="tdso-pix-close" class="tdso-btn tdso-btn-ghost">Fechar Pix</button>',
        '  </div>',
        '  <div class="tdso-note">Após pagar, o servidor credita ouro/VIP automaticamente via webhook PagBank.</div>',
        '</div>'
      ].join('');
    }

    var adminHtml = '';
    if (u.isAdmin) {
      adminHtml = [
        '<div class="tdso-card">',
        '  <div class="tdso-card-title"><span>Painel Admin</span><span class="tdso-badge-admin">[ADMIN]</span></div>',
        '  <input id="tdso-adm-target" class="tdso-input" type="text" placeholder="Usuário alvo (vazio = você)" autocapitalize="none" />',
        '  <div class="tdso-row">',
        '    <input id="tdso-adm-amount" class="tdso-input" type="number" min="1" max="10000000" value="5000" inputmode="numeric" />',
        '    <button type="button" id="tdso-adm-grant" class="tdso-btn tdso-btn-primary">Admin +Ouro</button>',
        '  </div>',
        '</div>'
      ].join('');
    }

    var prevName = (box.querySelector('#tdso-pix-name') && box.querySelector('#tdso-pix-name').value) || '';
    var prevEmail = (box.querySelector('#tdso-pix-email') && box.querySelector('#tdso-pix-email').value) || state.lastKnownEmail || u.email || '';
    var prevCpf = (box.querySelector('#tdso-pix-cpf') && box.querySelector('#tdso-pix-cpf').value) || '';

    box.innerHTML = [
      '<div class="tdso-card">',
      '  <div class="tdso-card-title">',
      '    <span>' + crown + esc(u.username) + ' · Ouro online: ' + formatNum(u.gold) + adminBadge + '</span>',
      '    <button type="button" id="tdso-refresh-state" class="tdso-btn tdso-btn-ghost" style="padding:5px 8px;font-size:12px;">↻</button>',
      '  </div>',
      '  <div class="tdso-note">Poder online: ' + formatNum(u.power || 0) + (u.vip ? ' · VIP ativo 👑' : '') + '</div>',
      '</div>',
      '<div class="tdso-card">',
      '  <div class="tdso-card-title"><span>🔗 Vincular redes sociais</span></div>',
      renderSocialButtonsHtml(u.linkedProviders || []),
      '  <div class="tdso-note">Toque em uma rede para vincular ao seu perfil atual e entrar com 1 toque depois.</div>',
      '</div>',
      '<div class="tdso-card">',
      '  <div class="tdso-card-title"><span>💎 Recarga via Pix (PagBank)</span></div>',
      state.pagbankReady
        ? ''
        : '  <div class="tdso-note-warn">Pix indisponível no momento: configure <strong>PAGBANK_TOKEN</strong> (e <strong>PAGBANK_WEBHOOK_SECRET</strong>) no Render para liberar cobranças.</div>',
      '  <input id="tdso-pix-name" class="tdso-input" type="text" placeholder="Nome completo do comprador" value="' + esc(prevName) + '" />',
      '  <input id="tdso-pix-email" class="tdso-input" type="email" placeholder="E-mail do comprador" autocapitalize="none" value="' + esc(prevEmail) + '" />',
      '  <input id="tdso-pix-cpf" class="tdso-input" type="text" inputmode="numeric" maxlength="14" placeholder="CPF (11 dígitos)" value="' + esc(prevCpf) + '" />',
      '  <div class="tdso-note">Para testar Pix, use um e-mail diferente da conta vendedora PagBank.</div>',
      '  <div class="tdso-col">',
      pkgKeys.map(function (id) {
        var p = catalog[id];
        return '<div class="tdso-pkg">' +
          '<div>' +
          '  <div class="tdso-pkg-name">' + esc(p.label) + '</div>' +
          '  <div class="tdso-pkg-price">' + esc(formatBRL(p.amountCents)) + '</div>' +
          '</div>' +
          '<button type="button" class="tdso-btn tdso-btn-gold tdso-buy-pix" data-pkg="' + esc(id) + '"' + (state.busyPix ? ' disabled' : '') + '>Gerar Pix</button>' +
          '</div>';
      }).join(''),
      '  </div>',
      pixHtml,
      '</div>',
      adminHtml,
      '<button type="button" id="tdso-btn-logout" class="tdso-btn tdso-btn-danger" style="width:100%;">Sair</button>'
    ].join('');

    bindSocialButtons(box);

    box.querySelector('#tdso-refresh-state').addEventListener('click', function () {
      setStatus('Atualizando saldo...', 'info');
      loadState(false).then(function (d) {
        if (d && d.user) setStatus('Saldo atualizado!', 'ok');
      });
    });

    var cpfInput = box.querySelector('#tdso-pix-cpf');
    cpfInput.addEventListener('input', function () {
      this.value = formatCpfInput(this.value);
    });

    var buyBtns = box.querySelectorAll('.tdso-buy-pix');
    for (var i = 0; i < buyBtns.length; i++) {
      buyBtns[i].addEventListener('click', function () {
        createPixOrder(this.getAttribute('data-pkg'));
      });
    }

    if (state.pixOrder) {
      var copyBtn = box.querySelector('#tdso-pix-copy');
      if (copyBtn) {
        copyBtn.addEventListener('click', function () {
          copyText(state.pixOrder.qrText);
        });
      }
      box.querySelector('#tdso-pix-check').addEventListener('click', verifyPixPayment);
      box.querySelector('#tdso-pix-close').addEventListener('click', function () {
        state.pixOrder = null;
        renderAccount();
      });
    }

    if (u.isAdmin) {
      box.querySelector('#tdso-adm-grant').addEventListener('click', doAdminGrant);
    }

    box.querySelector('#tdso-btn-logout').addEventListener('click', function () {
      state.token = '';
      state.user = null;
      state.pixOrder = null;
      state.lastKnownEmail = '';
      writeStorage(KEY_TOKEN, '');
      setStatus('Sessão encerrada.', 'info');
      renderAccount();
      renderChatComposer();
    });
  }

  function doAuth(mode) {
    if (!state.connected && !state.url) {
      setStatus('Ligue ao servidor primeiro.', 'warn');
      return;
    }
    var username = (els.accountPanel.querySelector('#tdso-auth-user').value || '').trim().toLowerCase();
    var email = (els.accountPanel.querySelector('#tdso-auth-email').value || '').trim().toLowerCase();
    var password = els.accountPanel.querySelector('#tdso-auth-pass').value || '';

    if (!/^[a-z0-9_@.-]{3,32}$/.test(username)) {
      setStatus('Usuário inválido (use 3-32 chars: letras, números, @ _ . -).', 'err');
      return;
    }
    if (password.length < 6) {
      setStatus('A senha precisa ter pelo menos 6 caracteres.', 'err');
      return;
    }

    setStatus(mode === 'register' ? 'Criando conta...' : 'Entrando...', 'info');
    apiFetch(mode === 'register' ? '/api/auth/register' : '/api/auth/login', {
      method: 'POST',
      body: { username: username, email: email, password: password },
      showWakeHint: true
    }, 65000)
      .then(function (data) {
        state.token = data.token;
        state.user = data.user;
        state.connected = true;
        if (email) state.lastKnownEmail = email;
        writeStorage(KEY_TOKEN, state.token);
        updateFab();
        setStatus(mode === 'register' ? 'Conta criada!' : 'Login efetuado!', 'ok');
        renderAccount();
        renderChatComposer();
        loadState(true);
        loadRanking(true);
        loadChat(true);
      })
      .catch(function (err) {
        setStatus(err.message, 'err');
      });
  }

  function doAdminGrant() {
    var targetEl = els.accountPanel.querySelector('#tdso-adm-target');
    var amountEl = els.accountPanel.querySelector('#tdso-adm-amount');
    var target = (targetEl && targetEl.value ? targetEl.value : '').trim().toLowerCase();
    var amount = Math.floor(Number(amountEl ? amountEl.value : 0) || 0);
    if (amount <= 0 || amount > 10000000) {
      setStatus('Informe um valor entre 1 e 10.000.000.', 'err');
      return;
    }
    setStatus('Creditando ouro...', 'info');
    apiFetch('/api/admin/grant', {
      method: 'POST',
      body: { target: target || state.user.username, amount: amount }
    }, 25000)
      .then(function (data) {
        if (data.user && data.user.username === state.user.username) {
          state.user = data.user;
        }
        renderAccount();
        loadRanking(true);
        setStatus('+' + formatNum(amount) + ' ouro creditado para ' + (data.user ? data.user.username : target) + '!', 'ok');
      })
      .catch(function (err) {
        handleAuthError(err);
        setStatus(err.message, 'err');
      });
  }

  function createPixOrder(packageId) {
    var catalog = state.catalogBrl || FALLBACK_CATALOG_BRL;
    var pkg = catalog[packageId];
    if (!pkg) return;

    var nameEl = els.accountPanel.querySelector('#tdso-pix-name');
    var emailEl = els.accountPanel.querySelector('#tdso-pix-email');
    var cpfEl = els.accountPanel.querySelector('#tdso-pix-cpf');

    var customerName = (nameEl ? nameEl.value : '').trim() || (state.user && state.user.username) || '';
    var customerEmail = (emailEl ? emailEl.value : '').trim().toLowerCase();
    var taxId = (cpfEl ? cpfEl.value : '').replace(/\D/g, '');

    if (!customerEmail || customerEmail.indexOf('@') === -1) {
      setStatus('Informe um e-mail de comprador válido para gerar o Pix.', 'err');
      return;
    }
    if (taxId.length !== 11) {
      setStatus('Informe um CPF válido com 11 dígitos.', 'err');
      return;
    }

    state.lastKnownEmail = customerEmail;
    state.lastGoldBeforePix = state.user ? Number(state.user.gold) || 0 : 0;
    state.lastVipBeforePix = state.user ? !!state.user.vip : false;
    state.busyPix = true;
    renderAccount();
    setStatus('Gerando cobrança Pix para ' + pkg.label + '...', 'info');

    apiFetch('/api/payments/pagbank/create', {
      method: 'POST',
      body: {
        packageId: packageId,
        customerName: customerName,
        customerEmail: customerEmail,
        taxId: taxId
      },
      showWakeHint: true
    }, 65000)
      .then(function (data) {
        var order = data.order || {};
        var qr = Array.isArray(order.qr_codes) && order.qr_codes[0] ? order.qr_codes[0] : {};
        var qrImg = '';
        if (Array.isArray(qr.links)) {
          for (var i = 0; i < qr.links.length; i++) {
            var lnk = qr.links[i];
            if (lnk && lnk.href && String(lnk.rel || '').toUpperCase().indexOf('PNG') !== -1) {
              qrImg = lnk.href;
              break;
            }
          }
        }
        state.pixOrder = {
          referenceId: data.reference_id || order.reference_id || '-',
          label: pkg.label,
          priceText: formatBRL(pkg.amountCents),
          qrText: qr.text || '',
          qrImg: qrImg
        };
        setStatus('Pix gerado! Copie o código ou escaneie o QR Code.', 'ok');
      })
      .catch(function (err) {
        handleAuthError(err);
        setStatus(err.message, 'err');
      })
      .finally(function () {
        state.busyPix = false;
        renderAccount();
      });
  }

  function verifyPixPayment() {
    setStatus('Verificando confirmação no servidor...', 'info');
    loadState(false).then(function (d) {
      if (!d || !d.user) return;
      var gainedGold = (Number(d.user.gold) || 0) > (state.lastGoldBeforePix || 0);
      var gainedVip = !!d.user.vip && !state.lastVipBeforePix;
      if (gainedGold || gainedVip) {
        setStatus('Pagamento confirmado! Ouro/VIP já creditado ✅', 'ok');
        state.pixOrder = null;
        renderAccount();
        loadRanking(true);
      } else {
        setStatus('Ainda aguardando confirmação do webhook PagBank.', 'warn');
      }
    });
  }

  function copyText(text) {
    if (!text) return;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text)
        .then(function () { setStatus('Código Pix copiado ✅', 'ok'); })
        .catch(function () { fallbackCopy(text); });
      return;
    }
    fallbackCopy(text);
  }

  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    try {
      document.execCommand('copy');
      setStatus('Código Pix copiado ✅', 'ok');
    } catch (_) {
      setStatus('Selecione e copie manualmente o código Pix.', 'warn');
    }
    document.body.removeChild(ta);
  }

  function init() {
    consumeHashReturn();
    buildUi();
    if (state.pendingHashMsg) {
      var hm = state.pendingHashMsg;
      state.pendingHashMsg = null;
      openModal();
      if (hm.openAccount) switchTab('account');
      setStatus(hm.text, hm.kind);
      return;
    }
    if (state.token) {
      connectServer(true);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
