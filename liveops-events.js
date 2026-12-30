(function () {
  'use strict';

  if (window.__TDS_LIVEOPS_LOADED__) return;
  window.__TDS_LIVEOPS_LOADED__ = true;

  const SAVE_KEY = 'trono_de_sangue_v2';
  const LIVEOPS_KEY = 'trono_liveops_v1';
  const DEFAULT_SERVER_URL = 'https://trono-de-sangue.onrender.com';
  const TABLE_NAME = 'eventos_liveops';
  const FETCH_TIMEOUT_MS = 5000;
  const REFRESH_INTERVAL_MS = 5 * 60 * 1000;
  const MAX_MULT = 10;
  const MAX_GOLD_REWARD = 1000000;
  const origSetItem = Storage.prototype.setItem;

  const TIPO_META = {
    saque_dobro: { label: 'Saque', icon: '⚒️' },
    ataque_bonus: { label: 'Ataque', icon: '⚔️' },
    defesa_bonus: { label: 'Defesa', icon: '🛡️' },
    producao_bonus: { label: 'Produção', icon: '🌾' },
    xp_bonus: { label: 'Experiência', icon: '✨' },
    ouro_bonus: { label: 'Ouro', icon: '🪙' },
    todos: { label: 'Global', icon: '👑' },
    global: { label: 'Global', icon: '👑' }
  };

  function defaultCache() {
    return {
      version: 1,
      events: [],
      claimedCodes: [],
      pendingGold: 0,
      updatedAt: 0,
      source: 'none' // 'supabase' | 'server' | 'cache' | 'none'
    };
  }

  function safeInt(v, fallback, minVal, maxVal) {
    const n = Math.floor(Number(v));
    if (!Number.isFinite(n)) return fallback;
    let out = minVal !== undefined ? Math.max(minVal, n) : n;
    if (maxVal !== undefined) out = Math.min(maxVal, out);
    return out;
  }

  function safeMult(v) {
    const n = Number(v);
    if (!Number.isFinite(n) || n <= 0) return 1;
    return Math.round(Math.min(MAX_MULT, Math.max(1, n)) * 100) / 100;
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
    // Bloqueia chaves secretas/service_role no navegador por segurança
    if (/^sb_secret_/i.test(key)) return false;
    return true;
  }

  function normalizeEvent(row) {
    if (!row || typeof row !== 'object') return null;
    const ativo = row.ativo === true || row.ativo === 'true' || row.ativo === 1;
    if (!ativo) return null;

    const fimMs = parseTimeMs(row.fim);
    if (!fimMs) return null;

    const inicioMs = parseTimeMs(row.inicio);
    const codigo = String(row.codigo || row.code || row.id || '').trim().slice(0, 80);
    if (!codigo) return null;

    const tipo = String(row.tipo || row.type || row.bonus_tipo || 'global').trim().toLowerCase().slice(0, 48);
    const meta = TIPO_META[tipo] || { label: tipo || 'Evento', icon: '🎪' };
    const multRaw = row.multiplicador !== undefined ? row.multiplicador : row.multiplier;

    return {
      codigo,
      titulo: String(row.titulo || row.title || row.nome || codigo).trim().slice(0, 100),
      descricao: String(row.descricao || row.description || row.desc || 'Evento especial ativo no Reino.').trim().slice(0, 320),
      tipo,
      tipoLabel: meta.label,
      icone: String(row.icone || row.icon || meta.icon).trim().slice(0, 8),
      multiplicador: safeMult(multRaw !== undefined ? multRaw : 1),
      recompensa_ouro: safeInt(row.recompensa_ouro, 0, 0, MAX_GOLD_REWARD),
      inicioMs,
      fimMs,
      fim: new Date(fimMs).toISOString(),
      ativo: true
    };
  }

  function loadCache() {
    const def = defaultCache();
    try {
      const raw = localStorage.getItem(LIVEOPS_KEY);
      if (!raw) return def;
      const p = JSON.parse(raw);
      if (!p || typeof p !== 'object') return def;

      const events = Array.isArray(p.events)
        ? p.events.map(normalizeEvent).filter(Boolean)
        : [];
      const claimedCodes = Array.isArray(p.claimedCodes)
        ? Array.from(new Set(p.claimedCodes.map((c) => String(c || '').trim()).filter(Boolean)))
        : [];

      return {
        version: 1,
        events,
        claimedCodes,
        pendingGold: safeInt(p.pendingGold, 0, 0, MAX_GOLD_REWARD * 10),
        updatedAt: safeInt(p.updatedAt, 0, 0),
        source: typeof p.source === 'string' ? p.source : 'cache'
      };
    } catch (_) {
      return def;
    }
  }

  let cache = loadCache();
  let lastSource = cache.events.length ? 'cache' : 'none';
  let configMissing = false;
  let fetching = false;
  let overlay = null;
  let card = null;
  let openBtn = null;
  let badgeEl = null;
  let toastTimer = null;
  let tickTimer = null;
  let pollTimer = null;

  function saveCache() {
    try {
      origSetItem.call(localStorage, LIVEOPS_KEY, JSON.stringify(cache));
    } catch (_) {}
  }

  function readStorage(key) {
    try { return localStorage.getItem(key) || ''; } catch (_) { return ''; }
  }

  function readGameSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  // ===== Descoberta Segura do Cliente / Config Supabase =====
  function getExistingSupabaseClient() {
    const candidates = [
      window.supabaseClient,
      window._supabase,
      window.TDS_SUPABASE,
      window.supabase
    ];
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      if (c && typeof c.from === 'function') return c;
    }
    return null;
  }

  function getSupabaseRestConfig() {
    const cfgObj = window.TDS_LIVEOPS_CONFIG || window.SUPABASE_CONFIG || {};
    const url = cleanUrl(
      window.TDS_SUPABASE_URL ||
      window.SUPABASE_URL ||
      cfgObj.url ||
      cfgObj.supabaseUrl ||
      readStorage('tds_supabase_url')
    );
    const key = String(
      window.TDS_SUPABASE_ANON_KEY ||
      window.SUPABASE_ANON_KEY ||
      window.TDS_SUPABASE_KEY ||
      cfgObj.anonKey ||
      cfgObj.key ||
      readStorage('tds_supabase_anon_key') ||
      ''
    ).trim();

    if (!url || !isSafePublicKey(key)) return null;
    return { url, key };
  }

  function getServerBaseUrl() {
    return cleanUrl(readStorage('tds_online_url')) || DEFAULT_SERVER_URL;
  }

  async function fetchJsonWithTimeout(url, headers) {
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch (_) {} }, FETCH_TIMEOUT_MS) : null;
    try {
      const res = await fetch(url, {
        method: 'GET',
        headers: headers || {},
        signal: ctrl ? ctrl.signal : undefined
      });
      if (!res.ok) return null;
      return await res.json();
    } catch (_) {
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function querySupabaseClient(client, nowIso) {
    try {
      const res = await client
        .from(TABLE_NAME)
        .select('*')
        .eq('ativo', true)
        .gt('fim', nowIso)
        .order('fim', { ascending: true });
      if (!res || res.error || !Array.isArray(res.data)) return null;
      return res.data;
    } catch (_) {
      return null;
    }
  }

  async function querySupabaseRest(cfg, nowIso) {
    const endpoint =
      cfg.url + '/rest/v1/' + TABLE_NAME +
      '?select=*&ativo=eq.true&fim=gt.' + encodeURIComponent(nowIso) +
      '&order=fim.asc';
    const headers = {
      apikey: cfg.key,
      Accept: 'application/json'
    };
    if (!/^sb_publishable_/i.test(cfg.key)) {
      headers.Authorization = 'Bearer ' + cfg.key;
    }
    const data = await fetchJsonWithTimeout(endpoint, headers);
    return Array.isArray(data) ? data : null;
  }

  async function queryServerFallback() {
    const base = getServerBaseUrl();
    if (!base) return null;
    const data = await fetchJsonWithTimeout(base + '/api/liveops/events', { Accept: 'application/json' });
    if (Array.isArray(data)) return data;
    if (data && Array.isArray(data.events)) return data.events;
    return null;
  }

  function getActiveEvents(nowMs) {
    const now = nowMs !== undefined ? nowMs : Date.now();
    return cache.events
      .filter((ev) => ev && ev.ativo && ev.fimMs > now && (!ev.inicioMs || ev.inicioMs <= now))
      .sort((a, b) => a.fimMs - b.fimMs);
  }

  function getMultiplier(tipo) {
    const target = String(tipo || '').trim().toLowerCase();
    if (!target) return 1;
    const active = getActiveEvents();
    let best = 1;
    for (let i = 0; i < active.length; i++) {
      const ev = active[i];
      if (ev.tipo === target || ev.tipo === 'todos' || ev.tipo === 'global') {
        if (ev.multiplicador > best) best = ev.multiplicador;
      }
    }
    return best;
  }

  function isClaimed(codigo) {
    const key = String(codigo || '').trim();
    return !!key && cache.claimedCodes.indexOf(key) !== -1;
  }

  async function refreshEvents(manual) {
    if (fetching) return getActiveEvents();
    fetching = true;
    if (manual) render();

    const nowIso = new Date().toISOString();
    let rows = null;
    let source = 'cache';
    configMissing = false;

    try {
      const client = getExistingSupabaseClient();
      const restCfg = getSupabaseRestConfig();

      if (client) {
        rows = await querySupabaseClient(client, nowIso);
        if (rows) source = 'supabase';
      }
      if (!rows && restCfg) {
        rows = await querySupabaseRest(restCfg, nowIso);
        if (rows) source = 'supabase';
      }
      if (!rows) {
        rows = await queryServerFallback();
        if (rows) source = 'server';
      }
      if (!rows && !client && !restCfg) {
        configMissing = true;
      }

      if (rows) {
        const normalized = [];
        const seen = new Set();
        rows.forEach((r) => {
          const ev = normalizeEvent(r);
          if (ev && !seen.has(ev.codigo)) {
            seen.add(ev.codigo);
            normalized.push(ev);
          }
        });
        cache.events = normalized;
        cache.updatedAt = Date.now();
        cache.source = source;
        lastSource = source;
        saveCache();
        if (manual) showToast('Eventos atualizados (' + normalized.length + ' ativo(s)).');
      } else {
        lastSource = cache.events.length ? 'cache' : 'none';
        if (manual) {
          showToast(
            configMissing
              ? 'Configure a URL/anon key pública do Supabase ou /api/liveops/events.'
              : 'Sem conexão com eventos agora. Exibindo cache local.',
            true
          );
        }
      }
    } catch (_) {
      lastSource = cache.events.length ? 'cache' : 'none';
    } finally {
      fetching = false;
      refreshBadge();
      render();
    }

    return getActiveEvents();
  }

  // ===== Resgate Seguro de Ouro =====
  function commitGoldToKingdom(amount) {
    const goldAmt = safeInt(amount, 0, 0, MAX_GOLD_REWARD * 10);
    if (goldAmt <= 0) return { ok: false, reason: 'zero' };
    const save = readGameSave();
    if (!save || !save.resources || typeof save.resources !== 'object') {
      return { ok: false, reason: 'no_save' };
    }
    try {
      save.resources.gold = Math.max(0, safeInt(save.resources.gold, 0, 0) + goldAmt);
      origSetItem.call(localStorage, SAVE_KEY, JSON.stringify(save));
      return { ok: true };
    } catch (_) {
      return { ok: false, reason: 'storage_error' };
    }
  }

  function shieldSaveAndReload(msg) {
    Storage.prototype.setItem = function (k, v) {
      if (this === localStorage && k === SAVE_KEY) return;
      return origSetItem.call(this, k, v);
    };
    showToast(msg);
    setTimeout(() => { location.reload(); }, 650);
  }

  function claimEventReward(codigo) {
    const active = getActiveEvents();
    const ev = active.find((x) => x.codigo === codigo);
    if (!ev) {
      showToast('Este evento não está mais ativo.', true);
      render();
      return;
    }
    if (isClaimed(ev.codigo)) {
      showToast('Você já resgatou o bônus deste evento.', true);
      return;
    }
    if (ev.recompensa_ouro <= 0) return;

    const totalToCredit = ev.recompensa_ouro + cache.pendingGold;
    const result = commitGoldToKingdom(totalToCredit);

    if (result.ok) {
      cache.claimedCodes.push(ev.codigo);
      cache.pendingGold = 0;
      saveCache();
      refreshBadge();
      playSfx();
      render();
      shieldSaveAndReload('🪙 +' + formatNum(totalToCredit) + ' Ouro resgatado! Atualizando o Reino...');
    } else if (result.reason === 'no_save') {
      cache.claimedCodes.push(ev.codigo);
      cache.pendingGold += ev.recompensa_ouro;
      saveCache();
      refreshBadge();
      playSfx();
      showToast('Bônus guardado (+' + formatNum(ev.recompensa_ouro) + ' Ouro). Faça 1 ação na Cidadela e toque em Aplicar ao Reino.');
      render();
    } else {
      showToast('Não foi possível gravar o Ouro agora. Tente novamente.', true);
    }
  }

  function applyPendingGold() {
    if (cache.pendingGold <= 0) return;
    const amt = cache.pendingGold;
    const result = commitGoldToKingdom(amt);
    if (result.ok) {
      cache.pendingGold = 0;
      saveCache();
      refreshBadge();
      playSfx();
      render();
      shieldSaveAndReload('🪙 +' + formatNum(amt) + ' Ouro aplicado ao Reino! Atualizando...');
    } else {
      showToast('Faça 1 ação na Cidadela primeiro para criar o save do Reino.', true);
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

  function formatCountdown(ms) {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const d = Math.floor(totalSec / 86400);
    const h = Math.floor((totalSec % 86400) / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    const hms = String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
    return d > 0 ? (d + 'd ' + hms) : hms;
  }

  function formatMult(v) {
    return (Number.isInteger(v) ? String(v) : String(v).replace('.', ',')) + 'x';
  }

  function showToast(msg, isErr) {
    let el = document.getElementById('ts-lo-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'ts-lo-toast';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.className = 'show' + (isErr ? ' err' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.className = ''; }, 2900);
  }

  function playSfx() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(840, ctx.currentTime + 0.16);
      gain.gain.setValueAtTime(0.06, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.2);
      setTimeout(() => { if (ctx.close) ctx.close().catch(() => {}); }, 280);
    } catch (_) {}
  }

  // ===== Estilos Isolados =====
  function injectStyles() {
    if (document.getElementById('ts-lo-styles')) return;
    const css = document.createElement('style');
    css.id = 'ts-lo-styles';
    css.textContent = `
      #ts-lo-btn {
        position: fixed; right: 12px; bottom: 158px; z-index: 940;
        display: inline-flex; align-items: center; gap: 6px;
        padding: 7px 11px; border-radius: 999px;
        border: 1px solid #d9b24a;
        background: linear-gradient(135deg, #3b1424 0%, #1d1020 100%);
        color: #f8e5a8; font: 700 12px/1 system-ui, -apple-system, sans-serif;
        box-shadow: 0 4px 14px rgba(0,0,0,0.52); cursor: pointer;
        user-select: none; white-space: nowrap;
      }
      #ts-lo-btn:active { transform: scale(0.96); }
      body.tdso-modal-open #ts-lo-btn { visibility: hidden !important; pointer-events: none !important; }
      @media (max-width: 380px) {
        #ts-lo-btn { padding: 6px 9px; font-size: 11px; right: 10px; }
      }
      #ts-lo-badge {
        display: inline-flex; align-items: center; justify-content: center;
        min-width: 17px; height: 17px; padding: 0 4px; border-radius: 999px;
        font: 800 10px/1 system-ui, sans-serif; color: #fff; background: #64748b;
        box-sizing: border-box;
      }
      #ts-lo-badge.live { background: #dc2626; box-shadow: 0 0 8px rgba(239,68,68,0.65); }
      #ts-lo-badge.gift { background: #16a34a; box-shadow: 0 0 8px rgba(34,197,94,0.65); }

      #ts-lo-overlay {
        position: fixed; inset: 0; z-index: 1000005;
        background: rgba(5, 8, 16, 0.82); backdrop-filter: blur(4px);
        display: none; align-items: center; justify-content: center;
        padding: 10px; box-sizing: border-box;
      }
      .ts-lo-card {
        width: 100%; max-width: 430px; max-height: 86dvh;
        display: flex; flex-direction: column; overflow: hidden;
        background: linear-gradient(180deg, #161f33 0%, #0d1322 100%);
        color: #f6f7fb; border: 1.5px solid #d9b24a; border-radius: 16px;
        box-shadow: 0 18px 46px rgba(0,0,0,0.82);
        font: 13px/1.38 'Inter', system-ui, -apple-system, sans-serif;
      }
      .ts-lo-head {
        flex-shrink: 0; display: flex; justify-content: space-between; align-items: center;
        padding: 12px 14px 10px; background: #121a2b;
        border-bottom: 1px solid rgba(217,178,74,0.34);
      }
      .ts-lo-head h3 {
        margin: 0; font-family: 'Cinzel', Georgia, serif; font-size: 15px; color: #f8e5a8;
      }
      .ts-lo-close {
        width: 30px; height: 30px; border-radius: 8px;
        border: 1px solid rgba(217,178,74,0.42); background: #1d283f;
        color: #f8e5a8; font-size: 16px; cursor: pointer;
      }
      .ts-lo-top {
        flex-shrink: 0; padding: 8px 12px; background: #101726;
        border-bottom: 1px solid rgba(255,255,255,0.08);
        display: flex; flex-direction: column; gap: 7px;
      }
      .ts-lo-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
      .ts-lo-wrap { display: flex; flex-wrap: wrap; gap: 5px; }
      .ts-lo-pill {
        display: inline-block; padding: 2px 7px; border-radius: 999px;
        font-size: 10px; font-weight: 700; border: 1px solid rgba(217,178,74,0.35);
        color: #fde68a; background: #1c273d; white-space: nowrap;
      }
      .ts-lo-pill.mult {
        background: linear-gradient(180deg, #dc2626 0%, #991b1b 100%);
        color: #fef3c7; border-color: #fca5a5; font-size: 11px;
      }
      .ts-lo-body {
        flex: 1 1 auto; min-height: 0; overflow-y: auto; -webkit-overflow-scrolling: touch;
        padding: 12px; display: flex; flex-direction: column; gap: 9px;
      }
      .ts-lo-box {
        background: #131c2e; border: 1px solid rgba(217,178,74,0.32);
        border-radius: 12px; padding: 10px; display: flex; flex-direction: column; gap: 6px;
      }
      .ts-lo-title { font-weight: 700; color: #f8e5a8; font-size: 13.5px; }
      .ts-lo-muted { color: #a1adc2; font-size: 11.5px; }
      .ts-lo-timer { color: #fde68a; font-size: 11.5px; font-weight: 700; font-variant-numeric: tabular-nums; }
      .ts-lo-sync {
        display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;
        background: rgba(20, 83, 45, 0.58); border: 1px solid #22c55e;
        border-radius: 9px; padding: 7px 9px; font-size: 11px; color: #dcfce7;
      }
      .ts-lo-btn {
        min-height: 34px; padding: 7px 11px; border-radius: 8px;
        border: 1px solid #fef08a; cursor: pointer;
        background: linear-gradient(180deg, #e5be53 0%, #ab7f1c 100%);
        color: #141008; font: 800 11.5px/1 system-ui, sans-serif; white-space: nowrap;
      }
      .ts-lo-btn.sm { min-height: 28px; padding: 5px 9px; font-size: 10.5px; }
      .ts-lo-btn.alt { background: #1c273d; color: #f8e5a8; border-color: rgba(217,178,74,0.45); }
      .ts-lo-btn.green {
        background: linear-gradient(180deg, #22c55e 0%, #15803d 100%);
        color: #052e16; border-color: #86efac;
      }
      .ts-lo-btn.full { width: 100%; }
      .ts-lo-btn:disabled { opacity: 0.55; cursor: default; }
      .ts-lo-empty { text-align: center; color: #a1adc2; font-size: 12px; padding: 14px 6px; }
      #ts-lo-toast {
        position: fixed; top: 18px; left: 50%; transform: translateX(-50%);
        z-index: 1000018; background: #172136; color: #f8e5a8;
        border: 1.5px solid #d9b24a; border-radius: 10px; padding: 9px 14px;
        font: 700 12px/1.3 system-ui, sans-serif; opacity: 0; pointer-events: none;
        transition: opacity 0.25s ease; max-width: 90vw; text-align: center;
        box-shadow: 0 8px 24px rgba(0,0,0,0.72);
      }
      #ts-lo-toast.show { opacity: 1; }
      #ts-lo-toast.err { background: #331919; color: #fecaca; border-color: #ef4444; }
    `;
    document.head.appendChild(css);
  }

  // ===== Badge e Renderização =====
  let lastLocalSig = '';

  function getLocalStatus(nowMs) {
    const t = Number.isFinite(nowMs) ? nowMs : Date.now();
    let caravanActive = false;
    let dailyClaimable = 0;
    try {
      if (window.TDS_WORLD_RPG && typeof window.TDS_WORLD_RPG.getCaravanState === 'function') {
        caravanActive = !!window.TDS_WORLD_RPG.getCaravanState(t);
      }
    } catch (_) {}
    try {
      if (window.TDS_DAILY_MISSIONS && typeof window.TDS_DAILY_MISSIONS.getClaimableCount === 'function') {
        dailyClaimable = Math.max(0, Math.floor(Number(window.TDS_DAILY_MISSIONS.getClaimableCount()) || 0));
      }
    } catch (_) {}
    return {
      caravanActive,
      dailyClaimable,
      localEventCount: caravanActive ? 1 : 0,
      badgeBonus: (caravanActive ? 1 : 0) + dailyClaimable
    };
  }

  function refreshBadge() {
    if (!badgeEl) return;
    const active = getActiveEvents();
    const local = getLocalStatus();
    const unclaimed = active.filter((e) => e.recompensa_ouro > 0 && !isClaimed(e.codigo)).length;
    const total = active.length + local.badgeBonus;
    if (unclaimed > 0 || cache.pendingGold > 0 || local.dailyClaimable > 0) {
      badgeEl.textContent = String(total || '+');
      badgeEl.className = 'gift';
    } else if (total > 0) {
      badgeEl.textContent = String(total);
      badgeEl.className = 'live';
    } else {
      badgeEl.textContent = '0';
      badgeEl.className = '';
    }
  }

  function sourceLabel() {
    if (fetching) return 'Sincronizando...';
    if (lastSource === 'supabase') return '🟢 Supabase ao vivo';
    if (lastSource === 'server') return '🟢 Servidor ao vivo';
    if (lastSource === 'cache') return '🟡 Cache local (offline)';
    return '⚪ Sem eventos em cache';
  }

  function render() {
    if (!card || !overlay || overlay.style.display !== 'flex') return;
    const now = Date.now();
    const active = getActiveEvents(now);
    const local = getLocalStatus(now);
    const totalCount = active.length + local.badgeBonus;
    lastLocalSig = (local.caravanActive ? '1' : '0') + '|' + local.dailyClaimable;

    const multByType = Object.create(null);
    active.forEach((ev) => {
      if (ev.multiplicador > 1) {
        multByType[ev.tipo] = Math.max(multByType[ev.tipo] || 1, ev.multiplicador);
      }
    });
    const multChips = Object.keys(multByType).map((t) => {
      const m = TIPO_META[t] || { label: t, icon: '⚡' };
      return '<span class="ts-lo-pill">' + esc(m.icon + ' ' + m.label + ' ' + formatMult(multByType[t])) + '</span>';
    }).join('');

    let bodyHtml = '';
    if (!active.length && !local.caravanActive) {
      bodyHtml =
        '<div class="ts-lo-box"><div class="ts-lo-empty">' +
          'Nenhum evento temporário ativo no momento.<br/>Volte mais tarde ou toque em <strong>Atualizar</strong>.' +
          (configMissing
            ? '<div style="margin-top:8px;font-size:10.5px;color:#fde68a;">Nota: nenhuma URL/chave pública (anon) do Supabase foi detectada no cliente ainda.</div>'
            : '') +
        '</div></div>';
    } else if (active.length) {
      bodyHtml = active.map((ev) => {
        const claimed = isClaimed(ev.codigo);
        const rem = Math.max(0, ev.fimMs - now);
        return (
          '<div class="ts-lo-box" data-lo-ev="' + esc(ev.codigo) + '">' +
            '<div class="ts-lo-row">' +
              '<span class="ts-lo-title">' + esc(ev.icone + ' ' + ev.titulo) + '</span>' +
              '<span class="ts-lo-pill mult">' + esc(formatMult(ev.multiplicador)) + '</span>' +
            '</div>' +
            '<div class="ts-lo-muted">' + esc(ev.descricao) + '</div>' +
            '<div class="ts-lo-row" style="flex-wrap:wrap;">' +
              '<span class="ts-lo-pill">' + esc(ev.tipoLabel) + ' · ' + esc(ev.codigo) + '</span>' +
              '<span class="ts-lo-timer" data-lo-timer="' + esc(ev.codigo) + '">⏱ ' + formatCountdown(rem) + '</span>' +
            '</div>' +
            (ev.recompensa_ouro > 0
              ? '<div class="ts-lo-muted" style="color:#86efac;">Recompensa única: <strong>🪙 +' + formatNum(ev.recompensa_ouro) + ' Ouro</strong></div>' +
                '<button type="button" class="ts-lo-btn full ' + (claimed ? 'alt' : 'green') + '" data-lo-claim="' + esc(ev.codigo) + '"' + (claimed ? ' disabled' : '') + '>' +
                  (claimed ? '✅ Bônus já resgatado' : 'Resgatar Bônus do Evento') +
                '</button>'
              : '<div class="ts-lo-muted" style="color:#fde68a;">Bônus multiplicador aplicado enquanto o evento durar.</div>') +
          '</div>'
        );
      }).join('');
    }

    card.innerHTML =
      '<div class="ts-lo-head">' +
        '<h3>🎪 Eventos Temporários (' + totalCount + ')</h3>' +
        '<button type="button" class="ts-lo-close" id="ts-lo-close" aria-label="Fechar">✕</button>' +
      '</div>' +
      '<div class="ts-lo-top">' +
        '<div class="ts-lo-row">' +
          '<span class="ts-lo-muted" style="font-size:11px;">' + esc(sourceLabel()) + '</span>' +
          '<button type="button" class="ts-lo-btn alt sm" id="ts-lo-refresh"' + (fetching ? ' disabled' : '') + '>' + (fetching ? 'Buscando...' : '↻ Atualizar') + '</button>' +
        '</div>' +
        (cache.pendingGold > 0
          ? '<div class="ts-lo-sync"><span>Ouro pendente: <strong>🪙 +' + formatNum(cache.pendingGold) + '</strong></span><button type="button" class="ts-lo-btn green sm" id="ts-lo-apply-gold">Aplicar ao Reino</button></div>'
          : '') +
        (multChips ? '<div class="ts-lo-wrap">' + multChips + '</div>' : '') +
      '</div>' +
      '<div class="ts-lo-body">' + bodyHtml + '</div>';

    const closeBtn = card.querySelector('#ts-lo-close');
    if (closeBtn) closeBtn.addEventListener('click', closeModal);

    const refreshBtn = card.querySelector('#ts-lo-refresh');
    if (refreshBtn) refreshBtn.addEventListener('click', () => { refreshEvents(true); });

    const applyBtn = card.querySelector('#ts-lo-apply-gold');
    if (applyBtn) applyBtn.addEventListener('click', applyPendingGold);

    card.querySelectorAll('[data-lo-claim]').forEach((btn) => {
      btn.addEventListener('click', () => claimEventReward(btn.getAttribute('data-lo-claim')));
    });

    try {
      if (window.TDS_WORLD_RPG && typeof window.TDS_WORLD_RPG.refreshEventsCard === 'function') window.TDS_WORLD_RPG.refreshEventsCard();
    } catch (_) {}
    try {
      if (window.TDS_DAILY_MISSIONS && typeof window.TDS_DAILY_MISSIONS.refreshEventsCard === 'function') window.TDS_DAILY_MISSIONS.refreshEventsCard();
    } catch (_) {}
    try {
      if (window.TDS_HEROES && typeof window.TDS_HEROES.refreshEventsCard === 'function') window.TDS_HEROES.refreshEventsCard();
    } catch (_) {}
  }

  function refreshUi() {
    refreshBadge();
    if (!overlay || overlay.style.display !== 'flex' || !card) return;
    const local = getLocalStatus(Date.now());
    const sig = (local.caravanActive ? '1' : '0') + '|' + local.dailyClaimable;
    if (sig !== lastLocalSig) render();
  }

  function updateTimersInPlace() {
    refreshBadge();
    if (!overlay || overlay.style.display !== 'flex' || !card) return;
    const now = Date.now();
    const local = getLocalStatus(now);
    const lSig = (local.caravanActive ? '1' : '0') + '|' + local.dailyClaimable;
    let anyExpired = lSig !== lastLocalSig;

    const timers = card.querySelectorAll('[data-lo-timer]');
    for (let i = 0; i < timers.length; i++) {
      const el = timers[i];
      const code = el.getAttribute('data-lo-timer');
      const ev = cache.events.find((x) => x.codigo === code);
      if (!ev) { anyExpired = true; continue; }
      const rem = ev.fimMs - now;
      if (rem <= 0) anyExpired = true;
      else el.textContent = '⏱ ' + formatCountdown(rem);
    }

    if (anyExpired) render();
  }

  function openModal() {
    if (!overlay) return;
    overlay.style.display = 'flex';
    render();
    refreshEvents(false);
  }

  function closeModal() {
    if (!overlay) return;
    overlay.style.display = 'none';
  }

  function configure(url, anonKey) {
    const clean = cleanUrl(url);
    if (!clean || !isSafePublicKey(anonKey)) return false;
    try {
      origSetItem.call(localStorage, 'tds_supabase_url', clean);
      origSetItem.call(localStorage, 'tds_supabase_anon_key', String(anonKey).trim());
      refreshEvents(false);
      return true;
    } catch (_) {
      return false;
    }
  }

  function mount() {
    injectStyles();

    openBtn = document.createElement('button');
    openBtn.id = 'ts-lo-btn';
    openBtn.type = 'button';
    openBtn.setAttribute('aria-label', 'Abrir Eventos Temporários');
    openBtn.innerHTML = '<span>🎪 Eventos</span><span id="ts-lo-badge">0</span>';
    badgeEl = openBtn.querySelector('#ts-lo-badge');
    openBtn.addEventListener('click', openModal);
    document.body.appendChild(openBtn);

    overlay = document.createElement('div');
    overlay.id = 'ts-lo-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Eventos Temporários');
    card = document.createElement('div');
    card.className = 'ts-lo-card';
    overlay.appendChild(card);
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeModal();
    });
    document.body.appendChild(overlay);

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && overlay && overlay.style.display === 'flex') closeModal();
    });

    refreshBadge();
    if (tickTimer) clearInterval(tickTimer);
    tickTimer = setInterval(updateTimersInPlace, 1000);
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = setInterval(() => { refreshEvents(false); }, REFRESH_INTERVAL_MS);

    refreshEvents(false);
  }

  // API global para salvage-system.js, salvage-combat.js e outros módulos
  window.TDS_LIVEOPS = {
    getMultiplier,
    getActiveEvents: () => JSON.parse(JSON.stringify(getActiveEvents())),
    getLocalStatus,
    isClaimed,
    refreshBadge,
    refreshUi,
    refresh: () => refreshEvents(false),
    open: openModal,
    close: closeModal,
    configure
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
