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
    return Math.round(raw * getLiveOpsMult('saque_dobro
