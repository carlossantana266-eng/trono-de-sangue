(function () {
  'use strict';

  if (window.__TDS_RANKING_LOADED__) return;
  window.__TDS_RANKING_LOADED__ = true;

  const SAVE_KEY = 'trono_de_sangue_v2';
  const ALLIANCE_KEY = 'trono_alianca_v1';
  const CACHE_KEY = 'trono_ranking_v1';
  const TABLE_NAME = 'ranking_global';
  const TOP_PLAYERS_LIMIT = 50;
  const FETCH_LIMIT = 200;
  const FETCH_TIMEOUT_MS = 5500;
  const SYNC_COOLDOWN_MS = 3000;
  const NO_ALLIANCE_LABEL = 'Sem Aliança';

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

  function isNoAlliance(name) {
    const norm = String(name || '').trim().toLowerCase();
    return !norm || norm === 'sem aliança' || norm === 'sem alianca' || norm === 'nenhuma' || norm === '-';
  }

  function normalizeRow(row) {
    if (!row || typeof row !== 'object') return null;
    const jogador = cleanText(row.jogador || row.nome || row.player, 24, '');
    if (!jogador) return null;
    const rawAlianca = cleanText(row.alianca || row.clan || '', 24, NO_ALLIANCE_LABEL);
    const alianca = isNoAlliance(rawAlianca) ? NO_ALLIANCE_LABEL : rawAlianca;
    const fortalezaNv = safeInt(
      row.fortaleza_nv !== undefined ? row.fortaleza_nv : (row.fortaleza_nivel !== undefined ? row.fortaleza_nivel : row.fortaleza),
      1,
      1,
      999
    );
    const poder = safeInt(row.poder !== undefined ? row.poder : row.power, 0, 0, 500000000);
    return { jogador, alianca, poder, fortaleza_nv: fortalezaNv };
  }

  function readStorage(key) {
    try { return localStorage.getItem(key) || ''; } catch (_) { return ''; }
  }

  function loadCache() {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return { rows: [], updatedAt: 0 };
      const p = JSON.parse(raw);
      if (!p || typeof p !== 'object') return { rows: [], updatedAt: 0 };
      return {
        rows: Array.isArray(p.rows) ? p.rows.map(normalizeRow).filter(Boolean) : [],
        updatedAt: safeInt(p.updatedAt, 0, 0)
      };
    } catch (_) {
      return { rows: [], updatedAt: 0 };
    }
  }

  function saveCache() {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({
        version: 1,
        rows: state.rows.slice(0, FETCH_LIMIT),
        updatedAt: state.updatedAt
      }));
    } catch (_) {}
  }

  const initialCache = loadCache();
  let state = {
    rows: initialCache.rows,
    updatedAt: initialCache.updatedAt,
    source: initialCache.rows.length ? 'cache' : 'none', // 'supabase' | 'cache' | 'unconfigured' | 'none'
    busy: false,
    lastSyncAt: 0,
    lastSyncMsg: ''
  };
  let activeTab = 'players'; // 'players' | 'alliances'
  let overlay = null;
  let card = null;
  let openBtn = null;
  let toastTimer = null;

  // ===== Leitura do Jogador Atual (Perfil da Aliança + HUD / Save do Jogo) =====
  function parseNumberFromHud(id) {
    try {
      const el = document.getElementById(id);
      if (!el || !el.textContent) return 0;
      const digits = String(el.textContent).replace(/\D+/g, '');
      if (!digits) return 0;
      return safeInt(Number(digits), 0, 0, 500000000);
    } catch (_) {
      return 0;
    }
  }

  function getPlayerSnapshot() {
    let jogador = 'Cavaleiro';
    let alianca = NO_ALLIANCE_LABEL;

    try {
      const rawAl = localStorage.getItem(ALLIANCE_KEY);
      if (rawAl) {
        const parsed = JSON.parse(rawAl);
        const prof = parsed && typeof parsed === 'object' ? (parsed.profile || parsed) : null;
        if (prof) {
          jogador = cleanText(prof.jogador, 24, 'Cavaleiro');
          const rawA = cleanText(prof.alianca, 24, NO_ALLIANCE_LABEL);
          alianca = isNoAlliance(rawA) ? NO_ALLIANCE_LABEL : rawA;
        }
      }
    } catch (_) {}

    let savePower = 0;
    let saveFortaleza = 1;
    try {
      const rawSave = localStorage.getItem(SAVE_KEY);
      if (rawSave) {
        const s = JSON.parse(rawSave);
        if (s && typeof s === 'object') {
          const levels = s.levels && typeof s.levels === 'object' ? s.levels : {};
          saveFortaleza = safeInt(levels.fortaleza, 1, 1, 999);
          let totalLevels = 0;
          Object.keys(levels).forEach((k) => { totalLevels += safeInt(levels[k], 0, 0); });
          const techs = s.techs && typeof s.techs === 'object' ? s.techs : {};
          const totalTechs = safeInt(techs.engineering, 0, 0) + safeInt(techs.economy, 0, 0) + safeInt(techs.tactics, 0, 0);
          const troops = s.troops && typeof s.troops === 'object' ? s.troops : {};
          const troopBase =
            safeInt(troops.infantry, 0, 0) * 14 +
            safeInt(troops.archers, 0, 0) * 22 +
            safeInt(troops.cavalry, 0, 0) * 36;
          const forgeMult = 1 + safeInt(levels.forja, 1, 0) * 0.05;
          const techMult = 1 + safeInt(techs.tactics, 0, 0) * 0.1;
          let ownedTerr = 0;
          let garrison = 0;
          if (s.territories && typeof s.territories === 'object') {
            Object.keys(s.territories).forEach((tid) => {
              const t = s.territories[tid];
              if (t && t.owner === 'player') ownedTerr += 1;
              garrison += safeInt(t && t.garrison, 0, 0);
            });
          }
          savePower = Math.round(
            totalLevels * 120 +
            totalTechs * 180 +
            safeInt(levels.quartel, 1, 0) * 150 +
            safeInt(levels.muralha, 1, 0) * 130 +
            ownedTerr * 260 +
            garrison * 18 +
            troopBase * forgeMult * techMult
          );
        }
      }
    } catch (_) {}

    let canonicalPower = 0;
    let canonicalFort = 0;
    if (window.TDS_GAME && typeof window.TDS_GAME.getKingdomPower === 'function') {
      try { canonicalPower = safeInt(window.TDS_GAME.getKingdomPower(), 0, 0, 500000000); } catch (_) {}
    }
    if (window.TDS_GAME && typeof window.TDS_GAME.getFortressLevel === 'function') {
      try { canonicalFort = safeInt(window.TDS_GAME.getFortressLevel(), 0, 1, 999); } catch (_) {}
    }

    const hudPower = parseNumberFromHud('hud-power');
    const hudFortaleza = parseNumberFromHud('hud-castle-lv');
    const poder = safeInt(canonicalPower || hudPower || savePower || 0, 0, 0, 500000000);
    const fortalezaNv = safeInt(canonicalFort || Math.max(hudFortaleza, saveFortaleza, 1), 1, 1, 999);

    return { jogador, alianca, poder, fortaleza_nv: fortalezaNv };
  }

  // ===== Supabase REST Config & Helpers =====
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
      return { ok: res.ok, status: res.status, data: json, raw: text };
    } catch (_) {
      return { ok: false, status: 0, data: null, raw: '' };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function upsertPlayer(cfg, snap) {
    const basePayload = {
      jogador: snap.jogador,
      alianca: snap.alianca,
      poder: snap.poder,
      fortaleza_nv: snap.fortaleza_nv
    };
    const withTs = Object.assign({}, basePayload, { atualizado_em: new Date().toISOString() });
    const headers = restHeaders(cfg, { Prefer: 'resolution=merge-duplicates,return=representation' });
    const upsertUrl = cfg.url + '/rest/v1/' + TABLE_NAME + '?on_conflict=jogador';

    let res = await fetchWithTimeout(upsertUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify(withTs)
    });

    // Fallback se a tabela não tiver coluna atualizado_em
    if (!res.ok && res.status === 400 && /atualizado_em|PGRST204|42703/i.test(res.raw)) {
      res = await fetchWithTimeout(upsertUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(basePayload)
      });
    }

    // Fallback se não houver constraint UNIQUE(jogador) configurada ainda
    if (!res.ok && res.status === 400 && /conflict|constraint|42P10/i.test(res.raw)) {
      const check = await fetchWithTimeout(
        cfg.url + '/rest/v1/' + TABLE_NAME + '?select=jogador&jogador=eq.' + encodeURIComponent(snap.jogador) + '&limit=1',
        { method: 'GET', headers: restHeaders(cfg) }
      );
      if (check.ok && Array.isArray(check.data) && check.data.length > 0) {
        res = await fetchWithTimeout(
          cfg.url + '/rest/v1/' + TABLE_NAME + '?jogador=eq.' + encodeURIComponent(snap.jogador),
          { method: 'PATCH', headers: restHeaders(cfg, { Prefer: 'return=representation' }), body: JSON.stringify(basePayload) }
        );
      } else {
        res = await fetchWithTimeout(
          cfg.url + '/rest/v1/' + TABLE_NAME,
          { method: 'POST', headers: restHeaders(cfg, { Prefer: 'return=representation' }), body: JSON.stringify(basePayload) }
        );
      }
    }

    return res.ok;
  }

  async function fetchTopRows(cfg) {
    const url = cfg.url + '/rest/v1/' + TABLE_NAME + '?select=*&order=poder.desc&limit=' + FETCH_LIMIT;
    const res = await fetchWithTimeout(url, { method: 'GET', headers: restHeaders(cfg) });
    if (!res.ok || !Array.isArray(res.data)) return null;
    const seen = new Set();
    const out = [];
    res.data.forEach((r) => {
      const norm = normalizeRow(r);
      if (!norm) return;
      const k = norm.jogador.toLowerCase();
      if (seen.has(k)) return;
      seen.add(k);
      out.push(norm);
    });
    out.sort((a, b) => b.poder - a.poder || b.fortaleza_nv - a.fortaleza_nv);
    return out;
  }

  function mergeLocalSnapshotIntoRows(rows, snap) {
    const copy = rows.slice();
    const key = snap.jogador.toLowerCase();
    const idx = copy.findIndex((r) => r.jogador.toLowerCase() === key);
    if (idx >= 0) copy[idx] = snap;
    else copy.push(snap);
    copy.sort((a, b) => b.poder - a.poder || b.fortaleza_nv - a.fortaleza_nv);
    return copy;
  }

  async function syncAndRefresh(manual) {
    if (state.busy) return false;
    const now = Date.now();
    if (manual && now - state.lastSyncAt < SYNC_COOLDOWN_MS) {
      showToast('Aguarde alguns segundos antes de atualizar novamente.', true);
      return false;
    }

    const cfg = getSupabaseConfig();
    const snap = getPlayerSnapshot();
    if (!cfg) {
      state.source = 'unconfigured';
      state.lastSyncMsg = 'Defina TDS_SUPABASE_URL e TDS_SUPABASE_ANON_KEY no index.html.';
      render();
      if (manual) showToast(state.lastSyncMsg, true);
      return false;
    }

    state.busy = true;
    state.lastSyncAt = now;
    render();

    try {
      const upserted = await upsertPlayer(cfg, snap);
      const rows = await fetchTopRows(cfg);

      if (rows) {
        state.rows = rows;
        state.updatedAt = Date.now();
        state.source = 'supabase';
        saveCache();
        state.lastSyncMsg = upserted
          ? 'Poder sincronizado: ' + formatNum(snap.poder)
          : 'Ranking carregado (verifique RLS de INSERT/UPDATE para salvar seu poder).';
        if (manual) showToast(upserted ? '🏆 Poder atualizado no Ranking Global!' : 'Ranking lido, mas não foi possível salvar seu poder.', !upserted);
        return upserted;
      }

      // Fallback para cache local quando offline ou erro de tabela
      state.rows = mergeLocalSnapshotIntoRows(state.rows, snap);
      state.source = state.rows.length ? 'cache' : 'none';
      state.lastSyncMsg = 'Sem conexão com ranking_global. Exibindo cache local.';
      if (manual) showToast('Não foi possível conectar ao Supabase agora.', true);
      return false;
    } catch (_) {
      state.source = state.rows.length ? 'cache' : 'none';
      state.lastSyncMsg = 'Falha de rede — exibindo cache local.';
      return false;
    } finally {
      state.busy = false;
      render();
    }
  }

  // ===== Agregação de Alianças =====
  function buildTopAlliances(rows) {
    const map = Object.create(null);
    rows.forEach((r) => {
      if (isNoAlliance(r.alianca)) return;
      const key = r.alianca.toLowerCase();
      if (!map[key]) {
        map[key] = {
          alianca: r.alianca,
          poderTotal: 0,
          membros: 0,
          lider: r.jogador,
          liderPoder: r.poder
        };
      }
      const grp = map[key];
      grp.poderTotal += r.poder;
      grp.membros += 1;
      if (r.poder > grp.liderPoder) {
        grp.liderPoder = r.poder;
        grp.lider = r.jogador;
      }
    });
    return Object.keys(map)
      .map((k) => map[k])
      .sort((a, b) => b.poderTotal - a.poderTotal || b.membros - a.membros || a.alianca.localeCompare(b.alianca));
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

  function rankMedal(pos) {
    if (pos === 1) return '🥇';
    if (pos === 2) return '🥈';
    if (pos === 3) return '🥉';
    return '#' + pos;
  }

  function showToast(msg, isErr) {
    let el = document.getElementById('ts-rg-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'ts-rg-toast';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.className = 'show' + (isErr ? ' err' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.className = ''; }, 2800);
  }

  // ===== Estilos Isolados =====
  function injectStyles() {
    if (document.getElementById('ts-rg-styles')) return;
    const css = document.createElement('style');
    css.id = 'ts-rg-styles';
    css.textContent = `
      #ts-rg-btn {
        position: fixed; right: 12px; bottom: 242px; z-index: 936;
        display: inline-flex; align-items: center; gap: 5px;
        padding: 7px 11px; border-radius: 999px;
        border: 1px solid #d9b24a;
        background: linear-gradient(135deg, #3b2d12 0%, #1c150c 100%);
        color: #f8e5a8; font: 700 12px/1 system-ui, -apple-system, sans-serif;
        box-shadow: 0 4px 14px rgba(0,0,0,0.52); cursor: pointer;
        user-select: none; white-space: nowrap;
      }
      #ts-rg-btn:active { transform: scale(0.96); }
      body.tdso-modal-open #ts-rg-btn { visibility: hidden !important; pointer-events: none !important; }
      @media (max-width: 380px) {
        #ts-rg-btn { padding: 6px 9px; font-size: 11px; right: 10px; bottom: 232px; }
      }

      #ts-rg-overlay {
        position: fixed; inset: 0; z-index: 1000007;
        background: rgba(5, 8, 16, 0.84); backdrop-filter: blur(4px);
        display: none; align-items: center; justify-content: center;
        padding: 10px; box-sizing: border-box;
      }
      .ts-rg-card {
        width: 100%; max-width: 430px; max-height: 86dvh;
        display: flex; flex-direction: column; overflow: hidden;
        background: linear-gradient(180deg, #161f33 0%, #0d1322 100%);
        color: #f6f7fb; border: 1.5px solid #d9b24a; border-radius: 16px;
        box-shadow: 0 18px 46px rgba(0,0,0,0.85);
        font: 13px/1.38 'Inter', system-ui, -apple-system, sans-serif;
      }
      .ts-rg-head {
        flex-shrink: 0; display: flex; justify-content: space-between; align-items: center;
        padding: 11px 13px 9px; background: #121a2b;
        border-bottom: 1px solid rgba(217,178,74,0.34);
      }
      .ts-rg-head h3 { margin: 0; font-family: 'Cinzel', Georgia, serif; font-size: 14.5px; color: #f8e5a8; }
      .ts-rg-close {
        width: 29px; height: 29px; border-radius: 8px;
        border: 1px solid rgba(217,178,74,0.42); background: #1d283f;
        color: #f8e5a8; font-size: 15px; cursor: pointer;
      }
      .ts-rg-top {
        flex-shrink: 0; padding: 9px 12px; background: #101726;
        border-bottom: 1px solid rgba(255,255,255,0.08);
        display: flex; flex-direction: column; gap: 7px;
      }
      .ts-rg-me {
        background: #131e33; border: 1px solid rgba(217,178,74,0.45);
        border-radius: 10px; padding: 8px 10px;
        display: flex; flex-direction: column; gap: 6px;
      }
      .ts-rg-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
      .ts-rg-tabs { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
      .ts-rg-tab {
        padding: 8px 6px; border-radius: 9px; border: 1px solid rgba(217,178,74,0.28);
        background: #172136; color: #a1adc2; font: 700 11.5px/1 system-ui, sans-serif; cursor: pointer;
      }
      .ts-rg-tab.active {
        background: linear-gradient(180deg, #e5be53 0%, #ab7f1c 100%);
        color: #141008; border-color: #fef08a;
      }
      .ts-rg-body {
        flex: 1 1 auto; min-height: 0; overflow-y: auto; -webkit-overflow-scrolling: touch;
        padding: 10px 12px; display: flex; flex-direction: column; gap: 7px;
      }
      .ts-rg-item {
        display: flex; align-items: center; gap: 9px;
        background: #131c2e; border: 1px solid rgba(217,178,74,0.22);
        border-radius: 10px; padding: 8px 10px;
      }
      .ts-rg-item.me {
        background: linear-gradient(90deg, rgba(217,178,74,0.2) 0%, #17243d 100%);
        border-color: #fef08a;
      }
      .ts-rg-pos {
        min-width: 30px; text-align: center; font: 800 14px/1 system-ui, sans-serif;
        color: #fde68a; flex-shrink: 0;
      }
      .ts-rg-info { flex: 1 1 auto; min-width: 0; }
      .ts-rg-name { font-weight: 700; color: #f8fafc; font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .ts-rg-meta { font-size: 10.5px; color: #a1adc2; margin-top: 2px; }
      .ts-rg-pwr {
        text-align: right; font: 800 13px/1.1 system-ui, sans-serif; color: #86efac;
        font-variant-numeric: tabular-nums; flex-shrink: 0;
      }
      .ts-rg-pwr small { display: block; font-size: 9.5px; color: #94a3b8; font-weight: 600; }
      .ts-rg-pill {
        display: inline-block; padding: 1px 6px; border-radius: 999px;
        font-size: 9.5px; font-weight: 700; background: #1c273d;
        color: #fde68a; border: 1px solid rgba(217,178,74,0.4); margin-left: 4px;
      }
      .ts-rg-status { font-size: 10.5px; color: #a1adc2; }
      .ts-rg-btn {
        min-height: 33px; padding: 7px 11px; border-radius: 8px;
        border: 1px solid #fef08a; cursor: pointer;
        background: linear-gradient(180deg, #e5be53 0%, #ab7f1c 100%);
        color: #141008; font: 800 11.5px/1 system-ui, sans-serif; white-space: nowrap;
      }
      .ts-rg-btn.full { width: 100%; }
      .ts-rg-btn:disabled { opacity: 0.55; cursor: default; }
      .ts-rg-empty { text-align: center; color: #a1adc2; font-size: 12px; padding: 16px 8px; }
      #ts-rg-toast {
        position: fixed; top: 18px; left: 50%; transform: translateX(-50%);
        z-index: 1000022; background: #172136; color: #f8e5a8;
        border: 1.5px solid #d9b24a; border-radius: 10px; padding: 9px 14px;
        font: 700 12px/1.3 system-ui, sans-serif; opacity: 0; pointer-events: none;
        transition: opacity 0.25s ease; max-width: 90vw; text-align: center;
        box-shadow: 0 8px 24px rgba(0,0,0,0.72);
      }
      #ts-rg-toast.show { opacity: 1; }
      #ts-rg-toast.err { background: #331919; color: #fecaca; border-color: #ef4444; }
    `;
    document.head.appendChild(css);
  }

  // ===== Renderização =====
  function sourceBadge() {
    if (state.busy) return '⏳ Sincronizando poder...';
    if (state.source === 'supabase') return '🟢 Supabase ao vivo';
    if (state.source === 'cache') return '🟡 Cache local (offline)';
    if (state.source === 'unconfigured') return '⚪ Defina TDS_SUPABASE_URL e TDS_SUPABASE_ANON_KEY';
    return '⚪ Aguardando primeira consulta';
  }

  function render() {
    if (!card || !overlay || overlay.style.display !== 'flex') return;
    const snap = getPlayerSnapshot();
    const myLower = snap.jogador.toLowerCase();
    const myClanLower = isNoAlliance(snap.alianca) ? '' : snap.alianca.toLowerCase();
    const topPlayers = state.rows.slice(0, TOP_PLAYERS_LIMIT);
    const myRankIdx = state.rows.findIndex((r) => r.jogador.toLowerCase() === myLower);
    const myRankLabel = myRankIdx >= 0 ? ('#' + (myRankIdx + 1)) : '—';
    const topAlliances = buildTopAlliances(state.rows);

    let listHtml = '';
    if (activeTab === 'players') {
      if (!topPlayers.length) {
        listHtml = '<div class="ts-rg-empty">Nenhum jogador registrado ainda.<br/>Toque em <strong>Atualizar meu Poder</strong> para entrar no placar!</div>';
      } else {
        listHtml = topPlayers.map((r, i) => {
          const isMe = r.jogador.toLowerCase() === myLower;
          const pos = i + 1;
          return (
            '<div class="ts-rg-item ' + (isMe ? 'me' : '') + '">' +
              '<div class="ts-rg-pos">' + rankMedal(pos) + '</div>' +
              '<div class="ts-rg-info">' +
                '<div class="ts-rg-name">' + esc(r.jogador) + (isMe ? '<span class="ts-rg-pill">Você</span>' : '') + '</div>' +
                '<div class="ts-rg-meta">🤝 ' + esc(r.alianca) + ' · 🏰 Fortaleza Nv. ' + r.fortaleza_nv + '</div>' +
              '</div>' +
              '<div class="ts-rg-pwr">' + formatNum(r.poder) + '<small>Poder</small></div>' +
            '</div>'
          );
        }).join('');
      }
    } else {
      if (!topAlliances.length) {
        listHtml = '<div class="ts-rg-empty">Nenhuma aliança formada ainda.<br/>Defina sua aliança no chat de <strong>Aliança</strong> e atualize seu poder!</div>';
      } else {
        listHtml = topAlliances.map((a, i) => {
          const isMyClan = !!myClanLower && a.alianca.toLowerCase() === myClanLower;
          const pos = i + 1;
          return (
            '<div class="ts-rg-item ' + (isMyClan ? 'me' : '') + '">' +
              '<div class="ts-rg-pos">' + rankMedal(pos) + '</div>' +
              '<div class="ts-rg-info">' +
                '<div class="ts-rg-name">⚔️ ' + esc(a.alianca) + (isMyClan ? '<span class="ts-rg-pill">Sua</span>' : '') + '</div>' +
                '<div class="ts-rg-meta">' + a.membros + (a.membros === 1 ? ' membro' : ' membros') + ' · Líder: ' + esc(a.lider) + '</div>' +
              '</div>' +
              '<div class="ts-rg-pwr">' + formatNum(a.poderTotal) + '<small>Total</small></div>' +
            '</div>'
          );
        }).join('');
      }
    }

    card.innerHTML =
      '<div class="ts-rg-head">' +
        '<h3>🏆 Ranking Global</h3>' +
        '<button type="button" class="ts-rg-close" id="ts-rg-close" aria-label="Fechar">✕</button>' +
      '</div>' +
      '<div class="ts-rg-top">' +
        '<div class="ts-rg-row"><span class="ts-rg-status">' + esc(sourceBadge()) + '</span><span class="ts-rg-status">Sua pos.: <strong style="color:#fde68a;">' + myRankLabel + '</strong></span></div>' +
        '<div class="ts-rg-me">' +
          '<div class="ts-rg-row">' +
            '<span style="font-weight:700;color:#f8e5a8;font-size:12.5px;">' + esc(snap.jogador) + ' <span style="color:#93c5fd;font-size:11px;">[' + esc(snap.alianca) + ']</span></span>' +
            '<span style="font-size:11px;color:#86efac;font-weight:700;">🏰 Nv. ' + snap.fortaleza_nv + ' · ⚡ ' + formatNum(snap.poder) + '</span>' +
          '</div>' +
          '<button type="button" class="ts-rg-btn full" id="ts-rg-sync"' + (state.busy ? ' disabled' : '') + '>' +
            (state.busy ? 'Atualizando...' : '↻ Atualizar meu Poder') +
          '</button>' +
        '</div>' +
        (state.lastSyncMsg ? '<div class="ts-rg-status">' + esc(state.lastSyncMsg) + '</div>' : '') +
        '<div class="ts-rg-tabs">' +
          '<button type="button" class="ts-rg-tab ' + (activeTab === 'players' ? 'active' : '') + '" data-rg-tab="players">Top Jogadores (' + topPlayers.length + ')</button>' +
          '<button type="button" class="ts-rg-tab ' + (activeTab === 'alliances' ? 'active' : '') + '" data-rg-tab="alliances">Top Alianças (' + topAlliances.length + ')</button>' +
        '</div>' +
      '</div>' +
      '<div class="ts-rg-body">' + listHtml + '</div>';

    const closeBtn = card.querySelector('#ts-rg-close');
    if (closeBtn) closeBtn.addEventListener('click', closeModal);

    const syncBtn = card.querySelector('#ts-rg-sync');
    if (syncBtn) syncBtn.addEventListener('click', () => { syncAndRefresh(true); });

    card.querySelectorAll('[data-rg-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTab = btn.getAttribute('data-rg-tab');
        render();
      });
    });
  }

  function openModal(tab) {
    if (tab === 'players' || tab === 'alliances') activeTab = tab;
    if (!overlay) return;
    overlay.style.display = 'flex';
    render();
    syncAndRefresh(false);
  }

  function closeModal() {
    if (!overlay) return;
    overlay.style.display = 'none';
  }

  function mount() {
    injectStyles();

    openBtn = document.createElement('button');
    openBtn.id = 'ts-rg-btn';
    openBtn.type = 'button';
    openBtn.setAttribute('aria-label', 'Abrir Ranking Global');
    openBtn.textContent = '🏆 Ranking';
    openBtn.addEventListener('click', () => openModal());
    document.body.appendChild(openBtn);

    overlay = document.createElement('div');
    overlay.id = 'ts-rg-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Ranking Global');
    card = document.createElement('div');
    card.className = 'ts-rg-card';
    overlay.appendChild(card);
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeModal();
    });
    document.body.appendChild(overlay);

    window.addEventListener('tds-power-updated', () => {
      if (overlay && overlay.style.display === 'flex') render();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && overlay && overlay.style.display === 'flex') closeModal();
    });
  }

  window.TDS_RANKING = {
    open: () => openModal('players'),
    openAlliances: () => openModal('alliances'),
    close: closeModal,
    refresh: () => syncAndRefresh(false),
    syncMyPower: () => syncAndRefresh(true),
    getPlayerSnapshot,
    getState: () => JSON.parse(JSON.stringify(state))
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
