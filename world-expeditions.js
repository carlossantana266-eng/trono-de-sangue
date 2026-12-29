/* Trono de Sangue — Expedições e Incursões com Pelotão Medieval Animado (world-expeditions.js)
 * 100% isolado: não altera game.js, extras.js ou outros módulos.
 * - Injeta overlay clicável diretamente sobre #world-frame (mapa ilustrado real)
 * - Pelotão de 3 guardas em SVG nítido (elmo, escudo, lança/espada, estandarte) + sombra oval
 * - Caminhada realista em CSS (passos alternados, inclinação, estandarte e espelho scaleX)
 * - Poeira/pegadas sumindo atrás dos pés durante a marcha
 * - 3 fases reais (sem loop infinito): Ida (3s) -> Ação no local (coleta/combate) -> Volta (3s)
 * - Faixa fina "Marchas Ativas (X/2)" logo abaixo de #world-frame
 */
(function () {
  'use strict';

  if (window.TDS_WORLD_EXP && window.TDS_WORLD_EXP.__v3) return;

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
  const MAX_DUST = 24;
  const MAX_ACTION_FX = 10;

  const WALK_OUT_MS = 3000;     // Fase 1: Ida (3s)
  const WALK_BACK_MS = 3000;    // Fase 3: Volta (3s)
  const RAID_ACTION_MS = 2200;  // Fase 2 (Incursão): Combate no alvo (2,2s)
  const DUST_INTERVAL_MS = 230;
  const WORK_FX_INTERVAL_MS = 720;
  const FIGHT_FX_INTERVAL_MS = 460;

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

  // SVG nítido de pelotão medieval com 3 guardas (estandarte, lança/espada, elmo, escudo e pernas alternadas)
  const SQUAD_SVG =
    '<svg class="ts-we-sq-svg" viewBox="0 0 60 38" width="46" height="30" aria-hidden="true" focusable="false">' +
      /* Guarda 1 (Porta-estandarte, retaguarda) */
      '<g class="ts-sq-u ts-sq-u1">' +
        '<g class="ts-sq-banner">' +
          '<line x1="11" y1="30" x2="11" y2="4" stroke="#78350f" stroke-width="1.8" stroke-linecap="round"/>' +
          '<path d="M11.6 5.2 L23.5 7.4 L21 10.6 L23.5 13.6 L11.6 14.8 Z" fill="var(--sq-banner,#b91c1c)" stroke="#fde047" stroke-width="0.9" stroke-linejoin="round"/>' +
          '<path d="M15.4 8.2 L16.2 9.8 L17.9 10 L16.6 11.2 L16.9 12.8 L15.4 11.9 L13.9 12.8 L14.2 11.2 L12.9 10 L14.6 9.8 Z" fill="#fef08a"/>' +
        '</g>' +
        '<path class="ts-sq-leg-a" d="M11.5 27 L9.2 33.5" stroke="#1e293b" stroke-width="2.4" stroke-linecap="round"/>' +
        '<path class="ts-sq-leg-b" d="M13.5 27 L15.8 33.5" stroke="#334155" stroke-width="2.4" stroke-linecap="round"/>' +
        '<path d="M8.5 20 L15.5 20 L15 28 L9 28 Z" fill="var(--sq-tunic,#334155)" stroke="#0f172a" stroke-width="0.9"/>' +
        '<path d="M9 15.5 Q12.5 11.5 16 15.5 L16 19.2 L9 19.2 Z" fill="#cbd5e1" stroke="#334155" stroke-width="0.9"/>' +
        '<rect x="10.2" y="15.8" width="4.6" height="1.5" rx="0.6" fill="#0f172a"/>' +
        '<path d="M12.2 21.2 L17.8 21.2 L17.2 26.2 L15 28.4 L12.8 26.2 Z" fill="var(--sq-shield,#1e3a5f)" stroke="#facc15" stroke-width="1"/>' +
      '</g>' +

      /* Guarda 2 (Lanceiro, centro) */
      '<g class="ts-sq-u ts-sq-u2">' +
        '<path class="ts-sq-leg-b" d="M27 27.5 L24.5 34.5" stroke="#1e293b" stroke-width="2.5" stroke-linecap="round"/>' +
        '<path class="ts-sq-leg-a" d="M29.5 27.5 L32 34.5" stroke="#334155" stroke-width="2.5" stroke-linecap="round"/>' +
        '<path d="M24 20 L31.5 20 L31 28.5 L24.5 28.5 Z" fill="var(--sq-tunic,#1e293b)" stroke="#0f172a" stroke-width="0.9"/>' +
        '<path d="M24.2 15 Q27.8 10.8 31.4 15 L31.4 19 L24.2 19 Z" fill="#e2e8f0" stroke="#334155" stroke-width="0.9"/>' +
        '<path d="M26.8 12.6 Q27.8 10 29.8 11.4" fill="none" stroke="var(--sq-plume,#facc15)" stroke-width="1.6" stroke-linecap="round"/>' +
        '<rect x="25.5" y="15.4" width="4.8" height="1.5" rx="0.6" fill="#0f172a"/>' +
        '<g class="ts-sq-wpn">' +
          '<line x1="25" y1="25" x2="39.5" y2="11.5" stroke="#92400e" stroke-width="1.8" stroke-linecap="round"/>' +
          '<polygon points="39.5,11.5 42.5,8.5 38.2,10.2" fill="#f8fafc" stroke="#64748b" stroke-width="0.5"/>' +
        '</g>' +
        '<path d="M28.2 21 L34 21 L33.4 26.5 L31.1 29 L28.8 26.5 Z" fill="var(--sq-shield,#1e3a5f)" stroke="#facc15" stroke-width="1.1"/>' +
        '<line x1="31.1" y1="22" x2="31.1" y2="27.4" stroke="#fde047" stroke-width="0.9"/>' +
      '</g>' +

      /* Guarda 3 (Capitão com espada e capa, vanguarda) */
      '<g class="ts-sq-u ts-sq-u3">' +
        '<path d="M41.5 20.5 Q37.5 25 36.2 31.2 L42.5 29.5 Z" fill="var(--sq-cape,#991b1b)" stroke="#450a0a" stroke-width="0.7"/>' +
        '<path class="ts-sq-leg-a" d="M42.5 27.5 L40 34.8" stroke="#1e293b" stroke-width="2.6" stroke-linecap="round"/>' +
        '<path class="ts-sq-leg-b" d="M45 27.5 L47.8 34.8" stroke="#334155" stroke-width="2.6" stroke-linecap="round"/>' +
        '<path d="M39.5 19.5 L47.5 19.5 L46.8 28.5 L40.2 28.5 Z" fill="var(--sq-tunic,#334155)" stroke="#0f172a" stroke-width="0.9"/>' +
        '<path d="M39.8 14.2 Q43.5 9.8 47.2 14.2 L47.2 18.8 L39.8 18.8 Z" fill="#f1f5f9" stroke="#334155" stroke-width="0.9"/>' +
        '<path d="M41.2 11.4 Q43.5 6.8 46.8 9.2" fill="none" stroke="var(--sq-plume,#ef4444)" stroke-width="2" stroke-linecap="round"/>' +
        '<rect x="41.4" y="14.8" width="4.8" height="1.6" rx="0.6" fill="#0f172a"/>' +
        '<g class="ts-sq-sword">' +
          '<line x1="46.2" y1="22.8" x2="56.5" y2="12.5" stroke="#f8fafc" stroke-width="2" stroke-linecap="round"/>' +
          '<line x1="45.2" y1="20.4" x2="49.2" y2="24.2" stroke="#facc15" stroke-width="1.8" stroke-linecap="round"/>' +
        '</g>' +
        '<path d="M44.2 20.6 L50.4 20.6 L49.6 26.8 L47.3 29.8 L44.9 26.8 Z" fill="var(--sq-shield,#7f1d1d)" stroke="#fef08a" stroke-width="1.1"/>' +
        '<circle cx="47.3" cy="24.4" r="1.4" fill="#fde047"/>' +
      '</g>' +
    '</svg>';

  let state = null;
  let layerEl = null;
  let stripEl = null;
  let overlayEl = null;
  let toastEl = null;
  let toastTimer = null;
  let tickTimer = null;
  let rafId = null;
  let tabObserver = null;
  let activeSpotId = null;
  let selectedGuards = 1;
  let nextSeq = 1;
  let dustCount = 0;
  let actionFxCount = 0;
  let lastDustAt = Object.create(null);
  let lastActionFxAt = Object.create(null);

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

  // Ponto de parada ao lado do pin (levemente deslocado na direção do Castelo para não cobrir o rótulo)
  function getStandPoint(toX, toY) {
    const dx = ORIGIN.x - toX;
    const dy = ORIGIN.y - toY;
    const dist = Math.hypot(dx, dy) || 1;
    const off = 8.5;
    return {
      x: Math.max(10, Math.min(90, toX + (dx / dist) * off)),
      y: Math.max(10, Math.min(88, toY + (dy / dist) * off))
    };
  }

  function easeInOutQuad(t) {
    return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  }

  // Garante compatibilidade com marchas salvas antes das 3 fases explícitas
  function normalizeMarch(m) {
    const spot = getSpotById(m.spotId);
    const startedAt = Number(m.startedAt) || Date.now();
    const toX = Number.isFinite(Number(m.toX)) ? Number(m.toX) : (spot ? spot.x : 50);
    const toY = Number.isFinite(Number(m.toY)) ? Number(m.toY) : (spot ? spot.y : 40);
    const legacyEnd = Number(m.endsAt) || (startedAt + WALK_OUT_MS + 10000);

    let arriveAt = Number(m.arriveAt);
    let actionEndsAt = Number(m.actionEndsAt);
    let returnEndsAt = Number(m.returnEndsAt);

    if (!Number.isFinite(arriveAt) || !Number.isFinite(actionEndsAt) || !Number.isFinite(returnEndsAt)) {
      if (m.type === 'raid') {
        arriveAt = startedAt + WALK_OUT_MS;
        actionEndsAt = arriveAt + RAID_ACTION_MS;
        returnEndsAt = actionEndsAt + WALK_BACK_MS;
      } else {
        arriveAt = Math.min(legacyEnd, startedAt + WALK_OUT_MS);
        actionEndsAt = Math.max(arriveAt, legacyEnd - WALK_BACK_MS);
        returnEndsAt = Math.max(actionEndsAt + WALK_BACK_MS, legacyEnd);
      }
    }

    return Object.assign({}, m, {
      toX: toX,
      toY: toY,
      startedAt: startedAt,
      arriveAt: arriveAt,
      actionEndsAt: actionEndsAt,
      returnEndsAt: returnEndsAt,
      endsAt: returnEndsAt,
      resolved: !!m.resolved,
      won: m.won === undefined ? null : !!m.won
    });
  }

  // Calcula fase, posição exata, direção (scaleX), progresso e se carrega saque
  function getMarchMotion(m, now) {
    const stand = getStandPoint(m.toX, m.toY);

    if (now < m.arriveAt) {
      const dur = Math.max(1, m.arriveAt - m.startedAt);
      const t = Math.max(0, Math.min(1, (now - m.startedAt) / dur));
      const e = easeInOutQuad(t);
      return {
        phase: 'outbound',
        x: ORIGIN.x + (stand.x - ORIGIN.x) * e,
        y: ORIGIN.y + (stand.y - ORIGIN.y) * e,
        dir: stand.x >= ORIGIN.x ? 1 : -1,
        progress: t * 100,
        remSec: Math.max(0, (m.arriveAt - now) / 1000),
        carrying: false,
        vx: stand.x - ORIGIN.x,
        vy: stand.y - ORIGIN.y,
        stand: stand
      };
    }

    if (now < m.actionEndsAt) {
      const dur = Math.max(1, m.actionEndsAt - m.arriveAt);
      const t = Math.max(0, Math.min(1, (now - m.arriveAt) / dur));
      return {
        phase: 'acting',
        x: stand.x,
        y: stand.y,
        dir: m.toX >= stand.x ? 1 : -1,
        progress: t * 100,
        remSec: Math.max(0, (m.actionEndsAt - now) / 1000),
        carrying: false,
        vx: 0,
        vy: 0,
        stand: stand
      };
    }

    if (now < m.returnEndsAt) {
      const dur = Math.max(1, m.returnEndsAt - m.actionEndsAt);
      const t = Math.max(0, Math.min(1, (now - m.actionEndsAt) / dur));
      const e = easeInOutQuad(t);
      const carrying = m.type === 'gather' || (m.type === 'raid' && m.won !== false);
      return {
        phase: 'returning',
        x: stand.x + (ORIGIN.x - stand.x) * e,
        y: stand.y + (ORIGIN.y - stand.y) * e,
        dir: ORIGIN.x >= stand.x ? 1 : -1,
        progress: t * 100,
        remSec: Math.max(0, (m.returnEndsAt - now) / 1000),
        carrying: carrying,
        vx: ORIGIN.x - stand.x,
        vy: ORIGIN.y - stand.y,
        stand: stand
      };
    }

    return {
      phase: 'ready',
      x: ORIGIN.x,
      y: ORIGIN.y,
      dir: 1,
      progress: 100,
      remSec: 0,
      carrying: m.type === 'gather',
      vx: 0,
      vy: 0,
      stand: stand
    };
  }

  function phaseLabel(m, info) {
    if (info.phase === 'outbound') return 'Indo · ' + formatDuration(info.remSec);
    if (info.phase === 'acting') {
      return (m.type === 'raid' ? 'Combate · ' : 'Coleta · ') + formatDuration(info.remSec);
    }
    if (info.phase === 'returning') return 'Volta · ' + formatDuration(info.remSec);
    return 'Recolher';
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
      version: 3,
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
        ? loaded.marches
            .filter((m) => m && typeof m === 'object' && m.id && getSpotById(m.spotId) && (m.type === 'gather' || m.type === 'raid'))
            .map(normalizeMarch)
        : [];
    } else {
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
      '#' + LAYER_ID + ' {',
      '  position: absolute; inset: 0; z-index: 18;',
      '  pointer-events: none; border-radius: inherit; overflow: hidden;',
      '}',
      '.ts-we-svg {',
      '  position: absolute; inset: 0; width: 100%; height: 100%;',
      '  pointer-events: none; z-index: 1;',
      '}',
      /* Trilhas sutis sem loop frenético */
      '.ts-we-trail {',
      '  fill: none; stroke-linecap: round;',
      '  stroke: rgba(250, 204, 21, 0.56); stroke-width: 1.25; stroke-dasharray: 2.2 2.4;',
      '  filter: drop-shadow(0 0 3px rgba(250, 204, 21, 0.45));',
      '}',
      '.ts-we-trail.raid { stroke: rgba(248, 113, 113, 0.68); filter: drop-shadow(0 0 3px rgba(239, 68, 68, 0.5)); }',
      '.ts-we-trail.acting { stroke: rgba(217, 178, 74, 0.3); stroke-dasharray: 1.4 3.2; }',
      '.ts-we-trail.returning { stroke: rgba(74, 222, 128, 0.62); stroke-dasharray: 2.2 2.2; }',

      '.ts-we-origin {',
      '  position: absolute; left: 28%; top: 72%; transform: translate(-50%, -50%);',
      '  width: 24px; height: 24px; border-radius: 50%; pointer-events: none; z-index: 2;',
      '  border: 1.5px solid rgba(254, 240, 138, 0.78);',
      '  background: radial-gradient(circle, rgba(250, 204, 21, 0.34) 0%, rgba(250, 204, 21, 0) 70%);',
      '  box-shadow: 0 0 10px rgba(250, 204, 21, 0.42);',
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
      '.ts-we-pin.hit .ts-we-pill { animation: tsWeTargetHit 0.24s ease-out; }',
      '@keyframes tsWeTargetHit {',
      '  0%, 100% { transform: translate3d(0, 0, 0); }',
      '  25% { transform: translate3d(-3px, 1px, 0); }',
      '  55% { transform: translate3d(3px, -1px, 0); }',
      '  80% { transform: translate3d(-1px, 1px, 0); }',
      '}',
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
      '  border-color: rgba(248, 113, 113, 0.92); color: #fee2e2;',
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
      '.ts-we-pin.cooldown { opacity: 0.56; }',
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
      '.ts-we-pfill { height: 100%; background: #4ade80; transition: width 0.25s linear; }',
      '.ts-we-pfill.raid { background: #f87171; }',

      /* Pelotão medieval animado (3 guardas SVG + sombra oval + baú na volta) */
      '.ts-we-squad {',
      '  position: absolute; z-index: 7; width: 46px; height: 32px;',
      '  transform: translate(-50%, -62%); pointer-events: none;',
      '  will-change: left, top;',
      '  --sq-banner: #1d4ed8; --sq-shield: #1e3a5f; --sq-tunic: #334155;',
      '  --sq-plume: #facc15; --sq-cape: #1e40af;',
      '}',
      '.ts-we-squad.raid {',
      '  --sq-banner: #b91c1c; --sq-shield: #7f1d1d; --sq-tunic: #292524;',
      '  --sq-plume: #f97316; --sq-cape: #991b1b;',
      '}',
      '.ts-we-sq-shadow {',
      '  position: absolute; left: 50%; bottom: 0; width: 38px; height: 8px;',
      '  transform: translateX(-50%); border-radius: 50%;',
      '  background: radial-gradient(ellipse at center, rgba(0, 0, 0, 0.62) 0%, rgba(0, 0, 0, 0) 76%);',
      '  will-change: transform, opacity;',
      '}',
      '.ts-we-sq-flip {',
      '  position: relative; width: 46px; height: 30px;',
      '  transform-origin: center bottom;',
      '  transition: transform 0.14s ease-out;',
      '}',
      '.ts-we-sq-flip.left { transform: scaleX(-1); }',
      '.ts-we-sq-svg { display: block; width: 100%; height: 100%; overflow: visible; filter: drop-shadow(0 2px 3px rgba(0,0,0,0.65)); }',
      '.ts-sq-u { transform-origin: 50% 33px; will-change: transform; }',
      '.ts-sq-u1 { transform-origin: 12px 33px; }',
      '.ts-sq-u2 { transform-origin: 28px 34px; }',
      '.ts-sq-u3 { transform-origin: 43px 34px; }',
      '.ts-sq-banner { transform-origin: 11px 22px; }',
      '.ts-sq-wpn { transform-origin: 26px 23px; }',
      '.ts-sq-sword { transform-origin: 46px 23px; }',
      '.ts-sq-leg-a, .ts-sq-leg-b { transform-origin: center top; }',
      '.ts-sq-u1 .ts-sq-leg-a, .ts-sq-u1 .ts-sq-leg-b { transform-origin: 12px 27px; }',
      '.ts-sq-u2 .ts-sq-leg-a, .ts-sq-u2 .ts-sq-leg-b { transform-origin: 28px 27.5px; }',
      '.ts-sq-u3 .ts-sq-leg-a, .ts-sq-u3 .ts-sq-leg-b { transform-origin: 43.5px 27.5px; }',

      /* Estado: caminhando (Fase 1 Ida e Fase 3 Volta) */
      '.ts-we-squad.walking .ts-sq-u1 { animation: tsSqWalk 0.44s ease-in-out infinite; }',
      '.ts-we-squad.walking .ts-sq-u2 { animation: tsSqWalk 0.44s ease-in-out infinite -0.15s; }',
      '.ts-we-squad.walking .ts-sq-u3 { animation: tsSqWalk 0.44s ease-in-out infinite -0.29s; }',
      '.ts-we-squad.walking .ts-sq-leg-a { animation: tsSqLegA 0.44s ease-in-out infinite; }',
      '.ts-we-squad.walking .ts-sq-leg-b { animation: tsSqLegB 0.44s ease-in-out infinite; }',
      '.ts-we-squad.walking .ts-sq-banner { animation: tsSqBanner 0.55s ease-in-out infinite alternate; }',
      '.ts-we-squad.walking .ts-sq-wpn { animation: tsSqWpnSwing 0.44s ease-in-out infinite alternate; }',
      '.ts-we-squad.walking .ts-sq-sword { animation: tsSqSwordSwing 0.44s ease-in-out infinite alternate; }',
      '.ts-we-squad.walking .ts-we-sq-shadow { animation: tsSqShadow 0.44s ease-in-out infinite; }',

      /* Estado: coletando (Fase 2 em recurso) */
      '.ts-we-squad.working .ts-sq-u1 { animation: tsSqWork 0.9s ease-in-out infinite; }',
      '.ts-we-squad.working .ts-sq-u2 { animation: tsSqWork 0.78s ease-in-out infinite -0.22s; }',
      '.ts-we-squad.working .ts-sq-u3 { animation: tsSqWork 0.85s ease-in-out infinite -0.45s; }',
      '.ts-we-squad.working .ts-sq-wpn { animation: tsSqStrike 0.75s ease-in-out infinite; }',
      '.ts-we-squad.working .ts-sq-sword { animation: tsSqStrike 0.82s ease-in-out infinite -0.3s; }',
      '.ts-we-squad.working .ts-sq-banner { animation: tsSqBanner 1.1s ease-in-out infinite alternate; }',

      /* Estado: combatendo (Fase 2 em incursão/monstro) */
      '.ts-we-squad.fighting .ts-sq-u1 { animation: tsSqLunge 0.42s ease-in-out infinite; }',
      '.ts-we-squad.fighting .ts-sq-u2 { animation: tsSqLunge 0.36s ease-in-out infinite -0.14s; }',
      '.ts-we-squad.fighting .ts-sq-u3 { animation: tsSqLunge 0.34s ease-in-out infinite -0.24s; }',
      '.ts-we-squad.fighting .ts-sq-wpn { animation: tsSqThrust 0.34s ease-in-out infinite; }',
      '.ts-we-squad.fighting .ts-sq-sword { animation: tsSqSlash 0.32s ease-in-out infinite; }',
      '.ts-we-squad.fighting .ts-sq-banner { animation: tsSqBanner 0.38s ease-in-out infinite alternate; }',

      '@keyframes tsSqWalk {',
      '  0%, 100% { transform: translate3d(0, 0, 0) rotate(5deg); }',
      '  50%      { transform: translate3d(0, -2.8px, 0) rotate(9deg); }',
      '}',
      '@keyframes tsSqLegA {',
      '  0%, 100% { transform: rotate(-18deg); }',
      '  50%      { transform: rotate(22deg); }',
      '}',
      '@keyframes tsSqLegB {',
      '  0%, 100% { transform: rotate(22deg); }',
      '  50%      { transform: rotate(-18deg); }',
      '}',
      '@keyframes tsSqBanner {',
      '  from { transform: rotate(-4deg) skewX(-2deg); }',
      '  to   { transform: rotate(6deg) skewX(3deg); }',
      '}',
      '@keyframes tsSqWpnSwing {',
      '  from { transform: rotate(-8deg); }',
      '  to   { transform: rotate(8deg); }',
      '}',
      '@keyframes tsSqSwordSwing {',
      '  from { transform: rotate(-10deg); }',
      '  to   { transform: rotate(12deg); }',
      '}',
      '@keyframes tsSqShadow {',
      '  0%, 100% { transform: translateX(-50%) scaleX(1); opacity: 0.92; }',
      '  50%      { transform: translateX(-50%) scaleX(0.86); opacity: 0.68; }',
      '}',
      '@keyframes tsSqWork {',
      '  0%, 100% { transform: translate3d(0, 0, 0) rotate(2deg); }',
      '  45%      { transform: translate3d(1px, -1px, 0) rotate(11deg); }',
      '}',
      '@keyframes tsSqStrike {',
      '  0%, 100% { transform: rotate(-18deg); }',
      '  40%      { transform: rotate(28deg); }',
      '}',
      '@keyframes tsSqLunge {',
      '  0%, 100% { transform: translate3d(0, 0, 0) rotate(4deg); }',
      '  40%      { transform: translate3d(3.2px, -1.6px, 0) rotate(14deg); }',
      '}',
      '@keyframes tsSqThrust {',
      '  0%, 100% { transform: translate3d(-1px, 0, 0) rotate(-6deg); }',
      '  45%      { transform: translate3d(4px, -1px, 0) rotate(16deg); }',
      '}',
      '@keyframes tsSqSlash {',
      '  0%, 100% { transform: rotate(-28deg); }',
      '  45%      { transform: rotate(42deg); }',
      '}',

      /* Ícone de saque carregado na volta (fora do flip para nunca espelhar) */
      '.ts-we-loot-carry {',
      '  position: absolute; left: 50%; top: -15px; transform: translateX(-50%);',
      '  padding: 1px 4px; border-radius: 999px; font-size: 10.5px; line-height: 1.1;',
      '  background: rgba(20, 14, 6, 0.9); border: 1px solid #fde047;',
      '  box-shadow: 0 0 9px rgba(250, 204, 21, 0.72);',
      '  animation: tsWeLootBob 0.55s ease-in-out infinite alternate;',
      '}',
      '@keyframes tsWeLootBob {',
      '  from { transform: translateX(-50%) translateY(0); }',
      '  to   { transform: translateX(-50%) translateY(-3px); }',
      '}',

      /* Poeira atrás dos pés & efeitos de coleta/combate */
      '.ts-we-dust {',
      '  position: absolute; z-index: 6; width: 6px; height: 6px; border-radius: 50%;',
      '  pointer-events: none; margin: -3px 0 0 -3px;',
      '  background: radial-gradient(circle, rgba(235, 220, 190, 0.85) 0%, rgba(180, 160, 120, 0) 74%);',
      '  will-change: transform, opacity;',
      '}',
      '.ts-we-act-fx {',
      '  position: absolute; z-index: 8; pointer-events: none;',
      '  transform: translate(-50%, -50%); font-size: 13px; line-height: 1;',
      '  text-shadow: 0 1px 5px rgba(0, 0, 0, 0.85);',
      '  will-change: transform, opacity;',
      '}',
      '.ts-we-fx-burst {',
      '  position: absolute; z-index: 9; pointer-events: none;',
      '  transform: translate(-50%, -50%); font-size: 24px;',
      '  animation: tsWeClash 0.75s cubic-bezier(0.16, 1, 0.3, 1) forwards;',
      '}',
      '@keyframes tsWeClash {',
      '  0%   { opacity: 0; transform: translate(-50%, -50%) scale(0.45) rotate(-18deg); }',
      '  25%  { opacity: 1; transform: translate(-50%, -50%) scale(1.25) rotate(8deg); }',
      '  100% { opacity: 0; transform: translate(-50%, -84%) scale(0.92) rotate(0deg); }',
      '}',
      '.ts-we-spark {',
      '  position: absolute; z-index: 9; width: 9px; height: 3px; border-radius: 999px;',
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
      '  display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap;',
      '}',
      '.ts-we-strip-meta { font-size: 10.5px; color: #cbd5e1; font-weight: 500; }',
      '.ts-we-strip-list { display: flex; flex-direction: column; gap: 4px; }',
      '.ts-we-strip-row {',
      '  display: flex; align-items: center; gap: 6px; font-size: 10.5px; color: #f1f5f9;',
      '  background: rgba(8, 12, 22, 0.65); border: 1px solid rgba(255, 255, 255, 0.08);',
      '  border-radius: 7px; padding: 4px 7px;',
      '}',
      '.ts-we-strip-name { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 96px; }',
      '.ts-we-strip-track { flex: 1; height: 4px; border-radius: 999px; background: #0a0f19; overflow: hidden; min-width: 36px; }',
      '.ts-we-strip-fill { height: 100%; background: linear-gradient(90deg, #16a34a, #86efac); transition: width 0.25s linear; }',
      '.ts-we-strip-fill.raid { background: linear-gradient(90deg, #b91c1c, #fca5a5); }',
      '.ts-we-strip-fill.outbound { background: linear-gradient(90deg, #ca8a04, #fef08a); }',
      '.ts-we-strip-timer { font-variant-numeric: tabular-nums; color: #fde68a; font-weight: 700; white-space: nowrap; font-size: 10px; }',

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
      '  .ts-we-squad { width: 42px; height: 29px; }',
      '  .ts-we-sq-flip { width: 42px; height: 27px; }',
      '}',
      '@media (prefers-reduced-motion: reduce) {',
      '  .ts-we-squad *, .ts-we-pin.ready .ts-we-pill, .ts-we-loot-carry, #world-frame.ts-we-shake {',
      '    animation: none !important;',
      '  }',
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

  function spawnDustPuff(xPct, yPct, dirX) {
    if (!layerEl || dustCount >= MAX_DUST) return;
    dustCount++;
    const dot = document.createElement('span');
    dot.className = 'ts-we-dust';
    dot.style.left = (xPct - dirX * 2.2).toFixed(2) + '%';
    dot.style.top = (yPct + 1.8).toFixed(2) + '%';
    layerEl.appendChild(dot);

    const driftX = -dirX * (8 + Math.random() * 8);
    const driftY = -2 - Math.random() * 5;
    if (typeof dot.animate === 'function') {
      try {
        const anim = dot.animate(
          [
            { transform: 'translate3d(0,0,0) scale(0.7)', opacity: 0.78 },
            { transform: 'translate3d(' + driftX.toFixed(1) + 'px,' + driftY.toFixed(1) + 'px,0) scale(1.65)', opacity: 0 }
          ],
          { duration: 540, easing: 'ease-out', fill: 'forwards' }
        );
        anim.onfinish = () => { if (dot.parentNode) dot.parentNode.removeChild(dot); dustCount = Math.max(0, dustCount - 1); };
        setTimeout(() => { if (dot.parentNode) { dot.parentNode.removeChild(dot); dustCount = Math.max(0, dustCount - 1); } }, 680);
        return;
      } catch (_) {}
    }
    setTimeout(() => { if (dot.parentNode) dot.parentNode.removeChild(dot); dustCount = Math.max(0, dustCount - 1); }, 520);
  }

  function spawnWorkOrFightPulse(m, xPct, yPct) {
    if (!layerEl || actionFxCount >= MAX_ACTION_FX) return;
    actionFxCount++;
    const el = document.createElement('span');
    el.className = 'ts-we-act-fx';
    const isRaid = m.type === 'raid';
    el.style.left = (xPct + (Math.random() * 5 - 2.5)).toFixed(2) + '%';
    el.style.top = (yPct - 3).toFixed(2) + '%';
    el.textContent = isRaid
      ? (Math.random() < 0.5 ? '⚔️' : '💥')
      : (Math.random() < 0.55 ? '⛏️' : '✨');
    layerEl.appendChild(el);

    if (isRaid) {
      const pin = findByDataAttr(layerEl, 'data-we-spot', m.spotId);
      if (pin && pin.classList) {
        pin.classList.remove('hit');
        if (typeof window.requestAnimationFrame === 'function') {
          window.requestAnimationFrame(() => pin.classList.add('hit'));
        }
        setTimeout(() => { if (pin.classList) pin.classList.remove('hit'); }, 260);
      }
      // Pequenas faíscas vermelhas no alvo durante o duelo
      const sparkColors = ['#ef4444', '#fb923c', '#fef08a'];
      for (let i = 0; i < 4; i++) {
        const sp = document.createElement('span');
        sp.className = 'ts-we-spark';
        sp.style.left = xPct + '%';
        sp.style.top = yPct + '%';
        sp.style.background = sparkColors[i % sparkColors.length];
        layerEl.appendChild(sp);
        const a = Math.random() * Math.PI * 2;
        const d = 14 + Math.random() * 16;
        const deg = (a * 180) / Math.PI;
        if (typeof sp.animate === 'function') {
          try {
            sp.animate(
              [
                { transform: 'translate3d(0,0,0) rotate(' + deg.toFixed(1) + 'deg) scaleX(0.6)', opacity: 1 },
                { transform: 'translate3d(' + (Math.cos(a) * d).toFixed(1) + 'px,' + (Math.sin(a) * d).toFixed(1) + 'px,0) rotate(' + deg.toFixed(1) + 'deg) scaleX(0.2)', opacity: 0 }
              ],
              { duration: 340, easing: 'ease-out', fill: 'forwards' }
            );
          } catch (_) {}
        }
        setTimeout(() => { if (sp.parentNode) sp.parentNode.removeChild(sp); }, 400);
      }
    }

    if (typeof el.animate === 'function') {
      try {
        const anim = el.animate(
          [
            { transform: 'translate(-50%, -20%) scale(0.65)', opacity: 0 },
            { transform: 'translate(-50%, -75%) scale(1.1)', opacity: 1, offset: 0.3 },
            { transform: 'translate(-50%, -150%) scale(0.8)', opacity: 0 }
          ],
          { duration: 760, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' }
        );
        anim.onfinish = () => { if (el.parentNode) el.parentNode.removeChild(el); actionFxCount = Math.max(0, actionFxCount - 1); };
        setTimeout(() => { if (el.parentNode) { el.parentNode.removeChild(el); actionFxCount = Math.max(0, actionFxCount - 1); } }, 900);
        return;
      } catch (_) {}
    }
    setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); actionFxCount = Math.max(0, actionFxCount - 1); }, 780);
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
    for (let i = 0; i < 10; i++) {
      const sp = document.createElement('span');
      sp.className = 'ts-we-spark';
      sp.style.left = xPct + '%';
      sp.style.top = yPct + '%';
      sp.style.background = colors[i % colors.length];
      layerEl.appendChild(sp);

      const angle = (Math.PI * 2 * i) / 10;
      const dist = 26 + Math.random() * 24;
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

      // Resolve o combate uma única vez ao encerrar a Fase 2 (Ação no monstro) e inicia a Volta carregando baú
      if (m.type === 'raid' && !m.resolved && now >= m.actionEndsAt) {
        changed = true;
        m.resolved = true;
        const spot = getSpotById(m.spotId);
        const x = spot ? spot.x : m.toX;
        const y = spot ? spot.y : m.toY;
        const ratio = m.playerPower / Math.max(1, m.enemyPower);
        const won = ratio >= 0.85 || (ratio >= 0.6 && Math.random() < ratio * 0.85);
        m.won = won;

        if (won) {
          spawnMapCombatFx(x, y, '⚔️', '🏆 Vitória!');
          if (spot) state.respawns[spot.id] = now + spot.respawnSec * 1000;
          showToast('Vitória vs ' + (spot ? spot.short : 'alvo') + '! Pelotão voltando com o saque.', 'win');
        } else {
          spawnMapCombatFx(x, y, '🛡️', '🛡️ Recuada');
          showToast('Derrota contra ' + (spot ? spot.short : 'alvo') + '. Recuando ao Castelo.', 'err');
        }
      }

      // Quando o pelotão da incursão entra de volta no Castelo (fim da Fase 3), credita o saque e remove a marcha
      if (m.type === 'raid' && m.resolved && now >= m.returnEndsAt) {
        changed = true;
        if (m.won) {
          addPendingLoot('gold', m.gold);
          addPendingLoot(m.bonusRes, m.bonusAmt);
          state.stats.raidsWon = safeInt(state.stats.raidsWon, 0, 0) + 1;
          const lootStr = formatLootSummary({ gold: m.gold, [m.bonusRes]: m.bonusAmt });
          showToast('Pelotão retornou ao Castelo! ' + lootStr, 'win');
        }
        delete lastDustAt[m.id];
        delete lastActionFxAt[m.id];
        continue;
      }

      keepMarches.push(m);
    }
    state.marches = keepMarches;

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
      showToast('Já há um pelotão neste local.', 'err');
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
    const arriveAt = now + WALK_OUT_MS;
    const actionEndsAt = arriveAt + spot.durationSec * 1000;
    const returnEndsAt = actionEndsAt + WALK_BACK_MS;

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
      arriveAt: arriveAt,
      actionEndsAt: actionEndsAt,
      returnEndsAt: returnEndsAt,
      endsAt: returnEndsAt,
      resolved: false,
      won: null
    });
    saveState();
    closeModal();
    const meta = RES_LABELS[spot.res] || RES_LABELS.gold;
    showToast('Pelotão (' + count + 'g) marchando para ' + spot.short + ' (' + meta.icon + '+' + formatNum(yieldAmt) + ')', 'win');
    render();
    ensureMotionLoop();
  }

  function collectGatherMarch(marchId) {
    const idx = state.marches.findIndex((m) => m.id === marchId);
    if (idx < 0) return;
    const m = state.marches[idx];
    if (m.type !== 'gather' || Date.now() < m.returnEndsAt) return;

    addPendingLoot(m.res, m.yieldAmount);
    state.stats.gathers = safeInt(state.stats.gathers, 0, 0) + 1;
    state.marches.splice(idx, 1);
    delete lastDustAt[m.id];
    delete lastActionFxAt[m.id];

    const spot = getSpotById(m.spotId);
    if (spot && spot.kind === 'resource') {
      const left = Math.max(0, getSpotStock(spot) - safeInt(m.rawYield || m.yieldAmount, 0, 0));
      state.spotStocks[spot.id] = left;
      if (left <= 10) state.respawns[spot.id] = Date.now() + 20000;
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
    const arriveAt = now + WALK_OUT_MS;
    const actionEndsAt = arriveAt + RAID_ACTION_MS;
    const returnEndsAt = actionEndsAt + WALK_BACK_MS;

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
      arriveAt: arriveAt,
      actionEndsAt: actionEndsAt,
      returnEndsAt: returnEndsAt,
      endsAt: returnEndsAt,
      resolved: false,
      won: null
    });
    saveState();
    closeModal();
    showToast('Pelotão marchando para atacar ' + spot.short + '!', 'win');
    render();
    ensureMotionLoop();
  }

  function openSpotModal(spotId) {
    const spot = getSpotById(spotId);
    if (!spot) return;

    const existing = findMarchForSpot(spot.id);
    if (existing && existing.type === 'gather' && Date.now() >= existing.returnEndsAt) {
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
            '<div class="ts-we-stat">Coleta<strong>⏱ ' + formatDuration(spot.durationSec) + '</strong></div>' +
            '<div class="ts-we-stat">Guardas livres<strong>' + formatNum(avail) + ' / ' + formatNum(getTotalTroops()) + '</strong></div>' +
            '<div class="ts-we-stat">Retorno<strong>' + esc(meta.icon) + ' +' + formatNum(est) + (mult > 1 ? ' (' + mult + 'x)' : '') + '</strong></div>' +
          '</div>';

      if (march) {
        const info = getMarchMotion(march, now);
        if (info.phase === 'ready') {
          html += '<button type="button" class="ts-we-btn green full" id="ts-we-mcol">Recolher ' + esc(meta.icon) + ' +' + formatNum(march.yieldAmount) + '</button>';
        } else {
          html += '<div style="text-align:center;font-size:12px;color:#fde68a;padding:6px 0;"><strong id="ts-we-mrem">' + esc(phaseLabel(march, info)) + '</strong></div>';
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

    // Modal de Incursão
    const pPower = getPlayerAttackPower();
    const mult = getLiveOpsMult('saque_dobro');
    const goldRwd = Math.round(spot.gold * mult);
    const bonusRwd = Math.round(spot.bonusAmt * mult);
    const bMeta = RES_LABELS[spot.bonusRes] || RES_LABELS.wood;
    const ratio = pPower / Math.max(1, spot.power);
    const oddsCls = ratio >= 0.9 ? 'high' : (ratio >= 0.65 ? 'mid' : 'low');
    const oddsTxt = ratio >= 0.9 ? 'Vitória Alta' : (ratio >= 0.65 ? 'Equilibrada' : 'Arriscada');

    let html =
      '<div class="ts-we-card monster">' +
        '<div class="ts-we-mhead">' +
          '<div class="ts-we-mtitle">' + esc(spot.icon) + ' ' + esc(spot.name) + ' <span style="font-size:10.5px;color:#fca5a5;">Nv.' + spot.level + '</span></div>' +
          '<button type="button" class="ts-we-close" id="ts-we-close" aria-label="Fechar">✕</button>' +
        '</div>' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
          '<span class="ts-we-odds ' + oddsCls + '">' + oddsTxt + '</span>' +
          '<span style="font-size:10.5px;color:#cbd5e1;">Ida 3s · Duelo · Volta 3s</span>' +
        '</div>' +
        '<div class="ts-we-grid">' +
          '<div class="ts-we-stat">Poder inimigo<strong>⚔️ ' + formatNum(spot.power) + '</strong></div>' +
          '<div class="ts-we-stat">Seu ataque<strong>🛡️ ' + formatNum(pPower) + '</strong></div>' +
          '<div class="ts-we-stat">Ouro<strong>🪙 +' + formatNum(goldRwd) + '</strong></div>' +
          '<div class="ts-we-stat">Extra<strong>' + esc(bMeta.icon) + ' +' + formatNum(bonusRwd) + '</strong></div>' +
        '</div>';

    if (march) {
      const info = getMarchMotion(march, now);
      html += '<div style="text-align:center;font-size:12px;color:#fca5a5;padding:6px 0;"><strong id="ts-we-mrem">' + esc(phaseLabel(march, info)) + '</strong></div>';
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

  function squadClassForPhase(m, info) {
    const mode = info.phase === 'acting'
      ? (m.type === 'raid' ? 'fighting' : 'working')
      : (info.phase === 'outbound' || info.phase === 'returning' ? 'walking' : '');
    return 'ts-we-squad ' + (m.type === 'raid' ? 'raid' : 'gather') + (mode ? ' ' + mode : '');
  }

  function trailCoords(info) {
    if (info.phase === 'outbound') {
      return { x1: ORIGIN.x, y1: ORIGIN.y, x2: info.stand.x, y2: info.stand.y };
    }
    if (info.phase === 'returning') {
      return { x1: ORIGIN.x, y1: ORIGIN.y, x2: info.x, y2: info.y };
    }
    return { x1: ORIGIN.x, y1: ORIGIN.y, x2: info.stand.x, y2: info.stand.y };
  }

  function render() {
    if (!ensureFrameAndElements()) return;
    const now = Date.now();

    let svgLines = '';
    let squadsHtml = '';
    for (let i = 0; i < state.marches.length; i++) {
      const m = state.marches[i];
      const info = getMarchMotion(m, now);
      if (info.phase === 'ready') continue; // Pelotão já entrou de volta no Castelo!

      const tc = trailCoords(info);
      svgLines += '<line class="ts-we-trail ' + (m.type === 'raid' ? 'raid ' : '') + info.phase + '" data-we-trail="' + esc(m.id) + '" ' +
        'x1="' + tc.x1.toFixed(1) + '" y1="' + tc.y1.toFixed(1) + '" x2="' + tc.x2.toFixed(1) + '" y2="' + tc.y2.toFixed(1) + '" />';

      const carryIcon = m.type === 'raid'
        ? '🧰'
        : ((RES_LABELS[m.res] && RES_LABELS[m.res].icon) || '🧰');
      const lootBadge = info.carrying
        ? '<span class="ts-we-loot-carry" data-we-carry="' + esc(m.id) + '">' + esc(carryIcon) + '</span>'
        : '';

      squadsHtml +=
        '<div class="' + squadClassForPhase(m, info) + '" data-we-squad="' + esc(m.id) + '" data-we-phase="' + info.phase + '" style="left:' + info.x.toFixed(2) + '%;top:' + info.y.toFixed(2) + '%;">' +
          '<div class="ts-we-sq-shadow"></div>' +
          '<div class="ts-we-sq-flip' + (info.dir < 0 ? ' left' : '') + '" data-we-flip="' + esc(m.id) + '">' +
            SQUAD_SVG +
          '</div>' +
          lootBadge +
        '</div>';
    }

    let pinsHtml = '';
    for (let i = 0; i < SPOTS.length; i++) {
      const s = SPOTS[i];
      const march = findMarchForSpot(s.id);
      const respawnAt = getSpotRespawnAt(s.id);
      const onCd = !march && respawnAt > now;
      const info = march ? getMarchMotion(march, now) : null;
      const isReady = !!info && march.type === 'gather' && info.phase === 'ready';
      const isBusy = !!march && !isReady;
      const remSec = info ? info.remSec : (onCd ? Math.max(0, (respawnAt - now) / 1000) : 0);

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
        ? '<div class="ts-we-pbar"><div class="ts-we-pfill ' + (march.type === 'raid' ? 'raid' : '') + '" data-we-pfill="' + esc(s.id) + '" style="width:' + info.progress.toFixed(1) + '%;"></div></div>'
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
      squadsHtml;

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
        const info = getMarchMotion(m, now);
        const isReady = m.type === 'gather' && info.phase === 'ready';
        const fillCls = m.type === 'raid' ? 'raid' : (info.phase === 'outbound' ? 'outbound' : '');

        listHtml +=
          '<div class="ts-we-strip-row">' +
            '<span>' + esc(m.icon) + '</span>' +
            '<span class="ts-we-strip-name">' + esc(m.spotName) + '</span>' +
            '<div class="ts-we-strip-track"><div class="ts-we-strip-fill ' + fillCls + '" data-we-sfill="' + esc(m.id) + '" style="width:' + info.progress.toFixed(1) + '%;"></div></div>' +
            (isReady
              ? '<button type="button" class="ts-we-btn green xs" data-we-collect="' + esc(m.id) + '">Recolher</button>'
              : '<span class="ts-we-strip-timer" data-we-stimer="' + esc(m.id) + '">' + esc(phaseLabel(m, info)) + '</span>') +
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

  function updateMotionFrame() {
    if (!layerEl || !layerEl.isConnected || !stripEl || !stripEl.isConnected) return false;
    const now = Date.now();
    let needsFullRender = false;
    let hasWalking = false;

    for (let i = 0; i < state.marches.length; i++) {
      const m = state.marches[i];
      const info = getMarchMotion(m, now);

      if (m.type === 'raid' && ((!m.resolved && now >= m.actionEndsAt) || now >= m.returnEndsAt)) {
        needsFullRender = true;
        break;
      }

      const sq = findByDataAttr(layerEl, 'data-we-squad', m.id);
      if (sq && sq.getAttribute('data-we-phase') !== info.phase) {
        needsFullRender = true;
        break;
      }
      if (!sq && info.phase !== 'ready') {
        needsFullRender = true;
        break;
      }

      if (info.phase === 'outbound' || info.phase === 'returning') {
        hasWalking = true;
        if (now - (lastDustAt[m.id] || 0) >= DUST_INTERVAL_MS) {
          lastDustAt[m.id] = now;
          spawnDustPuff(info.x, info.y, info.dir);
        }
      } else if (info.phase === 'acting') {
        const interval = m.type === 'raid' ? FIGHT_FX_INTERVAL_MS : WORK_FX_INTERVAL_MS;
        if (now - (lastActionFxAt[m.id] || 0) >= interval) {
          lastActionFxAt[m.id] = now;
          spawnWorkOrFightPulse(m, m.toX, m.toY);
        }
      }

      if (sq) {
        sq.style.left = info.x.toFixed(2) + '%';
        sq.style.top = info.y.toFixed(2) + '%';
        const fl = findByDataAttr(sq, 'data-we-flip', m.id);
        if (fl && fl.classList) {
          fl.classList.toggle('left', info.dir < 0);
        }
      }

      const tr = findByDataAttr(layerEl, 'data-we-trail', m.id);
      if (tr) {
        const tc = trailCoords(info);
        tr.setAttribute('x2', tc.x2.toFixed(1));
        tr.setAttribute('y2', tc.y2.toFixed(1));
      }

      const pl = findByDataAttr(layerEl, 'data-we-plbl', m.spotId);
      if (pl && info.phase !== 'ready') pl.textContent = formatDuration(info.remSec);
      const pf = findByDataAttr(layerEl, 'data-we-pfill', m.spotId);
      if (pf) pf.style.width = info.progress.toFixed(1) + '%';

      const st = findByDataAttr(stripEl, 'data-we-stimer', m.id);
      if (st) st.textContent = phaseLabel(m, info);
      const sf = findByDataAttr(stripEl, 'data-we-sfill', m.id);
      if (sf) sf.style.width = info.progress.toFixed(1) + '%';

      if (overlayEl && overlayEl.style.display === 'flex' && activeSpotId === m.spotId) {
        const rm = overlayEl.querySelector('#ts-we-mrem');
        if (rm) rm.textContent = phaseLabel(m, info);
        if (info.phase === 'ready' && m.type === 'gather') renderModal();
      }
    }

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
      return state.marches.some((m) => {
        const ph = getMarchMotion(m, Date.now()).phase;
        return ph === 'outbound' || ph === 'returning';
      });
    }

    return hasWalking;
  }

  function isWorldTabActive() {
    const t = document.getElementById('tab-world');
    return !!(t && t.classList.contains('active'));
  }

  function stopMotionLoop() {
    if (rafId !== null && typeof window.cancelAnimationFrame === 'function') {
      window.cancelAnimationFrame(rafId);
    }
    rafId = null;
  }

  function ensureMotionLoop() {
    if (rafId !== null || typeof window.requestAnimationFrame !== 'function') return;
    if (document.hidden || !isWorldTabActive()) return;
    const step = () => {
      rafId = null;
      if (document.hidden || !isWorldTabActive()) return;
      const keepGoing = updateMotionFrame();
      if (keepGoing) {
        rafId = window.requestAnimationFrame(step);
      }
    };
    rafId = window.requestAnimationFrame(step);
  }

  function tick() {
    processRaidsAndRespawns();
    if (!document.hidden && isWorldTabActive()) {
      ensureFrameAndElements();
      const walking = updateMotionFrame();
      if (walking) ensureMotionLoop();
    } else {
      stopMotionLoop();
    }
  }

  function handleWorldOpen() {
    ensureFrameAndElements();
    processRaidsAndRespawns();
    render();
    ensureMotionLoop();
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
        else stopMotionLoop();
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

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stopMotionLoop();
      else if (isWorldTabActive()) handleWorldOpen();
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
    tickTimer = setInterval(tick, 380);
  }

  window.TDS_WORLD_EXP = {
    __v3: true,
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
