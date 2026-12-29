(function () {
  'use strict';

  if (window.__TDS_ALLIANCE_LOADED__) return;
  window.__TDS_ALLIANCE_LOADED__ = true;

  const SAVE_KEY = 'trono_de_sangue_v2';
  const STORAGE_KEY = 'trono_alianca_v1';
  const CHAT_TABLE = 'alianca_chat';
  const RALLIES_TABLE = 'mapa_rallies';
  const SUPABASE_CDN = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
  const CHAT_LIMIT = 30;
  const RALLY_DURATION_MS = 5 * 60 * 1000;
  const POLL_INTERVAL_MS = 5000;
  const SLOW_POLL_MS = 30000;
  const FETCH_TIMEOUT_MS = 5500;
  const CDN_TIMEOUT_MS = 6500;
  const CHAT_COOLDOWN_MS = 2000;

  const RALLY_TARGETS = [
    { name: 'Fortaleza Sombria', icon: '🏰', rec: 1200 },
    { name: 'Ruína Ancestral', icon: '🏚️', rec: 700 },
    { name: 'Acampamento dos Corvos', icon: '⛺', rec: 450 },
    { name: 'Cidadela de Cinza', icon: '🔥', rec: 2200 }
  ];

  // ===== Persistência Segura =====
  function defaultState() {
    return {
      version: 1,
      profile: {
        jogador: 'Cavaleiro',
        alianca: 'Guarda Real'
      },
      messages: [],
      rallies: [],
      updatedAt: 0
    };
  }

  function safeInt(v, fallback, minVal, maxVal) {
    const n = Math.floor(Number(v));
    if (!Number.isFinite(n)) return fallback;
    let out = minVal !== undefined ? Math.max(minVal, n) : n;
    if (maxVal !== undefined) out = Math.min(maxVal, out);
    return out;
  }

  function cleanText(v, maxLen, fallback) {
    const s = String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, maxLen);
    return s || (fallback || '');
  }

  function parseTimeMs(v) {
    if (v === null || v === undefined || v === '') return 0;
    if (typeof v === 'number' && Number.isFinite(v)) return v > 1e12 ? v : v * 1000;
    const t = Date.parse(String(v));
    return Number.isFinite(t) ? t : 0;
  }

  function cleanUrl(u) {
    const raw = String(u || '').trim().replace(/\/+$/, '');
    if (!raw) return '';
    try {
      const parsed = new URL(raw);
      const isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
      if (parsed.protocol === 'https:' || (parsed.protocol === 'http:' && isLocal)) {
        return parsed.origin + parsed.pathname.replace(/\/+$/, '');
      }
    } catch (_) {}
    return '';
  }

  function isSafePublicKey(k) {
    const key = String(k || '').trim();
    if (!key) return false;
    if (/^sb_secret_/i.test(key)) return false;
    return true;
  }

  function normalizeMessage(row) {
    if (!row || typeof row !== 'object') return null;
    const msg = cleanText(row.mensagem || row.texto || row.message, 280, '');
    if (!msg) return null;
    const jogador = cleanText(row.jogador || row.autor || row.nome || 'Guerreiro', 24, 'Guerreiro');
    const alianca = cleanText(row.alianca || row.clan || '', 24, '');
    const ts = parseTimeMs(row.created_at || row.criado_em || row.at) || Date.now();
    const id = row.id !== undefined && row.id !== null ? String(row.id) : '';
    const key = id || (jogador.toLowerCase() + '|' + msg.slice(0, 40) + '|' + Math.floor(ts / 3000));
    return { id, key, jogador, alianca, mensagem: msg, ts };
  }

  function normalizeParticipant(p) {
    if (typeof p === 'string') {
      const nome = cleanText(p, 24, '');
      return nome ? { nome, alianca: '', poder: 0 } : null;
    }
    if (!p || typeof p !== 'object') return null;
    const nome = cleanText(p.nome || p.jogador || p.name, 24, '');
    if (!nome) return null;
    return {
      nome,
      alianca: cleanText(p.alianca || p.clan || '', 24, ''),
      poder: safeInt(p.poder || p.power, 0, 0, 50000000)
    };
  }

  function parseParticipants(raw) {
    let arr = raw;
    if (typeof raw === 'string') {
      try { arr = JSON.parse(raw); } catch (_) { arr = []; }
    }
    if (!Array.isArray(arr)) return [];
    const seen = new Set();
    const out = [];
    arr.forEach((item) => {
      const norm = normalizeParticipant(item);
      if (!norm) return;
      const k = norm.nome.toLowerCase();
      if (seen.has(k)) return;
      seen.add(k);
      out.push(norm);
    });
    return out;
  }

  function normalizeRally(row) {
    if (!row || typeof row !== 'object') return null;
    const status = String(row.status || 'aberto').trim().toLowerCase();
    if (status !== 'aberto') return null;
    const expiraMs = parseTimeMs(row.expira_em);
    if (!expiraMs) return null;
    const id = row.id !== undefined && row.id !== null ? String(row.id) : '';
    if (!id) return null;
    const participantes = parseParticipants(row.participantes);
    const sumPower = participantes.reduce((acc, p) => acc + p.poder, 0);
    const poderTotal = Math.max(safeInt(row.poder_total, 0, 0, 500000000), sumPower);
    return {
      id,
      alvo: cleanText(row.alvo || 'Fortaleza Sombria', 60, 'Fortaleza Sombria'),
      lider: cleanText(row.lider || (participantes[0] ? participantes[0].nome : 'Líder'), 24, 'Líder'),
      alianca: cleanText(row.alianca || '', 24, ''),
      status: 'aberto',
      expiraMs,
      expira_em: new Date(expiraMs).toISOString(),
      poder_total: poderTotal,
      participantes
    };
  }

  function loadLocal() {
    const def = defaultState();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return def;
      const p = JSON.parse(raw);
      if (!p || typeof p !== 'object') return def;
      return {
        version: 1,
        profile: {
          jogador: cleanText(p.profile && p.profile.jogador, 24, 'Cavaleiro'),
          alianca: cleanText(p.profile && p.profile.alianca, 24, 'Guarda Real')
        },
        messages: Array.isArray(p.messages) ? p.messages.map(normalizeMessage).filter(Boolean).slice(-CHAT_LIMIT) : [],
        rallies: Array.isArray(p.rallies) ? p.rallies.map(normalizeRally).filter(Boolean) : [],
        updatedAt: safeInt(p.updatedAt, 0, 0)
      };
    } catch (_) {
      return def;
    }
  }

  function readStorage(key) {
    try { return localStorage.getItem(key) || ''; } catch (_) { return ''; }
  }

  let data = loadLocal();
  let activeTab = 'chat'; // 'chat' | 'rallies'
  let selectedTarget = RALLY_TARGETS[0].name;
  let connMode = 'connecting'; // 'realtime' | 'polling' | 'offline' | 'connecting' | 'unconfigured'
  let sbClient = null;
  let sbChannel = null;
  let pollTimer = null;
  let tickTimer = null;
  let lastSendAt = 0;
  let busySend = false;
  let busyRally = false;
  let joiningId = null;
  let chatOrderCol = 'created_at';
  let configHint = false;
  let overlay = null;
  let card = null;
  let openBtn = null;
  let badgeEl = null;
  let toastTimer = null;
  let cdnPromise = null;

  function saveLocal() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        version: 1,
        profile: data.profile,
        messages: data.messages.slice(-CHAT_LIMIT),
        rallies: getOpenRallies(),
        updatedAt: data.updatedAt
      }));
    } catch (_) {}
  }

  // ===== Poder Real do Jogador (somente leitura) =====
  function getPlayerPower() {
    let power = 250;
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        const s = JSON.parse(raw);
        if (s && typeof s === 'object') {
          const t = s.troops || {};
          const troopP =
            safeInt(t.infantry, 0, 0) * 14 +
            safeInt(t.archers, 0, 0) * 22 +
            safeInt(t.cavalry, 0, 0) * 36;
          let lvSum = 0;
          if (s.levels && typeof s.levels === 'object') {
            Object.keys(s.levels).forEach((k) => { lvSum += safeInt(s.levels[k], 0, 0); });
          }
          let techSum = 0;
          if (s.techs && typeof s.techs === 'object') {
            Object.keys(s.techs).forEach((k) => { techSum += safeInt(s.techs[k], 0, 0); });
          }
          power = Math.max(150, troopP + lvSum * 25 + techSum * 40);
        }
      }
    } catch (_) {}
    try {
      if (window.TDSSalvageCombat && typeof window.TDSSalvageCombat.getMarchPreview === 'function') {
        const pv = window.TDSSalvageCombat.getMarchPreview();
        if (pv && Number.isFinite(pv.effectivePower)) power = Math.max(power, Math.round(pv.effectivePower));
      }
    } catch (_) {}
    return power;
  }

  // ===== Configuração & Descoberta do Supabase =====
  function getSupabaseConfig() {
    const cfg = window.TDS_LIVEOPS_CONFIG || window.SUPABASE_CONFIG || {};
    const url = cleanUrl(
      window.TDS_SUPABASE_URL ||
      window.SUPABASE_URL ||
      cfg.url ||
      cfg.supabaseUrl ||
      readStorage('tds_supabase_url')
    );
    const key = String(
      window.TDS_SUPABASE_ANON_KEY ||
      window.SUPABASE_ANON_KEY ||
      window.TDS_SUPABASE_KEY ||
      cfg.anonKey ||
      cfg.key ||
      readStorage('tds_supabase_anon_key') ||
      ''
    ).trim();
    if (!url || !isSafePublicKey(key)) return null;
    return { url, key };
  }

  function restHeaders(cfg, extra) {
    const h = Object.assign({
      apikey: cfg.key,
      Accept: 'application/json',
      'Content-Type': 'application/json'
    }, extra || {});
    if (!/^sb_publishable_/i.test(cfg.key)) {
      h.Authorization = 'Bearer ' + cfg.key;
    }
    return h;
  }

  async function fetchWithTimeout(url, opts) {
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch (_) {} }, FETCH_TIMEOUT_MS) : null;
    try {
      const res = await fetch(url, Object.assign({}, opts || {}, { signal: ctrl ? ctrl.signal : undefined }));
      const text = await res.text();
      let json = null;
      if (text) {
        try { json = JSON.parse(text); } catch (_) { json = null; }
      }
      return { ok: res.ok, status: res.status, data: json };
    } catch (_) {
      return { ok: false, status: 0, data: null };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function findExistingClient() {
    const list = [window.__TDS_SUPABASE_CLIENT__, window.supabaseClient, window._supabase, window.TDS_SUPABASE, window.supabase];
    for (let i = 0; i < list.length; i++) {
      if (list[i] && typeof list[i].from === 'function') return list[i];
    }
    return null;
  }

  function loadSupabaseCdn() {
    if (window.supabase && typeof window.supabase.createClient === 'function') {
      return Promise.resolve(true);
    }
    if (cdnPromise) return cdnPromise;
    cdnPromise = new Promise((resolve) => {
      let done = false;
      const finish = (ok) => { if (!done) { done = true; resolve(ok); } };
      const timer = setTimeout(() => finish(false), CDN_TIMEOUT_MS);
      const existing = document.querySelector('script[data-tds-sb-cdn="1"]');
      if (existing) {
        existing.addEventListener('load', () => { clearTimeout(timer); finish(!!(window.supabase && window.supabase.createClient)); });
        existing.addEventListener('error', () => { clearTimeout(timer); finish(false); });
        return;
      }
      const s = document.createElement('script');
      s.src = SUPABASE_CDN;
      s.async = true;
      s.crossOrigin = 'anonymous';
      s.setAttribute('data-tds-sb-cdn', '1');
      s.onload = () => {
        clearTimeout(timer);
        finish(!!(window.supabase && typeof window.supabase.createClient === 'function'));
      };
      s.onerror = () => {
        clearTimeout(timer);
        finish(false);
      };
      document.head.appendChild(s);
    });
    return cdnPromise;
  }

  async function ensureClient(cfg) {
    const existing = findExistingClient();
    if (existing) return existing;
    if (!cfg) return null;
    if (!(window.supabase && typeof window.supabase.createClient === 'function')) {
      const ok = await loadSupabaseCdn();
      if (!ok) return null;
    }
    try {
      const client = window.supabase.createClient(cfg.url, cfg.key, {
        auth: { persistSession: false, autoRefreshToken: false }
      });
      window.__TDS_SUPABASE_CLIENT__ = client;
      return client;
    } catch (_) {
      return null;
    }
  }

  // ===== Dados em Memória =====
  function getOpenRallies(nowMs) {
    const now = nowMs !== undefined ? nowMs : Date.now();
    return data.rallies
      .filter((r) => r && r.status === 'aberto' && r.expiraMs > now)
      .sort((a, b) => a.expiraMs - b.expiraMs);
  }

  function mergeMessages(rows) {
    const map = Object.create(null);
    const out = [];
    rows.forEach((r) => {
      const m = normalizeMessage(r);
      if (!m || map[m.key]) return;
      map[m.key] = true;
      out.push(m);
    });
    out.sort((a, b) => a.ts - b.ts);
    data.messages = out.slice(-CHAT_LIMIT);
    data.updatedAt = Date.now();
    saveLocal();
  }

  function pushSingleMessage(row) {
    const m = normalizeMessage(row);
    if (!m) return false;
    if (data.messages.some((x) => x.key === m.key || (m.id && x.id === m.id))) return false;
    data.messages.push(m);
    data.messages.sort((a, b) => a.ts - b.ts);
    if (data.messages.length > CHAT_LIMIT) data.messages = data.messages.slice(-CHAT_LIMIT);
    data.updatedAt = Date.now();
    saveLocal();
    return true;
  }

  function setRallies(rows) {
    const seen = new Set();
    const out = [];
    rows.forEach((r) => {
      const norm = normalizeRally(r);
      if (!norm || seen.has(norm.id)) return;
      seen.add(norm.id);
      out.push(norm);
    });
    data.rallies = out;
    data.updatedAt = Date.now();
    saveLocal();
  }

  // ===== Leitura e Escrita (Realtime Client ou REST Fallback) =====
  async function fetchChat() {
    const cfg = getSupabaseConfig();
    if (sbClient) {
      try {
        let res = await sbClient.from(CHAT_TABLE).select('*').order(chatOrderCol, { ascending: false }).limit(CHAT_LIMIT);
        if (res && res.error && chatOrderCol === 'created_at') {
          chatOrderCol = 'id';
          res = await sbClient.from(CHAT_TABLE).select('*').order('id', { ascending: false }).limit(CHAT_LIMIT);
        }
        if (res && !res.error && Array.isArray(res.data)) {
          mergeMessages(res.data);
          return true;
        }
      } catch (_) {}
    }
    if (!cfg) return false;
    let r = await fetchWithTimeout(
      cfg.url + '/rest/v1/' + CHAT_TABLE + '?select=*&order=' + chatOrderCol + '.desc&limit=' + CHAT_LIMIT,
      { method: 'GET', headers: restHeaders(cfg) }
    );
    if (!r.ok && r.status === 400 && chatOrderCol === 'created_at') {
      chatOrderCol = 'id';
      r = await fetchWithTimeout(
        cfg.url + '/rest/v1/' + CHAT_TABLE + '?select=*&order=id.desc&limit=' + CHAT_LIMIT,
        { method: 'GET', headers: restHeaders(cfg) }
      );
    }
    if (r.ok && Array.isArray(r.data)) {
      mergeMessages(r.data);
      return true;
    }
    return false;
  }

  async function fetchRallies() {
    const cfg = getSupabaseConfig();
    const nowIso = new Date().toISOString();
    if (sbClient) {
      try {
        const res = await sbClient
          .from(RALLIES_TABLE)
          .select('*')
          .eq('status', 'aberto')
          .gt('expira_em', nowIso)
          .order('expira_em', { ascending: true })
          .limit(30);
        if (res && !res.error && Array.isArray(res.data)) {
          setRallies(res.data);
          return true;
        }
      } catch (_) {}
    }
    if (!cfg) return false;
    const r = await fetchWithTimeout(
      cfg.url + '/rest/v1/' + RALLIES_TABLE + '?select=*&status=eq.aberto&expira_em=gt.' + encodeURIComponent(nowIso) + '&order=expira_em.asc&limit=30',
      { method: 'GET', headers: restHeaders(cfg) }
    );
    if (r.ok && Array.isArray(r.data)) {
      setRallies(r.data);
      return true;
    }
    return false;
  }

  async function refreshAll(manual) {
    const cfg = getSupabaseConfig();
    if (!cfg && !sbClient) {
      configHint = true;
      connMode = 'unconfigured';
      refreshStatusUi();
      refreshBadge();
      if (manual) showToast('Defina TDS_SUPABASE_URL e TDS_SUPABASE_ANON_KEY no index.html.', true);
      return false;
    }
    configHint = false;
    const [okChat, okRallies] = await Promise.all([fetchChat(), fetchRallies()]);
    if (okChat || okRallies) {
      if (connMode !== 'realtime') connMode = 'polling';
      if (manual) showToast('Aliança atualizada!');
    } else if (connMode !== 'realtime') {
      connMode = 'offline';
      if (manual) showToast('Sem conexão agora. Exibindo cache local.', true);
    }
    refreshStatusUi();
    refreshBadge();
    renderDynamicLists();
    return okChat || okRallies;
  }

  async function postChatMessage(rawText) {
    const msg = cleanText(rawText, 280, '');
    if (!msg) return false;
    const now = Date.now();
    if (now - lastSendAt < CHAT_COOLDOWN_MS) {
      showToast('Aguarde 2s antes de enviar outra mensagem.', true);
      return false;
    }
    const cfg = getSupabaseConfig();
    if (!cfg && !sbClient) {
      showToast('Supabase não configurado no index.html.', true);
      return false;
    }

    const payload = {
      jogador: data.profile.jogador,
      alianca: data.profile.alianca,
      mensagem: msg
    };

    lastSendAt = now;
    if (sbClient) {
      try {
        const res = await sbClient.from(CHAT_TABLE).insert(payload).select().limit(1);
        if (res && !res.error) {
          const row = Array.isArray(res.data) && res.data[0] ? res.data[0] : Object.assign({ created_at: new Date().toISOString() }, payload);
          pushSingleMessage(row);
          renderDynamicLists();
          return true;
        }
      } catch (_) {}
    }
    if (cfg) {
      const r = await fetchWithTimeout(cfg.url + '/rest/v1/' + CHAT_TABLE, {
        method: 'POST',
        headers: restHeaders(cfg, { Prefer: 'return=representation' }),
        body: JSON.stringify(payload)
      });
      if (r.ok) {
        const row = Array.isArray(r.data) && r.data[0] ? r.data[0] : Object.assign({ created_at: new Date().toISOString() }, payload);
        pushSingleMessage(row);
        renderDynamicLists();
        return true;
      }
    }
    showToast('Falha ao enviar mensagem. Verifique tabela/RLS alianca_chat.', true);
    return false;
  }

  async function createRally(targetName) {
    if (busyRally) return;
    const cfg = getSupabaseConfig();
    if (!cfg && !sbClient) {
      showToast('Supabase não configurado no index.html.', true);
      return;
    }
    busyRally = true;
    renderDynamicLists();

    const alvo = cleanText(targetName || selectedTarget, 60, RALLY_TARGETS[0].name);
    const power = getPlayerPower();
    const expiraEm = new Date(Date.now() + RALLY_DURATION_MS).toISOString();
    const payload = {
      alvo,
      lider: data.profile.jogador,
      alianca: data.profile.alianca,
      status: 'aberto',
      expira_em: expiraEm,
      poder_total: power,
      participantes: [{ nome: data.profile.jogador, alianca: data.profile.alianca, poder: power }]
    };

    try {
      let created = null;
      if (sbClient) {
        const res = await sbClient.from(RALLIES_TABLE).insert(payload).select().limit(1);
        if (res && !res.error && Array.isArray(res.data) && res.data[0]) created = res.data[0];
      }
      if (!created && cfg) {
        const r = await fetchWithTimeout(cfg.url + '/rest/v1/' + RALLIES_TABLE, {
          method: 'POST',
          headers: restHeaders(cfg, { Prefer: 'return=representation' }),
          body: JSON.stringify(payload)
        });
        if (r.ok && Array.isArray(r.data) && r.data[0]) created = r.data[0];
      }
      if (!created) {
        showToast('Erro ao convocar Rally. Verifique tabela/RLS mapa_rallies.', true);
        return;
      }

      const norm = normalizeRally(created);
      if (norm) setRallies([norm].concat(data.rallies));
      refreshBadge();
      showToast('⚔️ Rally convocado contra ' + alvo + '!');

      // Alerta automático no chat ao vivo
      lastSendAt = 0;
      await postChatMessage(
        '🚨 RALLY CONVOCADO contra ' + alvo + '! Poder inicial: ' + formatNum(power) +
        ' (expira em 5 min). Entrem na aba Rallies!'
      );
    } catch (_) {
      showToast('Falha de rede ao convocar Rally.', true);
    } finally {
      busyRally = false;
      renderDynamicLists();
    }
  }

  async function joinRally(rallyId) {
    if (joiningId) return;
    const cfg = getSupabaseConfig();
    if (!cfg && !sbClient) {
      showToast('Supabase não configurado no index.html.', true);
      return;
    }
    joiningId = String(rallyId);
    renderDynamicLists();

    try {
      // Busca versão mais recente para minimizar colisão de participantes
      let fresh = null;
      if (sbClient) {
        const res = await sbClient.from(RALLIES_TABLE).select('*').eq('id', joiningId).limit(1);
        if (res && !res.error && Array.isArray(res.data) && res.data[0]) fresh = res.data[0];
      }
      if (!fresh && cfg) {
        const r = await fetchWithTimeout(
          cfg.url + '/rest/v1/' + RALLIES_TABLE + '?select=*&id=eq.' + encodeURIComponent(joiningId) + '&limit=1',
          { method: 'GET', headers: restHeaders(cfg) }
        );
        if (r.ok && Array.isArray(r.data) && r.data[0]) fresh = r.data[0];
      }
      const norm = fresh ? normalizeRally(fresh) : data.rallies.find((x) => x.id === joiningId);
      if (!norm || norm.expiraMs <= Date.now()) {
        showToast('Este rally já foi encerrado ou expirou.', true);
        await fetchRallies();
        return;
      }

      const myName = data.profile.jogador;
      if (norm.participantes.some((p) => p.nome.toLowerCase() === myName.toLowerCase())) {
        showToast('Você já está participando deste rally!', true);
        return;
      }

      const myPower = getPlayerPower();
      const nextParts = norm.participantes.concat([{
        nome: myName,
        alianca: data.profile.alianca,
        poder: myPower
      }]);
      const nextPower = Math.max(norm.poder_total + myPower, nextParts.reduce((a, b) => a + b.poder, 0));

      let updated = false;
      if (sbClient) {
        const res = await sbClient
          .from(RALLIES_TABLE)
          .update({ participantes: nextParts, poder_total: nextPower })
          .eq('id', joiningId)
          .eq('status', 'aberto')
          .select()
          .limit(1);
        if (res && !res.error && Array.isArray(res.data) && res.data[0]) {
          updated = true;
          const u = normalizeRally(res.data[0]);
          if (u) setRallies(data.rallies.map((x) => (x.id === u.id ? u : x)));
        }
      }
      if (!updated && cfg) {
        const r = await fetchWithTimeout(
          cfg.url + '/rest/v1/' + RALLIES_TABLE + '?id=eq.' + encodeURIComponent(joiningId) + '&status=eq.aberto',
          {
            method: 'PATCH',
            headers: restHeaders(cfg, { Prefer: 'return=representation' }),
            body: JSON.stringify({ participantes: nextParts, poder_total: nextPower })
          }
        );
        if (r.ok && Array.isArray(r.data) && r.data[0]) {
          updated = true;
          const u = normalizeRally(r.data[0]);
          if (u) setRallies(data.rallies.map((x) => (x.id === u.id ? u : x)));
        }
      }

      if (updated) {
        playSfx();
        showToast('Você entrou no rally contra ' + norm.alvo + ' (+' + formatNum(myPower) + ' poder)!');
      } else {
        showToast('Não foi possível entrar no rally. Verifique RLS de UPDATE.', true);
      }
    } catch (_) {
      showToast('Falha ao entrar no rally.', true);
    } finally {
      joiningId = null;
      refreshBadge();
      renderDynamicLists();
    }
  }

  // ===== Polling Fallback & Realtime Subscriptions =====
  function startPolling(intervalMs) {
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      refreshAll(false);
    }, intervalMs);
  }

  function subscribeRealtime() {
    if (!sbClient || typeof sbClient.channel !== 'function') {
      connMode = 'polling';
      startPolling(POLL_INTERVAL_MS);
      refreshStatusUi();
      return;
    }

    try {
      if (sbChannel && typeof sbClient.removeChannel === 'function') {
        sbClient.removeChannel(sbChannel);
      }
      sbChannel = sbClient
        .channel('tds-alliance-realtime')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: CHAT_TABLE }, (payload) => {
          if (payload && payload.new && pushSingleMessage(payload.new)) {
            renderDynamicLists();
          }
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: RALLIES_TABLE }, () => {
          fetchRallies().then(() => {
            refreshBadge();
            renderDynamicLists();
          });
        })
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') {
            connMode = 'realtime';
            startPolling(SLOW_POLL_MS);
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            connMode = 'polling';
            startPolling(POLL_INTERVAL_MS);
          }
          refreshStatusUi();
        });
    } catch (_) {
      connMode = 'polling';
      startPolling(POLL_INTERVAL_MS);
      refreshStatusUi();
    }
  }

  async function initConnection() {
    const cfg = getSupabaseConfig();
    if (!cfg && !findExistingClient()) {
      configHint = true;
      connMode = 'unconfigured';
      refreshStatusUi();
      return;
    }
    sbClient = await ensureClient(cfg);
    await refreshAll(false);
    if (sbClient) subscribeRealtime();
    else {
      connMode = 'polling';
      startPolling(POLL_INTERVAL_MS);
      refreshStatusUi();
    }
  }

  // ===== Utilidades =====
  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatNum(n) {
    const v = Math.floor(Number(n) || 0);
    try { return v.toLocaleString('pt-BR'); } catch (_) { return String(v); }
  }

  function formatClock(ms) {
    const sec = Math.max(0, Math.floor(ms / 1000));
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function formatTimeShort(ts) {
    try {
      const d = new Date(ts);
      return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    } catch (_) {
      return '';
    }
  }

  function showToast(msg, isErr) {
    let el = document.getElementById('ts-al-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'ts-al-toast';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.className = 'show' + (isErr ? ' err' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.className = ''; }, 2800);
  }

  function playSfx() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(480, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(760, ctx.currentTime + 0.14);
      gain.gain.setValueAtTime(0.05, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.18);
      setTimeout(() => { if (ctx.close) ctx.close().catch(() => {}); }, 250);
    } catch (_) {}
  }

  // ===== Estilos Isolados =====
  function injectStyles() {
    if (document.getElementById('ts-al-styles')) return;
    const css = document.createElement('style');
    css.id = 'ts-al-styles';
    css.textContent = `
      #ts-al-btn {
        position: fixed; right: 12px; bottom: 200px; z-index: 938;
        display: inline-flex; align-items: center; gap: 6px;
        padding: 7px 11px; border-radius: 999px;
        border: 1px solid #d9b24a;
        background: linear-gradient(135deg, #1e293b 0%, #0f172a 100%);
        color: #f8e5a8; font: 700 12px/1 system-ui, -apple-system, sans-serif;
        box-shadow: 0 4px 14px rgba(0,0,0,0.52); cursor: pointer;
        user-select: none; white-space: nowrap;
      }
      #ts-al-btn:active { transform: scale(0.96); }
      body.tdso-modal-open #ts-al-btn { visibility: hidden !important; pointer-events: none !important; }
      @media (max-width: 380px) {
        #ts-al-btn { padding: 6px 9px; font-size: 11px; right: 10px; bottom: 194px; }
      }
      #ts-al-badge {
        display: inline-flex; align-items: center; justify-content: center;
        min-width: 17px; height: 17px; padding: 0 4px; border-radius: 999px;
        font: 800 10px/1 system-ui, sans-serif; color: #fff; background: #64748b;
        box-sizing: border-box;
      }
      #ts-al-badge.active { background: #dc2626; box-shadow: 0 0 8px rgba(239,68,68,0.65); }

      #ts-al-overlay {
        position: fixed; inset: 0; z-index: 1000006;
        background: rgba(5, 8, 16, 0.84); backdrop-filter: blur(4px);
        display: none; align-items: center; justify-content: center;
        padding: 10px; box-sizing: border-box;
      }
      .ts-al-card {
        width: 100%; max-width: 430px; height: 84dvh; max-height: 640px;
        display: flex; flex-direction: column; overflow: hidden;
        background: linear-gradient(180deg, #161f33 0%, #0d1322 100%);
        color: #f6f7fb; border: 1.5px solid #d9b24a; border-radius: 16px;
        box-shadow: 0 18px 46px rgba(0,0,0,0.85);
        font: 13px/1.38 'Inter', system-ui, -apple-system, sans-serif;
      }
      .ts-al-head {
        flex-shrink: 0; display: flex; justify-content: space-between; align-items: center;
        padding: 11px 13px 9px; background: #121a2b;
        border-bottom: 1px solid rgba(217,178,74,0.34);
      }
      .ts-al-head h3 { margin: 0; font-family: 'Cinzel', Georgia, serif; font-size: 14.5px; color: #f8e5a8; }
      .ts-al-head-right { display: flex; align-items: center; gap: 6px; }
      .ts-al-ico {
        width: 29px; height: 29px; border-radius: 8px;
        border: 1px solid rgba(217,178,74,0.42); background: #1d283f;
        color: #f8e5a8; font-size: 14px; cursor: pointer;
      }
      .ts-al-top {
        flex-shrink: 0; padding: 8px 12px; background: #101726;
        border-bottom: 1px solid rgba(255,255,255,0.08);
        display: flex; flex-direction: column; gap: 7px;
      }
      .ts-al-tabs { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
      .ts-al-tab {
        padding: 8px 6px; border-radius: 9px; border: 1px solid rgba(217,178,74,0.28);
        background: #172136; color: #a1adc2; font: 700 11.5px/1 system-ui, sans-serif; cursor: pointer;
      }
      .ts-al-tab.active {
        background: linear-gradient(180deg, #e5be53 0%, #ab7f1c 100%);
        color: #141008; border-color: #fef08a;
      }
      .ts-al-status { font-size: 10.5px; color: #a1adc2; }
      .ts-al-pane {
        flex: 1 1 auto; min-height: 0; display: none; flex-direction: column; overflow: hidden;
      }
      .ts-al-pane.active { display: flex; }
      .ts-al-profile {
        flex-shrink: 0; display: grid; grid-template-columns: 1fr 1fr auto; gap: 5px;
        padding: 8px 10px; background: #121a2c; border-bottom: 1px solid rgba(255,255,255,0.06);
      }
      .ts-al-input, .ts-al-select {
        width: 100%; box-sizing: border-box; min-width: 0;
        padding: 7px 9px; border-radius: 8px; border: 1px solid #334155;
        background: #0b111e; color: #f8fafc; font: 12px/1.2 system-ui, sans-serif;
      }
      .ts-al-input:focus, .ts-al-select:focus { outline: none; border-color: #d9b24a; }
      .ts-al-scroll {
        flex: 1 1 auto; min-height: 0; overflow-y: auto; -webkit-overflow-scrolling: touch;
        padding: 10px; display: flex; flex-direction: column; gap: 7px;
      }
      .ts-al-msg {
        background: #131c2e; border: 1px solid rgba(217,178,74,0.22);
        border-radius: 10px; padding: 7px 9px; word-break: break-word;
      }
      .ts-al-msg.mine { background: #1a2740; border-color: rgba(217,178,74,0.48); }
      .ts-al-msg-head { display: flex; justify-content: space-between; align-items: center; gap: 6px; font-size: 10.5px; color: #fde68a; }
      .ts-al-msg-tag { color: #93c5fd; font-weight: 700; }
      .ts-al-msg-body { font-size: 12.5px; color: #f1f5f9; margin-top: 2px; }
      .ts-al-compose {
        flex-shrink: 0; display: flex; gap: 6px; padding: 8px 10px;
        background: #101726; border-top: 1px solid rgba(217,178,74,0.25);
      }
      .ts-al-box {
        background: #131c2e; border: 1px solid rgba(217,178,74,0.3);
        border-radius: 11px; padding: 9px 10px; display: flex; flex-direction: column; gap: 6px;
      }
      .ts-al-row { display: flex; justify-content: space-between; align-items: center; gap: 6px; flex-wrap: wrap; }
      .ts-al-title { font-weight: 700; color: #f8e5a8; font-size: 13px; }
      .ts-al-muted { color: #a1adc2; font-size: 11px; }
      .ts-al-pill {
        display: inline-block; padding: 2px 7px; border-radius: 999px;
        font-size: 10px; font-weight: 700; background: #1c273d;
        color: #fde68a; border: 1px solid rgba(217,178,74,0.35);
      }
      .ts-al-btn {
        min-height: 33px; padding: 7px 11px; border-radius: 8px;
        border: 1px solid #fef08a; cursor: pointer;
        background: linear-gradient(180deg, #e5be53 0%, #ab7f1c 100%);
        color: #141008; font: 800 11.5px/1 system-ui, sans-serif; white-space: nowrap;
      }
      .ts-al-btn.alt { background: #1c273d; color: #f8e5a8; border-color: rgba(217,178,74,0.45); }
      .ts-al-btn.red {
        background: linear-gradient(180deg, #dc2626 0%, #991b1b 100%);
        color: #fef3c7; border-color: #fca5a5;
      }
      .ts-al-btn.sm { min-height: 29px; padding: 5px 9px; font-size: 10.5px; }
      .ts-al-btn.full { width: 100%; }
      .ts-al-btn:disabled { opacity: 0.5; cursor: default; }
      .ts-al-empty { text-align: center; color: #a1adc2; font-size: 12px; padding: 14px 6px; }
      #ts-al-toast {
        position: fixed; top: 18px; left: 50%; transform: translateX(-50%);
        z-index: 1000020; background: #172136; color: #f8e5a8;
        border: 1.5px solid #d9b24a; border-radius: 10px; padding: 9px 14px;
        font: 700 12px/1.3 system-ui, sans-serif; opacity: 0; pointer-events: none;
        transition: opacity 0.25s ease; max-width: 90vw; text-align: center;
        box-shadow: 0 8px 24px rgba(0,0,0,0.72);
      }
      #ts-al-toast.show { opacity: 1; }
      #ts-al-toast.err { background: #331919; color: #fecaca; border-color: #ef4444; }
    `;
    document.head.appendChild(css);
  }

  // ===== Renderização (preserva inputs enquanto mensagens/rallies chegam) =====
  function statusText() {
    if (connMode === 'realtime') return '🟢 Realtime ativo (WebSocket Supabase)';
    if (connMode === 'polling') return '🟡 Modo REST + polling (5s)';
    if (connMode === 'offline') return '🔴 Offline — exibindo cache local';
    if (connMode === 'unconfigured') return '⚪ Defina TDS_SUPABASE_URL e TDS_SUPABASE_ANON_KEY';
    return '⏳ Conectando à Aliança...';
  }

  function refreshStatusUi() {
    if (!card) return;
    const el = card.querySelector('#ts-al-status');
    if (el) el.textContent = statusText();
  }

  function getTotalActiveRallies() {
    const remote = getOpenRallies().length;
    let local = 0;
    try {
      if (window.TDS_WORLD_RPG && typeof window.TDS_WORLD_RPG.getActiveRallyCount === 'function') {
        local = Math.max(0, Math.floor(Number(window.TDS_WORLD_RPG.getActiveRallyCount()) || 0));
      }
    } catch (_) {}
    return remote + local;
  }

  function refreshBadge() {
    const count = getTotalActiveRallies();
    if (badgeEl) {
      badgeEl.textContent = String(count);
      badgeEl.className = count > 0 ? 'active' : '';
    }
    if (card) {
      const rTab = card.querySelector('[data-al-tab="rallies"]');
      if (rTab) rTab.textContent = 'Rallies (' + count + ')';
    }
  }

  function buildShell() {
    card.innerHTML =
      '<div class="ts-al-head">' +
        '<h3>⚔️ Aliança &amp; Rallies</h3>' +
        '<div class="ts-al-head-right">' +
          '<button type="button" class="ts-al-ico" id="ts-al-refresh" aria-label="Atualizar">↻</button>' +
          '<button type="button" class="ts-al-ico" id="ts-al-close" aria-label="Fechar">✕</button>' +
        '</div>' +
      '</div>' +
      '<div class="ts-al-top">' +
        '<div class="ts-al-status" id="ts-al-status">' + esc(statusText()) + '</div>' +
        '<div class="ts-al-tabs">' +
          '<button type="button" class="ts-al-tab active" data-al-tab="chat">Chat ao Vivo</button>' +
          '<button type="button" class="ts-al-tab" data-al-tab="rallies">Rallies (0)</button>' +
        '</div>' +
      '</div>' +
      '<div class="ts-al-pane active" id="ts-al-pane-chat">' +
        '<div class="ts-al-profile">' +
          '<input class="ts-al-input" id="ts-al-name" maxlength="24" placeholder="Seu nome" aria-label="Seu nome" value="' + esc(data.profile.jogador) + '" />' +
          '<input class="ts-al-input" id="ts-al-clan" maxlength="24" placeholder="Aliança" aria-label="Aliança" value="' + esc(data.profile.alianca) + '" />' +
          '<button type="button" class="ts-al-btn alt sm" id="ts-al-save-prof">Salvar</button>' +
        '</div>' +
        '<div class="ts-al-scroll" id="ts-al-chat-list"></div>' +
        '<form class="ts-al-compose" id="ts-al-form">' +
          '<input class="ts-al-input" id="ts-al-msg-input" maxlength="280" placeholder="Mensagem para a aliança..." autocomplete="off" />' +
          '<button type="submit" class="ts-al-btn" id="ts-al-send">Enviar</button>' +
        '</form>' +
      '</div>' +
      '<div class="ts-al-pane" id="ts-al-pane-rallies">' +
        '<div class="ts-al-scroll">' +
          '<div class="ts-al-box">' +
            '<div class="ts-al-row"><span class="ts-al-title">Convocar Rally (5 min)</span><span class="ts-al-pill" id="ts-al-my-pwr">Poder: ' + formatNum(getPlayerPower()) + '</span></div>' +
            '<select class="ts-al-select" id="ts-al-target" aria-label="Alvo do Rally">' +
              RALLY_TARGETS.map((t) => '<option value="' + esc(t.name) + '"' + (t.name === selectedTarget ? ' selected' : '') + '>' + esc(t.icon + ' ' + t.name + ' (rec. ' + formatNum(t.rec) + ')') + '</option>').join('') +
            '</select>' +
            '<button type="button" class="ts-al-btn red full" id="ts-al-create-rally">⚔️ Convocar Rally</button>' +
          '</div>' +
          '<div id="ts-al-rallies-list" style="display:flex;flex-direction:column;gap:8px;"></div>' +
        '</div>' +
      '</div>';

    card.querySelector('#ts-al-close').addEventListener('click', closeModal);
    card.querySelector('#ts-al-refresh').addEventListener('click', () => { refreshAll(true); });

    card.querySelectorAll('[data-al-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTab = btn.getAttribute('data-al-tab');
        syncTabs();
        renderDynamicLists();
      });
    });

    card.querySelector('#ts-al-save-prof').addEventListener('click', () => {
      const n = cleanText(card.querySelector('#ts-al-name').value, 24, 'Cavaleiro');
      const a = cleanText(card.querySelector('#ts-al-clan').value, 24, 'Guarda Real');
      data.profile = { jogador: n, alianca: a };
      card.querySelector('#ts-al-name').value = n;
      card.querySelector('#ts-al-clan').value = a;
      saveLocal();
      showToast('Perfil salvo: ' + n + ' [' + a + ']');
      renderDynamicLists();
    });

    card.querySelector('#ts-al-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (busySend) return;
      const inp = card.querySelector('#ts-al-msg-input');
      const sendBtn = card.querySelector('#ts-al-send');
      const txt = inp.value;
      if (!txt.trim()) return;
      busySend = true;
      sendBtn.disabled = true;
      const ok = await postChatMessage(txt);
      if (ok) inp.value = '';
      busySend = false;
      sendBtn.disabled = false;
    });

    card.querySelector('#ts-al-target').addEventListener('change', (e) => {
      selectedTarget = e.target.value;
    });

    card.querySelector('#ts-al-create-rally').addEventListener('click', () => {
      createRally(selectedTarget);
    });
  }

  function syncTabs() {
    if (!card) return;
    card.querySelectorAll('[data-al-tab]').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-al-tab') === activeTab);
    });
    const pChat = card.querySelector('#ts-al-pane-chat');
    const pRallies = card.querySelector('#ts-al-pane-rallies');
    if (pChat) pChat.classList.toggle('active', activeTab === 'chat');
    if (pRallies) pRallies.classList.toggle('active', activeTab === 'rallies');
  }

  function renderDynamicLists() {
    if (!card || !overlay || overlay.style.display !== 'flex') return;
    refreshStatusUi();
    refreshBadge();

    const pwrEl = card.querySelector('#ts-al-my-pwr');
    if (pwrEl) pwrEl.textContent = 'Poder: ' + formatNum(getPlayerPower());

    const createBtn = card.querySelector('#ts-al-create-rally');
    if (createBtn) createBtn.disabled = busyRally;

    // Lista de Mensagens
    const chatList = card.querySelector('#ts-al-chat-list');
    if (chatList) {
      if (!data.messages.length) {
        chatList.innerHTML = '<div class="ts-al-empty">' +
          (configHint ? 'Configure TDS_SUPABASE_URL e TDS_SUPABASE_ANON_KEY para usar o chat ao vivo.' : 'Nenhuma mensagem ainda. Diga olá à aliança!') +
          '</div>';
      } else {
        const me = data.profile.jogador.toLowerCase();
        const atBottom = chatList.scrollHeight - chatList.scrollTop - chatList.clientHeight < 60;
        chatList.innerHTML = data.messages.map((m) => {
          const isMine = m.jogador.toLowerCase() === me;
          return (
            '<div class="ts-al-msg ' + (isMine ? 'mine' : '') + '">' +
              '<div class="ts-al-msg-head">' +
                '<span><strong>' + esc(m.jogador) + '</strong>' + (m.alianca ? ' <span class="ts-al-msg-tag">[' + esc(m.alianca) + ']</span>' : '') + '</span>' +
                '<span class="ts-al-muted">' + esc(formatTimeShort(m.ts)) + '</span>' +
              '</div>' +
              '<div class="ts-al-msg-body">' + esc(m.mensagem) + '</div>' +
            '</div>'
          );
        }).join('');
        if (atBottom) chatList.scrollTop = chatList.scrollHeight;
      }
    }

    // Lista de Rallies
    const rallyList = card.querySelector('#ts-al-rallies-list');
    if (rallyList) {
      const open = getOpenRallies();
      if (!open.length) {
        rallyList.innerHTML = '<div class="ts-al-box"><div class="ts-al-empty">Nenhum rally aberto no momento. Seja o primeiro a convocar!</div></div>';
      } else {
        const myLower = data.profile.jogador.toLowerCase();
        const now = Date.now();
        rallyList.innerHTML = open.map((r) => {
          const joined = r.participantes.some((p) => p.nome.toLowerCase() === myLower);
          const rem = Math.max(0, r.expiraMs - now);
          const partsTxt = r.participantes.map((p) => p.nome + (p.poder ? ' (' + formatNum(p.poder) + ')' : '')).join(', ') || r.lider;
          return (
            '<div class="ts-al-box">' +
              '<div class="ts-al-row">' +
                '<span class="ts-al-title">⚔️ ' + esc(r.alvo) + '</span>' +
                '<span class="ts-al-pill" data-al-timer="' + esc(r.id) + '">⏱ ' + formatClock(rem) + '</span>' +
              '</div>' +
              '<div class="ts-al-muted">Líder: <strong>' + esc(r.lider) + '</strong>' + (r.alianca ? ' [' + esc(r.alianca) + ']' : '') + ' · Poder Total: <strong style="color:#86efac;">' + formatNum(r.poder_total) + '</strong></div>' +
              '<div class="ts-al-muted">Participantes (' + r.participantes.length + '): ' + esc(partsTxt) + '</div>' +
              '<button type="button" class="ts-al-btn full ' + (joined ? 'alt' : '') + '" data-al-join="' + esc(r.id) + '"' + (joined || joiningId === r.id ? ' disabled' : '') + '>' +
                (joined ? '✅ Você já entrou neste Rally' : (joiningId === r.id ? 'Entrando...' : 'Entrar no Rally (+' + formatNum(getPlayerPower()) + ')')) +
              '</button>' +
            '</div>'
          );
        }).join('');

        rallyList.querySelectorAll('[data-al-join]').forEach((btn) => {
          btn.addEventListener('click', () => joinRally(btn.getAttribute('data-al-join')));
        });
      }
    }
  }

  function updateTimersInPlace() {
    refreshBadge();
    if (!overlay || overlay.style.display !== 'flex' || !card || activeTab !== 'rallies') return;
    const now = Date.now();
    let expired = false;
    const els = card.querySelectorAll('[data-al-timer]');
    for (let i = 0; i < els.length; i++) {
      const el = els[i];
      const rid = el.getAttribute('data-al-timer');
      const r = data.rallies.find((x) => x.id === rid);
      if (!r || r.expiraMs <= now) expired = true;
      else el.textContent = '⏱ ' + formatClock(r.expiraMs - now);
    }
    if (expired) renderDynamicLists();
  }

  function openModal(tab) {
    if (tab === 'rallies' || tab === 'chat') activeTab = tab;
    if (!overlay) return;
    overlay.style.display = 'flex';
    syncTabs();
    renderDynamicLists();
    const chatList = card && card.querySelector('#ts-al-chat-list');
    if (chatList) chatList.scrollTop = chatList.scrollHeight;
    refreshAll(false);
  }

  function closeModal() {
    if (!overlay) return;
    overlay.style.display = 'none';
  }

  function mount() {
    injectStyles();

    openBtn = document.createElement('button');
    openBtn.id = 'ts-al-btn';
    openBtn.type = 'button';
    openBtn.setAttribute('aria-label', 'Abrir Aliança, Chat e Rallies');
    openBtn.innerHTML = '<span>⚔️ Aliança</span><span id="ts-al-badge">0</span>';
    badgeEl = openBtn.querySelector('#ts-al-badge');
    openBtn.addEventListener('click', () => openModal());
    document.body.appendChild(openBtn);

    overlay = document.createElement('div');
    overlay.id = 'ts-al-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Aliança, Chat e Rallies');
    card = document.createElement('div');
    card.className = 'ts-al-card';
    overlay.appendChild(card);
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeModal();
    });
    document.body.appendChild(overlay);
    buildShell();

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && overlay && overlay.style.display === 'flex') closeModal();
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && (connMode !== 'realtime' || (overlay && overlay.style.display === 'flex'))) {
        refreshAll(false);
      }
    });

    refreshBadge();
    if (tickTimer) clearInterval(tickTimer);
    tickTimer = setInterval(updateTimersInPlace, 1000);

    initConnection();
  }

  window.TDS_ALLIANCE = {
    open: () => openModal('chat'),
    openRallies: () => openModal('rallies'),
    close: closeModal,
    refresh: () => refreshAll(false),
    refreshBadge,
    getState: () => JSON.parse(JSON.stringify(data)),
    getPlayerPower
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
