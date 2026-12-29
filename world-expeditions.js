/* Trono de Sangue — Motor 2D HTML5 Canvas da Aba Mundo (world-expeditions.js)
 * 100% isolado: não altera game.js, extras.js ou outros módulos.
 *
 * Recursos:
 * - Substitui visualmente o mapa estático antigo e rótulos duplicados ("Dragão Nv.1", "0%")
 *   em #world-frame por um <canvas> 2D responsivo (60 FPS + devicePixelRatio).
 * - Mundo procedural 1600x1200 em cache offscreen + camadas animadas (rio, árvores balançando,
 *   sombras de nuvens, moinho girando, fogueira, tochas, dragão respirando/asas e brasas).
 * - Câmera interativa: arrastar com 1 dedo (inércia suave), pinça/roda para zoom e botões +, -, Centralizar.
 * - Movimentação real por waypoints seguindo estradas de terra e a ponte de pedra (nunca cruza o rio).
 * - Pelotão de 3 soldados desenhado no Canvas com sombra, passos sincronizados ao deslocamento e poeira.
 * - Combate visual em tempo real no Canvas (5,6s a 7,6s): barras de HP animadas, investidas,
 *   cortes de espada, baforada de fogo do Dragão, screen shake na câmera, dano flutuante e chuva de moedas.
 * - Persistência segura em localStorage (trono_mundo_exp_v2) + aplicação segura em trono_de_sangue_v2.
 */
(function () {
  'use strict';

  if (window.TDS_WORLD_EXP && window.TDS_WORLD_EXP.__v4) return;

  const SAVE_KEY = 'trono_de_sangue_v2';
  const STORE_KEY = 'trono_mundo_exp_v2';
  const LEGACY_KEY = 'trono_mundo_exp_v1';
  const REOPEN_FLAG = 'ts_we_reopen_world';

  const STYLE_ID = 'ts-we-styles';
  const STAGE_ID = 'ts-we-stage';
  const CANVAS_ID = 'ts-we-canvas';
  const HUD_ID = 'ts-we-hud';
  const CONTROLS_ID = 'ts-we-controls';
  const OVERLAY_ID = 'ts-we-overlay';
  const TOAST_ID = 'ts-we-toast';

  const WORLD_W = 1600;
  const WORLD_H = 1200;
  const RIVER_HALF_W = 46;
  const BRIDGE_Y = 650;
  const BRIDGE_H = 64;
  const BRIDGE_X1 = 852;
  const BRIDGE_X2 = 1042;
  const CASTLE_POS = { x: 560, y: 880 };

  const MAX_MARCHES = 2;
  const MAX_PENDING = 5000000;
  const WALK_SPEED_PX_S = 168; // Velocidade nas estradas (gera ~3,2s a 6,8s conforme a distância)
  const MAX_PARTICLES = 180;
  const MAX_FLOATS = 36;
  const MAX_SLASHES = 18;
  const MAX_COINS = 42;
  const MAX_FLAMES = 64;

  const origSetItem = Storage.prototype.setItem;

  const RES_LABELS = {
    food:  { name: 'Comida',  icon: '🌾', color: '#facc15' },
    wood:  { name: 'Madeira', icon: '🪵', color: '#d97706' },
    stone: { name: 'Pedra',   icon: '🪨', color: '#cbd5e1' },
    iron:  { name: 'Ferro',   icon: '⛓️', color: '#94a3b8' },
    gold:  { name: 'Ouro',    icon: '🪙', color: '#fde047' }
  };

  // Curva do rio entre a margem oeste (Castelo, Floresta, Campo, Montanha, Bandidos)
  // e a margem leste (Mina, Forte Renegado, Covil do Dragão)
  function riverCenterX(y) {
    return 930 + Math.sin(y * 0.0046) * 115;
  }

  // Pontos principais do mapa 1600x1200 (todos longe da água, conectados pelas estradas)
  const SPOTS = [
    {
      id: 'res_wood', kind: 'resource', icon: '🌲', short: 'Floresta',
      name: 'Floresta (Madeira)', res: 'wood', level: 1, baseStock: 180,
      durationSec: 32, x: 255, y: 635, hitR: 64
    },
    {
      id: 'res_food', kind: 'resource', icon: '🌾', short: 'Campo',
      name: 'Campo (Comida)', res: 'food', level: 1, baseStock: 210,
      durationSec: 28, x: 330, y: 370, hitR: 66
    },
    {
      id: 'res_stone', kind: 'resource', icon: '🪨', short: 'Montanha',
      name: 'Montanha (Pedra)', res: 'stone', level: 2, baseStock: 240,
      durationSec: 45, x: 650, y: 205, hitR: 64
    },
    {
      id: 'res_iron', kind: 'resource', icon: '⛏️', short: 'Mina',
      name: 'Mina (Ferro)', res: 'iron', level: 3, baseStock: 220,
      durationSec: 60, x: 1265, y: 885, hitR: 64
    },
    {
      id: 'mob_west', kind: 'monster', icon: '⚔️', short: 'Bandidos',
      name: 'Acampamento Bandido', level: 2, power: 210,
      gold: 85, bonusRes: 'wood', bonusAmt: 110, respawnSec: 18,
      combatMs: 5600, x: 685, y: 470, hitR: 64
    },
    {
      id: 'mob_east', kind: 'monster', icon: '🛡️', short: 'Renegados',
      name: 'Forte Renegado', level: 4, power: 560,
      gold: 210, bonusRes: 'iron', bonusAmt: 160, respawnSec: 22,
      combatMs: 6500, x: 1375, y: 560, hitR: 68
    },
    {
      id: 'mob_dragon', kind: 'monster', icon: '🐉', short: 'Dragão',
      name: 'Covil do Dragão (Chefe)', level: 6, power: 980,
      gold: 480, bonusRes: 'stone', bonusAmt: 220, respawnSec: 28,
      combatMs: 7600, isBoss: true, x: 1305, y: 215, hitR: 78
    }
  ];

  // Waypoints exatos usados TANTO para desenhar as estradas quanto para mover os pelotões.
  // Os nós a leste atravessam obrigatoriamente a ponte em y=650 (x=840 -> 947 -> 1060).
  const ROUTE_DEFS = {
    res_wood: [
      { x: 560, y: 822 }, { x: 560, y: 685 }, { x: 438, y: 672 }, { x: 316, y: 642 }
    ],
    res_food: [
      { x: 560, y: 822 }, { x: 560, y: 685 }, { x: 488, y: 542 }, { x: 382, y: 414 }
    ],
    mob_west: [
      { x: 560, y: 822 }, { x: 560, y: 685 }, { x: 618, y: 600 }, { x: 642, y: 516 }
    ],
    res_stone: [
      { x: 560, y: 822 }, { x: 560, y: 685 }, { x: 618, y: 600 },
      { x: 572, y: 470 }, { x: 612, y: 344 }, { x: 652, y: 268 }
    ],
    res_iron: [
      { x: 560, y: 822 }, { x: 560, y: 685 }, { x: 705, y: 664 },
      { x: 840, y: 650 }, { x: 947, y: 650 }, { x: 1060, y: 650 },
      { x: 1155, y: 650 }, { x: 1192, y: 748 }, { x: 1222, y: 830 }
    ],
    mob_east: [
      { x: 560, y: 822 }, { x: 560, y: 685 }, { x: 705, y: 664 },
      { x: 840, y: 650 }, { x: 947, y: 650 }, { x: 1060, y: 650 },
      { x: 1155, y: 650 }, { x: 1252, y: 612 }, { x: 1314, y: 584 }
    ],
    mob_dragon: [
      { x: 560, y: 822 }, { x: 560, y: 685 }, { x: 705, y: 664 },
      { x: 840, y: 650 }, { x: 947, y: 650 }, { x: 1060, y: 650 },
      { x: 1155, y: 650 }, { x: 1195, y: 515 }, { x: 1226, y: 385 }, { x: 1256, y: 278 }
    ]
  };

  // Segmentos de estrada (sem duplicar o tronco comum no render)
  const ROAD_DRAW_PATHS = [
    [{ x: 560, y: 836 }, { x: 560, y: 685 }],
    [{ x: 560, y: 685 }, { x: 438, y: 672 }, { x: 316, y: 642 }, { x: 255, y: 635 }],
    [{ x: 560, y: 685 }, { x: 488, y: 542 }, { x: 382, y: 414 }, { x: 330, y: 370 }],
    [{ x: 560, y: 685 }, { x: 618, y: 600 }, { x: 642, y: 516 }, { x: 685, y: 470 }],
    [{ x: 618, y: 600 }, { x: 572, y: 470 }, { x: 612, y: 344 }, { x: 652, y: 268 }, { x: 650, y: 205 }],
    [{ x: 560, y: 685 }, { x: 705, y: 664 }, { x: 840, y: 650 }],
    [{ x: 1060, y: 650 }, { x: 1155, y: 650 }],
    [{ x: 1155, y: 650 }, { x: 1192, y: 748 }, { x: 1222, y: 830 }, { x: 1265, y: 885 }],
    [{ x: 1155, y: 650 }, { x: 1252, y: 612 }, { x: 1314, y: 584 }, { x: 1375, y: 560 }],
    [{ x: 1155, y: 650 }, { x: 1195, y: 515 }, { x: 1226, y: 385 }, { x: 1256, y: 278 }, { x: 1305, y: 215 }]
  ];

  // Pré-calcula polilinhas com comprimento acumulado para velocidade uniforme nas estradas
  const ROUTE_CACHE = Object.create(null);
  function buildPolyline(pts) {
    const cum = [0];
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
      const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      total += d;
      cum.push(total);
    }
    return { pts: pts, cum: cum, total: Math.max(1, total) };
  }

  Object.keys(ROUTE_DEFS).forEach((id) => {
    ROUTE_CACHE[id] = buildPolyline(ROUTE_DEFS[id]);
  });

  function samplePolyline(poly, dist) {
    if (!poly || !poly.pts.length) return { x: CASTLE_POS.x, y: CASTLE_POS.y, tx: 1, ty: 0 };
    const clamped = Math.max(0, Math.min(poly.total, dist));
    let i = 1;
    while (i < poly.cum.length - 1 && poly.cum[i] < clamped) i++;
    const a = poly.pts[i - 1];
    const b = poly.pts[i];
    const segLen = Math.max(0.0001, poly.cum[i] - poly.cum[i - 1]);
    const t = Math.max(0, Math.min(1, (clamped - poly.cum[i - 1]) / segLen));
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const inv = 1 / (Math.hypot(dx, dy) || 1);
    return {
      x: a.x + dx * t,
      y: a.y + dy * t,
      tx: dx * inv,
      ty: dy * inv
    };
  }

  function routeTravelMs(spotId) {
    const poly = ROUTE_CACHE[spotId];
    const len = poly ? poly.total : 600;
    return Math.round(Math.max(3200, Math.min(6800, (len / WALK_SPEED_PX_S) * 1000)));
  }

  // Estado e referências de runtime
  let state = null;
  let frameEl = null;
  let stageEl = null;
  let canvasEl = null;
  let ctx = null;
  let terrainCanvas = null;
  let hudEl = null;
  let controlsEl = null;
  let overlayEl = null;
  let toastEl = null;
  let toastTimer = null;
  let resizeObserver = null;
  let tabObserver = null;
  let rafId = null;
  let lastFrameTs = 0;
  let simTime = 0;
  let hudSyncAcc = 0;
  let viewW = 360;
  let viewH = 480;
  let dpr = 1;
  let activeModal = null; // { kind: 'spot'|'castle', spotId }
  let selectedGuards = 1;
  let nextSeq = 1;
  let lastHudSig = '';
  let explorePulse = 0; // 0..1 anel dourado de "Explorar Região"
  let hasCenteredInitial = false;

  // Câmera interativa (coordenada central do mundo na tela + zoom + inércia + screen shake)
  const cam = {
    x: CASTLE_POS.x,
    y: CASTLE_POS.y - 45,
    zoom: 0.72,
    minZoom: 0.45,
    maxZoom: 1.85,
    vx: 0,
    vy: 0,
    targetX: null,
    targetY: null,
    targetZoom: null,
    shakeMag: 0,
    shakeTime: 0,
    shakeDur: 0.25
  };

  // Controle de gestos (1 dedo pan, 2 dedos pinça, toque curto hit-test)
  const gesture = {
    pointers: new Map(),
    isDragging: false,
    movedDist: 0,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    lastTime: 0,
    pinchDist: 0,
    pinchZoom: 0.72
  };

  // Listas de efeitos e cenário dinâmico (gerados proceduralmente)
  let trees = [];
  let clouds = [];
  let embers = [];
  let particles = [];
  let floats = [];
  let slashes = [];
  let coins = [];
  let flames = [];
  let combatRuntime = Object.create(null); // marchId -> { playerHp, enemyHp, enemyTrail, playerTrail, nextBeatAt, nextFireAt, lungeP, lungeE, hitFlashP, hitFlashE, beatIdx }
  let dustAcc = Object.create(null);
  let workAcc = Object.create(null);
  let squadDist = Object.create(null);
  let spotFlash = Object.create(null);

  // =========================================================
  // UTILITÁRIOS SEGUROS
  // =========================================================
  function safeInt(v, fallback, minVal, maxVal) {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    let out = Math.floor(n);
    if (minVal !== undefined && out < minVal) out = minVal;
    if (maxVal !== undefined && out > maxVal) out = maxVal;
    return out;
  }

  function clamp(v, minV, maxV) {
    return Math.max(minV, Math.min(maxV, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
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

  function hashRand(seed) {
    let s = (seed >>> 0) || 1;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function roundRectPath(c, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rr, y);
    c.arcTo(x + w, y, x + w, y + h, rr);
    c.arcTo(x + w, y + h, x, y + h, rr);
    c.arcTo(x, y + h, x, y, rr);
    c.arcTo(x, y, x + w, y, rr);
    c.closePath();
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

  function getSpotLevel(spot) {
    const bonus = safeInt(state && state.exploreBonus && state.exploreBonus[spot.id], 0, 0, 3);
    return spot.level + bonus;
  }

  function getSpotStock(spot) {
    if (!spot || spot.kind !== 'resource') return 0;
    const saved = state && state.spotStocks && state.spotStocks[spot.id];
    const bonus = safeInt(state && state.exploreBonus && state.exploreBonus[spot.id], 0, 0, 3);
    const maxStock = Math.round(spot.baseStock * (1 + bonus * 0.25));
    return (typeof saved === 'number' && Number.isFinite(saved) && saved >= 0) ? saved : maxStock;
  }

  function getSpotRespawnAt(spotId) {
    const t = state && state.respawns && state.respawns[spotId];
    return (typeof t === 'number' && Number.isFinite(t)) ? t : 0;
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

  function computeGatherYield(spot, guards) {
    const stock = getSpotStock(spot);
    const total = Math.max(1, getTotalTroops());
    const bonus = safeInt(state && state.exploreBonus && state.exploreBonus[spot.id], 0, 0, 3);
    const maxStock = Math.round(spot.baseStock * (1 + bonus * 0.25));
    const carryPerGuard = Math.max(12, Math.round(maxStock / Math.max(6, Math.min(total, 16))));
    const raw = Math.min(stock, Math.max(20, guards * carryPerGuard));
    return Math.round(raw * getLiveOpsMult('saque_dobro'));
  }

  function findMarchForSpot(spotId) {
    for (let i = 0; i < state.marches.length; i++) {
      if (state.marches[i].spotId === spotId) return state.marches[i];
    }
    return null;
  }

  // =========================================================
  // PERSISTÊNCIA & COMPATIBILIDADE DE MARCHAS
  // =========================================================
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

  function normalizeMarch(m) {
    const spot = getSpotById(m.spotId);
    const travelMs = routeTravelMs(m.spotId);
    const startedAt = Number(m.startedAt) || Date.now();
    const legacyEnd = Number(m.endsAt) || (startedAt + travelMs + 10000);

    let arriveAt = Number(m.arriveAt);
    let actionEndsAt = Number(m.actionEndsAt);
    let returnEndsAt = Number(m.returnEndsAt);

    if (!Number.isFinite(arriveAt) || !Number.isFinite(actionEndsAt) || !Number.isFinite(returnEndsAt)) {
      if (m.type === 'raid') {
        const fightMs = spot && spot.combatMs ? spot.combatMs : 6000;
        arriveAt = startedAt + travelMs;
        actionEndsAt = arriveAt + fightMs;
        returnEndsAt = actionEndsAt + travelMs;
      } else {
        arriveAt = Math.min(legacyEnd, startedAt + travelMs);
        actionEndsAt = Math.max(arriveAt, legacyEnd - travelMs);
        returnEndsAt = Math.max(actionEndsAt + travelMs, legacyEnd);
      }
    }

    const pPow = safeInt(m.playerPower, 240, 1);
    const ePow = safeInt(m.enemyPower, spot ? spot.power : 210, 1);
    let won = m.won === undefined || m.won === null ? null : !!m.won;
    if (m.type === 'raid' && won === null) {
      const ratio = pPow / Math.max(1, ePow);
      const seedVal = ((safeInt(m.combatSeed, startedAt, 1) % 1000) / 1000);
      won = ratio >= 0.82 || (ratio >= 0.56 && seedVal < ratio * 0.9);
    }

    return Object.assign({}, m, {
      startedAt: startedAt,
      arriveAt: arriveAt,
      actionEndsAt: actionEndsAt,
      returnEndsAt: returnEndsAt,
      endsAt: returnEndsAt,
      playerPower: pPow,
      enemyPower: ePow,
      combatSeed: safeInt(m.combatSeed, (startedAt % 999983) + 17, 1),
      resolved: !!m.resolved,
      won: won
    });
  }

  function defaultState() {
    return {
      version: 4,
      marches: [],
      spotStocks: {},
      exploreBonus: {},
      respawns: {},
      pendingLoot: { food: 0, wood: 0, stone: 0, iron: 0, gold: 0 },
      stats: { gathers: 0, raidsWon: 0, explores: 0 },
      lastExploreAt: 0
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
        raidsWon: safeInt(loaded.stats && loaded.stats.raidsWon, 0, 0),
        explores: safeInt(loaded.stats && loaded.stats.explores, 0, 0)
      };
      base.spotStocks = (loaded.spotStocks && typeof loaded.spotStocks === 'object') ? loaded.spotStocks : {};
      base.exploreBonus = (loaded.exploreBonus && typeof loaded.exploreBonus === 'object') ? loaded.exploreBonus : {};
      base.respawns = (loaded.respawns && typeof loaded.respawns === 'object') ? loaded.respawns : {};
      base.lastExploreAt = safeInt(loaded.lastExploreAt, 0, 0);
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

      // Protege contra sobrescrita imediata do loop de 1s do game.js antes do reload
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

  function getMarchMotion(m, now) {
    const poly = ROUTE_CACHE[m.spotId] || ROUTE_CACHE.res_wood;
    const spot = getSpotById(m.spotId) || SPOTS[0];

    if (now < m.arriveAt) {
      const dur = Math.max(1, m.arriveAt - m.startedAt);
      const t = clamp((now - m.startedAt) / dur, 0, 1);
      const s = samplePolyline(poly, t * poly.total);
      return {
        phase: 'outbound',
        x: s.x,
        y: s.y,
        dir: s.tx >= -0.08 ? 1 : -1,
        progress: t * 100,
        remSec: Math.max(0, (m.arriveAt - now) / 1000),
        carrying: false,
        dist: t * poly.total,
        poly: poly,
        spot: spot
      };
    }

    if (now < m.actionEndsAt) {
      const dur = Math.max(1, m.actionEndsAt - m.arriveAt);
      const t = clamp((now - m.arriveAt) / dur, 0, 1);
      const endPt = poly.pts[poly.pts.length - 1];
      return {
        phase: 'acting',
        x: endPt.x,
        y: endPt.y,
        dir: spot.x >= endPt.x ? 1 : -1,
        progress: t * 100,
        remSec: Math.max(0, (m.actionEndsAt - now) / 1000),
        carrying: false,
        dist: poly.total,
        poly: poly,
        spot: spot
      };
    }

    if (now < m.returnEndsAt) {
      const dur = Math.max(1, m.returnEndsAt - m.actionEndsAt);
      const t = clamp((now - m.actionEndsAt) / dur, 0, 1);
      const d = (1 - t) * poly.total;
      const s = samplePolyline(poly, d);
      const carrying = m.type === 'gather' || (m.type === 'raid' && m.won !== false);
      return {
        phase: 'returning',
        x: s.x,
        y: s.y,
        dir: -s.tx >= -0.08 ? 1 : -1,
        progress: t * 100,
        remSec: Math.max(0, (m.returnEndsAt - now) / 1000),
        carrying: carrying,
        dist: poly.total + t * poly.total,
        poly: poly,
        spot: spot
      };
    }

    return {
      phase: 'ready',
      x: CASTLE_POS.x,
      y: CASTLE_POS.y - 46,
      dir: 1,
      progress: 100,
      remSec: 0,
      carrying: false,
      dist: poly.total * 2,
      poly: poly,
      spot: spot
    };
  }

  // =========================================================
  // AÇÕES DE EXPEDIÇÃO / INCURSÃO / EXPLORAÇÃO
  // =========================================================
  function startGather(spotId, guards) {
    const spot = getSpotById(spotId);
    if (!spot || spot.kind !== 'resource') return;
    if (getSpotRespawnAt(spot.id) > Date.now()) {
      showToast('Este recurso ainda está se regenerando.', 'err');
      return;
    }
    if (state.marches.length >= MAX_MARCHES) {
      showToast('Limite de ' + MAX_MARCHES + ' marchas simultâneas atingido!', 'err');
      return;
    }
    if (findMarchForSpot(spot.id)) {
      showToast('Já existe um pelotão neste local.', 'err');
      return;
    }
    const avail = getAvailableGuards();
    if (avail <= 0) {
      showToast('Sem guardas livres! Recrute no Quartel ou aguarde o retorno.', 'err');
      return;
    }

    const count = Math.max(1, Math.min(avail, safeInt(guards, avail, 1)));
    const yieldAmt = computeGatherYield(spot, count);
    const rawYield = Math.min(getSpotStock(spot), Math.round(yieldAmt / getLiveOpsMult('saque_dobro')));
    const travelMs = routeTravelMs(spot.id);
    const now = Date.now();
    const arriveAt = now + travelMs;
    const actionEndsAt = arriveAt + spot.durationSec * 1000;
    const returnEndsAt = actionEndsAt + travelMs;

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
    showToast('Pelotão (' + count + 'g) marchando até ' + spot.short + ' (' + meta.icon + '+' + formatNum(yieldAmt) + ')', 'win');
    syncHud(true);
    ensureLoop();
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
      showToast('Já há uma incursão em andamento neste alvo.', 'err');
      return;
    }
    const pPower = getPlayerAttackPower();
    if (pPower <= 0) {
      showToast('Recrute tropas no Quartel antes de atacar!', 'err');
      return;
    }

    const lv = getSpotLevel(spot);
    const enemyPow = Math.round(spot.power * (1 + (lv - spot.level) * 0.14));
    const mult = getLiveOpsMult('saque_dobro');
    const goldReward = Math.round(spot.gold * (1 + (lv - spot.level) * 0.22) * mult);
    const bonusReward = Math.round(spot.bonusAmt * (1 + (lv - spot.level) * 0.18) * mult);
    const combatSeed = (Date.now() % 999983) + nextSeq * 131;
    const ratio = pPower / Math.max(1, enemyPow);
    const won = ratio >= 0.82 || (ratio >= 0.56 && ((combatSeed % 1000) / 1000) < ratio * 0.9);
    const travelMs = routeTravelMs(spot.id);
    const fightMs = spot.combatMs || 6200;
    const now = Date.now();

    state.marches.push({
      id: 'r_' + now + '_' + (nextSeq++),
      type: 'raid',
      spotId: spot.id,
      spotName: spot.short,
      icon: spot.icon,
      playerPower: pPower,
      enemyPower: enemyPow,
      gold: goldReward,
      bonusRes: spot.bonusRes,
      bonusAmt: bonusReward,
      combatSeed: combatSeed,
      startedAt: now,
      arriveAt: now + travelMs,
      actionEndsAt: now + travelMs + fightMs,
      returnEndsAt: now + travelMs + fightMs + travelMs,
      endsAt: now + travelMs + fightMs + travelMs,
      resolved: false,
      won: won
    });
    saveState();
    closeModal();
    showToast('Incursão enviada contra ' + spot.short + '! Acompanhe no mapa.', 'win');
    syncHud(true);
    ensureLoop();
  }

  function exploreRegion() {
    const now = Date.now();
    const cdLeft = Math.max(0, 10000 - (now - safeInt(state.lastExploreAt, 0, 0)));
    if (cdLeft > 0) {
      showToast('Aguarde ' + Math.ceil(cdLeft / 1000) + 's para explorar novamente.', 'err');
      return;
    }

    state.lastExploreAt = now;
    state.stats.explores = safeInt(state.stats.explores, 0, 0) + 1;
    let refreshed = 0;

    SPOTS.forEach((s) => {
      if (findMarchForSpot(s.id)) return;
      if (s.kind === 'resource') {
        const curB = safeInt(state.exploreBonus[s.id], 0, 0, 3);
        const nextB = (curB + 1) % 3;
        state.exploreBonus[s.id] = nextB;
        state.spotStocks[s.id] = Math.round(s.baseStock * (1 + nextB * 0.25));
        delete state.respawns[s.id];
        refreshed++;
      } else if (getSpotRespawnAt(s.id) > now) {
        delete state.respawns[s.id];
        refreshed++;
      }
    });

    explorePulse = 1;
    saveState();
    showToast('Região explorada! ' + refreshed + ' locais renovados com novos bônus.', 'win');
    spawnRingSparks(CASTLE_POS.x, CASTLE_POS.y - 20, '#fde047', 16);
    syncHud(true);
    ensureLoop();
  }

  function collectReadyGather(marchId) {
    const idx = state.marches.findIndex((m) => m.id === marchId);
    if (idx < 0) return;
    const m = state.marches[idx];
    if (m.type !== 'gather' || Date.now() < m.returnEndsAt) return;
    finishGatherArrival(idx, m);
  }

  function finishGatherArrival(idx, m) {
    addPendingLoot(m.res, m.yieldAmount);
    state.stats.gathers = safeInt(state.stats.gathers, 0, 0) + 1;
    const spot = getSpotById(m.spotId);
    if (spot && spot.kind === 'resource') {
      const left = Math.max(0, getSpotStock(spot) - safeInt(m.rawYield || m.yieldAmount, 0, 0));
      state.spotStocks[spot.id] = left;
      if (left <= 10) state.respawns[spot.id] = Date.now() + 20000;
    }
    state.marches.splice(idx, 1);
    cleanupMarchRuntime(m.id);
    saveState();

    const meta = RES_LABELS[m.res] || RES_LABELS.gold;
    spawnCoinExplosion(CASTLE_POS.x, CASTLE_POS.y - 36, 12);
    spawnFloat(CASTLE_POS.x, CASTLE_POS.y - 72, meta.icon + ' +' + formatNum(m.yieldAmount), meta.color, 1.15);
    showToast('Saque entregue no Castelo: ' + meta.icon + '+' + formatNum(m.yieldAmount) + '! Toque em Aplicar.', 'win');
    syncHud(true);
  }

  function cleanupMarchRuntime(id) {
    delete combatRuntime[id];
    delete dustAcc[id];
    delete workAcc[id];
    delete squadDist[id];
  }

  // =========================================================
  // EFEITOS, PARTÍCULAS & COMBATE EM TEMPO REAL
  // =========================================================
  function triggerShake(mag, durSec) {
    cam.shakeMag = Math.max(cam.shakeMag, mag || 6);
    cam.shakeDur = Math.max(0.16, durSec || 0.25);
    cam.shakeTime = cam.shakeDur;
  }

  function spawnParticle(x, y, vx, vy, r, color, life, gravity) {
    if (particles.length >= MAX_PARTICLES) particles.shift();
    particles.push({
      x: x, y: y, vx: vx, vy: vy, r: r,
      color: color, life: life, maxLife: life,
      gravity: gravity || 0
    });
  }

  function spawnFloat(x, y, text, color, scale) {
    if (floats.length >= MAX_FLOATS) floats.shift();
    floats.push({
      x: x, y: y, vy: -42, text: text,
      color: color || '#fde047', scale: scale || 1,
      life: 1.15, maxLife: 1.15
    });
  }

  function spawnSlash(x, y, dir, color) {
    if (slashes.length >= MAX_SLASHES) slashes.shift();
    slashes.push({ x: x, y: y, dir: dir || 1, color: color || '#fef08a', life: 0.24, maxLife: 0.24 });
  }

  function spawnRingSparks(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.2;
      const spd = 48 + Math.random() * 90;
      spawnParticle(x, y, Math.cos(a) * spd, Math.sin(a) * spd, 2.2 + Math.random() * 2.2, color, 0.35 + Math.random() * 0.25, 25);
    }
  }

  function spawnCoinExplosion(x, y, count) {
    for (let i = 0; i < count; i++) {
      if (coins.length >= MAX_COINS) coins.shift();
      const ang = -Math.PI * 0.18 - Math.random() * Math.PI * 0.64;
      const spd = 65 + Math.random() * 110;
      coins.push({
        x: x + (Math.random() - 0.5) * 14,
        y: y,
        vx: Math.cos(ang) * spd + (Math.random() - 0.5) * 40,
        vy: Math.sin(ang) * spd,
        groundY: y + 26 + Math.random() * 22,
        life: 1.25 + Math.random() * 0.45,
        maxLife: 1.7,
        spin: Math.random() * 6.28
      });
    }
  }

  function spawnDragonFire(fromX, fromY, toX, toY) {
    const dx = toX - fromX;
    const dy = toY - fromY;
    const baseAng = Math.atan2(dy, dx);
    const dist = Math.hypot(dx, dy);
    for (let i = 0; i < 14; i++) {
      if (flames.length >= MAX_FLAMES) flames.shift();
      const spread = (Math.random() - 0.5) * 0.36;
      const spd = (dist * 1.45) + Math.random() * 90;
      flames.push({
        x: fromX + (Math.random() - 0.5) * 6,
        y: fromY + (Math.random() - 0.5) * 6,
        vx: Math.cos(baseAng + spread) * spd,
        vy: Math.sin(baseAng + spread) * spd,
        r: 7 + Math.random() * 10,
        life: 0.34 + Math.random() * 0.22,
        maxLife: 0.56
      });
    }
  }

  function ensureCombatRuntime(m, now) {
    if (combatRuntime[m.id]) return combatRuntime[m.id];
    const dur = Math.max(1000, m.actionEndsAt - m.arriveAt);
    const elapsed = clamp((now - m.arriveAt) / dur, 0, 1);
    const endEnemy = m.won ? 0 : 0.28;
    const endPlayer = m.won ? 0.32 : 0.08;
    const rt = {
      playerHp: lerp(1, endPlayer, elapsed),
      enemyHp: lerp(1, endEnemy, elapsed),
      playerTrail: lerp(1, endPlayer, elapsed),
      enemyTrail: lerp(1, endEnemy, elapsed),
      nextBeatAt: now + 260,
      nextFireAt: now + 1150,
      lungeP: 0,
      lungeE: 0,
      hitFlashP: 0,
      hitFlashE: 0,
      beatIdx: 0
    };
    combatRuntime[m.id] = rt;
    return rt;
  }

  function resolveRaidOnce(m, now) {
    m.resolved = true;
    const spot = getSpotById(m.spotId);
    const x = spot ? spot.x : CASTLE_POS.x;
    const y = spot ? spot.y : CASTLE_POS.y;
    const rt = combatRuntime[m.id];

    if (m.won) {
      if (rt) { rt.enemyHp = 0; }
      if (spot) state.respawns[spot.id] = now + spot.respawnSec * 1000;
      triggerShake(9, 0.34);
      spawnCoinExplosion(x, y - 10, 18);
      spawnRingSparks(x, y - 8, '#fde047', 16);
      spawnFloat(x, y - 58, '🏆 VITÓRIA! +' + formatNum(m.gold) + ' Ouro', '#fde047', 1.28);
      showToast('Vitória contra ' + (spot ? spot.short : 'inimigo') + '! Pelotão voltando com o saque.', 'win');
      if (window.TDS_JUICE && typeof window.TDS_JUICE.shake === 'function') {
        try { window.TDS_JUICE.shake(document.getElementById(STAGE_ID)); } catch (_) {}
      }
    } else {
      if (rt) { rt.playerHp = Math.max(0.08, rt.playerHp); }
      triggerShake(6, 0.24);
      spawnRingSparks(x - 16, y, '#f87171', 12);
      spawnFloat(x, y - 52, '🛡️ RECUADA!', '#fca5a5', 1.2);
      showToast('Derrota contra ' + (spot ? spot.short : 'inimigo') + '. Recuando ao Castelo.', 'err');
    }
    spotFlash[m.spotId] = 0.6;
  }

  function updateSimulation(dt, now) {
    let dirty = false;

    if (explorePulse > 0) explorePulse = Math.max(0, explorePulse - dt * 0.9);

    // Atualiza câmeras (inércia e transições suaves)
    if (cam.targetX !== null && cam.targetY !== null) {
      const k = 1 - Math.exp(-dt * 8.5);
      cam.x = lerp(cam.x, cam.targetX, k);
      cam.y = lerp(cam.y, cam.targetY, k);
      if (cam.targetZoom !== null) cam.zoom = lerp(cam.zoom, cam.targetZoom, k);
      if (Math.hypot(cam.targetX - cam.x, cam.targetY - cam.y) < 1 && (cam.targetZoom === null || Math.abs(cam.targetZoom - cam.zoom) < 0.004)) {
        cam.x = cam.targetX;
        cam.y = cam.targetY;
        if (cam.targetZoom !== null) cam.zoom = cam.targetZoom;
        cam.targetX = null;
        cam.targetY = null;
        cam.targetZoom = null;
      }
      clampCamera();
    } else if (!gesture.isDragging && (Math.abs(cam.vx) > 2 || Math.abs(cam.vy) > 2)) {
      cam.x -= (cam.vx * dt) / cam.zoom;
      cam.y -= (cam.vy * dt) / cam.zoom;
      const damp = Math.pow(0.90, dt * 60);
      cam.vx *= damp;
      cam.vy *= damp;
      clampCamera();
    }

    if (cam.shakeTime > 0) cam.shakeTime = Math.max(0, cam.shakeTime - dt);

    // Atualiza marchas e combate
    const keepMarches = [];
    for (let i = 0; i < state.marches.length; i++) {
      const m = state.marches[i];
      const info = getMarchMotion(m, now);
      const spot = info.spot;

      if (info.phase === 'outbound' || info.phase === 'returning') {
        squadDist[m.id] = info.dist;
        dustAcc[m.id] = (dustAcc[m.id] || 0) + dt;
        if (dustAcc[m.id] >= 0.14) {
          dustAcc[m.id] = 0;
          const backX = -info.dir * (8 + Math.random() * 8);
          spawnParticle(info.x + backX, info.y + 8 + (Math.random() - 0.5) * 4, -info.dir * (10 + Math.random() * 14), -6 - Math.random() * 10, 3.2 + Math.random() * 3, 'rgba(214, 190, 146, 0.72)', 0.45 + Math.random() * 0.25, -4);
        }
      } else if (info.phase === 'acting') {
        if (m.type === 'gather') {
          workAcc[m.id] = (workAcc[m.id] || 0) + dt;
          if (workAcc[m.id] >= 0.72) {
            workAcc[m.id] = 0;
            const meta = RES_LABELS[m.res] || RES_LABELS.gold;
            spawnParticle(spot.x + (Math.random() - 0.5) * 18, spot.y - 12, (Math.random() - 0.5) * 28, -32 - Math.random() * 24, 2.8, meta.color, 0.55, 40);
          }
        } else if (m.type === 'raid') {
          const rt = ensureCombatRuntime(m, now);
          rt.lungeP = Math.max(0, rt.lungeP - dt * 3.8);
          rt.lungeE = Math.max(0, rt.lungeE - dt * 3.4);
          rt.hitFlashP = Math.max(0, rt.hitFlashP - dt * 4.5);
          rt.hitFlashE = Math.max(0, rt.hitFlashE - dt * 4.5);
          rt.playerTrail = lerp(rt.playerTrail, rt.playerHp, Math.min(1, dt * 3.2));
          rt.enemyTrail = lerp(rt.enemyTrail, rt.enemyHp, Math.min(1, dt * 3.2));

          const progress = clamp((now - m.arriveAt) / Math.max(1, m.actionEndsAt - m.arriveAt), 0, 1);
          const targetEnemy = lerp(1, m.won ? 0.05 : 0.28, progress);
          const targetPlayer = lerp(1, m.won ? 0.32 : 0.06, progress);

          if (now >= rt.nextBeatAt) {
            rt.nextBeatAt = now + 540 + (rt.beatIdx % 2) * 180;
            const playerTurn = rt.beatIdx % 2 === 0;
            rt.beatIdx++;
            const isCrit = (rt.beatIdx + m.combatSeed) % 3 === 0;

            if (playerTurn) {
              rt.lungeP = 1;
              rt.hitFlashE = 1;
              rt.enemyHp = Math.max(m.won ? 0.04 : 0.28, Math.min(rt.enemyHp, targetEnemy));
              const dmg = Math.max(18, Math.round((m.playerPower * (0.14 + Math.random() * 0.08)) * (isCrit ? 1.65 : 1)));
              spawnSlash(spot.x - 10, spot.y - 8, 1, isCrit ? '#fde047' : '#e0f2fe');
              spawnRingSparks(spot.x - 4, spot.y - 6, isCrit ? '#fde047' : '#fb923c', isCrit ? 10 : 6);
              spawnFloat(spot.x + (Math.random() - 0.5) * 28, spot.y - 36, (isCrit ? 'CRÍTICO! -' : '-') + dmg, isCrit ? '#fde047' : '#ffffff', isCrit ? 1.18 : 1.0);
              triggerShake(isCrit ? 5.5 : 3.2, 0.18);
              spotFlash[m.spotId] = 0.22;
            } else {
              rt.lungeE = 1;
              rt.hitFlashP = 1;
              rt.playerHp = Math.max(m.won ? 0.30 : 0.06, Math.min(rt.playerHp, targetPlayer));
              const dmg = Math.max(12, Math.round(m.enemyPower * (0.09 + Math.random() * 0.06)));
              spawnSlash(info.x + 8, info.y - 10, -1, '#f87171');
              spawnRingSparks(info.x + 6, info.y - 8, '#f87171', 5);
              spawnFloat(info.x + (Math.random() - 0.5) * 22, info.y - 36, '-' + dmg, '#fca5a5', 0.96);
              triggerShake(3.6, 0.18);
            }
          }

          // Baforada de fogo do Dragão no combate em tempo real
          if (spot.isBoss && now >= rt.nextFireAt) {
            rt.nextFireAt = now + 1750;
            spawnDragonFire(spot.x - 24, spot.y - 14, info.x, info.y - 8);
            spawnFloat(info.x, info.y - 54, '🔥 BAFORADA!', '#fb923c', 1.12);
            triggerShake(6.5, 0.28);
            rt.hitFlashP = 1;
          }
        }
      }

      if (m.type === 'raid' && !m.resolved && now >= m.actionEndsAt) {
        dirty = true;
        resolveRaidOnce(m, now);
      }

      if (m.type === 'raid' && m.resolved && now >= m.returnEndsAt) {
        dirty = true;
        if (m.won) {
          addPendingLoot('gold', m.gold);
          addPendingLoot(m.bonusRes, m.bonusAmt);
          state.stats.raidsWon = safeInt(state.stats.raidsWon, 0, 0) + 1;
          spawnCoinExplosion(CASTLE_POS.x, CASTLE_POS.y - 38, 16);
          const lootStr = formatLootSummary({ gold: m.gold, [m.bonusRes]: m.bonusAmt });
          spawnFloat(CASTLE_POS.x, CASTLE_POS.y - 76, lootStr, '#fde047', 1.15);
          showToast('Pelotão retornou com o saque! ' + lootStr, 'win');
        }
        cleanupMarchRuntime(m.id);
        continue;
      }

      if (m.type === 'gather' && now >= m.returnEndsAt) {
        // Entrega automática ao entrar no Castelo e libera o slot de marcha
        dirty = true;
        addPendingLoot(m.res, m.yieldAmount);
        state.stats.gathers = safeInt(state.stats.gathers, 0, 0) + 1;
        if (spot && spot.kind === 'resource') {
          const left = Math.max(0, getSpotStock(spot) - safeInt(m.rawYield || m.yieldAmount, 0, 0));
          state.spotStocks[spot.id] = left;
          if (left <= 10) state.respawns[spot.id] = now + 20000;
        }
        const meta = RES_LABELS[m.res] || RES_LABELS.gold;
        spawnCoinExplosion(CASTLE_POS.x, CASTLE_POS.y - 36, 12);
        spawnFloat(CASTLE_POS.x, CASTLE_POS.y - 74, meta.icon + ' +' + formatNum(m.yieldAmount), meta.color, 1.15);
        showToast('Pelotão retornou! ' + meta.icon + '+' + formatNum(m.yieldAmount) + ' pronto para Aplicar.', 'win');
        cleanupMarchRuntime(m.id);
        continue;
      }

      keepMarches.push(m);
    }
    state.marches = keepMarches;

    // Verifica respawns concluídos
    Object.keys(state.respawns).forEach((id) => {
      if (now >= state.respawns[id]) {
        dirty = true;
        delete state.respawns[id];
        const spot = getSpotById(id);
        if (spot && spot.kind === 'resource') {
          const bonus = safeInt(state.exploreBonus[id], 0, 0, 3);
          state.spotStocks[id] = Math.round(spot.baseStock * (1 + bonus * 0.25));
        }
      }
    });

    Object.keys(spotFlash).forEach((id) => {
      spotFlash[id] = Math.max(0, spotFlash[id] - dt * 2.5);
      if (spotFlash[id] <= 0) delete spotFlash[id];
    });

    // Atualiza sombras de nuvens
    for (let i = 0; i < clouds.length; i++) {
      const c = clouds[i];
      c.x += c.speed * dt;
      if (c.x - c.rx > WORLD_W + 120) {
        c.x = -c.rx - 100;
        c.y = 120 + Math.random() * (WORLD_H - 240);
      }
    }

    // Atualiza brasas no covil do Dragão
    for (let i = 0; i < embers.length; i++) {
      const e = embers[i];
      e.x += Math.sin(simTime * 2 + e.phase) * 14 * dt + e.vx * dt;
      e.y -= e.vy * dt;
      e.life -= dt;
      if (e.life <= 0) {
        e.x = 1215 + Math.random() * 230;
        e.y = 140 + Math.random() * 195;
        e.life = 1.6 + Math.random() * 2.2;
        e.maxLife = e.life;
      }
    }

    // Partículas gerais
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    // Chamas de dragão
    for (let i = flames.length - 1; i >= 0; i--) {
      const f = flames[i];
      f.life -= dt;
      if (f.life <= 0) { flames.splice(i, 1); continue; }
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.vx *= 0.96;
      f.vy *= 0.96;
      f.r += dt * 14;
    }

    // Cortes de espada
    for (let i = slashes.length - 1; i >= 0; i--) {
      slashes[i].life -= dt;
      if (slashes[i].life <= 0) slashes.splice(i, 1);
    }

    // Moedas pulando
    for (let i = coins.length - 1; i >= 0; i--) {
      const c = coins[i];
      c.life -= dt;
      if (c.life <= 0) { coins.splice(i, 1); continue; }
      c.vy += 320 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.spin += dt * 11;
      if (c.y > c.groundY) {
        c.y = c.groundY;
        c.vy *= -0.45;
        c.vx *= 0.68;
      }
    }

    // Números de dano / textos flutuantes
    for (let i = floats.length - 1; i >= 0; i--) {
      const f = floats[i];
      f.life -= dt;
      if (f.life <= 0) { floats.splice(i, 1); continue; }
      f.y += f.vy * dt;
      f.vy *= 0.94;
    }

    if (dirty) {
      saveState();
      syncHud(true);
      if (activeModal && overlayEl && overlayEl.style.display === 'flex') renderModal();
    } else {
      hudSyncAcc += dt;
      if (hudSyncAcc >= 0.45) {
        hudSyncAcc = 0;
        syncHud(false);
        if (activeModal && activeModal.kind === 'spot' && overlayEl && overlayEl.style.display === 'flex') {
          const mm = findMarchForSpot(activeModal.spotId);
          if (mm) {
            const mi = getMarchMotion(mm, now);
            const tEl = overlayEl.querySelector('#ts-we-mrem');
            const fEl = overlayEl.querySelector('#ts-we-mfill');
            const pEl = overlayEl.querySelector('#ts-we-mphase');
            if (tEl) tEl.textContent = formatDuration(mi.remSec);
            if (fEl) fEl.style.width = mi.progress.toFixed(1) + '%';
            if (pEl) {
              pEl.textContent = mi.phase === 'outbound'
                ? 'Marchando pelas estradas'
                : (mi.phase === 'acting' ? (mm.type === 'raid' ? 'Combate em andamento' : 'Coletando recursos') : (mi.phase === 'returning' ? 'Retornando ao Castelo' : 'Pronto'));
            }
          } else {
            const rsp = getSpotRespawnAt(activeModal.spotId);
            const tEl = overlayEl.querySelector('#ts-we-mresp');
            if (rsp > now && tEl) tEl.textContent = formatDuration((rsp - now) / 1000);
          }
        }
      }
    }
  }

  // =========================================================
  // CÂMERA (PAN, ZOOM, LIMITES)
  // =========================================================
  function computeMinZoom() {
    const zx = viewW / WORLD_W;
    const zy = viewH / WORLD_H;
    return Math.max(0.32, Math.max(zx, zy) * 0.92);
  }

  function clampCamera() {
    cam.minZoom = computeMinZoom();
    cam.zoom = clamp(cam.zoom, cam.minZoom, cam.maxZoom);
    const halfW = (viewW / 2) / cam.zoom;
    const halfH = (viewH / 2) / cam.zoom;
    if (halfW * 2 >= WORLD_W) cam.x = WORLD_W / 2;
    else cam.x = clamp(cam.x, halfW, WORLD_W - halfW);
    if (halfH * 2 >= WORLD_H) cam.y = WORLD_H / 2;
    else cam.y = clamp(cam.y, halfH, WORLD_H - halfH);
  }

  function centerOnCastle(smooth) {
    const z = clamp(viewW < 420 ? 0.62 : 0.72, computeMinZoom(), 1.15);
    const tx = CASTLE_POS.x + 80;
    const ty = CASTLE_POS.y - 120;
    if (smooth) {
      cam.vx = 0;
      cam.vy = 0;
      cam.targetX = tx;
      cam.targetY = ty;
      cam.targetZoom = z;
      ensureLoop();
    } else {
      cam.targetX = null;
      cam.targetY = null;
      cam.targetZoom = null;
      cam.zoom = z;
      cam.x = tx;
      cam.y = ty;
      clampCamera();
    }
  }

  function zoomBy(factor) {
    cam.targetX = cam.x;
    cam.targetY = cam.y;
    cam.targetZoom = clamp(cam.zoom * factor, computeMinZoom(), cam.maxZoom);
    ensureLoop();
  }

  function screenToWorld(clientX, clientY) {
    const rect = canvasEl.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      x: (sx - viewW / 2) / cam.zoom + cam.x,
      y: (sy - viewH / 2) / cam.zoom + cam.y
    };
  }

  function hitTestWorld(wx, wy) {
    // Testa nós de recurso e monstros com raio generoso para toque mobile
    for (let i = SPOTS.length - 1; i >= 0; i--) {
      const s = SPOTS[i];
      if (Math.hypot(wx - s.x, wy - (s.y - 6)) <= s.hitR) {
        return { kind: 'spot', spot: s };
      }
    }
    if (Math.hypot(wx - CASTLE_POS.x, wy - (CASTLE_POS.y - 10)) <= 84) {
      return { kind: 'castle' };
    }
    return null;
  }

  // =========================================================
  // TERRENO PROCEDURAL EM OFFSCREEN CANVAS (1600x1200)
  // =========================================================
  function generateDynamicProps() {
    const rand = hashRand(42077);
    trees = [];
    const forbidden = [
      { x: CASTLE_POS.x, y: CASTLE_POS.y, r: 145 },
      { x: 947, y: BRIDGE_Y, r: 130 }
    ].concat(SPOTS.map((s) => ({ x: s.x, y: s.y, r: s.id === 'res_wood' ? 84 : (s.isBoss ? 185 : 108) })));

    function tooCloseToRoad(x, y) {
      for (let p = 0; p < ROAD_DRAW_PATHS.length; p++) {
        const path = ROAD_DRAW_PATHS[p];
        for (let i = 1; i < path.length; i++) {
          const a = path[i - 1];
          const b = path[i];
          const abx = b.x - a.x;
          const aby = b.y - a.y;
          const t = clamp(((x - a.x) * abx + (y - a.y) * aby) / (abx * abx + aby * aby || 1), 0, 1);
          if (Math.hypot(x - (a.x + abx * t), y - (a.y + aby * t)) < 54) return true;
        }
      }
      return false;
    }

    for (let i = 0; i < 290; i++) {
      const tx = 40 + rand() * (WORLD_W - 80);
      const ty = 40 + rand() * (WORLD_H - 80);
      if (Math.abs(tx - riverCenterX(ty)) < RIVER_HALF_W + 42) continue;
      // Zona vulcânica sem árvores verdes perto do Dragão
      if (Math.hypot(tx - 1305, ty - 215) < 225) continue;
      let bad = false;
      for (let f = 0; f < forbidden.length; f++) {
        if (Math.hypot(tx - forbidden[f].x, ty - forbidden[f].y) < forbidden[f].r) { bad = true; break; }
      }
      if (bad || tooCloseToRoad(tx, ty)) continue;

      const inForest = Math.hypot(tx - 245, ty - 640) < 270;
      const scale = 0.72 + rand() * 0.56;
      const isPine = inForest || ty < 390 || rand() > 0.36;
      trees.push({
        x: tx, y: ty, scale: scale, pine: isPine,
        phase: rand() * Math.PI * 2,
        speed: 1.1 + rand() * 0.9,
        hue: inForest ? (rand() > 0.5 ? '#1c4427' : '#255432') : (isPine ? '#204a2b' : '#386b2d')
      });
    }
    // Árvores extras em volta do acampamento da Floresta
    for (let i = 0; i < 28; i++) {
      const a = (Math.PI * 2 * i) / 28 + rand() * 0.2;
      const d = 88 + rand() * 110;
      const tx = 255 + Math.cos(a) * d;
      const ty = 635 + Math.sin(a) * d * 0.85;
      if (tx < 25 || ty < 25 || ty > WORLD_H - 25 || tooCloseToRoad(tx, ty)) continue;
      trees.push({
        x: tx, y: ty, scale: 0.85 + rand() * 0.5, pine: true,
        phase: rand() * Math.PI * 2, speed: 1.2 + rand() * 0.7,
        hue: rand() > 0.5 ? '#163d22' : '#245230'
      });
    }
    trees.sort((a, b) => a.y - b.y);

    // Sombras de nuvens
    clouds = [
      { x: 260, y: 260, rx: 190, ry: 74, speed: 18, alpha: 0.14 },
      { x: 960, y: 510, rx: 240, ry: 90, speed: 13, alpha: 0.12 },
      { x: 1400, y: 890, rx: 205, ry: 78, speed: 16, alpha: 0.13 },
      { x: 520, y: 980, rx: 165, ry: 62, speed: 15, alpha: 0.11 }
    ];

    // Brasas perto do covil do Dragão
    embers = [];
    for (let i = 0; i < 26; i++) {
      const life = 1.4 + rand() * 2.4;
      embers.push({
        x: 1190 + rand() * 265,
        y: 120 + rand() * 220,
        vx: (rand() - 0.5) * 16,
        vy: 18 + rand() * 26,
        r: 1.5 + rand() * 2.4,
        life: rand() * life,
        maxLife: life,
        phase: rand() * 6.28
      });
    }
  }

  function buildTerrainCanvas() {
    if (typeof document === 'undefined') return null;
    const off = document.createElement('canvas');
    off.width = WORLD_W;
    off.height = WORLD_H;
    const c = off.getContext('2d');
    if (!c) return null;

    const rand = hashRand(918273);

    // 1. Base de grama medieval
    const bg = c.createLinearGradient(0, 0, WORLD_W, WORLD_H);
    bg.addColorStop(0, '#2d4c2a');
    bg.addColorStop(0.5, '#3b5c30');
    bg.addColorStop(1, '#263d26');
    c.fillStyle = bg;
    c.fillRect(0, 0, WORLD_W, WORLD_H);

    // 2. Manchas orgânicas de relevo e variação de grama
    for (let i = 0; i < 160; i++) {
      const x = rand() * WORLD_W;
      const y = rand() * WORLD_H;
      const rx = 55 + rand() * 140;
      const ry = 40 + rand() * 95;
      c.fillStyle = i % 3 === 0 ? 'rgba(89, 128, 56, 0.2)' : (i % 3 === 1 ? 'rgba(28, 49, 25, 0.22)' : 'rgba(110, 124, 58, 0.12)');
      c.beginPath();
      c.ellipse(x, y, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
      c.fill();
    }

    // 3. Bioma agrícola (Campo SW-NW)
    const farmG = c.createRadialGradient(330, 370, 30, 330, 370, 210);
    farmG.addColorStop(0, 'rgba(161, 130, 62, 0.42)');
    farmG.addColorStop(1, 'rgba(161, 130, 62, 0)');
    c.fillStyle = farmG;
    c.beginPath();
    c.arc(330, 370, 210, 0, Math.PI * 2);
    c.fill();

    // 4. Planalto rochoso (Montanha Norte)
    const rockG = c.createRadialGradient(650, 200, 35, 650, 200, 220);
    rockG.addColorStop(0, 'rgba(100, 106, 114, 0.65)');
    rockG.addColorStop(0.6, 'rgba(78, 86, 92, 0.38)');
    rockG.addColorStop(1, 'rgba(78, 86, 92, 0)');
    c.fillStyle = rockG;
    c.beginPath();
    c.arc(650, 200, 220, 0, Math.PI * 2);
    c.fill();

    // 5. Terreno de ferro (Mina SE)
    const ironG = c.createRadialGradient(1275, 895, 30, 1275, 895, 220);
    ironG.addColorStop(0, 'rgba(76, 72, 74, 0.72)');
    ironG.addColorStop(1, 'rgba(76, 72, 74, 0)');
    c.fillStyle = ironG;
    c.beginPath();
    c.arc(1275, 895, 220, 0, Math.PI * 2);
    c.fill();

    // 6. Cratera vulcânica (Covil do Dragão NE)
    const volG = c.createRadialGradient(1305, 215, 20, 1305, 215, 285);
    volG.addColorStop(0, '#361a14');
    volG.addColorStop(0.45, '#422821');
    volG.addColorStop(0.75, 'rgba(62, 48, 38, 0.65)');
    volG.addColorStop(1, 'rgba(62, 48, 38, 0)');
    c.fillStyle = volG;
    c.beginPath();
    c.arc(1305, 215, 285, 0, Math.PI * 2);
    c.fill();

    // 7. Clareira escura da Floresta
    const forG = c.createRadialGradient(255, 635, 30, 255, 635, 245);
    forG.addColorStop(0, 'rgba(20, 48, 25, 0.6)');
    forG.addColorStop(1, 'rgba(20, 48, 25, 0)');
    c.fillStyle = forG;
    c.beginPath();
    c.arc(255, 635, 245, 0, Math.PI * 2);
    c.fill();

    // 8. Textura fina de grama e pedrinhas
    for (let i = 0; i < 1600; i++) {
      const gx = rand() * WORLD_W;
      const gy = rand() * WORLD_H;
      const inAsh = Math.hypot(gx - 1305, gy - 215) < 220;
      c.fillStyle = inAsh ? 'rgba(110, 62, 42, 0.28)' : (i % 2 === 0 ? 'rgba(154, 198, 92, 0.22)' : 'rgba(24, 42, 20, 0.25)');
      c.fillRect(gx, gy, 2.5, 5);
    }

    // 9. Pátio em volta do Castelo
    const yard = c.createRadialGradient(CASTLE_POS.x, CASTLE_POS.y, 35, CASTLE_POS.x, CASTLE_POS.y, 138);
    yard.addColorStop(0, 'rgba(138, 122, 92, 0.85)');
    yard.addColorStop(0.7, 'rgba(110, 98, 72, 0.45)');
    yard.addColorStop(1, 'rgba(110, 98, 72, 0)');
    c.fillStyle = yard;
    c.beginPath();
    c.arc(CASTLE_POS.x, CASTLE_POS.y, 138, 0, Math.PI * 2);
    c.fill();

    // 10. Leito e margens do Rio
    function traceRiverPath(offsetX) {
      c.beginPath();
      for (let y = -40; y <= WORLD_H + 40; y += 16) {
        const rx = riverCenterX(y) + (offsetX || 0);
        if (y === -40) c.moveTo(rx, y);
        else c.lineTo(rx, y);
      }
    }
    c.lineCap = 'round';
    c.lineJoin = 'round';

    // Margem arenosa/barro
    traceRiverPath(0);
    c.strokeStyle = '#6c6244';
    c.lineWidth = (RIVER_HALF_W + 17) * 2;
    c.stroke();

    // Borda rasa da água
    traceRiverPath(0);
    c.strokeStyle = '#2d7080';
    c.lineWidth = (RIVER_HALF_W + 4) * 2;
    c.stroke();

    // Canal profundo
    traceRiverPath(0);
    c.strokeStyle = '#184e63';
    c.lineWidth = (RIVER_HALF_W - 10) * 2;
    c.stroke();

    // Pedras decorativas nas margens
    for (let y = 20; y < WORLD_H; y += 46) {
      if (Math.abs(y - BRIDGE_Y) < 62) continue;
      const side = rand() > 0.5 ? 1 : -1;
      const px = riverCenterX(y) + side * (RIVER_HALF_W + 12 + rand() * 14);
      c.fillStyle = rand() > 0.5 ? '#78716c' : '#57534e';
      c.beginPath();
      c.ellipse(px, y, 5 + rand() * 7, 3.5 + rand() * 4, rand(), 0, Math.PI * 2);
      c.fill();
    }

    // 11. Estradas de terra conectando Castelo, Ponte e todos os pontos
    function strokeRoads(color, width, dash) {
      c.save();
      c.strokeStyle = color;
      c.lineWidth = width;
      c.lineCap = 'round';
      c.lineJoin = 'round';
      if (dash) c.setLineDash(dash);
      for (let p = 0; p < ROAD_DRAW_PATHS.length; p++) {
        const path = ROAD_DRAW_PATHS[p];
        c.beginPath();
        c.moveTo(path[0].x, path[0].y);
        for (let i = 1; i < path.length; i++) c.lineTo(path[i].x, path[i].y);
        c.stroke();
      }
      c.restore();
    }
    strokeRoads('rgba(62, 42, 24, 0.55)', 36);
    strokeRoads('#8f6f47', 26);
    strokeRoads('#ab8858', 16);
    strokeRoads('rgba(196, 165, 114, 0.35)', 4, [10, 18]);

    // 12. Ponte de Pedra sobre o Rio (y = BRIDGE_Y)
    const bx = BRIDGE_X1;
    const by = BRIDGE_Y - BRIDGE_H / 2;
    const bw = BRIDGE_X2 - BRIDGE_X1;

    // Sombra da ponte na água
    c.fillStyle = 'rgba(0, 0, 0, 0.36)';
    c.fillRect(bx + 12, by + BRIDGE_H - 4, bw - 24, 16);

    // Pista de pedra
    const brG = c.createLinearGradient(0, by, 0, by + BRIDGE_H);
    brG.addColorStop(0, '#94a3b8');
    brG.addColorStop(0.5, '#cbd5e1');
    brG.addColorStop(1, '#64748b');
    c.fillStyle = brG;
    roundRectPath(c, bx, by, bw, BRIDGE_H, 8);
    c.fill();

    // Paralelepípedos
    c.strokeStyle = 'rgba(51, 65, 85, 0.45)';
    c.lineWidth = 1.5;
    for (let px = bx + 14; px < BRIDGE_X2 - 10; px += 18) {
      c.beginPath();
      c.moveTo(px, by + 10);
      c.lineTo(px, by + BRIDGE_H - 10);
      c.stroke();
    }
    // Parapeitos e torres laterais da ponte
    c.fillStyle = '#475569';
    c.fillRect(bx, by, bw, 10);
    c.fillRect(bx, by + BRIDGE_H - 10, bw, 10);
    c.fillStyle = '#64748b';
    c.fillRect(bx + 4, by + 2, bw - 8, 4);
    c.fillRect(bx + 4, by + BRIDGE_H - 6, bw - 8, 4);
    [bx, BRIDGE_X2 - 16].forEach((px) => {
      [by - 4, by + BRIDGE_H - 12].forEach((py) => {
        c.fillStyle = '#334155';
        c.fillRect(px, py, 16, 16);
        c.fillStyle = '#cbd5e1';
        c.fillRect(px + 2, py + 2, 12, 10);
      });
    });

    // 13. Rachaduras de rocha e lava no Covil do Dragão (estático)
    c.save();
    c.strokeStyle = '#ea580c';
    c.lineWidth = 3;
    c.shadowColor = '#f97316';
    c.shadowBlur = 10;
    const cracks = [
      [[1235, 195], [1270, 215], [1295, 200]],
      [[1345, 255], [1385, 275], [1425, 250]],
      [[1300, 145], [1322, 175], [1355, 182]]
    ];
    cracks.forEach((pts) => {
      c.beginPath();
      c.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
      c.stroke();
    });
    c.restore();

    // 14. Sombra fixa sob cada árvore
    for (let i = 0; i < trees.length; i++) {
      const tr = trees[i];
      c.fillStyle = 'rgba(0, 0, 0, 0.28)';
      c.beginPath();
      c.ellipse(tr.x + 6, tr.y + 5, 16 * tr.scale, 8 * tr.scale, 0, 0, Math.PI * 2);
      c.fill();
    }

    return off;
  }

  // =========================================================
  // RENDERIZAÇÃO DAS CAMADAS ANIMADAS (60 FPS)
  // =========================================================
  function drawRiverAnimation(c) {
    c.save();
    c.lineCap = 'round';
    // Faixas de correnteza descendo o rio
    for (let lane = -1; lane <= 1; lane++) {
      const ox = lane * 17;
      for (let seg = 0; seg < 16; seg++) {
        const y0 = ((seg * 88 + simTime * (42 + lane * 8)) % (WORLD_H + 140)) - 70;
        const y1 = y0 + 28 + (seg % 3) * 10;
        c.strokeStyle = lane === 0 ? 'rgba(186, 230, 253, 0.34)' : 'rgba(125, 211, 252, 0.22)';
        c.lineWidth = lane === 0 ? 3.2 : 2;
        c.beginPath();
        c.moveTo(riverCenterX(y0) + ox, y0);
        c.lineTo(riverCenterX(y1) + ox, y1);
        c.stroke();
      }
    }
    // Espuma ao redor da ponte
    const foamAlpha = 0.25 + Math.sin(simTime * 3.5) * 0.1;
    c.strokeStyle = 'rgba(224, 242, 254, ' + foamAlpha.toFixed(2) + ')';
    c.lineWidth = 3;
    const rx = riverCenterX(BRIDGE_Y + 38);
    c.beginPath();
    c.moveTo(rx - 30, BRIDGE_Y + 36);
    c.quadraticCurveTo(rx, BRIDGE_Y + 46, rx + 30, BRIDGE_Y + 36);
    c.stroke();
    c.restore();
  }

  function drawActiveTrails(c, now) {
    for (let i = 0; i < state.marches.length; i++) {
      const m = state.marches[i];
      const info = getMarchMotion(m, now);
      if (info.phase === 'ready') continue;
      const poly = info.poly;
      c.save();
      c.lineCap = 'round';
      c.lineJoin = 'round';
      c.lineWidth = 5;
      c.setLineDash([12, 10]);
      c.lineDashOffset = info.phase === 'returning' ? simTime * 42 : -simTime * 42;
      c.strokeStyle = m.type === 'raid'
        ? (info.phase === 'returning' ? 'rgba(74, 222, 128, 0.72)' : 'rgba(248, 113, 113, 0.76)')
        : (info.phase === 'returning' ? 'rgba(74, 222, 128, 0.74)' : 'rgba(250, 204, 21, 0.72)');
      c.beginPath();
      c.moveTo(poly.pts[0].x, poly.pts[0].y);
      for (let j = 1; j < poly.pts.length; j++) c.lineTo(poly.pts[j].x, poly.pts[j].y);
      c.stroke();
      c.restore();
    }
  }

  function drawLabelPill(c, x, y, text, border, bg, textColor, small) {
    c.save();
    const inv = clamp(0.84 / Math.max(0.35, cam.zoom), 0.92, 1.38);
    const basePx = small ? 12 : 13;
    c.translate(x, y);
    c.scale(inv, inv);
    c.font = '700 ' + basePx + 'px "Inter", system-ui, sans-serif';
    const tw = c.measureText(text).width;
    const pw = tw + 18;
    const ph = small ? 22 : 24;
    c.fillStyle = bg || 'rgba(11, 17, 30, 0.92)';
    c.strokeStyle = border || '#d9b24a';
    c.lineWidth = 1.9;
    roundRectPath(c, -pw / 2, -ph / 2, pw, ph, ph / 2);
    c.fill();
    c.stroke();
    c.fillStyle = textColor || '#fef3c7';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, 0, 0.5);
    c.restore();
  }

  function drawBar(c, x, y, w, h, ratio, fill, trailRatio) {
    const r = clamp(ratio, 0, 1);
    c.save();
    c.fillStyle = 'rgba(8, 12, 22, 0.9)';
    c.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    c.lineWidth = 1.4;
    roundRectPath(c, x - w / 2, y, w, h, h / 2);
    c.fill();
    c.stroke();
    if (trailRatio !== undefined && trailRatio > r) {
      c.fillStyle = 'rgba(255, 255, 255, 0.72)';
      roundRectPath(c, x - w / 2 + 1, y + 1, Math.max(0, (w - 2) * clamp(trailRatio, 0, 1)), h - 2, (h - 2) / 2);
      c.fill();
    }
    if (r > 0.005) {
      c.fillStyle = fill;
      roundRectPath(c, x - w / 2 + 1, y + 1, Math.max(2, (w - 2) * r), h - 2, (h - 2) / 2);
      c.fill();
    }
    c.restore();
  }

  function drawCastle(c) {
    const x = CASTLE_POS.x;
    const y = CASTLE_POS.y;
    const pending = totalPendingLoot();

    c.save();
    // Anel sutil de destaque / explorar
    if (explorePulse > 0) {
      const pr = 70 + (1 - explorePulse) * 260;
      c.strokeStyle = 'rgba(250, 204, 21, ' + (explorePulse * 0.75).toFixed(2) + ')';
      c.lineWidth = 5;
      c.beginPath();
      c.arc(x, y - 10, pr, 0, Math.PI * 2);
      c.stroke();
    }

    // Sombra base
    c.fillStyle = 'rgba(0, 0, 0, 0.38)';
    c.beginPath();
    c.ellipse(x, y + 26, 74, 30, 0, 0, Math.PI * 2);
    c.fill();

    // Muralha externa
    c.fillStyle = '#64748b';
    c.strokeStyle = '#1e293b';
    c.lineWidth = 2.5;
    roundRectPath(c, x - 56, y - 34, 112, 56, 6);
    c.fill();
    c.stroke();

    // Pátio interno escuro
    c.fillStyle = '#475569';
    c.fillRect(x - 46, y - 24, 92, 36);

    // Portão arqueado ao norte
    c.fillStyle = '#1e293b';
    roundRectPath(c, x - 14, y - 44, 28, 22, 8);
    c.fill();
    c.fillStyle = '#78350f';
    roundRectPath(c, x - 10, y - 41, 20, 18, 6);
    c.fill();

    // 4 Torres de canto
    const towers = [[x - 54, y - 34], [x + 54, y - 34], [x - 54, y + 20], [x + 54, y + 20]];
    towers.forEach((t) => {
      c.fillStyle = '#94a3b8';
      c.strokeStyle = '#0f172a';
      c.lineWidth = 2;
      c.beginPath();
      c.arc(t[0], t[1], 14, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      // Telhado cônico azul real
      c.fillStyle = '#1d4ed8';
      c.beginPath();
      c.moveTo(t[0] - 13, t[1] - 2);
      c.lineTo(t[0], t[1] - 22);
      c.lineTo(t[0] + 13, t[1] - 2);
      c.closePath();
      c.fill();
      c.stroke();
      // Ponta dourada
      c.fillStyle = '#facc15';
      c.beginPath();
      c.arc(t[0], t[1] - 23, 2.5, 0, Math.PI * 2);
      c.fill();
    });

    // Torre central (Keep)
    c.fillStyle = '#cbd5e1';
    c.strokeStyle = '#1e293b';
    c.lineWidth = 2.4;
    c.fillRect(x - 24, y - 48, 48, 42);
    c.strokeRect(x - 24, y - 48, 48, 42);

    c.fillStyle = '#1e3a8a';
    c.beginPath();
    c.moveTo(x - 30, y - 48);
    c.lineTo(x, y - 82);
    c.lineTo(x + 30, y - 48);
    c.closePath();
    c.fill();
    c.stroke();

    // Estandarte real ondulando
    const wave = Math.sin(simTime * 5.2) * 3.5;
    c.strokeStyle = '#fde047';
    c.lineWidth = 2.2;
    c.beginPath();
    c.moveTo(x, y - 82);
    c.lineTo(x, y - 108);
    c.stroke();
    c.fillStyle = '#b91c1c';
    c.beginPath();
    c.moveTo(x, y - 107);
    c.quadraticCurveTo(x + 12, y - 104 + wave, x + 24, y - 102);
    c.lineTo(x + 18, y - 96 + wave * 0.4);
    c.lineTo(x + 24, y - 90);
    c.quadraticCurveTo(x + 12, y - 92 + wave, x, y - 91);
    c.closePath();
    c.fill();
    c.strokeStyle = '#fde047';
    c.lineWidth = 1.2;
    c.stroke();

    // Tochas quentes no portão
    const glow = 0.55 + Math.sin(simTime * 9) * 0.15;
    [x - 19, x + 19].forEach((tx) => {
      const g = c.createRadialGradient(tx, y - 34, 1, tx, y - 34, 14);
      g.addColorStop(0, 'rgba(251, 191, 36, ' + glow.toFixed(2) + ')');
      g.addColorStop(1, 'rgba(251, 146, 60, 0)');
      c.fillStyle = g;
      c.beginPath();
      c.arc(tx, y - 34, 14, 0, Math.PI * 2);
      c.fill();
    });

    c.restore();

    if (pending > 0) {
      drawLabelPill(c, x, y + 48, '🎁 Aplicar Saque!', '#86efac', 'rgba(20, 83, 45, 0.94)', '#ffffff', false);
    } else {
      drawLabelPill(c, x, y + 48, '🏰 Seu Castelo', '#facc15', 'rgba(15, 23, 42, 0.92)', '#fef3c7', false);
    }
  }

  function drawResourceSpot(c, spot, march, info, now) {
    const x = spot.x;
    const y = spot.y;
    const lv = getSpotLevel(spot);
    const respawnAt = getSpotRespawnAt(spot.id);
    const onCd = !march && respawnAt > now;

    c.save();
    if (onCd) c.globalAlpha = 0.55;

    // Anel sutil de base
    c.fillStyle = 'rgba(0, 0, 0, 0.28)';
    c.beginPath();
    c.ellipse(x, y + 14, 42, 18, 0, 0, Math.PI * 2);
    c.fill();

    if (spot.id === 'res_wood') {
      // Acampamento de madeira: cabana rústica + toras empilhadas
      c.fillStyle = '#78350f';
      c.strokeStyle = '#291507';
      c.lineWidth = 2;
      c.fillRect(x - 24, y - 18, 30, 26);
      c.strokeRect(x - 24, y - 18, 30, 26);
      c.fillStyle = '#92400e';
      c.beginPath();
      c.moveTo(x - 29, y - 16);
      c.lineTo(x - 9, y - 34);
      c.lineTo(x + 11, y - 16);
      c.closePath();
      c.fill();
      c.stroke();
      // Toras
      for (let i = 0; i < 3; i++) {
        c.fillStyle = '#b45309';
        c.fillRect(x + 8, y - 4 + i * 7 - 7, 26, 7);
        c.strokeRect(x + 8, y - 4 + i * 7 - 7, 26, 7);
        c.fillStyle = '#fde68a';
        c.beginPath();
        c.ellipse(x + 34, y - 0.5 + i * 7 - 7, 3, 3.5, 0, 0, Math.PI * 2);
        c.fill();
      }
    } else if (spot.id === 'res_food') {
      // Campos de trigo dourados
      c.fillStyle = '#ca8a04';
      c.strokeStyle = '#713f12';
      c.lineWidth = 2;
      roundRectPath(c, x - 44, y - 14, 88, 34, 8);
      c.fill();
      c.stroke();
      c.strokeStyle = '#fde047';
      c.lineWidth = 2.4;
      for (let row = 0; row < 4; row++) {
        c.beginPath();
        c.moveTo(x - 36, y - 7 + row * 8);
        c.lineTo(x + 36, y - 7 + row * 8);
        c.stroke();
      }
      // Moinho medieval com pás girando
      c.fillStyle = '#e7e5e4';
      c.strokeStyle = '#44403c';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(x - 12, y - 6);
      c.lineTo(x - 7, y - 34);
      c.lineTo(x + 7, y - 34);
      c.lineTo(x + 12, y - 6);
      c.closePath();
      c.fill();
      c.stroke();
      c.save();
      c.translate(x, y - 28);
      c.rotate(simTime * 1.15);
      c.strokeStyle = '#fef3c7';
      c.lineWidth = 3;
      for (let k = 0; k < 4; k++) {
        c.rotate(Math.PI / 2);
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(0, -24);
        c.stroke();
        c.fillStyle = 'rgba(254, 243, 199, 0.85)';
        c.fillRect(1, -22, 6, 15);
      }
      c.restore();
    } else if (spot.id === 'res_stone') {
      // Pedreira em degraus com guindaste de madeira
      c.fillStyle = '#64748b';
      c.strokeStyle = '#1e293b';
      c.lineWidth = 2.2;
      c.beginPath();
      c.moveTo(x - 42, y + 12);
      c.lineTo(x - 28, y - 22);
      c.lineTo(x + 8, y - 30);
      c.lineTo(x + 38, y - 10);
      c.lineTo(x + 42, y + 12);
      c.closePath();
      c.fill();
      c.stroke();
      c.fillStyle = '#cbd5e1';
      c.fillRect(x - 22, y - 4, 18, 12);
      c.strokeRect(x - 22, y - 4, 18, 12);
      c.fillRect(x + 2, y - 8, 22, 14);
      c.strokeRect(x + 2, y - 8, 22, 14);
      // Guindaste
      c.strokeStyle = '#92400e';
      c.lineWidth = 3.5;
      c.beginPath();
      c.moveTo(x + 24, y + 12);
      c.lineTo(x + 24, y - 28);
      c.lineTo(x - 4, y - 38);
      c.stroke();
    } else if (spot.id === 'res_iron') {
      // Mina de ferro na encosta com lanterna e trilho
      c.fillStyle = '#475569';
      c.strokeStyle = '#0f172a';
      c.lineWidth = 2.2;
      c.beginPath();
      c.arc(x, y + 6, 36, Math.PI, 0);
      c.lineTo(x + 38, y + 16);
      c.lineTo(x - 38, y + 16);
      c.closePath();
      c.fill();
      c.stroke();
      // Boca da caverna
      c.fillStyle = '#090d16';
      roundRectPath(c, x - 18, y - 18, 36, 32, 10);
      c.fill();
      c.strokeStyle = '#92400e';
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(x - 19, y + 14);
      c.lineTo(x - 19, y - 19);
      c.lineTo(x + 19, y - 19);
      c.lineTo(x + 19, y + 14);
      c.stroke();
      // Lanterna brilhante
      const lg = c.createRadialGradient(x + 20, y - 12, 1, x + 20, y - 12, 15);
      lg.addColorStop(0, 'rgba(250, 204, 21, 0.9)');
      lg.addColorStop(1, 'rgba(250, 204, 21, 0)');
      c.fillStyle = lg;
      c.beginPath();
      c.arc(x + 20, y - 12, 15, 0, Math.PI * 2);
      c.fill();
      // Trilho + vagoneta
      c.strokeStyle = '#94a3b8';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(x - 6, y + 12);
      c.lineTo(x - 12, y + 26);
      c.moveTo(x + 6, y + 12);
      c.lineTo(x + 12, y + 26);
      c.stroke();
    }

    c.restore();

    const lblY = y + 36;
    if (onCd) {
      drawLabelPill(c, x, lblY, spot.icon + ' ' + formatDuration((respawnAt - now) / 1000), '#94a3b8', 'rgba(15, 23, 42, 0.85)', '#cbd5e1', true);
    } else if (march && info) {
      const ph = info.phase === 'outbound' ? 'Indo' : (info.phase === 'acting' ? 'Coleta' : 'Volta');
      drawLabelPill(c, x, lblY, spot.icon + ' ' + ph + ' ' + formatDuration(info.remSec), '#fde047', 'rgba(28, 22, 8, 0.92)', '#fef08a', true);
      drawBar(c, x, lblY + 15, 76, 6, info.progress / 100, info.phase === 'returning' ? '#4ade80' : '#facc15');
    } else {
      drawLabelPill(c, x, lblY, spot.icon + ' ' + spot.short + ' Nv.' + lv, '#d9b24a', 'rgba(11, 17, 30, 0.9)', '#fef3c7', true);
    }
  }

  function drawEnemySpot(c, spot, march, info, now) {
    const rt = march && combatRuntime[march.id];
    const lungeX = rt ? -rt.lungeE * 12 : 0;
    const hitF = spotFlash[spot.id] > 0;
    const x = spot.x + lungeX;
    const y = spot.y;
    const lv = getSpotLevel(spot);
    const respawnAt = getSpotRespawnAt(spot.id);
    const onCd = !march && respawnAt > now;

    c.save();
    if (onCd) c.globalAlpha = 0.45;

    // Sombra
    c.fillStyle = 'rgba(0, 0, 0, 0.38)';
    c.beginPath();
    c.ellipse(spot.x, spot.y + 18, spot.isBoss ? 58 : 42, spot.isBoss ? 22 : 17, 0, 0, Math.PI * 2);
    c.fill();

    if (spot.id === 'mob_west') {
      // Acampamento Bandido: tendas + estacas + fogueira animada
      c.fillStyle = hitF ? '#fef08a' : '#7f1d1d';
      c.strokeStyle = '#291010';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(x - 36, y + 6);
      c.lineTo(x - 16, y - 24);
      c.lineTo(x + 4, y + 6);
      c.closePath();
      c.fill();
      c.stroke();

      c.fillStyle = hitF ? '#fde68a' : '#991b1b';
      c.beginPath();
      c.moveTo(x + 6, y + 10);
      c.lineTo(x + 26, y - 16);
      c.lineTo(x + 42, y + 10);
      c.closePath();
      c.fill();
      c.stroke();

      if (!onCd) {
        // Fogueira queimando
        const flk = Math.sin(simTime * 12) * 3;
        const fg = c.createRadialGradient(x + 2, y + 12, 2, x + 2, y + 12, 22);
        fg.addColorStop(0, 'rgba(251, 146, 60, 0.85)');
        fg.addColorStop(1, 'rgba(239, 68, 68, 0)');
        c.fillStyle = fg;
        c.beginPath();
        c.arc(x + 2, y + 12, 22, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#f97316';
        c.beginPath();
        c.moveTo(x - 5, y + 16);
        c.lineTo(x + 2, y + 1 + flk * 0.6);
        c.lineTo(x + 9, y + 16);
        c.closePath();
        c.fill();
        c.fillStyle = '#fef08a';
        c.beginPath();
        c.arc(x + 2, y + 12, 3.5, 0, Math.PI * 2);
        c.fill();
      }
    } else if (spot.id === 'mob_east') {
      // Forte Renegado: muralha escura, torres com espetos e braseiros
      c.fillStyle = hitF ? '#fca5a5' : '#334155';
      c.strokeStyle = '#090d16';
      c.lineWidth = 2.4;
      roundRectPath(c, x - 38, y - 28, 76, 44, 4);
      c.fill();
      c.stroke();
      c.fillStyle = '#1e293b';
      roundRectPath(c, x - 12, y - 6, 24, 22, 6);
      c.fill();
      [x - 36, x + 36].forEach((tx) => {
        c.fillStyle = hitF ? '#fecaca' : '#475569';
        c.beginPath();
        c.arc(tx, y - 22, 13, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        if (!onCd) {
          const g = c.createRadialGradient(tx, y - 34, 1, tx, y - 34, 14);
          g.addColorStop(0, 'rgba(249, 115, 22, 0.9)');
          g.addColorStop(1, 'rgba(249, 115, 22, 0)');
          c.fillStyle = g;
          c.beginPath();
          c.arc(tx, y - 34, 14, 0, Math.PI * 2);
          c.fill();
        }
      });
      // Estandarte renegado
      const wave = Math.sin(simTime * 5.8) * 3;
      c.strokeStyle = '#94a3b8';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(x, y - 28);
      c.lineTo(x, y - 54);
      c.stroke();
      c.fillStyle = '#991b1b';
      c.beginPath();
      c.moveTo(x, y - 53);
      c.lineTo(x + 19, y - 47 + wave);
      c.lineTo(x, y - 40);
      c.closePath();
      c.fill();
    } else if (spot.isBoss) {
      // Covil do Dragão: pulso de lava + dragão procedural animado
      const lavaPulse = 0.25 + Math.sin(simTime * 3.1) * 0.12;
      const lg = c.createRadialGradient(spot.x, spot.y + 4, 8, spot.x, spot.y + 4, 68);
      lg.addColorStop(0, 'rgba(249, 115, 22, ' + lavaPulse.toFixed(2) + ')');
      lg.addColorStop(1, 'rgba(239, 68, 68, 0)');
      c.fillStyle = lg;
      c.beginPath();
      c.arc(spot.x, spot.y + 4, 68, 0, Math.PI * 2);
      c.fill();

      if (!onCd) {
        const wingFlap = Math.sin(simTime * (rt ? 9.5 : 4.2));
        const breath = 1 + Math.sin(simTime * 2.8) * 0.04;
        const bob = Math.sin(simTime * 3.2) * 3.5;

        c.save();
        c.translate(x, y - 8 + bob);
        c.scale(breath, breath);

        // Asa traseira
        c.fillStyle = hitF ? '#fef08a' : '#7f1d1d';
        c.strokeStyle = '#1c0707';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(4, -6);
        c.quadraticCurveTo(36, -54 + wingFlap * 18, 62, -26 + wingFlap * 24);
        c.quadraticCurveTo(38, -10 + wingFlap * 8, 12, 4);
        c.closePath();
        c.fill();
        c.stroke();

        // Cauda
        const tailWag = Math.sin(simTime * 4) * 8;
        c.strokeStyle = hitF ? '#fef08a' : '#991b1b';
        c.lineWidth = 9;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(14, 12);
        c.quadraticCurveTo(44, 20 + tailWag, 60, 8 + tailWag);
        c.stroke();

        // Corpo
        c.fillStyle = hitF ? '#fde047' : '#b91c1c';
        c.strokeStyle = '#2a0808';
        c.lineWidth = 2.4;
        c.beginPath();
        c.ellipse(0, 2, 26, 17, -0.15, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        // Barriga dourada
        c.fillStyle = '#f59e0b';
        c.beginPath();
        c.ellipse(-4, 9, 14, 7, -0.1, 0, Math.PI * 2);
        c.fill();

        // Asa frontal
        c.fillStyle = hitF ? '#fef08a' : '#991b1b';
        c.beginPath();
        c.moveTo(-6, -4);
        c.quadraticCurveTo(-22, -52 - wingFlap * 16, 16, -44 - wingFlap * 18);
        c.quadraticCurveTo(4, -14 - wingFlap * 6, 4, 2);
        c.closePath();
        c.fill();
        c.stroke();

        // Pescoço e cabeça virada para oeste (para encarar o pelotão!)
        c.fillStyle = hitF ? '#fef08a' : '#dc2626';
        c.beginPath();
        c.moveTo(-16, -4);
        c.lineTo(-38, -22);
        c.lineTo(-50, -14);
        c.lineTo(-42, -4);
        c.lineTo(-20, 6);
        c.closePath();
        c.fill();
        c.stroke();
        // Chifres
        c.strokeStyle = '#fef3c7';
        c.lineWidth = 2.5;
        c.beginPath();
        c.moveTo(-36, -22);
        c.lineTo(-26, -34);
        c.moveTo(-32, -20);
        c.lineTo(-18, -30);
        c.stroke();
        // Olho brilhante
        c.fillStyle = '#fde047';
        c.beginPath();
        c.arc(-39, -14, 2.8, 0, Math.PI * 2);
        c.fill();

        c.restore();
      }
    }
    c.restore();

    // Barra de HP durante o combate em tempo real
    if (march && info && info.phase === 'acting' && rt) {
      drawBar(c, spot.x, spot.y - (spot.isBoss ? 66 : 52), spot.isBoss ? 92 : 70, 8, rt.enemyHp, '#ef4444', rt.enemyTrail);
    }

    const lblY = spot.y + (spot.isBoss ? 44 : 38);
    if (onCd) {
      drawLabelPill(c, spot.x, lblY, spot.icon + ' ' + formatDuration((respawnAt - now) / 1000), '#94a3b8', 'rgba(20, 14, 18, 0.86)', '#cbd5e1', true);
    } else if (march && info) {
      const ph = info.phase === 'outbound' ? 'Marcha' : (info.phase === 'acting' ? 'Combate' : 'Retorno');
      drawLabelPill(c, spot.x, lblY, spot.icon + ' ' + ph + ' ' + formatDuration(info.remSec), '#f87171', 'rgba(42, 12, 16, 0.94)', '#fecaca', true);
    } else {
      drawLabelPill(c, spot.x, lblY, spot.icon + ' ' + spot.short + ' Nv.' + lv, spot.isBoss ? '#ef4444' : '#f87171', 'rgba(38, 12, 16, 0.92)', '#fee2e2', true);
    }
  }

  function drawTrees(c) {
    for (let i = 0; i < trees.length; i++) {
      const tr = trees[i];
      const sway = Math.sin(simTime * tr.speed + tr.phase) * 2.8 * tr.scale;
      const x = tr.x;
      const y = tr.y;
      const s = tr.scale;

      // Tronco
      c.fillStyle = '#4a2f1b';
      c.fillRect(x - 3 * s, y - 6 * s, 6 * s, 11 * s);

      if (tr.pine) {
        c.fillStyle = tr.hue;
        c.beginPath();
        c.moveTo(x - 15 * s, y - 4 * s);
        c.lineTo(x + sway * 0.6, y - 24 * s);
        c.lineTo(x + 15 * s, y - 4 * s);
        c.closePath();
        c.fill();
        c.fillStyle = '#2d683a';
        c.beginPath();
        c.moveTo(x - 11 * s, y - 16 * s);
        c.lineTo(x + sway, y - 34 * s);
        c.lineTo(x + 11 * s, y - 16 * s);
        c.closePath();
        c.fill();
      } else {
        c.fillStyle = tr.hue;
        c.beginPath();
        c.arc(x + sway * 0.8, y - 16 * s, 13 * s, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#4f8b37';
        c.beginPath();
        c.arc(x - 4 * s + sway * 0.8, y - 20 * s, 7 * s, 0, Math.PI * 2);
        c.fill();
      }
    }
  }

  // Pelotão de 3 soldados medievais desenhado no Canvas (passos sincronizados ao deslocamento)
  function drawSquad(c, m, info) {
    const rt = combatRuntime[m.id];
    const walking = info.phase === 'outbound' || info.phase === 'returning';
    const working = info.phase === 'acting' && m.type === 'gather';
    const fighting = info.phase === 'acting' && m.type === 'raid';
    const lungeX = (fighting && rt) ? rt.lungeP * 14 * info.dir : 0;
    const hitF = fighting && rt && rt.hitFlashP > 0.25;

    const x = info.x + lungeX;
    const y = info.y;
    const dist = walking ? (squadDist[m.id] || 0) : simTime * 68;
    const isRaid = m.type === 'raid';
    const bannerCol = isRaid ? '#dc2626' : '#2563eb';
    const shieldCol = isRaid ? '#7f1d1d' : '#1e3a5f';
    const capeCol = isRaid ? '#991b1b' : '#1d4ed8';

    c.save();
    c.translate(x, y);

    // Sombra oval no chão
    c.fillStyle = 'rgba(0, 0, 0, 0.45)';
    c.beginPath();
    c.ellipse(0, 10, 26, 8.5, 0, 0, Math.PI * 2);
    c.fill();

    // Espelha horizontalmente para acompanhar a direção (mantendo textos/loot fora do flip!)
    c.save();
    c.scale(info.dir < 0 ? -1 : 1, 1);

    const offsets = [
      { ox: -15, oy: 0, phase: 0, role: 'banner' },
      { ox: -1, oy: 2, phase: 2.1, role: 'spear' },
      { ox: 13, oy: 1, phase: 4.2, role: 'captain' }
    ];

    offsets.forEach((u) => {
      const cycle = walking ? (dist * 0.21 + u.phase) : (simTime * (fighting ? 10 : 5) + u.phase);
      const stride = walking ? Math.sin(cycle) : 0;
      const bounce = walking ? Math.abs(stride) * -3.5 : (fighting ? Math.abs(Math.sin(cycle)) * -2.8 : Math.sin(cycle) * -1.2);
      const lean = walking ? 0.1 : (fighting ? 0.18 : (working ? 0.15 : 0));

      c.save();
      c.translate(u.ox, u.oy + bounce);
      c.rotate(lean);

      // Estandarte (soldado de trás)
      if (u.role === 'banner') {
        const wave = Math.sin(simTime * 7 + u.phase) * 3;
        c.strokeStyle = '#78350f';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(-4, 6);
        c.lineTo(-4, -27);
        c.stroke();
        c.fillStyle = bannerCol;
        c.beginPath();
        c.moveTo(-3, -26);
        c.lineTo(10, -22 + wave * 0.5);
        c.lineTo(7, -17 + wave * 0.3);
        c.lineTo(10, -13);
        c.lineTo(-3, -12);
        c.closePath();
        c.fill();
        c.strokeStyle = '#fde047';
        c.lineWidth = 1;
        c.stroke();
      }

      // Capa do capitão
      if (u.role === 'captain') {
        c.fillStyle = capeCol;
        c.beginPath();
        c.moveTo(-2, -9);
        c.lineTo(-10 - Math.abs(stride) * 2, 4);
        c.lineTo(0, 3);
        c.closePath();
        c.fill();
      }

      // Pernas alternadas
      c.strokeStyle = '#1e293b';
      c.lineWidth = 3;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(-2, 0);
      c.lineTo(-2 + stride * 5, 8);
      c.moveTo(2, 0);
      c.lineTo(2 - stride * 5, 8);
      c.stroke();

      // Tronco
      c.fillStyle = hitF ? '#fca5a5' : (isRaid ? '#292524' : '#334155');
      c.strokeStyle = '#0f172a';
      c.lineWidth = 1.2;
      c.fillRect(-4.5, -10, 9, 11);
      c.strokeRect(-4.5, -10, 9, 11);

      // Elmo
      c.fillStyle = hitF ? '#fef08a' : '#e2e8f0';
      c.beginPath();
      c.arc(0, -14, 5, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.fillStyle = '#0f172a';
      c.fillRect(-1.5, -15, 5, 2);

      // Pluma
      if (u.role !== 'banner') {
        c.strokeStyle = u.role === 'captain' ? '#ef4444' : '#facc15';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(0, -19);
        c.quadraticCurveTo(-5, -23, -8, -19);
        c.stroke();
      }

      // Arma (lança ou espada)
      const swing = (fighting || working) ? Math.sin(cycle) * 0.45 : stride * 0.14;
      c.save();
      c.translate(3, -5);
      c.rotate(swing);
      if (u.role === 'spear') {
        c.strokeStyle = '#92400e';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(-6, 4);
        c.lineTo(13, -10);
        c.stroke();
        c.fillStyle = '#f8fafc';
        c.beginPath();
        c.moveTo(12, -10);
        c.lineTo(18, -14);
        c.lineTo(14, -7);
        c.closePath();
        c.fill();
      } else if (u.role === 'captain') {
        c.strokeStyle = '#f8fafc';
        c.lineWidth = 2.4;
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(13, -13);
        c.stroke();
        c.strokeStyle = '#facc15';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(1, -4);
        c.lineTo(5, 0);
        c.stroke();
      }
      c.restore();

      // Escudo
      c.fillStyle = shieldCol;
      c.strokeStyle = '#fde047';
      c.lineWidth = 1.2;
      c.beginPath();
      c.moveTo(-1, -7);
      c.lineTo(6, -7);
      c.lineTo(5.5, 0);
      c.lineTo(2.5, 3.5);
      c.lineTo(-0.5, 0);
      c.closePath();
      c.fill();
      c.stroke();

      c.restore();
    });

    c.restore(); // Fim do scaleX

    // Barra de HP da tropa durante o combate
    if (fighting && rt) {
      drawBar(c, 0, -40, 56, 7, rt.playerHp, rt.playerHp > 0.45 ? '#22c55e' : '#f59e0b', rt.playerTrail);
    }

    // Ícone de saque carregado na volta (fora do scaleX para não espelhar)
    if (info.carrying && info.phase === 'returning') {
      const lIcon = m.type === 'raid' ? '🧰' : ((RES_LABELS[m.res] && RES_LABELS[m.res].icon) || '📦');
      const bob = Math.sin(simTime * 8) * 2.5;
      c.font = '15px system-ui, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = 'rgba(20, 14, 6, 0.88)';
      c.strokeStyle = '#fde047';
      c.lineWidth = 1.6;
      c.beginPath();
      c.arc(0, -37 + bob, 11, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.fillText(lIcon, 0, -36 + bob);
    }

    c.restore();
  }

  function drawCombatAndParticles(c) {
    // Partículas de poeira e faíscas
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const a = clamp(p.life / p.maxLife, 0, 1);
      c.save();
      c.globalAlpha = a;
      c.fillStyle = p.color;
      c.beginPath();
      c.arc(p.x, p.y, p.r * (0.5 + a * 0.5), 0, Math.PI * 2);
      c.fill();
      c.restore();
    }

    // Chamas da baforada do Dragão
    for (let i = 0; i < flames.length; i++) {
      const f = flames[i];
      const a = clamp(f.life / f.maxLife, 0, 1);
      const col = a > 0.65 ? '#fef08a' : (a > 0.35 ? '#fb923c' : '#dc2626');
      c.save();
      c.globalAlpha = a * 0.86;
      c.fillStyle = col;
      c.beginPath();
      c.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }

    // Cortes de espada (arcos brilhantes)
    for (let i = 0; i < slashes.length; i++) {
      const s = slashes[i];
      const a = clamp(s.life / s.maxLife, 0, 1);
      c.save();
      c.translate(s.x, s.y);
      c.scale(s.dir, 1);
      c.globalAlpha = a;
      c.strokeStyle = s.color;
      c.lineWidth = 4.5 * a + 1;
      c.lineCap = 'round';
      c.beginPath();
      c.arc(0, 0, 26, -Math.PI * 0.45, Math.PI * 0.38);
      c.stroke();
      c.restore();
    }

    // Moedas pulando na vitória / entrega
    for (let i = 0; i < coins.length; i++) {
      const co = coins[i];
      const a = clamp(co.life / 0.45, 0, 1);
      const sx = Math.max(0.25, Math.abs(Math.cos(co.spin)));
      c.save();
      c.globalAlpha = a;
      c.translate(co.x, co.y);
      c.fillStyle = '#facc15';
      c.strokeStyle = '#a16207';
      c.lineWidth = 1.4;
      c.beginPath();
      c.ellipse(0, 0, 6 * sx, 6, 0, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.restore();
    }

    // Brasas flutuantes perto do Covil do Dragão
    for (let i = 0; i < embers.length; i++) {
      const e = embers[i];
      const a = Math.sin(clamp(e.life / e.maxLife, 0, 1) * Math.PI);
      c.save();
      c.globalAlpha = a * 0.9;
      c.fillStyle = i % 2 === 0 ? '#fb923c' : '#fde047';
      c.beginPath();
      c.arc(e.x, e.y, e.r, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }

    // Números de dano e textos flutuantes
    for (let i = 0; i < floats.length; i++) {
      const f = floats[i];
      const a = clamp(f.life / 0.4, 0, 1);
      const pop = f.life > f.maxLife - 0.16 ? 1 + (f.maxLife - f.life) * 1.4 : 1;
      c.save();
      c.globalAlpha = a;
      c.font = '800 ' + Math.round(15 * f.scale * pop) + 'px "Inter", system-ui, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.lineWidth = 4;
      c.strokeStyle = 'rgba(10, 8, 12, 0.92)';
      c.strokeText(f.text, f.x, f.y);
      c.fillStyle = f.color;
      c.fillText(f.text, f.x, f.y);
      c.restore();
    }
  }

  function drawCloudShadows(c) {
    c.save();
    for (let i = 0; i < clouds.length; i++) {
      const cl = clouds[i];
      c.fillStyle = 'rgba(8, 14, 24, ' + cl.alpha + ')';
      c.beginPath();
      c.ellipse(cl.x, cl.y, cl.rx, cl.ry, -0.1, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }

  function renderCanvas() {
    if (!ctx || !canvasEl) return;
    const now = Date.now();

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#14221a';
    ctx.fillRect(0, 0, viewW, viewH);

    // Aplica câmera + screen shake dentro do Canvas (nunca balança o DOM/body)
    let shX = 0;
    let shY = 0;
    if (cam.shakeTime > 0) {
      const p = cam.shakeTime / Math.max(0.01, cam.shakeDur);
      shX = (Math.random() - 0.5) * 2 * cam.shakeMag * p;
      shY = (Math.random() - 0.5) * 2 * cam.shakeMag * p;
    }

    ctx.save();
    ctx.translate(viewW / 2 + shX, viewH / 2 + shY);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);

    if (terrainCanvas) {
      ctx.drawImage(terrainCanvas, 0, 0);
    }
    drawRiverAnimation(ctx);
    drawActiveTrails(ctx, now);

    // Desenha nós em ordem de Y para profundidade natural
    drawCastle(ctx);
    for (let i = 0; i < SPOTS.length; i++) {
      const s = SPOTS[i];
      const m = findMarchForSpot(s.id);
      const info = m ? getMarchMotion(m, now) : null;
      if (s.kind === 'resource') drawResourceSpot(ctx, s, m, info, now);
      else drawEnemySpot(ctx, s, m, info, now);
    }

    drawTrees(ctx);

    // Desenha pelotões ativos sobre o mapa/estradas
    for (let i = 0; i < state.marches.length; i++) {
      const m = state.marches[i];
      const info = getMarchMotion(m, now);
      if (info.phase !== 'ready') drawSquad(ctx, m, info);
    }

    drawCombatAndParticles(ctx);
    drawCloudShadows(ctx);
    ctx.restore();
  }

  // =========================================================
  // LOOP 60 FPS E RESIZE
  // =========================================================
  function isWorldTabActive() {
    const t = document.getElementById('tab-world');
    return !!(t && t.classList.contains('active'));
  }

  function resizeCanvas() {
    if (!frameEl || !canvasEl) return;
    const rect = frameEl.getBoundingClientRect();
    const w = Math.max(240, Math.round(rect.width || 360));
    const h = Math.max(300, Math.round(rect.height || 460));
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (w !== viewW || h !== viewH || canvasEl.width !== Math.round(w * dpr) || canvasEl.height !== Math.round(h * dpr)) {
      viewW = w;
      viewH = h;
      canvasEl.width = Math.round(w * dpr);
      canvasEl.height = Math.round(h * dpr);
      clampCamera();
    }
  }

  function stopLoop() {
    if (rafId !== null && typeof window.cancelAnimationFrame === 'function') {
      window.cancelAnimationFrame(rafId);
    }
    rafId = null;
    lastFrameTs = 0;
  }

  function ensureLoop() {
    if (rafId !== null || typeof window.requestAnimationFrame !== 'function') return;
    if (document.hidden || !isWorldTabActive()) return;
    const step = (ts) => {
      rafId = null;
      if (document.hidden || !isWorldTabActive()) { lastFrameTs = 0; return; }
      const dt = lastFrameTs > 0 ? Math.min(0.05, Math.max(0.001, (ts - lastFrameTs) / 1000)) : 0.016;
      lastFrameTs = ts;
      simTime += dt;
      updateSimulation(dt, Date.now());
      renderCanvas();
      rafId = window.requestAnimationFrame(step);
    };
    rafId = window.requestAnimationFrame(step);
  }

  // =========================================================
  // ESTILOS, DOM, HUD & MODAL
  // =========================================================
  function removeLegacyNodes() {
    ['ts-we-root', 'ts-we-map-layer', 'ts-we-strip'].forEach((id) => {
      const el = document.getElementById(id);
      if (el && el.parentNode) el.parentNode.removeChild(el);
    });
  }

  function injectStyles() {
    const old = document.getElementById(STYLE_ID);
    if (old && old.parentNode) old.parentNode.removeChild(old);
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = [
      /* Oculta mapa estático antigo e rótulos duplicados ("Dragão Nv.1", "0%") */
      '#world-frame.ts-we-engine-active {',
      '  position: relative !important;',
      '  width: 100% !important;',
      '  height: clamp(390px, 60dvh, 560px) !important;',
      '  max-height: calc(100dvh - 205px) !important;',
      '  aspect-ratio: auto !important;',
      '  overflow: hidden !important;',
      '  background: #14221a !important;',
      '}',
      '#world-frame.ts-we-engine-active > .map-bg,',
      '#world-frame.ts-we-engine-active > #world-fx-canvas,',
      '#world-frame.ts-we-engine-active > .march-svg,',
      '#world-frame.ts-we-engine-active > .march-hud {',
      '  display: none !important; visibility: hidden !important; opacity: 0 !important; pointer-events: none !important;',
      '}',

      '#' + STAGE_ID + ' {',
      '  position: absolute; inset: 0; z-index: 20; border-radius: inherit; overflow: hidden;',
      '  background: #14221a; user-select: none; -webkit-user-select: none;',
      '}',
      '#' + CANVAS_ID + ' {',
      '  display: block; width: 100%; height: 100%; touch-action: none; cursor: grab;',
      '}',
      '#' + CANVAS_ID + ':active { cursor: grabbing; }',

      /* Faixa discreta no topo do Canvas */
      '#' + HUD_ID + ' {',
      '  position: absolute; top: 6px; left: 6px; right: 6px; z-index: 26;',
      '  display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: nowrap;',
      '  padding: 5px 8px; border-radius: 10px;',
      '  background: rgba(10, 16, 28, 0.86); backdrop-filter: blur(6px);',
      '  border: 1px solid rgba(217, 178, 74, 0.48);',
      '  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.48);',
      '  font: 700 10.5px/1.1 "Inter", system-ui, sans-serif; color: #f8e5a8;',
      '}',
      '.ts-we-hud-left { display: flex; align-items: center; gap: 7px; min-width: 0; white-space: nowrap; }',
      '.ts-we-hud-pill { color: #e2e8f0; font-variant-numeric: tabular-nums; }',
      '.ts-we-hud-right { display: flex; align-items: center; gap: 5px; flex-shrink: 0; }',
      '.ts-we-hbtn {',
      '  border: 1px solid rgba(254, 240, 138, 0.65); border-radius: 8px;',
      '  padding: 5px 8px; cursor: pointer; white-space: nowrap;',
      '  font: 700 10px/1 "Inter", system-ui, sans-serif; color: #1b1304;',
      '  background: linear-gradient(180deg, #fde047 0%, #ca8a04 100%);',
      '}',
      '.ts-we-hbtn:active { transform: scale(0.95); }',
      '.ts-we-hbtn.green { background: linear-gradient(180deg, #4ade80 0%, #16a34a 100%); border-color: #bbf7d0; color: #052e16; }',

      /* Controles compactos de Câmera no topo direito abaixo da faixa HUD */
      '#' + CONTROLS_ID + ' {',
      '  position: absolute; top: 46px; right: 7px; z-index: 25;',
      '  display: flex; flex-direction: column; gap: 5px;',
      '}',
      '.ts-we-cbtn {',
      '  width: 32px; height: 32px; border-radius: 9px; padding: 0; cursor: pointer;',
      '  display: grid; place-items: center;',
      '  background: rgba(11, 18, 32, 0.88); color: #fef3c7;',
      '  border: 1px solid rgba(217, 178, 74, 0.58);',
      '  font: 700 15px/1 system-ui, sans-serif;',
      '  box-shadow: 0 3px 10px rgba(0, 0, 0, 0.55);',
      '}',
      '.ts-we-cbtn:active { transform: scale(0.92); }',

      /* Modal limpo */
      '#' + OVERLAY_ID + ' {',
      '  position: fixed; inset: 0; z-index: 1000004; display: none;',
      '  align-items: center; justify-content: center; padding: 14px;',
      '  background: rgba(3, 7, 18, 0.78); backdrop-filter: blur(4px);',
      '}',
      '.ts-we-modal {',
      '  width: 100%; max-width: 390px; max-height: calc(100dvh - 30px); overflow-y: auto;',
      '  background: linear-gradient(180deg, #162033 0%, #0d1422 100%);',
      '  border: 1.5px solid rgba(217, 178, 74, 0.65); border-radius: 16px;',
      '  color: #f1f5f9; box-shadow: 0 18px 46px rgba(0, 0, 0, 0.78);',
      '  font-family: "Inter", system-ui, -apple-system, sans-serif;',
      '}',
      '.ts-we-mhead {',
      '  display: flex; align-items: center; justify-content: space-between; gap: 10px;',
      '  padding: 12px 14px; border-bottom: 1px solid rgba(217, 178, 74, 0.25);',
      '}',
      '.ts-we-mhead h3 { margin: 0; font: 700 15px/1.2 "Cinzel", Georgia, serif; color: #fef3c7; }',
      '.ts-we-close {',
      '  width: 30px; height: 30px; border-radius: 50%; border: 1px solid rgba(255,255,255,0.22);',
      '  background: rgba(255,255,255,0.08); color: #f8fafc; font-size: 14px; cursor: pointer;',
      '}',
      '.ts-we-mbody { padding: 13px 14px 15px; display: flex; flex-direction: column; gap: 11px; font-size: 12.5px; }',
      '.ts-we-statbox {',
      '  display: grid; grid-template-columns: 1fr 1fr; gap: 8px;',
      '}',
      '.ts-we-stat {',
      '  background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.1);',
      '  border-radius: 10px; padding: 8px 10px; display: flex; flex-direction: column; gap: 2px;',
      '}',
      '.ts-we-stat span { font-size: 10px; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.04em; }',
      '.ts-we-stat strong { font-size: 14px; color: #fef3c7; }',
      '.ts-we-slider-row { display: flex; flex-direction: column; gap: 6px; }',
      '.ts-we-slider-row input[type="range"] { width: 100%; accent-color: #eab308; }',
      '.ts-we-qbtns { display: flex; gap: 6px; }',
      '.ts-we-qbtn {',
      '  flex: 1; padding: 6px 8px; border-radius: 8px; cursor: pointer;',
      '  background: rgba(255,255,255,0.07); border: 1px solid rgba(217,178,74,0.38);',
      '  color: #fde68a; font: 700 11px/1 system-ui, sans-serif;',
      '}',
      '.ts-we-btn {',
      '  border: 1px solid rgba(254, 240, 138, 0.72); border-radius: 11px; padding: 11px 14px;',
      '  background: linear-gradient(180deg, #facc15 0%, #ca8a04 100%);',
      '  color: #1f1404; font: 800 13px/1 "Inter", system-ui, sans-serif; cursor: pointer; width: 100%;',
      '}',
      '.ts-we-btn.red { background: linear-gradient(180deg, #ef4444 0%, #991b1b 100%); border-color: #fca5a5; color: #fff; }',
      '.ts-we-btn.green { background: linear-gradient(180deg, #4ade80 0%, #15803d 100%); border-color: #bbf7d0; color: #052e16; }',
      '.ts-we-btn:disabled { opacity: 0.45; cursor: not-allowed; }',
      '.ts-we-note { color: #cbd5e1; font-size: 11.5px; line-height: 1.4; margin: 0; }',
      '.ts-we-note.good { color: #86efac; }',
      '.ts-we-note.bad { color: #fca5a5; }',
      '.ts-we-mbar { height: 7px; background: rgba(255,255,255,0.12); border-radius: 999px; overflow: hidden; }',
      '.ts-we-mfill { height: 100%; background: linear-gradient(90deg, #facc15, #4ade80); }',
      '.ts-we-mfill.raid { background: linear-gradient(90deg, #f97316, #ef4444); }',

      /* Toast */
      '#' + TOAST_ID + ' {',
      '  position: fixed; top: 14px; left: 50%; transform: translateX(-50%) translateY(-16px);',
      '  z-index: 1000016; opacity: 0; pointer-events: none;',
      '  padding: 8px 14px; border-radius: 999px; max-width: calc(100vw - 24px);',
      '  font: 700 11.5px/1.2 "Inter", system-ui, sans-serif; color: #fef3c7;',
      '  background: rgba(15, 23, 42, 0.94); border: 1px solid rgba(217, 178, 74, 0.65);',
      '  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.6); transition: opacity 0.2s, transform 0.2s;',
      '}',
      '#' + TOAST_ID + '.show { opacity: 1; transform: translateX(-50%) translateY(0); }',
      '#' + TOAST_ID + '.win { border-color: #86efac; color: #dcfce7; }',
      '#' + TOAST_ID + '.err { border-color: #f87171; color: #fee2e2; }',

      '@media (max-width: 390px) {',
      '  #' + HUD_ID + ' { padding: 4px 6px; font-size: 9.8px; gap: 4px; }',
      '  .ts-we-hud-left { gap: 5px; }',
      '  .ts-we-hbtn { padding: 4px 6px; font-size: 9.5px; }',
      '}'
    ].join('\n');
    document.head.appendChild(style);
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

  function syncHud(force) {
    if (!hudEl) return;
    const avail = getAvailableGuards();
    const pending = totalPendingLoot();
    const sig = avail + '|' + state.marches.length + '|' + pending;
    if (!force && sig === lastHudSig) return;
    lastHudSig = sig;

    const applyHtml = pending > 0
      ? '<button type="button" class="ts-we-hbtn green" id="ts-we-btn-apply">Aplicar</button>'
      : '';

    hudEl.innerHTML =
      '<div class="ts-we-hud-left">' +
        '<span class="ts-we-hud-pill">🛡️ Guardas: <strong>' + formatNum(avail) + '</strong></span>' +
        '<span class="ts-we-hud-pill">🚩 Marchas: <strong>' + state.marches.length + '/' + MAX_MARCHES + '</strong></span>' +
      '</div>' +
      '<div class="ts-we-hud-right">' +
        applyHtml +
        '<button type="button" class="ts-we-hbtn" id="ts-we-btn-explore">Explorar Região</button>' +
      '</div>';

    const expBtn = hudEl.querySelector('#ts-we-btn-explore');
    if (expBtn) expBtn.addEventListener('click', exploreRegion);

    const apBtn = hudEl.querySelector('#ts-we-btn-apply');
    if (apBtn) {
      apBtn.addEventListener('click', () => {
        const res = commitPendingLootToKingdom();
        if (res.ok) showToast('Aplicando saque ao Reino...', 'win');
        else showToast('Aguarde o jogo iniciar o save para aplicar.', 'err');
      });
    }
  }

  function bindCanvasInputs() {
    if (!canvasEl) return;

    function getTouchDist() {
      const vals = Array.from(gesture.pointers.values());
      if (vals.length < 2) return 0;
      return Math.hypot(vals[0].x - vals[1].x, vals[0].y - vals[1].y);
    }

    function onDown(e) {
      if (e.button !== undefined && e.button !== 0) return;
      cam.targetX = null;
      cam.targetY = null;
      cam.targetZoom = null;
      cam.vx = 0;
      cam.vy = 0;
      gesture.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (typeof canvasEl.setPointerCapture === 'function') {
        try { canvasEl.setPointerCapture(e.pointerId); } catch (_) {}
      }
      if (gesture.pointers.size === 1) {
        gesture.isDragging = true;
        gesture.movedDist = 0;
        gesture.startX = e.clientX;
        gesture.startY = e.clientY;
        gesture.lastX = e.clientX;
        gesture.lastY = e.clientY;
        gesture.lastTime = Date.now();
      } else if (gesture.pointers.size === 2) {
        gesture.isDragging = false;
        gesture.movedDist = 99; // impede disparo de toque ao fazer pinça
        gesture.pinchDist = getTouchDist();
        gesture.pinchZoom = cam.zoom;
      }
    }

    function onMove(e) {
      if (!gesture.pointers.has(e.pointerId)) return;
      gesture.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (gesture.pointers.size === 2) {
        const d = getTouchDist();
        if (gesture.pinchDist > 12 && d > 12) {
          cam.zoom = clamp(gesture.pinchZoom * (d / gesture.pinchDist), computeMinZoom(), cam.maxZoom);
          clampCamera();
        }
        return;
      }

      if (gesture.isDragging) {
        const dx = e.clientX - gesture.lastX;
        const dy = e.clientY - gesture.lastY;
        const now = Date.now();
        const dt = Math.max(8, now - gesture.lastTime) / 1000;
        gesture.movedDist += Math.hypot(dx, dy);
        cam.x -= dx / cam.zoom;
        cam.y -= dy / cam.zoom;
        cam.vx = dx / dt;
        cam.vy = dy / dt;
        gesture.lastX = e.clientX;
        gesture.lastY = e.clientY;
        gesture.lastTime = now;
        clampCamera();
      }
    }

    function onUp(e) {
      const wasSingleTap = gesture.pointers.size === 1 && gesture.movedDist < 9;
      gesture.pointers.delete(e.pointerId);
      if (gesture.pointers.size === 0) gesture.isDragging = false;

      if (wasSingleTap) {
        cam.vx = 0;
        cam.vy = 0;
        const wp = screenToWorld(e.clientX, e.clientY);
        const hit = hitTestWorld(wp.x, wp.y);
        if (hit) {
          if (hit.kind === 'spot') openSpotModal(hit.spot.id);
          else if (hit.kind === 'castle') openCastleModal();
        }
      }
    }

    function onWheel(e) {
      if (typeof e.preventDefault === 'function') e.preventDefault();
      zoomBy(e.deltaY < 0 ? 1.15 : 0.87);
    }

    canvasEl.addEventListener('pointerdown', onDown);
    canvasEl.addEventListener('pointermove', onMove);
    canvasEl.addEventListener('pointerup', onUp);
    canvasEl.addEventListener('pointercancel', onUp);
    canvasEl.addEventListener('wheel', onWheel, { passive: false });
  }

  function ensureEngineDom() {
    removeLegacyNodes();
    frameEl = document.getElementById('world-frame') || document.querySelector('.world-frame');
    if (!frameEl) return false;
    frameEl.classList.add('ts-we-engine-active');

    stageEl = document.getElementById(STAGE_ID);
    if (!stageEl) {
      stageEl = document.createElement('div');
      stageEl.id = STAGE_ID;

      canvasEl = document.createElement('canvas');
      canvasEl.id = CANVAS_ID;
      canvasEl.setAttribute('aria-label', 'Mapa 2D Interativo do Mundo');
      stageEl.appendChild(canvasEl);

      hudEl = document.createElement('div');
      hudEl.id = HUD_ID;
      stageEl.appendChild(hudEl);

      controlsEl = document.createElement('div');
      controlsEl.id = CONTROLS_ID;
      controlsEl.innerHTML =
        '<button type="button" class="ts-we-cbtn" id="ts-we-zoom-in" aria-label="Aproximar zoom">+</button>' +
        '<button type="button" class="ts-we-cbtn" id="ts-we-zoom-out" aria-label="Afastar zoom">−</button>' +
        '<button type="button" class="ts-we-cbtn" id="ts-we-center" aria-label="Centralizar no Castelo" title="Centralizar no Castelo">⌂</button>';
      stageEl.appendChild(controlsEl);

      frameEl.appendChild(stageEl);

      ctx = canvasEl.getContext('2d');
      bindCanvasInputs();

      controlsEl.querySelector('#ts-we-zoom-in').addEventListener('click', () => zoomBy(1.25));
      controlsEl.querySelector('#ts-we-zoom-out').addEventListener('click', () => zoomBy(0.8));
      controlsEl.querySelector('#ts-we-center').addEventListener('click', () => centerOnCastle(true));
    } else {
      canvasEl = document.getElementById(CANVAS_ID);
      hudEl = document.getElementById(HUD_ID);
      controlsEl = document.getElementById(CONTROLS_ID);
      if (canvasEl && !ctx) ctx = canvasEl.getContext('2d');
    }

    if (!overlayEl) {
      overlayEl = document.createElement('div');
      overlayEl.id = OVERLAY_ID;
      overlayEl.setAttribute('role', 'dialog');
      overlayEl.setAttribute('aria-modal', 'true');
      overlayEl.addEventListener('click', (e) => {
        if (e.target === overlayEl) closeModal();
      });
      document.body.appendChild(overlayEl);
    }

    resizeCanvas();
    syncHud(true);
    return true;
  }

  function openSpotModal(spotId) {
    const spot = getSpotById(spotId);
    if (!spot) return;
    activeModal = { kind: 'spot', spotId: spot.id };
    const avail = getAvailableGuards();
    selectedGuards = Math.max(1, Math.min(avail || 1, Math.ceil((avail || 1) * 0.5)));
    renderModal();
    if (overlayEl) overlayEl.style.display = 'flex';
  }

  function openCastleModal() {
    activeModal = { kind: 'castle' };
    renderModal();
    if (overlayEl) overlayEl.style.display = 'flex';
  }

  function closeModal() {
    activeModal = null;
    if (overlayEl) overlayEl.style.display = 'none';
  }

  function renderModal() {
    if (!overlayEl || !activeModal) return;

    if (activeModal.kind === 'castle') {
      const pending = totalPendingLoot();
      const summary = formatLootSummary(state.pendingLoot);
      overlayEl.innerHTML =
        '<div class="ts-we-modal">' +
          '<div class="ts-we-mhead"><h3>🏰 Seu Castelo</h3><button type="button" class="ts-we-close" id="ts-we-mclose">✕</button></div>' +
          '<div class="ts-we-mbody">' +
            '<div class="ts-we-statbox">' +
              '<div class="ts-we-stat"><span>Guardas Livres</span><strong>' + formatNum(getAvailableGuards()) + ' / ' + formatNum(getTotalTroops()) + '</strong></div>' +
              '<div class="ts-we-stat"><span>Poder de Ataque</span><strong>' + formatNum(getPlayerAttackPower()) + '</strong></div>' +
              '<div class="ts-we-stat"><span>Coletas Feitas</span><strong>' + formatNum(state.stats.gathers) + '</strong></div>' +
              '<div class="ts-we-stat"><span>Vitórias em Incursão</span><strong>' + formatNum(state.stats.raidsWon) + '</strong></div>' +
            '</div>' +
            (pending > 0
              ? '<p class="ts-we-note good">Saque aguardando entrada no Reino: <strong>' + esc(summary) + '</strong></p>' +
                '<button type="button" class="ts-we-btn green" id="ts-we-mapply">Aplicar Saque no Reino</button>'
              : '<p class="ts-we-note">Arraste o mapa com 1 dedo para explorar e toque nos nós das estradas para coletar ou atacar.</p>') +
            '<button type="button" class="ts-we-btn" id="ts-we-mcenter">Centralizar Câmera</button>' +
          '</div>' +
        '</div>';
      overlayEl.querySelector('#ts-we-mclose').addEventListener('click', closeModal);
      overlayEl.querySelector('#ts-we-mcenter').addEventListener('click', () => { centerOnCastle(true); closeModal(); });
      const ap = overlayEl.querySelector('#ts-we-mapply');
      if (ap) ap.addEventListener('click', () => { commitPendingLootToKingdom(); closeModal(); });
      return;
    }

    const spot = getSpotById(activeModal.spotId);
    if (!spot) return;
    const now = Date.now();
    const lv = getSpotLevel(spot);
    const march = findMarchForSpot(spot.id);
    const respawnAt = getSpotRespawnAt(spot.id);
    const multSaque = getLiveOpsMult('saque_dobro');

    if (march) {
      const info = getMarchMotion(march, now);
      const isReady = march.type === 'gather' && info.phase === 'ready';
      const label = info.phase === 'outbound' ? 'Marchando pelas estradas' : (info.phase === 'acting' ? (march.type === 'raid' ? 'Combate em andamento' : 'Coletando recursos') : (info.phase === 'returning' ? 'Retornando ao Castelo' : 'Pronto'));
      overlayEl.innerHTML =
        '<div class="ts-we-modal">' +
          '<div class="ts-we-mhead"><h3>' + esc(spot.icon + ' ' + spot.name) + '</h3><button type="button" class="ts-we-close" id="ts-we-mclose">✕</button></div>' +
          '<div class="ts-we-mbody">' +
            '<div class="ts-we-statbox">' +
              '<div class="ts-we-stat"><span>Fase Atual</span><strong id="ts-we-mphase">' + esc(label) + '</strong></div>' +
              '<div class="ts-we-stat"><span>Restante</span><strong id="ts-we-mrem">' + formatDuration(info.remSec) + '</strong></div>' +
            '</div>' +
            '<div class="ts-we-mbar"><div id="ts-we-mfill" class="ts-we-mfill ' + (march.type === 'raid' ? 'raid' : '') + '" style="width:' + info.progress.toFixed(1) + '%"></div></div>' +
            (isReady
              ? '<button type="button" class="ts-we-btn green" id="ts-we-mcol">Recolher Saque</button>'
              : '<button type="button" class="ts-we-btn" id="ts-we-mclose2">Acompanhar no Mapa</button>') +
          '</div>' +
        '</div>';
      overlayEl.querySelector('#ts-we-mclose').addEventListener('click', closeModal);
      const c2 = overlayEl.querySelector('#ts-we-mclose2');
      if (c2) c2.addEventListener('click', closeModal);
      const col = overlayEl.querySelector('#ts-we-mcol');
      if (col) col.addEventListener('click', () => { collectReadyGather(march.id); closeModal(); });
      return;
    }

    if (respawnAt > now) {
      overlayEl.innerHTML =
        '<div class="ts-we-modal">' +
          '<div class="ts-we-mhead"><h3>' + esc(spot.icon + ' ' + spot.name) + '</h3><button type="button" class="ts-we-close" id="ts-we-mclose">✕</button></div>' +
          '<div class="ts-we-mbody">' +
            '<p class="ts-we-note">Este local está se recuperando. Retorno estimado em <strong id="ts-we-mresp">' + formatDuration((respawnAt - now) / 1000) + '</strong>.</p>' +
            '<button type="button" class="ts-we-btn" id="ts-we-mclose2">Voltar ao Mapa</button>' +
          '</div>' +
        '</div>';
      overlayEl.querySelector('#ts-we-mclose').addEventListener('click', closeModal);
      overlayEl.querySelector('#ts-we-mclose2').addEventListener('click', closeModal);
      return;
    }

    if (spot.kind === 'resource') {
      const stock = getSpotStock(spot);
      const avail = getAvailableGuards();
      const maxG = Math.max(1, avail);
      selectedGuards = clamp(selectedGuards, 1, maxG);
      const estYield = avail > 0 ? computeGatherYield(spot, selectedGuards) : 0;
      const travelSec = Math.round(routeTravelMs(spot.id) / 1000);
      const meta = RES_LABELS[spot.res] || RES_LABELS.gold;

      overlayEl.innerHTML =
        '<div class="ts-we-modal">' +
          '<div class="ts-we-mhead"><h3>' + esc(spot.icon + ' ' + spot.name + ' • Nv.' + lv) + '</h3><button type="button" class="ts-we-close" id="ts-we-mclose">✕</button></div>' +
          '<div class="ts-we-mbody">' +
            '<div class="ts-we-statbox">' +
              '<div class="ts-we-stat"><span>Estoque</span><strong>' + meta.icon + ' ' + formatNum(stock) + '</strong></div>' +
              '<div class="ts-we-stat"><span>Tempo de Coleta</span><strong>' + spot.durationSec + 's (+' + (travelSec * 2) + 's rota)</strong></div>' +
            '</div>' +
            '<div class="ts-we-slider-row">' +
              '<div style="display:flex;justify-content:space-between;font-size:12px;"><span>Guardas enviados</span><strong id="ts-we-glbl">' + selectedGuards + ' / ' + avail + '</strong></div>' +
              '<input type="range" id="ts-we-grange" min="1" max="' + maxG + '" value="' + selectedGuards + '" ' + (avail <= 0 ? 'disabled' : '') + ' />' +
              '<div class="ts-we-qbtns">' +
                '<button type="button" class="ts-we-qbtn" data-q="0.25">25%</button>' +
                '<button type="button" class="ts-we-qbtn" data-q="0.5">50%</button>' +
                '<button type="button" class="ts-we-qbtn" data-q="1">100%</button>' +
              '</div>' +
            '</div>' +
            '<p class="ts-we-note good">Carga estimada: <strong id="ts-we-yest">' + meta.icon + ' +' + formatNum(estYield) + ' ' + meta.name + '</strong>' + (multSaque > 1 ? ' (LiveOps ' + multSaque + 'x)' : '') + '</p>' +
            '<button type="button" class="ts-we-btn" id="ts-we-send" ' + (avail <= 0 || state.marches.length >= MAX_MARCHES ? 'disabled' : '') + '>Enviar Guardas</button>' +
          '</div>' +
        '</div>';

      overlayEl.querySelector('#ts-we-mclose').addEventListener('click', closeModal);
      const range = overlayEl.querySelector('#ts-we-grange');
      const glbl = overlayEl.querySelector('#ts-we-glbl');
      const yest = overlayEl.querySelector('#ts-we-yest');
      function updateEstimate(val) {
        selectedGuards = clamp(safeInt(val, 1, 1), 1, maxG);
        if (range) range.value = String(selectedGuards);
        if (glbl) glbl.textContent = selectedGuards + ' / ' + avail;
        if (yest) yest.textContent = meta.icon + ' +' + formatNum(avail > 0 ? computeGatherYield(spot, selectedGuards) : 0) + ' ' + meta.name;
      }
      if (range) range.addEventListener('input', () => updateEstimate(range.value));
      overlayEl.querySelectorAll('.ts-we-qbtn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const pct = Number(btn.getAttribute('data-q')) || 0.5;
          updateEstimate(Math.max(1, Math.round(avail * pct)));
        });
      });
      const sendBtn = overlayEl.querySelector('#ts-we-send');
      if (sendBtn) sendBtn.addEventListener('click', () => startGather(spot.id, selectedGuards));
      return;
    }

    // Modal de inimigo / incursão
    const pPow = getPlayerAttackPower();
    const ePow = Math.round(spot.power * (1 + (lv - spot.level) * 0.14));
    const goldR = Math.round(spot.gold * (1 + (lv - spot.level) * 0.22) * multSaque);
    const bonusR = Math.round(spot.bonusAmt * (1 + (lv - spot.level) * 0.18) * multSaque);
    const bMeta = RES_LABELS[spot.bonusRes] || RES_LABELS.wood;
    const favorable = pPow >= ePow * 0.82;

    overlayEl.innerHTML =
      '<div class="ts-we-modal">' +
        '<div class="ts-we-mhead"><h3>' + esc(spot.icon + ' ' + spot.name + ' • Nv.' + lv) + '</h3><button type="button" class="ts-we-close" id="ts-we-mclose">✕</button></div>' +
        '<div class="ts-we-mbody">' +
          '<div class="ts-we-statbox">' +
            '<div class="ts-we-stat"><span>Poder Inimigo</span><strong style="color:#fca5a5;">⚔️ ' + formatNum(ePow) + '</strong></div>' +
            '<div class="ts-we-stat"><span>Seu Ataque</span><strong style="color:#86efac;">🛡️ ' + formatNum(pPow) + '</strong></div>' +
            '<div class="ts-we-stat"><span>Ouro Estimado</span><strong style="color:#fde047;">🪙 +' + formatNum(goldR) + '</strong></div>' +
            '<div class="ts-we-stat"><span>Bônus</span><strong>' + bMeta.icon + ' +' + formatNum(bonusR) + '</strong></div>' +
          '</div>' +
          '<p class="ts-we-note ' + (favorable ? 'good' : 'bad') + '">' +
            (favorable
              ? 'Vantagem tática! Batalha em tempo real de ~' + ((spot.combatMs || 6200) / 1000).toFixed(1) + 's direto no Canvas.'
              : 'Alvo perigoso! Reforce suas tropas no Quartel para maior chance de vitória.') +
          '</p>' +
          '<button type="button" class="ts-we-btn red" id="ts-we-attack" ' + (pPow <= 0 || state.marches.length >= MAX_MARCHES ? 'disabled' : '') + '>Iniciar Incursão</button>' +
        '</div>' +
      '</div>';

    overlayEl.querySelector('#ts-we-mclose').addEventListener('click', closeModal);
    const atkBtn = overlayEl.querySelector('#ts-we-attack');
    if (atkBtn) atkBtn.addEventListener('click', () => startRaid(spot.id));
  }

  // =========================================================
  // INICIALIZAÇÃO & LIFECYCLE
  // =========================================================
  function handleWorldOpen() {
    if (!ensureEngineDom()) return;
    if (!terrainCanvas) {
      generateDynamicProps();
      terrainCanvas = buildTerrainCanvas();
    }
    resizeCanvas();
    const r = frameEl ? frameEl.getBoundingClientRect() : null;
    if (!hasCenteredInitial && r && r.width >= 100 && r.height >= 100) {
      hasCenteredInitial = true;
      centerOnCastle(false);
    }
    syncHud(true);
    renderCanvas();
    ensureLoop();
  }

  function init() {
    injectStyles();
    loadState();
    generateDynamicProps();
    terrainCanvas = buildTerrainCanvas();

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
        else stopLoop();
      });
      tabObserver.observe(worldTab, { attributes: true, attributeFilter: ['class'] });
    }

    if (typeof ResizeObserver === 'function') {
      const target = document.getElementById('world-frame');
      if (target) {
        resizeObserver = new ResizeObserver(() => {
          if (isWorldTabActive()) { resizeCanvas(); renderCanvas(); }
        });
        resizeObserver.observe(target);
      }
    }
    window.addEventListener('resize', () => {
      if (isWorldTabActive()) { resizeCanvas(); renderCanvas(); }
    }, { passive: true });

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
      if (document.hidden) stopLoop();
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
  }

  window.TDS_WORLD_EXP = {
    __v4: true,
    open: handleWorldOpen,
    getState: () => state,
    closeModal: closeModal,
    applyPending: commitPendingLootToKingdom,
    centerCamera: () => centerOnCastle(true),
    exploreRegion: exploreRegion
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
