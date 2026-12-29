/* Trono de Sangue — Expedições e Incursões sobre o Mapa Real da Aba Mundo (world-expeditions.js)
 * 100% isolado: não altera game.js, extras.js ou outros módulos.
 * - Remove qualquer caixa separada (#ts-we-root) no topo da aba Mundo
 * - Injeta overlay clicável diretamente sobre #world-frame (mapa ilustrado real)
 * - Origem das marchas: Castelo do Jogador (28%, 72%)
 * - 4 pontos de coleta cronometrada + 3 pontos de incursão (Bandidos, Forte, Dragão)
 * - Faixa fina "Marchas Ativas (X/2)" logo abaixo de #world-frame
 */
(function () {
  'use strict';

  if (window.TDS_WORLD_EXP && window.TDS_WORLD_EXP.__v2) return;

  const SAVE_KEY = 'trono_de_sangue_v2';
  const STORE_KEY = 'trono_mundo_exp_v2';
  const LEGACY_KEY = 'trono_mundo_exp_v1';
  const REOPEN_FLAG = 'ts_we_reopen_world';

  const STYLE_ID = 'ts-we-styles';
  const LAYER_ID = 'ts-we-map-layer';
  const STRIP_ID = 'ts-we-strip';
  const OVERLAY_ID = 'ts-we-overlay';
  const TOAST_ID = 'ts-we-toast';

  const MAX_MARCHES = 2;
  const MAX_PENDING = 5000000;
  const ORIGIN = { x: 28, y: 72 };
  const origSetItem = Storage.prototype.setItem;

  const RES_LABELS = {
    food:  { name: 'Comida',  icon: '🌾' },
    wood:  { name: 'Madeira', icon: '🪵' },
    stone: { name: 'Pedra',   icon: '🪨' },
    iron:  { name: 'Ferro',   icon: '⛓️' },
    gold:  { name: 'Ouro',    icon: '🪙' }
  };

  // Posições exatas sobre os locais reais da ilustração do mapa (assets/mapa-mundo-bg)
  const SPOTS = [
    {
      id: 'res_wood', kind: 'resource', icon: '🌲', short: 'Floresta',
      name: 'Floresta (Madeira)', res: 'wood', level: 1, baseStock: 180,
      durationSec: 35, x: 16, y: 34
    },
    {
      id: 'res_food', kind: 'resource', icon: '🌾', short: 'Campo',
      name: 'Campo (Comida)', res: 'food', level: 1, baseStock: 210,
      durationSec: 30, x: 26, y: 22
    },
    {
      id: 'res_stone', kind: 'resource', icon: '🪨', short: 'Montanha',
      name: 'Montanha (Pedra)', res: 'stone', level: 2, baseStock: 240,
      durationSec: 50, x: 44, y: 14
    },
    {
      id: 'res_iron', kind: 'resource', icon: '⛏️', short: 'Mina',
      name: 'Mina (Ferro)', res: 'iron', level: 3, baseStock: 220,
      durationSec: 70, x: 56, y: 48
    },
    {
      id: 'mob_west', kind: 'monster', icon: '⚔️', short: 'Bandidos',
      name: 'Acampamento Oeste (Bandidos)', level: 2, power: 210,
      gold: 85, bonusRes: 'wood', bonusAmt: 110, respawnSec: 15, x: 40, y: 44
    },
    {
      id: 'mob_east', kind: 'monster', icon: '🛡️', short: 'Forte',
      name: 'Forte Leste (Renegados)', level: 4, power: 560,
      gold: 210, bonusRes: 'iron', bonusAmt: 160, respawnSec: 20, x: 78, y: 50
    },
    {
      id: 'mob_dragon', kind: 'monster', icon: '🐉', short: 'Dragão',
      name: 'Incursão Dragão (Chefe)', level: 6, power: 980,
      gold: 480, bonusRes: 'stone', bonusAmt: 220, respawnSec: 25, isBoss: true, x: 76, y: 28
    }
  ];

  let state = null;
  let layerEl = null;
  let stripEl = null;
  let overlayEl = null;
  let toastEl = null;
  let toastTimer = null;
  let tickTimer = null;
  let tabObserver = null;
  let activeSpotId = null;
  let selectedGuards = 1;
  let nextSeq = 1;

  function safeInt(v, fallback, minVal, maxVal) {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    let out = Math.floor(n);
    if (minVal !== undefined && out < minVal) out = minVal;
    if (maxVal !== undefined && out > maxVal) out = maxVal;
    return out;
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatNum(n) {
    return safeInt(n, 0, 0).toLocaleString('pt-BR');
  }

  function formatDuration(sec) {
    const s = Math.max(0, Math.ceil(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
  }

  function findByDataAttr(parent, attrName, value) {
    if (!parent || typeof parent.querySelectorAll !== 'function') return null;
    const list = parent.querySelectorAll('[' + attrName + ']');
    for (let i = 0; i < list.length; i++) {
      if (list[i].getAttribute(attrName) === value) return list[i];
    }
    return null;
  }

  function getLiveOpsMult(tipo) {
    try {
      if (window.TDS_LIVEOPS && typeof window.TDS_LIVEOPS.getMultiplier === 'function') {
        const m = Number(window.TDS_LIVEOPS.getMultiplier(tipo));
        if (Number.isFinite(m) && m >= 1 && m <= 10) return m;
      }
    } catch (_) {}
    return 1;
  }

  function readGameSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return (parsed && typeof parsed === 'object') ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function getSpotById(id) {
    for (let i = 0; i < SPOTS.length; i++) {
      if (SPOTS[i].id === id) return SPOTS[i];
    }
    return null;
  }

  function getTotalTroops() {
    const save = readGameSave();
    if (save && save.troops && typeof save.troops === 'object') {
      return safeInt(save.troops.infantry, 0, 0) +
        safeInt(save.troops.archers, 0, 0) +
        safeInt(save.troops.cavalry, 0, 0);
    }
    const dom = document.getElementById('world-troops');
    if (dom) {
      const parsed = safeInt((dom.textContent || '').replace(/[^\d]/g, ''), 0, 0);
      if (parsed > 0) return parsed;
    }
    return 15;
  }

  function getBusyGuards() {
    let used = 0;
    for (let i = 0; i < state.marches.length; i++) {
      if (state.marches[i].type === 'gather') {
        used += safeInt(state.marches[i].guards, 0, 0);
      }
    }
    return used;
  }

  function getAvailableGuards() {
    return Math.max(0, getTotalTroops() - getBusyGuards());
  }

  function getPlayerAttackPower() {
    const dom = document.getElementById('world-atk');
    let base = dom ? safeInt((dom.textContent || '').replace(/[^\d]/g, ''), 0, 0) : 0;
    if (base <= 0) {
      const save = readGameSave();
      if (save && save.troops) {
        const raw = safeInt(save.troops.infantry, 0, 0) * 14 +
          safeInt(save.troops.archers, 0, 0) * 22 +
          safeInt(save.troops.cavalry, 0, 0) * 36;
        const forgeLv = save.levels ? safeInt(save.levels.forja, 1, 1) : 1;
        const tactLv = save.techs ? safeInt(save.techs.tactics, 0, 0) : 0;
        base = Math.round(raw * (1 + forgeLv * 0.05) * (1 + tactLv * 0.1));
      } else {
        base = 260;
      }
    }
    return Math.max(0, Math.round(base * getLiveOpsMult('ataque_bonus')));
  }

  function getSpotStock(spot) {
    if (!spot || spot.kind !== 'resource') return 0;
    const saved = state.spotStocks && state.spotStocks[spot.id];
    return (typeof saved === 'number' && Number.isFinite(saved) && saved >= 0) ? saved : spot.baseStock;
  }

  function getSpotRespawnAt(spotId) {
    const t = state.respawns && state.respawns[spotId];
    return (typeof t === 'number' && Number.isFinite(t)) ? t : 0;
  }

  function computeGatherYield(spot, guards) {
    const stock = getSpotStock(spot);
    const total = Math.max(1, getTotalTroops());
    const carryPerGuard = Math.max(12, Math.round(spot.baseStock / Math.max(6, Math.min(total, 16))));
    const raw = Math.min(stock, Math.max(20, guards * carryPerGuard));
    return Math.round(raw * getLiveOpsMult('saque_dobro'));
  }

  function raidDurationMs(x, y) {
    const dist = Math.hypot(x - ORIGIN.x, y - ORIGIN.y);
    // 3.0s a 4.8s conforme a distância até (28%, 72%)
    return Math.max(3000, Math.min(4800, Math.round(2800 + dist * 28)));
  }

  function sanitizePendingLoot(obj) {
    const src = (obj && typeof obj === 'object') ? obj : {};
    return {
      food: safeInt(src.food, 0, 0, MAX_PENDING),
      wood: safeInt(src.wood, 0, 0, MAX_PENDING),
      stone: safeInt(src.stone, 0, 0, MAX_PENDING),
      iron: safeInt(src.iron, 0, 0, MAX_PENDING),
      gold: safeInt(src.gold, 0, 0, MAX_PENDING)
    };
  }

  function defaultState() {
    return {
      version: 2,
      marches: [],
      spotStocks: {},
      respawns: {},
      pendingLoot: { food: 0, wood: 0, stone: 0, iron: 0, gold: 0 },
      stats: { gathers: 0, raidsWon: 0 }
    };
  }

  function loadState() {
    const base = defaultState();
    let loaded = null;
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) loaded = JSON.parse(raw);
    } catch (_) {}

    if (loaded && typeof loaded === 'object') {
      base.pendingLoot = sanitizePendingLoot(loaded.pendingLoot);
      base.stats = {
        gathers: safeInt(loaded.stats && loaded.stats.gathers, 0, 0),
        raidsWon: safeInt(loaded.stats && loaded.stats.raidsWon, 0, 0)
      };
      base.spotStocks = (loaded.spotStocks && typeof loaded.spotStocks === 'object') ? loaded.spotStocks : {};
      base.respawns = (loaded.respawns && typeof loaded.respawns === 'object') ? loaded.respawns : {};
      base.marches = Array.isArray(loaded.marches)
        ? loaded.marches.filter((m) =>
            m && typeof m === 'object' && m.id && getSpotById(m.spotId) &&
            (m.type === 'gather' || m.type === 'raid') &&
            Number.isFinite(Number(m.endsAt))
          )
        : [];
    } else {
      // Migra eventual saque pendente da versão anterior (v1)
      try {
        const legacyRaw = localStorage.getItem(LEGACY_KEY);
        if (legacyRaw) {
          const legacy = JSON.parse(legacyRaw);
          if (legacy && legacy.pendingLoot) {
            base.pendingLoot = sanitizePendingLoot(legacy.pendingLoot);
          }
        }
      } catch (_) {}
    }

    state = base;
    saveState();
  }

  function saveState() {
    try {
      origSetItem.call(localStorage, STORE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function totalPendingLoot() {
    const p = state.pendingLoot;
    return p.food + p.wood + p.stone + p.iron + p.gold;
  }

  function formatLootSummary(obj) {
    const parts = [];
    ['gold', 'food', 'wood', 'stone', 'iron'].forEach((k) => {
      const v = safeInt(obj[k], 0, 0);
      if (v > 0) parts.push(RES_LABELS[k].icon + '+' + formatNum(v));
    });
    return parts.join(' ');
  }

  function addPendingLoot(res, amount) {
    if (!RES_LABELS[res]) return;
    const amt = safeInt(amount, 0, 0, MAX_PENDING);
    if (amt <= 0) return;
    state.pendingLoot[res] = Math.min(MAX_PENDING, safeInt(state.pendingLoot[res], 0, 0) + amt);
  }

  function commitPendingLootToKingdom() {
    const p = state.pendingLoot;
    if (totalPendingLoot() <= 0) return { ok: false, reason: 'empty' };
    const save = readGameSave();
    if (!save || !save.resources || typeof save.resources !== 'object') {
      return { ok: false, reason: 'no_save' };
    }
    try {
      ['food', 'wood', 'stone', 'iron', 'gold'].forEach((k) => {
        const add = safeInt(p[k], 0, 0);
        if (add > 0) {
          save.resources[k] = Math.max(0, safeInt(save.resources[k], 0, 0) + add);
        }
      });
      if (save.stats && typeof save.stats === 'object') {
        save.stats.collects = safeInt(save.stats.collects, 0, 0) + 1;
      }
      origSetItem.call(localStorage, SAVE_KEY, JSON.stringify(save));
      state.pendingLoot = { food: 0, wood: 0, stone: 0, iron: 0, gold: 0 };
      saveState();

      try { sessionStorage.setItem(REOPEN_FLAG, '1'); } catch (_) {}

      // Escudo temporário contra o autosave de 1s do game.js até recarregar
      Storage.prototype.setItem = function (k, v) {
        if (this === localStorage && k === SAVE_KEY) return;
        return origSetItem.call(this, k, v);
      };
      setTimeout(() => { location.reload(); }, 650);
      return { ok: true };
    } catch (_) {
      return { ok: false, reason: 'error' };
    }
  }

  function showToast(msg, tone) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.id = TOAST_ID;
      toastEl.setAttribute('role', 'status');
      toastEl.setAttribute('aria-live', 'polite');
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = String(msg || '');
    toastEl.className = 'show' + (tone === 'err' ? ' err' : (tone === 'win' ? ' win' : ''));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      if (toastEl) toastEl.className = '';
    }, 2800);
  }

  function removeLegacyPanel() {
    const oldRoot = document.getElementById('ts-we-root');
    if (oldRoot && oldRoot.parentNode) oldRoot.parentNode.removeChild(oldRoot);
  }

  function injectStyles() {
    const existing = document.getElementById(STYLE_ID);
    if (existing) existing.parentNode.removeChild(existing);
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = [
      /* Overlay posicionado exatamente sobre #world-frame */
      '#' + LAYER_ID + ' {',
      '  position: absolute; inset: 0; z-index: 18;',
      '  pointer-events: none; border-radius: inherit; overflow: hidden;',
      '}',
      '.ts-we-svg {',
      '  position: absolute; inset: 0; width: 100%; height: 100%;',
      '  pointer-events: none; z-index: 1;',
      '}',
      '.ts-we-line {',
      '  stroke: #4ade80; stroke-width: 1.5; stroke-dasharray: 2.6 2.2;',
      '  stroke-linecap: round; fill: none;',
      '  animation: tsWeDash 0.7s linear infinite;',
      '}',
      '.ts-we-line.raid { stroke: #f87171; stroke-width: 1.7; }',
      '@keyframes tsWeDash { from { stroke-dashoffset: 9.6; } to { stroke-dashoffset: 0; } }',

      /* Marcador discreto do Castelo de origem (28%, 72%) sem tampar a arte */
      '.ts-we-origin {',
      '  position: absolute; left: 28%; top: 72%; transform: translate(-50%, -50%);',
      '  width: 24px; height: 24px; border-radius: 50%; pointer-events: none; z-index: 2;',
      '  border: 1.5px solid rgba(254, 240, 138, 0.78);',
      '  background: radial-gradient(circle, rgba(250, 204, 21, 0.35) 0%, rgba(250, 204, 21, 0) 70%);',
      '  box-shadow: 0 0 10px rgba(250, 204, 21, 0.45);',
      '}',

      /* Pins compactos clicáveis */
      '.ts-we-pin {',
      '  position: absolute; z-index: 4; transform: translate(-50%, -50%);',
      '  pointer-events: auto; cursor: pointer;',
      '  display: inline-flex; flex-direction: column; align-items: center; gap: 2px;',
      '  background: transparent; border: none; padding: 2px;',
      '  -webkit-tap-highlight-color: transparent;',
      '  transition: transform 0.12s ease;',
      '}',
      '.ts-we-pin:active { transform: translate(-50%, -50%) scale(0.92); }',
      '.ts-we-pill {',
      '  display: inline-flex; align-items: center; gap: 3px;',
      '  padding: 3px 6px; border-radius: 999px; white-space: nowrap;',
      '  font: 700 9.5px/1 "Inter", system-ui, -apple-system, sans-serif;',
      '  color: #f8fafc; font-variant-numeric: tabular-nums;',
      '  background: linear-gradient(180deg, rgba(16, 24, 40, 0.92) 0%, rgba(8, 12, 22, 0.94) 100%);',
      '  border: 1.2px solid rgba(217, 178, 74, 0.88);',
      '  box-shadow: 0 3px 10px rgba(0, 0, 0, 0.72), inset 0 1px 0 rgba(255, 255, 255, 0.14);',
      '}',
      '.ts-we-pin.monster .ts-we-pill {',
      '  background: linear-gradient(180deg, rgba(58, 18, 24, 0.92) 0%, rgba(24, 10, 14, 0.95) 100%);',
      '  border-color: rgba(248, 113, 113, 0.92);',
      '  color: #fee2e2;',
      '}',
      '.ts-we-pin.boss .ts-we-pill {',
      '  border-color: #ef4444;',
      '  box-shadow: 0 0 10px rgba(239, 68, 68, 0.6), 0 3px 10px rgba(0, 0, 0, 0.78);',
      '}',
      '.ts-we-pin.busy .ts-we-pill {',
      '  border-color: #fde047; color: #fef08a;',
      '  box-shadow: 0 0 10px rgba(250, 204, 21, 0.55), 0 3px 10px rgba(0, 0, 0, 0.75);',
      '}',
      '.ts-we-pin.ready .ts-we-pill {',
      '  background: linear-gradient(180deg, #16a34a 0%, #14532d 100%);',
      '  border-color: #86efac; color: #fff;',
      '  box-shadow: 0 0 12px rgba(74, 222, 128, 0.75), 0 3px 10px rgba(0, 0, 0, 0.7);',
      '  animation: tsWeReadyPulse 1s ease-in-out infinite alternate;',
      '}',
      '.ts-we-pin.cooldown {',
      '  opacity: 0.58;',
      '}',
      '@keyframes tsWeReadyPulse {',
      '  from { transform: scale(1); }',
      '  to { transform: scale(1.07); }',
      '}',
      '.ts-we-ico { font-size: 11px; line-height: 1; }',
      '.ts-we-lv {',
      '  font: 800 8px/1 system-ui, sans-serif; color: #fde68a;',
      '  background: rgba(217, 178, 74, 0.2); border: 1px solid rgba(254, 240, 138, 0.35);',
      '  border-radius: 999px; padding: 1px 3px;',
      '}',
      '.ts-we-pin.monster .ts-we-lv { color: #fecaca; background: rgba(239, 68, 68, 0.25); border-color: rgba(252, 165, 165, 0.4); }',
      '.ts-we-pbar {',
      '  width: 44px; height: 3px; border-radius: 999px; overflow: hidden;',
      '  background: rgba(8, 12, 22, 0.92); border: 1px solid rgba(255, 255, 255, 0.2);',
      '}',
      '.ts-we-pfill { height: 100%; background: #4ade80; transition: width 0.35s linear; }',
      '.ts-we-pfill.raid { background: #f87171; }',

      /* Tropa animada marchando sobre o mapa */
      '.ts-we-mover {',
      '  position: absolute; z-index: 6; transform: translate(-50%, -50%);',
      '  width: 22px; height: 22px; border-radius: 999px; pointer-events: none;',
      '  display: grid; place-items: center; font-size: 11px;',
      '  background: rgba(20, 83, 45, 0.96); border: 1.5px solid #86efac;',
      '  box-shadow: 0 0 9px rgba(74, 222, 128, 0.78);',
      '}',
      '.ts-we-mover.raid {',
      '  background: rgba(127, 29, 29, 0.96); border-color: #fca5a5;',
      '  box-shadow: 0 0 9px rgba(248, 113, 113, 0.85);',
      '}',
      '.ts-we-fx-burst {',
      '  position: absolute; z-index: 8; pointer-events: none;',
      '  transform: translate(-50%, -50%); font-size: 24px;',
      '  animation: tsWeClash 0.75s cubic-bezier(0.16, 1, 0.3, 1) forwards;',
      '}',
      '@keyframes tsWeClash {',
      '  0%   { opacity: 0; transform: translate(-50%, -50%) scale(0.45) rotate(-18deg); }',
      '  25%  { opacity: 1; transform: translate(-50%, -50%) scale(1.25) rotate(8deg); }',
      '  100% { opacity: 0; transform: translate(-50%, -84%) scale(0.92) rotate(0deg); }',
      '}',
      '.ts-we-spark {',
      '  position: absolute; z-index: 8; width: 9px; height: 3px; border-radius: 999px;',
      '  pointer-events: none; margin: -1.5px 0 0 -4.5px;',
      '}',
      '#world-frame.ts-we-shake { animation: tsWeMapShake 0.22s ease-out; }',
      '@keyframes tsWeMapShake {',
      '  0%, 100% { transform: translate3d(0, 0, 0); }',
      '  20% { transform: translate3d(-4px, 2px, 0); }',
      '  45% { transform: translate3d(4px, -2px, 0); }',
      '  72% { transform: translate3d(-2px, 1px, 0); }',
      '}',

      /* Faixa fina logo abaixo de #world-frame */
      '#' + STRIP_ID + ' {',
      '  margin-top: 8px; padding: 6px 10px; border-radius: 10px;',
      '  background: linear-gradient(180deg, rgba(20, 29, 46, 0.96) 0%, rgba(12, 18, 30, 0.98) 100%);',
      '  border: 1px solid rgba(217, 178, 74, 0.42);',
      '  font: 600 11px/1.25 "Inter", system-ui, -apple-system, sans-serif;',
      '  color: #f8e5a8; display: flex; flex-direction: column; gap: 5px;',
      '}',
      '.ts-we-strip-head {',
      '  display: flex; align-items: center; justify-content: space-between; gap: 6px;',
      '  flex-wrap: wrap;',
      '}',
      '.ts-we-strip-meta { font-size: 10.5px; color: #cbd5e1; font-weight: 500; }',
      '.ts-we-strip-list { display: flex; flex-direction: column; gap: 4px; }',
      '.ts-we-strip-row {',
      '  display: flex; align-items: center; gap: 6px; font-size: 10.5px; color: #f1f5f9;',
      '  background: rgba(8, 12, 22, 0.65); border: 1px solid rgba(255, 255, 255, 0.08);',
      '  border-radius: 7px; padding: 4px 7px;',
      '}',
      '.ts-we-strip-name { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 120px; }',
      '.ts-we-strip-track { flex: 1; height: 4px; border-radius: 999px; background: #0a0f19; overflow: hidden; min-width: 40px; }',
      '.ts-we-strip-fill { height: 100%; background: linear-gradient(90deg, #16a34a, #86efac); transition: width 0.35s linear; }',
      '.ts-we-strip-fill.raid { background: linear-gradient(90deg, #b91c1c, #fca5a5); }',
      '.ts-we-strip-timer { font-variant-numeric: tabular-nums; color: #fde68a; font-weight: 700; min-width: 34px; text-align: right; }',

      /* Botões e Modal Compacto */
      '.ts-we-btn {',
      '  background: linear-gradient(180deg, #e5be53 0%, #ab7f1c 100%);',
      '  color: #141008; border: 1px solid #fef08a; border-radius: 8px;',
      '  padding: 6px 10px; font: 800 11px/1 system-ui, sans-serif;',
      '  cursor: pointer; white-space: nowrap;',
      '}',
      '.ts-we-btn.alt {',
      '  background: linear-gradient(180deg, #24324d 0%, #162033 100%);',
      '  color: #f8e5a8; border-color: rgba(217, 178, 74, 0.5);',
      '}',
      '.ts-we-btn.green {',
      '  background: linear-gradient(180deg, #22c55e 0%, #15803d 100%);',
      '  color: #fff; border-color: #86efac;',
      '}',
      '.ts-we-btn.red {',
      '  background: linear-gradient(180deg, #ef4444 0%, #991b1b 100%);',
      '  color: #fff; border-color: #fca5a5;',
      '}',
      '.ts-we-btn.xs { padding: 3px 7px; font-size: 9.5px; border-radius: 6px; }',
      '.ts-we-btn.full { width: 100%; padding: 9px 12px; font-size: 12px; }',
      '.ts-we-btn:disabled { opacity: 0.48; cursor: not-allowed; }',

      '#' + OVERLAY_ID + ' {',
      '  position: fixed; inset: 0; z-index: 1000004;',
      '  background: rgba(4, 8, 16, 0.8); backdrop-filter: blur(4px);',
      '  display: none; align-items: center; justify-content: center;',
      '  padding: 12px; box-sizing: border-box;',
      '  animation: tsWeFadeIn 0.18s ease-out;',
      '}',
      '.ts-we-card {',
      '  width: 100%; max-width: 360px; max-height: 84dvh; overflow-y: auto;',
      '  background: linear-gradient(180deg, #172136 0%, #0d1423 100%);',
      '  border: 1.5px solid #d9b24a; border-radius: 15px;',
      '  padding: 13px; color: #f6f7fb; box-shadow: 0 18px 46px rgba(0, 0, 0, 0.85);',
      '  display: flex; flex-direction: column; gap: 9px;',
      '  animation: tsWePop 0.2s cubic-bezier(0.16, 1, 0.3, 1);',
      '}',
      '.ts-we-card.monster { border-color: #f87171; }',
      '@keyframes tsWeFadeIn { from { opacity: 0; } to { opacity: 1; } }',
      '@keyframes tsWePop { from { opacity: 0; transform: translate3d(0, 10px, 0) scale(0.95); } to { opacity: 1; transform: translate3d(0, 0, 0) scale(1); } }',
      '.ts-we-mhead {',
      '  display: flex; justify-content: space-between; align-items: center; gap: 8px;',
      '  border-bottom: 1px solid rgba(217, 178, 74, 0.25); padding-bottom: 7px;',
      '}',
      '.ts-we-mtitle {',
      '  font-family: "Cinzel", Georgia, serif; font-size: 14px; font-weight: 700;',
      '  color: #f8e5a8; display: flex; align-items: center; gap: 5px;',
      '}',
      '.ts-we-close {',
      '  width: 28px; height: 28px; border-radius: 7px; cursor: pointer;',
      '  background: #202c44; color: #fde68a; border: 1px solid rgba(217, 178, 74, 0.45);',
      '  font-size: 13px; font-weight: 700;',
      '}',
      '.ts-we-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px; }',
      '.ts-we-stat {',
      '  background: rgba(10, 15, 26, 0.72); border: 1px solid rgba(255, 255, 255, 0.08);',
      '  border-radius: 8px; padding: 6px 8px; font-size: 10.5px; color: #94a3b8;',
      '}',
      '.ts-we-stat strong { display: block; color: #fef08a; font-size: 12.5px; margin-top: 2px; }',
      '.ts-we-slider {',
      '  background: rgba(10, 15, 26, 0.65); border: 1px solid rgba(217, 178, 74, 0.25);',
      '  border-radius: 9px; padding: 8px 9px; display: flex; flex-direction: column; gap: 7px;',
      '}',
      '.ts-we-range { width: 100%; accent-color: #d9b24a; }',
      '.ts-we-pcts { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px; }',
      '.ts-we-odds { display: inline-block; padding: 2px 7px; border-radius: 999px; font-size: 10.5px; font-weight: 700; }',
      '.ts-we-odds.high { background: rgba(22, 163, 74, 0.25); color: #86efac; border: 1px solid #4ade80; }',
      '.ts-we-odds.mid  { background: rgba(217, 178, 74, 0.22); color: #fde68a; border: 1px solid #facc15; }',
      '.ts-we-odds.low  { background: rgba(220, 38, 38, 0.25); color: #fca5a5; border: 1px solid #f87171; }',

      '#' + TOAST_ID + ' {',
      '  position: fixed; top: 18px; left: 50%; transform: translateX(-50%);',
      '  z-index: 1000012; padding: 8px 13px; border-radius: 10px;',
      '  background: #141c2e; color: #f8e5a8; border: 1.5px solid #d9b24a;',
      '  font: 700 11.5px/1.3 system-ui, sans-serif; opacity: 0; pointer-events: none;',
      '  transition: opacity 0.22s ease; max-width: 90vw; text-align: center;',
      '  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.72);',
      '}',
      '#' + TOAST_ID + '.show { opacity: 1; }',
      '#' + TOAST_ID + '.err { border-color: #ef4444; color: #fecaca; }',
      '#' + TOAST_ID + '.win { border-color: #4ade80; color: #bbf7d0; }',
      '@media (max-width: 375px) {',
      '  .ts-we-pill { padding: 2px 5px; font-size: 9px; gap: 2px; }',
      '  .ts-we-pbar { width: 38px; }',
      '}'
    ].join('\n');
    (document.head || document.documentElement).appendChild(style);
  }

  function ensureFrameAndElements() {
    removeLegacyPanel();
    const frame = document.getElementById('world-frame') || document.querySelector('.world-frame');
    if (!frame) return null;

    if (frame.style && (!frame.style.position || frame.style.position === 'static')) {
      frame.style.position = 'relative';
    }

    if (!layerEl || !layerEl.isConnected || layerEl.parentNode !== frame) {
      let existing = document.getElementById(LAYER_ID);
      if (!existing) {
        existing = document.createElement('div');
        existing.id = LAYER_ID;
        frame.appendChild(existing);
      }
      layerEl = existing;
    }

    if (!stripEl || !stripEl.isConnected) {
      let existingStrip = document.getElementById(STRIP_ID);
      if (!existingStrip) {
        existingStrip = document.createElement('div');
        existingStrip.id = STRIP_ID;
        if (frame.parentNode) {
          if (frame.nextSibling) frame.parentNode.insertBefore(existingStrip, frame.nextSibling);
          else frame.parentNode.appendChild(existingStrip);
        }
      }
      stripEl = existingStrip;
    }

    return frame;
  }

  function findMarchForSpot(spotId) {
    for (let i = 0; i < state.marches.length; i++) {
      if (state.marches[i].spotId === spotId) return state.marches[i];
    }
    return null;
  }

  function spawnMapCombatFx(xPct, yPct, iconChar, labelText) {
    const frame = document.getElementById('world-frame') || document.querySelector('.world-frame');
    if (!frame || !layerEl) return;

    frame.classList.remove('ts-we-shake');
    if (typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(() => frame.classList.add('ts-we-shake'));
    } else {
      frame.classList.add('ts-we-shake');
    }
    setTimeout(() => frame.classList.remove('ts-we-shake'), 240);

    const clash = document.createElement('div');
    clash.className = 'ts-we-fx-burst';
    clash.style.left = xPct + '%';
    clash.style.top = yPct + '%';
    clash.textContent = iconChar || '⚔️';
    layerEl.appendChild(clash);
    setTimeout(() => { if (clash.parentNode) clash.parentNode.removeChild(clash); }, 780);

    const colors = ['#fef08a', '#fb923c', '#f87171', '#ffffff'];
    for (let i = 0; i < 8; i++) {
      const sp = document.createElement('span');
      sp.className = 'ts-we-spark';
      sp.style.left = xPct + '%';
      sp.style.top = yPct + '%';
      sp.style.background = colors[i % colors.length];
      layerEl.appendChild(sp);

      const angle = (Math.PI * 2 * i) / 8;
      const dist = 24 + Math.random() * 24;
      const deg = (angle * 180) / Math.PI;
      if (typeof sp.animate === 'function') {
        try {
          sp.animate(
            [
              { transform: 'translate3d(0,0,0) rotate(' + deg.toFixed(1) + 'deg) scaleX(0.6)', opacity: 1 },
              { transform: 'translate3d(' + (Math.cos(angle) * dist).toFixed(1) + 'px,' + (Math.sin(angle) * dist).toFixed(1) + 'px,0) rotate(' + deg.toFixed(1) + 'deg) scaleX(0.2)', opacity: 0 }
            ],
            { duration: 420, easing: 'ease-out', fill: 'forwards' }
          );
        } catch (_) {}
      }
      setTimeout(() => { if (sp.parentNode) sp.parentNode.removeChild(sp); }, 480);
    }

    if (window.TDS_JUICE && typeof window.TDS_JUICE.triggerImpact === 'function' && typeof frame.getBoundingClientRect === 'function') {
      const r = frame.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        window.TDS_JUICE.triggerImpact(r.left + (r.width * xPct) / 100, r.top + (r.height * yPct) / 100, labelText || '⚔️ Impacto!', colors);
      }
    }
  }

  function processRaidsAndRespawns() {
    const now = Date.now();
    let changed = false;

    const keepMarches = [];
    for (let i = 0; i < state.marches.length; i++) {
      const m = state.marches[i];
      if (m.type === 'raid' && now >= m.endsAt) {
        changed = true;
        const spot = getSpotById(m.spotId);
        const x = spot ? spot.x : m.toX;
        const y = spot ? spot.y : m.toY;
        const ratio = m.playerPower / Math.max(1, m.enemyPower);
        const won = ratio >= 0.85 || (ratio >= 0.6 && Math.random() < ratio * 0.85);

        if (won) {
          addPendingLoot('gold', m.gold);
          addPendingLoot(m.bonusRes, m.bonusAmt);
          state.stats.raidsWon = safeInt(state.stats.raidsWon, 0, 0) + 1;
          const lootStr = formatLootSummary({ gold: m.gold, [m.bonusRes]: m.bonusAmt });
          showToast('Vitória vs ' + (spot ? spot.short : 'alvo') + '! ' + lootStr, 'win');
          spawnMapCombatFx(x, y, '⚔️', '🏆 Vitória!');
          if (spot) {
            state.respawns[spot.id] = now + spot.respawnSec * 1000;
          }
        } else {
          showToast('Derrota contra ' + (spot ? spot.short : 'alvo') + '. Recrute mais tropas!', 'err');
          spawnMapCombatFx(x, y, '🛡️', '🛡️ Recuada');
        }
      } else {
        keepMarches.push(m);
      }
    }
    state.marches = keepMarches;

    // Limpa cooldowns encerrados e repõe estoques de nós esgotados
    Object.keys(state.respawns).forEach((spotId) => {
      if (now >= state.respawns[spotId]) {
        changed = true;
        delete state.respawns[spotId];
        const spot = getSpotById(spotId);
        if (spot && spot.kind === 'resource') {
          state.spotStocks[spotId] = spot.baseStock;
        }
      }
    });

    if (changed) {
      saveState();
      render();
    }
  }

  function startGather(spotId, guards) {
    const spot = getSpotById(spotId);
    if (!spot || spot.kind !== 'resource') return;
    if (getSpotRespawnAt(spot.id) > Date.now()) {
      showToast('Este local está se regenerando.', 'err');
      return;
    }
    if (state.marches.length >= MAX_MARCHES) {
      showToast('Limite de ' + MAX_MARCHES + ' marchas simultâneas atingido!', 'err');
      return;
    }
    if (findMarchForSpot(spot.id)) {
      showToast('Já há guardas marchando para este local.', 'err');
      return;
    }
    const avail = getAvailableGuards();
    if (avail <= 0) {
      showToast('Sem guardas livres! Aguarde o retorno ou recrute no Quartel.', 'err');
      return;
    }

    const count = Math.max(1, Math.min(avail, safeInt(guards, avail, 1)));
    const yieldAmt = computeGatherYield(spot, count);
    const rawYield = Math.min(getSpotStock(spot), Math.round(yieldAmt / getLiveOpsMult('saque_dobro')));
    const now = Date.now();

    state.marches.push({
      id: 'g_' + now + '_' + (nextSeq++),
      type: 'gather',
      spotId: spot.id,
      spotName: spot.short,
      icon: spot.icon,
      res: spot.res,
      guards: count,
      yieldAmount: yieldAmt,
      rawYield: rawYield,
      toX: spot.x,
      toY: spot.y,
      startedAt: now,
      endsAt: now + spot.durationSec * 1000
    });
    saveState();
    closeModal();
    const meta = RES_LABELS[spot.res] || RES_LABELS.gold;
    showToast(count + ' guardas enviados para ' + spot.short + ' (' + meta.icon + '+' + formatNum(yieldAmt) + ')', 'win');
    render();
  }

  function collectGatherMarch(marchId) {
    const idx = state.marches.findIndex((m) => m.id === marchId);
    if (idx < 0) return;
    const m = state.marches[idx];
    if (m.type !== 'gather' || Date.now() < m.endsAt) return;

    addPendingLoot(m.res, m.yieldAmount);
    state.stats.gathers = safeInt(state.stats.gathers, 0, 0) + 1;
    state.marches.splice(idx, 1);

    const spot = getSpotById(m.spotId);
    if (spot && spot.kind === 'resource') {
      const left = Math.max(0, getSpotStock(spot) - safeInt(m.rawYield || m.yieldAmount, 0, 0));
      state.spotStocks[spot.id] = left;
      if (left <= 10) {
        state.respawns[spot.id] = Date.now() + 20000;
      }
    }
    saveState();

    const meta = RES_LABELS[m.res] || RES_LABELS.gold;
    const resCommit = commitPendingLootToKingdom();
    if (resCommit.ok) {
      showToast(meta.icon + ' +' + formatNum(m.yieldAmount) + ' ' + meta.name + ' recolhido! Atualizando...', 'win');
    } else {
      showToast(meta.icon + ' +' + formatNum(m.yieldAmount) + ' ' + meta.name + ' salvo em saque pendente.', 'win');
      render();
    }
  }

  function startRaid(spotId) {
    const spot = getSpotById(spotId);
    if (!spot || spot.kind !== 'monster') return;
    if (getSpotRespawnAt(spot.id) > Date.now()) {
      showToast('Inimigo derrotado recentemente. Aguarde retorno.', 'err');
      return;
    }
    if (state.marches.length >= MAX_MARCHES) {
      showToast('Limite de ' + MAX_MARCHES + ' marchas simultâneas atingido!', 'err');
      return;
    }
    if (findMarchForSpot(spot.id)) {
      showToast('Incursão já em marcha para este alvo.', 'err');
      return;
    }
    const pPower = getPlayerAttackPower();
    if (pPower <= 0) {
      showToast('Recrute tropas no Quartel antes de atacar!', 'err');
      return;
    }

    const mult = getLiveOpsMult('saque_dobro');
    const now = Date.now();
    state.marches.push({
      id: 'r_' + now + '_' + (nextSeq++),
      type: 'raid',
      spotId: spot.id,
      spotName: spot.short,
      icon: spot.icon,
      enemyPower: spot.power,
      playerPower: pPower,
      gold: Math.round(spot.gold * mult),
      bonusRes: spot.bonusRes,
      bonusAmt: Math.round(spot.bonusAmt * mult),
      toX: spot.x,
      toY: spot.y,
      startedAt: now,
      endsAt: now + raidDurationMs(spot.x, spot.y)
    });
    saveState();
    closeModal();
    showToast('Incursão lançada contra ' + spot.short + '!', 'win');
    render();
  }

  function openSpotModal(spotId) {
    const spot = getSpotById(spotId);
    if (!spot) return;

    const existing = findMarchForSpot(spot.id);
    if (existing && existing.type === 'gather' && Date.now() >= existing.endsAt) {
      collectGatherMarch(existing.id);
      return;
    }

    const respawnAt = getSpotRespawnAt(spot.id);
    if (!existing && respawnAt > Date.now()) {
      showToast(spot.short + ' retorna em ' + formatDuration((respawnAt - Date.now()) / 1000) + '.', 'err');
      return;
    }

    activeSpotId = spot.id;
    if (spot.kind === 'resource') {
      const avail = getAvailableGuards();
      selectedGuards = Math.max(1, Math.min(avail || 1, Math.ceil((avail || 1) * 0.5)));
    }
    if (!overlayEl) {
      overlayEl = document.createElement('div');
      overlayEl.id = OVERLAY_ID;
      overlayEl.setAttribute('role', 'dialog');
      overlayEl.setAttribute('aria-modal', 'true');
      overlayEl.setAttribute('aria-label', 'Expedição no Mapa');
      overlayEl.addEventListener('click', (e) => {
        if (e.target === overlayEl) closeModal();
      });
      document.body.appendChild(overlayEl);
    }
    overlayEl.style.display = 'flex';
    renderModal();
  }

  function closeModal() {
    activeSpotId = null;
    if (overlayEl) overlayEl.style.display = 'none';
  }

  function renderModal() {
    if (!overlayEl || overlayEl.style.display !== 'flex' || !activeSpotId) return;
    const spot = getSpotById(activeSpotId);
    if (!spot) { closeModal(); return; }

    const march = findMarchForSpot(spot.id);
    const fullCap = state.marches.length >= MAX_MARCHES;
    const now = Date.now();

    if (spot.kind === 'resource') {
      const meta = RES_LABELS[spot.res] || RES_LABELS.gold;
      const avail = getAvailableGuards();
      const clamped = avail > 0 ? Math.max(1, Math.min(avail, selectedGuards)) : 0;
      const stock = getSpotStock(spot);
      const est = avail > 0 ? computeGatherYield(spot, clamped) : 0;
      const mult = getLiveOpsMult('saque_dobro');

      let html =
        '<div class="ts-we-card">' +
          '<div class="ts-we-mhead">' +
            '<div class="ts-we-mtitle">' + esc(spot.icon) + ' ' + esc(spot.name) + ' <span style="font-size:10.5px;color:#fde68a;">Nv.' + spot.level + '</span></div>' +
            '<button type="button" class="ts-we-close" id="ts-we-close" aria-label="Fechar">✕</button>' +
          '</div>' +
          '<div class="ts-we-grid">' +
            '<div class="ts-we-stat">Estoque<strong>' + esc(meta.icon) + ' ' + formatNum(stock) + '</strong></div>' +
            '<div class="ts-we-stat">Duração<strong>⏱ ' + formatDuration(spot.durationSec) + '</strong></div>' +
            '<div class="ts-we-stat">Guardas livres<strong>' + formatNum(avail) + ' / ' + formatNum(getTotalTroops()) + '</strong></div>' +
            '<div class="ts-we-stat">Retorno<strong>' + esc(meta.icon) + ' +' + formatNum(est) + (mult > 1 ? ' (' + mult + 'x)' : '') + '</strong></div>' +
          '</div>';

      if (march) {
        const rem = Math.max(0, (march.endsAt - now) / 1000);
        if (rem <= 0) {
          html += '<button type="button" class="ts-we-btn green full" id="ts-we-mcol">Recolher ' + esc(meta.icon) + ' +' + formatNum(march.yieldAmount) + '</button>';
        } else {
          html += '<div style="text-align:center;font-size:12px;color:#fde68a;padding:6px 0;">Coletando · restante <strong id="ts-we-mrem">' + formatDuration(rem) + '</strong></div>';
        }
      } else {
        html +=
          '<div class="ts-we-slider">' +
            '<div style="display:flex;justify-content:space-between;font-size:11px;color:#f8e5a8;">' +
              '<span>Guardas enviados</span><strong id="ts-we-gval">' + formatNum(clamped) + '</strong>' +
            '</div>' +
            '<input type="range" class="ts-we-range" id="ts-we-range" min="' + (avail > 0 ? 1 : 0) + '" max="' + Math.max(1, avail) + '" value="' + clamped + '"' + (avail <= 0 ? ' disabled' : '') + ' />' +
            '<div class="ts-we-pcts">' +
              '<button type="button" class="ts-we-btn alt xs" data-we-pct="0.25"' + (avail <= 0 ? ' disabled' : '') + '>25%</button>' +
              '<button type="button" class="ts-we-btn alt xs" data-we-pct="0.5"' + (avail <= 0 ? ' disabled' : '') + '>50%</button>' +
              '<button type="button" class="ts-we-btn alt xs" data-we-pct="1"' + (avail <= 0 ? ' disabled' : '') + '>100%</button>' +
            '</div>' +
          '</div>' +
          '<button type="button" class="ts-we-btn full" id="ts-we-send"' + (avail <= 0 || fullCap ? ' disabled' : '') + '>' +
            (fullCap ? 'Limite de 2 marchas atingido' : (avail <= 0 ? 'Sem guardas livres' : 'Enviar Guardas')) +
          '</button>';
      }
      html += '</div>';
      overlayEl.innerHTML = html;

      const cls = overlayEl.querySelector('#ts-we-close');
      if (cls) cls.addEventListener('click', closeModal);
      const col = overlayEl.querySelector('#ts-we-mcol');
      if (col) col.addEventListener('click', () => { closeModal(); collectGatherMarch(march.id); });
      const rng = overlayEl.querySelector('#ts-we-range');
      if (rng) {
        rng.addEventListener('input', () => {
          selectedGuards = safeInt(rng.value, 1, 1, Math.max(1, avail));
          const gv = overlayEl.querySelector('#ts-we-gval');
          if (gv) gv.textContent = formatNum(selectedGuards);
          const stats = overlayEl.querySelectorAll('.ts-we-stat strong');
          if (stats[3]) {
            const nxt = computeGatherYield(spot, selectedGuards);
            stats[3].textContent = meta.icon + ' +' + formatNum(nxt) + (mult > 1 ? ' (' + mult + 'x)' : '');
          }
        });
      }
      overlayEl.querySelectorAll('[data-we-pct]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const pct = Number(btn.getAttribute('data-we-pct')) || 0.5;
          selectedGuards = Math.max(1, Math.min(avail, Math.round(avail * pct)));
          renderModal();
        });
      });
      const sendBtn = overlayEl.querySelector('#ts-we-send');
      if (sendBtn) sendBtn.addEventListener('click', () => startGather(spot.id, clamped));
      return;
    }

    // Modal de Incursão (Bandidos / Forte Leste / Dragão)
    const pPower = getPlayerAttackPower();
    const mult = getLiveOpsMult('saque_dobro');
    const goldRwd = Math.round(spot.gold * mult);
    const bonusRwd = Math.round(spot.bonusAmt * mult);
    const bMeta = RES_LABELS[spot.bonusRes] || RES_LABELS.wood;
    const ratio = pPower / Math.max(1, spot.power);
    const oddsCls = ratio >= 0.9 ? 'high' : (ratio >= 0.65 ? 'mid' : 'low');
    const oddsTxt = ratio >= 0.9 ? 'Vitória Alta' : (ratio >= 0.65 ? 'Equilibrada' : 'Arriscada');
    const marchSec = (raidDurationMs(spot.x, spot.y) / 1000).toFixed(1).replace('.', ',');

    let html =
      '<div class="ts-we-card monster">' +
        '<div class="ts-we-mhead">' +
          '<div class="ts-we-mtitle">' + esc(spot.icon) + ' ' + esc(spot.name) + ' <span style="font-size:10.5px;color:#fca5a5;">Nv.' + spot.level + '</span></div>' +
          '<button type="button" class="ts-we-close" id="ts-we-close" aria-label="Fechar">✕</button>' +
        '</div>' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
          '<span class="ts-we-odds ' + oddsCls + '">' + oddsTxt + '</span>' +
          '<span style="font-size:10.5px;color:#cbd5e1;">Marcha: ~' + marchSec + 's</span>' +
        '</div>' +
        '<div class="ts-we-grid">' +
          '<div class="ts-we-stat">Poder inimigo<strong>⚔️ ' + formatNum(spot.power) + '</strong></div>' +
          '<div class="ts-we-stat">Seu ataque<strong>🛡️ ' + formatNum(pPower) + '</strong></div>' +
          '<div class="ts-we-stat">Ouro<strong>🪙 +' + formatNum(goldRwd) + '</strong></div>' +
          '<div class="ts-we-stat">Extra<strong>' + esc(bMeta.icon) + ' +' + formatNum(bonusRwd) + '</strong></div>' +
        '</div>';

    if (march) {
      html += '<div style="text-align:center;font-size:12px;color:#fca5a5;padding:6px 0;">Marchando para combate · <strong id="ts-we-mrem">' + formatDuration((march.endsAt - now) / 1000) + '</strong></div>';
    } else {
      html +=
        '<button type="button" class="ts-we-btn red full" id="ts-we-attack"' + (fullCap ? ' disabled' : '') + '>' +
          (fullCap ? 'Limite de 2 marchas atingido' : 'Iniciar Incursão') +
        '</button>';
    }
    html += '</div>';
    overlayEl.innerHTML = html;

    const cls = overlayEl.querySelector('#ts-we-close');
    if (cls) cls.addEventListener('click', closeModal);
    const atk = overlayEl.querySelector('#ts-we-attack');
    if (atk) atk.addEventListener('click', () => startRaid(spot.id));
  }

  function render() {
    if (!ensureFrameAndElements()) return;
    const now = Date.now();

    let svgLines = '';
    let moversHtml = '';
    for (let i = 0; i < state.marches.length; i++) {
      const m = state.marches[i];
      const dur = Math.max(1000, m.endsAt - m.startedAt);
      const frac = Math.max(0, Math.min(1, (now - m.startedAt) / dur));
      const mx = ORIGIN.x + (m.toX - ORIGIN.x) * frac;
      const my = ORIGIN.y + (m.toY - ORIGIN.y) * frac;
      svgLines += '<line class="ts-we-line ' + (m.type === 'raid' ? 'raid' : '') + '" x1="' + ORIGIN.x + '" y1="' + ORIGIN.y + '" x2="' + m.toX + '" y2="' + m.toY + '" />';
      moversHtml += '<div class="ts-we-mover ' + (m.type === 'raid' ? 'raid' : '') + '" data-we-mover="' + esc(m.id) + '" style="left:' + mx.toFixed(1) + '%;top:' + my.toFixed(1) + '%;">' +
        (m.type === 'raid' ? '⚔️' : '🚶') + '</div>';
    }

    let pinsHtml = '';
    for (let i = 0; i < SPOTS.length; i++) {
      const s = SPOTS[i];
      const march = findMarchForSpot(s.id);
      const respawnAt = getSpotRespawnAt(s.id);
      const onCd = !march && respawnAt > now;
      const isReady = march && march.type === 'gather' && now >= march.endsAt;
      const isBusy = !!march && !isReady;
      const remSec = march ? Math.max(0, (march.endsAt - now) / 1000) : (onCd ? Math.max(0, (respawnAt - now) / 1000) : 0);
      const pct = march ? Math.max(0, Math.min(100, ((now - march.startedAt) / Math.max(1000, march.endsAt - march.startedAt)) * 100)) : 0;

      const cls = 'ts-we-pin ' + s.kind +
        (s.isBoss ? ' boss' : '') +
        (isReady ? ' ready' : (isBusy ? ' busy' : (onCd ? ' cooldown' : '')));

      let innerPill = '';
      if (isReady) {
        innerPill = '<span class="ts-we-ico">' + esc(s.icon) + '</span><span data-we-plbl="' + esc(s.id) + '">Recolher</span>';
      } else if (isBusy) {
        innerPill = '<span class="ts-we-ico">' + esc(s.icon) + '</span><span data-we-plbl="' + esc(s.id) + '">' + formatDuration(remSec) + '</span>';
      } else if (onCd) {
        innerPill = '<span class="ts-we-ico">' + esc(s.icon) + '</span><span data-we-plbl="' + esc(s.id) + '">' + formatDuration(remSec) + '</span>';
      } else {
        innerPill = '<span class="ts-we-ico">' + esc(s.icon) + '</span><span>' + esc(s.short) + '</span><span class="ts-we-lv">' + s.level + '</span>';
      }

      const barHtml = isBusy
        ? '<div class="ts-we-pbar"><div class="ts-we-pfill ' + (march.type === 'raid' ? 'raid' : '') + '" data-we-pfill="' + esc(s.id) + '" style="width:' + pct.toFixed(1) + '%;"></div></div>'
        : '';

      pinsHtml +=
        '<button type="button" class="' + cls + '" data-we-spot="' + esc(s.id) + '" style="left:' + s.x + '%;top:' + s.y + '%;" aria-label="' + esc(s.name) + ' nível ' + s.level + '">' +
          '<span class="ts-we-pill">' + innerPill + '</span>' +
          barHtml +
        '</button>';
    }

    layerEl.innerHTML =
      '<svg class="ts-we-svg" viewBox="0 0 100 100" preserveAspectRatio="none">' + svgLines + '</svg>' +
      '<div class="ts-we-origin" aria-hidden="true"></div>' +
      pinsHtml +
      moversHtml;

    layerEl.querySelectorAll('[data-we-spot]').forEach((btn) => {
      btn.addEventListener('click', () => openSpotModal(btn.getAttribute('data-we-spot')));
    });

    // Faixa fina logo abaixo do mapa ilustrado
    const pendingTotal = totalPendingLoot();
    let listHtml = '';
    if (state.marches.length > 0) {
      listHtml = '<div class="ts-we-strip-list">';
      for (let i = 0; i < state.marches.length; i++) {
        const m = state.marches[i];
        const dur = Math.max(1000, m.endsAt - m.startedAt);
        const remSec = Math.max(0, (m.endsAt - now) / 1000);
        const pct = Math.max(0, Math.min(100, ((now - m.startedAt) / dur) * 100));
        const isReady = m.type === 'gather' && remSec <= 0;

        listHtml +=
          '<div class="ts-we-strip-row">' +
            '<span>' + esc(m.icon) + '</span>' +
            '<span class="ts-we-strip-name">' + esc(m.spotName) + '</span>' +
            '<div class="ts-we-strip-track"><div class="ts-we-strip-fill ' + (m.type === 'raid' ? 'raid' : '') + '" data-we-sfill="' + esc(m.id) + '" style="width:' + pct.toFixed(1) + '%;"></div></div>' +
            (isReady
              ? '<button type="button" class="ts-we-btn green xs" data-we-collect="' + esc(m.id) + '">Recolher</button>'
              : '<span class="ts-we-strip-timer" data-we-stimer="' + esc(m.id) + '">' + formatDuration(remSec) + '</span>') +
          '</div>';
      }
      listHtml += '</div>';
    }

    const syncHtml = pendingTotal > 0
      ? '<button type="button" class="ts-we-btn green xs" id="ts-we-apply">Aplicar ' + esc(formatLootSummary(state.pendingLoot)) + '</button>'
      : '<span class="ts-we-strip-meta">Guardas: ' + formatNum(getAvailableGuards()) + '</span>';

    stripEl.innerHTML =
      '<div class="ts-we-strip-head">' +
        '<span>🚩 Marchas Ativas (' + state.marches.length + '/' + MAX_MARCHES + ')</span>' +
        syncHtml +
      '</div>' +
      listHtml;

    const applyBtn = stripEl.querySelector('#ts-we-apply');
    if (applyBtn) {
      applyBtn.addEventListener('click', () => {
        const res = commitPendingLootToKingdom();
        if (res.ok) showToast('Aplicando saque ao Reino...', 'win');
        else showToast('Aguarde o jogo criar o save antes de aplicar.', 'err');
      });
    }

    stripEl.querySelectorAll('[data-we-collect]').forEach((btn) => {
      btn.addEventListener('click', () => collectGatherMarch(btn.getAttribute('data-we-collect')));
    });
  }

  function updateTimersInPlace() {
    if (!layerEl || !layerEl.isConnected || !stripEl || !stripEl.isConnected) return;
    const now = Date.now();
    let needsFullRender = false;

    for (let i = 0; i < state.marches.length; i++) {
      const m = state.marches[i];
      const dur = Math.max(1000, m.endsAt - m.startedAt);
      const remSec = Math.max(0, (m.endsAt - now) / 1000);
      const pct = Math.max(0, Math.min(100, ((now - m.startedAt) / dur) * 100));

      if (m.type === 'raid' && remSec <= 0) {
        needsFullRender = true;
        break;
      }

      if (m.type === 'gather' && remSec <= 0) {
        const lbl = findByDataAttr(layerEl, 'data-we-plbl', m.spotId);
        if (lbl && lbl.textContent !== 'Recolher') {
          needsFullRender = true;
          break;
        }
      }

      const pl = findByDataAttr(layerEl, 'data-we-plbl', m.spotId);
      if (pl && remSec > 0) pl.textContent = formatDuration(remSec);
      const pf = findByDataAttr(layerEl, 'data-we-pfill', m.spotId);
      if (pf) pf.style.width = pct.toFixed(1) + '%';

      const st = findByDataAttr(stripEl, 'data-we-stimer', m.id);
      if (st) st.textContent = formatDuration(remSec);
      const sf = findByDataAttr(stripEl, 'data-we-sfill', m.id);
      if (sf) sf.style.width = pct.toFixed(1) + '%';

      const mv = findByDataAttr(layerEl, 'data-we-mover', m.id);
      if (mv) {
        const frac = pct / 100;
        mv.style.left = (ORIGIN.x + (m.toX - ORIGIN.x) * frac).toFixed(1) + '%';
        mv.style.top = (ORIGIN.y + (m.toY - ORIGIN.y) * frac).toFixed(1) + '%';
      }

      if (overlayEl && overlayEl.style.display === 'flex' && activeSpotId === m.spotId) {
        const rm = overlayEl.querySelector('#ts-we-mrem');
        if (rm) rm.textContent = formatDuration(remSec);
        if (remSec <= 0 && m.type === 'gather') renderModal();
      }
    }

    // Atualiza cooldowns de respawn de pins derrotados/esgotados
    Object.keys(state.respawns).forEach((spotId) => {
      if (now >= state.respawns[spotId]) {
        needsFullRender = true;
      } else {
        const lbl = findByDataAttr(layerEl, 'data-we-plbl', spotId);
        if (lbl) lbl.textContent = formatDuration((state.respawns[spotId] - now) / 1000);
      }
    });

    if (needsFullRender) {
      processRaidsAndRespawns();
      render();
    }
  }

  function isWorldTabActive() {
    const t = document.getElementById('tab-world');
    return !!(t && t.classList.contains('active'));
  }

  function tick() {
    processRaidsAndRespawns();
    if (!document.hidden && isWorldTabActive()) {
      ensureFrameAndElements();
      updateTimersInPlace();
    }
  }

  function handleWorldOpen() {
    ensureFrameAndElements();
    processRaidsAndRespawns();
    render();
  }

  function init() {
    removeLegacyPanel();
    injectStyles();
    loadState();

    let shouldReopen = false;
    try {
      if (sessionStorage.getItem(REOPEN_FLAG) === '1') {
        sessionStorage.removeItem(REOPEN_FLAG);
        shouldReopen = true;
      }
    } catch (_) {}

    const worldTab = document.getElementById('tab-world');
    if (worldTab && typeof MutationObserver === 'function') {
      tabObserver = new MutationObserver(() => {
        if (worldTab.classList.contains('active')) handleWorldOpen();
      });
      tabObserver.observe(worldTab, { attributes: true, attributeFilter: ['class'] });
    }

    document.addEventListener('click', (e) => {
      if (!e.target || typeof e.target.closest !== 'function') return;
      if (e.target.closest('.nav-btn[data-tab="world"]')) {
        setTimeout(handleWorldOpen, 30);
      }
    }, { passive: true });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && overlayEl && overlayEl.style.display === 'flex') closeModal();
    });

    if (shouldReopen) {
      setTimeout(() => {
        const nav = document.querySelector('.nav-btn[data-tab="world"]');
        if (nav && typeof nav.click === 'function') nav.click();
        handleWorldOpen();
      }, 60);
    } else {
      handleWorldOpen();
    }

    clearInterval(tickTimer);
    tickTimer = setInterval(tick, 400);
  }

  window.TDS_WORLD_EXP = {
    __v2: true,
    open: handleWorldOpen,
    getState: () => state,
    closeModal: closeModal,
    applyPending: commitPendingLootToKingdom
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
