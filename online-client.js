(function () {
  'use strict';

  if (window.__TDS_ONLINE_LOADED__) return;
  window.__TDS_ONLINE_LOADED__ = true;

  var DEFAULT_SERVER_URL = 'https://trono-de-sangue.onrender.com';
  var KEY_URL = 'tds_online_url';
  var KEY_TOKEN = 'tds_online_token';
  var KEY_FAB_POS = 'tds_fab_pos';

  var FALLBACK_CATALOG_BRL = {
    brl_1000: { label: '1.000 Ouro Real', amountCents: 490, gold: 1000 },
    brl_5000: { label: '5.000 Ouro Real', amountCents: 1990, gold: 5000 },
    brl_15000: { label: '15.000 Ouro Real + VIP', amountCents: 4990, gold: 15000, vip: true }
  };

  var FALLBACK_ARMY = {
    army_small: { label: 'Milícia (+150 Poder)', price: 250, power: 150 },
    army_medium: { label: 'Cavaleiros (+700 Poder)', price: 1000, power: 700 },
    army_big: { label: 'Legião Real (+2.500 Poder)', price: 3000, power: 2500 }
  };

  var FALLBACK_SHIELDS = {
    shield_2h:  { label: 'Escudo 2 horas',  durationMs: 2 * 3600 * 1000, price: 200 },
    shield_6h:  { label: 'Escudo 6 horas',  durationMs: 6 * 3600 * 1000, price: 500 },
    shield_24h: { label: 'Escudo 24 horas', durationMs: 24 * 3600 * 1000, price: 1500 }
  };

  var DEFAULT_AVATARS = ['👑', '⚔️', '🛡️', '🐉', '🐺', '🦁', '🏰', '🏹', '🔥', '💀', '🦅', '🗡️', '🧙', '⚜️', '💎', '🐻'];
  var DEFAULT_FRAMES = ['#38bdf8', '#facc15', '#ef4444', '#22c55e', '#a855f7', '#f97316'];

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
    v4Ready: true,
    v5Ready: true,
    pagbankReady: false,
    ronin: { enabled: false, ready: false, chainId: 202601, chainHex: '0x31769', treasuryAddress: '', minConfirmations: 2, explorerTxBase: 'https://saigon-explorer.roninchain.com/tx/', catalog: {} },
    roninWallet: '',
    roninOrder: null,
    roninNotice: null,
    roninBusy: false,
    roninPollTimer: null,
    roninCountdownTimer: null,
    oauth: { google: false, discord: false, github: false },
    user: null,
    catalogBrl: FALLBACK_CATALOG_BRL,
    catalogArmy: FALLBACK_ARMY,
    catalogShields: FALLBACK_SHIELDS,
    avatars: DEFAULT_AVATARS,
    frames: DEFAULT_FRAMES,
    chat: [],
    chatMode: 'global',
    dmConversations: [],
    dmUnread: 0,
    dmPeer: null,
    dmPeerInfo: null,
    dmFriendship: 'none',
    dmMessages: [],
    friends: [],
    incomingFriends: [],
    outgoingFriends: [],
    friendSearchResults: [],
    friendSearchDone: false,
    mapMode: 'castles',
    territories: [],
    battles: [],
    selectedTerritoryId: 't_trono',
    lastBattle: null,
    busyMap: false,
    castleTargets: [],
    castleLogs: [],
    castleCooldownMs: 0,
    recentIncomingRaids: 0,
    lastCastleRaid: null,
    castleReinforceGold: 0,
    busyCastle: false,
    ranking: [],
    tab: 'chat',
    open: false,
    showUrlBar: false,
    editingProfile: false,
    editAvatar: '👑',
    editFrame: '#38bdf8',
    profileView: null,
    statusText: '',
    statusKind: 'info',
    pollTimer: null,
    pixPollTimer: null,
    pixChecking: false,
    pixStatus: '',
    busyPix: false,
    pixOrder: null,
    lastKnownEmail: '',
    pendingHashMsg: null,
    lastHandledOAuthUrl: ''
  };

  var els = {};
  var fabDrag = { active: false, moved: false, startX: 0, startY: 0, origLeft: 0, origTop: 0 };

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

  function safeColor(c) {
    return /^#[0-9a-f]{6}$/i.test(String(c || '')) ? String(c) : '#38bdf8';
  }

  function safeHttps(u) {
    var s = String(u || '').trim();
    return /^https:\/\/\S+$/i.test(s) ? s : '';
  }

  function formatBRL(cents) {
    var val = (Number(cents) || 0) / 100;
    try { return val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); }
    catch (_) { return 'R$ ' + val.toFixed(2).replace('.', ','); }
  }

  function formatNum(n) {
    var v = Number(n) || 0;
    try { return v.toLocaleString('pt-BR'); } catch (_) { return String(v); }
  }

  function formatTime(ts) {
    if (!ts) return '';
    try {
      var d = new Date(ts);
      return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    } catch (_) { return ''; }
  }

  function formatRemaining(ms) {
    var sec = Math.max(0, Math.ceil((Number(ms) || 0) / 1000));
    var h = Math.floor(sec / 3600);
    var m = Math.floor((sec % 3600) / 60);
    var s = sec % 60;
    if (h > 0) return h + 'h ' + String(m).padStart(2, '0') + 'm';
    return m + 'm ' + String(s).padStart(2, '0') + 's';
  }

  function isOnlineRecent(lastSeen) {
    return !!(lastSeen && (Date.now() - Number(lastSeen)) < 5 * 60 * 1000);
  }

  function formatSeen(lastSeen) {
    if (!lastSeen) return 'Offline';
    var diff = Date.now() - Number(lastSeen);
    if (diff < 5 * 60 * 1000) return '🟢 Online';
    var mins = Math.floor(diff / 60000);
    if (mins < 60) return 'Visto há ' + mins + 'm';
    var hrs = Math.floor(mins / 60);
    if (hrs < 24) return 'Visto há ' + hrs + 'h';
    return 'Visto há ' + Math.floor(hrs / 24) + 'd';
  }

  function formatCpfInput(val) {
    var d = String(val || '').replace(/\D/g, '').slice(0, 11);
    if (d.length > 9) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{1,2})/, '$1.$2.$3-$4');
    if (d.length > 6) return d.replace(/(\d{3})(\d{3})(\d{1,3})/, '$1.$2.$3');
    if (d.length > 3) return d.replace(/(\d{3})(\d{1,3})/, '$1.$2');
    return d;
  }

  function avatarHtml(info, sizePx) {
    var sz = sizePx || 32;
    var color = safeColor(info && info.frameColor);
    var emoji = (info && info.avatar) || '👑';
    var url = safeHttps(info && info.avatarUrl);
    var img = url ? '<img class="tdso-av-img" src="' + esc(url) + '" alt="" />' : '';
    return '<span class="tdso-av" style="width:' + sz + 'px;height:' + sz + 'px;font-size:' + Math.round(sz * 0.56) + 'px;border-color:' + color + ';">' +
      '<span>' + esc(emoji) + '</span>' + img + '</span>';
  }

  function nameLabel(info) {
    if (!info) return '';
    var tag = info.clanTag ? '<span class="tdso-clan">[' + esc(info.clanTag) + ']</span> ' : '';
    var crown = info.vip ? '👑 ' : '';
    var main = info.displayName ? esc(info.displayName) : esc(info.username);
    var adm = info.isAdmin ? ' <span class="tdso-badge-admin">[ADM]</span>' : '';
    return tag + crown + main + adm;
  }

  function setStatus(text, kind) {
    state.statusText = text;
    state.statusKind = kind || 'info';
    if (!els.status) return;
    els.status.textContent = text;
    els.status.className = 'tdso-status tdso-status-' + state.statusKind;
    els.status.style.display = text ? 'block' : 'none';
  }

  function isTransientStatus(text) {
    return !text ||
      text === 'Conectando ao servidor...' ||
      text === 'Acordando servidor no Render (pode levar ~60s)...' ||
      text === 'Pronto para ligar ao servidor.';
  }

  function setConnectedStatus() {
    if (!state.v5Ready) {
      setStatus('Conectado, mas execute supabase-v5.sql no Supabase para liberar Amigos, DMs, Territórios e Ataque entre Castelos.', 'warn');
    } else {
      setStatus(state.pagbankReady ? 'Conectado ✅ (Pix pronto)' : 'Conectado ✅', 'ok');
    }
  }

  function updateBadges() {
    var dmN = Number(state.dmUnread) || 0;
    var frN = state.incomingFriends ? state.incomingFriends.length : 0;
    var raidN = Number(state.recentIncomingRaids) || 0;
    var chatBadge = els.overlay && els.overlay.querySelector('#tdso-badge-chat');
    var frBadge = els.overlay && els.overlay.querySelector('#tdso-badge-friends');
    var mapBadge = els.overlay && els.overlay.querySelector('#tdso-badge-map');
    var dmSubBadge = els.overlay && els.overlay.querySelector('#tdso-badge-dm');
    if (chatBadge) { chatBadge.textContent = dmN > 9 ? '9+' : String(dmN); chatBadge.style.display = dmN > 0 ? 'inline-flex' : 'none'; }
    if (frBadge) { frBadge.textContent = frN > 9 ? '9+' : String(frN); frBadge.style.display = frN > 0 ? 'inline-flex' : 'none'; }
    if (mapBadge) { mapBadge.textContent = raidN > 9 ? '9+' : String(raidN); mapBadge.style.display = raidN > 0 ? 'inline-flex' : 'none'; }
    if (dmSubBadge) { dmSubBadge.textContent = dmN > 9 ? '9+' : String(dmN); dmSubBadge.style.display = dmN > 0 ? 'inline-flex' : 'none'; }
    updateFab();
  }

  function updateFab() {
    if (!els.fab) return;
    var dotClass = state.connected ? 'ok' : (state.connecting ? 'wait' : 'off');
    var total = (Number(state.dmUnread) || 0) + (state.incomingFriends ? state.incomingFriends.length : 0) + (Number(state.recentIncomingRaids) || 0);
    var badge = total > 0 ? '<span class="tdso-fab-badge">' + (total > 9 ? '9+' : total) + '</span>' : '';
    els.fab.innerHTML = '<span class="tdso-dot ' + dotClass + '"></span><span>🌐 Online</span>' + badge;
    repositionFab();
  }

  function repositionFab() {
    if (!els.fab) return;
    var savedRaw = readStorage(KEY_FAB_POS);
    if (savedRaw) {
      try {
        var pos = JSON.parse(savedRaw);
        if (pos && typeof pos.left === 'number' && typeof pos.top === 'number') {
          var maxL = Math.max(8, window.innerWidth - 118);
          var maxT = Math.max(8, window.innerHeight - 48);
          var cl = Math.max(8, Math.min(maxL, pos.left));
          var ct = Math.max(8, Math.min(maxT, pos.top));
          els.fab.style.left = cl + 'px';
          els.fab.style.top = ct + 'px';
          els.fab.style.bottom = 'auto';
          els.fab.style.right = 'auto';
          return;
        }
      } catch (_) {}
    }
    // Posição padrão acima dos cartões inferiores (PODER DE ATAQUE / TROPAS PRONTAS)
    els.fab.style.top = 'auto';
    els.fab.style.right = 'auto';
    els.fab.style.left = '12px';
    els.fab.style.bottom = '156px';
  }

  function attachFabDrag(fab) {
    function getPt(e) {
      if (e.touches && e.touches[0]) return { x: e.touches[0].clientX, y: e.touches[0].clientY };
      return { x: e.clientX, y: e.clientY };
    }
    function onStart(e) {
      var pt = getPt(e);
      var rect = fab.getBoundingClientRect();
      fabDrag.active = true;
      fabDrag.moved = false;
      fabDrag.startX = pt.x;
      fabDrag.startY = pt.y;
      fabDrag.origLeft = rect.left;
      fabDrag.origTop = rect.top;
    }
    function onMove(e) {
      if (!fabDrag.active) return;
      var pt = getPt(e);
      var dx = pt.x - fabDrag.startX;
      var dy = pt.y - fabDrag.startY;
      if (!fabDrag.moved && Math.abs(dx) + Math.abs(dy) < 8) return;
      fabDrag.moved = true;
      if (e.cancelable) e.preventDefault();
      var maxL = Math.max(8, window.innerWidth - fab.offsetWidth - 8);
      var maxT = Math.max(8, window.innerHeight - fab.offsetHeight - 8);
      var nl = Math.max(8, Math.min(maxL, fabDrag.origLeft + dx));
      var nt = Math.max(8, Math.min(maxT, fabDrag.origTop + dy));
      fab.style.left = nl + 'px';
      fab.style.top = nt + 'px';
      fab.style.bottom = 'auto';
      fab.style.right = 'auto';
    }
    function onEnd() {
      if (!fabDrag.active) return;
      fabDrag.active = false;
      if (fabDrag.moved) {
        var r = fab.getBoundingClientRect();
        writeStorage(KEY_FAB_POS, JSON.stringify({ left: Math.round(r.left), top: Math.round(r.top) }));
      }
    }
    fab.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('touchend', onEnd);
    fab.addEventListener('mousedown', onStart);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onEnd);
  }

  var APP_OAUTH_RETURN_URL = 'br.com.tronodesangue.app://oauth/callback';

  function getCapacitor() {
    return window.Capacitor || null;
  }

  function isNativeApp() {
    try {
      if (window.location && window.location.protocol === 'capacitor:') return true;
    } catch (_) {}
    var cap = getCapacitor();
    if (!cap) return false;
    if (typeof cap.isNativePlatform === 'function') {
      try { return !!cap.isNativePlatform(); } catch (_) {}
    }
    if (typeof cap.getPlatform === 'function') {
      try { return cap.getPlatform() !== 'web'; } catch (_) {}
    }
    return false;
  }

  function isAndroidWebView() {
    var ua = (navigator && navigator.userAgent) || '';
    return /; wv\)|\bWebView\b/i.test(ua) || (/\bAndroid\b/i.test(ua) && /\bVersion\/\d+\.\d+/i.test(ua));
  }

  function extractOAuthParams(rawUrl) {
    var params = {};
    var s = String(rawUrl || '');
    var hashIdx = s.indexOf('#');
    var hashPart = hashIdx !== -1 ? s.slice(hashIdx + 1) : '';
    var beforeHash = hashIdx !== -1 ? s.slice(0, hashIdx) : s;
    var qIdx = beforeHash.indexOf('?');
    var queryPart = qIdx !== -1 ? beforeHash.slice(qIdx + 1) : '';
    [queryPart, hashPart].forEach(function (chunk) {
      if (!chunk) return;
      chunk.split('&').forEach(function (part) {
        var eq = part.indexOf('=');
        if (eq === -1) return;
        try {
          var k = decodeURIComponent(part.slice(0, eq));
          var v = decodeURIComponent(part.slice(eq + 1).replace(/\+/g, ' '));
          params[k] = v;
        } catch (_) {}
      });
    });
    return params;
  }

  function consumeHashReturn() {
    var h = window.location.hash || '';
    var q = window.location.search || '';
    if (h.indexOf('tdso_token=') === -1 && h.indexOf('tdso_err=') === -1 && q.indexOf('tdso_token=') === -1 && q.indexOf('tdso_err=') === -1) return;
    var params = extractOAuthParams(q + h);
    if (window.history && typeof window.history.replaceState === 'function') {
      var cleanSearch = q.replace(/([?&])(tdso_token|tdso_err|tdso_new)=[^&]*(&|$)/g, function (_, p1, _k, p3) { return p3 ? p1 : ''; }).replace(/[?&]$/, '');
      window.history.replaceState(null, document.title, window.location.pathname + cleanSearch);
    } else {
      window.location.hash = '';
    }
    if (params.tdso_token) {
      state.token = params.tdso_token;
      writeStorage(KEY_TOKEN, state.token);
      state.pendingHashMsg = { text: params.tdso_new === '1' ? 'Conta criada via rede social!' : 'Login social concluído!', kind: 'ok', openAccount: true };
    } else if (params.tdso_err) {
      state.pendingHashMsg = { text: params.tdso_err, kind: 'err', openAccount: true };
    }
  }

  function handleOAuthReturnUrl(rawUrl) {
    if (!rawUrl || rawUrl === state.lastHandledOAuthUrl) return false;
    if (rawUrl.indexOf('tdso_token=') === -1 && rawUrl.indexOf('tdso_err=') === -1) return false;
    var params = extractOAuthParams(rawUrl);
    if (!params.tdso_token && !params.tdso_err) return false;
    state.lastHandledOAuthUrl = rawUrl;
    if (params.tdso_token) {
      state.token = params.tdso_token;
      writeStorage(KEY_TOKEN, state.token);
      var okText = params.tdso_new === '1' ? 'Conta criada via rede social!' : 'Login social concluído!';
      if (!els.overlay) {
        state.pendingHashMsg = { text: okText, kind: 'ok', openAccount: true };
        return true;
      }
      if (!state.open) openModal();
      switchTab('account');
      setStatus(okText, 'ok');
      if (state.connected) {
        renderAccount();
        renderChatView();
        loadState(true);
        loadRanking(true);
        loadChat(true);
        loadFriends(true);
      } else {
        connectServer(true);
      }
      return true;
    }
    if (params.tdso_err) {
      if (!els.overlay) {
        state.pendingHashMsg = { text: params.tdso_err, kind: 'err', openAccount: true };
        return true;
      }
      if (!state.open) openModal();
      switchTab('account');
      setStatus(params.tdso_err, 'err');
      return true;
    }
    return false;
  }

  function bindNativeAppListeners() {
    var cap = getCapacitor();
    if (!cap || !cap.Plugins || !cap.Plugins.App || typeof cap.Plugins.App.addListener !== 'function') return;
    if (window.__TDS_NATIVE_APP_BOUND__) return;
    window.__TDS_NATIVE_APP_BOUND__ = true;
    try {
      cap.Plugins.App.addListener('appUrlOpen', function (data) {
        var incoming = data && data.url ? String(data.url) : '';
        if (!incoming) return;
        var handled = handleOAuthReturnUrl(incoming);
        if (handled && cap.Plugins.Browser && typeof cap.Plugins.Browser.close === 'function') {
          try { Promise.resolve(cap.Plugins.Browser.close()).catch(function () {}); } catch (_) {}
        }
      });
    } catch (_) {}
    if (typeof cap.Plugins.App.getLaunchUrl === 'function') {
      try {
        Promise.resolve(cap.Plugins.App.getLaunchUrl()).then(function (launch) {
          if (launch && launch.url) handleOAuthReturnUrl(String(launch.url));
        }).catch(function () {});
      } catch (_) {}
    }
  }

  function apiFetch(path, options, timeoutMs) {
    options = options || {};
    var headers = Object.assign({}, options.headers || {});
    if (options.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
    if (state.token && !headers.Authorization) headers.Authorization = 'Bearer ' + state.token;

    var controller = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, timeoutMs || 65000) : null;
    var wakeTimer = options.showWakeHint ? setTimeout(function () {
      setStatus('Acordando servidor no Render (pode levar ~60s)...', 'warn');
    }, 3200) : null;

    var fetchOpts = { method: options.method || 'GET', headers: headers };
    if (options.body !== undefined) fetchOpts.body = typeof options.body === 'string' ? options.body : JSON.stringify(options.body);
    if (controller) fetchOpts.signal = controller.signal;

    return fetch(state.url + path, fetchOpts)
      .then(function (res) {
        return res.text().then(function (raw) {
          var data = {};
          if (raw) { try { data = JSON.parse(raw); } catch (_) { data = { error: raw }; } }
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
        if (err && err.name === 'AbortError') throw new Error('Tempo esgotado ao contactar o servidor. Tente novamente.');
        throw err;
      })
      .finally(function () {
        if (timer) clearTimeout(timer);
        if (wakeTimer) clearTimeout(wakeTimer);
      });
  }

  function handleAuthError(err, clearOnNotFound) {
    if (err && state.token && (err.status === 401 || (clearOnNotFound && err.status === 404))) {
      stopPixPolling();
      state.token = '';
      state.user = null;
      state.pixOrder = null;
      state.pixStatus = '';
      state.dmPeer = null;
      state.dmConversations = [];
      state.friends = [];
      state.incomingFriends = [];
      state.outgoingFriends = [];
      state.castleTargets = [];
      state.castleLogs = [];
      state.recentIncomingRaids = 0;
      state.dmUnread = 0;
      writeStorage(KEY_TOKEN, '');
      updateBadges();
      renderAccount();
      renderChatView();
      renderMapView();
      return true;
    }
    return false;
  }

  function syncUrlRowVisibility() {
    if (!els.urlRow) return;
    els.urlRow.style.display = (state.showUrlBar || !state.connected) ? 'flex' : 'none';
  }

  function connectServer(silent) {
    var inputUrl = els.urlInput ? cleanUrl(els.urlInput.value) : state.url;
    if (!inputUrl || !/^https?:\/\/.+/i.test(inputUrl)) {
      setStatus('Informe uma URL válida começando com https://', 'err');
      return Promise.resolve(false);
    }
    state.url = inputUrl;
    writeStorage(KEY_URL, state.url);
    if (els.urlInput) els.urlInput.value = state.url;
    state.connecting = true;
    updateFab();
    if (!silent || !state.statusText) setStatus('Conectando ao servidor...', 'info');

    return apiFetch('/health', { showWakeHint: !silent }, 65000)
      .then(function (data) {
        state.connected = !!data.ok;
        state.connecting = false;
        state.pagbankReady = !!data.pagbankReady;
        if (data.ronin && typeof data.ronin === 'object') state.ronin = data.ronin;
        state.v4Ready = data.v4Ready !== false;
        state.v5Ready = data.v5Ready !== false;
        if (data.oauth && typeof data.oauth === 'object') {
          state.oauth = { google: !!data.oauth.google, discord: !!data.oauth.discord, github: !!data.oauth.github };
        }
        syncUrlRowVisibility();
        updateFab();
        renderRoninShopCard();
        if (!silent || isTransientStatus(state.statusText)) {
          setConnectedStatus();
        }
        var tasks = [loadChat(true), loadRanking(true)];
        if (state.token) tasks.push(loadState(true));
        return Promise.all(tasks).then(function () {
          renderAccount();
          renderRoninShopCard();
          return true;
        });
      })
      .catch(function (err) {
        state.connected = false;
        state.connecting = false;
        syncUrlRowVisibility();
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
          if (data.user.email && !state.lastKnownEmail) state.lastKnownEmail = data.user.email;
        }
        if (data.catalogBrl) state.catalogBrl = data.catalogBrl;
        if (data.catalogArmy) state.catalogArmy = data.catalogArmy;
        if (data.catalogShields) state.catalogShields = data.catalogShields;
        if (data.ronin && typeof data.ronin === 'object') state.ronin = data.ronin;
        if (Array.isArray(data.avatars) && data.avatars.length) state.avatars = data.avatars;
        if (Array.isArray(data.frames) && data.frames.length) state.frames = data.frames;
        if (typeof data.unreadDmCount === 'number') state.dmUnread = data.unreadDmCount;
        if (typeof data.recentIncomingRaids === 'number') state.recentIncomingRaids = data.recentIncomingRaids;
        if (typeof data.pendingFriendRequests === 'number' && state.incomingFriends.length !== data.pendingFriendRequests && data.pendingFriendRequests > 0) {
          loadFriends(true);
        }
        updateBadges();
        renderAccount();
        renderChatView();
        renderRoninShopCard();
        return data;
      })
      .catch(function (err) {
        if (handleAuthError(err, true)) {
          setStatus('Sua sessão expirou ou a conta não foi encontrada. Entre novamente.', 'warn');
          return null;
        }
        if (!silent) setStatus('Erro ao atualizar conta: ' + err.message, 'err');
        return null;
      });
  }

  function loadChat(silent) {
    if (!state.url) return Promise.resolve();
    return apiFetch('/api/chat', {}, 20000)
      .then(function (data) {
        state.chat = Array.isArray(data.messages) ? data.messages : [];
        if (state.chatMode === 'global') renderChatMessages();
      })
      .catch(function (err) { if (!silent) setStatus('Erro ao carregar chat: ' + err.message, 'err'); });
  }

  function loadRanking(silent) {
    if (!state.url) return Promise.resolve();
    return apiFetch('/api/ranking', {}, 20000)
      .then(function (data) {
        state.ranking = Array.isArray(data.ranking) ? data.ranking : [];
        renderRanking();
      })
      .catch(function (err) { if (!silent) setStatus('Erro ao carregar ranking: ' + err.message, 'err'); });
  }

  function loadFriends(silent) {
    if (!state.token) { renderFriends(); return Promise.resolve(); }
    return apiFetch('/api/friends', {}, 20000)
      .then(function (data) {
        state.friends = Array.isArray(data.friends) ? data.friends : [];
        state.incomingFriends = Array.isArray(data.incoming) ? data.incoming : [];
        state.outgoingFriends = Array.isArray(data.outgoing) ? data.outgoing : [];
        updateBadges();
        renderFriends();
      })
      .catch(function (err) {
        handleAuthError(err);
        if (!silent) setStatus('Erro ao carregar amigos: ' + err.message, 'err');
      });
  }

  function searchPlayers(q) {
    setStatus('Buscando jogadores...', 'info');
    return apiFetch('/api/users/search?q=' + encodeURIComponent(q || ''), {}, 20000)
      .then(function (data) {
        state.friendSearchResults = Array.isArray(data.users) ? data.users : [];
        state.friendSearchDone = true;
        renderFriends();
        setStatus(state.friendSearchResults.length ? state.friendSearchResults.length + ' jogador(es) encontrado(s).' : 'Nenhum jogador encontrado.', 'info');
      })
      .catch(function (err) { setStatus(err.message, 'err'); });
  }

  function loadDmConversations(silent) {
    if (!state.token) { renderChatView(); return Promise.resolve(); }
    return apiFetch('/api/dm/conversations', {}, 20000)
      .then(function (data) {
        state.dmConversations = Array.isArray(data.conversations) ? data.conversations : [];
        state.dmUnread = Number(data.totalUnread) || 0;
        updateBadges();
        if (state.chatMode === 'dm' && !state.dmPeer) renderDmList();
      })
      .catch(function (err) {
        handleAuthError(err);
        if (!silent) setStatus('Erro ao carregar conversas: ' + err.message, 'err');
      });
  }

  function loadDmThread(peer, silent) {
    if (!state.token || !peer) return Promise.resolve();
    return apiFetch('/api/dm/' + encodeURIComponent(peer), {}, 20000)
      .then(function (data) {
        state.dmPeer = peer;
        state.dmPeerInfo = data.peer || { username: peer };
        state.dmFriendship = data.friendship || 'none';
        state.dmMessages = Array.isArray(data.messages) ? data.messages : [];
        renderDmThread();
        loadDmConversations(true);
      })
      .catch(function (err) {
        handleAuthError(err);
        if (!silent) setStatus(err.message, 'err');
      });
  }

  function openDmWith(username) {
    if (!state.token || !state.user) {
      switchTab('account');
      setStatus('Faça login primeiro para enviar mensagens privadas.', 'warn');
      return;
    }
    if (username === state.user.username) return;
    closeProfileSheet();
    state.chatMode = 'dm';
    state.dmPeer = username;
    state.dmPeerInfo = { username: username };
    state.dmMessages = [];
    switchTab('chat');
    loadDmThread(username, false);
  }

  function loadCastleTargets(silent) {
    if (!state.token) { renderMapView(); return Promise.resolve(); }
    return apiFetch('/api/castle/targets', {}, 20000)
      .then(function (data) {
        if (data.me) state.user = data.me;
        state.castleTargets = Array.isArray(data.targets) ? data.targets : [];
        state.castleLogs = Array.isArray(data.logs) ? data.logs : [];
        state.castleCooldownMs = Number(data.globalCooldownRemainingMs) || 0;
        if (data.catalogShields) state.catalogShields = data.catalogShields;
        if (state.mapMode === 'castles') renderCastlesPanel();
        renderAccount();
      })
      .catch(function (err) {
        handleAuthError(err);
        if (!silent) setStatus(err.message, 'err');
      });
  }

  function loadTerritories(silent) {
    if (!state.url) return Promise.resolve();
    return apiFetch('/api/territories', {}, 20000)
      .then(function (data) {
        state.territories = Array.isArray(data.territories) ? data.territories : [];
        state.battles = Array.isArray(data.battles) ? data.battles : [];
        if (data.catalogArmy) state.catalogArmy = data.catalogArmy;
        if (state.territories.length && !state.territories.some(function (t) { return t.id === state.selectedTerritoryId; })) {
          state.selectedTerritoryId = state.territories[0].id;
        }
        if (state.mapMode === 'territories') renderTerritoriesPanel();
      })
      .catch(function (err) { if (!silent) setStatus('Erro ao carregar mapa: ' + err.message, 'err'); });
  }

  function openProfileSheet(username) {
    if (!username || !els.profileSheet) return;
    state.profileView = { username: username, loading: true, data: null };
    els.profileSheet.classList.add('open');
    renderProfileSheet();
    apiFetch('/api/profile/' + encodeURIComponent(username), {}, 20000)
      .then(function (data) {
        if (state.profileView && state.profileView.username === username) {
          state.profileView = { username: username, loading: false, data: data.profile };
          renderProfileSheet();
        }
      })
      .catch(function (err) {
        if (state.profileView && state.profileView.username === username) {
          state.profileView = { username: username, loading: false, error: err.message };
          renderProfileSheet();
        }
      });
  }

  function closeProfileSheet() {
    state.profileView = null;
    if (els.profileSheet) els.profileSheet.classList.remove('open');
  }

  function startPolling() {
    stopPolling();
    if (!state.open || state.tab !== 'chat') return;
    state.pollTimer = setInterval(function () {
      if (!state.open || !state.connected || state.tab !== 'chat') return;
      if (state.chatMode === 'global') loadChat(true);
      else if (state.token && state.dmPeer) loadDmThread(state.dmPeer, true);
      else if (state.token) loadDmConversations(true);
    }, 6000);
  }

  function stopPolling() {
    if (state.pollTimer) { clearInterval(state.pollTimer); state.pollTimer = null; }
  }

  function injectStyles() {
    if (document.getElementById('tdso-styles')) return;
    var css = [
      '#tdso-fab{position:fixed;left:12px;bottom:156px;z-index:950;display:inline-flex;align-items:center;gap:6px;padding:8px 13px;border-radius:999px;border:1px solid #38bdf8;background:linear-gradient(135deg,#0f2944,#164e63);color:#e0f2fe;font:600 13px/1 system-ui,-apple-system,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.45);cursor:pointer;touch-action:none;user-select:none;}',
      '#tdso-fab:active{transform:scale(.96);}',
      'body.tdso-modal-open #tdso-fab{visibility:hidden!important;pointer-events:none!important;}',
      '.tdso-fab-badge,.tdso-pill-badge{display:inline-flex;align-items:center;justify-content:center;min-width:16px;height:16px;padding:0 4px;border-radius:999px;background:#ef4444;color:#fff;font:800 10px/1 system-ui,sans-serif;box-sizing:border-box;}',
      '.tdso-dot{width:8px;height:8px;border-radius:50%;display:inline-block;flex-shrink:0;}',
      '.tdso-dot.ok{background:#22c55e;box-shadow:0 0 8px #22c55e;}',
      '.tdso-dot.wait{background:#f59e0b;box-shadow:0 0 8px #f59e0b;}',
      '.tdso-dot.off{background:#64748b;}',
      '#tdso-overlay{position:fixed!important;inset:0!important;z-index:2147483000!important;isolation:isolate;box-sizing:border-box;width:100vw;height:100vh;height:100dvh;background:rgba(3,7,18,.86);display:none;align-items:center;justify-content:center;padding:10px;backdrop-filter:blur(4px);font-family:system-ui,-apple-system,sans-serif;}',
      '#tdso-overlay.open{display:flex;}',
      '#tdso-modal{position:relative;z-index:1;width:100%;max-width:460px;max-height:calc(100vh - 20px);max-height:calc(100dvh - 20px);display:flex;flex-direction:column;background:#0b1729;border:1px solid #2b6cb0;border-radius:16px;color:#e2e8f0;box-shadow:0 20px 50px rgba(0,0,0,.78);overflow:hidden;}',
      '.tdso-head{flex-shrink:0;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;background:#0f223d;border-bottom:1px solid #1e3a5f;}',
      '.tdso-title{font-weight:800;font-size:15px;color:#f8fafc;display:flex;align-items:center;gap:6px;}',
      '.tdso-head-actions{display:flex;align-items:center;gap:6px;}',
      '.tdso-icon-btn{width:32px;height:32px;border-radius:8px;border:1px solid #334155;background:#1e293b;color:#e2e8f0;font-size:16px;line-height:1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;}',
      '.tdso-top{flex-shrink:0;padding:8px 12px;background:#0d1c33;border-bottom:1px solid #1e3a5f;display:flex;flex-direction:column;gap:8px;}',
      '.tdso-status{flex-shrink:0;font-size:12.5px;line-height:1.38;white-space:normal;word-break:break-word;overflow-wrap:anywhere;padding:6px 9px;border-radius:9px;background:#0f223d;border:1px solid #1e3a5f;color:#93c5fd;}',
      '.tdso-status-ok{color:#86efac;border-color:#166534;background:#052e16;}',
      '.tdso-status-warn{color:#fde68a;border-color:#92400e;background:#2e1f05;}',
      '.tdso-status-err{color:#fecaca;border-color:#991b1b;background:#3b1219;}',
      '.tdso-body{flex:1 1 auto;min-height:0;padding:12px 12px 26px;overflow-y:auto;-webkit-overflow-scrolling:touch;display:flex;flex-direction:column;gap:10px;}',
      '.tdso-body>*,.tdso-panel>*,.tdso-card,.tdso-card>*,.tdso-msg,.tdso-note,.tdso-note-warn,.tdso-item,.tdso-terr-detail,.tdso-battle-box{flex-shrink:0;}',
      '.tdso-row{display:flex;gap:8px;align-items:center;}',
      '.tdso-col{display:flex;flex-direction:column;gap:8px;}',
      '.tdso-input,.tdso-textarea{width:100%;box-sizing:border-box;padding:9px 11px;border-radius:10px;border:1px solid #334155;background:#0f172a;color:#f8fafc;font-size:14px;outline:none;font-family:inherit;}',
      '.tdso-input:focus,.tdso-textarea:focus{border-color:#38bdf8;}',
      '.tdso-textarea{resize:none;word-break:break-word;}',
      '.tdso-mono{font-family:ui-monospace,SFMono-Regular,monospace;font-size:12px;word-break:break-all;}',
      '.tdso-btn{padding:8px 12px;border-radius:10px;border:1px solid transparent;font-weight:700;font-size:12.5px;cursor:pointer;white-space:nowrap;transition:opacity .15s ease;}',
      '.tdso-btn-sm{padding:6px 9px;font-size:11.5px;border-radius:8px;}',
      '.tdso-btn:disabled{opacity:.48;cursor:not-allowed;}',
      '.tdso-btn-primary{background:linear-gradient(135deg,#0284c7,#0ea5e9);color:#041527;}',
      '.tdso-btn-gold{background:linear-gradient(135deg,#d97706,#facc15);color:#231400;}',
      '.tdso-btn-red{background:linear-gradient(135deg,#b91c1c,#ef4444);color:#fff;}',
      '.tdso-btn-green{background:linear-gradient(135deg,#15803d,#22c55e);color:#052e16;}',
      '.tdso-btn-ghost{background:#1e293b;border-color:#334155;color:#e2e8f0;}',
      '.tdso-btn-danger{background:#3b1620;border-color:#7f1d1d;color:#fecaca;}',
      '.tdso-tabs{flex-shrink:0;display:grid;grid-template-columns:repeat(5,1fr);gap:4px;}',
      '.tdso-tab{position:relative;padding:6px 2px;border-radius:10px;border:1px solid #264166;background:#10223b;color:#cbd5e1;font-weight:700;font-size:10.5px;line-height:1.15;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:2px;}',
      '.tdso-tab-ic{font-size:14px;line-height:1;}',
      '.tdso-tab .tdso-pill-badge{position:absolute;top:2px;right:4px;min-width:14px;height:14px;font-size:9px;}',
      '.tdso-tab.active{background:#0ea5e9;border-color:#38bdf8;color:#041527;}',
      '.tdso-subtabs{display:grid;grid-template-columns:1fr 1fr;gap:6px;}',
      '.tdso-subtab{padding:7px;border-radius:9px;border:1px solid #264166;background:#0f1f36;color:#cbd5e1;font-weight:700;font-size:12.5px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;}',
      '.tdso-subtab.active{background:#1e3a5f;border-color:#38bdf8;color:#f8fafc;}',
      '.tdso-panel{display:none;flex-direction:column;gap:10px;}',
      '.tdso-panel.active{display:flex;}',
      '.tdso-card{background:#0f1f36;border:1px solid #1e3a5f;border-radius:12px;padding:10px 12px;display:flex;flex-direction:column;gap:8px;}',
      '.tdso-card-title{font-weight:700;font-size:13.5px;color:#f8fafc;display:flex;align-items:center;justify-content:space-between;gap:8px;}',
      '.tdso-av{position:relative;flex-shrink:0;display:inline-flex;align-items:center;justify-content:center;border-radius:10px;border:2px solid #38bdf8;background:#081220;overflow:hidden;line-height:1;}',
      '.tdso-av-img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;}',
      '.tdso-clan{font-size:10.5px;font-weight:800;color:#38bdf8;letter-spacing:.4px;}',
      '.tdso-badge-admin{font-size:10px;font-weight:800;color:#38bdf8;background:#082f49;border:1px solid #0284c7;padding:1px 5px;border-radius:5px;}',
      '.tdso-click-user{cursor:pointer;display:inline-flex;align-items:center;gap:5px;}',
      '.tdso-click-user:hover{text-decoration:underline;}',
      '.tdso-chat-box{background:#081220;border:1px solid #1e3a5f;border-radius:12px;padding:9px;height:250px;overflow-y:auto;-webkit-overflow-scrolling:touch;display:flex;flex-direction:column;gap:7px;}',
      '.tdso-msg{font-size:13px;line-height:1.35;background:#10223b;border-radius:9px;padding:7px 8px;word-break:break-word;display:flex;gap:7px;align-items:flex-start;}',
      '.tdso-msg-body{flex:1;min-width:0;}',
      '.tdso-msg-head{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:2px;}',
      '.tdso-msg-user{font-weight:700;font-size:12px;color:#7dd3fc;}',
      '.tdso-msg-user.vip{color:#facc15;}',
      '.tdso-msg-time{font-size:10px;color:#64748b;flex-shrink:0;}',
      '.tdso-dm-bubble{max-width:84%;padding:7px 10px;border-radius:12px;font-size:13px;line-height:1.35;word-break:break-word;}',
      '.tdso-dm-in{align-self:flex-start;background:#162a45;color:#e2e8f0;border-bottom-left-radius:4px;}',
      '.tdso-dm-out{align-self:flex-end;background:#0369a1;color:#f0f9ff;border-bottom-right-radius:4px;}',
      '.tdso-dm-meta{font-size:9.5px;opacity:.72;text-align:right;margin-top:2px;}',
      '.tdso-item{display:flex;align-items:center;gap:8px;padding:8px 10px;background:#0b1729;border:1px solid #1e3a5f;border-radius:10px;}',
      '.tdso-item-info{flex:1;min-width:0;cursor:pointer;}',
      '.tdso-item-name{font-weight:700;font-size:13px;color:#f8fafc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
      '.tdso-item-sub{font-size:11.5px;color:#94a3b8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
      '.tdso-rank-pos{font-weight:800;color:#facc15;min-width:26px;text-align:center;font-size:13px;}',
      '.tdso-res-strip{display:grid;grid-template-columns:repeat(4,1fr);gap:5px;font-size:11px;text-align:center;}',
      '.tdso-res-pill{background:#081220;border:1px solid #1e3a5f;border-radius:8px;padding:5px 3px;color:#e2e8f0;font-weight:700;}',
      '.tdso-map-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;}',
      '.tdso-tile{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;padding:8px 4px;border-radius:10px;border:2px solid #334155;background:#0b1729;color:#e2e8f0;cursor:pointer;text-align:center;min-height:76px;box-sizing:border-box;}',
      '.tdso-tile.selected{box-shadow:0 0 0 2px #facc15;transform:scale(1.02);}',
      '.tdso-tile.mine{border-color:#22c55e;background:#072419;}',
      '.tdso-tile.enemy{border-color:#f97316;background:#241409;}',
      '.tdso-tile-ic{font-size:20px;line-height:1;}',
      '.tdso-tile-name{font-size:10px;font-weight:700;line-height:1.15;color:#f8fafc;}',
      '.tdso-tile-stars{font-size:9px;color:#facc15;letter-spacing:1px;}',
      '.tdso-tile-owner{font-size:9.5px;color:#cbd5e1;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
      '.tdso-tile-shield{position:absolute;top:2px;right:3px;font-size:11px;}',
      '.tdso-terr-detail{background:#0b1729;border:1px solid #2b6cb0;border-radius:12px;padding:10px 12px;display:flex;flex-direction:column;gap:8px;}',
      '.tdso-battle-box{background:#081220;border:1px solid #facc15;border-radius:10px;padding:9px;font-size:12px;line-height:1.4;}',
      '.tdso-stats-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;}',
      '.tdso-stat{background:#081220;border:1px solid #1e3a5f;border-radius:9px;padding:6px;text-align:center;}',
      '.tdso-stat-v{font-weight:800;font-size:13.5px;color:#f8fafc;}',
      '.tdso-stat-l{font-size:10px;color:#94a3b8;}',
      '.tdso-av-picker{display:grid;grid-template-columns:repeat(8,1fr);gap:4px;}',
      '.tdso-av-opt{padding:5px 0;border-radius:8px;border:1px solid #334155;background:#081220;font-size:16px;cursor:pointer;text-align:center;}',
      '.tdso-av-opt.active{border-color:#facc15;background:#1e3a5f;}',
      '.tdso-color-row{display:flex;gap:8px;flex-wrap:wrap;}',
      '.tdso-color-opt{width:26px;height:26px;border-radius:999px;border:2px solid transparent;cursor:pointer;}',
      '.tdso-color-opt.active{border-color:#fff;box-shadow:0 0 0 2px #0f172a inset;}',
      '.tdso-note{font-size:11.5px;line-height:1.35;color:#94a3b8;}',
      '.tdso-note-warn{background:#2e1f05;border:1px solid #92400e;color:#fde68a;border-radius:9px;padding:7px 9px;font-size:12px;line-height:1.35;}',
      '.tdso-pkg{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border-radius:10px;background:#0b1729;border:1px solid #264166;}',
      '.tdso-pkg-name{font-weight:700;font-size:12.5px;color:#f1f5f9;}',
      '.tdso-pkg-price{font-size:11.5px;color:#4ade80;font-weight:700;margin-top:2px;}',
      '.tdso-pix-box{background:#081220;border:1px solid #22c55e;border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:8px;align-items:center;text-align:center;}',
      '.tdso-pix-qr{width:180px;height:180px;object-fit:contain;background:#fff;border-radius:10px;padding:6px;box-sizing:border-box;}',
      '.tdso-empty{font-size:12.5px;color:#94a3b8;text-align:center;padding:14px 6px;}',
      '.tdso-divider{display:flex;align-items:center;gap:8px;font-size:11.5px;color:#94a3b8;margin:2px 0;}',
      '.tdso-divider::before,.tdso-divider::after{content:"";flex:1;height:1px;background:#1e3a5f;}',
      '.tdso-soc-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;}',
      '.tdso-soc-btn{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;padding:9px 6px;border-radius:10px;border:1px solid #334155;font-weight:700;font-size:12px;cursor:pointer;}',
      '.tdso-soc-icon{width:22px;height:22px;border-radius:999px;display:inline-flex;align-items:center;justify-content:center;font-weight:900;font-size:12px;}',
      '.tdso-soc-google{background:#f8fafc;color:#0f172a;border-color:#cbd5e1;}',
      '.tdso-soc-google .tdso-soc-icon{background:#ea4335;color:#fff;}',
      '.tdso-soc-discord{background:#5865f2;color:#fff;border-color:#7983f5;}',
      '.tdso-soc-discord .tdso-soc-icon{background:rgba(0,0,0,.22);color:#fff;}',
      '.tdso-soc-github{background:#1e293b;color:#f8fafc;border-color:#475569;}',
      '.tdso-soc-github .tdso-soc-icon{background:#0f172a;color:#f8fafc;}',
      '.tdso-soc-tag{font-size:10px;font-weight:600;opacity:.82;}',
      '#tdso-profile-sheet{position:absolute;inset:0;z-index:10;background:rgba(3,7,18,.84);display:none;align-items:center;justify-content:center;padding:12px;}',
      '#tdso-profile-sheet.open{display:flex;}',
      '.tdso-sheet-card{width:100%;max-width:390px;max-height:85vh;overflow-y:auto;background:#0b1729;border:1px solid #38bdf8;border-radius:16px;padding:14px;display:flex;flex-direction:column;gap:10px;box-shadow:0 20px 50px rgba(0,0,0,.8);}'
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
    attachFabDrag(fab);
    fab.addEventListener('click', function () {
      if (fabDrag.moved) { fabDrag.moved = false; return; }
      openModal();
    });
    document.body.appendChild(fab);
    els.fab = fab;

    var overlay = document.createElement('div');
    overlay.id = 'tdso-overlay';
    overlay.innerHTML = [
      '<div id="tdso-modal" role="dialog" aria-modal="true" aria-label="Trono Online">',
      '  <div class="tdso-head">',
      '    <div class="tdso-title">🌐 Trono Online</div>',
      '    <div class="tdso-head-actions">',
      '      <button type="button" class="tdso-icon-btn" id="tdso-toggle-url" title="Configurar servidor">⚙</button>',
      '      <button type="button" class="tdso-icon-btn" id="tdso-close" aria-label="Fechar">×</button>',
      '    </div>',
      '  </div>',
      '  <div class="tdso-top">',
      '    <div id="tdso-url-row" class="tdso-row">',
      '      <input id="tdso-url" class="tdso-input" type="url" placeholder="https://trono-de-sangue.onrender.com" autocomplete="off" />',
      '      <button type="button" class="tdso-btn tdso-btn-primary" id="tdso-connect">Ligar</button>',
      '    </div>',
      '    <div id="tdso-status" class="tdso-status tdso-status-info"></div>',
      '    <div class="tdso-tabs">',
      '      <button type="button" class="tdso-tab active" data-tab="chat"><span class="tdso-tab-ic">💬</span><span>Chat</span><span id="tdso-badge-chat" class="tdso-pill-badge" style="display:none;"></span></button>',
      '      <button type="button" class="tdso-tab" data-tab="friends"><span class="tdso-tab-ic">👥</span><span>Amigos</span><span id="tdso-badge-friends" class="tdso-pill-badge" style="display:none;"></span></button>',
      '      <button type="button" class="tdso-tab" data-tab="map"><span class="tdso-tab-ic">⚔️</span><span>Guerra</span><span id="tdso-badge-map" class="tdso-pill-badge" style="display:none;"></span></button>',
      '      <button type="button" class="tdso-tab" data-tab="ranking"><span class="tdso-tab-ic">🏆</span><span>Rank</span></button>',
      '      <button type="button" class="tdso-tab" data-tab="account"><span class="tdso-tab-ic">👤</span><span>Conta</span></button>',
      '    </div>',
      '  </div>',
      '  <div class="tdso-body">',
      '    <div id="tdso-panel-chat" class="tdso-panel active"></div>',
      '    <div id="tdso-panel-friends" class="tdso-panel"></div>',
      '    <div id="tdso-panel-map" class="tdso-panel"></div>',
      '    <div id="tdso-panel-ranking" class="tdso-panel"></div>',
      '    <div id="tdso-panel-account" class="tdso-panel"></div>',
      '  </div>',
      '</div>',
      '<div id="tdso-profile-sheet"></div>'
    ].join('');
    document.body.appendChild(overlay);

    els.overlay = overlay;
    els.urlRow = overlay.querySelector('#tdso-url-row');
    els.urlInput = overlay.querySelector('#tdso-url');
    els.connectBtn = overlay.querySelector('#tdso-connect');
    els.status = overlay.querySelector('#tdso-status');
    els.chatPanel = overlay.querySelector('#tdso-panel-chat');
    els.friendsPanel = overlay.querySelector('#tdso-panel-friends');
    els.mapPanel = overlay.querySelector('#tdso-panel-map');
    els.rankPanel = overlay.querySelector('#tdso-panel-ranking');
    els.accountPanel = overlay.querySelector('#tdso-panel-account');
    els.profileSheet = overlay.querySelector('#tdso-profile-sheet');

    els.urlInput.value = state.url;
    setStatus(state.statusText, state.statusKind);
    syncUrlRowVisibility();
    updateFab();

    overlay.addEventListener('error', function (e) {
      if (e.target && e.target.classList && e.target.classList.contains('tdso-av-img')) {
        e.target.style.display = 'none';
      }
    }, true);

    overlay.querySelector('#tdso-close').addEventListener('click', closeModal);
    overlay.querySelector('#tdso-toggle-url').addEventListener('click', function () {
      state.showUrlBar = !state.showUrlBar;
      syncUrlRowVisibility();
    });
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) closeModal();
      if (e.target === els.profileSheet) closeProfileSheet();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (state.profileView) closeProfileSheet();
        else if (state.open) closeModal();
      }
    });

    els.connectBtn.addEventListener('click', function () { connectServer(false); });

    var tabs = overlay.querySelectorAll('.tdso-tab');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].addEventListener('click', function () { switchTab(this.getAttribute('data-tab')); });
    }

    window.addEventListener('message', handleOAuthMessage);
    window.addEventListener('resize', repositionFab);

    renderChatView();
    renderFriends();
    renderMapView();
    renderRanking();
    renderAccount();
  }

  function handleOAuthMessage(event) {
    var msg = event && event.data;
    if (!msg || msg.type !== 'tds_oauth') return;
    if (state.url) {
      try { if (event.origin !== new URL(state.url).origin) return; } catch (_) {}
    }
    if (!msg.ok || !msg.token) { setStatus(msg.error || 'Falha no login social.', 'err'); return; }
    state.token = msg.token;
    state.user = msg.user || state.user;
    state.connected = true;
    if (state.user && state.user.email) state.lastKnownEmail = state.user.email;
    writeStorage(KEY_TOKEN, state.token);
    syncUrlRowVisibility();
    updateFab();
    setStatus(msg.isNew ? 'Conta criada via rede social!' : 'Login social concluído!', 'ok');
    renderAccount();
    renderChatView();
    loadState(true);
    loadRanking(true);
    loadChat(true);
    loadFriends(true);
  }

  function openModal() {
    state.open = true;
    document.body.classList.add('tdso-modal-open');
    els.overlay.classList.add('open');
    if (!state.connected && !state.connecting) connectServer(false);
    else {
      if (state.connected && isTransientStatus(state.statusText)) setConnectedStatus();
      else if (state.connecting && !state.statusText) setStatus('Conectando ao servidor...', 'info');
      refreshActiveTab();
    }
    startPolling();
    if (state.pixOrder && state.pixStatus === 'PENDING') startPixPolling();
  }

  function closeModal() {
    state.open = false;
    closeProfileSheet();
    document.body.classList.remove('tdso-modal-open');
    els.overlay.classList.remove('open');
    stopPolling();
    stopPixPolling();
  }

  function refreshActiveTab() {
    if (!state.connected) return;
    if (state.tab === 'chat') {
      if (state.chatMode === 'global') loadChat(true);
      else if (state.dmPeer) loadDmThread(state.dmPeer, true);
      else loadDmConversations(true);
    } else if (state.tab === 'friends') {
      loadFriends(true);
    } else if (state.tab === 'map') {
      if (state.mapMode === 'castles') loadCastleTargets(true);
      else loadTerritories(true);
    } else if (state.tab === 'ranking') {
      loadRanking(true);
    } else if (state.tab === 'account' && state.token) {
      loadState(true);
    }
  }

  function switchTab(tab) {
    state.tab = tab;
    var tabs = els.overlay.querySelectorAll('.tdso-tab');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].classList.toggle('active', tabs[i].getAttribute('data-tab') === tab);
    }
    els.chatPanel.classList.toggle('active', tab === 'chat');
    els.friendsPanel.classList.toggle('active', tab === 'friends');
    els.mapPanel.classList.toggle('active', tab === 'map');
    els.rankPanel.classList.toggle('active', tab === 'ranking');
    els.accountPanel.classList.toggle('active', tab === 'account');
    refreshActiveTab();
    startPolling();
  }

  // ---------- CHAT (Global + Privado) ----------
  function renderChatView() {
    if (!els.chatPanel) return;
    var dmN = Number(state.dmUnread) || 0;
    els.chatPanel.innerHTML = [
      '<div class="tdso-subtabs">',
      '  <button type="button" class="tdso-subtab ' + (state.chatMode === 'global' ? 'active' : '') + '" id="tdso-sub-global">🌍 Global</button>',
      '  <button type="button" class="tdso-subtab ' + (state.chatMode === 'dm' ? 'active' : '') + '" id="tdso-sub-dm">✉️ Privado <span id="tdso-badge-dm" class="tdso-pill-badge" style="display:' + (dmN > 0 ? 'inline-flex' : 'none') + ';">' + (dmN > 9 ? '9+' : dmN) + '</span></button>',
      '</div>',
      '<div id="tdso-chat-content" class="tdso-col"></div>'
    ].join('');
    els.chatPanel.querySelector('#tdso-sub-global').addEventListener('click', function () {
      state.chatMode = 'global'; renderChatView(); loadChat(true); startPolling();
    });
    els.chatPanel.querySelector('#tdso-sub-dm').addEventListener('click', function () {
      state.chatMode = 'dm'; renderChatView();
      if (state.token) { if (state.dmPeer) loadDmThread(state.dmPeer, true); else loadDmConversations(true); }
      startPolling();
    });

    if (state.chatMode === 'global') renderGlobalChatShell();
    else if (!state.token || !state.user) {
      els.chatPanel.querySelector('#tdso-chat-content').innerHTML = '<div class="tdso-card"><div class="tdso-empty">Faça login na aba <strong>Conta</strong> para usar o chat privado.</div></div>';
    } else if (state.dmPeer) renderDmThread();
    else renderDmList();
  }

  function renderGlobalChatShell() {
    var host = els.chatPanel.querySelector('#tdso-chat-content');
    if (!host) return;
    var logged = !!(state.token && state.user);
    host.innerHTML = [
      '<div id="tdso-chat-box" class="tdso-chat-box"></div>',
      '<form id="tdso-chat-form" class="tdso-row">',
      '  <input id="tdso-chat-input" class="tdso-input" type="text" maxlength="180" placeholder="' + (logged ? 'Escreva no chat global...' : 'Faça login na aba Conta') + '" ' + (logged ? '' : 'disabled') + ' />',
      '  <button id="tdso-chat-send" type="submit" class="tdso-btn tdso-btn-primary" ' + (logged ? '' : 'disabled') + '>Enviar</button>',
      '</form>'
    ].join('');
    host.querySelector('#tdso-chat-form').addEventListener('submit', function (e) { e.preventDefault(); sendChat(); });
    renderChatMessages();
  }

  function renderChatMessages() {
    var box = els.chatPanel.querySelector('#tdso-chat-box');
    if (!box) return;
    if (!state.chat.length) { box.innerHTML = '<div class="tdso-empty">Sem mensagens ainda.</div>'; return; }
    box.innerHTML = state.chat.map(function (m) {
      var info = { username: m.user, displayName: m.displayName, avatar: m.avatar || '👑', avatarUrl: m.avatarUrl, clanTag: m.clanTag, frameColor: m.frameColor, vip: m.vip, isAdmin: m.isAdmin };
      return '<div class="tdso-msg">' +
        '<span class="tdso-click-user" data-profile="' + esc(m.user) + '">' + avatarHtml(info, 28) + '</span>' +
        '<div class="tdso-msg-body">' +
        '  <div class="tdso-msg-head">' +
        '    <span class="' + (m.vip ? 'tdso-msg-user vip' : 'tdso-msg-user') + ' tdso-click-user" data-profile="' + esc(m.user) + '">' + nameLabel(info) + '</span>' +
        '    <span class="tdso-msg-time">' + esc(formatTime(m.at)) + '</span>' +
        '  </div>' +
        '  <div>' + esc(m.text) + '</div>' +
        '</div></div>';
    }).join('');
    bindProfileClicks(box);
    box.scrollTop = box.scrollHeight;
  }

  function sendChat() {
    var input = els.chatPanel.querySelector('#tdso-chat-input');
    var sendBtn = els.chatPanel.querySelector('#tdso-chat-send');
    if (!input || !state.token) return;
    var text = (input.value || '').trim();
    if (!text) return;
    sendBtn.disabled = true;
    apiFetch('/api/chat', { method: 'POST', body: { text: text } }, 20000)
      .then(function (data) {
        input.value = '';
        if (Array.isArray(data.messages)) { state.chat = data.messages; renderChatMessages(); }
        else loadChat(true);
        setStatus('Mensagem enviada!', 'ok');
      })
      .catch(function (err) { if (!handleAuthError(err, true)) setStatus(err.message, 'err'); })
      .finally(function () { if (sendBtn) sendBtn.disabled = false; });
  }

  function renderDmList() {
    var host = els.chatPanel.querySelector('#tdso-chat-content');
    if (!host) return;
    var listHtml = state.dmConversations.length
      ? state.dmConversations.map(function (c) {
          var p = c.profile || { username: c.peer };
          var badge = c.unread > 0 ? '<span class="tdso-pill-badge">' + (c.unread > 9 ? '9+' : c.unread) + '</span>' : '';
          var prefix = (state.user && c.lastFrom === state.user.username) ? 'Você: ' : '';
          return '<div class="tdso-item" data-dm-peer="' + esc(c.peer) + '" style="cursor:pointer;">' +
            avatarHtml(p, 36) +
            '<div class="tdso-item-info">' +
            '  <div class="tdso-item-name">' + nameLabel(p) + '</div>' +
            '  <div class="tdso-item-sub">' + esc(prefix + c.lastText) + '</div>' +
            '</div>' +
            '<div class="tdso-col" style="align-items:flex-end;gap:4px;">' +
            '  <span class="tdso-msg-time">' + esc(formatTime(c.lastAt)) + '</span>' + badge +
            '</div></div>';
        }).join('')
      : '<div class="tdso-empty">Nenhuma conversa privada ainda. Adicione amigos ou toque em um jogador para conversar.</div>';

    host.innerHTML = [
      '<div class="tdso-row" style="justify-content:space-between;">',
      '  <span class="tdso-note">Mensagens privadas</span>',
      '  <button type="button" id="tdso-dm-new" class="tdso-btn tdso-btn-primary tdso-btn-sm">+ Nova conversa</button>',
      '</div>',
      '<div class="tdso-col">' + listHtml + '</div>'
    ].join('');
    host.querySelector('#tdso-dm-new').addEventListener('click', function () { switchTab('friends'); });
    bindAttrClick(host, 'data-dm-peer', openDmWith);
  }

  function renderDmThread() {
    var host = els.chatPanel.querySelector('#tdso-chat-content');
    if (!host) return;
    var p = state.dmPeerInfo || { username: state.dmPeer };
    var addBtn = state.dmFriendship === 'none'
      ? '<button type="button" id="tdso-dm-add" class="tdso-btn tdso-btn-ghost tdso-btn-sm">+ Amigo</button>'
      : (state.dmFriendship === 'pending_in' ? '<button type="button" id="tdso-dm-accept" class="tdso-btn tdso-btn-green tdso-btn-sm">Aceitar</button>' : '');

    var msgsHtml = state.dmMessages.length
      ? state.dmMessages.map(function (m) {
          var mine = state.user && m.from === state.user.username;
          var tick = mine ? (m.readAt ? ' ✓✓' : ' ✓') : '';
          return '<div class="tdso-dm-bubble ' + (mine ? 'tdso-dm-out' : 'tdso-dm-in') + '">' +
            '<div>' + esc(m.text) + '</div>' +
            '<div class="tdso-dm-meta">' + esc(formatTime(m.at)) + tick + '</div></div>';
        }).join('')
      : '<div class="tdso-empty">Envie a primeira mensagem para ' + esc(p.displayName || p.username) + '!</div>';

    host.innerHTML = [
      '<div class="tdso-item" style="padding:7px 9px;">',
      '  <button type="button" id="tdso-dm-back" class="tdso-btn tdso-btn-ghost tdso-btn-sm">←</button>',
      '  <span class="tdso-click-user" data-profile="' + esc(p.username) + '" style="flex:1;min-width:0;">' +
           avatarHtml(p, 30) +
      '    <div style="min-width:0;"><div class="tdso-item-name">' + nameLabel(p) + '</div><div class="tdso-item-sub">' + esc(formatSeen(p.lastSeen)) + '</div></div>',
      '  </span>' + addBtn + '</div>',
      '<div id="tdso-dm-box" class="tdso-chat-box">' + msgsHtml + '</div>',
      '<form id="tdso-dm-form" class="tdso-row">',
      '  <input id="tdso-dm-input" class="tdso-input" type="text" maxlength="260" placeholder="Mensagem privada..." />',
      '  <button id="tdso-dm-send" type="submit" class="tdso-btn tdso-btn-primary">Enviar</button>',
      '</form>'
    ].join('');

    bindProfileClicks(host);
    host.querySelector('#tdso-dm-back').addEventListener('click', function () { state.dmPeer = null; renderDmList(); loadDmConversations(true); });
    var ab = host.querySelector('#tdso-dm-add'); if (ab) ab.addEventListener('click', function () { friendAction('request', state.dmPeer); });
    var ac = host.querySelector('#tdso-dm-accept'); if (ac) ac.addEventListener('click', function () { friendAction('accept', state.dmPeer); });
    host.querySelector('#tdso-dm-form').addEventListener('submit', function (e) { e.preventDefault(); sendDm(); });
    var box = host.querySelector('#tdso-dm-box'); if (box) box.scrollTop = box.scrollHeight;
  }

  function sendDm() {
    var input = els.chatPanel.querySelector('#tdso-dm-input');
    var sendBtn = els.chatPanel.querySelector('#tdso-dm-send');
    if (!input || !state.dmPeer) return;
    var text = (input.value || '').trim();
    if (!text) return;
    sendBtn.disabled = true;
    apiFetch('/api/dm/' + encodeURIComponent(state.dmPeer), { method: 'POST', body: { text: text } }, 20000)
      .then(function (data) {
        input.value = '';
        if (Array.isArray(data.messages)) { state.dmMessages = data.messages; renderDmThread(); }
        else loadDmThread(state.dmPeer, true);
      })
      .catch(function (err) { if (!handleAuthError(err)) setStatus(err.message, 'err'); })
      .finally(function () { if (sendBtn) sendBtn.disabled = false; });
  }

  // ---------- AMIGOS ----------
  function friendAction(action, target) {
    var path = action === 'accept' ? '/api/friends/accept' : (action === 'remove' ? '/api/friends/remove' : '/api/friends/request');
    apiFetch(path, { method: 'POST', body: { target: target } }, 20000)
      .then(function (data) {
        if (action === 'request') setStatus(data.status === 'accepted' ? 'Agora vocês são amigos!' : (data.status === 'already_friends' ? 'Já são amigos.' : 'Pedido de amizade enviado!'), 'ok');
        else if (action === 'accept') setStatus('Pedido aceito! Vocês agora são amigos.', 'ok');
        else setStatus('Relação atualizada.', 'info');
        loadFriends(true);
        if (state.dmPeer === target) loadDmThread(target, true);
        if (state.profileView && state.profileView.username === target) openProfileSheet(target);
        if (state.friendSearchDone) {
          var qEl = els.friendsPanel.querySelector('#tdso-fr-search');
          searchPlayers(qEl ? qEl.value : '');
        }
      })
      .catch(function (err) { if (!handleAuthError(err)) setStatus(err.message, 'err'); });
  }

  function renderFriends() {
    if (!els.friendsPanel) return;
    if (!state.token || !state.user) {
      els.friendsPanel.innerHTML = '<div class="tdso-card"><div class="tdso-empty">Faça login na aba <strong>Conta</strong> para adicionar amigos e conversar em privado.</div></div>';
      return;
    }
    var prevQ = (els.friendsPanel.querySelector('#tdso-fr-search') && els.friendsPanel.querySelector('#tdso-fr-search').value) || '';
    var searchHtml = state.friendSearchResults.map(function (u) {
      var btn = u.friendship === 'self'
        ? '<span class="tdso-note">Você</span>'
        : (u.friendship === 'accepted'
          ? '<button type="button" class="tdso-btn tdso-btn-primary tdso-btn-sm" data-dm-open="' + esc(u.username) + '">💬</button>'
          : (u.friendship === 'pending_out'
            ? '<span class="tdso-note">Enviado</span>'
            : (u.friendship === 'pending_in'
              ? '<button type="button" class="tdso-btn tdso-btn-green tdso-btn-sm" data-fr-accept="' + esc(u.username) + '">Aceitar</button>'
              : '<button type="button" class="tdso-btn tdso-btn-gold tdso-btn-sm" data-fr-add="' + esc(u.username) + '">+ Add</button>')));
      var atkBtn = u.friendship === 'self' ? '' : '<button type="button" class="tdso-btn tdso-btn-red tdso-btn-sm" data-atk-jump="' + esc(u.username) + '" title="Atacar castelo">⚔️</button>';
      return '<div class="tdso-item">' + avatarHtml(u, 32) +
        '<div class="tdso-item-info" data-profile="' + esc(u.username) + '">' +
        '  <div class="tdso-item-name">' + nameLabel(u) + '</div>' +
        '  <div class="tdso-item-sub">@' + esc(u.username.replace(/^@/, '')) + ' · ⚔️ ' + formatNum(u.power) + ' · 🏰 Nv.' + (u.castleWallLevel || 1) + '</div>' +
        '</div>' + atkBtn + btn + '</div>';
    }).join('');

    var incomingHtml = state.incomingFriends.length
      ? '<div class="tdso-card" style="border-color:#d97706;"><div class="tdso-card-title">📩 Pedidos recebidos (' + state.incomingFriends.length + ')</div>' +
        state.incomingFriends.map(function (u) {
          return '<div class="tdso-item">' + avatarHtml(u, 32) +
            '<div class="tdso-item-info" data-profile="' + esc(u.username) + '"><div class="tdso-item-name">' + nameLabel(u) + '</div><div class="tdso-item-sub">' + esc(u.username) + '</div></div>' +
            '<button type="button" class="tdso-btn tdso-btn-green tdso-btn-sm" data-fr-accept="' + esc(u.username) + '">✓</button>' +
            '<button type="button" class="tdso-btn tdso-btn-danger tdso-btn-sm" data-fr-remove="' + esc(u.username) + '">×</button></div>';
        }).join('') + '</div>' : '';

    var listHtml = state.friends.length
      ? state.friends.map(function (u) {
          var onlineDot = isOnlineRecent(u.lastSeen) ? '🟢 ' : '';
          return '<div class="tdso-item">' + avatarHtml(u, 34) +
            '<div class="tdso-item-info" data-profile="' + esc(u.username) + '">' +
            '  <div class="tdso-item-name">' + onlineDot + nameLabel(u) + '</div>' +
            '  <div class="tdso-item-sub">⚔️ ' + formatNum(u.power) + ' · ' + esc(formatSeen(u.lastSeen)) + '</div>' +
            '</div>' +
            '<button type="button" class="tdso-btn tdso-btn-primary tdso-btn-sm" data-dm-open="' + esc(u.username) + '">💬</button>' +
            '<button type="button" class="tdso-btn tdso-btn-red tdso-btn-sm" data-atk-jump="' + esc(u.username) + '" title="Atacar castelo">⚔️</button>' +
            '<button type="button" class="tdso-btn tdso-btn-danger tdso-btn-sm" data-fr-remove="' + esc(u.username) + '">×</button></div>';
        }).join('')
      : '<div class="tdso-empty">Você ainda não adicionou amigos. Busque jogadores acima!</div>';

    var outHtml = state.outgoingFriends.length
      ? '<div class="tdso-card"><div class="tdso-card-title">⏳ Pedidos enviados (' + state.outgoingFriends.length + ')</div>' +
        state.outgoingFriends.map(function (u) {
          return '<div class="tdso-item">' + avatarHtml(u, 28) +
            '<div class="tdso-item-info" data-profile="' + esc(u.username) + '"><div class="tdso-item-name">' + nameLabel(u) + '</div></div>' +
            '<button type="button" class="tdso-btn tdso-btn-ghost tdso-btn-sm" data-fr-remove="' + esc(u.username) + '">Cancelar</button></div>';
        }).join('') + '</div>' : '';

    els.friendsPanel.innerHTML = [
      '<div class="tdso-card">',
      '  <div class="tdso-card-title"><span>🔍 Adicionar pessoa</span><button type="button" id="tdso-fr-refresh" class="tdso-btn tdso-btn-ghost tdso-btn-sm">↻</button></div>',
      '  <form id="tdso-fr-form" class="tdso-row">',
      '    <input id="tdso-fr-search" class="tdso-input" type="text" placeholder="Buscar @usuário ou nome..." value="' + esc(prevQ) + '" autocapitalize="none" />',
      '    <button type="submit" class="tdso-btn tdso-btn-primary">Buscar</button>',
      '  </form>',
      state.friendSearchDone ? (searchHtml || '<div class="tdso-note">Nenhum resultado encontrado.</div>') : '<div class="tdso-note">Deixe em branco e toque em Buscar para ver os jogadores do reino.</div>',
      '</div>',
      incomingHtml,
      '<div class="tdso-card"><div class="tdso-card-title">👥 Meus amigos (' + state.friends.length + ')</div>' + listHtml + '</div>',
      outHtml
    ].join('');

    bindProfileClicks(els.friendsPanel);
    els.friendsPanel.querySelector('#tdso-fr-refresh').addEventListener('click', function () { loadFriends(false); });
    els.friendsPanel.querySelector('#tdso-fr-form').addEventListener('submit', function (e) { e.preventDefault(); searchPlayers(els.friendsPanel.querySelector('#tdso-fr-search').value); });
    bindAttrClick(els.friendsPanel, 'data-fr-add', function (u) { friendAction('request', u); });
    bindAttrClick(els.friendsPanel, 'data-fr-accept', function (u) { friendAction('accept', u); });
    bindAttrClick(els.friendsPanel, 'data-fr-remove', function (u) { friendAction('remove', u); });
    bindAttrClick(els.friendsPanel, 'data-dm-open', openDmWith);
    bindAttrClick(els.friendsPanel, 'data-atk-jump', function (u) { openCastleAttackTab(u); });
  }

  // ---------- GUERRA (Castelos PvP + Mapa de Territórios) ----------
  function renderMapView() {
    if (!els.mapPanel) return;
    els.mapPanel.innerHTML = [
      '<div class="tdso-subtabs">',
      '  <button type="button" class="tdso-subtab ' + (state.mapMode === 'castles' ? 'active' : '') + '" id="tdso-sub-castles">🏰 Castelos (PvP)</button>',
      '  <button type="button" class="tdso-subtab ' + (state.mapMode === 'territories' ? 'active' : '') + '" id="tdso-sub-terr">🗺️ Territórios</button>',
      '</div>',
      '<div id="tdso-map-content" class="tdso-col"></div>'
    ].join('');

    els.mapPanel.querySelector('#tdso-sub-castles').addEventListener('click', function () {
      state.mapMode = 'castles'; renderMapView(); loadCastleTargets(true);
    });
    els.mapPanel.querySelector('#tdso-sub-terr').addEventListener('click', function () {
      state.mapMode = 'territories'; renderMapView(); loadTerritories(true);
    });

    if (state.mapMode === 'castles') renderCastlesPanel();
    else renderTerritoriesPanel();
  }

  function openCastleAttackTab(targetUsername) {
    closeProfileSheet();
    state.mapMode = 'castles';
    switchTab('map');
    if (targetUsername && state.token) {
      doAttackCastle(targetUsername, state.castleReinforceGold || 0, false);
    }
  }

  function renderCastlesPanel() {
    var host = els.mapPanel.querySelector('#tdso-map-content');
    if (!host) return;
    if (!state.token || !state.user) {
      host.innerHTML = '<div class="tdso-card"><div class="tdso-empty">Faça login na aba <strong>Conta</strong> para atacar castelos, melhorar sua muralha e ativar escudos.</div></div>';
      return;
    }

    var u = state.user;
    var r = u.resources || { food: 0, wood: 0, stone: 0, iron: 0 };
    var wallLvl = Number(u.castleWallLevel) || 1;
    var wallMax = Number(u.castleWallMax) || 20;
    var wallPct = Number(u.castleWallBonusPct) || (wallLvl * 5);
    var wallCost = Number(u.castleWallUpgradeCost) || (wallLvl < wallMax ? wallLvl * 350 : 0);
    var shields = state.catalogShields || FALLBACK_SHIELDS;
    var myShieldTxt = u.castleShielded
      ? '🛡️ Escudo ativo (' + formatRemaining(u.castleShieldRemainingMs) + ')'
      : '⚠️ Sem escudo (pode ser atacado)';

    var prevRefEl = host.querySelector('#tdso-c-ref');
    if (prevRefEl) state.castleReinforceGold = Math.max(0, Math.min(10000, Math.floor(Number(prevRefEl.value) || 0)));

    var raidReportHtml = '';
    if (state.lastCastleRaid) {
      var lr = state.lastCastleRaid;
      var bd = lr.breakdown || {};
      var resLoot = (bd.lootFood || 0) + (bd.lootWood || 0) + (bd.lootStone || 0) + (bd.lootIron || 0);
      raidReportHtml = '<div class="tdso-battle-box" style="border-color:' + (lr.victory ? '#22c55e' : '#ef4444') + ';">' +
        '<div><strong>' + (lr.victory ? '🔥 CASTELO SAQUEADO!' : '🛡️ ATAQUE REPELIDO!') + '</strong> contra <strong>' + esc(lr.target) + '</strong></div>' +
        '<div>Ataque: ' + formatNum(bd.attackerTotal) + ' (+' + (bd.attackerRollPct || 0) + '% sorte) · Defesa: ' + formatNum(bd.defenderTotal) + ' (Muralha Nv.' + (bd.wallLevel || 1) + ', +' + (bd.wallBonusPct || 5) + '%)</div>' +
        (lr.victory
          ? '<div style="color:#4ade80;">Saque: +🪙 ' + formatNum(bd.lootGold) + ' ouro · +📦 ' + formatNum(resLoot) + ' rec. (🌾' + formatNum(bd.lootFood) + ' 🪵' + formatNum(bd.lootWood) + ' 🪨' + formatNum(bd.lootStone) + ' ⛏️' + formatNum(bd.lootIron) + ') · +' + formatNum(bd.powerGain) + ' poder!</div>' +
            '<div class="tdso-note">O castelo inimigo ganhou escudo automático de 30 min.</div>'
          : '<div style="color:#fca5a5;">A muralha inimiga segurou seu exército. O defensor recebeu troféu de +' + formatNum(bd.defenseTrophy) + ' ouro.</div>') +
        '</div>';
    }

    var targetsHtml = state.castleTargets.length
      ? state.castleTargets.map(function (t) {
          var loot = t.estimatedLoot || {};
          var statusBtn;
          if (t.castleShielded) {
            statusBtn = '<span class="tdso-note" style="color:#7dd3fc;">🛡️ ' + esc(formatRemaining(t.castleShieldRemainingMs)) + '</span>';
          } else if (t.pairCooldownRemainingMs > 0) {
            statusBtn = '<span class="tdso-note" style="color:#fbbf24;">⏳ ' + esc(formatRemaining(t.pairCooldownRemainingMs)) + '</span>';
          } else {
            statusBtn = '<button type="button" class="tdso-btn tdso-btn-red tdso-btn-sm" data-atk-castle="' + esc(t.username) + '"' + (state.busyCastle ? ' disabled' : '') + '>⚔️ Atacar</button>';
          }
          return '<div class="tdso-item">' +
            avatarHtml(t, 34) +
            '<div class="tdso-item-info" data-profile="' + esc(t.username) + '">' +
            '  <div class="tdso-item-name">' + nameLabel(t) + '</div>' +
            '  <div class="tdso-item-sub">⚔️ ' + formatNum(t.power) + ' · 🧱 Nv.' + (t.castleWallLevel || 1) + ' (~' + formatNum(t.defenseEstimate) + ' def)</div>' +
            '  <div class="tdso-item-sub" style="color:#4ade80;">Saque est.: 🪙' + formatNum(loot.gold) + ' · 📦' + formatNum(loot.totalRes) + '</div>' +
            '</div>' + statusBtn + '</div>';
        }).join('')
      : '<div class="tdso-empty">Nenhum outro castelo encontrado ainda. Quando mais jogadores criarem conta, eles aparecem aqui para você atacar!</div>';

    var logsHtml = state.castleLogs.length
      ? state.castleLogs.slice(0, 12).map(function (l) {
          var isAtk = l.attacker === u.username;
          var won = l.winner === u.username;
          var tag = isAtk ? (won ? '⚔️ Você saqueou' : '❌ Falhou contra') : (won ? '🛡️ Você defendeu de' : '🔥 Você foi saqueado por');
          var other = isAtk ? l.defender : l.attacker;
          var resSum = (l.lootFood || 0) + (l.lootWood || 0) + (l.lootStone || 0) + (l.lootIron || 0);
          var lootTxt = (l.lootGold > 0 || resSum > 0) ? (' · 🪙' + formatNum(l.lootGold) + ' 📦' + formatNum(resSum)) : '';
          return '<div class="tdso-note" style="padding:6px 8px;background:#081220;border-radius:8px;border-left:3px solid ' + (won ? '#22c55e' : '#ef4444') + ';">' +
            '<strong>' + tag + ' ' + esc(other) + '</strong> (' + formatNum(l.attackerPower) + ' vs ' + formatNum(l.defenderPower) + ')' + lootTxt +
            ' <span style="float:right;color:#64748b;">' + esc(formatTime(l.at)) + '</span></div>';
        }).join('')
      : '<div class="tdso-note">Nenhuma batalha entre castelos registrada ainda.</div>';

    host.innerHTML = [
      '<div class="tdso-card">',
      '  <div class="tdso-card-title"><span>🏰 Meu Castelo Online</span><button type="button" id="tdso-c-refresh" class="tdso-btn tdso-btn-ghost tdso-btn-sm">↻</button></div>',
      '  <div class="tdso-note" style="color:' + (u.castleShielded ? '#7dd3fc' : '#fde68a') + ';">' + myShieldTxt + '</div>',
      '  <div class="tdso-stats-grid">',
      '    <div class="tdso-stat"><div class="tdso-stat-v">' + formatNum(u.power) + '</div><div class="tdso-stat-l">Poder</div></div>',
      '    <div class="tdso-stat"><div class="tdso-stat-v">Nv.' + wallLvl + ' (+' + wallPct + '%)</div><div class="tdso-stat-l">Muralha</div></div>',
      '    <div class="tdso-stat"><div class="tdso-stat-v">🪙 ' + formatNum(u.gold) + '</div><div class="tdso-stat-l">Ouro</div></div>',
      '  </div>',
      '  <div class="tdso-res-strip">',
      '    <div class="tdso-res-pill">🌾 ' + formatNum(r.food) + '</div>',
      '    <div class="tdso-res-pill">🪵 ' + formatNum(r.wood) + '</div>',
      '    <div class="tdso-res-pill">🪨 ' + formatNum(r.stone) + '</div>',
      '    <div class="tdso-res-pill">⛏️ ' + formatNum(r.iron) + '</div>',
      '  </div>',
      '  <div class="tdso-row">',
      wallLvl < wallMax
        ? '<button type="button" id="tdso-c-wall" class="tdso-btn tdso-btn-primary" style="flex:1;"' + (state.busyCastle ? ' disabled' : '') + '>🧱 Upar Muralha (' + formatNum(wallCost) + ' ouro)</button>'
        : '<span class="tdso-note">Muralha no nível máximo!</span>',
      '  </div>',
      '  <div class="tdso-note">Escudo de Paz (quebra se você atacar outro castelo):</div>',
      '  <div class="tdso-row" style="flex-wrap:wrap;">' + Object.keys(shields).map(function (id) {
        var s = shields[id];
        return '<button type="button" class="tdso-btn tdso-btn-ghost tdso-btn-sm" data-shield="' + esc(id) + '"' + (state.busyCastle ? ' disabled' : '') + '>🛡️ ' + esc(s.label.replace('Escudo ', '')) + ' (' + formatNum(s.price) + ')</button>';
      }).join('') + '</div>',
      '</div>',
      raidReportHtml,
      '<div class="tdso-card">',
      '  <div class="tdso-card-title"><span>🎯 Castelos para Atacar</span><span class="tdso-note">Saque: 10% ouro / 15% rec.</span></div>',
      '  <div class="tdso-row">',
      '    <span class="tdso-note" style="white-space:nowrap;">Reforço (ouro):</span>',
      '    <input id="tdso-c-ref" class="tdso-input" type="number" min="0" max="10000" value="' + esc(state.castleReinforceGold) + '" inputmode="numeric" />',
      '  </div>',
      '  <div class="tdso-note">Cada 1 ouro extra soma +2 poder de ataque. Seu castelo local offline nunca é afetado.</div>',
      '  <div class="tdso-col">' + targetsHtml + '</div>',
      '</div>',
      '<div class="tdso-card"><div class="tdso-card-title">📜 Relatórios de Raide</div>' + logsHtml + '</div>'
    ].join('');

    bindProfileClicks(host);
    host.querySelector('#tdso-c-refresh').addEventListener('click', function () { loadCastleTargets(false); });
    var wallBtn = host.querySelector('#tdso-c-wall');
    if (wallBtn) wallBtn.addEventListener('click', doUpgradeWall);
    bindAttrClick(host, 'data-shield', doBuyShield);
    bindAttrClick(host, 'data-atk-castle', function (target) {
      var refVal = Math.max(0, Math.min(10000, Math.floor(Number((host.querySelector('#tdso-c-ref') || {}).value) || 0)));
      state.castleReinforceGold = refVal;
      doAttackCastle(target, refVal, false);
    });
  }

  function doUpgradeWall() {
    state.busyCastle = true; renderCastlesPanel();
    apiFetch('/api/castle/upgrade-wall', { method: 'POST', body: {} }, 20000)
      .then(function (data) {
        if (data.user) state.user = data.user;
        setStatus('Muralha evoluída para Nv.' + data.wallLevel + ' (+' + data.wallBonusPct + '% defesa, +' + data.addedPower + ' poder)!', 'ok');
        renderAccount();
        loadRanking(true);
        return loadCastleTargets(true);
      })
      .catch(function (err) { if (!handleAuthError(err)) setStatus(err.message, 'err'); })
      .finally(function () { state.busyCastle = false; if (state.mapMode === 'castles') renderCastlesPanel(); });
  }

  function doBuyShield(shieldId) {
    state.busyCastle = true; renderCastlesPanel();
    apiFetch('/api/castle/shield', { method: 'POST', body: { shieldId: shieldId } }, 20000)
      .then(function (data) {
        if (data.user) state.user = data.user;
        setStatus('🛡️ ' + data.shieldLabel + ' ativado no seu castelo!', 'ok');
        renderAccount();
        return loadCastleTargets(true);
      })
      .catch(function (err) { if (!handleAuthError(err)) setStatus(err.message, 'err'); })
      .finally(function () { state.busyCastle = false; if (state.mapMode === 'castles') renderCastlesPanel(); });
  }

  function doAttackCastle(target, reinforceGold, breakShield) {
    state.busyCastle = true;
    if (state.mapMode === 'castles') renderCastlesPanel();
    setStatus('Marchando tropas até o castelo de ' + target + '...', 'info');
    apiFetch('/api/castle/attack', {
      method: 'POST',
      body: { target: target, reinforceGold: reinforceGold || 0, breakShield: !!breakShield }
    }, 25000)
      .then(function (data) {
        if (data.user) state.user = data.user;
        state.lastCastleRaid = { victory: !!data.victory, target: target, breakdown: data.breakdown || {} };
        setStatus(
          data.victory ? 'Vitória! Você saqueou o castelo de ' + target + '!' : 'Derrota! O castelo de ' + target + ' resistiu ao ataque.',
          data.victory ? 'ok' : 'warn'
        );
        renderAccount();
        loadRanking(true);
        return loadCastleTargets(true);
      })
      .catch(function (err) {
        if (err && err.data && err.data.needsShieldBreak && !breakShield) {
          if (window.confirm('Atacar outro castelo vai remover seu Escudo de Paz atual. Deseja atacar mesmo assim?')) {
            state.busyCastle = false;
            doAttackCastle(target, reinforceGold, true);
            return;
          }
          setStatus('Ataque cancelado (seu escudo foi mantido).', 'info');
          return;
        }
        if (!handleAuthError(err)) setStatus(err.message, 'err');
      })
      .finally(function () { state.busyCastle = false; if (state.mapMode === 'castles') renderCastlesPanel(); });
  }

  function renderTerritoriesPanel() {
    var host = els.mapPanel.querySelector('#tdso-map-content');
    if (!host) return;
    if (!state.territories.length) {
      host.innerHTML = '<div class="tdso-card"><div class="tdso-empty">Mapa ainda não carregado. <button type="button" id="tdso-map-init" class="tdso-btn tdso-btn-primary tdso-btn-sm">Carregar mapa</button></div></div>';
      var initBtn = host.querySelector('#tdso-map-init');
      if (initBtn) initBtn.addEventListener('click', function () { loadTerritories(false); });
      return;
    }

    var myName = state.user ? state.user.username : '';
    var myTerr = state.territories.filter(function (t) { return myName && t.owner === myName; });
    var totalIncome = myTerr.reduce(function (acc, t) { return acc + (Number(t.incomeGold) || 0); }, 0);
    var totalPending = myTerr.reduce(function (acc, t) { return acc + (Number(t.pendingGold) || 0); }, 0);

    var gridHtml = state.territories.map(function (t) {
      var isMine = myName && t.owner === myName;
      var cls = 'tdso-tile' + (isMine ? ' mine' : (t.owner ? ' enemy' : '')) + (t.id === state.selectedTerritoryId ? ' selected' : '');
      var stars = t.tier === 3 ? '★★★' : (t.tier === 2 ? '★★' : '★');
      var ownerTxt = isMine ? 'Seu domínio' : (t.ownerInfo ? (t.ownerInfo.displayName || t.ownerInfo.username) : 'Neutro');
      var borderStyle = (!isMine && t.ownerInfo) ? 'border-color:' + safeColor(t.ownerInfo.frameColor) + ';' : '';
      return '<button type="button" class="' + cls + '" data-terr="' + esc(t.id) + '" style="' + borderStyle + '">' +
        (t.shielded ? '<span class="tdso-tile-shield">🛡️</span>' : '') +
        '<span class="tdso-tile-ic">' + esc(t.icon) + '</span>' +
        '<span class="tdso-tile-name">' + esc(t.name) + '</span>' +
        '<span class="tdso-tile-stars">' + stars + '</span>' +
        '<span class="tdso-tile-owner">' + esc(ownerTxt) + '</span></button>';
    }).join('');

    var sel = state.territories.find(function (t) { return t.id === state.selectedTerritoryId; }) || state.territories[0];
    var selMine = myName && sel.owner === myName;
    var defEstimate = sel.ownerInfo
      ? Math.round((Math.floor((sel.ownerInfo.power || 0) * 0.65) + sel.garrisonPower) * (1 + sel.defenseBonus / 100))
      : Math.round(sel.garrisonPower * (1 + sel.defenseBonus / 100));

    var ownerRow = sel.ownerInfo
      ? '<span class="tdso-click-user" data-profile="' + esc(sel.ownerInfo.username) + '">' + avatarHtml(sel.ownerInfo, 24) + ' <strong>' + nameLabel(sel.ownerInfo) + '</strong></span>'
      : '<strong>Guarnição Neutra</strong>';

    var actionsHtml = !state.token || !state.user
      ? '<div class="tdso-note">Faça login na aba <strong>Conta</strong> para conquistar territórios.</div>'
      : (selMine
        ? '<div class="tdso-note">Tributos acumulados: <strong>🪙 ' + formatNum(sel.pendingGold) + '</strong> ouro · <strong>📦 ' + formatNum(sel.pendingRes) + '</strong> rec.</div>' +
          '<button type="button" id="tdso-t-collect" class="tdso-btn tdso-btn-green"' + (sel.canCollect && !state.busyMap ? '' : ' disabled') + '>💰 Coletar tributos</button>' +
          '<div class="tdso-row"><input id="tdso-t-ref-gold" class="tdso-input" type="number" min="100" max="10000" value="250" inputmode="numeric" />' +
          '<button type="button" id="tdso-t-reinforce" class="tdso-btn tdso-btn-primary"' + (state.busyMap ? ' disabled' : '') + '>🛡️ Reforçar</button></div>'
        : (sel.shielded
          ? '<div class="tdso-note-warn">🛡️ Sob escudo após captura recente. Libera em <strong>' + esc(formatRemaining(sel.shieldRemainingMs)) + '</strong>.</div>'
          : '<div class="tdso-row"><input id="tdso-t-atk-gold" class="tdso-input" type="number" min="0" max="10000" value="0" inputmode="numeric" />' +
            '<button type="button" id="tdso-t-attack" class="tdso-btn tdso-btn-gold"' + (state.busyMap ? ' disabled' : '') + '>⚔️ ' + (sel.owner ? 'Disputar' : 'Conquistar') + '</button></div>' +
            '<div class="tdso-note">Seu poder: <strong>' + formatNum(state.user.power) + '</strong> vs Defesa ~<strong>' + formatNum(defEstimate) + '</strong>.</div>'));

    var battleReportHtml = state.lastBattle
      ? '<div class="tdso-battle-box" style="border-color:' + (state.lastBattle.victory ? '#22c55e' : '#ef4444') + ';">' +
        '<div><strong>' + (state.lastBattle.victory ? '🎉 VITÓRIA!' : '💀 DERROTA!') + '</strong> em <strong>' + esc(state.lastBattle.territoryName) + '</strong></div>' +
        '<div>Ataque: ' + formatNum((state.lastBattle.breakdown || {}).attackerTotal) + ' · Defesa: ' + formatNum((state.lastBattle.breakdown || {}).defenderTotal) + '</div></div>'
      : '';

    var army = state.catalogArmy || FALLBACK_ARMY;
    var armyHtml = Object.keys(army).map(function (id) {
      var p = army[id];
      return '<div class="tdso-pkg"><div><div class="tdso-pkg-name">' + esc(p.label) + '</div><div class="tdso-pkg-price">🪙 ' + formatNum(p.price) + ' ouro</div></div>' +
        '<button type="button" class="tdso-btn tdso-btn-primary tdso-btn-sm" data-army="' + esc(id) + '"' + (state.busyMap || !state.user ? ' disabled' : '') + '>Treinar</button></div>';
    }).join('');

    var histHtml = state.battles.slice(0, 10).map(function (b) {
      return '<div class="tdso-note" style="padding:5px 7px;background:#081220;border-radius:8px;"><strong>' + esc(b.winner) + '</strong> venceu em <strong>' + esc(b.territoryName) + '</strong> (' +
        esc(b.attacker) + ' ' + formatNum(b.attackerPower) + ' vs ' + esc(b.defender || 'Neutro') + ' ' + formatNum(b.defenderPower) + ') <span style="float:right;color:#64748b;">' + esc(formatTime(b.at)) + '</span></div>';
    }).join('');

    host.innerHTML = [
      '<div class="tdso-card">',
      '  <div class="tdso-card-title"><span>🏰 ' + myTerr.length + '/' + state.territories.length + ' · +' + formatNum(totalIncome) + '/h</span>' +
      '    <div class="tdso-row"><button type="button" id="tdso-t-collect-all" class="tdso-btn tdso-btn-green tdso-btn-sm"' + (myTerr.length && !state.busyMap ? '' : ' disabled') + '>Coletar (' + formatNum(totalPending) + ')</button>' +
      '    <button type="button" id="tdso-map-refresh" class="tdso-btn tdso-btn-ghost tdso-btn-sm">↻</button></div></div>',
      '  <div class="tdso-map-grid">' + gridHtml + '</div></div>',
      battleReportHtml,
      '<div class="tdso-terr-detail">',
      '  <div class="tdso-card-title"><span>' + esc(sel.icon) + ' ' + esc(sel.name) + '</span><span class="tdso-note">' + esc(sel.region) + '</span></div>',
      '  <div class="tdso-row" style="justify-content:space-between;font-size:12.5px;"><span>Dono: ' + ownerRow + '</span><span>🛡️ +' + sel.defenseBonus + '%</span></div>',
      '  <div class="tdso-stats-grid">' +
      '    <div class="tdso-stat"><div class="tdso-stat-v">' + formatNum(sel.garrisonPower) + '</div><div class="tdso-stat-l">Guarnição</div></div>' +
      '    <div class="tdso-stat"><div class="tdso-stat-v">+' + formatNum(sel.incomeGold) + '</div><div class="tdso-stat-l">Ouro/h</div></div>' +
      '    <div class="tdso-stat"><div class="tdso-stat-v">+' + formatNum(sel.incomeRes) + '</div><div class="tdso-stat-l">Rec/h</div></div></div>',
      actionsHtml, '</div>',
      '<div class="tdso-card"><div class="tdso-card-title">⚔️ Treinar Exército</div>' + armyHtml + '</div>',
      histHtml ? '<div class="tdso-card"><div class="tdso-card-title">📜 Últimas Batalhas</div>' + histHtml + '</div>' : ''
    ].join('');

    bindProfileClicks(host);
    bindAttrClick(host, 'data-terr', function (id) { state.selectedTerritoryId = id; renderTerritoriesPanel(); });
    host.querySelector('#tdso-map-refresh').addEventListener('click', function () { loadTerritories(false); });
    var ca = host.querySelector('#tdso-t-collect-all'); if (ca) ca.addEventListener('click', function () { doCollectTerritory(''); });
    var co = host.querySelector('#tdso-t-collect'); if (co) co.addEventListener('click', function () { doCollectTerritory(sel.id); });
    var ab = host.querySelector('#tdso-t-attack'); if (ab) ab.addEventListener('click', function () { doAttackTerritory(sel.id, Math.floor(Number((host.querySelector('#tdso-t-atk-gold') || {}).value) || 0)); });
    var rb = host.querySelector('#tdso-t-reinforce'); if (rb) rb.addEventListener('click', function () { doReinforceTerritory(sel.id, Math.floor(Number((host.querySelector('#tdso-t-ref-gold') || {}).value) || 0)); });
    bindAttrClick(host, 'data-army', doTrainArmy);
  }

  function doAttackTerritory(territoryId, reinforceGold) {
    state.busyMap = true; renderTerritoriesPanel();
    apiFetch('/api/territories/attack', { method: 'POST', body: { territoryId: territoryId, reinforceGold: reinforceGold } }, 25000)
      .then(function (data) {
        if (data.user) state.user = data.user;
        state.lastBattle = { victory: !!data.victory, territoryName: data.territory ? data.territory.name : territoryId, breakdown: data.breakdown || {} };
        setStatus(data.victory ? 'Território conquistado! 🛡️ Escudo de 15 min ativado.' : 'Ataque repelido!', data.victory ? 'ok' : 'warn');
        renderAccount(); loadRanking(true); return loadTerritories(true);
      })
      .catch(function (err) { if (!handleAuthError(err)) setStatus(err.message, 'err'); })
      .finally(function () { state.busyMap = false; if (state.mapMode === 'territories') renderTerritoriesPanel(); });
  }

  function doReinforceTerritory(territoryId, gold) {
    state.busyMap = true; renderTerritoriesPanel();
    apiFetch('/api/territories/reinforce', { method: 'POST', body: { territoryId: territoryId, gold: gold } }, 20000)
      .then(function (data) {
        if (data.user) state.user = data.user;
        setStatus('Guarnição reforçada em +' + formatNum(data.addedGarrison) + ' poder!', 'ok');
        renderAccount(); return loadTerritories(true);
      })
      .catch(function (err) { if (!handleAuthError(err)) setStatus(err.message, 'err'); })
      .finally(function () { state.busyMap = false; if (state.mapMode === 'territories') renderTerritoriesPanel(); });
  }

  function doCollectTerritory(territoryId) {
    state.busyMap = true; renderTerritoriesPanel();
    apiFetch('/api/territories/collect', { method: 'POST', body: territoryId ? { territoryId: territoryId } : {} }, 20000)
      .then(function (data) {
        if (data.user) state.user = data.user;
        setStatus('Coletado: +' + formatNum(data.goldEarned) + ' ouro e +' + formatNum(data.resEarned) + ' recursos!', 'ok');
        renderAccount(); return loadTerritories(true);
      })
      .catch(function (err) { if (!handleAuthError(err)) setStatus(err.message, 'err'); })
      .finally(function () { state.busyMap = false; if (state.mapMode === 'territories') renderTerritoriesPanel(); });
  }

  function doTrainArmy(packId) {
    state.busyMap = true; renderTerritoriesPanel();
    apiFetch('/api/army/train', { method: 'POST', body: { packId: packId } }, 20000)
      .then(function (data) {
        if (data.user) state.user = data.user;
        setStatus('Exército treinado! +' + formatNum(data.addedPower) + ' poder permanente.', 'ok');
        renderAccount(); loadRanking(true);
      })
      .catch(function (err) { if (!handleAuthError(err)) setStatus(err.message, 'err'); })
      .finally(function () { state.busyMap = false; if (state.mapMode === 'territories') renderTerritoriesPanel(); });
  }

  // ---------- RANKING ----------
  function renderRanking() {
    if (!els.rankPanel) return;
    var items = state.ranking.length
      ? state.ranking.map(function (r, idx) {
          var medal = idx === 0 ? '🥇' : (idx === 1 ? '🥈' : (idx === 2 ? '🥉' : '#' + (idx + 1)));
          var sh = r.castleShielded ? ' 🛡️' : '';
          return '<div class="tdso-item" data-profile="' + esc(r.username) + '" style="cursor:pointer;">' +
            '<span class="tdso-rank-pos">' + medal + '</span>' +
            avatarHtml(r, 32) +
            '<div class="tdso-item-info">' +
            '  <div class="tdso-item-name">' + nameLabel(r) + sh + '</div>' +
            '  <div class="tdso-item-sub">⚔️ ' + formatNum(r.power) + ' · 🪙 ' + formatNum(r.gold) + ' · 🧱Nv.' + (r.castleWallLevel || 1) + ' · ' + (r.wins || 0) + 'V/' + (r.losses || 0) + 'D</div>' +
            '</div></div>';
        }).join('')
      : '<div class="tdso-empty">Nenhum jogador no ranking ainda.</div>';

    els.rankPanel.innerHTML = [
      '<div class="tdso-row" style="justify-content:space-between;">',
      '  <span class="tdso-note">Toque em um jogador para ver o perfil ou atacar</span>',
      '  <button type="button" id="tdso-rank-refresh" class="tdso-btn tdso-btn-ghost tdso-btn-sm">↻ Atualizar</button>',
      '</div><div class="tdso-col">' + items + '</div>'
    ].join('');
    els.rankPanel.querySelector('#tdso-rank-refresh').addEventListener('click', function () { loadRanking(false); });
    bindProfileClicks(els.rankPanel);
  }

  // ---------- PERFIL PÚBLICO ----------
  function renderProfileSheet() {
    if (!els.profileSheet || !state.profileView) return;
    var pv = state.profileView;
    if (pv.loading) {
      els.profileSheet.innerHTML = '<div class="tdso-sheet-card"><div class="tdso-empty">Carregando perfil de ' + esc(pv.username) + '...</div></div>';
      return;
    }
    if (pv.error || !pv.data) {
      els.profileSheet.innerHTML = '<div class="tdso-sheet-card"><div class="tdso-note-warn">' + esc(pv.error || 'Erro ao carregar perfil.') + '</div><button type="button" id="tdso-ps-close" class="tdso-btn tdso-btn-ghost">Fechar</button></div>';
      els.profileSheet.querySelector('#tdso-ps-close').addEventListener('click', closeProfileSheet);
      return;
    }

    var p = pv.data;
    var frBtn = '';
    if (p.friendship === 'self') frBtn = '<button type="button" id="tdso-ps-edit" class="tdso-btn tdso-btn-primary">✏️ Editar meu perfil</button>';
    else if (state.token) {
      if (p.friendship === 'accepted') frBtn = '<button type="button" id="tdso-ps-rem" class="tdso-btn tdso-btn-danger tdso-btn-sm">Remover amigo</button>';
      else if (p.friendship === 'pending_in') frBtn = '<button type="button" id="tdso-ps-acc" class="tdso-btn tdso-btn-green tdso-btn-sm">Aceitar pedido</button>';
      else if (p.friendship === 'pending_out') frBtn = '<button type="button" id="tdso-ps-rem" class="tdso-btn tdso-btn-ghost tdso-btn-sm">Cancelar pedido</button>';
      else frBtn = '<button type="button" id="tdso-ps-add" class="tdso-btn tdso-btn-gold tdso-btn-sm">+ Amigo</button>';
    }

    var dmBtn = (state.token && p.friendship !== 'self') ? '<button type="button" id="tdso-ps-dm" class="tdso-btn tdso-btn-primary tdso-btn-sm">💬 Mensagem</button>' : '';
    var atkBtn = (state.token && p.friendship !== 'self')
      ? (p.castleShielded
        ? '<span class="tdso-note" style="color:#7dd3fc;">🛡️ Castelo protegido (' + esc(formatRemaining(p.castleShieldRemainingMs)) + ')</span>'
        : '<button type="button" id="tdso-ps-atk" class="tdso-btn tdso-btn-red tdso-btn-sm">⚔️ Atacar castelo</button>')
      : '';
    var mapBtn = (Array.isArray(p.territories) && p.territories.length) ? '<button type="button" id="tdso-ps-map" class="tdso-btn tdso-btn-ghost tdso-btn-sm">🗺️ Território</button>' : '';
    var terrList = (Array.isArray(p.territories) && p.territories.length)
      ? '<div class="tdso-note">Territórios: ' + p.territories.map(function (t) { return esc(t.icon + ' ' + t.name); }).join(', ') + '</div>'
      : '<div class="tdso-note">Nenhum território dominado ainda.</div>';

    els.profileSheet.innerHTML = [
      '<div class="tdso-sheet-card">',
      '  <div class="tdso-row">' + avatarHtml(p, 58) +
      '    <div style="flex:1;min-width:0;"><div style="font-weight:800;font-size:16px;color:#f8fafc;">' + nameLabel(p) + '</div>' +
      '    <div class="tdso-note">' + esc(p.username) + ' · ' + esc(formatSeen(p.lastSeen)) + '</div>' +
      '    <div class="tdso-note">🧱 Muralha Nv.' + (p.castleWallLevel || 1) + ' (+' + ((p.castleWallLevel || 1) * 5) + '% def)</div></div></div>',
      p.bio ? '<div class="tdso-card" style="padding:8px 10px;font-size:12.5px;color:#cbd5e1;">' + esc(p.bio) + '</div>' : '',
      '  <div class="tdso-stats-grid">' +
      '    <div class="tdso-stat"><div class="tdso-stat-v">' + formatNum(p.power) + '</div><div class="tdso-stat-l">Poder</div></div>' +
      '    <div class="tdso-stat"><div class="tdso-stat-v">' + formatNum(p.gold) + '</div><div class="tdso-stat-l">Ouro</div></div>' +
      '    <div class="tdso-stat"><div class="tdso-stat-v">' + (p.wins || 0) + '/' + (p.losses || 0) + '</div><div class="tdso-stat-l">V/D</div></div></div>',
      terrList,
      '  <div class="tdso-row" style="flex-wrap:wrap;justify-content:center;">' + frBtn + dmBtn + atkBtn + mapBtn + '</div>',
      '  <button type="button" id="tdso-ps-close" class="tdso-btn tdso-btn-ghost">Fechar</button>',
      '</div>'
    ].join('');

    els.profileSheet.querySelector('#tdso-ps-close').addEventListener('click', closeProfileSheet);
    var bEdit = els.profileSheet.querySelector('#tdso-ps-edit');
    if (bEdit) bEdit.addEventListener('click', function () {
      closeProfileSheet(); state.editingProfile = true; state.editAvatar = state.user.avatar || '👑'; state.editFrame = state.user.frameColor || '#38bdf8'; switchTab('account'); renderAccount();
    });
    var bAdd = els.profileSheet.querySelector('#tdso-ps-add'); if (bAdd) bAdd.addEventListener('click', function () { friendAction('request', p.username); });
    var bAcc = els.profileSheet.querySelector('#tdso-ps-acc'); if (bAcc) bAcc.addEventListener('click', function () { friendAction('accept', p.username); });
    var bRem = els.profileSheet.querySelector('#tdso-ps-rem'); if (bRem) bRem.addEventListener('click', function () { friendAction('remove', p.username); });
    var bDm = els.profileSheet.querySelector('#tdso-ps-dm'); if (bDm) bDm.addEventListener('click', function () { openDmWith(p.username); });
    var bAtk = els.profileSheet.querySelector('#tdso-ps-atk'); if (bAtk) bAtk.addEventListener('click', function () { openCastleAttackTab(p.username); });
    var bMap = els.profileSheet.querySelector('#tdso-ps-map'); if (bMap) bMap.addEventListener('click', function () {
      state.selectedTerritoryId = p.territories[0].id; state.mapMode = 'territories'; closeProfileSheet(); switchTab('map');
    });
  }

  // ---------- CONTA / PERFIL / OAUTH / PIX / ADMIN ----------
  function renderSocialButtonsHtml(linkedProviders) {
    var linked = Array.isArray(linkedProviders) ? linkedProviders : [];
    return '<div class="tdso-soc-grid">' + SOCIAL_META.map(function (p) {
      var ready = !!state.oauth[p.id];
      var isLinked = linked.indexOf(p.id) !== -1;
      var tag = isLinked ? 'Vinculado ✓' : (ready ? '1 toque' : 'Configurar');
      return '<button type="button" class="tdso-soc-btn ' + p.cls + '" data-oauth="' + esc(p.id) + '">' +
        '<span class="tdso-soc-icon">' + esc(p.icon) + '</span><span>' + esc(p.label) + '</span><span class="tdso-soc-tag">' + esc(tag) + '</span></button>';
    }).join('') + '</div>';
  }

  function startSocialAuth(providerId) {
    var meta = SOCIAL_META.find(function (x) { return x.id === providerId; });
    if (!meta) return;
    var baseUrl = els.urlInput ? cleanUrl(els.urlInput.value) : state.url;
    if (!baseUrl) { setStatus('Informe a URL do servidor no Render primeiro.', 'err'); return; }
    state.url = baseUrl; writeStorage(KEY_URL, state.url);
    if (state.connected && !state.oauth[providerId]) { setStatus('Ative ' + meta.label + ' no Render definindo ' + meta.envHint + '.', 'warn'); return; }

    var nativeApp = isNativeApp();
    var returnUrl = nativeApp
      ? APP_OAUTH_RETURN_URL
      : (window.location.origin + window.location.pathname + window.location.search);
    var startUrl = state.url + '/api/auth/oauth/' + encodeURIComponent(providerId) + '/start?return_url=' + encodeURIComponent(returnUrl);
    if (state.token) startUrl += '&link_token=' + encodeURIComponent(state.token);

    if (nativeApp) {
      setStatus('Abrindo ' + meta.label + ' no navegador do sistema...', 'info');
      var cap = getCapacitor();
      if (cap && cap.Plugins && cap.Plugins.Browser && typeof cap.Plugins.Browser.open === 'function') {
        try {
          Promise.resolve(cap.Plugins.Browser.open({ url: startUrl })).catch(function () {
            setStatus('Não foi possível abrir o navegador do sistema. Tente novamente ou use usuário e senha.', 'err');
          });
          return;
        } catch (_) {}
      }
      var extWin = window.open(startUrl, '_system');
      if (!extWin) {
        setStatus('Abra o login ' + meta.label + ' no navegador externo do celular (Chrome) para concluir.', 'warn');
      }
      return;
    }

    if (isAndroidWebView()) {
      setStatus('Abrindo ' + meta.label + ' fora do WebView...', 'info');
      var wvWin = window.open(startUrl, '_system') || window.open(startUrl, '_blank', 'noopener');
      if (!wvWin) {
        setStatus('O login com ' + meta.label + ' exige o navegador do sistema (Chrome). Abra este site fora do WebView ou use usuário e senha.', 'warn');
      }
      return;
    }

    setStatus('Abrindo autenticação com ' + meta.label + '...', 'info');
    var popup = window.open(startUrl, 'tdso_oauth_' + providerId, 'width=500,height=660,menubar=no,toolbar=no,status=no');
    if (!popup) window.location.href = startUrl;
  }

  function renderAccount() {
    var box = els.accountPanel;
    if (!box) return;
    if (!state.token || !state.user) {
      box.innerHTML = [
        '<div class="tdso-card">',
        '  <div class="tdso-card-title">Entrar ou criar conta com rede social</div>',
        renderSocialButtonsHtml([]),
        '  <div class="tdso-note">Cria sua conta automaticamente no primeiro acesso ou conecta pelo mesmo e-mail.</div>',
        '  <div class="tdso-divider">ou com usuário e senha</div>',
        '  <input id="tdso-auth-user" class="tdso-input" type="text" placeholder="Usuário (ex.: @carlosp1985)" autocapitalize="none" autocomplete="username" />',
        '  <input id="tdso-auth-email" class="tdso-input" type="email" placeholder="E-mail (opcional no login, útil no cadastro/Pix)" autocapitalize="none" autocomplete="email" />',
        '  <input id="tdso-auth-pass" class="tdso-input" type="password" placeholder="Senha (mínimo 6 caracteres)" autocomplete="current-password" />',
        '  <div class="tdso-row"><button type="button" id="tdso-btn-login" class="tdso-btn tdso-btn-primary" style="flex:1;">Entrar</button><button type="button" id="tdso-btn-register" class="tdso-btn tdso-btn-ghost" style="flex:1;">Criar conta</button></div>',
        '</div>'
      ].join('');
      bindAttrClick(box, 'data-oauth', startSocialAuth);
      box.querySelector('#tdso-btn-login').addEventListener('click', function () { doAuth('login'); });
      box.querySelector('#tdso-btn-register').addEventListener('click', function () { doAuth('register'); });
      return;
    }

    var u = state.user;
    var prevName = (box.querySelector('#tdso-pix-name') && box.querySelector('#tdso-pix-name').value) || '';
    var prevEmail = (box.querySelector('#tdso-pix-email') && box.querySelector('#tdso-pix-email').value) || state.lastKnownEmail || u.email || '';
    var prevCpf = (box.querySelector('#tdso-pix-cpf') && box.querySelector('#tdso-pix-cpf').value) || '';

    var editorHtml = state.editingProfile ? [
      '<div class="tdso-card" style="border-color:#38bdf8;">',
      '  <div class="tdso-card-title"><span>✏️ Editar perfil</span><button type="button" id="tdso-pe-cancel" class="tdso-btn tdso-btn-ghost tdso-btn-sm">Fechar</button></div>',
      '  <input id="tdso-pe-name" class="tdso-input" type="text" maxlength="28" placeholder="Nome de exibição" value="' + esc(u.displayName || '') + '" />',
      '  <input id="tdso-pe-clan" class="tdso-input" type="text" maxlength="6" placeholder="Sigla do clã (ex.: TDS)" value="' + esc(u.clanTag || '') + '" autocapitalize="characters" />',
      '  <textarea id="tdso-pe-bio" class="tdso-textarea" rows="2" maxlength="160" placeholder="Seu lema ou bio...">' + esc(u.bio || '') + '</textarea>',
      '  <div class="tdso-note">Escolha seu emblema:</div>',
      '  <div class="tdso-av-picker">' + state.avatars.map(function (av) { return '<button type="button" class="tdso-av-opt ' + (state.editAvatar === av ? 'active' : '') + '" data-pick-av="' + esc(av) + '">' + esc(av) + '</button>'; }).join('') + '</div>',
      '  <div class="tdso-note">Cor da moldura:</div>',
      '  <div class="tdso-color-row">' + state.frames.map(function (fc) { return '<button type="button" class="tdso-color-opt ' + (state.editFrame === fc ? 'active' : '') + '" style="background:' + safeColor(fc) + ';" data-pick-fr="' + esc(fc) + '"></button>'; }).join('') + '</div>',
      '  <input id="tdso-pe-url" class="tdso-input" type="url" maxlength="250" placeholder="Link https:// de foto (opcional)" value="' + esc(u.avatarUrl || '') + '" />',
      '  <button type="button" id="tdso-pe-save" class="tdso-btn tdso-btn-green">Salvar perfil</button>',
      '</div>'
    ].join('') : '';

    var catalog = state.catalogBrl || FALLBACK_CATALOG_BRL;
    var pixStatusLabel = state.pixStatus === 'PENDING'
      ? 'Aguardando pagamento (PENDING) — verificação automática ativa'
      : (state.pixStatus ? 'Status do pedido: ' + state.pixStatus : 'Aguardando confirmação do PagBank');
    var pixHtml = state.pixOrder ? [
      '<div class="tdso-pix-box">',
      '  <div style="font-weight:700;font-size:13.5px;color:#4ade80;">Pix gerado · ' + esc(state.pixOrder.label) + ' (' + esc(state.pixOrder.priceText) + ')</div>',
      state.pixOrder.qrImg ? '<img class="tdso-pix-qr" src="' + esc(state.pixOrder.qrImg) + '" alt="QR Code Pix" />' : '<div class="tdso-note">Use o código Copia e Cola abaixo.</div>',
      state.pixOrder.qrText ? '<textarea class="tdso-textarea tdso-mono" rows="3" readonly>' + esc(state.pixOrder.qrText) + '</textarea>' : '',
      '  <div class="tdso-note">Pedido: <strong>' + esc(state.pixOrder.referenceId) + '</strong></div>',
      '  <div id="tdso-pix-status" class="tdso-note">' + esc(pixStatusLabel) + '</div>',
      '  <div class="tdso-row" style="width:100%;flex-wrap:wrap;justify-content:center;">' +
      (state.pixOrder.qrText ? '<button type="button" id="tdso-pix-copy" class="tdso-btn tdso-btn-primary tdso-btn-sm">Copiar Pix</button>' : '') +
      '    <button type="button" id="tdso-pix-check" class="tdso-btn tdso-btn-gold tdso-btn-sm"' + (state.pixChecking ? ' disabled' : '') + '>Verificar</button>' +
      '    <button type="button" id="tdso-pix-close" class="tdso-btn tdso-btn-ghost tdso-btn-sm">Fechar</button></div></div>'
    ].join('') : '';

    var adminHtml = u.isAdmin ? [
      '<div class="tdso-card">',
      '  <div class="tdso-card-title"><span>Painel Admin</span><span class="tdso-badge-admin">[ADMIN]</span></div>',
      '  <input id="tdso-adm-target" class="tdso-input" type="text" placeholder="Usuário alvo (vazio = você)" autocapitalize="none" />',
      '  <div class="tdso-row"><input id="tdso-adm-amount" class="tdso-input" type="number" min="1" max="10000000" value="5000" inputmode="numeric" />' +
      '  <button type="button" id="tdso-adm-grant" class="tdso-btn tdso-btn-primary">Admin +Ouro</button></div></div>'
    ].join('') : '';

    box.innerHTML = [
      '<div class="tdso-card">',
      '  <div class="tdso-row">' + avatarHtml(u, 52) +
      '    <div style="flex:1;min-width:0;"><div style="font-weight:800;font-size:15px;color:#f8fafc;">' + nameLabel(u) + '</div>' +
      '    <div class="tdso-note">' + esc(u.username) + (u.vip ? ' · VIP ativo 👑' : '') + ' · 🧱 Muralha Nv.' + (u.castleWallLevel || 1) + '</div>' +
      (u.bio ? '<div class="tdso-note" style="color:#cbd5e1;margin-top:2px;">' + esc(u.bio) + '</div>' : '') + '</div>' +
      '    <button type="button" id="tdso-refresh-state" class="tdso-btn tdso-btn-ghost tdso-btn-sm">↻</button></div>',
      '  <div class="tdso-stats-grid">' +
      '    <div class="tdso-stat"><div class="tdso-stat-v">' + formatNum(u.gold) + '</div><div class="tdso-stat-l">Ouro</div></div>' +
      '    <div class="tdso-stat"><div class="tdso-stat-v">' + formatNum(u.power) + '</div><div class="tdso-stat-l">Poder</div></div>' +
      '    <div class="tdso-stat"><div class="tdso-stat-v">' + (u.wins || 0) + '/' + (u.losses || 0) + '</div><div class="tdso-stat-l">V/D</div></div></div>',
      '  <button type="button" id="tdso-btn-edit-prof" class="tdso-btn tdso-btn-ghost">' + (state.editingProfile ? 'Fechar edição' : '✏️ Editar perfil / Avatar / Bio') + '</button>',
      '</div>',
      editorHtml,
      '<div class="tdso-card"><div class="tdso-card-title"><span>🔗 Vincular redes sociais</span></div>' + renderSocialButtonsHtml(u.linkedProviders || []) + '</div>',
      adminHtml,
      '<button type="button" id="tdso-btn-logout" class="tdso-btn tdso-btn-danger" style="width:100%;">Sair</button>'
    ].join('');

    bindAttrClick(box, 'data-oauth', startSocialAuth);
    box.querySelector('#tdso-refresh-state').addEventListener('click', function () {
      setStatus('Atualizando conta...', 'info');
      loadState(false).then(function (d) { if (d && d.user) setStatus('Conta atualizada!', 'ok'); });
    });
    box.querySelector('#tdso-btn-edit-prof').addEventListener('click', function () {
      state.editingProfile = !state.editingProfile;
      if (state.editingProfile) { state.editAvatar = u.avatar || '👑'; state.editFrame = u.frameColor || '#38bdf8'; }
      renderAccount();
    });
    if (state.editingProfile) {
      box.querySelector('#tdso-pe-cancel').addEventListener('click', function () { state.editingProfile = false; renderAccount(); });
      bindAttrClick(box, 'data-pick-av', function (av) { state.editAvatar = av; renderAccount(); });
      bindAttrClick(box, 'data-pick-fr', function (fc) { state.editFrame = fc; renderAccount(); });
      box.querySelector('#tdso-pe-save').addEventListener('click', saveProfile);
    }
    if (u.isAdmin) box.querySelector('#tdso-adm-grant').addEventListener('click', doAdminGrant);
    box.querySelector('#tdso-btn-logout').addEventListener('click', function () {
      stopPixPolling();
      state.token = ''; state.user = null; state.pixOrder = null; state.pixStatus = ''; state.lastKnownEmail = '';
      state.dmPeer = null; state.dmConversations = []; state.friends = []; state.incomingFriends = []; state.outgoingFriends = [];
      state.castleTargets = []; state.castleLogs = []; state.recentIncomingRaids = 0; state.dmUnread = 0; state.editingProfile = false;
      writeStorage(KEY_TOKEN, '');
      updateBadges();
      setStatus('Sessão encerrada.', 'info');
      renderAccount(); renderChatView(); renderMapView();
    });
  }

  function saveProfile() {
    var payload = {
      displayName: (els.accountPanel.querySelector('#tdso-pe-name') || {}).value || '',
      clanTag: (els.accountPanel.querySelector('#tdso-pe-clan') || {}).value || '',
      bio: (els.accountPanel.querySelector('#tdso-pe-bio') || {}).value || '',
      avatar: state.editAvatar,
      frameColor: state.editFrame,
      avatarUrl: (els.accountPanel.querySelector('#tdso-pe-url') || {}).value || ''
    };
    setStatus('Salvando perfil...', 'info');
    apiFetch('/api/profile/update', { method: 'POST', body: payload }, 20000)
      .then(function (data) {
        if (data.user) state.user = data.user;
        state.editingProfile = false;
        setStatus('Perfil salvo com sucesso!', 'ok');
        renderAccount(); loadRanking(true); loadChat(true);
      })
      .catch(function (err) { if (!handleAuthError(err)) setStatus(err.message, 'err'); });
  }

  function doAuth(mode) {
    var username = (els.accountPanel.querySelector('#tdso-auth-user').value || '').trim().toLowerCase();
    var email = (els.accountPanel.querySelector('#tdso-auth-email').value || '').trim().toLowerCase();
    var password = els.accountPanel.querySelector('#tdso-auth-pass').value || '';
    if (!/^[a-z0-9_@.-]{3,32}$/.test(username)) { setStatus('Usuário inválido (3-32 chars: letras, números, @ _ . -).', 'err'); return; }
    if (password.length < 6) { setStatus('A senha precisa ter pelo menos 6 caracteres.', 'err'); return; }
    setStatus(mode === 'register' ? 'Criando conta...' : 'Entrando...', 'info');
    apiFetch(mode === 'register' ? '/api/auth/register' : '/api/auth/login', {
      method: 'POST', body: { username: username, email: email, password: password }, showWakeHint: true
    }, 65000)
      .then(function (data) {
        state.token = data.token; state.user = data.user; state.connected = true;
        if (email) state.lastKnownEmail = email;
        writeStorage(KEY_TOKEN, state.token);
        syncUrlRowVisibility(); updateFab();
        setStatus(mode === 'register' ? 'Conta criada!' : 'Login efetuado!', 'ok');
        renderAccount(); renderChatView(); renderMapView();
        loadState(true); loadRanking(true); loadChat(true); loadFriends(true);
      })
      .catch(function (err) { setStatus(err.message, 'err'); });
  }

  function doAdminGrant() {
    var target = ((els.accountPanel.querySelector('#tdso-adm-target') || {}).value || '').trim().toLowerCase();
    var amount = Math.floor(Number((els.accountPanel.querySelector('#tdso-adm-amount') || {}).value) || 0);
    if (amount <= 0 || amount > 10000000) { setStatus('Informe um valor entre 1 e 10.000.000.', 'err'); return; }
    setStatus('Creditando ouro...', 'info');
    apiFetch('/api/admin/grant', { method: 'POST', body: { target: target || state.user.username, amount: amount } }, 25000)
      .then(function (data) {
        if (data.user && data.user.username === state.user.username) state.user = data.user;
        renderAccount(); loadRanking(true);
        setStatus('+' + formatNum(amount) + ' ouro creditado para ' + (data.user ? data.user.username : target) + '!', 'ok');
      })
      .catch(function (err) { if (!handleAuthError(err, true)) setStatus(err.message, 'err'); });
  }

  function updatePixStatusText(text) {
    var el = els.accountPanel && els.accountPanel.querySelector('#tdso-pix-status');
    if (el) el.textContent = text;
  }

  function stopPixPolling() {
    if (state.pixPollTimer) {
      clearInterval(state.pixPollTimer);
      state.pixPollTimer = null;
    }
  }

  function startPixPolling() {
    stopPixPolling();
    if (!state.token || !state.pixOrder || !state.pixOrder.referenceId || state.pixOrder.referenceId === '-') return;
    if (state.pixStatus && state.pixStatus !== 'PENDING') return;
    state.pixPollTimer = setInterval(function () {
      if (!state.open || !state.token || !state.pixOrder || !state.pixOrder.referenceId || state.pixOrder.referenceId === '-') {
        stopPixPolling();
        return;
      }
      if (state.pixStatus && state.pixStatus !== 'PENDING') {
        stopPixPolling();
        return;
      }
      verifyPixPayment(true);
    }, 5000);
  }

  function createPixOrder(packageId) {
    var pkg = (state.catalogBrl || FALLBACK_CATALOG_BRL)[packageId];
    if (!pkg) return;
    var customerName = ((els.accountPanel.querySelector('#tdso-pix-name') || {}).value || '').trim() || (state.user && state.user.username) || '';
    var customerEmail = ((els.accountPanel.querySelector('#tdso-pix-email') || {}).value || '').trim().toLowerCase();
    var taxId = ((els.accountPanel.querySelector('#tdso-pix-cpf') || {}).value || '').replace(/\D/g, '');
    if (!customerEmail || customerEmail.indexOf('@') === -1) { setStatus('Informe um e-mail válido para gerar o Pix.', 'err'); return; }
    if (taxId.length !== 11) { setStatus('Informe um CPF válido com 11 dígitos.', 'err'); return; }
    state.lastKnownEmail = customerEmail;
    stopPixPolling();
    state.busyPix = true; renderAccount();
    setStatus('Gerando cobrança Pix para ' + pkg.label + '...', 'info');
    apiFetch('/api/payments/pagbank/create', {
      method: 'POST', body: { packageId: packageId, customerName: customerName, customerEmail: customerEmail, taxId: taxId }, showWakeHint: true
    }, 65000)
      .then(function (data) {
        var order = data.order || {};
        var qr = Array.isArray(order.qr_codes) && order.qr_codes[0] ? order.qr_codes[0] : {};
        var qrImg = '';
        if (Array.isArray(qr.links)) {
          for (var i = 0; i < qr.links.length; i++) {
            var lnk = qr.links[i];
            if (lnk && lnk.href && String(lnk.rel || '').toUpperCase().indexOf('PNG') !== -1) { qrImg = lnk.href; break; }
          }
        }
        var refId = data.reference_id || order.reference_id || '';
        state.pixOrder = { referenceId: refId || '-', label: pkg.label, priceText: formatBRL(pkg.amountCents), qrText: qr.text || '', qrImg: qrImg };
        state.pixStatus = refId ? 'PENDING' : '';
        setStatus('Pix gerado! Copie o código ou escaneie o QR Code. Verificação automática ativa.', 'ok');
        if (refId) startPixPolling();
      })
      .catch(function (err) { handleAuthError(err); setStatus(err.message, 'err'); })
      .finally(function () { state.busyPix = false; renderAccount(); });
  }

  function verifyPixPayment(isAuto) {
    if (!state.pixOrder || !state.pixOrder.referenceId || state.pixOrder.referenceId === '-') {
      stopPixPolling();
      if (!isAuto) setStatus('Nenhum pedido Pix ativo para verificar.', 'warn');
      return Promise.resolve(false);
    }
    if (state.pixChecking) return Promise.resolve(false);
    var refId = state.pixOrder.referenceId;
    state.pixChecking = true;
    var chkBtn = els.accountPanel && els.accountPanel.querySelector('#tdso-pix-check');
    if (chkBtn) chkBtn.disabled = true;
    if (!isAuto) setStatus('Verificando status do pagamento Pix...', 'info');

    return apiFetch('/api/payments/pagbank/status/' + encodeURIComponent(refId), {}, 20000)
      .then(function (data) {
        if (!state.pixOrder || state.pixOrder.referenceId !== refId) return false;
        var ordStatus = String((data && data.status) || '').toUpperCase();
        state.pixStatus = ordStatus || state.pixStatus;

        if (data && data.paid === true) {
          stopPixPolling();
          if (data.user) state.user = data.user;
          state.pixOrder = null;
          state.pixStatus = 'PAID';
          setStatus('Pagamento Pix confirmado! Ouro/VIP creditado ✅', 'ok');
          renderAccount();
          loadState(true);
          loadRanking(true);
          return true;
        }

        if (!ordStatus || ordStatus === 'PENDING') {
          state.pixStatus = 'PENDING';
          updatePixStatusText('Aguardando pagamento (PENDING) — verificação automática ativa');
          if (!state.pixPollTimer && state.open) startPixPolling();
          if (!isAuto) setStatus('Pagamento ainda pendente (PENDING). Verificando automaticamente...', 'warn');
          return false;
        }

        stopPixPolling();
        updatePixStatusText('Status do pedido: ' + ordStatus);
        setStatus('Pagamento não confirmado (status: ' + ordStatus + ').', 'err');
        return false;
      })
      .catch(function (err) {
        if (!state.pixOrder || state.pixOrder.referenceId !== refId) return false;
        if (handleAuthError(err, true)) { stopPixPolling(); return false; }
        if (err && err.status === 404) {
          stopPixPolling();
          updatePixStatusText('Pedido não encontrado no servidor.');
          if (!isAuto) setStatus('Pedido Pix não encontrado no servidor.', 'err');
          return false;
        }
        if (!isAuto) setStatus('Erro ao verificar Pix: ' + err.message, 'err');
        return false;
      })
      .finally(function () {
        state.pixChecking = false;
        var btn = els.accountPanel && els.accountPanel.querySelector('#tdso-pix-check');
        if (btn) btn.disabled = false;
      });
  }

  function bindProfileClicks(container) { bindAttrClick(container, 'data-profile', openProfileSheet); }

  function bindAttrClick(container, attr, fn) {
    var nodes = container.querySelectorAll('[' + attr + ']');
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].addEventListener('click', function (e) { e.stopPropagation(); fn(this.getAttribute(attr)); });
    }
  }

  function copyText(text) {
    if (!text) return;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).then(function () { setStatus('Código Pix copiado ✅', 'ok'); }).catch(function () { fallbackCopy(text); });
      return;
    }
    fallbackCopy(text);
  }

  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.focus(); ta.select();
    try { document.execCommand('copy'); setStatus('Código Pix copiado ✅', 'ok'); }
    catch (_) { setStatus('Selecione e copie manualmente o código Pix.', 'warn'); }
    document.body.removeChild(ta);
  }

  var bootHealthRetryDone = false;
  // ===== Checkout Web-Only: Ronin Saigon Testnet L2 (chain_id=202601 / 0x31769) =====
  var RONIN_DEFAULT_CHAIN_ID = 202601;
  var RONIN_DEFAULT_CHAIN_HEX = '0x31769';
  var RONIN_DEFAULT_EXPLORER_TX = 'https://saigon-explorer.roninchain.com/tx/';
  var RONIN_STYLE_ID = 'tdso-ronin-styles';
  var RONIN_MOUNT_ID = 'tdso-ronin-shop-mount';

  function injectRoninStyles() {
    if (document.getElementById(RONIN_STYLE_ID)) return;
    var s = document.createElement('style');
    s.id = RONIN_STYLE_ID;
    s.textContent = [
      '#' + RONIN_MOUNT_ID + ' { margin-top: 14px; }',
      '.tdso-ronin-card { background: linear-gradient(180deg, rgba(16, 26, 48, 0.96), rgba(9, 15, 29, 0.98)); border: 1px solid rgba(56, 189, 248, 0.42); border-radius: 14px; padding: 12px; color: #e2e8f0; box-shadow: 0 8px 24px rgba(0,0,0,0.42); }',
      '.tdso-ronin-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px; }',
      '.tdso-ronin-title { font: 700 13.5px/1.2 "Cinzel", Georgia, serif; color: #f8e5a8; }',
      '.tdso-ronin-badge { font: 700 10px/1 "Inter", system-ui, sans-serif; padding: 4px 8px; border-radius: 999px; background: rgba(14, 165, 233, 0.16); border: 1px solid rgba(56, 189, 248, 0.48); color: #7dd3fc; white-space: nowrap; }',
      '.tdso-ronin-note { font-size: 11px; line-height: 1.4; color: #cbd5e1; margin: 6px 0; }',
      '.tdso-ronin-warn { font-size: 11px; line-height: 1.38; color: #fde68a; background: rgba(120, 53, 15, 0.34); border: 1px solid rgba(251, 191, 36, 0.38); border-radius: 9px; padding: 7px 9px; margin: 6px 0; }',
      '.tdso-ronin-ok { font-size: 11px; line-height: 1.38; color: #bbf7d0; background: rgba(20, 83, 45, 0.42); border: 1px solid rgba(74, 222, 128, 0.42); border-radius: 9px; padding: 7px 9px; margin: 6px 0; }',
      '.tdso-ronin-err { font-size: 11px; line-height: 1.38; color: #fecaca; background: rgba(127, 29, 29, 0.45); border: 1px solid rgba(248, 113, 113, 0.45); border-radius: 9px; padding: 7px 9px; margin: 6px 0; }',
      '.tdso-ronin-pkgs { display: flex; flex-direction: column; gap: 7px; margin-top: 8px; }',
      '.tdso-ronin-pkg { display: flex; align-items: center; justify-content: space-between; gap: 8px; background: rgba(15, 23, 42, 0.78); border: 1px solid rgba(217, 178, 74, 0.24); border-radius: 10px; padding: 8px 10px; }',
      '.tdso-ronin-pkg-name { font: 700 12px/1.2 "Inter", system-ui, sans-serif; color: #f8fafc; }',
      '.tdso-ronin-pkg-sub { font-size: 10.5px; color: #93c5fd; margin-top: 2px; }',
      '.tdso-ronin-row { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; margin-top: 7px; }',
      '.tdso-ronin-input { width: 100%; box-sizing: border-box; background: rgba(2, 6, 23, 0.85); color: #f8fafc; border: 1px solid rgba(148, 163, 184, 0.35); border-radius: 8px; padding: 8px 10px; font: 600 11.5px/1.2 ui-monospace, SFMono-Regular, monospace; }',
      '.tdso-ronin-btn { border: 1px solid rgba(217, 178, 74, 0.55); border-radius: 9px; padding: 7px 11px; font: 700 11px/1 "Inter", system-ui, sans-serif; cursor: pointer; background: linear-gradient(180deg, #f59e0b, #b45309); color: #0b1120; white-space: nowrap; }',
      '.tdso-ronin-btn.alt { background: rgba(30, 41, 59, 0.9); color: #e2e8f0; border-color: rgba(148, 163, 184, 0.42); }',
      '.tdso-ronin-btn.blue { background: linear-gradient(180deg, #0ea5e9, #0369a1); color: #f0f9ff; border-color: rgba(125, 211, 252, 0.55); }',
      '.tdso-ronin-btn:disabled { opacity: 0.55; cursor: not-allowed; }',
      '.tdso-ronin-order { margin-top: 9px; background: rgba(2, 6, 23, 0.65); border: 1px solid rgba(56, 189, 248, 0.32); border-radius: 10px; padding: 9px; }',
      '.tdso-ronin-link { color: #7dd3fc; font-weight: 700; text-decoration: underline; word-break: break-all; }'
    ].join('\n');
    (document.head || document.documentElement).appendChild(s);
  }

  function getRoninProvider() {
    if (window.ronin && window.ronin.provider && typeof window.ronin.provider.request === 'function') {
      return window.ronin.provider;
    }
    return null;
  }

  function formatWeiToRon(weiStr) {
    try {
      var w = BigInt(String(weiStr || '0'));
      var base = 1000000000000000000n;
      var whole = w / base;
      var frac = (w % base).toString().padStart(18, '0').replace(/0+$/, '');
      return frac ? (whole.toString() + '.' + frac.slice(0, 6) + ' RON') : (whole.toString() + ' RON');
    } catch (_) {
      return String(weiStr || '0') + ' wei';
    }
  }

  function weiToHex(weiStr) {
    return '0x' + BigInt(String(weiStr || '0')).toString(16);
  }

  function stopRoninPolling() {
    if (state.roninPollTimer) { clearInterval(state.roninPollTimer); state.roninPollTimer = null; }
    if (state.roninCountdownTimer) { clearInterval(state.roninCountdownTimer); state.roninCountdownTimer = null; }
  }

  function startRoninPolling(refId) {
    stopRoninPolling();
    if (isNativeApp() || !state.token || !refId) return;
    state.roninPollTimer = setInterval(function () {
      if (isNativeApp() || !state.token || !state.roninOrder || state.roninOrder.refId !== refId) { stopRoninPolling(); return; }
      var st = String(state.roninOrder.status || '').toUpperCase();
      if (st === 'PAID' || st === 'EXPIRED' || st === 'FAILED' || st === 'CANCELLED') { stopRoninPolling(); return; }
      pollRoninStatus(refId, true);
    }, 10000);
    state.roninCountdownTimer = setInterval(function () {
      if (!state.roninOrder || state.roninOrder.refId !== refId || isNativeApp()) { stopRoninPolling(); return; }
      if (Number(state.roninOrder.expiresAt || 0) + 60000 <= Date.now() && ['PENDING','CONFIRMING'].includes(String(state.roninOrder.status || '').toUpperCase())) {
        state.roninOrder.status = 'EXPIRED'; stopRoninPolling();
      }
      renderRoninShopCard();
    }, 1000);
  }

  function ensureRoninShopMount() {
    // Modo consumption-only estrito no APK Android / Capacitor:
    // nunca renderiza botão, carteira, texto ou link de compra externa.
    if (isNativeApp()) {
      var existingNative = document.getElementById(RONIN_MOUNT_ID);
      if (existingNative && existingNative.parentNode) existingNative.parentNode.removeChild(existingNative);
      stopRoninPolling();
      return null;
    }
    var shopTab = document.getElementById('tab-shop');
    if (!shopTab) return null;
    injectRoninStyles();
    var mount = document.getElementById(RONIN_MOUNT_ID);
    if (!mount) {
      mount = document.createElement('div');
      mount.id = RONIN_MOUNT_ID;
      shopTab.appendChild(mount);
    }
    return mount;
  }

  function setRoninNotice(text, kind) {
    state.roninNotice = text ? { text: text, kind: kind || 'note' } : null;
    renderRoninShopCard();
  }

  function connectRoninWallet() {
    var provider = getRoninProvider();
    if (!provider) {
      setRoninNotice('Carteira Ronin não detectada neste navegador. Informe seu endereço 0x abaixo para envio manual.', 'warn');
      return Promise.resolve('');
    }
    var chainHex = (state.ronin && state.ronin.chainHex) || RONIN_DEFAULT_CHAIN_HEX;
    return provider.request({ method: 'eth_requestAccounts' })
      .then(function (accounts) {
        var addr = Array.isArray(accounts) && accounts[0] ? String(accounts[0]).trim().toLowerCase() : '';
        if (!addr) throw new Error('Nenhuma conta Ronin retornada.');
        state.roninWallet = addr;
        return provider.request({ method: 'eth_chainId' })
          .then(function (curHex) {
            if (String(curHex || '').toLowerCase() !== String(chainHex).toLowerCase()) {
              return provider.request({
                method: 'wallet_switchEthereumChain',
                params: [{ chainId: chainHex }]
              }).catch(function () {
                return provider.request({
                  method: 'wallet_addEthereumChain',
                  params: [{
                    chainId: chainHex,
                    chainName: 'Ronin Saigon Testnet',
                    nativeCurrency: { name: 'RON', symbol: 'RON', decimals: 18 },
                    rpcUrls: ['https://saigon-testnet.roninchain.com/rpc'],
                    blockExplorerUrls: ['https://saigon-explorer.roninchain.com']
                  }]
                });
              });
            }
            return null;
          })
          .then(function () {
            setRoninNotice('Carteira conectada na rede Saigon L2 (' + chainHex + '): ' + addr.slice(0, 6) + '…' + addr.slice(-4), 'ok');
            return addr;
          });
      })
      .catch(function (err) {
        setRoninNotice('Falha ao conectar carteira Ronin: ' + ((err && err.message) || 'cancelado'), 'err');
        return '';
      });
  }

  function startRoninPurchase(itemId) {
    if (isNativeApp()) return;
    if (!state.token) {
      setRoninNotice('Entre na sua conta Online (botão "Online" no topo) para finalizar a compra na Web.', 'warn');
      openModal();
      switchTab('account');
      return;
    }
    var mount = document.getElementById(RONIN_MOUNT_ID);
    var walletInput = mount && mount.querySelector('#tdso-ronin-wallet-in');
    var wallet = String((walletInput && walletInput.value) || state.roninWallet || '').trim().toLowerCase();
    if (!/^0x[a-f0-9]{40}$/.test(wallet)) {
      setRoninNotice('Conecte a Ronin Wallet ou informe seu endereço 0x + 40 caracteres hex.', 'warn');
      return;
    }
    state.roninWallet = wallet;
    state.roninBusy = true;
    renderRoninShopCard();
    apiFetch('/api/payments/ronin/create', {
      method: 'POST',
      body: { itemId: itemId, walletAddress: wallet, channel: 'web' }
    }, 25000)
      .then(function (data) {
        state.roninOrder = {
          refId: data.refId || data.reference_id,
          itemId: data.itemId || itemId,
          label: data.label || itemId,
          gold: data.gold || 0,
          vip: !!data.vip,
          expectedWei: data.expectedWei,
          treasuryAddress: data.treasuryAddress,
          walletAddress: data.walletAddress,
          chainId: data.chainId || RONIN_DEFAULT_CHAIN_ID,
          chainHex: data.chainHex || RONIN_DEFAULT_CHAIN_HEX,
          explorerTxBase: data.explorerTxBase || RONIN_DEFAULT_EXPLORER_TX,
          status: data.status || 'PENDING',
          expiresAt: Number(data.expiresAt || 0),
          txHash: data.txHash || '',
          confirmations: 0,
          minConfirmations: data.minConfirmations || 2,
          explorerUrl: ''
        };
        startRoninPolling(state.roninOrder.refId);
        var provider = getRoninProvider();
        if (provider) {
          setRoninNotice('Pedido criado! Confirme a transação na sua carteira Ronin...', 'note');
          return provider.request({
            method: 'eth_sendTransaction',
            params: [{
              from: wallet,
              to: data.treasuryAddress,
              value: weiToHex(data.expectedWei)
            }]
          }).then(function (txHash) {
            var cleanTx = String(txHash || '').trim().toLowerCase();
            if (cleanTx) {
              state.roninOrder.txHash = cleanTx;
              return verifyRoninTx(state.roninOrder.refId, cleanTx);
            }
            return null;
          }).catch(function (txErr) {
            setRoninNotice('Pedido criado, mas o envio pela carteira não foi concluído. A detecção automática continuará; use o fallback manual apenas se necessário. (' + ((txErr && txErr.message) || '') + ')', 'warn');
          });
        }
        setRoninNotice('Pedido criado! Envie exatamente ' + formatWeiToRon(data.expectedWei) + ' para a tesouraria na Saigon L2. O servidor detectará o pagamento automaticamente.', 'ok');
        return null;
      })
      .catch(function (err) {
        if (!handleAuthError(err, true)) {
          setRoninNotice((err && err.message) || 'Erro ao criar pedido Ronin.', 'err');
        }
      })
      .finally(function () {
        state.roninBusy = false;
        renderRoninShopCard();
      });
  }

  function verifyRoninTx(refId, txHash) {
    if (isNativeApp()) return Promise.resolve(false);
    var cleanTx = String(txHash || '').trim().toLowerCase();
    if (!/^0x[a-f0-9]{64}$/.test(cleanTx)) {
      setRoninNotice('Informe um txHash válido (0x + 64 caracteres hex).', 'err');
      return Promise.resolve(false);
    }
    state.roninBusy = true;
    renderRoninShopCard();
    return apiFetch('/api/payments/ronin/verify', {
      method: 'POST',
      body: { refId: refId, txHash: cleanTx }
    }, 30000)
      .then(function (data) {
        if (!state.roninOrder || state.roninOrder.refId !== refId) return false;
        state.roninOrder.txHash = data.txHash || cleanTx;
        state.roninOrder.confirmations = Number(data.confirmations || 0);
        state.roninOrder.minConfirmations = Number(data.minConfirmations || state.roninOrder.minConfirmations || 2);
        state.roninOrder.explorerUrl = data.explorerUrl || (RONIN_DEFAULT_EXPLORER_TX + cleanTx);
        if (data.paid === true) {
          stopRoninPolling();
          state.roninOrder.status = 'PAID';
          if (data.user) state.user = data.user;
          setRoninNotice('Pagamento confirmado na Ronin Saigon L2! Recompensa creditada na sua conta online.', 'ok');
          loadState(true);
          loadRanking(true);
          return true;
        }
        if (data.status === 'confirming' || data.confirming) {
          state.roninOrder.status = 'confirming';
          startRoninPolling(refId);
          setRoninNotice('Aguardando confirmações (' + state.roninOrder.confirmations + '/' + state.roninOrder.minConfirmations + ')...', 'warn');
          return false;
        }
        setRoninNotice('Status do pedido: ' + (data.status || 'PENDING'), 'warn');
        return false;
      })
      .catch(function (err) {
        setRoninNotice((err && err.message) || 'Falha ao validar transação.', 'err');
        return false;
      })
      .finally(function () {
        state.roninBusy = false;
        renderRoninShopCard();
      });
  }

  function pollRoninStatus(refId, isAuto) {
    if (isNativeApp() || !state.token || !refId) return Promise.resolve(false);
    return apiFetch('/api/payments/ronin/status/' + encodeURIComponent(refId), {}, 20000)
      .then(function (data) {
        if (!state.roninOrder || state.roninOrder.refId !== refId) return false;
        state.roninOrder.confirmations = Number(data.confirmations || 0);
        state.roninOrder.minConfirmations = Number(data.minConfirmations || state.roninOrder.minConfirmations || 2);
        if (data.expiresAt) state.roninOrder.expiresAt = Number(data.expiresAt);
        if (data.txHash) state.roninOrder.txHash = String(data.txHash).toLowerCase();
        if (data.explorerUrl) state.roninOrder.explorerUrl = data.explorerUrl;
        if (data.paid === true) {
          stopRoninPolling();
          state.roninOrder.status = 'PAID';
          if (data.user) state.user = data.user;
          setRoninNotice('Pagamento confirmado! Recompensa creditada.', 'ok');
          loadState(true);
          loadRanking(true);
          return true;
        }
        state.roninOrder.status = data.status || state.roninOrder.status;
        if (String(data.status || '').toUpperCase() === 'EXPIRED') { stopRoninPolling(); setRoninNotice('Pedido expirado. Crie um novo pedido para efetuar o pagamento.', 'warn'); }
        else if (!isAuto && String(data.status || '').toLowerCase() === 'confirming') {
          setRoninNotice('Aguardando confirmações (' + state.roninOrder.confirmations + '/' + state.roninOrder.minConfirmations + ').', 'warn');
        }
        renderRoninShopCard();
        return false;
      })
      .catch(function () { return false; });
  }

  function renderRoninShopCard() {
    var mount = ensureRoninShopMount();
    if (!mount) return;
    var cfg = state.ronin || {};
    var chainId = Number(cfg.chainId || RONIN_DEFAULT_CHAIN_ID);
    var chainHex = cfg.chainHex || RONIN_DEFAULT_CHAIN_HEX;
    var catalog = (cfg.catalog && typeof cfg.catalog === 'object') ? cfg.catalog : {};
    var itemIds = Object.keys(catalog);
    var hasProvider = !!getRoninProvider();
    var ready = !!cfg.ready;

    var noticeHtml = '';
    if (state.roninNotice) {
      var nCls = state.roninNotice.kind === 'ok' ? 'tdso-ronin-ok' : (state.roninNotice.kind === 'err' ? 'tdso-ronin-err' : (state.roninNotice.kind === 'warn' ? 'tdso-ronin-warn' : 'tdso-ronin-note'));
      noticeHtml = '<div class="' + nCls + '">' + esc(state.roninNotice.text) + '</div>';
    }

    var pkgsHtml = itemIds.map(function (id) {
      var it = catalog[id];
      return '<div class="tdso-ronin-pkg">' +
        '<div><div class="tdso-ronin-pkg-name">' + esc(it.label || id) + '</div>' +
        '<div class="tdso-ronin-pkg-sub">' + esc(formatWeiToRon(it.priceWei)) + (it.gold ? (' • +' + formatNum(it.gold) + ' Ouro') : '') + (it.vip ? ' • VIP' : '') + '</div></div>' +
        '<button type="button" class="tdso-ronin-btn" data-ronin-buy="' + esc(id) + '"' + (state.roninBusy || !ready ? ' disabled' : '') + '>Comprar (RON)</button>' +
      '</div>';
    }).join('');

    var ordHtml = '';
    if (state.roninOrder) {
      var o = state.roninOrder;
      var expUrl = o.explorerUrl || (o.txHash ? ((o.explorerTxBase || RONIN_DEFAULT_EXPLORER_TX) + o.txHash) : '');
      var remainingMs = Math.max(0, Number(o.expiresAt || 0) - Date.now());
      var countdown = o.expiresAt ? (Math.floor(remainingMs / 60000) + 'm ' + Math.floor((remainingMs % 60000) / 1000) + 's') : '—';
      var terminal = ['PAID','EXPIRED','FAILED','CANCELLED'].includes(String(o.status || '').toUpperCase());
      ordHtml = '<div class="tdso-ronin-order">' +
        '<div class="tdso-ronin-note" style="margin-top:0;"><strong>Pedido:</strong> ' + esc(o.refId) + ' • <strong>Status:</strong> ' + esc(o.status) + '</div>' +
        '<div class="tdso-ronin-note"><strong>Valor exato:</strong> ' + esc(formatWeiToRon(o.expectedWei)) + ' RON (' + esc(String(o.expectedWei)) + ' wei)</div>' +
        '<div class="tdso-ronin-note"><strong>Destino:</strong> <span class="tdso-mono">' + esc(o.treasuryAddress) + '</span></div>' +
        '<div class="tdso-ronin-row"><button type="button" id="tdso-ronin-copy-dest" class="tdso-ronin-btn alt">Copiar endereço de destino</button><span class="tdso-ronin-note"><strong>Expira em:</strong> ' + esc(countdown) + '</span></div>' +
        (String(o.status).toUpperCase() === 'CONFIRMING' ? '<div class="tdso-ronin-warn">Confirmando na Saigon L2: ' + o.confirmations + '/' + o.minConfirmations + ' confirmações...</div>' : '') +
        (String(o.status).toUpperCase() === 'PAID' ? '<div class="tdso-ronin-ok">✅ Pago e creditado!</div>' : '') +
        (String(o.status).toUpperCase() === 'EXPIRED' ? '<div class="tdso-ronin-warn">Pedido expirado. Crie outro para continuar.</div>' : '') +
        (expUrl ? '<div class="tdso-ronin-note"><a class="tdso-ronin-link" href="' + esc(expUrl) + '" target="_blank" rel="noopener noreferrer">Ver transação no Saigon Explorer</a></div>' : '') +
        (!terminal ? '<div class="tdso-ronin-row"><button type="button" id="tdso-ronin-auto-check-btn" class="tdso-ronin-btn blue"' + (state.roninBusy ? ' disabled' : '') + '>Verificar pagamento automático</button><button type="button" id="tdso-ronin-status-btn" class="tdso-ronin-btn alt">Atualizar Status</button></div>' +
          '<details style="margin-top:8px;"><summary class="tdso-ronin-note" style="cursor:pointer;">Já enviou e não detectou? Colar txHash manualmente</summary><div style="margin-top:8px;"><input id="tdso-ronin-tx-in" class="tdso-ronin-input" type="text" placeholder="Cole o txHash (0x...)" value="' + esc(o.txHash || '') + '" /><div class="tdso-ronin-row"><button type="button" id="tdso-ronin-verify-btn" class="tdso-ronin-btn alt"' + (state.roninBusy ? ' disabled' : '') + '>Validar txHash manualmente</button></div></div></details>' +
          '<div class="tdso-ronin-row"><button type="button" id="tdso-ronin-close-btn" class="tdso-ronin-btn alt">Fechar</button></div>'
          : '<div class="tdso-ronin-row"><button type="button" id="tdso-ronin-close-btn" class="tdso-ronin-btn alt">Fechar</button></div>') +
      '</div>';
    }

    mount.innerHTML =
      '<div class="tdso-ronin-card">' +
        '<div class="tdso-ronin-head">' +
          '<span class="tdso-ronin-title">💎 Checkout Web — Ronin Saigon L2</span>' +
          '<span class="tdso-ronin-badge">Chain ' + chainId + ' (' + esc(chainHex) + ')</span>' +
        '</div>' +
        (!ready
          ? '<div class="tdso-ronin-warn">Checkout Ronin desativado no servidor. Configure <strong>PAYMENTS_RONIN_ENABLED=true</strong>, <strong>RONIN_RPC_URL</strong>, <strong>RONIN_TREASURY_ADDRESS</strong> e <strong>RONIN_PRICE_MAP_JSON</strong>.</div>'
          : '<div class="tdso-ronin-note">Exclusivo para navegador Web (rede de testes Saigon L2). ' + (hasProvider ? 'Carteira Ronin detectada.' : 'Sem carteira injetada: use envio manual e cole o txHash.') + '</div>') +
        noticeHtml +
        '<div class="tdso-ronin-row">' +
          '<input id="tdso-ronin-wallet-in" class="tdso-ronin-input" style="flex:1;min-width:170px;" type="text" placeholder="Seu endereço 0x..." value="' + esc(state.roninWallet || '') + '" />' +
          (hasProvider ? '<button type="button" id="tdso-ronin-connect-btn" class="tdso-ronin-btn blue">Conectar Ronin</button>' : '') +
        '</div>' +
        (itemIds.length ? '<div class="tdso-ronin-pkgs">' + pkgsHtml + '</div>' : '<div class="tdso-ronin-note">Nenhum pacote Ronin configurado no momento.</div>') +
        ordHtml +
      '</div>';

    var connBtn = mount.querySelector('#tdso-ronin-connect-btn');
    if (connBtn) connBtn.addEventListener('click', connectRoninWallet);
    var wIn = mount.querySelector('#tdso-ronin-wallet-in');
    if (wIn) wIn.addEventListener('input', function () { state.roninWallet = this.value.trim().toLowerCase(); });
    mount.querySelectorAll('[data-ronin-buy]').forEach(function (btn) {
      btn.addEventListener('click', function () { startRoninPurchase(btn.getAttribute('data-ronin-buy')); });
    });
    var copyDestBtn = mount.querySelector('#tdso-ronin-copy-dest');
    if (copyDestBtn && state.roninOrder) copyDestBtn.addEventListener('click', function () {
      var destination = String(state.roninOrder.treasuryAddress || '0x1a7642b520461f3e7649871650270d323152b37e');
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(destination).then(function () { setRoninNotice('Endereço da tesouraria copiado.', 'ok'); }).catch(function () { setRoninNotice('Não foi possível copiar automaticamente. Selecione o endereço para copiar.', 'warn'); });
      else setRoninNotice('Copie o endereço de destino manualmente.', 'warn');
    });
    var autoCheckBtn = mount.querySelector('#tdso-ronin-auto-check-btn');
    if (autoCheckBtn && state.roninOrder) autoCheckBtn.addEventListener('click', function () { pollRoninStatus(state.roninOrder.refId, false); });
    var verBtn = mount.querySelector('#tdso-ronin-verify-btn');
    if (verBtn && state.roninOrder) {
      verBtn.addEventListener('click', function () {
        var txIn = mount.querySelector('#tdso-ronin-tx-in');
        verifyRoninTx(state.roninOrder.refId, txIn ? txIn.value : '');
      });
    }
    var stBtn = mount.querySelector('#tdso-ronin-status-btn');
    if (stBtn && state.roninOrder) {
      stBtn.addEventListener('click', function () { pollRoninStatus(state.roninOrder.refId, false); });
    }
    var clBtn = mount.querySelector('#tdso-ronin-close-btn');
    if (clBtn) {
      clBtn.addEventListener('click', function () {
        stopRoninPolling();
        state.roninOrder = null;
        renderRoninShopCard();
      });
    }
  }

  function scheduleSilentHealthCheck(delayMs) {
    setTimeout(function () {
      if (state.connected || state.connecting) return;
      connectServer(true).then(function (ok) {
        if (!ok && !bootHealthRetryDone && !state.connected) {
          bootHealthRetryDone = true;
          setTimeout(function () {
            if (!state.connected && !state.connecting) connectServer(true);
          }, 12000);
        }
      });
    }, delayMs || 0);
  }

  function init() {
    consumeHashReturn();
    buildUi();
    bindNativeAppListeners();
    renderRoninShopCard();
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') {
        if (state.open && state.pixOrder && state.pixStatus === 'PENDING') {
          verifyPixPayment(true);
        } else if (!state.connected && !state.connecting) {
          connectServer(true);
        }
      }
    });
    if (state.pendingHashMsg) {
      var hm = state.pendingHashMsg; state.pendingHashMsg = null;
      openModal();
      if (hm.openAccount) switchTab('account');
      setStatus(hm.text, hm.kind);
      return;
    }
    if (state.token) {
      connectServer(true);
    } else {
      scheduleSilentHealthCheck(350);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
