/* Trono de Sangue — Motor 2D HTML5 Canvas v25: Mundo Contínuo 100x100, 3 LODs & 6 Novas Feras (world-expeditions.js)
 * 100% isolado: preserva todos os 17 PNGs anteriores de assets/world/ + 6 novas feras, 11 PNGs em assets/heroes/, 1798563308190.jpg, server/server.js e chaves legadas.
 *
 * Novidades v25 (Mundo Contínuo 100x100):
 * - Grade contínua 100x100 (0..99, 0..99) consumindo window.TDS_WORLD_DATA com 5 biomas, culling por viewport e rotas sobre pontes.
 * - 3 Níveis de Zoom (Perto: avatar/[TAG]+Nome; Médio: brasões compactos; Longe: minimapa estratégico por pontos).
 * - Identidade real do jogador no Castelo + avatar do perfil + Busca global (jogadores, [TAG], criaturas, X,Y) + Realocar Castelo (X,Y).
 * - Novas feras integradas via catálogo extensível WORLD_CREATURES: Javali, Urso, Serpente, Águia, Grifo e Hidra.
 */
(function () {
  'use strict';

  if (window.TDS_WORLD_EXP && window.TDS_WORLD_EXP.__v26) return;

  const WD = window.TDS_WORLD_DATA || null;

  const SAVE_KEY = 'trono_de_sangue_v2';
  const STORE_KEY = 'trono_mundo_exp_v2';
  const LEGACY_KEY = 'trono_mundo_exp_v1';
  const EXTRAS_KEY = 'trono_extras_v1';
  const CITADEL_SYS_KEY = 'trono_citadel_systems_v1';
  const REOPEN_FLAG = 'ts_we_reopen_world';
  const DAYMODE_KEY = 'ts_we_daymode_v1'; // sessionStorage apenas (não toca no localStorage)

  const STYLE_ID = 'ts-we-styles';
  const STAGE_ID = 'ts-we-stage';
  const CANVAS_ID = 'ts-we-canvas';
  const HUD_ID = 'ts-we-hud';
  const INV_ALERT_ID = 'ts-we-inv-alert';
  const CARAVAN_ALERT_ID = 'ts-we-caravan-alert';
  const TRACKER_ID = 'ts-we-tracker';
  const ARROW_ID = 'ts-we-home-arrow';
  const CONTROLS_ID = 'ts-we-controls';
  const SEARCH_BTN_ID = 'ts-we-search-btn';
  const SEARCH_PANEL_ID = 'ts-we-search-panel';
  const COORD_PILL_ID = 'ts-we-coord-pill';
  const OVERLAY_ID = 'ts-we-overlay';
  const TOAST_ID = 'ts-we-toast';
  const WORLD_BODY_CLS = 'ts-we-world-active';

  const MAP_BG_CANDIDATES = ['./1798563308190.jpg', './mundo-bg.jpg', './assets/mapa-mundo-bg.webp'];
  const WORLD_SPRITE_BASE = './assets/world/';
  const WORLD_SPRITE_FILES = {
    castle_player:  'castelo-jogador.png',
    // Skins usam caminhos canônicos desde a raiz; evitar ../ em URLs de assets/cache.
    castle_skin_fortaleza_real: './assets/castle-classic.png',
    castle_skin_bastilha_glacial: './assets/castle-glacial.png?v=48',
    castle_skin_santuario_elfico: './assets/castle-elf.png',
    castle_skin_cidadela_solar: './assets/castle-desert.png',
    castle_skin_bastiao_obsidiana: './assets/castle-obsidian.png',
    castle_skin_marcha_brasas: './assets/castle-obsidian.png',
    castle_skin_palacio_celestial: './assets/castle-celestial.png',
    bot_ally:       'castelo-aliado.png',
    bot_rival:      'castelo-rival.png',
    camp:           'acampamento.png',
    beast_wolf:     'fera-lobo.png',
    beast_scorpion: 'fera-escorpiao.png',
    beast_lion:     'fera-leao.png',
    beast_dragon:   'fera-dragao.png',
    beast_javali:   'javali-selvagem.png',
    beast_urso:     'urso-das-cavernas.png',
    beast_serpente: 'serpente-gigante.png',
    beast_aguia:    'aguia-gigante.png',
    beast_grifo:    'grifo-das-montanhas.png',
    beast_hidra:    'hidra-do-pantano.png',
    res_food:       'rec-campo.png',
    res_wood:       'rec-floresta.png',
    res_stone:      'rec-montanha.png',
    res_iron:       'rec-mina.png'
  };
  const MARCH_SHEET_FILES = {
    chariot: 'carruagem-farao.png',
    troops:  'sprites-tropas.png',
    heroes:  'sprites-herois.png',
    caravan: 'caravana_dourada.png'
  };
  // Recorte normalizado de cabeça/busto após trim da bounding box de cada herói
  const HERO_PORTRAIT_CROPS = {
    alaric: { cx: 0.46, cy: 0.19, size: 0.35 },
    lyra:   { cx: 0.50, cy: 0.19, size: 0.34 },
    kael:   { cx: 0.46, cy: 0.22, size: 0.32 },
    bram:   { cx: 0.44, cy: 0.20, size: 0.34 }
  };

  const GRID_SIZE = WD ? WD.GRID_SIZE : 100;
  const TILE_PX = WD ? WD.TILE_PX : 96;
  const WORLD_W = WD ? WD.WORLD_W : (GRID_SIZE * TILE_PX); // 9600
  const WORLD_H = WD ? WD.WORLD_H : (GRID_SIZE * TILE_PX); // 9600
  const BRIDGE_POS = (WD && WD.BRIDGE_CELLS && WD.BRIDGE_CELLS[0])
    ? WD.gridToWorld(WD.BRIDGE_CELLS[0].gx, WD.BRIDGE_CELLS[0].gy)
    : { gx: 45, gy: 57, x: 45.5 * TILE_PX, y: 57.5 * TILE_PX };
  let CASTLE_POS = (WD && typeof WD.getPlayerCastleCoord === 'function')
    ? WD.getPlayerCastleCoord()
    : { gx: 42, gy: 58, x: 42.5 * TILE_PX, y: 58.5 * TILE_PX };

  const MAX_MARCHES = 2;
  const MAX_PENDING = 5000000;
  const WALK_SPEED_PX_S = 168;
  const ENERGY_MAX = 100;
  const ENERGY_REGEN_MS = 18000; // +1 energia a cada 18s (salvo no localStorage)
  const INVASION_MIN_MS = 180000; // 3 min de jogo ativo na aba Mundo
  const INVASION_MAX_MS = 300000; // 5 min de jogo ativo na aba Mundo
  const INVASION_FIGHT_MS = 4600;
  const MAX_BOT_PATROLS = 2;
  const MAX_PARTICLES = 210;
  const MAX_SMOKE = 95;
  const MAX_FLOATS = 38;
  const MAX_SLASHES = 22;
  const MAX_ARROWS = 28;
  const MAX_RINGS = 16;
  const MAX_COINS = 46;
  const MAX_FLAMES = 78;

  const origSetItem = Storage.prototype.setItem;

  const TROOP_META = [
    { id: 'infantry', name: 'Infantaria', icon: '🛡️', power: 14, carry: 14, color: '#93c5fd' },
    { id: 'archers',  name: 'Arqueiros',  icon: '🏹', power: 22, carry: 11, color: '#86efac' },
    { id: 'cavalry',  name: 'Cavalaria',  icon: '🐎', power: 36, carry: 16, color: '#fde047' }
  ];

  const HEROES = [
    {
      id: 'alaric', name: 'Sir Alaric', icon: '🛡️', color: '#60a5fa', role: 'Guardião',
      shortBonus: 'Inf. +15%',
      desc: '+15% Poder de Infantaria na marcha.',
      infMult: 0.15, arcMult: 0, cavMult: 0, speedMult: 0, loadMult: 0
    },
    {
      id: 'lyra', name: 'Lyra', icon: '🏹', color: '#4ade80', role: 'Caçadora',
      shortBonus: 'Arq. +15%',
      desc: '+15% Poder de Arqueiros na marcha.',
      infMult: 0, arcMult: 0.15, cavMult: 0, speedMult: 0, loadMult: 0
    },
    {
      id: 'kael', name: 'Kael', icon: '🐎', color: '#facc15', role: 'Cavaleiro',
      shortBonus: 'Cav./Vel. +20%',
      desc: '+20% Cavalaria e +20% Velocidade de marcha.',
      infMult: 0, arcMult: 0, cavMult: 0.20, speedMult: 0.20, loadMult: 0
    },
    {
      id: 'bram', name: 'Bram', icon: '🎒', color: '#fb923c', role: 'Intendente',
      shortBonus: 'Carga +20%',
      desc: '+20% Capacidade de Carga e Coleta.',
      infMult: 0, arcMult: 0, cavMult: 0, speedMult: 0, loadMult: 0.20
    }
  ];

  const RES_LABELS = {
    food:  { name: 'Comida',  icon: '🌾', color: '#facc15' },
    wood:  { name: 'Madeira', icon: '🪵', color: '#d97706' },
    stone: { name: 'Pedra',   icon: '🪨', color: '#cbd5e1' },
    iron:  { name: 'Ferro',   icon: '⛓️', color: '#94a3b8' },
    gold:  { name: 'Ouro',    icon: '🪙', color: '#fde047' }
  };

  const SPOTS = (WD && Array.isArray(WD.WORLD_SPOTS) && WD.WORLD_SPOTS.length) ? WD.WORLD_SPOTS : [];
  const INVASION_SOURCES = ['beast_wolf', 'mob_west', 'raider_camp', 'beast_scorpion', 'raider_horde', 'mob_east', 'beast_lion', 'sp_javali_start', 'sp_aguia_start'];

  const _routeCache = Object.create(null);
  const _invRouteCache = Object.create(null);
  const _botPatrolCache = Object.create(null);
  let _lastCastleKey = '';

  function buildPolyline(pts) {
    const clean = (Array.isArray(pts) && pts.length) ? pts : [{ x: CASTLE_POS.x, y: CASTLE_POS.y }, { x: CASTLE_POS.x + 80, y: CASTLE_POS.y - 60 }];
    const cum = [0];
    let total = 0;
    for (let i = 1; i < clean.length; i++) {
      total += Math.hypot(clean[i].x - clean[i - 1].x, clean[i].y - clean[i - 1].y);
      cum.push(total);
    }
    return { pts: clean, cum, total: Math.max(1, total) };
  }

  function ensureRouteOriginFresh() {
    if (!WD || typeof WD.getPlayerCastleCoord !== 'function') return;
    const cur = WD.getPlayerCastleCoord();
    const k = cur.gx + ',' + cur.gy;
    if (k !== _lastCastleKey || CASTLE_POS.x !== cur.x || CASTLE_POS.y !== cur.y) {
      CASTLE_POS = { gx: cur.gx, gy: cur.gy, x: cur.x, y: cur.y };
      _lastCastleKey = k;
      Object.keys(_routeCache).forEach((id) => { delete _routeCache[id]; });
      Object.keys(_invRouteCache).forEach((id) => { delete _invRouteCache[id]; });
    }
  }

  function getRoutePoly(spotId) {
    ensureRouteOriginFresh();
    if (_routeCache[spotId]) return _routeCache[spotId];
    const s = getSpotById(spotId) || SPOTS[0] || { x: CASTLE_POS.x + 140, y: CASTLE_POS.y - 120 };
    const pts = (WD && typeof WD.computeGridRoute === 'function')
      ? WD.computeGridRoute(CASTLE_POS.x, CASTLE_POS.y, s.x, s.y)
      : [{ x: CASTLE_POS.x, y: CASTLE_POS.y }, { x: s.x, y: s.y }];
    const poly = buildPolyline(pts);
    _routeCache[spotId] = poly;
    return poly;
  }

  function getInvRoutePoly(spotId) {
    ensureRouteOriginFresh();
    const key = spotId || 'mob_west';
    if (_invRouteCache[key]) return _invRouteCache[key];
    const fwd = getRoutePoly(key);
    const poly = buildPolyline(fwd.pts.slice().reverse());
    _invRouteCache[key] = poly;
    return poly;
  }

  function getBotPatrolPoly(botId) {
    if (_botPatrolCache[botId]) return _botPatrolCache[botId];
    const bot = getSpotById(botId);
    if (!bot || bot.kind !== 'bot') return null;
    const target = bot.patrolTarget ? getSpotById(bot.patrolTarget) : null;
    const dest = target || { x: clamp(bot.x + 130, 60, WORLD_W - 60), y: clamp(bot.y + 95, 60, WORLD_H - 60) };
    const rawPts = (WD && typeof WD.computeGridRoute === 'function')
      ? WD.computeGridRoute(bot.x, bot.y, dest.x, dest.y)
      : [{ x: bot.x, y: bot.y }, dest];
    const poly = buildPolyline(rawPts);
    _botPatrolCache[botId] = poly;
    return poly;
  }

  function samplePolyline(poly, dist) {
    if (!poly || !poly.pts.length) return { x: CASTLE_POS.x, y: CASTLE_POS.y, tx: 1, ty: 0 };
    const clamped = Math.max(0, Math.min(poly.total, dist));
    let i = 1;
    while (i < poly.cum.length - 1 && poly.cum[i] < clamped) i++;
    const a = poly.pts[i - 1], b = poly.pts[i];
    const segLen = Math.max(0.0001, poly.cum[i] - poly.cum[i - 1]);
    const t = Math.max(0, Math.min(1, (clamped - poly.cum[i - 1]) / segLen));
    const dx = b.x - a.x, dy = b.y - a.y, inv = 1 / (Math.hypot(dx, dy) || 1);
    return { x: a.x + dx * t, y: a.y + dy * t, tx: dx * inv, ty: dy * inv };
  }

  function routeTravelMs(spotId, speedMult) {
    const poly = getRoutePoly(spotId);
    const spd = Math.max(0.5, Number(speedMult) || 1);
    return Math.round(clamp(((poly ? poly.total : 420) / (WALK_SPEED_PX_S * spd)) * 1000, 2600, 14000));
  }

  function formatClockHMS(sec) {
    const s = Math.max(0, Math.ceil(sec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
  }

  // Runtime
  let state = null;
  let frameEl = null, stageEl = null, canvasEl = null, ctx = null;
  let mapBgImg = null, mapBgReady = false, mapBgSrc = '', mapBgStarted = false;
  let macroMapCanvas = null;
  let playerAvImg = null, playerAvSrc = '';
  let worldSprites = Object.create(null), worldSpritesStarted = false;
  let lastCastleSkinDraw = null;
  let lastMarchSkinDraw = null;
  let marchSheetsStarted = false;
  let marchSprites = {
    chariot: null,
    caravan: null,
    troops: Object.create(null),
    heroes: Object.create(null),
    portraits: Object.create(null)
  };
  const spritesStatus = {
    base: WORLD_SPRITE_BASE,
    sheets: {
      chariot: { src: WORLD_SPRITE_BASE + MARCH_SHEET_FILES.chariot, state: 'idle', ok: false },
      troops:  { src: WORLD_SPRITE_BASE + MARCH_SHEET_FILES.troops,  state: 'idle', ok: false },
      heroes:  { src: WORLD_SPRITE_BASE + MARCH_SHEET_FILES.heroes,  state: 'idle', ok: false },
      caravan: { src: WORLD_SPRITE_BASE + MARCH_SHEET_FILES.caravan, state: 'idle', ok: false }
    },
    ready: {
      chariot: false,
      caravan: false,
      troops: { infantry: false, archers: false, cavalry: false, supply_wagon: false },
      heroes: { alaric: false, lyra: false, kael: false, bram: false },
      portraits: { alaric: false, lyra: false, kael: false, bram: false }
    },
    world: { total: Object.keys(WORLD_SPRITE_FILES).length, ready: 0, failed: [] },
    errors: []
  };

  function getZoomLod() {
    const z = cam.zoom || 0.50;
    if (z < 0.16) return 'far';
    if (z < 0.48) return 'mid';
    return 'close';
  }

  function refreshPlayerAvatarImg(src) {
    const s = src || (WD && typeof WD.getPlayerIdentity === 'function' ? WD.getPlayerIdentity().avatarSrc : '') || 'assets/heroes/alaric.png';
    if (!s || s === playerAvSrc) return;
    playerAvSrc = s;
    if (typeof Image !== 'function') return;
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => { if (isWorldTabActive()) renderCanvas(); };
    im.src = s;
    playerAvImg = im;
  }

  function getCaravanWorldRoute() {
    if (WD && typeof WD.gridToWorld === 'function') {
      return [
        WD.gridToWorld(38, 52),
        WD.gridToWorld(43, 56),
        WD.gridToWorld(45, 57),
        WD.gridToWorld(49, 60)
      ];
    }
    return [
      { x: BRIDGE_POS.x - 420, y: BRIDGE_POS.y - 320 },
      { x: BRIDGE_POS.x - 160, y: BRIDGE_POS.y - 80 },
      { x: BRIDGE_POS.x,       y: BRIDGE_POS.y },
      { x: BRIDGE_POS.x + 360, y: BRIDGE_POS.y + 240 }
    ];
  }

  let hudEl = null, invAlertEl = null, caravanAlertEl = null, trioAlertEl = null, trackerEl = null, arrowEl = null, controlsEl = null, searchBtnEl = null, searchPanelEl = null, coordPillEl = null, overlayEl = null, toastEl = null;
  let lastTrioAlertSig = '';
  let toastTimer = null, resizeObserver = null, tabObserver = null, rafId = null;
  let lastFrameTs = 0, simTime = 0, hudSyncAcc = 0, ambientSmokeAcc = 0;
  let viewW = 360, viewH = 500, dpr = 1;
  let activeModal = null, nextSeq = 1, lastHudSig = '', lastHudPending = -1, lastInvAlertSig = '', lastCaravanAlertSig = '', lastTrackerSig = '', lastArrowSig = '', lastSearchSig = '', lastCoordSig = '', trackerCollapsed = false;
  let dayNightMode = 'auto', debugHour = null;
  try { if (sessionStorage.getItem(DAYMODE_KEY) === 'day') dayNightMode = 'day'; } catch (_) {}
  let searchOpen = false, searchTab = 'beasts', searchQuery = '', searchHighlight = null;
  let explorePulse = 0, hasCenteredInitial = false;
  let draft = { troops: { infantry: 0, archers: 0, cavalry: 0 }, heroes: ['alaric', 'lyra'], pickerSlot: -1, preset: 'balanced' };

  const cam = {
    x: CASTLE_POS.x, y: CASTLE_POS.y, zoom: 0.72, minZoom: 0.04, maxZoom: 1.85,
    vx: 0, vy: 0, targetX: null, targetY: null, targetZoom: null,
    shakeMag: 0, shakeTime: 0, shakeDur: 0.25
  };

  const gesture = {
    pointers: new Map(), isDragging: false, movedDist: 0,
    lastX: 0, lastY: 0, lastTime: 0, pinchDist: 0, pinchZoom: 0.72
  };

  let clouds = [], embers = [], glints = [], flock = [];
  let particles = [], smoke = [], floats = [], slashes = [], arrows = [], rings = [], coins = [], flames = [];
  let combatRuntime = Object.create(null);
  let dustAcc = Object.create(null), workAcc = Object.create(null), squadDist = Object.create(null), spotFlash = Object.create(null);

  // =========================================================
  // UTILITÁRIOS E HELPERS CANVAS
  // =========================================================
  const safeInt = (v, fb, mn, mx) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return fb;
    let out = Math.floor(n);
    if (mn !== undefined && out < mn) out = mn;
    if (mx !== undefined && out > mx) out = mx;
    return out;
  };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const formatNum = (n) => safeInt(n, 0, 0).toLocaleString('pt-BR');
  const formatDuration = (sec) => {
    const s = Math.max(0, Math.ceil(sec));
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  };
  function hashRand(seed) {
    let s = (seed >>> 0) || 1;
    return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  }
  function rr(c, x, y, w, h, r) {
    const q = Math.min(r, w / 2, h / 2);
    c.beginPath(); c.moveTo(x + q, y);
    c.arcTo(x + w, y, x + w, y + h, q); c.arcTo(x + w, y + h, x, y + h, q);
    c.arcTo(x, y + h, x, y, q); c.arcTo(x, y, x + w, y, q); c.closePath();
  }
  function ell(c, x, y, rx, ry, fill, rot) {
    c.fillStyle = fill; c.beginPath(); c.ellipse(x, y, rx, ry, rot || 0, 0, Math.PI * 2); c.fill();
  }
  function circ(c, x, y, r, fill, stroke, lw) {
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 1.5; c.stroke(); }
  }
  function polyPath(c, pts, fill, stroke, lw) {
    c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
    c.closePath();
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 1.5; c.stroke(); }
  }
  function glow(c, x, y, r, innerColor, outerColor) {
    const g = c.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, innerColor); g.addColorStop(1, outerColor);
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
  }
  // Sombra projetada consistente (luz vindo do Noroeste -> sombra cai para Sudeste)
  function castShadow(c, x, y, rx, ry, alpha) {
    ell(c, x + rx * 0.34, y + ry * 0.25, rx * 1.15, ry * 0.85, 'rgba(6, 12, 10, ' + (alpha == null ? 0.32 : alpha) + ')', 0.24);
  }

  // =========================================================
  // ÁUDIO PROCEDURAL OFFLINE (WEB AUDIO API)
  // =========================================================
  let audioCtx = null;
  let noiseBuf = null;
  let lastSteelAt = 0;
  let lastRoarAt = 0;

  function isSoundAllowed() {
    try {
      const btn = document.getElementById('btn-sound');
      if (btn && btn.style && btn.style.opacity !== '') {
        if (parseFloat(btn.style.opacity) < 0.7) return false;
      } else {
        const save = readGameSave();
        if (save && typeof save.soundOn === 'boolean' && !save.soundOn) return false;
      }
      const exRaw = localStorage.getItem(EXTRAS_KEY);
      if (exRaw) {
        const ex = JSON.parse(exRaw);
        if (ex && typeof ex.sound === 'boolean' && !ex.sound) return false;
      }
    } catch (_) {}
    return true;
  }

  function getAudioCtx() {
    if (!isSoundAllowed()) return null;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
        audioCtx.resume().catch(() => {});
      }
      if (!noiseBuf && typeof audioCtx.createBuffer === 'function') {
        const len = Math.floor(audioCtx.sampleRate * 0.9);
        const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        noiseBuf = buf;
      }
      return audioCtx;
    } catch (_) { return null; }
  }

  function unlockAudio() {
    if (!isSoundAllowed()) return;
    getAudioCtx();
  }

  function canPlayWorldAudio() {
    return !document.hidden && isWorldTabActive() && isSoundAllowed();
  }

  const SFX = {
    // Corneta suave medieval (D4 -> A4) ao enviar marcha/incursão
    horn() {
      if (!canPlayWorldAudio()) return;
      const ac = getAudioCtx(); if (!ac) return;
      const t = ac.currentTime;
      const notes = [293.66, 440.0];
      notes.forEach((freq, idx) => {
        const osc = ac.createOscillator();
        const filt = ac.createBiquadFilter();
        const gain = ac.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq * (idx === 0 ? 0.97 : 0.99), t + idx * 0.11);
        osc.frequency.exponentialRampToValueAtTime(freq, t + idx * 0.11 + 0.08);
        filt.type = 'lowpass';
        filt.frequency.setValueAtTime(520, t + idx * 0.11);
        filt.frequency.exponentialRampToValueAtTime(1180, t + idx * 0.11 + 0.14);
        filt.frequency.exponentialRampToValueAtTime(420, t + idx * 0.11 + 0.56);
        gain.gain.setValueAtTime(0.0001, t + idx * 0.11);
        gain.gain.linearRampToValueAtTime(idx === 0 ? 0.07 : 0.06, t + idx * 0.11 + 0.09);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + idx * 0.11 + 0.58);
        osc.connect(filt); filt.connect(gain); gain.connect(ac.destination);
        osc.start(t + idx * 0.11); osc.stop(t + idx * 0.11 + 0.62);
      });
    },
    // Choque metálico de aço no combate
    steel(isCrit) {
      if (!canPlayWorldAudio()) return;
      const now = Date.now();
      if (now - lastSteelAt < 220) return;
      lastSteelAt = now;
      const ac = getAudioCtx(); if (!ac) return;
      const t = ac.currentTime;
      if (noiseBuf) {
        const src = ac.createBufferSource();
        src.buffer = noiseBuf;
        const bp = ac.createBiquadFilter();
        bp.type = 'bandpass'; bp.frequency.setValueAtTime(isCrit ? 3400 : 2600, t); bp.Q.value = 3.2;
        const g = ac.createGain();
        g.gain.setValueAtTime(isCrit ? 0.095 : 0.065, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
        src.connect(bp); bp.connect(g); g.connect(ac.destination);
        src.start(t); src.stop(t + 0.15);
      }
      const ping = ac.createOscillator();
      const pg = ac.createGain();
      ping.type = 'triangle';
      ping.frequency.setValueAtTime((isCrit ? 1920 : 1480) + (Math.random() - 0.5) * 260, t);
      ping.frequency.exponentialRampToValueAtTime(620, t + 0.16);
      pg.gain.setValueAtTime(isCrit ? 0.06 : 0.038, t);
      pg.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      ping.connect(pg); pg.connect(ac.destination);
      ping.start(t); ping.stop(t + 0.2);
    },
    // Rugido e labareda da baforada do Dragão
    dragon() {
      if (!canPlayWorldAudio()) return;
      const now = Date.now();
      if (now - lastRoarAt < 900) return;
      lastRoarAt = now;
      const ac = getAudioCtx(); if (!ac) return;
      const t = ac.currentTime;
      const growl = ac.createOscillator();
      const gg = ac.createGain();
      const gf = ac.createBiquadFilter();
      growl.type = 'sawtooth';
      growl.frequency.setValueAtTime(132, t);
      growl.frequency.exponentialRampToValueAtTime(52, t + 0.65);
      gf.type = 'lowpass'; gf.frequency.setValueAtTime(340, t);
      gg.gain.setValueAtTime(0.0001, t);
      gg.gain.linearRampToValueAtTime(0.085, t + 0.07);
      gg.gain.exponentialRampToValueAtTime(0.0001, t + 0.72);
      growl.connect(gf); gf.connect(gg); gg.connect(ac.destination);
      growl.start(t); growl.stop(t + 0.75);
      if (noiseBuf) {
        const src = ac.createBufferSource(); src.buffer = noiseBuf;
        const lp = ac.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1400, t);
        lp.frequency.exponentialRampToValueAtTime(320, t + 0.68);
        const ng = ac.createGain();
        ng.gain.setValueAtTime(0.0001, t);
        ng.gain.linearRampToValueAtTime(0.09, t + 0.05);
        ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.72);
        src.connect(lp); lp.connect(ng); ng.connect(ac.destination);
        src.start(t); src.stop(t + 0.75);
      }
    },
    // Tilintar brilhante de moedas ao coletar/aplicar saque ou vencer
    coins() {
      if (!canPlayWorldAudio()) return;
      const ac = getAudioCtx(); if (!ac) return;
      const t = ac.currentTime;
      const freqs = [1318.5, 1760, 2093, 2637];
      freqs.forEach((f, i) => {
        const osc = ac.createOscillator();
        const g = ac.createGain();
        osc.type = 'sine';
        const st = t + i * 0.055;
        osc.frequency.setValueAtTime(f, st);
        osc.frequency.exponentialRampToValueAtTime(f * 1.03, st + 0.14);
        g.gain.setValueAtTime(0.0001, st);
        g.gain.linearRampToValueAtTime(0.055, st + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, st + 0.24);
        osc.connect(g); g.connect(ac.destination);
        osc.start(st); osc.stop(st + 0.26);
      });
    },
    // Som curto de colheita ao aplicar saque no Reino (respeita o botão de mudo #btn-sound)
    harvest() {
      if (!canPlayWorldAudio()) return;
      const ac = getAudioCtx(); if (!ac) return;
      const t = ac.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, i) => {
        const osc = ac.createOscillator();
        const g = ac.createGain();
        osc.type = i === notes.length - 1 ? 'sine' : 'triangle';
        const st = t + i * 0.05;
        osc.frequency.setValueAtTime(f, st);
        osc.frequency.exponentialRampToValueAtTime(f * 1.02, st + 0.14);
        g.gain.setValueAtTime(0.0001, st);
        g.gain.linearRampToValueAtTime(i === notes.length - 1 ? 0.055 : 0.068, st + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, st + 0.22);
        osc.connect(g); g.connect(ac.destination);
        osc.start(st); osc.stop(st + 0.24);
      });
    }
  };

  // =========================================================
  // BRIDGE COM O SAVE DO JOGO & ESTADO PERSISTIDO
  // =========================================================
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
    } catch (_) { return null; }
  }

  function getSpotById(id) {
    for (let i = 0; i < SPOTS.length; i++) if (SPOTS[i].id === id) return SPOTS[i];
    return null;
  }
  function getSpotLevel(spot) {
    return spot.level + safeInt(state && state.exploreBonus && state.exploreBonus[spot.id], 0, 0, 3);
  }
  function getSpotStock(spot) {
    if (!spot || spot.kind !== 'resource') return 0;
    const saved = state && state.spotStocks && state.spotStocks[spot.id];
    const bonus = safeInt(state && state.exploreBonus && state.exploreBonus[spot.id], 0, 0, 3);
    const maxStock = Math.round(spot.baseStock * (1 + bonus * 0.25));
    return (typeof saved === 'number' && Number.isFinite(saved) && saved >= 0) ? saved : maxStock;
  }
  function getSpotRespawnAt(id) {
    const t = state && state.respawns && state.respawns[id];
    return (typeof t === 'number' && Number.isFinite(t)) ? t : 0;
  }
  function getHeroById(id) {
    if (!id) return null;
    try {
      if (window.TDS_HEROES && typeof window.TDS_HEROES.getHeroById === 'function') {
        const eh = window.TDS_HEROES.getHeroById(id);
        if (eh) return eh;
      }
    } catch (_) {}
    for (let i = 0; i < HEROES.length; i++) {
      if (HEROES[i].id === id) {
        return Object.assign({
          tier: 'A',
          stars: 1,
          unlocked: true,
          borderColor: HEROES[i].color,
          lootMult: 0,
          defMult: 0,
          bossDmgMult: 0,
          rallyDmgMult: 0,
          woundReduce: 0
        }, HEROES[i]);
      }
    }
    return null;
  }

  function isPlayableHero(h) {
    return !!(h && (h.unlocked === undefined || h.unlocked));
  }

  function getAllPlayableHeroes() {
    try {
      if (window.TDS_HEROES && typeof window.TDS_HEROES.getUnlockedHeroes === 'function') {
        const list = window.TDS_HEROES.getUnlockedHeroes();
        if (Array.isArray(list) && list.length) return list;
      }
    } catch (_) {}
    return HEROES.map((h) => getHeroById(h.id)).filter(Boolean);
  }

  function sanitizeHeroIds(heroIds) {
    if (!Array.isArray(heroIds)) return [];
    const out = [];
    for (let i = 0; i < heroIds.length && out.length < 2; i++) {
      const h = getHeroById(heroIds[i]);
      if (isPlayableHero(h) && out.indexOf(h.id) === -1) out.push(h.id);
    }
    return out;
  }

  function getEnergyCost(spot) {
    if (!spot) return 10;
    if (Number.isFinite(Number(spot.energyCost)) && Number(spot.energyCost) > 0) return safeInt(spot.energyCost, 15, 1, ENERGY_MAX);
    if (spot.kind === 'resource') return getSpotLevel(spot) >= 3 ? 10 : 8;
    if (spot.isBoss) return 30;
    return spot.id === 'mob_east' ? 20 : 15;
  }

  function syncEnergy(now) {
    if (!state) return ENERGY_MAX;
    const t = Number.isFinite(now) ? now : Date.now();
    let e = safeInt(state.energy, ENERGY_MAX, 0, ENERGY_MAX);
    let upd = Number(state.energyUpdatedAt);
    if (!Number.isFinite(upd) || upd <= 0 || upd > t) {
      state.energy = e;
      state.energyUpdatedAt = t;
      return e;
    }
    if (e >= ENERGY_MAX) {
      state.energy = ENERGY_MAX;
      state.energyUpdatedAt = t;
      return ENERGY_MAX;
    }
    const gained = Math.floor((t - upd) / ENERGY_REGEN_MS);
    if (gained > 0) {
      e = Math.min(ENERGY_MAX, e + gained);
      state.energy = e;
      state.energyUpdatedAt = e >= ENERGY_MAX ? t : (upd + gained * ENERGY_REGEN_MS);
    }
    return e;
  }

  function getEnergyNextSec(now) {
    const t = Number.isFinite(now) ? now : Date.now();
    const cur = syncEnergy(t);
    if (cur >= ENERGY_MAX) return 0;
    const elapsed = Math.max(0, t - (Number(state.energyUpdatedAt) || t));
    return Math.max(1, Math.ceil((ENERGY_REGEN_MS - elapsed) / 1000));
  }

  function getCitadelBonuses() {
    try {
      if (window.TDS_CITADEL_SYS && typeof window.TDS_CITADEL_SYS.getBonuses === 'function') {
        const b = window.TDS_CITADEL_SYS.getBonuses();
        if (b && typeof b === 'object') return b;
      }
    } catch (_) {}
    return {
      infAtkMult: 1, arcAtkMult: 1, cavAtkMult: 1,
      marchSpdMult: 1, marchCapBonus: 0,
      gatherLoadMult: 1, trainSpdMult: 1, gatherBonusMult: 1,
      hospCapMult: 1, healSpdMult: 1, wallDefMult: 1
    };
  }

  function getCitadelTierPowerBonus(troopsObj) {
    try {
      if (window.TDS_CITADEL_SYS && typeof window.TDS_CITADEL_SYS.getTierPowerBonus === 'function') {
        return Math.max(0, Number(window.TDS_CITADEL_SYS.getTierPowerBonus(troopsObj)) || 0);
      }
    } catch (_) {}
    return 0;
  }

  function getMarchTroopCap() {
    try {
      if (window.TDS_CITADEL_SYS && typeof window.TDS_CITADEL_SYS.getMarchCap === 'function') {
        return Math.max(20, safeInt(window.TDS_CITADEL_SYS.getMarchCap(), 20, 20));
      }
    } catch (_) {}
    const save = readGameSave();
    const fortLv = save && save.levels ? safeInt(save.levels.fortaleza, 1, 1, 50) : 1;
    return Math.max(20, fortLv * 20);
  }

  function applyBattleCasualties(troopsObj, won, ratio, contextLabel, heroIds) {
    if (!window.TDS_CITADEL_SYS || typeof window.TDS_CITADEL_SYS.reportCasualties !== 'function') return null;
    if (!troopsObj || typeof troopsObj !== 'object') return null;
    const inf = safeInt(troopsObj.infantry, 0, 0);
    const arc = safeInt(troopsObj.archers, 0, 0);
    const cav = safeInt(troopsObj.cavalry, 0, 0);
    const total = inf + arc + cav;
    if (total <= 0) return null;
    const r = Number.isFinite(ratio) ? ratio : (won ? 1.2 : 0.7);
    let woundRed = 0;
    if (Array.isArray(heroIds)) {
      heroIds.forEach((hid) => {
        const h = getHeroById(hid);
        if (h && h.woundReduce > 0) woundRed += h.woundReduce;
      });
      woundRed = Math.min(0.45, woundRed);
    }
    const baseRate = won ? (r >= 1.5 ? 0.06 : 0.14) : (r >= 0.75 ? 0.26 : 0.36);
    const rate = baseRate * (1 - woundRed);
    const losses = {
      infantry: inf > 0 ? Math.min(inf, Math.max(won ? 0 : 1, Math.round(inf * rate))) : 0,
      archers:  arc > 0 ? Math.min(arc, Math.round(arc * rate * 0.9)) : 0,
      cavalry:  cav > 0 ? Math.min(cav, Math.round(cav * rate * 0.85)) : 0
    };
    if (losses.infantry + losses.archers + losses.cavalry <= 0) {
      if (inf > 0) losses.infantry = 1;
      else if (arc > 0) losses.archers = 1;
      else if (cav > 0) losses.cavalry = 1;
    }
    const rep = window.TDS_CITADEL_SYS.reportCasualties(losses, contextLabel);
    if (rep) rep.losses = losses;
    return rep;
  }

  function readCitadelTroopDelta() {
    try {
      const raw = localStorage.getItem(CITADEL_SYS_KEY);
      if (!raw) return null;
      const p = JSON.parse(raw);
      if (p && p.troopDelta && typeof p.troopDelta === 'object') {
        return {
          infantry: Math.floor(Number(p.troopDelta.infantry) || 0),
          archers: Math.floor(Number(p.troopDelta.archers) || 0),
          cavalry: Math.floor(Number(p.troopDelta.cavalry) || 0)
        };
      }
    } catch (_) {}
    return null;
  }

  function getRpgAffinity(heroIds, spot) {
    try {
      if (window.TDS_WORLD_RPG && typeof window.TDS_WORLD_RPG.getAffinityInfo === 'function') {
        return window.TDS_WORLD_RPG.getAffinityInfo(heroIds, spot);
      }
    } catch (_) {}
    return { category: '', categoryLabel: '', atkMult: 1, speedMult: 1, loadMult: 1, lootMult: 1, items: [], combo: null, summary: '' };
  }

  function getCaravanInfo(now) {
    try {
      if (window.TDS_WORLD_RPG && typeof window.TDS_WORLD_RPG.getCaravanState === 'function') {
        const raw = window.TDS_WORLD_RPG.getCaravanState(now);
        if (!raw) return null;
        const route = getCaravanWorldRoute();
        if (route && route.length >= 2) {
          const poly = buildPolyline(route);
          const s = samplePolyline(poly, clamp(Number(raw.routeFrac) || 0, 0, 1) * poly.total);
          const tx = raw.reverse ? -s.tx : s.tx;
          const ty = raw.reverse ? -s.ty : s.ty;
          return Object.assign({}, raw, {
            x: s.x,
            y: s.y,
            tx,
            ty,
            dir: tx >= -0.05 ? 1 : -1
          });
        }
        return raw;
      }
    } catch (_) {}
    return null;
  }

  function getRpgBossState(spotId) {
    try {
      if (window.TDS_WORLD_RPG && typeof window.TDS_WORLD_RPG.getBossState === 'function') {
        return window.TDS_WORLD_RPG.getBossState(spotId);
      }
    } catch (_) {}
    return null;
  }

  function awardRpgXp(heroIds, xp) {
    try {
      if (window.TDS_WORLD_RPG && typeof window.TDS_WORLD_RPG.awardHeroXp === 'function') {
        return window.TDS_WORLD_RPG.awardHeroXp(heroIds, xp);
      }
    } catch (_) {}
    return { xpGain: 0, leveledUp: [] };
  }

  function recordRpgJournal(entry) {
    try {
      if (window.TDS_WORLD_RPG && typeof window.TDS_WORLD_RPG.recordJournal === 'function') {
        return window.TDS_WORLD_RPG.recordJournal(entry);
      }
    } catch (_) {}
    return null;
  }

  function getTrioDragon() {
    try {
      if (window.TDS_TRIO && typeof window.TDS_TRIO.getDragonInfo === 'function') {
        return window.TDS_TRIO.getDragonInfo();
      }
    } catch (_) {}
    return { stageIndex: 0, speedMult: 1, loadMult: 1, rallyDmgMult: 1, defMult: 1, fliesOnMap: false };
  }

  function getTrioRichVein(spotId, now) {
    try {
      if (window.TDS_TRIO && typeof window.TDS_TRIO.getRichVein === 'function') {
        return window.TDS_TRIO.getRichVein(spotId, now);
      }
    } catch (_) {}
    return null;
  }

  function getTrioStreak(now) {
    try {
      if (window.TDS_TRIO && typeof window.TDS_TRIO.getGatherStreak === 'function') {
        return window.TDS_TRIO.getGatherStreak(now);
      }
    } catch (_) {}
    return { level: 0, armed: false, remSec: 0, pendingGatherApply: false, bonusAdd: 0, bonusMult: 1, nextLevel: 1, nextBonus: 0.10 };
  }

  function makeCaravanSpot(cv) {
    const c = cv || getCaravanInfo(Date.now());
    return {
      id: 'caravan_gold',
      kind: 'caravan',
      icon: '💰',
      short: 'Caravana',
      name: 'Caravana Dourada',
      level: 3,
      power: c ? c.power : 340,
      gold: c ? c.gold : 320,
      energyCost: c ? c.energyCost : 14,
      combatMs: 5400,
      x: c ? c.x : 882,
      y: c ? c.y : 898
    };
  }

  function getTroopsByType() {
    try {
      if (window.TDS_CITADEL_SYS && typeof window.TDS_CITADEL_SYS.getEffectiveTroops === 'function') {
        const eff = window.TDS_CITADEL_SYS.getEffectiveTroops();
        if (eff && typeof eff === 'object') {
          return {
            infantry: safeInt(eff.infantry, 0, 0),
            archers: safeInt(eff.archers, 0, 0),
            cavalry: safeInt(eff.cavalry, 0, 0)
          };
        }
      }
    } catch (_) {}
    const save = readGameSave();
    if (save && save.troops && typeof save.troops === 'object') {
      // Fallback read-only do delta de citadel-systems.js (evita salto 4 -> 15 no boot)
      const delta = readCitadelTroopDelta();
      return {
        infantry: Math.max(0, safeInt(save.troops.infantry, 0, 0) + (delta ? delta.infantry : 0)),
        archers: Math.max(0, safeInt(save.troops.archers, 0, 0) + (delta ? delta.archers : 0)),
        cavalry: Math.max(0, safeInt(save.troops.cavalry, 0, 0) + (delta ? delta.cavalry : 0))
      };
    }
    const total = getTotalTroops();
    const inf = Math.round(total * 0.5);
    const arc = Math.round(total * 0.35);
    return { infantry: inf, archers: arc, cavalry: Math.max(0, total - inf - arc) };
  }

  function getTotalTroops() {
    try {
      if (window.TDS_CITADEL_SYS && typeof window.TDS_CITADEL_SYS.getEffectiveTroops === 'function') {
        const eff = window.TDS_CITADEL_SYS.getEffectiveTroops();
        if (eff) return safeInt(eff.infantry, 0, 0) + safeInt(eff.archers, 0, 0) + safeInt(eff.cavalry, 0, 0);
      }
    } catch (_) {}
    const save = readGameSave();
    if (save && save.troops && typeof save.troops === 'object') {
      const delta = readCitadelTroopDelta();
      return Math.max(0, safeInt(save.troops.infantry, 0, 0) + (delta ? delta.infantry : 0))
        + Math.max(0, safeInt(save.troops.archers, 0, 0) + (delta ? delta.archers : 0))
        + Math.max(0, safeInt(save.troops.cavalry, 0, 0) + (delta ? delta.cavalry : 0));
    }
    const dom = document.getElementById('world-troops');
    if (dom) {
      const p = safeInt((dom.textContent || '').replace(/[^\d]/g, ''), 0, 0);
      if (p > 0) return p;
    }
    return 15;
  }

  function getBusyTroopsByType() {
    const used = { infantry: 0, archers: 0, cavalry: 0 };
    for (let i = 0; i < state.marches.length; i++) {
      const m = state.marches[i];
      if (m.troops && typeof m.troops === 'object') {
        const lost = m.losses || {};
        used.infantry += Math.max(0, safeInt(m.troops.infantry, 0, 0) - safeInt(lost.infantry, 0, 0));
        used.archers += Math.max(0, safeInt(m.troops.archers, 0, 0) - safeInt(lost.archers, 0, 0));
        used.cavalry += Math.max(0, safeInt(m.troops.cavalry, 0, 0) - safeInt(lost.cavalry, 0, 0));
      } else if (m.type === 'gather') {
        const g = safeInt(m.guards, 0, 0);
        used.infantry += g;
      }
    }
    return used;
  }

  function getFreeTroopsByType() {
    const tot = getTroopsByType();
    const busy = getBusyTroopsByType();
    return {
      infantry: Math.max(0, tot.infantry - busy.infantry),
      archers: Math.max(0, tot.archers - busy.archers),
      cavalry: Math.max(0, tot.cavalry - busy.cavalry)
    };
  }

  function getBusyGuards() {
    const b = getBusyTroopsByType();
    return b.infantry + b.archers + b.cavalry;
  }
  const getAvailableGuards = () => {
    const f = getFreeTroopsByType();
    return f.infantry + f.archers + f.cavalry;
  };

  function getKingTechMult() {
    const save = readGameSave();
    const forgeLv = save && save.levels ? safeInt(save.levels.forja, 1, 1) : 1;
    const tactLv = save && save.techs ? safeInt(save.techs.tactics, 0, 0) : 0;
    return (1 + forgeLv * 0.05) * (1 + tactLv * 0.1) * getLiveOpsMult('ataque_bonus');
  }

  function getHeroBonusSummary(heroIds) {
    const out = { infMult: 1, arcMult: 1, cavMult: 1, speedMult: 1, loadMult: 1, lootMult: 1, bossDmgMult: 1, woundReduce: 0, names: [] };
    const seen = Object.create(null);
    const list = Array.isArray(heroIds) ? heroIds : [];
    for (let i = 0; i < Math.min(2, list.length); i++) {
      const h = getHeroById(list[i]);
      if (!isPlayableHero(h) || seen[h.id]) continue;
      seen[h.id] = true;
      out.infMult += h.infMult || 0;
      out.arcMult += h.arcMult || 0;
      out.cavMult += h.cavMult || 0;
      out.speedMult += h.speedMult || 0;
      out.loadMult += h.loadMult || 0;
      out.lootMult += h.lootMult || 0;
      out.bossDmgMult += h.bossDmgMult || 0;
      out.woundReduce = Math.min(0.45, out.woundReduce + (h.woundReduce || 0));
      out.names.push(h.name);
    }
    return out;
  }

  function computeMarchStats(troopsObj, heroIds, spot) {
    const inf = safeInt(troopsObj && troopsObj.infantry, 0, 0);
    const arc = safeInt(troopsObj && troopsObj.archers, 0, 0);
    const cav = safeInt(troopsObj && troopsObj.cavalry, 0, 0);
    const count = inf + arc + cav;
    const techMult = getKingTechMult();
    const hb = getHeroBonusSummary(heroIds);
    const cb = getCitadelBonuses();
    const aff = getRpgAffinity(heroIds, spot);
    const isBossSpot = !!(spot && (spot.isBoss || (window.TDS_WORLD_RPG && window.TDS_WORLD_RPG.BOSS_DEFS && window.TDS_WORLD_RPG.BOSS_DEFS[spot.id])));
    const bossHeroMult = isBossSpot ? (hb.bossDmgMult || 1) : 1;
    const infPow = inf * 14 * hb.infMult * (cb.infAtkMult || 1);
    const arcPow = arc * 22 * hb.arcMult * (cb.arcAtkMult || 1);
    const cavPow = cav * 36 * hb.cavMult * (cb.cavAtkMult || 1);
    const tierBonus = getCitadelTierPowerBonus({ infantry: inf, archers: arc, cavalry: cav });
    const power = count > 0 ? Math.round((infPow + arcPow + cavPow + tierBonus) * techMult * (aff.atkMult || 1) * bossHeroMult) : 0;
    const dr = getTrioDragon();
    const rv = (spot && spot.kind === 'resource') ? getTrioRichVein(spot.id) : null;
    const stInfo = (spot && spot.kind === 'resource') ? getTrioStreak() : null;
    const streakPreviewMult = (stInfo && stInfo.armed) ? (1 + stInfo.nextBonus) : 1;
    const richVeinMult = rv ? rv.mult : 1;
    const carryRaw = inf * 14 + arc * 11 + cav * 16;
    const carryCap = Math.round(carryRaw * hb.loadMult * (cb.gatherLoadMult || 1) * (aff.loadMult || 1) * (dr.loadMult || 1));
    const speedMult = hb.speedMult * (cb.marchSpdMult || 1) * (aff.speedMult || 1) * (dr.speedMult || 1) * getEquippedMarchSpeedMult();
    let travelMs;
    if (spot && spot.kind === 'caravan') {
      const dist = Math.hypot((spot.x || BRIDGE_POS.x) - CASTLE_POS.x, (spot.y || BRIDGE_POS.y) - CASTLE_POS.y);
      travelMs = Math.max(2200, Math.round((dist / Math.max(60, WALK_SPEED_PX_S * 1.15 * speedMult)) * 1000));
    } else {
      travelMs = spot ? routeTravelMs(spot.id, speedMult) : routeTravelMs('res_wood', speedMult);
    }
    const liveLootMult = getLiveOpsMult('saque_dobro') * (cb.gatherBonusMult || 1) * (aff.lootMult || 1) * (hb.lootMult || 1);
    const gatherYield = spot && spot.kind === 'resource'
      ? (count > 0 ? Math.round(Math.min(getSpotStock(spot), Math.max(20, carryCap)) * liveLootMult * richVeinMult * streakPreviewMult) : 0)
      : 0;
    return {
      inf, arc, cav, count, power, carryCap, speedMult, travelMs, gatherYield,
      heroBonus: hb, scienceBonus: cb, affinity: aff,
      dragonBuff: dr, richVeinMult, streakMult: streakPreviewMult,
      streakNextPct: (stInfo && stInfo.armed) ? Math.round(stInfo.nextBonus * 100) : 0
    };
  }

  function getTacticalBadge(playerPow, enemyPow) {
    const ratio = playerPow / Math.max(1, enemyPow);
    if (ratio >= 1.05) return { cls: 'win', icon: '🟢', label: 'Vitória Fácil', ratio };
    if (ratio >= 0.78) return { cls: 'even', icon: '🟡', label: 'Combate Equilibrado', ratio };
    return { cls: 'lose', icon: '🔴', label: 'Derrota Provável / Difícil', ratio };
  }

  function getPlayerAttackPower() {
    if (window.TDS_GAME && typeof window.TDS_GAME.getArmyAttackPower === 'function') {
      try {
        const canonAtk = safeInt(window.TDS_GAME.getArmyAttackPower(), 0, 0);
        if (canonAtk >= 0) return Math.round(canonAtk * getLiveOpsMult('ataque_bonus'));
      } catch (_) {}
    }
    const dom = document.getElementById('world-atk');
    const rawDom = dom ? String(dom.textContent || '').split('(')[0] : '';
    let base = rawDom ? safeInt(rawDom.replace(/[^\d]/g, ''), 0, 0) : 0;
    if (base <= 0) {
      const t = getTroopsByType();
      const cb = getCitadelBonuses();
      const tierBonus = getCitadelTierPowerBonus(t);
      base = Math.round((t.infantry * 14 * (cb.infAtkMult || 1) + t.archers * 22 * (cb.arcAtkMult || 1) + t.cavalry * 36 * (cb.cavAtkMult || 1) + tierBonus) * getKingTechMult());
    } else {
      base = Math.round(base * getLiveOpsMult('ataque_bonus'));
    }
    return Math.max(0, base);
  }

  function computeGatherYield(spot, guards) {
    const stock = getSpotStock(spot);
    const total = Math.max(1, getTotalTroops());
    const bonus = safeInt(state && state.exploreBonus && state.exploreBonus[spot.id], 0, 0, 3);
    const maxStock = Math.round(spot.baseStock * (1 + bonus * 0.25));
    const carryPerGuard = Math.max(12, Math.round(maxStock / Math.max(6, Math.min(total, 16))));
    return Math.round(Math.min(stock, Math.max(20, guards * carryPerGuard)) * getLiveOpsMult('saque_dobro'));
  }

  function findMarchForSpot(spotId) {
    for (let i = 0; i < state.marches.length; i++) if (state.marches[i].spotId === spotId) return state.marches[i];
    return null;
  }

  function sanitizePendingLoot(obj) {
    const s = (obj && typeof obj === 'object') ? obj : {};
    return {
      food: safeInt(s.food, 0, 0, MAX_PENDING), wood: safeInt(s.wood, 0, 0, MAX_PENDING),
      stone: safeInt(s.stone, 0, 0, MAX_PENDING), iron: safeInt(s.iron, 0, 0, MAX_PENDING),
      gold: safeInt(s.gold, 0, 0, MAX_PENDING)
    };
  }

  function normalizeMarch(m) {
    const spot = getSpotById(m.spotId);
    const speedMult = Number.isFinite(Number(m.speedMult)) && Number(m.speedMult) >= 1 ? Number(m.speedMult) : 1;
    const travelMs = routeTravelMs(m.spotId, speedMult);
    const startedAt = Number(m.startedAt) || Date.now();
    const legacyEnd = Number(m.endsAt) || (startedAt + travelMs + 10000);
    let arriveAt = Number(m.arriveAt), actionEndsAt = Number(m.actionEndsAt), returnEndsAt = Number(m.returnEndsAt);
    if (!Number.isFinite(arriveAt) || !Number.isFinite(actionEndsAt) || !Number.isFinite(returnEndsAt)) {
      if (m.type === 'raid') {
        const fightMs = spot && spot.combatMs ? spot.combatMs : 6000;
        arriveAt = startedAt + travelMs; actionEndsAt = arriveAt + fightMs; returnEndsAt = actionEndsAt + travelMs;
      } else {
        arriveAt = Math.min(legacyEnd, startedAt + travelMs);
        actionEndsAt = Math.max(arriveAt, legacyEnd - travelMs);
        returnEndsAt = Math.max(actionEndsAt + travelMs, legacyEnd);
      }
    }
    const pPow = safeInt(m.playerPower, 240, 1), ePow = safeInt(m.enemyPower, spot ? spot.power : 210, 1);
    let won = (m.won === undefined || m.won === null) ? null : !!m.won;
    if (m.type === 'raid' && won === null) {
      const ratio = pPow / Math.max(1, ePow);
      won = ratio >= 0.82 || (ratio >= 0.56 && ((safeInt(m.combatSeed, startedAt, 1) % 1000) / 1000) < ratio * 0.9);
    }
    const troops = (m.troops && typeof m.troops === 'object')
      ? {
          infantry: safeInt(m.troops.infantry, 0, 0),
          archers: safeInt(m.troops.archers, 0, 0),
          cavalry: safeInt(m.troops.cavalry, 0, 0)
        }
      : null;
    const heroes = Array.isArray(m.heroes) ? m.heroes.filter((id) => !!getHeroById(id)).slice(0, 2) : [];
    return Object.assign({}, m, {
      startedAt, arriveAt, actionEndsAt, returnEndsAt, endsAt: returnEndsAt,
      playerPower: pPow, enemyPower: ePow, combatSeed: safeInt(m.combatSeed, (startedAt % 999983) + 17, 1),
      resolved: !!m.resolved, won, speedMult, troops, heroes,
      marchSkinId: m.marchSkinId === 'marcha-glacial' ? 'marcha-glacial' : (m.marchSkinId === 'marcha-real' ? 'marcha-real' : getEquippedMarchSkinId()),
      energyCost: safeInt(m.energyCost, 0, 0, ENERGY_MAX),
      carryCap: safeInt(m.carryCap, 0, 0),
      interceptFrac: Number.isFinite(Number(m.interceptFrac)) ? clamp(Number(m.interceptFrac), 0.15, 0.85) : 0.45
    });
  }

  function nextInvasionDelayMs() {
    return INVASION_MIN_MS + Math.round(Math.random() * (INVASION_MAX_MS - INVASION_MIN_MS));
  }

  function ensureBotStates(now) {
    if (!state.botState || typeof state.botState !== 'object') state.botState = {};
    const t = Number.isFinite(now) ? now : Date.now();
    for (let i = 0; i < SPOTS.length; i++) {
      const s = SPOTS[i];
      if (s.kind !== 'bot') continue;
      const cur = state.botState[s.id];
      if (!cur || typeof cur !== 'object') {
        state.botState[s.id] = {
          cooldownUntil: 0,
          nextPatrolAt: t + 7000 + Math.round(Math.random() * 18000),
          patrol: null,
          helpedCount: 0,
          raidedCount: 0
        };
      } else {
        cur.cooldownUntil = safeInt(cur.cooldownUntil, 0, 0);
        cur.nextPatrolAt = Number.isFinite(Number(cur.nextPatrolAt)) ? Number(cur.nextPatrolAt) : (t + 12000);
        cur.helpedCount = safeInt(cur.helpedCount, 0, 0);
        cur.raidedCount = safeInt(cur.raidedCount, 0, 0);
        if (cur.patrol && (!cur.patrol.returnEndsAt || t >= cur.patrol.returnEndsAt)) {
          cur.patrol = null;
        }
      }
    }
  }

  function defaultState() {
    return {
      version: 8, marches: [], spotStocks: {}, exploreBonus: {}, respawns: {},
      pendingLoot: { food: 0, wood: 0, stone: 0, iron: 0, gold: 0 },
      stats: { gathers: 0, raidsWon: 0, explores: 0, invasionsDefended: 0, botsHelped: 0 }, lastExploreAt: 0,
      energy: ENERGY_MAX, energyUpdatedAt: Date.now(),
      lastHeroes: ['alaric', 'lyra'],
      invasion: null,
      invasionActiveMs: 0,
      invasionThresholdMs: 210000,
      invasionCount: 0,
      botState: {}
    };
  }

  function loadState() {
    const base = defaultState();
    let loaded = null;
    try { const raw = localStorage.getItem(STORE_KEY); if (raw) loaded = JSON.parse(raw); } catch (_) {}
    if (loaded && typeof loaded === 'object') {
      base.pendingLoot = sanitizePendingLoot(loaded.pendingLoot);
      base.stats = {
        gathers: safeInt(loaded.stats && loaded.stats.gathers, 0, 0),
        raidsWon: safeInt(loaded.stats && loaded.stats.raidsWon, 0, 0),
        explores: safeInt(loaded.stats && loaded.stats.explores, 0, 0),
        invasionsDefended: safeInt(loaded.stats && loaded.stats.invasionsDefended, 0, 0),
        botsHelped: safeInt(loaded.stats && loaded.stats.botsHelped, 0, 0)
      };
      base.spotStocks = (loaded.spotStocks && typeof loaded.spotStocks === 'object') ? loaded.spotStocks : {};
      base.exploreBonus = (loaded.exploreBonus && typeof loaded.exploreBonus === 'object') ? loaded.exploreBonus : {};
      base.respawns = (loaded.respawns && typeof loaded.respawns === 'object') ? loaded.respawns : {};
      base.lastExploreAt = safeInt(loaded.lastExploreAt, 0, 0);
      base.energy = safeInt(loaded.energy, ENERGY_MAX, 0, ENERGY_MAX);
      base.energyUpdatedAt = Number(loaded.energyUpdatedAt) || Date.now();
      base.lastHeroes = Array.isArray(loaded.lastHeroes)
        ? loaded.lastHeroes.map((h) => (h && getHeroById(h) ? h : null)).slice(0, 2)
        : ['alaric', 'lyra'];
      if (base.lastHeroes.length < 2) base.lastHeroes = [base.lastHeroes[0] || 'alaric', null];
      base.marches = Array.isArray(loaded.marches)
        ? loaded.marches.filter((m) => m && typeof m === 'object' && m.id && (m.type === 'caravan' || (getSpotById(m.spotId) && (m.type === 'gather' || m.type === 'raid' || m.type === 'intercept' || m.type === 'aid')))).map(normalizeMarch)
        : [];
      base.invasion = (loaded.invasion && typeof loaded.invasion === 'object' && loaded.invasion.id && getSpotById(loaded.invasion.sourceSpotId)) ? loaded.invasion : null;
      base.invasionActiveMs = safeInt(loaded.invasionActiveMs, 0, 0, INVASION_MAX_MS * 2);
      base.invasionThresholdMs = clamp(safeInt(loaded.invasionThresholdMs, 210000, INVASION_MIN_MS, INVASION_MAX_MS), INVASION_MIN_MS, INVASION_MAX_MS);
      base.invasionCount = safeInt(loaded.invasionCount, 0, 0);
      base.botState = (loaded.botState && typeof loaded.botState === 'object') ? loaded.botState : {};
    } else {
      try {
        const lRaw = localStorage.getItem(LEGACY_KEY);
        if (lRaw) {
          const leg = JSON.parse(lRaw);
          if (leg && leg.pendingLoot) base.pendingLoot = sanitizePendingLoot(leg.pendingLoot);
        }
      } catch (_) {}
    }
    state = base;
    ensureBotStates(Date.now());
    syncEnergy(Date.now());
    saveState();
  }

  function saveState() {
    try { origSetItem.call(localStorage, STORE_KEY, JSON.stringify(state)); } catch (_) {}
  }
  const totalPendingLoot = () => {
    const p = state.pendingLoot;
    return p.food + p.wood + p.stone + p.iron + p.gold;
  };
  function formatLootSummary(obj) {
    const parts = [];
    ['gold', 'food', 'wood', 'stone', 'iron'].forEach((k) => {
      const v = safeInt(obj[k], 0, 0);
      if (v > 0) parts.push(RES_LABELS[k].icon + '+' + formatNum(v));
    });
    return parts.join(' ');
  }
  function addPendingLoot(res, amount) {
    if (!RES_LABELS[res]) return 0;
    const amt = safeInt(amount, 0, 0, MAX_PENDING);
    if (amt <= 0) return 0;
    const before = safeInt(state.pendingLoot[res], 0, 0, MAX_PENDING);
    const after = Math.min(MAX_PENDING, before + amt);
    const accepted = after - before;
    state.pendingLoot[res] = after;
    if (accepted > 0 && hudEl) syncHud(true);
    return accepted;
  }

  function launchLootArcBurst(lootSnap) {
    try {
      if (!lootSnap || !document.body) return;
      const keys = ['food', 'wood', 'stone', 'iron', 'gold'].filter((k) => safeInt(lootSnap[k], 0, 0) > 0);
      if (!keys.length) return;

      let sx = window.innerWidth * 0.5, sy = window.innerHeight * 0.35;
      const apBtn = document.getElementById('ts-we-btn-apply');
      const apRect = apBtn && apBtn.getBoundingClientRect ? apBtn.getBoundingClientRect() : null;
      if (apRect && apRect.width > 4 && apRect.height > 4) {
        sx = apRect.left + apRect.width * 0.5;
        sy = apRect.top + apRect.height * 0.5;
      } else if (canvasEl && canvasEl.getBoundingClientRect) {
        const cr = canvasEl.getBoundingClientRect();
        sx = cr.left + (CASTLE_POS.x - cam.x) * cam.zoom + viewW * 0.5;
        sy = cr.top + (CASTLE_POS.y - cam.y) * cam.zoom + viewH * 0.5;
      }

      const layer = document.createElement('div');
      layer.className = 'ts-we-arc-layer';
      document.body.appendChild(layer);

      let maxDur = 0;
      const perKey = Math.min(6, Math.max(3, Math.floor(18 / keys.length)));
      keys.forEach((k, kIdx) => {
        const meta = RES_LABELS[k] || RES_LABELS.gold;
        const target = document.querySelector('.res-pill[data-res="' + k + '"]') || document.querySelector('.hud-top');
        const tr = target && target.getBoundingClientRect ? target.getBoundingClientRect() : null;
        const ex = tr ? (tr.left + tr.width * 0.5) : (window.innerWidth * 0.5);
        const ey = tr ? (tr.top + tr.height * 0.5) : 40;

        for (let i = 0; i < perKey; i++) {
          const dot = document.createElement('span');
          dot.className = 'ts-we-arc-dot';
          dot.textContent = meta.icon;
          dot.style.left = '0px';
          dot.style.top = '0px';
          dot.style.borderColor = meta.color;
          layer.appendChild(dot);

          const startAt = performance.now() + (kIdx * 55) + (i * 52);
          const dur = 500 + (i % 3) * 65;
          maxDur = Math.max(maxDur, (kIdx * 55) + (i * 52) + dur + 120);
          const arcLift = 48 + Math.random() * 58;
          const cx = (sx + ex) * 0.5 + (Math.random() - 0.5) * 90;
          const cy = Math.min(sy, ey) - arcLift;
          const sxJ = sx + (Math.random() - 0.5) * 24;
          const syJ = sy + (Math.random() - 0.5) * 14;
          let pulsed = false;

          const tick = (nowTs) => {
            if (nowTs < startAt) {
              dot.style.opacity = '0';
              requestAnimationFrame(tick);
              return;
            }
            const t = clamp((nowTs - startAt) / dur, 0, 1);
            const e = 1 - Math.pow(1 - t, 3);
            const inv = 1 - e;
            const px = inv * inv * sxJ + 2 * inv * e * cx + e * e * ex;
            const py = inv * inv * syJ + 2 * inv * e * cy + e * e * ey;
            const sc = t < 0.2 ? lerp(0.55, 1.15, t / 0.2) : lerp(1.15, 0.72, (t - 0.2) / 0.8);
            dot.style.opacity = t > 0.86 ? String(Math.max(0, (1 - t) / 0.14)) : '1';
            dot.style.transform = 'translate3d(' + px.toFixed(1) + 'px,' + py.toFixed(1) + 'px,0) translate(-50%,-50%) scale(' + sc.toFixed(2) + ')';
            if (t < 1) {
              requestAnimationFrame(tick);
            } else {
              if (!pulsed && target && target.classList) {
                pulsed = true;
                target.classList.remove('ts-we-res-pulse');
                void target.offsetWidth;
                target.classList.add('ts-we-res-pulse');
                setTimeout(() => target.classList.remove('ts-we-res-pulse'), 320);
              }
              if (dot.parentNode) dot.parentNode.removeChild(dot);
            }
          };
          requestAnimationFrame(tick);
        }
      });
      setTimeout(() => { if (layer.parentNode) layer.parentNode.removeChild(layer); }, Math.max(950, maxDur));
    } catch (_) {}
  }

  function commitPendingLootToKingdom() {
    const p = state.pendingLoot;
    if (totalPendingLoot() <= 0) return { ok: false, reason: 'empty' };
    const save = readGameSave();
    if (!save || !save.resources || typeof save.resources !== 'object') return { ok: false, reason: 'no_save' };
    try {
      const lootSnap = {
        food: safeInt(p.food, 0, 0),
        wood: safeInt(p.wood, 0, 0),
        stone: safeInt(p.stone, 0, 0),
        iron: safeInt(p.iron, 0, 0),
        gold: safeInt(p.gold, 0, 0)
      };
      ['food', 'wood', 'stone', 'iron', 'gold'].forEach((k) => {
        const add = lootSnap[k];
        if (add > 0) save.resources[k] = Math.max(0, safeInt(save.resources[k], 0, 0) + add);
      });
      if (save.stats && typeof save.stats === 'object') save.stats.collects = safeInt(save.stats.collects, 0, 0) + 1;
      origSetItem.call(localStorage, SAVE_KEY, JSON.stringify(save));
      SFX.harvest();
      launchLootArcBurst(lootSnap);
      state.pendingLoot = { food: 0, wood: 0, stone: 0, iron: 0, gold: 0 };
      saveState();
      try {
        if (window.TDS_TRIO && typeof window.TDS_TRIO.onLootApplied === 'function') {
          window.TDS_TRIO.onLootApplied();
        }
      } catch (_) {}
      if (hudEl) syncHud(true);
      try { sessionStorage.setItem(REOPEN_FLAG, '1'); } catch (_) {}
      Storage.prototype.setItem = function (k, v) {
        if (this === localStorage && k === SAVE_KEY) return;
        return origSetItem.call(this, k, v);
      };
      setTimeout(() => {
        try {
          if (window.TDS_GAME && typeof window.TDS_GAME.syncFromSave === 'function') window.TDS_GAME.syncFromSave();
          if (hudEl) syncHud(true);
          if (window.TDS_CITADEL_SYS && typeof window.TDS_CITADEL_SYS.syncBubbles === 'function') window.TDS_CITADEL_SYS.syncBubbles();
          sessionStorage.removeItem(REOPEN_FLAG);
          window.dispatchEvent(new CustomEvent('tds-citadel-state-updated'));
        } finally {
          Storage.prototype.setItem = origSetItem;
        }
      }, 1050);
      return { ok: true };
    } catch (_) { return { ok: false, reason: 'error' }; }
  }

  const isAttackableSpot = (s) => !!(s && (s.kind === 'monster' || (s.kind === 'bot' && s.relation === 'rival')));
  const isAllyBot = (s) => !!(s && s.kind === 'bot' && s.relation === 'ally');
  const isRivalBot = (s) => !!(s && s.kind === 'bot' && s.relation === 'rival');

  function getWallLevel() {
    const save = readGameSave();
    if (save && save.levels) return Math.max(1, safeInt(save.levels.muralha || save.levels.wall, 1, 1, 50));
    return 1;
  }

  function getGarrisonDefensePower() {
    const free = getFreeTroopsByType();
    const cb = getCitadelBonuses();
    const dr = getTrioDragon();
    let heroDefMult = 1;
    try {
      if (window.TDS_HEROES && typeof window.TDS_HEROES.getDefenseHeroBonus === 'function') {
        heroDefMult = Number(window.TDS_HEROES.getDefenseHeroBonus().mult) || 1;
      }
    } catch (_) {}
    const raw =
      free.infantry * 14 * (cb.infAtkMult || 1) +
      free.archers  * 22 * (cb.arcAtkMult || 1) +
      free.cavalry  * 36 * (cb.cavAtkMult || 1) +
      getCitadelTierPowerBonus(free);
    const wallBonus = (1 + getWallLevel() * 0.12) * (cb.wallDefMult || 1) * (dr.defMult || 1) * heroDefMult;
    return Math.max(0, Math.round(raw * getKingTechMult() * wallBonus));
  }

  function getBotCooldownLeft(botId, now) {
    const bs = state && state.botState && state.botState[botId];
    if (!bs) return 0;
    return Math.max(0, safeInt(bs.cooldownUntil, 0, 0) - (Number.isFinite(now) ? now : Date.now()));
  }

  function getBotPatrolMotion(bot, patrol, now) {
    const poly = getBotPatrolPoly(bot.id);
    if (!poly || !patrol) return null;
    if (now < patrol.arriveAt) {
      const t = clamp((now - patrol.startedAt) / Math.max(1, patrol.arriveAt - patrol.startedAt), 0, 1);
      const s = samplePolyline(poly, t * poly.total);
      return { phase: 'outbound', x: s.x, y: s.y, dir: s.tx >= -0.08 ? 1 : -1, dist: t * poly.total };
    }
    if (now < patrol.actionEndsAt) {
      const end = poly.pts[poly.pts.length - 1];
      return { phase: 'acting', x: end.x, y: end.y, dir: 1, dist: poly.total };
    }
    if (now < patrol.returnEndsAt) {
      const t = clamp((now - patrol.actionEndsAt) / Math.max(1, patrol.returnEndsAt - patrol.actionEndsAt), 0, 1);
      const s = samplePolyline(poly, (1 - t) * poly.total);
      return { phase: 'returning', x: s.x, y: s.y, dir: -s.tx >= -0.08 ? 1 : -1, dist: poly.total + t * poly.total };
    }
    return null;
  }

  function getInvasionMotion(inv, now) {
    if (!inv) return null;
    const poly = getInvRoutePoly(inv.sourceSpotId);
    if (inv.status === 'intercepted' && Number.isFinite(Number(inv.interceptFrac))) {
      const dist = clamp(Number(inv.interceptFrac), 0.1, 0.9) * poly.total;
      const s = samplePolyline(poly, dist);
      return { phase: 'fighting', x: s.x, y: s.y, tx: s.tx, ty: s.ty, dir: s.tx >= -0.08 ? 1 : -1, remSec: Math.max(0, (inv.fightEndsAt - now) / 1000), poly, progress: (1 - dist / poly.total) * 100 };
    }
    if (inv.status === 'defending') {
      const gate = poly.pts[poly.pts.length - 1];
      return { phase: 'defending', x: gate.x, y: gate.y - 4, tx: 0, ty: 1, dir: 1, remSec: Math.max(0, (inv.fightEndsAt - now) / 1000), poly, progress: 100 };
    }
    const pausedMs = safeInt(inv.pausedMs, 0, 0);
    const totalMs = Math.max(1000, (inv.arriveAt - inv.startedAt));
    const elapsed = clamp(now - inv.startedAt - pausedMs, 0, totalMs);
    const t = elapsed / totalMs;
    const s = samplePolyline(poly, t * poly.total);
    return {
      phase: 'marching', x: s.x, y: s.y, tx: s.tx, ty: s.ty, dir: s.tx >= -0.08 ? 1 : -1,
      remSec: Math.max(0, (inv.arriveAt + pausedMs - now) / 1000), poly, progress: t * 100, distFrac: t
    };
  }

  function triggerInvasion(forced, sourceOverride) {
    const now = Date.now();
    if (state.invasion) {
      if (forced) showToast('Já há uma invasão em andamento!', 'err');
      return null;
    }
    const waveIdx = safeInt(state.invasionCount, 0, 0);
    const pool = waveIdx < 2 ? ['beast_wolf', 'mob_west', 'raider_camp'] : INVASION_SOURCES;
    const pickId = (sourceOverride && getSpotById(sourceOverride))
      ? sourceOverride
      : pool[waveIdx % pool.length];
    const src = getSpotById(pickId) || getSpotById('mob_west') || SPOTS[0];
    const poly = getInvRoutePoly(src.id);
    const travelMs = Math.round(clamp(poly.total * 28, 22000, 34000));
    const scale = 1 + Math.min(waveIdx, 6) * 0.08;
    const basePow = Math.min(Math.round(src.power * 0.72 * scale), Math.max(165, Math.round(getGarrisonDefensePower() * 0.92)));
    const inv = {
      id: 'inv_' + now + '_' + (nextSeq++),
      sourceSpotId: src.id,
      icon: src.isBeast ? src.icon : '🪓',
      name: src.isBeast ? ('Fera Alfa: ' + src.short) : ('Invasores de ' + src.short),
      archetype: src.archetype || (src.isBeast ? 'beast_wolf' : 'raiders'),
      isBeast: !!src.isBeast,
      level: Math.max(1, getSpotLevel(src)),
      power: Math.max(120, basePow),
      rewardGold: Math.round((src.gold || 110) * 1.15 * getLiveOpsMult('saque_dobro')),
      rewardRes: src.bonusRes || 'wood',
      rewardAmt: Math.round((src.bonusAmt || 120) * 1.1 * getLiveOpsMult('saque_dobro')),
      startedAt: now,
      arriveAt: now + travelMs,
      pausedMs: 0,
      fightEndsAt: 0,
      status: 'marching',
      interceptMarchId: null,
      interceptFrac: 0.45,
      won: null,
      combatSeed: (now % 999983) + nextSeq * 97
    };
    state.invasion = inv;
    state.invasionActiveMs = 0;
    state.invasionThresholdMs = nextInvasionDelayMs();
    state.invasionCount = waveIdx + 1;
    saveState(); SFX.horn();
    triggerShake(5.5, 0.25);
    showToast('⚠️ Invasão ao Castelo! ' + inv.name + ' marchando!', 'err');
    syncInvasionAlert(now, true);
    ensureLoop();
    return inv;
  }

  function getMarchMotion(m, now) {
    let poly;
    let spot;
    if (m.type === 'caravan') {
      const tp = (m.targetPos && Number.isFinite(m.targetPos.x)) ? m.targetPos : { x: BRIDGE_POS.x, y: BRIDGE_POS.y };
      const cavPts = WD ? WD.computeGridRoute(CASTLE_POS.x, CASTLE_POS.y, tp.x, tp.y) : [
        { x: CASTLE_POS.x, y: CASTLE_POS.y },
        { x: (CASTLE_POS.x + tp.x) * 0.5, y: (CASTLE_POS.y + tp.y) * 0.5 - 24 },
        { x: tp.x, y: tp.y }
      ];
      poly = buildPolyline(cavPts);
      spot = makeCaravanSpot({ x: tp.x, y: tp.y, gold: m.gold, power: m.enemyPower });
    } else {
      poly = getRoutePoly(m.spotId);
      spot = getSpotById(m.spotId) || SPOTS[0];
    }
    const targetDist = m.type === 'intercept' ? clamp(Number(m.interceptFrac) || 0.45, 0.15, 0.85) * poly.total : poly.total;
    if (now < m.arriveAt) {
      const t = clamp((now - m.startedAt) / Math.max(1, m.arriveAt - m.startedAt), 0, 1);
      const s = samplePolyline(poly, t * targetDist);
      const ang = Math.atan2(s.ty, s.tx);
      return { phase: 'outbound', x: s.x, y: s.y, tx: s.tx, ty: s.ty, angle: ang, dir: s.tx >= -0.08 ? 1 : -1, progress: t * 100, remSec: Math.max(0, (m.arriveAt - now) / 1000), carrying: false, dist: t * targetDist, poly, spot };
    }
    if (now < m.actionEndsAt) {
      const t = clamp((now - m.arriveAt) / Math.max(1, m.actionEndsAt - m.arriveAt), 0, 1);
      const s = samplePolyline(poly, targetDist);
      const dx = m.type === 'intercept' ? s.tx : (spot.x - s.x);
      const dir = dx >= -4 ? 1 : -1;
      return { phase: 'acting', x: s.x, y: s.y, tx: dir, ty: 0, angle: dir > 0 ? 0 : Math.PI, dir, progress: t * 100, remSec: Math.max(0, (m.actionEndsAt - now) / 1000), carrying: false, dist: targetDist, poly, spot };
    }
    if (now < m.returnEndsAt) {
      const t = clamp((now - m.actionEndsAt) / Math.max(1, m.returnEndsAt - m.actionEndsAt), 0, 1);
      const s = samplePolyline(poly, (1 - t) * targetDist);
      const tx = -s.tx, ty = -s.ty;
      const ang = Math.atan2(ty, tx);
      const carries = m.type === 'gather' || m.type === 'aid' || ((m.type === 'raid' || m.type === 'intercept' || m.type === 'caravan') && m.won !== false);
      return { phase: 'returning', x: s.x, y: s.y, tx, ty, angle: ang, dir: tx >= -0.08 ? 1 : -1, progress: t * 100, remSec: Math.max(0, (m.returnEndsAt - now) / 1000), carrying: carries, dist: targetDist + t * targetDist, poly, spot };
    }
    return { phase: 'ready', x: CASTLE_POS.x, y: CASTLE_POS.y - 46, tx: 1, ty: 0, angle: 0, dir: 1, progress: 100, remSec: 0, carrying: false, dist: targetDist * 2, poly, spot };
  }

  // Mesma condição real que ativa "Coletando" no tracker e "Coleta 00:XX" no mapa
  const isGatheringInside = (m, info) => !!(m && info && m.type === 'gather' && info.phase === 'acting');
  function getCastleTowerTopY() {
    const z = Math.max(0.16, cam.zoom || 0.50);
    const uScale = getWorldEntityScale(z) / z;
    return CASTLE_POS.y - 58 * uScale;
  }
  function getCastleFloatY() {
    const z = Math.max(0.16, cam.zoom || 0.50);
    return getCastleTowerTopY() - 36 / z;
  }

  // =========================================================
  // AÇÕES DE EXPEDIÇÃO / INCURSÃO / EXPLORAÇÃO
  // =========================================================
  function startGather(spotId, troopsOrGuards, heroIds) {
    const spot = getSpotById(spotId);
    if (!spot || spot.kind !== 'resource') return;
    const now = Date.now();
    syncEnergy(now);
    if (getSpotRespawnAt(spot.id) > now) { showToast('Este recurso ainda está se regenerando.', 'err'); return false; }
    if (state.marches.length >= MAX_MARCHES) { showToast('Limite de ' + MAX_MARCHES + ' marchas simultâneas atingido!', 'err'); return false; }
    if (findMarchForSpot(spot.id)) { showToast('Já existe um pelotão neste local.', 'err'); return false; }

    const energyCost = getEnergyCost(spot);
    if (state.energy < energyCost) {
      showToast('Energia insuficiente (' + state.energy + '/' + energyCost + '). Aguarde regenerar.', 'err');
      return false;
    }

    const free = getFreeTroopsByType();
    let chosen;
    if (troopsOrGuards && typeof troopsOrGuards === 'object') {
      chosen = {
        infantry: clamp(safeInt(troopsOrGuards.infantry, 0, 0), 0, free.infantry),
        archers: clamp(safeInt(troopsOrGuards.archers, 0, 0), 0, free.archers),
        cavalry: clamp(safeInt(troopsOrGuards.cavalry, 0, 0), 0, free.cavalry)
      };
    } else {
      const avail = free.infantry + free.archers + free.cavalry;
      let left = Math.max(1, Math.min(avail, safeInt(troopsOrGuards, avail, 1)));
      const ci = Math.min(free.infantry, left); left -= ci;
      const ca = Math.min(free.archers, left); left -= ca;
      const cc = Math.min(free.cavalry, left);
      chosen = { infantry: ci, archers: ca, cavalry: cc };
    }
    const cleanHeroes = sanitizeHeroIds(heroIds);
    const stats = computeMarchStats(chosen, cleanHeroes, spot);
    if (stats.count <= 0) { showToast('Selecione ao menos 1 tropa para marchar!', 'err'); return false; }

    const liveMult = getLiveOpsMult('saque_dobro');
    const yieldAmt = stats.gatherYield;
    const rawYield = Math.min(getSpotStock(spot), Math.round(yieldAmt / Math.max(0.1, liveMult * (stats.richVeinMult || 1) * (stats.streakMult || 1))));
    const travelMs = stats.travelMs;
    const aff = stats.affinity || {};
    let streakRes = { level: 0, pct: 0 };
    try {
      if (window.TDS_TRIO && typeof window.TDS_TRIO.onGatherDispatched === 'function') {
        streakRes = window.TDS_TRIO.onGatherDispatched() || streakRes;
      }
    } catch (_) {}
    state.energy = Math.max(0, state.energy - energyCost);
    state.energyUpdatedAt = state.energy >= ENERGY_MAX ? now : (state.energyUpdatedAt || now);
    state.lastHeroes = [cleanHeroes[0] || null, cleanHeroes[1] || null];

    state.marches.push({
      id: 'g_' + now + '_' + (nextSeq++), type: 'gather', spotId: spot.id, spotName: spot.short,
      icon: spot.icon, res: spot.res, guards: stats.count, troops: chosen, heroes: cleanHeroes,
      heroNames: stats.heroBonus.names.slice(), comboLabel: aff.combo ? aff.combo.name : '', bonusText: (aff.categoryLabel && aff.summary) ? (aff.categoryLabel + ': ' + aff.summary) : (aff.summary || ''),
      speedMult: stats.speedMult, marchSkinId: getEquippedMarchSkinId(), carryCap: stats.carryCap, energyCost,
      richVeinMult: stats.richVeinMult || 1,
      streakLevel: streakRes.level || 0,
      yieldAmount: yieldAmt, rawYield,
      startedAt: now, arriveAt: now + travelMs, actionEndsAt: now + travelMs + spot.durationSec * 1000,
      returnEndsAt: now + travelMs + spot.durationSec * 1000 + travelMs, endsAt: now + travelMs * 2 + spot.durationSec * 1000,
      resolved: false, won: null
    });
    saveState(); closeModal(); SFX.horn();
    const meta = RES_LABELS[spot.res] || RES_LABELS.gold;
    const cTxt = aff.combo ? (' • ✨ ' + aff.combo.name) : '';
    const vTxt = (stats.richVeinMult || 1) >= 2 ? (' • Veio ×' + stats.richVeinMult) : '';
    const sTxt = streakRes.pct > 0 ? (' • 🔥 Seq. Nv.' + streakRes.level + ' (+' + streakRes.pct + '%)') : '';
    const hTxt = stats.heroBonus.names.length ? (' • ' + stats.heroBonus.names.join(' & ')) : '';
    showToast('Pelotão (' + stats.count + ' tropas' + hTxt + cTxt + vTxt + sTxt + ') rumo a ' + spot.short + ' (' + meta.icon + '+' + formatNum(yieldAmt) + ')', 'win');
    syncHud(true); ensureLoop();
    return true;
  }

  function startRaid(spotId, troopsObj, heroIds) {
    const spot = getSpotById(spotId);
    if (!spot || !isAttackableSpot(spot)) return false;
    const now = Date.now();
    syncEnergy(now);
    const bossSt = getRpgBossState(spot.id);
    if (getSpotRespawnAt(spot.id) > now || (bossSt && bossSt.respawnSec > 0)) {
      showToast('Inimigo derrotado recentemente. Aguarde retorno.', 'err'); return false;
    }
    if (state.marches.length >= MAX_MARCHES) { showToast('Limite de ' + MAX_MARCHES + ' marchas simultâneas atingido!', 'err'); return false; }
    if (findMarchForSpot(spot.id)) { showToast('Já há uma incursão neste alvo.', 'err'); return false; }

    const energyCost = getEnergyCost(spot);
    if (state.energy < energyCost) {
      showToast('Energia insuficiente (' + state.energy + '/' + energyCost + '). Aguarde regenerar.', 'err');
      return false;
    }

    const free = getFreeTroopsByType();
    let chosen;
    if (troopsObj && typeof troopsObj === 'object') {
      chosen = {
        infantry: clamp(safeInt(troopsObj.infantry, 0, 0), 0, free.infantry),
        archers: clamp(safeInt(troopsObj.archers, 0, 0), 0, free.archers),
        cavalry: clamp(safeInt(troopsObj.cavalry, 0, 0), 0, free.cavalry)
      };
    } else {
      chosen = { infantry: free.infantry, archers: free.archers, cavalry: free.cavalry };
    }
    const cleanHeroes = sanitizeHeroIds(heroIds);
    const stats = computeMarchStats(chosen, cleanHeroes, spot);
    if (stats.count <= 0 || stats.power <= 0) { showToast('Selecione ao menos 1 tropa antes de marchar!', 'err'); return false; }

    const lv = getSpotLevel(spot);
    const enemyPow = Math.round(spot.power * (1 + (lv - spot.level) * 0.14));
    const aff = stats.affinity || {};
    const mult = getLiveOpsMult('saque_dobro') * (aff.lootMult || 1) * (stats.heroBonus.lootMult || 1);
    const loadBonus = 1 + (stats.heroBonus.loadMult - 1) * 0.5;
    const combatSeed = (now % 999983) + nextSeq * 131;
    const ratio = stats.power / Math.max(1, enemyPow);
    const won = ratio >= 1.0 || (ratio >= 0.78 && ((combatSeed % 1000) / 1000) < Math.min(0.92, ratio * 0.85));
    const travelMs = stats.travelMs, fightMs = spot.combatMs || 6200;

    state.energy = Math.max(0, state.energy - energyCost);
    state.energyUpdatedAt = state.energy >= ENERGY_MAX ? now : (state.energyUpdatedAt || now);
    state.lastHeroes = [cleanHeroes[0] || null, cleanHeroes[1] || null];

    state.marches.push({
      id: 'r_' + now + '_' + (nextSeq++), type: 'raid', spotId: spot.id, spotName: spot.short, icon: spot.icon,
      guards: stats.count, troops: chosen, heroes: cleanHeroes,
      heroNames: stats.heroBonus.names.slice(), comboLabel: aff.combo ? aff.combo.name : '', bonusText: (aff.categoryLabel && aff.summary) ? (aff.categoryLabel + ': ' + aff.summary) : (aff.summary || ''),
      speedMult: stats.speedMult, marchSkinId: getEquippedMarchSkinId(), carryCap: stats.carryCap, energyCost,
      playerPower: stats.power, enemyPower: enemyPow,
      gold: Math.round(spot.gold * (1 + (lv - spot.level) * 0.22) * mult),
      bonusRes: spot.bonusRes, bonusAmt: Math.round(spot.bonusAmt * (1 + (lv - spot.level) * 0.18) * mult * loadBonus),
      combatSeed, startedAt: now, arriveAt: now + travelMs, actionEndsAt: now + travelMs + fightMs,
      returnEndsAt: now + travelMs * 2 + fightMs, endsAt: now + travelMs * 2 + fightMs,
      resolved: false, won
    });
    saveState(); closeModal(); SFX.horn();
    const hTxt = stats.heroBonus.names.length ? (' (' + stats.heroBonus.names.join(' & ') + ')') : '';
    const cTxt = aff.combo ? (' • ✨ ' + aff.combo.name) : '';
    showToast('Marcha' + hTxt + cTxt + ' contra ' + spot.short + '! ⚡-' + energyCost, 'win');
    syncHud(true); ensureLoop();
    return true;
  }

  function startCaravanIntercept(troopsObj, heroIds) {
    const now = Date.now();
    const cv = getCaravanInfo(now);
    if (!cv) { showToast('A Caravana Dourada já partiu!', 'err'); return false; }
    syncEnergy(now);
    if (state.marches.length >= MAX_MARCHES) { showToast('Limite de ' + MAX_MARCHES + ' marchas simultâneas atingido!', 'err'); return false; }
    if (state.marches.find((x) => x.type === 'caravan')) { showToast('Já há uma marcha interceptando a Caravana!', 'err'); return false; }
    const spot = makeCaravanSpot(cv);
    const energyCost = spot.energyCost;
    if (state.energy < energyCost) { showToast('Energia insuficiente (' + state.energy + '/' + energyCost + ').', 'err'); return false; }
    const free = getFreeTroopsByType();
    const chosen = troopsObj && typeof troopsObj === 'object' ? {
      infantry: clamp(safeInt(troopsObj.infantry, 0, 0), 0, free.infantry),
      archers: clamp(safeInt(troopsObj.archers, 0, 0), 0, free.archers),
      cavalry: clamp(safeInt(troopsObj.cavalry, 0, 0), 0, free.cavalry)
    } : { infantry: free.infantry, archers: free.archers, cavalry: free.cavalry };
    const cleanHeroes = sanitizeHeroIds(heroIds);
    const stats = computeMarchStats(chosen, cleanHeroes, spot);
    if (stats.count <= 0 || stats.power <= 0) { showToast('Selecione ao menos 1 tropa!', 'err'); return false; }

    const aff = stats.affinity || {};
    const mult = getLiveOpsMult('saque_dobro') * (aff.lootMult || 1) * (stats.heroBonus.lootMult || 1);
    const combatSeed = (now % 999983) + nextSeq * 197;
    const ratio = stats.power / Math.max(1, cv.power);
    const won = ratio >= 0.96 || (ratio >= 0.72 && ((combatSeed % 1000) / 1000) < Math.min(0.92, ratio * 0.88));
    const travelMs = Math.max(2200, Math.min(Math.round(cv.remSec * 450) || 4000, stats.travelMs));
    const fightMs = 4600;
    const marchId = 'cv_' + now + '_' + (nextSeq++);

    state.energy = Math.max(0, state.energy - energyCost);
    state.energyUpdatedAt = state.energy >= ENERGY_MAX ? now : (state.energyUpdatedAt || now);
    state.lastHeroes = [cleanHeroes[0] || null, cleanHeroes[1] || null];
    if (window.TDS_WORLD_RPG && typeof window.TDS_WORLD_RPG.markCaravanIntercept === 'function') {
      window.TDS_WORLD_RPG.markCaravanIntercept(marchId);
    }

    state.marches.push({
      id: marchId, type: 'caravan', spotId: 'caravan_gold', spotName: 'Caravana Dourada', icon: '💰',
      guards: stats.count, troops: chosen, heroes: cleanHeroes,
      heroNames: stats.heroBonus.names.slice(), comboLabel: aff.combo ? aff.combo.name : '', bonusText: (aff.categoryLabel && aff.summary) ? (aff.categoryLabel + ': ' + aff.summary) : (aff.summary || ''),
      speedMult: stats.speedMult, marchSkinId: getEquippedMarchSkinId(), carryCap: stats.carryCap, energyCost,
      playerPower: stats.power, enemyPower: cv.power,
      gold: Math.round(cv.gold * mult),
      bonusRes: 'gold', bonusAmt: 0,
      targetPos: { x: Math.round(cv.x), y: Math.round(cv.y) },
      combatSeed, startedAt: now, arriveAt: now + travelMs, actionEndsAt: now + travelMs + fightMs,
      returnEndsAt: now + travelMs * 2 + fightMs, endsAt: now + travelMs * 2 + fightMs,
      resolved: false, won
    });
    saveState(); closeModal(); SFX.horn();
    showToast('💰 Interceptando Caravana Dourada! ⚡-' + energyCost, 'win');
    syncHud(true); ensureLoop();
    return true;
  }

  function startIntercept(troopsObj, heroIds) {
    const inv = state.invasion;
    if (!inv || inv.status !== 'marching') { showToast('Não há invasão marchando para interceptar.', 'err'); return; }
    if (inv.interceptMarchId) { showToast('Sua carruagem já saiu para interceptar!', 'err'); return; }
    const now = Date.now();
    syncEnergy(now);
    if (state.marches.length >= MAX_MARCHES) { showToast('Limite de ' + MAX_MARCHES + ' marchas simultâneas atingido!', 'err'); return; }

    const energyCost = 10;
    if (state.energy < energyCost) {
      showToast('Energia insuficiente (' + state.energy + '/' + energyCost + ').', 'err');
      return;
    }

    const free = getFreeTroopsByType();
    let chosen;
    if (troopsObj && typeof troopsObj === 'object') {
      chosen = {
        infantry: clamp(safeInt(troopsObj.infantry, 0, 0), 0, free.infantry),
        archers: clamp(safeInt(troopsObj.archers, 0, 0), 0, free.archers),
        cavalry: clamp(safeInt(troopsObj.cavalry, 0, 0), 0, free.cavalry)
      };
    } else {
      chosen = { infantry: free.infantry, archers: free.archers, cavalry: free.cavalry };
    }
    const cleanHeroes = sanitizeHeroIds(heroIds);
    const spot = getSpotById(inv.sourceSpotId) || SPOTS[0];
    const stats = computeMarchStats(chosen, cleanHeroes, spot);
    if (stats.count <= 0 || stats.power <= 0) { showToast('Selecione ao menos 1 tropa!', 'err'); return; }

    const im = getInvasionMotion(inv, now);
    const invCurFrac = clamp(im && Number.isFinite(im.distFrac) ? im.distFrac : 0.35, 0.05, 0.85);
    const meetInvFrac = clamp(invCurFrac + (1 - invCurFrac) * 0.28, 0.18, 0.85);
    const marchMeetFrac = clamp(1 - meetInvFrac, 0.15, 0.82); // ponto idêntico em ROUTE_CACHE
    const fullTravel = routeTravelMs(inv.sourceSpotId, stats.speedMult * 1.35);
    const interceptTravelMs = Math.max(2000, Math.min(Math.round(im.remSec * 650) || 4000, Math.round(fullTravel * marchMeetFrac)));
    const fightMs = INVASION_FIGHT_MS;
    const combatSeed = (now % 999983) + nextSeq * 173;
    const ratio = stats.power / Math.max(1, inv.power);
    const won = ratio >= 0.95 || (ratio >= 0.72 && ((combatSeed % 1000) / 1000) < Math.min(0.92, ratio * 0.9));

    const marchId = 'i_' + now + '_' + (nextSeq++);
    const aff = stats.affinity || {};
    state.energy = Math.max(0, state.energy - energyCost);
    state.energyUpdatedAt = state.energy >= ENERGY_MAX ? now : (state.energyUpdatedAt || now);
    state.lastHeroes = [cleanHeroes[0] || null, cleanHeroes[1] || null];
    inv.interceptMarchId = marchId;
    inv.interceptFrac = meetInvFrac; // coordenada na rota INV_ROUTE_CACHE

    state.marches.push({
      id: marchId, type: 'intercept', invId: inv.id, spotId: inv.sourceSpotId,
      spotName: inv.name, icon: inv.icon,
      guards: stats.count, troops: chosen, heroes: cleanHeroes,
      heroNames: stats.heroBonus.names.slice(), comboLabel: aff.combo ? aff.combo.name : '', bonusText: (aff.categoryLabel && aff.summary) ? (aff.categoryLabel + ': ' + aff.summary) : (aff.summary || ''),
      speedMult: stats.speedMult * 1.35, carryCap: stats.carryCap, energyCost,
      playerPower: stats.power, enemyPower: inv.power,
      gold: inv.rewardGold, bonusRes: inv.rewardRes, bonusAmt: inv.rewardAmt,
      interceptFrac: marchMeetFrac,
      combatSeed, startedAt: now, arriveAt: now + interceptTravelMs, actionEndsAt: now + interceptTravelMs + fightMs,
      returnEndsAt: now + interceptTravelMs * 2 + fightMs, endsAt: now + interceptTravelMs * 2 + fightMs,
      resolved: false, won
    });
    saveState(); closeModal(); SFX.horn();
    showToast('⚔️ Carruagem interceptando ' + inv.name + '!', 'win');
    syncHud(true); syncInvasionAlert(now, true); ensureLoop();
  }

  function startAllyAid(botId, troopsObj, heroIds) {
    const bot = getSpotById(botId);
    if (!bot || !isAllyBot(bot)) return false;
    const now = Date.now();
    syncEnergy(now);
    const cd = getBotCooldownLeft(bot.id, now);
    if (cd > 0) { showToast('Aguarde ' + formatDuration(cd / 1000) + ' para ajudar novamente.', 'err'); return false; }
    if (state.marches.length >= MAX_MARCHES) { showToast('Limite de ' + MAX_MARCHES + ' marchas simultâneas atingido!', 'err'); return false; }
    if (findMarchForSpot(bot.id)) { showToast('Já há um reforço indo para ' + bot.short + '.', 'err'); return false; }

    const energyCost = getEnergyCost(bot);
    if (state.energy < energyCost) {
      showToast('Energia insuficiente (' + state.energy + '/' + energyCost + ').', 'err');
      return false;
    }
    const free = getFreeTroopsByType();
    let chosen;
    if (troopsObj && typeof troopsObj === 'object') {
      chosen = {
        infantry: clamp(safeInt(troopsObj.infantry, 0, 0), 0, free.infantry),
        archers: clamp(safeInt(troopsObj.archers, 0, 0), 0, free.archers),
        cavalry: clamp(safeInt(troopsObj.cavalry, 0, 0), 0, free.cavalry)
      };
    } else {
      chosen = { infantry: Math.min(2, free.infantry), archers: Math.min(1, free.archers), cavalry: 0 };
      if (chosen.infantry + chosen.archers <= 0) chosen = { infantry: free.infantry, archers: free.archers, cavalry: free.cavalry };
    }
    const cleanHeroes = sanitizeHeroIds(heroIds);
    const stats = computeMarchStats(chosen, cleanHeroes, bot);
    if (stats.count <= 0) { showToast('Selecione ao menos 1 tropa para enviar reforço!', 'err'); return false; }

    const aff = stats.affinity || {};
    const travelMs = Math.max(2400, Math.round(stats.travelMs * 0.85));
    const helpMs = 2000;
    const rewardGold = Math.round((bot.helpGold || 50) * getLiveOpsMult('saque_dobro') * (aff.lootMult || 1) * (stats.heroBonus.lootMult || 1));

    state.energy = Math.max(0, state.energy - energyCost);
    state.energyUpdatedAt = state.energy >= ENERGY_MAX ? now : (state.energyUpdatedAt || now);
    state.lastHeroes = [cleanHeroes[0] || null, cleanHeroes[1] || null];

    state.marches.push({
      id: 'a_' + now + '_' + (nextSeq++), type: 'aid', spotId: bot.id, spotName: bot.short, icon: '🤝',
      guards: stats.count, troops: chosen, heroes: cleanHeroes,
      heroNames: stats.heroBonus.names.slice(), comboLabel: aff.combo ? aff.combo.name : '', bonusText: (aff.categoryLabel && aff.summary) ? (aff.categoryLabel + ': ' + aff.summary) : (aff.summary || ''),
      speedMult: stats.speedMult, marchSkinId: getEquippedMarchSkinId(), carryCap: stats.carryCap, energyCost,
      gold: rewardGold, startedAt: now, arriveAt: now + travelMs, actionEndsAt: now + travelMs + helpMs,
      returnEndsAt: now + travelMs * 2 + helpMs, endsAt: now + travelMs * 2 + helpMs,
      resolved: false, won: true
    });
    saveState(); closeModal(); SFX.horn();
    showToast('🤝 Reforço enviado a ' + bot.short + '! Recompensa: 🪙+' + formatNum(rewardGold), 'win');
    syncHud(true); ensureLoop();
    return true;
  }

  function exploreRegion() {
    const now = Date.now();
    const cdLeft = Math.max(0, 10000 - (now - safeInt(state.lastExploreAt, 0, 0)));
    if (cdLeft > 0) { showToast('Aguarde ' + Math.ceil(cdLeft / 1000) + 's para explorar novamente.', 'err'); return; }
    state.lastExploreAt = now;
    state.stats.explores = safeInt(state.stats.explores, 0, 0) + 1;
    let refreshed = 0;
    SPOTS.forEach((s) => {
      if (findMarchForSpot(s.id)) return;
      if (s.kind === 'resource') {
        const nextB = (safeInt(state.exploreBonus[s.id], 0, 0, 3) + 1) % 3;
        state.exploreBonus[s.id] = nextB;
        state.spotStocks[s.id] = Math.round(s.baseStock * (1 + nextB * 0.25));
        delete state.respawns[s.id]; refreshed++;
      } else if (getSpotRespawnAt(s.id) > now) {
        delete state.respawns[s.id]; refreshed++;
      }
    });
    explorePulse = 1; saveState(); SFX.horn();
    spawnRing(CASTLE_POS.x, CASTLE_POS.y - 10, '#fde047', 160, 0.7);
    spawnRingSparks(CASTLE_POS.x, CASTLE_POS.y - 20, '#fde047', 18);
    showToast('Região explorada! ' + refreshed + ' locais renovados com bônus.', 'win');
    syncHud(true); ensureLoop();
  }

  function collectReadyGather(marchId) {
    const idx = state.marches.findIndex((m) => m.id === marchId);
    if (idx < 0) return;
    const m = state.marches[idx];
    if (m.type !== 'gather' || Date.now() < m.returnEndsAt) return;
    finishGatherArrival(idx, m);
  }

  function finishGatherArrival(idx, m) {
    const appliedYield = addPendingLoot(m.res, m.yieldAmount);
    state.stats.gathers = safeInt(state.stats.gathers, 0, 0) + 1;
    const spot = getSpotById(m.spotId);
    if (spot && spot.kind === 'resource') {
      const left = Math.max(0, getSpotStock(spot) - safeInt(m.rawYield || m.yieldAmount, 0, 0));
      state.spotStocks[spot.id] = left;
      if (left <= 10) state.respawns[spot.id] = Date.now() + 20000;
    }
    awardRpgXp(m.heroes, 18);
    let rvBonus = { scales: 0, chest: 0 };
    try {
      if (window.TDS_TRIO && typeof window.TDS_TRIO.onGatherFinished === 'function') {
        rvBonus = window.TDS_TRIO.onGatherFinished(m.spotId, m.richVeinMult || 0) || rvBonus;
      }
    } catch (_) {}
    try {
      if (window.TDS_DAILY_MISSIONS && typeof window.TDS_DAILY_MISSIONS.recordEvent === 'function') {
        window.TDS_DAILY_MISSIONS.recordEvent('gather', 1);
      }
    } catch (_) {}
    const noteExtras = [];
    if ((m.richVeinMult || 1) >= 2) noteExtras.push('Veio Rico ×' + m.richVeinMult);
    if ((m.streakLevel || 0) > 0) noteExtras.push('Seq. Nv.' + m.streakLevel);
    if (rvBonus.scales > 0) noteExtras.push('💠+' + rvBonus.scales + ' Escama');
    if (rvBonus.chest > 0) noteExtras.push('🎁+' + rvBonus.chest + ' Baú');
    recordRpgJournal({
      type: 'gather', spotId: m.spotId, spotName: m.spotName || (spot ? spot.short : 'Recurso'), icon: m.icon || '🌾',
      won: true, troops: m.troops || { infantry: m.guards || 0, archers: 0, cavalry: 0 },
      heroes: m.heroes || [], heroNames: m.heroNames || [], comboLabel: m.comboLabel || '', bonusText: m.bonusText || '',
      loot: { [m.res]: appliedYield }, chests: rvBonus.chest || 0, xp: 18, wounded: 0, overflow: 0,
      note: 'Coleta concluída no mapa.' + (noteExtras.length ? (' (' + noteExtras.join(' • ') + ')') : '')
    });
    state.marches.splice(idx, 1); cleanupMarchRuntime(m.id); saveState();
    const meta = RES_LABELS[m.res] || RES_LABELS.gold;
    SFX.coins();
    spawnCoinExplosion(CASTLE_POS.x, CASTLE_POS.y - 36, 14);
    spawnFloat(CASTLE_POS.x, getCastleFloatY(), meta.icon + ' +' + formatNum(appliedYield), meta.color, 1.18);
    const rvTxt = (rvBonus.scales > 0 ? ' • 💠+1 Escama' : '') + (rvBonus.chest > 0 ? ' • 🎁+1 Baú' : '');
    showToast('Saque entregue: ' + meta.icon + '+' + formatNum(appliedYield) + rvTxt + '! Toque em Aplicar.', 'win');
    syncHud(true);
  }

  function cleanupMarchRuntime(id) {
    delete combatRuntime[id]; delete dustAcc[id]; delete workAcc[id]; delete squadDist[id];
  }

  // =========================================================
  // VFX, PROJÉTEIS, FUMAÇA & COMBATE CINEMATOGRÁFICO
  // =========================================================
  function triggerShake(mag, durSec) {
    cam.shakeMag = Math.max(cam.shakeMag, mag || 6);
    cam.shakeDur = Math.max(0.16, durSec || 0.25);
    cam.shakeTime = cam.shakeDur;
  }
  function spawnParticle(x, y, vx, vy, r, color, life, gravity) {
    if (particles.length >= MAX_PARTICLES) particles.shift();
    particles.push({ x, y, vx, vy, r, color, life, maxLife: life, gravity: gravity || 0 });
  }
  function spawnSmoke(x, y, vx, vy, r, color, life, grow) {
    if (smoke.length >= MAX_SMOKE) smoke.shift();
    smoke.push({ x, y, vx, vy, r, color: color || 'rgba(148,163,184,0.34)', life, maxLife: life, grow: grow || 12 });
  }
  function spawnFloat(x, y, text, color, scale) {
    if (floats.length >= MAX_FLOATS) floats.shift();
    const critical = /CRÍTICO/.test(String(text || ''));
    const life = critical ? 1.36 : 1.22;
    floats.push({ x, y, vy: critical ? -66 : -46, text, color: color || '#fde047', scale: scale || 1, life, maxLife: life, critical });
  }
  function spawnSlash(x, y, dir, color, big, claw) {
    if (slashes.length >= MAX_SLASHES) slashes.shift();
    slashes.push({ x, y, dir: dir || 1, color: color || '#fef08a', r: big ? 36 : 27, life: big ? 0.28 : 0.23, maxLife: big ? 0.28 : 0.23, claw: !!claw });
  }
  function spawnRing(x, y, color, maxR, dur) {
    if (rings.length >= MAX_RINGS) rings.shift();
    rings.push({ x, y, color: color || '#fde047', maxR: maxR || 46, life: dur || 0.34, maxLife: dur || 0.34 });
  }
  function spawnArrow(fromX, fromY, toX, toY, color, arcH) {
    if (arrows.length >= MAX_ARROWS) arrows.shift();
    arrows.push({ x0: fromX, y0: fromY, x1: toX, y1: toY, color: color || '#fef08a', arcH: arcH || 42, life: 0.36, maxLife: 0.36 });
  }
  function spawnRingSparks(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.25;
      const spd = 52 + Math.random() * 105;
      spawnParticle(x, y, Math.cos(a) * spd, Math.sin(a) * spd, 2.3 + Math.random() * 2.5, color, 0.36 + Math.random() * 0.24, 38);
    }
  }
  function spawnCoinExplosion(x, y, count) {
    for (let i = 0; i < count; i++) {
      if (coins.length >= MAX_COINS) coins.shift();
      const ang = -Math.PI * 0.16 - Math.random() * Math.PI * 0.68;
      const spd = 72 + Math.random() * 120;
      coins.push({
        x: x + (Math.random() - 0.5) * 16, y,
        vx: Math.cos(ang) * spd + (Math.random() - 0.5) * 44, vy: Math.sin(ang) * spd,
        groundY: y + 26 + Math.random() * 24, life: 1.35 + Math.random() * 0.45, maxLife: 1.8, spin: Math.random() * 6.28
      });
    }
  }
  function spawnDragonFire(fromX, fromY, toX, toY) {
    const baseAng = Math.atan2(toY - fromY, toX - fromX);
    const dist = Math.hypot(toX - fromX, toY - fromY);
    for (let i = 0; i < 20; i++) {
      if (flames.length >= MAX_FLAMES) flames.shift();
      const spread = (Math.random() - 0.5) * 0.38;
      const spd = (dist * 1.5) + Math.random() * 110;
      flames.push({
        x: fromX + (Math.random() - 0.5) * 6, y: fromY + (Math.random() - 0.5) * 6,
        vx: Math.cos(baseAng + spread) * spd, vy: Math.sin(baseAng + spread) * spd,
        r: 7 + Math.random() * 11, life: 0.38 + Math.random() * 0.22, maxLife: 0.6
      });
    }
    for (let k = 0; k < 8; k++) {
      const spread = (Math.random() - 0.5) * 0.42;
      const spd = dist * (0.65 + Math.random() * 0.45);
      spawnSmoke(fromX, fromY, Math.cos(baseAng + spread) * spd, Math.sin(baseAng + spread) * spd - 12, 10 + Math.random() * 6, 'rgba(38, 28, 24, 0.55)', 0.95 + Math.random() * 0.4, 24);
    }
  }

  function ensureCombatRuntime(m, now) {
    if (combatRuntime[m.id]) return combatRuntime[m.id];
    const dur = Math.max(1000, m.actionEndsAt - m.arriveAt);
    const elapsed = clamp((now - m.arriveAt) / dur, 0, 1);
    const endE = m.won ? 0 : 0.28, endP = m.won ? 0.32 : 0.08;
    combatRuntime[m.id] = {
      playerHp: lerp(1, endP, elapsed), enemyHp: lerp(1, endE, elapsed),
      playerTrail: lerp(1, endP, elapsed), enemyTrail: lerp(1, endE, elapsed),
      nextBeatAt: now + 240, nextArrowAt: now + 380, nextFireAt: now + 1150,
      lungeP: 0, lungeE: 0, hitFlashP: 0, hitFlashE: 0, fireAnim: 0, beatIdx: 0
    };
    return combatRuntime[m.id];
  }

  function resolveRaidOnce(m, now) {
    m.resolved = true;
    const isInt = m.type === 'intercept';
    const isCav = m.type === 'caravan';
    const spot = isCav ? makeCaravanSpot(m.targetPos) : getSpotById(m.spotId);
    const info = getMarchMotion(m, now);
    const x = (isInt || isCav) ? info.x : (spot ? spot.x : CASTLE_POS.x);
    const y = (isInt || isCav) ? info.y : (spot ? spot.y : CASTLE_POS.y);
    const rt = combatRuntime[m.id];
    const ratio = (m.playerPower || 0) / Math.max(1, m.enemyPower || 1);
    const casRep = applyBattleCasualties(m.troops, !!m.won, ratio, isCav ? 'Caravana Dourada' : (isInt ? ('Interceptação: ' + m.spotName) : (spot ? spot.name : 'Combate')), m.heroes);
    if (casRep && casRep.losses) m.losses = casRep.losses;
    const casMsg = casRep && casRep.totalLost > 0
      ? (' • ' + casRep.totalWounded + ' feridos ao Hospital' + (casRep.totalOverflow > 0 ? (' (' + casRep.totalOverflow + ' perdidos sem leito!)') : ''))
      : '';

    let bossRes = null;
    let cavRes = null;
    if (isCav && window.TDS_WORLD_RPG && typeof window.TDS_WORLD_RPG.resolveCaravanIntercept === 'function') {
      cavRes = window.TDS_WORLD_RPG.resolveCaravanIntercept(!!m.won, m);
    } else if (!isInt && !isCav && spot && window.TDS_WORLD_RPG && window.TDS_WORLD_RPG.BOSS_DEFS && window.TDS_WORLD_RPG.BOSS_DEFS[spot.id]) {
      const dealDmg = Math.max(60, Math.round((m.playerPower || 100) * (m.won ? 1.05 : 0.72) * 0.95));
      bossRes = window.TDS_WORLD_RPG.applyBossDamage(spot.id, dealDmg, undefined, { isSim: false });
    }

    if (m.won) {
      if (isCav || (!isInt && spot && spot.kind === 'bot')) {
        // Pulso de conquista dedicado a Bandidos e à Caravana Dourada.
        spawnRing(x, y - 9, '#fff7cc', 124, 0.58);
        spawnRingSparks(x, y - 8, '#fef08a', 12);
      }
      if (rt) rt.enemyHp = 0;
      if (isCav) {
        const gotChest = cavRes && cavRes.gotChest ? 1 : 0;
        const goldGot = cavRes && cavRes.loot ? cavRes.loot.gold : m.gold;
        triggerShake(9, 0.34); SFX.coins();
        spawnRing(x, y - 4, '#facc15', 100, 0.48);
        spawnCoinExplosion(x, y - 10, 26);
        spawnRingSparks(x, y - 8, '#fde047', 22);
        spawnFloat(x, y - 64, '💰 +' + formatNum(goldGot) + (gotChest ? ' +🎁!' : '!'), '#fde047', 1.32);
        showToast('Caravana interceptada! 🪙+' + formatNum(goldGot) + (gotChest ? ' e +1 Baú Misterioso!' : '') + casMsg, 'win');
      } else if (isInt) {
        if (state.invasion && state.invasion.id === m.invId) {
          state.invasion = null;
          state.stats.invasionsDefended = safeInt(state.stats.invasionsDefended, 0, 0) + 1;
        }
        triggerShake(10, 0.36); SFX.coins();
        spawnRing(x, y - 4, '#fde047', 100, 0.48);
        spawnCoinExplosion(x, y - 10, 24);
        spawnRingSparks(x, y - 8, '#fde047', 22);
        spawnFloat(x, y - 64, '🏆 INVASÃO REPELIDA!', '#fde047', 1.32);
        showToast('Invasão interceptada e derrotada! +' + formatNum(m.gold) + ' Ouro' + casMsg, casRep && casRep.totalOverflow > 0 ? 'err' : 'win');
      } else {
        if (spot) {
          const bossAlive = bossRes && !bossRes.skipped && bossRes.hp > 0;
          if (!bossAlive) state.respawns[spot.id] = now + (spot.respawnSec || 24) * 1000;
          if (spot.kind === 'bot' && state.botState && state.botState[spot.id]) {
            state.botState[spot.id].cooldownUntil = now + (spot.respawnSec || 40) * 1000;
            state.botState[spot.id].raidedCount = safeInt(state.botState[spot.id].raidedCount, 0, 0) + 1;
          }
        }
        triggerShake(10, 0.36); SFX.coins();
        spawnRing(x, y - 4, '#fde047', 96, 0.46);
        spawnCoinExplosion(x, y - 10, 22);
        spawnRingSparks(x, y - 8, '#fde047', 20);
        spawnFloat(x, y - 64, '🏆 VITÓRIA! +' + formatNum(m.gold) + ' Ouro', '#fde047', 1.32);
        const bossTxt = bossRes && !bossRes.skipped ? (' • Chefe ' + bossRes.pct + '% HP (-' + formatNum(bossRes.dmg) + ')') : '';
        showToast('Vitória contra ' + (spot ? spot.short : 'inimigo') + '!' + bossTxt + casMsg, casRep && casRep.totalOverflow > 0 ? 'err' : 'win');
      }
      if (!isCav && window.TDS_SPEEDUPS && typeof window.TDS_SPEEDUPS.rollBattleDrop === 'function') {
        try { window.TDS_SPEEDUPS.rollBattleDrop(isInt ? { isBoss: false, level: 3 } : spot); } catch (_) {}
      }
      if (window.TDS_JUICE && typeof window.TDS_JUICE.shake === 'function') {
        try { window.TDS_JUICE.shake(document.getElementById(STAGE_ID)); } catch (_) {}
      }
    } else {
      if (rt) rt.playerHp = Math.max(0.08, rt.playerHp);
      if (isInt && state.invasion && state.invasion.id === m.invId) {
        const inv = state.invasion;
        const pausedDur = Math.max(0, now - safeInt(inv.pausedAt, now, 0));
        inv.pausedMs = safeInt(inv.pausedMs, 0, 0) + pausedDur;
        inv.pausedAt = 0;
        inv.interceptMarchId = null;
        inv.status = 'marching';
        inv.arriveAt = Math.max(now + 4500, inv.arriveAt);
      }
      triggerShake(6.5, 0.26); SFX.steel(false);
      spawnRing(x - 16, y, '#f87171', 70, 0.4);
      spawnRingSparks(x - 16, y, '#f87171', 14);
      spawnFloat(x, y - 56, isInt ? '⚠️ INVASOR PASSOU!' : '🛡️ RECUADA!', '#fca5a5', 1.25);
      const bossTxt = bossRes && !bossRes.skipped ? (' • Dano persistente: -' + formatNum(bossRes.dmg)) : '';
      showToast((isCav ? 'Caravana escapou!' : (isInt ? 'Interceptação falhou!' : ('Derrota contra ' + (spot ? spot.short : 'inimigo') + '.'))) + bossTxt + casMsg, 'err');
    }

    const isBoss = !!(!isInt && !isCav && spot && spot.isBoss);
    if (!isInt && !isCav && m.spotId) {
      try {
        if (window.TDS_TRIO && typeof window.TDS_TRIO.addHostilityForSpot === 'function') {
          window.TDS_TRIO.addHostilityForSpot(m.spotId, !!m.won);
        }
      } catch (_) {}
    }
    if (m.won && !isInt && !isCav && spot && spot.kind === 'monster') {
      try {
        if (window.TDS_DAILY_MISSIONS && typeof window.TDS_DAILY_MISSIONS.recordEvent === 'function') {
          window.TDS_DAILY_MISSIONS.recordEvent('defeat_enemy', 1);
        }
      } catch (_) {}
    }
    const xpGain = isCav ? (m.won ? 60 : 25) : (isBoss ? (m.won ? 85 : 45) : (m.won ? 45 : 20));
    awardRpgXp(m.heroes, xpGain);
    const lootObj = isCav
      ? { gold: m.won && cavRes && cavRes.loot ? cavRes.loot.gold : 0 }
      : (m.won ? { gold: m.gold + (bossRes && bossRes.rewards ? bossRes.rewards.gold : 0), [m.bonusRes]: m.bonusAmt + (bossRes && bossRes.rewards ? bossRes.rewards.amt : 0) } : {});
    const noteParts = [];
    if (bossRes && !bossRes.skipped) noteParts.push('Dano no chefe: -' + formatNum(bossRes.dmg) + ' (' + bossRes.pct + '% HP)');
    if (bossRes && bossRes.rewards && bossRes.rewards.killed) noteParts.push('Chefe abatido!');
    else if (bossRes && bossRes.rewards && bossRes.rewards.milestonesHit && bossRes.rewards.milestonesHit.length) noteParts.push('Fase ' + bossRes.rewards.milestonesHit.join('%/') + '% atingida');
    recordRpgJournal({
      type: isCav ? 'caravan' : (bossRes ? 'boss' : (isInt ? 'intercept' : 'raid')),
      spotId: m.spotId,
      spotName: m.spotName || (spot ? spot.short : 'Inimigo'),
      icon: m.icon || (spot ? spot.icon : '⚔️'),
      won: !!m.won,
      troops: m.troops || { infantry: m.guards || 0, archers: 0, cavalry: 0 },
      heroes: m.heroes || [],
      heroNames: m.heroNames || [],
      comboLabel: m.comboLabel || '',
      bonusText: m.bonusText || '',
      loot: lootObj,
      chests: (cavRes && cavRes.gotChest ? 1 : 0) + (bossRes && bossRes.rewards ? bossRes.rewards.chests : 0),
      xp: xpGain,
      wounded: casRep ? safeInt(casRep.totalWounded, 0, 0) : 0,
      overflow: casRep ? safeInt(casRep.totalOverflow, 0, 0) : 0,
      note: noteParts.join(' • '),
      repeatable: !isInt && !isCav
    });
    if (!isInt && !isCav) spotFlash[m.spotId] = 0.65;
  }

  let defBeatAcc = 0;
  function tickInvasionAndBots(dt, now) {
    let changed = false;
    // 1) Ondas periódicas de invasão (conta tempo apenas enquanto ativo na aba Mundo)
    if (!state.invasion) {
      if (isWorldTabActive()) {
        state.invasionActiveMs = safeInt(state.invasionActiveMs, 0, 0) + Math.round(dt * 1000);
        if (state.invasionActiveMs >= safeInt(state.invasionThresholdMs, 210000, INVASION_MIN_MS, INVASION_MAX_MS)) {
          triggerInvasion(false);
          changed = true;
        }
      }
    } else {
      const inv = state.invasion;
      if (inv.status === 'marching') {
        const im = inv.interceptMarchId ? state.marches.find((x) => x.id === inv.interceptMarchId) : null;
        if (im && now >= im.arriveAt && now < im.actionEndsAt) {
          inv.status = 'intercepted';
          inv.pausedAt = now;
          inv.fightEndsAt = im.actionEndsAt;
          changed = true;
        } else if (now >= inv.arriveAt + safeInt(inv.pausedMs, 0, 0)) {
          const garrison = getGarrisonDefensePower();
          inv.status = 'defending';
          inv.defensePower = garrison;
          inv.fightEndsAt = now + INVASION_FIGHT_MS;
          inv.won = garrison >= inv.power * 0.9 || (garrison >= inv.power * 0.62 && ((inv.combatSeed % 1000) / 1000) < 0.72);
          defBeatAcc = 0;
          triggerShake(7, 0.32); SFX.horn();
          showToast('🏰 Invasores atacando os portões! Defesa da Muralha Nv.' + getWallLevel() + '!', 'err');
          changed = true;
        }
      } else if (inv.status === 'defending') {
        defBeatAcc += dt;
        if (defBeatAcc >= 0.52) {
          defBeatAcc = 0;
          const gx = CASTLE_POS.x + (Math.random() - 0.5) * 38;
          const gy = CASTLE_POS.y - 38;
          spawnSlash(gx, gy, Math.random() > 0.5 ? 1 : -1, inv.isBeast ? '#fb923c' : '#fde047', true, !!inv.isBeast);
          spawnRingSparks(gx, gy, '#fde047', 10);
          spawnFloat(gx, gy - 24, '-' + Math.max(15, Math.round((inv.defensePower || 120) * 0.16)), '#fde047', 1.15);
          triggerShake(4.2, 0.18); SFX.steel(true);
        }
        if (now >= inv.fightEndsAt) {
          const defRatio = (inv.defensePower || 0) / Math.max(1, inv.power || 1);
          const defCas = applyBattleCasualties(getFreeTroopsByType(), !!inv.won, defRatio, 'Defesa: ' + inv.name);
          const defCasMsg = defCas && defCas.totalLost > 0
            ? (' • ' + defCas.totalWounded + ' feridos' + (defCas.totalOverflow > 0 ? (' (' + defCas.totalOverflow + ' sem leito!)') : ''))
            : '';
          if (inv.won) {
            addPendingLoot('gold', inv.rewardGold);
            addPendingLoot(inv.rewardRes, inv.rewardAmt);
            state.stats.invasionsDefended = safeInt(state.stats.invasionsDefended, 0, 0) + 1;
            triggerShake(9, 0.38); SFX.coins();
            spawnCoinExplosion(CASTLE_POS.x, CASTLE_POS.y - 38, 26);
            spawnRing(CASTLE_POS.x, CASTLE_POS.y - 24, '#fde047', 120, 0.56);
            spawnRingSparks(CASTLE_POS.x, CASTLE_POS.y - 36, '#fde047', 22);
            spawnFloat(CASTLE_POS.x, getCastleFloatY(), '🏰 MURALHA RESISTIU! +' + formatNum(inv.rewardGold) + ' Ouro', '#86efac', 1.2);
            showToast('Defesa vitoriosa! ' + formatLootSummary({ gold: inv.rewardGold, [inv.rewardRes]: inv.rewardAmt }) + defCasMsg, defCas && defCas.totalOverflow > 0 ? 'err' : 'win');
          } else {
            // Perda simbólica/controlada apenas sobre recursos pendentes (nunca toca no save principal)
            let lostAny = false;
            ['food', 'wood', 'stone', 'iron', 'gold'].forEach((k) => {
              const cur = safeInt(state.pendingLoot[k], 0, 0);
              const loss = Math.floor(cur * 0.12);
              if (loss > 0) { state.pendingLoot[k] = cur - loss; lostAny = true; }
            });
            triggerShake(8.5, 0.34); SFX.steel(false);
            spawnRing(CASTLE_POS.x, CASTLE_POS.y - 24, '#ef4444', 110, 0.45);
            spawnFloat(CASTLE_POS.x, getCastleFloatY(), '⚠️ MURALHA VIOLADA!', '#fca5a5', 1.22);
            showToast((lostAny ? 'Derrota na defesa! 12% do saque pendente foi levado.' : 'Derrota na defesa! Reforce a Muralha e as tropas.') + defCasMsg, 'err');
          }
          state.invasion = null;
          state.invasionActiveMs = 0;
          state.invasionThresholdMs = nextInvasionDelayMs();
          changed = true;
        }
      }
    }

    // 1b) Patrulha de Retaliação dos Barões NPC ([FER], [UMBR], [SANG])
    try {
      if (window.TDS_TRIO && typeof window.TDS_TRIO.getRetaliation === 'function') {
        const ret = window.TDS_TRIO.getRetaliation(now);
        if (ret && now >= ret.endsAt) {
          const defPow = getGarrisonDefensePower();
          const ratio = defPow / Math.max(1, ret.power);
          const won = ratio >= 0.90;
          let casRep = null;
          if (won) {
            addPendingLoot('gold', ret.rewardGold);
            addPendingLoot(ret.rewardRes, ret.rewardAmt);
            window.TDS_TRIO.finishRetaliation({ won: true });
            recordRpgJournal({
              type: 'retaliation', spotId: ret.clanId, spotName: 'Retaliação: ' + ret.clanName, icon: '🛡️',
              won: true, troops: getFreeTroopsByType(), heroes: [], heroNames: [],
              comboLabel: 'Defesa Muralha Nv.' + getWallLevel(),
              bonusText: 'Defesa ' + formatNum(defPow) + ' vs Patrulha ' + formatNum(ret.power),
              loot: { gold: ret.rewardGold, [ret.rewardRes]: ret.rewardAmt }, chests: 0, xp: 35,
              wounded: 0, overflow: 0,
              note: 'Patrulha repelida! Hostilidade de [' + ret.clanTag + '] zerada • 💠+1 Escama & +35 XP ao Dragão.'
            });
            triggerShake(9, 0.36); SFX.coins();
            spawnCoinExplosion(CASTLE_POS.x, CASTLE_POS.y - 38, 22);
            spawnRing(CASTLE_POS.x, CASTLE_POS.y - 24, '#86efac', 115, 0.52);
            spawnFloat(CASTLE_POS.x, getCastleFloatY(), '🛡️ RETALIAÇÃO REPELIDA! +' + formatNum(ret.rewardGold), '#86efac', 1.2);
            showToast('Vitória defensiva vs [' + ret.clanTag + ']! 🪙+' + formatNum(ret.rewardGold) + ' • 💠+1 Escama • Hostilidade zerada!', 'win');
          } else {
            // Limite seguro: fere até 25% das tropas acima do piso de 3 tropas ativas
            const free = getFreeTroopsByType();
            const totFree = free.infantry + free.archers + free.cavalry;
            if (totFree > 3) {
              const maxSend = Math.min(totFree - 3, Math.max(1, Math.floor(totFree * 0.25)));
              const safeTroops = { infantry: 0, archers: 0, cavalry: 0 };
              let left = maxSend;
              const ci = Math.min(free.infantry, Math.ceil(left * 0.55)); safeTroops.infantry = ci; left -= ci;
              const ca = Math.min(free.archers, Math.ceil(left * 0.5)); safeTroops.archers = ca; left -= ca;
              const cc = Math.min(free.cavalry, left); safeTroops.cavalry = cc; left -= cc;
              if (left > 0) {
                const addI = Math.min(free.infantry - safeTroops.infantry, left);
                safeTroops.infantry += addI; left -= addI;
              }
              if (left > 0) {
                const addA = Math.min(free.archers - safeTroops.archers, left);
                safeTroops.archers += addA; left -= addA;
              }
              let retDefHeroes = null;
              try {
                if (window.TDS_HEROES && typeof window.TDS_HEROES.getUnlockedHeroes === 'function') {
                  retDefHeroes = window.TDS_HEROES.getUnlockedHeroes().filter((h) => h.woundReduce > 0).map((h) => h.id);
                }
              } catch (_) {}
              casRep = applyBattleCasualties(safeTroops, false, Math.max(0.75, ratio), 'Retaliação: ' + ret.clanName, retDefHeroes);
            }
            // Desconta fração moderada de recursos pendentes (ou até 5% do save básico se vazio)
            let lostPending = 0;
            ['food', 'wood', 'stone', 'iron', 'gold'].forEach((k) => {
              const cur = safeInt(state.pendingLoot[k], 0, 0);
              const loss = Math.floor(cur * 0.10);
              if (loss > 0) { state.pendingLoot[k] = cur - loss; lostPending += loss; }
            });
            if (lostPending <= 0) {
              const save = readGameSave();
              if (save && save.resources) {
                let changedSave = false;
                ['food', 'wood', 'stone', 'iron'].forEach((k) => {
                  const cur = safeInt(save.resources[k], 0, 0);
                  const loss = Math.min(cur, Math.floor(cur * 0.05));
                  if (loss > 0) { save.resources[k] = cur - loss; changedSave = true; }
                });
                if (changedSave) {
                  origSetItem.call(localStorage, SAVE_KEY, JSON.stringify(save));
                  ['food', 'wood', 'stone', 'iron'].forEach((k) => {
                    const el = document.getElementById('res-' + k);
                    if (el) el.textContent = String(save.resources[k]);
                  });
                }
              }
            }
            window.TDS_TRIO.finishRetaliation({ won: false });
            recordRpgJournal({
              type: 'retaliation', spotId: ret.clanId, spotName: 'Retaliação: ' + ret.clanName, icon: '⚠️',
              won: false, troops: getFreeTroopsByType(), heroes: [], heroNames: [],
              comboLabel: 'Defesa Muralha Nv.' + getWallLevel(),
              bonusText: 'Defesa ' + formatNum(defPow) + ' vs Patrulha ' + formatNum(ret.power),
              loot: {}, chests: 0, xp: 0,
              wounded: casRep ? safeInt(casRep.totalWounded, 0, 0) : 0,
              overflow: casRep ? safeInt(casRep.totalOverflow, 0, 0) : 0,
              note: 'Derrota defensiva! Parte das tropas enviada ao Hospital; hostilidade reduzida para 25%.'
            });
            triggerShake(8.5, 0.34); SFX.steel(false);
            spawnRing(CASTLE_POS.x, CASTLE_POS.y - 24, '#ef4444', 110, 0.45);
            spawnFloat(CASTLE_POS.x, getCastleFloatY(), '⚠️ RETALIAÇÃO [' + ret.clanTag + ']!', '#fca5a5', 1.2);
            showToast('Patrulha de [' + ret.clanTag + '] rompeu os portões! ' + (casRep && casRep.totalWounded > 0 ? (casRep.totalWounded + ' feridos no Hospital • ') : '') + 'Hostilidade reduzida para 25%.', 'err');
          }
          changed = true;
        }
      }
    } catch (_) {}

    // 2) Patrulhas autônomas leves dos Bots de Reinos Vivos (máx. 2 simultâneas)
    ensureBotStates(now);
    let activePatrols = 0;
    for (let i = 0; i < SPOTS.length; i++) {
      const s = SPOTS[i];
      if (s.kind !== 'bot') continue;
      const bs = state.botState[s.id];
      if (bs.patrol && now >= bs.patrol.returnEndsAt) {
        bs.patrol = null;
        changed = true;
      }
      if (bs.patrol) activePatrols++;
    }
    if (activePatrols < MAX_BOT_PATROLS) {
      for (let i = 0; i < SPOTS.length && activePatrols < MAX_BOT_PATROLS; i++) {
        const s = SPOTS[i];
        if (s.kind !== 'bot') continue;
        const bs = state.botState[s.id];
        if (bs.patrol || getBotCooldownLeft(s.id, now) > 0 || findMarchForSpot(s.id)) continue;
        if (now >= bs.nextPatrolAt && getBotPatrolPoly(s.id)) {
          const legMs = 5200 + Math.round(Math.random() * 2400);
          const actMs = 5200;
          bs.patrol = {
            targetId: s.patrolTarget,
            startedAt: now,
            arriveAt: now + legMs,
            actionEndsAt: now + legMs + actMs,
            returnEndsAt: now + legMs * 2 + actMs
          };
          bs.nextPatrolAt = bs.patrol.returnEndsAt + 16000 + Math.round(Math.random() * 22000);
          activePatrols++;
          changed = true;
        }
      }
    }
    return changed;
  }

  function updateSimulation(dt, now) {
    let dirty = tickInvasionAndBots(dt, now);
    if (explorePulse > 0) explorePulse = Math.max(0, explorePulse - dt * 0.85);

    // Câmera: transição suave ou inércia
    if (cam.targetX !== null && cam.targetY !== null) {
      const k = 1 - Math.exp(-dt * 8.5);
      cam.x = lerp(cam.x, cam.targetX, k); cam.y = lerp(cam.y, cam.targetY, k);
      if (cam.targetZoom !== null) cam.zoom = lerp(cam.zoom, cam.targetZoom, k);
      if (Math.hypot(cam.targetX - cam.x, cam.targetY - cam.y) < 1 && (cam.targetZoom === null || Math.abs(cam.targetZoom - cam.zoom) < 0.004)) {
        cam.x = cam.targetX; cam.y = cam.targetY;
        if (cam.targetZoom !== null) cam.zoom = cam.targetZoom;
        cam.targetX = null; cam.targetY = null; cam.targetZoom = null;
      }
      clampCamera();
    } else if (!gesture.isDragging && (Math.abs(cam.vx) > 2 || Math.abs(cam.vy) > 2)) {
      cam.x -= (cam.vx * dt) / cam.zoom; cam.y -= (cam.vy * dt) / cam.zoom;
      const damp = Math.pow(0.90, dt * 60);
      cam.vx *= damp; cam.vy *= damp; clampCamera();
    }
    if (cam.shakeTime > 0) cam.shakeTime = Math.max(0, cam.shakeTime - dt);

    // Fumaça ambiente das fogueiras/acampamentos/vulcões visíveis (culled pelo viewport)
    ambientSmokeAcc += dt;
    if (ambientSmokeAcc >= 0.24 && getZoomLod() === 'close') {
      ambientSmokeAcc = 0;
      const halfVW = (viewW * 0.65) / Math.max(0.2, cam.zoom);
      const halfVH = (viewH * 0.65) / Math.max(0.2, cam.zoom);
      const smokeSpots = ['mob_west', 'raider_camp', 'raider_horde', 'mob_east', 'mob_dragon', 'sp_hidra_center'];
      for (let i = 0; i < smokeSpots.length; i++) {
        const sp = getSpotById(smokeSpots[i]);
        if (!sp || getSpotRespawnAt(sp.id) > now) continue;
        if (Math.abs(sp.x - cam.x) > halfVW || Math.abs(sp.y - cam.y) > halfVH) continue;
        if (sp.isBoss) {
          if (Math.random() < 0.65) {
            spawnSmoke(sp.x + (Math.random() - 0.5) * 44, sp.y - 24 + (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 14, -20 - Math.random() * 12, 6.5, 'rgba(38,24,20,0.30)', 2.0, 16);
          }
        } else {
          spawnSmoke(sp.x + (Math.random() - 0.5) * 8, sp.y - 14, 7 + Math.random() * 6, -20 - Math.random() * 10, 4.0, 'rgba(203,213,225,0.30)', 1.55, 12);
        }
      }
    }

    // Marchas & combate
    const keepMarches = [];
    for (let i = 0; i < state.marches.length; i++) {
      const m = state.marches[i];
      const info = getMarchMotion(m, now);
      const spot = info.spot;

      if (info.phase === 'outbound' || info.phase === 'returning') {
        squadDist[m.id] = info.dist;
        dustAcc[m.id] = (dustAcc[m.id] || 0) + dt;
        if (dustAcc[m.id] >= 0.085) {
          dustAcc[m.id] = 0;
          const backX = -info.tx * (22 + Math.random() * 10);
          const backY = -info.ty * (14 + Math.random() * 6) + 9;
          spawnParticle(info.x + backX, info.y + backY + (Math.random() - 0.5) * 4, -info.tx * (14 + Math.random() * 18), -7 - Math.random() * 10, 4.0 + Math.random() * 3.4, 'rgba(232, 206, 158, 0.72)', 0.56 + Math.random() * 0.25, -4);
          // Poeira extra sob os cascos dos 2 cavalos
          const hoofX = info.tx * (18 + Math.random() * 8);
          const hoofY = info.ty * 8 + 10;
          spawnParticle(info.x + hoofX, info.y + hoofY, -info.tx * (10 + Math.random() * 12), -5 - Math.random() * 8, 2.6 + Math.random() * 2.2, 'rgba(218, 188, 140, 0.55)', 0.36 + Math.random() * 0.2, -3);
        }
      } else if (info.phase === 'acting') {
        if (m.type === 'gather') {
          workAcc[m.id] = (workAcc[m.id] || 0) + dt;
          if (m.res === 'food' && workAcc[m.id] >= 0.42) {
            workAcc[m.id] = 0;
            spawnParticle(spot.x + (Math.random() - 0.5) * 32, spot.y - 6 + Math.random() * 14, 18 + Math.random() * 20, -24 - Math.random() * 16, 2.7 + Math.random() * 1.4, Math.random() > 0.4 ? '#fde047' : '#f59e0b', 0.72, 26);
          } else if (m.res === 'wood' && workAcc[m.id] >= 0.48) {
            workAcc[m.id] = 0;
            spawnParticle(spot.x + (Math.random() - 0.5) * 24, spot.y - 4, (Math.random() - 0.5) * 44, -30 - Math.random() * 18, 2.8 + Math.random() * 1.2, Math.random() > 0.35 ? '#d97706' : '#fde68a', 0.58, 72);
          } else if (m.res === 'stone' && workAcc[m.id] >= 0.46) {
            workAcc[m.id] = 0;
            spawnParticle(spot.x + (Math.random() - 0.5) * 20, spot.y - 6, (Math.random() - 0.5) * 42, -32 - Math.random() * 18, 2.4, Math.random() > 0.45 ? '#fef08a' : '#f8fafc', 0.44, 60);
            spawnSmoke(spot.x + (Math.random() - 0.5) * 18, spot.y + 2, (Math.random() - 0.5) * 10, -14 - Math.random() * 8, 4.2, 'rgba(203,213,225,0.34)', 0.9, 10);
          } else if (m.res === 'iron' && workAcc[m.id] >= 0.44) {
            workAcc[m.id] = 0;
            spawnSmoke(spot.x + 8 + (Math.random() - 0.5) * 8, spot.y - 14, 6 + Math.random() * 8, -22 - Math.random() * 12, 4.8, 'rgba(203,213,225,0.38)', 1.35, 13);
            if (Math.random() < 0.45) spawnParticle(spot.x - 10 + (Math.random() - 0.5) * 10, spot.y - 2, (Math.random() - 0.5) * 24, -26 - Math.random() * 12, 2.0, '#fde047', 0.4, 38);
          }
        } else if (m.type === 'aid') {
          workAcc[m.id] = (workAcc[m.id] || 0) + dt;
          if (workAcc[m.id] >= 0.55) {
            workAcc[m.id] = 0;
            spawnParticle(spot.x + (Math.random() - 0.5) * 24, spot.y - 16, (Math.random() - 0.5) * 28, -32 - Math.random() * 20, 3.3, '#fde047', 0.6, 30);
          }
        } else if (m.type === 'raid' || m.type === 'intercept' || m.type === 'caravan') {
          const isInt = m.type === 'intercept';
          const isCav = m.type === 'caravan';
          const txPos = (isInt || isCav) ? (info.x + 28 * info.dir) : spot.x;
          const tyPos = (isInt || isCav) ? info.y : spot.y;
          const invRef = isInt && state.invasion && state.invasion.id === m.invId ? state.invasion : null;
          const foeIsBeast = isInt ? !!(invRef && invRef.isBeast) : (!isCav && !!spot.isBeast);
          const foeIsBoss = !isInt && !isCav && !!spot.isBoss;
          const foeArch = isInt ? (invRef && invRef.archetype) : (isCav ? 'caravan' : spot.archetype);

          const rt = ensureCombatRuntime(m, now);
          rt.lungeP = Math.max(0, rt.lungeP - dt * 3.8);
          rt.lungeE = Math.max(0, rt.lungeE - dt * 3.4);
          rt.hitFlashP = Math.max(0, rt.hitFlashP - dt * 4.5);
          rt.hitFlashE = Math.max(0, rt.hitFlashE - dt * 4.5);
          rt.fireAnim = Math.max(0, rt.fireAnim - dt * 2.1);
          rt.playerTrail = lerp(rt.playerTrail, rt.playerHp, Math.min(1, dt * 3.1));
          rt.enemyTrail = lerp(rt.enemyTrail, rt.enemyHp, Math.min(1, dt * 3.1));

          const prog = clamp((now - m.arriveAt) / Math.max(1, m.actionEndsAt - m.arriveAt), 0, 1);
          const targetE = lerp(1, m.won ? 0.05 : 0.28, prog);
          const targetP = lerp(1, m.won ? 0.32 : 0.06, prog);

          // Saraivada de flechas em arco entre a carruagem e o inimigo
          if (now >= rt.nextArrowAt) {
            rt.nextArrowAt = now + 460 + (rt.beatIdx % 2) * 140;
            const fromSquad = (rt.beatIdx % 2 === 0);
            if (fromSquad) spawnArrow(info.x + 8, info.y - 14, txPos - 10 + (Math.random() - 0.5) * 18, tyPos - 6, '#fef08a', 44);
            else if (!foeIsBoss && !foeIsBeast) spawnArrow(txPos - 14, tyPos - 14, info.x + (Math.random() - 0.5) * 16, info.y - 8, '#fca5a5', 40);
          }

          if (now >= rt.nextBeatAt) {
            rt.nextBeatAt = now + 520 + (rt.beatIdx % 2) * 170;
            const playerTurn = rt.beatIdx % 2 === 0;
            rt.beatIdx++;
            const isCrit = (rt.beatIdx + m.combatSeed) % 3 === 0;
            if (playerTurn) {
              rt.lungeP = 1; rt.hitFlashE = 1;
              rt.enemyHp = Math.max(m.won ? 0.04 : 0.28, Math.min(rt.enemyHp, targetE));
              const dmg = Math.max(18, Math.round(m.playerPower * (0.14 + Math.random() * 0.08) * (isCrit ? 1.65 : 1)));
              spawnSlash(txPos - 10, tyPos - 8, 1, isCrit ? '#fde047' : '#e0f2fe', isCrit, false);
              spawnRing(txPos - 4, tyPos - 6, isCrit ? '#fde047' : '#ffffff', isCrit ? 62 : 40, 0.28);
              spawnRingSparks(txPos - 4, tyPos - 6, isCrit ? '#fde047' : '#fb923c', isCrit ? 13 : 7);
              spawnFloat(txPos + (Math.random() - 0.5) * 28, tyPos - 40, (isCrit ? 'CRÍTICO! -' : '-') + dmg, isCrit ? '#fde047' : '#ffffff', isCrit ? 1.38 : 1.15);
              triggerShake(isCrit ? 6 : 3.5, 0.19);
              SFX.steel(isCrit); if (!isInt && !isCav) spotFlash[m.spotId] = 0.24;
            } else {
              rt.lungeE = 1; rt.hitFlashP = 1;
              rt.playerHp = Math.max(m.won ? 0.30 : 0.06, Math.min(rt.playerHp, targetP));
              const dmg = Math.max(12, Math.round(m.enemyPower * (0.09 + Math.random() * 0.06)));
              const isScorpion = foeArch === 'beast_scorpion';
              const clawCol = isScorpion ? '#a3e635' : (foeArch === 'beast_lion' ? '#fb923c' : '#f87171');
              spawnSlash(info.x + 8, info.y - 10, -1, clawCol, foeIsBeast, foeIsBeast);
              spawnRing(info.x + 4, info.y - 8, clawCol, foeIsBeast ? 48 : 38, 0.28);
              spawnRingSparks(info.x + 6, info.y - 8, clawCol, foeIsBeast ? 9 : 6);
              spawnFloat(info.x + (Math.random() - 0.5) * 22, info.y - 42, (isScorpion ? 'VENENO -' : '-') + dmg, isScorpion ? '#bef264' : '#fca5a5', 1.12);
              triggerShake(foeIsBeast ? 4.8 : 3.8, 0.2); SFX.steel(false);
            }
          }

          if (foeIsBoss && now >= rt.nextFireAt) {
            rt.nextFireAt = now + 1750; rt.fireAnim = 1; rt.hitFlashP = 1;
            spawnDragonFire(spot.x - 42, spot.y - 18, info.x, info.y - 8);
            spawnRing(info.x, info.y - 6, '#fb923c', 64, 0.36);
            spawnFloat(info.x, info.y - 60, '🔥 BAFORADA!', '#fb923c', 1.28);
            triggerShake(7.5, 0.32); SFX.dragon();
          }
        }
      }

      if ((m.type === 'raid' || m.type === 'intercept' || m.type === 'caravan') && !m.resolved && now >= m.actionEndsAt) {
        dirty = true; resolveRaidOnce(m, now);
      }
      if ((m.type === 'raid' || m.type === 'intercept' || m.type === 'caravan') && m.resolved && now >= m.returnEndsAt) {
        dirty = true;
        if (m.won) {
          if (m.type === 'caravan') {
            SFX.coins(); spawnCoinExplosion(CASTLE_POS.x, CASTLE_POS.y - 38, 18);
            spawnFloat(CASTLE_POS.x, getCastleFloatY(), '💰 Saque da Caravana!', '#fde047', 1.18);
            showToast('Carruagem retornou da emboscada à Caravana Dourada!', 'win');
          } else {
            addPendingLoot('gold', m.gold); addPendingLoot(m.bonusRes, m.bonusAmt);
            if (m.type === 'raid') state.stats.raidsWon = safeInt(state.stats.raidsWon, 0, 0) + 1;
            SFX.coins(); spawnCoinExplosion(CASTLE_POS.x, CASTLE_POS.y - 38, 18);
            const lStr = formatLootSummary({ gold: m.gold, [m.bonusRes]: m.bonusAmt });
            spawnFloat(CASTLE_POS.x, getCastleFloatY(), lStr, '#fde047', 1.18);
            showToast((m.type === 'intercept' ? 'Carruagem retornou da defesa! ' : 'Pelotão retornou com o saque! ') + lStr, 'win');
          }
        }
        cleanupMarchRuntime(m.id); continue;
      }
      if (m.type === 'aid' && now >= m.returnEndsAt) {
        dirty = true;
        addPendingLoot('gold', m.gold);
        state.stats.botsHelped = safeInt(state.stats.botsHelped, 0, 0) + 1;
        if (spot && spot.kind === 'bot' && state.botState && state.botState[spot.id]) {
          state.botState[spot.id].cooldownUntil = now + (spot.helpCooldownMs || 120000);
          state.botState[spot.id].helpedCount = safeInt(state.botState[spot.id].helpedCount, 0, 0) + 1;
        }
        awardRpgXp(m.heroes, 20);
        recordRpgJournal({
          type: 'aid', spotId: m.spotId, spotName: m.spotName || (spot ? spot.short : 'Aliado'), icon: '🤝',
          won: true, troops: m.troops || { infantry: m.guards || 0, archers: 0, cavalry: 0 },
          heroes: m.heroes || [], heroNames: m.heroNames || [], comboLabel: m.comboLabel || '', bonusText: m.bonusText || '',
          loot: { gold: m.gold }, chests: 0, xp: 20, wounded: 0, overflow: 0, note: 'Reforço entregue ao reino aliado.'
        });
        SFX.coins(); spawnCoinExplosion(CASTLE_POS.x, CASTLE_POS.y - 36, 14);
        spawnFloat(CASTLE_POS.x, getCastleFloatY(), '🪙 +' + formatNum(m.gold) + ' Aliança', '#fde047', 1.18);
        showToast('Reforço concluído! Recompensa aliada: 🪙+' + formatNum(m.gold), 'win');
        cleanupMarchRuntime(m.id); continue;
      }
      if (m.type === 'gather' && now >= m.returnEndsAt) {
        dirty = true;
        const appliedYield = addPendingLoot(m.res, m.yieldAmount);
        state.stats.gathers = safeInt(state.stats.gathers, 0, 0) + 1;
        if (spot && spot.kind === 'resource') {
          const left = Math.max(0, getSpotStock(spot) - safeInt(m.rawYield || m.yieldAmount, 0, 0));
          state.spotStocks[spot.id] = left;
          if (left <= 10) state.respawns[spot.id] = now + 20000;
        }
        awardRpgXp(m.heroes, 18);
        let rvBonus = { scales: 0, chest: 0 };
        try {
          if (window.TDS_TRIO && typeof window.TDS_TRIO.onGatherFinished === 'function') {
            rvBonus = window.TDS_TRIO.onGatherFinished(m.spotId, m.richVeinMult || 0) || rvBonus;
          }
        } catch (_) {}
        try {
          if (window.TDS_DAILY_MISSIONS && typeof window.TDS_DAILY_MISSIONS.recordEvent === 'function') {
            window.TDS_DAILY_MISSIONS.recordEvent('gather', 1);
          }
        } catch (_) {}
        const noteExtras = [];
        if ((m.richVeinMult || 1) >= 2) noteExtras.push('Veio Rico ×' + m.richVeinMult);
        if ((m.streakLevel || 0) > 0) noteExtras.push('Seq. Nv.' + m.streakLevel);
        if (rvBonus.scales > 0) noteExtras.push('💠+' + rvBonus.scales + ' Escama');
        if (rvBonus.chest > 0) noteExtras.push('🎁+' + rvBonus.chest + ' Baú');
        recordRpgJournal({
          type: 'gather', spotId: m.spotId, spotName: m.spotName || (spot ? spot.short : 'Recurso'), icon: m.icon || '🌾',
          won: true, troops: m.troops || { infantry: m.guards || 0, archers: 0, cavalry: 0 },
          heroes: m.heroes || [], heroNames: m.heroNames || [], comboLabel: m.comboLabel || '', bonusText: m.bonusText || '',
          loot: { [m.res]: appliedYield }, chests: rvBonus.chest || 0, xp: 18, wounded: 0, overflow: 0,
          note: 'Coleta concluída no mapa.' + (noteExtras.length ? (' (' + noteExtras.join(' • ') + ')') : '')
        });
        const meta = RES_LABELS[m.res] || RES_LABELS.gold;
        SFX.coins(); spawnCoinExplosion(CASTLE_POS.x, CASTLE_POS.y - 36, 14);
        spawnFloat(CASTLE_POS.x, getCastleFloatY(), meta.icon + ' +' + formatNum(appliedYield), meta.color, 1.18);
        const rvTxt = (rvBonus.scales > 0 ? ' • 💠+1 Escama' : '') + (rvBonus.chest > 0 ? ' • 🎁+1 Baú' : '');
        showToast('Retornou! ' + meta.icon + '+' + formatNum(appliedYield) + rvTxt + ' pronto para Aplicar.', 'win');
        cleanupMarchRuntime(m.id); continue;
      }
      keepMarches.push(m);
    }
    state.marches = keepMarches;

    Object.keys(state.respawns).forEach((id) => {
      if (now >= state.respawns[id]) {
        dirty = true; delete state.respawns[id];
        const spot = getSpotById(id);
        if (spot && spot.kind === 'resource') {
          const bonus = safeInt(state.exploreBonus[id], 0, 0, 3);
          state.spotStocks[id] = Math.round(spot.baseStock * (1 + bonus * 0.25));
          try {
            if (window.TDS_TRIO && typeof window.TDS_TRIO.onResourceRespawn === 'function') {
              window.TDS_TRIO.onResourceRespawn(id);
            }
          } catch (_) {}
        }
      }
    });
    Object.keys(spotFlash).forEach((id) => {
      spotFlash[id] = Math.max(0, spotFlash[id] - dt * 2.6);
      if (spotFlash[id] <= 0) delete spotFlash[id];
    });

    // Nuvens, pássaros, brasas e partículas
    for (let i = 0; i < clouds.length; i++) {
      const c = clouds[i]; c.x += c.speed * dt;
      if (c.x - c.rx > WORLD_W + 140) { c.x = -c.rx - 120; c.y = 110 + Math.random() * (WORLD_H - 220); }
    }
    for (let i = 0; i < flock.length; i++) {
      const b = flock[i]; b.x += b.vx * dt; b.y += Math.sin(simTime * 1.4 + b.phase) * 8 * dt; b.wing += dt * 8.5;
      if (b.x > WORLD_W + 260) { b.x = -260 - Math.random() * 480; b.y = 160 + Math.random() * 760; }
    }
    for (let i = 0; i < embers.length; i++) {
      const e = embers[i];
      e.x += Math.sin(simTime * 2 + e.phase) * 14 * dt + e.vx * dt;
      e.y -= e.vy * dt; e.life -= dt;
      if (e.life <= 0) {
        const dSpot = SPOTS.find((s) => s.id === 'mob_dragon') || { x: 828, y: 184 };
        e.x = dSpot.x - 85 + Math.random() * 170;
        e.y = dSpot.y - 55 + Math.random() * 110;
        e.life = 1.6 + Math.random() * 2.2;
        e.maxLife = e.life;
      }
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i]; p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      p.vy += p.gravity * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    }
    for (let i = smoke.length - 1; i >= 0; i--) {
      const s = smoke[i]; s.life -= dt;
      if (s.life <= 0) { smoke.splice(i, 1); continue; }
      s.x += s.vx * dt; s.y += s.vy * dt; s.r += s.grow * dt;
    }
    for (let i = flames.length - 1; i >= 0; i--) {
      const f = flames[i]; f.life -= dt;
      if (f.life <= 0) { flames.splice(i, 1); continue; }
      f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 0.95; f.vy *= 0.95; f.r += dt * 15;
    }
    for (let i = arrows.length - 1; i >= 0; i--) {
      arrows[i].life -= dt; if (arrows[i].life <= 0) arrows.splice(i, 1);
    }
    for (let i = slashes.length - 1; i >= 0; i--) {
      slashes[i].life -= dt; if (slashes[i].life <= 0) slashes.splice(i, 1);
    }
    for (let i = rings.length - 1; i >= 0; i--) {
      rings[i].life -= dt; if (rings[i].life <= 0) rings.splice(i, 1);
    }
    for (let i = coins.length - 1; i >= 0; i--) {
      const c = coins[i]; c.life -= dt;
      if (c.life <= 0) { coins.splice(i, 1); continue; }
      c.vy += 320 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.spin += dt * 12;
      if (c.y > c.groundY) { c.y = c.groundY; c.vy *= -0.44; c.vx *= 0.68; }
    }
    for (let i = floats.length - 1; i >= 0; i--) {
      const f = floats[i]; f.life -= dt;
      if (f.life <= 0) { floats.splice(i, 1); continue; }
      f.y += f.vy * dt; f.vy *= 0.93;
    }

    if (dirty) {
      saveState(); syncHud(true); syncTracker(now, true); syncInvasionAlert(now, true); syncCaravanAlert(now, true); syncTrioAlert(now, true);
      if (searchOpen) renderSearchPanel(true);
      if (activeModal && overlayEl && overlayEl.style.display === 'flex') renderModal();
    } else {
      hudSyncAcc += dt;
      if (hudSyncAcc >= 0.45) {
        hudSyncAcc = 0;
        const prevE = state.energy;
        const curE = syncEnergy(now);
        if (curE !== prevE) saveState();
        if (window.TDS_WORLD_RPG) {
          try { window.TDS_WORLD_RPG.tickCaravan(now); window.TDS_WORLD_RPG.tickRallies(now); } catch (_) {}
        }
        if (window.TDS_TRIO) {
          try { window.TDS_TRIO.tickRichVein(now); } catch (_) {}
        }
        syncHud(false);
        syncTracker(now, false);
        syncInvasionAlert(now, false);
        syncTrioAlert(now, false);
        if (searchOpen) renderSearchPanel(false);
        if (activeModal && overlayEl && overlayEl.style.display === 'flex') {
          const eEl = overlayEl.querySelector('#ts-we-m-energy');
          const rgEl = overlayEl.querySelector('#ts-we-m-regen');
          if (eEl) eEl.textContent = curE + '/' + ENERGY_MAX;
          if (rgEl) {
            const ns = getEnergyNextSec(now);
            rgEl.textContent = curE >= ENERGY_MAX ? 'Cheia' : ('+1 em ' + ns + 's');
          }
          if (activeModal.kind === 'invasion') {
            const inv = state.invasion;
            if (inv) {
              const imm = inv.interceptMarchId ? state.marches.find((x) => x.id === inv.interceptMarchId) : null;
              if (imm && (inv.status === 'marching' || inv.status === 'intercepted')) {
                const mi = getMarchMotion(imm, now);
                const tEl = overlayEl.querySelector('#ts-we-mrem');
                const fEl = overlayEl.querySelector('#ts-we-mfill');
                const pEl = overlayEl.querySelector('#ts-we-mphase');
                if (tEl) tEl.textContent = formatDuration(mi.remSec);
                if (fEl) fEl.style.width = mi.progress.toFixed(1) + '%';
                if (pEl) pEl.textContent = mi.phase === 'outbound' ? 'Correndo para interceptar' : (mi.phase === 'acting' ? 'Combate em andamento' : (mi.phase === 'returning' ? 'Retornando ao Castelo' : 'Pronto'));
              } else if (activeModal.step === 'card') {
                const im = getInvasionMotion(inv, now);
                const subEl = overlayEl.querySelector('#ts-we-inv-sub');
                if (subEl && im) subEl.textContent = 'Chegada em ' + formatDuration(im.remSec) + ' • Intercepte na estrada ou defenda nos portões';
                const pBtn = overlayEl.querySelector('#ts-we-prep-btn');
                if (pBtn) {
                  const invBusy = inv.status !== 'marching';
                  const canPrep = !invBusy && state.marches.length < MAX_MARCHES && getAvailableGuards() > 0 && curE >= 10;
                  pBtn.disabled = !canPrep;
                  if (invBusy) pBtn.textContent = 'Invasor já em combate!';
                  else if (state.marches.length >= MAX_MARCHES) pBtn.textContent = 'Limite de Marchas (2/2)';
                  else if (getAvailableGuards() <= 0) pBtn.textContent = 'Sem Tropas Livres';
                  else if (curE < 10) pBtn.textContent = 'Energia Insuficiente (' + curE + '/10)';
                  else pBtn.textContent = '⚔️ Interceptar com Carruagem';
                }
              } else if (activeModal.step === 'prep') {
                const invSp = getSpotById(inv.sourceSpotId) || SPOTS[0];
                if (invSp) refreshPrepReadouts(invSp, { mode: 'intercept', enemyPow: inv.power, energyCost: 10 });
              }
            }
          } else if (activeModal.kind === 'spot') {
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
                  ? (mm.type === 'aid' ? 'Levando reforço aliado' : 'Marchando pelas estradas')
                  : (mi.phase === 'acting'
                    ? (mm.type === 'aid' ? 'Entregando reforço' : ((mm.type === 'raid' || mm.type === 'intercept') ? 'Caçando / Combate' : 'Coletando recursos'))
                    : (mi.phase === 'returning' ? 'Retornando ao Castelo' : 'Pronto'));
              }
            } else {
              const sp = getSpotById(activeModal.spotId);
              const rsp = getSpotRespawnAt(activeModal.spotId);
              const bcd = (sp && sp.kind === 'bot') ? getBotCooldownLeft(sp.id, now) : 0;
              const waitMs = Math.max(rsp - now, bcd);
              const tEl = overlayEl.querySelector('#ts-we-mresp');
              if (waitMs > 0 && tEl) tEl.textContent = formatDuration(waitMs / 1000);
              if (sp && activeModal.step === 'card') {
                const pBtn = overlayEl.querySelector('#ts-we-prep-btn');
                const cost = getEnergyCost(sp);
                if (pBtn) {
                  const canPrep = state.marches.length < MAX_MARCHES && getAvailableGuards() > 0 && curE >= cost;
                  pBtn.disabled = !canPrep;
                  if (state.marches.length >= MAX_MARCHES) pBtn.textContent = 'Limite de Marchas (2/2)';
                  else if (getAvailableGuards() <= 0) pBtn.textContent = 'Sem Tropas Livres';
                  else if (curE < cost) pBtn.textContent = 'Energia Insuficiente (' + curE + '/' + cost + ')';
                  else pBtn.textContent = isAllyBot(sp) ? '🤝 Enviar Ajuda / Reforço' : (isRivalBot(sp) ? '⚔️ Atacar / Saquear' : '⚔️ Preparar Marcha');
                }
              } else if (sp && activeModal.step === 'prep') {
                const mode = isAllyBot(sp) ? 'aid' : (isAttackableSpot(sp) ? 'raid' : 'gather');
                refreshPrepReadouts(sp, { mode, energyCost: getEnergyCost(sp), enemyPow: getSpotEnemyPower(sp) });
              }
            }
          }
        }
      }
    }
    if (window.TDS_WORLD_RPG) {
      try { window.TDS_WORLD_RPG.tickCaravan(now); } catch (_) {}
    }
    syncCaravanAlert(now, false);
  }

  // =========================================================
  // CÂMERA & HIT-TEST (MUNDO 100x100 + CULLING)
  // =========================================================
  const computeMinZoom = () => clamp(Math.min(viewW / WORLD_W, viewH / WORLD_H) * 0.94, 0.035, 0.34);
  function clampCamera() {
    cam.minZoom = computeMinZoom();
    cam.zoom = clamp(cam.zoom, cam.minZoom, cam.maxZoom);
    const hw = (viewW / 2) / cam.zoom, hh = (viewH / 2) / cam.zoom;
    cam.x = hw * 2 >= WORLD_W ? WORLD_W / 2 : clamp(cam.x, hw, WORLD_W - hw);
    cam.y = hh * 2 >= WORLD_H ? WORLD_H / 2 : clamp(cam.y, hh, WORLD_H - hh);
  }
  function focusOnWorld(wx, wy, zoom) {
    cam.vx = 0; cam.vy = 0;
    cam.targetX = wx; cam.targetY = wy;
    cam.targetZoom = clamp(zoom || cam.zoom || 0.72, computeMinZoom(), cam.maxZoom);
    ensureLoop();
  }
  function centerOnCastle(smooth) {
    const z = clamp(viewW < 420 ? 0.70 : 0.78, computeMinZoom(), 1.25);
    const tx = CASTLE_POS.x, ty = CASTLE_POS.y;
    if (smooth) {
      cam.vx = 0; cam.vy = 0; cam.targetX = tx; cam.targetY = ty; cam.targetZoom = z; ensureLoop();
    } else {
      cam.targetX = null; cam.targetY = null; cam.targetZoom = null;
      cam.zoom = z; cam.x = tx; cam.y = ty; clampCamera();
    }
  }
  function zoomBy(factorOrDir) {
    let mult = Number(factorOrDir);
    if (mult === 1) {
      mult = cam.zoom < 0.16 ? 1.75 : (cam.zoom < 0.45 ? 1.48 : 1.26);
    } else if (mult === -1) {
      mult = cam.zoom > 0.45 ? 0.76 : (cam.zoom > 0.16 ? 0.65 : 0.56);
    } else if (!Number.isFinite(mult) || mult <= 0) {
      mult = 1.2;
    }
    cam.targetX = cam.x; cam.targetY = cam.y;
    cam.targetZoom = clamp(cam.zoom * mult, computeMinZoom(), cam.maxZoom);
    ensureLoop();
  }
  function screenToWorld(clientX, clientY) {
    const r = canvasEl.getBoundingClientRect();
    return { x: (clientX - r.left - viewW / 2) / cam.zoom + cam.x, y: (clientY - r.top - viewH / 2) / cam.zoom + cam.y };
  }
  function hitTestWorld(wx, wy) {
    const now = Date.now();
    const lod = getZoomLod();
    if (lod === 'far') return null;
    const z = Math.max(0.16, cam.zoom || 0.50);
    const uScale = getWorldEntityScale(z) / z;
    const minTapWorld = lod === 'mid' ? (24 / z) : 28;
    const cv = getCaravanInfo(now);
    if (cv && Math.hypot(wx - cv.x, wy - (cv.y - 4 * uScale)) <= Math.max(minTapWorld, 25 * uScale)) {
      return { kind: 'caravan' };
    }
    if (state && state.invasion && state.invasion.status === 'marching') {
      const im = getInvasionMotion(state.invasion, now);
      if (im && Math.hypot(wx - im.x, wy - (im.y - 6)) <= Math.max(34, 30 * uScale)) {
        return { kind: 'invasion' };
      }
    }
    if (state && Array.isArray(state.marches)) {
      const mHitR = Math.max(36, Math.round(44 * uScale));
      for (let i = state.marches.length - 1; i >= 0; i--) {
        const m = state.marches[i];
        const info = getMarchMotion(m, now);
        if ((info.phase === 'outbound' || info.phase === 'returning') && Math.hypot(wx - info.x, wy - (info.y - 10 * uScale)) <= mHitR) {
          return { kind: 'march', march: m };
        }
      }
    }
    let candidates = SPOTS;
    if (WD && WD.provider) {
      const tg = WD.worldToGrid(wx, wy);
      const vis = WD.provider.queryViewport({ minGx: tg.gx - 2, maxGx: tg.gx + 2, minGy: tg.gy - 2, maxGy: tg.gy + 2 });
      candidates = vis.spawns.concat(vis.castles);
    }
    for (let i = candidates.length - 1; i >= 0; i--) {
      const s = candidates[i];
      const baseCssR = s.kind === 'bot' ? 41 : (s.isBoss ? 38 : (s.isBeast ? 28 : 31));
      const hitR = Math.max(minTapWorld, Math.round(baseCssR * uScale));
      if (Math.hypot(wx - s.x, wy - (s.y - 6 * uScale)) <= hitR) return { kind: 'spot', spot: s };
    }
    if (Math.hypot(wx - CASTLE_POS.x, wy - (CASTLE_POS.y - 8 * uScale)) <= Math.max(42, Math.max(minTapWorld, Math.round(45 * uScale)))) return { kind: 'castle' };
    return null;
  }

  // =========================================================
  // ARTE ILUSTRADA DE FUNDO & PROCESSAMENTO OFFSCREEN DE SPRITES
  // =========================================================
  function reportSpriteError(src) {
    if (spritesStatus.errors.indexOf(src) === -1) spritesStatus.errors.push(src);
    if (typeof console !== 'undefined' && typeof console.warn === 'function') {
      console.warn('[TDS-World] Falha ao carregar sprite:', src);
    }
  }

  function loadMapBackground() {
    if (mapBgStarted || typeof Image !== 'function') return;
    mapBgStarted = true;
    let idx = 0;
    const tryNext = () => {
      if (idx >= MAP_BG_CANDIDATES.length) return;
      const candidate = MAP_BG_CANDIDATES[idx++];
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        if ((img.naturalWidth || img.width || 0) > 0) {
          mapBgImg = img;
          mapBgReady = true;
          mapBgSrc = candidate;
          if (isWorldTabActive()) renderCanvas();
        } else {
          tryNext();
        }
      };
      img.onerror = () => { tryNext(); };
      img.src = candidate;
    };
    tryNext();
  }

  function loadWorldSprites() {
    if (worldSpritesStarted || typeof Image !== 'function') return;
    worldSpritesStarted = true;
    const keys = Object.keys(WORLD_SPRITE_FILES);
    spritesStatus.world.total = keys.length;
    keys.forEach((key) => {
      const src = key.indexOf('castle_skin_') === 0 ? WORLD_SPRITE_FILES[key] : WORLD_SPRITE_BASE + WORLD_SPRITE_FILES[key];
      const rec = { img: null, ready: false, failed: false, src };
      worldSprites[key] = rec;
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        if ((img.naturalWidth || img.width || 0) > 0) {
          rec.img = img;
          rec.ready = true;
          spritesStatus.world.ready = keys.filter((k) => !!(worldSprites[k] && worldSprites[k].ready)).length;
          if (isWorldTabActive()) renderCanvas();
        } else {
          rec.failed = true;
          if (spritesStatus.world.failed.indexOf(src) === -1) spritesStatus.world.failed.push(src);
          reportSpriteError(src);
        }
      };
      img.onerror = () => {
        rec.failed = true;
        if (spritesStatus.world.failed.indexOf(src) === -1) spritesStatus.world.failed.push(src);
        reportSpriteError(src);
      };
      img.src = src;
    });
  }

  function isNearWhiteSolid(d, off) {
    const a = d[off + 3];
    if (a < 185) return false;
    const r = d[off], g = d[off + 1], b = d[off + 2];
    const mn = Math.min(r, g, b), mx = Math.max(r, g, b);
    return r >= 220 && g >= 220 && b >= 220 && (mx - mn) <= 30;
  }

  // Remove fundo branco sólido APENAS a partir das bordas externas (flood-fill BFS) preservando brancos internos
  function removeBorderWhiteIfOpaque(imgData, w, h) {
    const d = imgData.data;
    const samples = [
      0, (w - 1) * 4, ((h - 1) * w) * 4, ((h - 1) * w + (w - 1)) * 4,
      (Math.floor(w * 0.5)) * 4, ((h - 1) * w + Math.floor(w * 0.5)) * 4,
      (Math.floor(h * 0.5) * w) * 4, (Math.floor(h * 0.5) * w + (w - 1)) * 4
    ];
    let solidWhiteEdges = 0;
    for (let i = 0; i < samples.length; i++) {
      if (isNearWhiteSolid(d, samples[i])) solidWhiteEdges++;
    }
    if (solidWhiteEdges < 6) return false;

    const total = w * h;
    const visited = new Uint8Array(total);
    const queue = new Int32Array(total);
    let qh = 0, qt = 0;
    const tryPush = (px, py) => {
      if (px < 0 || py < 0 || px >= w || py >= h) return;
      const idx = py * w + px;
      if (visited[idx]) return;
      const off = idx * 4;
      if (d[off + 3] <= 12) { visited[idx] = 1; queue[qt++] = idx; return; }
      const r = d[off], g = d[off + 1], b = d[off + 2];
      const mn = Math.min(r, g, b), mx = Math.max(r, g, b);
      if (r >= 216 && g >= 216 && b >= 216 && (mx - mn) <= 34) {
        visited[idx] = 1;
        d[off + 3] = 0;
        queue[qt++] = idx;
      }
    };
    for (let x = 0; x < w; x++) { tryPush(x, 0); tryPush(x, h - 1); }
    for (let y = 1; y < h - 1; y++) { tryPush(0, y); tryPush(w - 1, y); }
    while (qh < qt) {
      const idx = queue[qh++];
      const py = (idx / w) | 0;
      const px = idx - py * w;
      tryPush(px - 1, py);
      tryPush(px + 1, py);
      tryPush(px, py - 1);
      tryPush(px, py + 1);
    }
    return true;
  }

  function findCleanSheetGutter(imgData, w, h) {
    const d = imgData.data;
    const xStart = Math.floor(w * 0.40), xEnd = Math.floor(w * 0.60);
    const yStart = Math.floor(h * 0.40), yEnd = Math.floor(h * 0.60);
    const pickGutterCenter = (start, end, axisSize, countAt) => {
      const samples = [];
      let minHits = Infinity;
      for (let pos = start; pos <= end; pos += 2) {
        const hits = countAt(pos);
        if (hits < minHits) { minHits = hits; samples.length = 0; }
        if (hits === minHits) samples.push(pos);
      }
      // Se o vão tiver vários pixels igualmente limpos, usa o centro do trecho contínuo,
      // não sua primeira borda (que cortava um lado do sprite adjacente).
      let bestCenter = Math.floor(axisSize * 0.5), bestRun = -1, bestDistance = Infinity;
      for (let i = 0; i < samples.length;) {
        let j = i;
        while (j + 1 < samples.length && samples[j + 1] - samples[j] <= 2) j++;
        const run = j - i + 1;
        const center = (samples[i] + samples[j]) * 0.5;
        const distance = Math.abs(center - axisSize * 0.5);
        if (run > bestRun || (run === bestRun && distance < bestDistance)) {
          bestRun = run; bestDistance = distance; bestCenter = Math.round(center);
        }
        i = j + 1;
      }
      return bestCenter;
    };
    const bestX = pickGutterCenter(xStart, xEnd, w, (x) => {
      let hits = 0;
      for (let y = 0; y < h; y += 2) {
        const off = (y * w + x) * 4;
        if (d[off + 3] > 16 && !isNearWhiteSolid(d, off)) hits++;
      }
      return hits;
    });
    const bestY = pickGutterCenter(yStart, yEnd, h, (y) => {
      let hits = 0;
      for (let x = 0; x < w; x += 2) {
        const off = (y * w + x) * 4;
        if (d[off + 3] > 16 && !isNearWhiteSolid(d, off)) hits++;
      }
      return hits;
    });
    return { gx: bestX, gy: bestY };
  }

  function makeOffscreenCanvas(w, h) {
    if (typeof document === 'undefined' || !document.createElement) return null;
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(w));
    cv.height = Math.max(1, Math.round(h));
    return cv;
  }

  function bakeTrimmedCanvas(srcCanvas, sx, sy, sw, sh, maxDim) {
    const stage = makeOffscreenCanvas(sw, sh);
    if (!stage) return null;
    const sctx = stage.getContext('2d');
    if (!sctx || typeof sctx.getImageData !== 'function') return null;
    sctx.drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
    let imgData;
    try { imgData = sctx.getImageData(0, 0, sw, sh); } catch (_) { return stage; }
    if (!imgData || !imgData.data) return stage;
    removeBorderWhiteIfOpaque(imgData, sw, sh);

    // Encontra bounding box útil (removendo margem vazia e ruído alfa <= 12)
    const d = imgData.data;
    let minX = sw, minY = sh, maxX = -1, maxY = -1;
    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        const off = (y * sw + x) * 4;
        if (d[off + 3] <= 12) { d[off + 3] = 0; continue; }
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
    if (typeof sctx.putImageData === 'function') {
      try { sctx.putImageData(imgData, 0, 0); } catch (_) {}
    }
    if (maxX < minX || maxY < minY) return stage;
    const pad = 3;
    const bx = Math.max(0, minX - pad), by = Math.max(0, minY - pad);
    const bw = Math.min(sw - bx, maxX - minX + 1 + pad * 2);
    const bh = Math.min(sh - by, maxY - minY + 1 + pad * 2);
    const scale = Math.min(1, (maxDim || 180) / Math.max(bw, bh));
    const out = makeOffscreenCanvas(Math.max(1, Math.round(bw * scale)), Math.max(1, Math.round(bh * scale)));
    if (!out) return null;
    const octx = out.getContext('2d');
    if (octx) octx.drawImage(stage, bx, by, bw, bh, 0, 0, out.width, out.height);
    return out;
  }

  function bakeHeroPortrait(heroCanvas, heroId) {
    if (!heroCanvas) return null;
    const cfg = HERO_PORTRAIT_CROPS[heroId] || { cx: 0.5, cy: 0.24, size: 0.36 };
    const w = heroCanvas.width, h = heroCanvas.height;
    const side = Math.max(16, Math.round(Math.min(w, h) * cfg.size));
    const x0 = clamp(Math.round(w * cfg.cx - side * 0.5), 0, Math.max(0, w - side));
    const y0 = clamp(Math.round(h * cfg.cy - side * 0.5), 0, Math.max(0, h - side));
    const out = makeOffscreenCanvas(64, 64);
    if (!out) return null;
    const octx = out.getContext('2d');
    if (octx) octx.drawImage(heroCanvas, x0, y0, side, side, 0, 0, 64, 64);
    return out;
  }

  function loadMarchSheets() {
    if (marchSheetsStarted || typeof Image !== 'function') return;
    marchSheetsStarted = true;

    const loadSingleSheet = (sheetKey, onReady) => {
      const src = WORLD_SPRITE_BASE + MARCH_SHEET_FILES[sheetKey];
      const st = spritesStatus.sheets[sheetKey];
      st.src = src;
      st.state = 'loading';
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        const iw = img.naturalWidth || img.width || 0;
        const ih = img.naturalHeight || img.height || 0;
        if (iw <= 0 || ih <= 0) {
          st.state = 'error';
          st.ok = false;
          reportSpriteError(src);
          return;
        }
        try {
          onReady(img, iw, ih);
          st.state = 'ready';
          st.ok = true;
          if (isWorldTabActive()) renderCanvas();
        } catch (err) {
          st.state = 'error';
          st.ok = false;
          reportSpriteError(src);
        }
      };
      img.onerror = () => {
        st.state = 'error';
        st.ok = false;
        reportSpriteError(src);
      };
      img.src = src;
    };

    // 1) Carruagem real estilo Faraó (sprite único virado para a direita)
    loadSingleSheet('chariot', (img, iw, ih) => {
      const workScale = Math.min(1, 512 / Math.max(iw, ih));
      const sw = Math.max(1, Math.round(iw * workScale));
      const sh = Math.max(1, Math.round(ih * workScale));
      const base = makeOffscreenCanvas(sw, sh);
      if (base) {
        const bctx = base.getContext('2d');
        if (bctx) bctx.drawImage(img, 0, 0, sw, sh);
        marchSprites.chariot = bakeTrimmedCanvas(base, 0, 0, sw, sh, 220) || img;
      } else {
        marchSprites.chariot = img;
      }
      spritesStatus.ready.chariot = !!marchSprites.chariot;
    });

    // 1b) Caravana Dourada (caravana_dourada.png; fallback vetorial se o PNG falhar)
    loadSingleSheet('caravan', (img, iw, ih) => {
      const workScale = Math.min(1, 512 / Math.max(iw, ih));
      const sw = Math.max(1, Math.round(iw * workScale));
      const sh = Math.max(1, Math.round(ih * workScale));
      const base = makeOffscreenCanvas(sw, sh);
      if (base) {
        const bctx = base.getContext('2d');
        if (bctx) bctx.drawImage(img, 0, 0, sw, sh);
        marchSprites.caravan = bakeTrimmedCanvas(base, 0, 0, sw, sh, 240) || img;
      } else {
        marchSprites.caravan = img;
      }
      spritesStatus.ready.caravan = !!marchSprites.caravan;
    });

    // 2) Folha 2x2 de Tropas (infantry, archers, cavalry, supply_wagon)
    loadSingleSheet('troops', (img, iw, ih) => {
      const workScale = Math.min(1, 640 / Math.max(iw, ih));
      const sw = Math.max(2, Math.round(iw * workScale));
      const sh = Math.max(2, Math.round(ih * workScale));
      const base = makeOffscreenCanvas(sw, sh);
      if (!base) return;
      const bctx = base.getContext('2d');
      if (!bctx) return;
      bctx.drawImage(img, 0, 0, sw, sh);
      let gx = Math.floor(sw * 0.5), gy = Math.floor(sh * 0.5);
      try {
        const g = findCleanSheetGutter(bctx.getImageData(0, 0, sw, sh), sw, sh);
        gx = g.gx; gy = g.gy;
      } catch (_) {}
      const quads = [
        ['infantry',     0,  0,  gx,      gy],
        ['archers',      gx, 0,  sw - gx, gy],
        ['cavalry',      0,  gy, gx,      sh - gy],
        ['supply_wagon', gx, gy, sw - gx, sh - gy]
      ];
      quads.forEach(([key, qx, qy, qw, qh]) => {
        const cv = bakeTrimmedCanvas(base, qx, qy, qw, qh, 168);
        marchSprites.troops[key] = cv;
        spritesStatus.ready.troops[key] = !!cv;
      });
    });

    // 3) Folha 2x2 de Heróis + retratos PNG de assets/heroes/ (alaric, lyra, kael, bram)
    loadSingleSheet('heroes', (img, iw, ih) => {
      const workScale = Math.min(1, 640 / Math.max(iw, ih));
      const sw = Math.max(2, Math.round(iw * workScale));
      const sh = Math.max(2, Math.round(ih * workScale));
      const base = makeOffscreenCanvas(sw, sh);
      if (!base) return;
      const bctx = base.getContext('2d');
      if (!bctx) return;
      bctx.drawImage(img, 0, 0, sw, sh);
      let gx = Math.floor(sw * 0.5), gy = Math.floor(sh * 0.5);
      try {
        const g = findCleanSheetGutter(bctx.getImageData(0, 0, sw, sh), sw, sh);
        gx = g.gx; gy = g.gy;
      } catch (_) {}
      const quads = [
        ['alaric', 0,  0,  gx,      gy],
        ['lyra',   gx, 0,  sw - gx, gy],
        ['kael',   0,  gy, gx,      sh - gy],
        ['bram',   gx, gy, sw - gx, sh - gy]
      ];
      quads.forEach(([hid, qx, qy, qw, qh]) => {
        const cv = bakeTrimmedCanvas(base, qx, qy, qw, qh, 168);
        marchSprites.heroes[hid] = cv;
        spritesStatus.ready.heroes[hid] = !!cv;
        if (!marchSprites.portraits[hid]) {
          const pcv = bakeHeroPortrait(cv, hid);
          marchSprites.portraits[hid] = pcv;
          spritesStatus.ready.portraits[hid] = !!pcv;
        }
      });
    });

    // Pré-carrega retratos dedicados de assets/heroes/ para medalhões no mapa
    ['alaric', 'lyra', 'kael', 'bram'].forEach((hid) => {
      try {
        const pImg = new Image();
        pImg.decoding = 'async';
        pImg.onload = () => {
          if ((pImg.naturalWidth || pImg.width) > 0) {
            marchSprites.portraits[hid] = pImg; spritesStatus.ready.portraits[hid] = true;
            if (isWorldTabActive()) renderCanvas();
          } else reportSpriteError(pImg.src || ('assets/heroes/' + hid + '.png'));
        };
        pImg.onerror = () => reportSpriteError(pImg.src || ('assets/heroes/' + hid + '.png'));
        pImg.src = 'assets/heroes/' + hid + '.png';
      } catch (_) {}
    });
  }

  function ensureMacroMapCanvas() {
    if (macroMapCanvas) return macroMapCanvas;
    try {
      const size = GRID_SIZE * 2; // 200x200px ultra-leve
      const mc = document.createElement('canvas');
      mc.width = size;
      mc.height = size;
      const mctx = mc.getContext('2d');
      if (mctx && WD) {
        const bmMap = WD.BIOMES || {};
        for (let gy = 0; gy < GRID_SIZE; gy++) {
          for (let gx = 0; gx < GRID_SIZE; gx++) {
            let col;
            if (WD.isBridgeCell(gx, gy)) {
              col = '#b59d78';
            } else if (WD.isRiverTile(gx, gy)) {
              col = '#1e587a';
            } else {
              const bm = bmMap[WD.biomeAt(gx, gy)] || bmMap.plains;
              const alt = ((gx * 37 + gy * 17) & 3) === 0;
              col = alt ? bm.groundB : bm.groundA;
            }
            mctx.fillStyle = col;
            mctx.fillRect(gx * 2, gy * 2, 2, 2);
          }
        }
        // Realça região central (45..55)
        mctx.strokeStyle = 'rgba(249, 115, 22, 0.45)';
        mctx.lineWidth = 1.5;
        mctx.strokeRect(45 * 2, 45 * 2, 11 * 2, 11 * 2);
      }
      macroMapCanvas = mc;
      return mc;
    } catch (_) {
      return null;
    }
  }

  function tileHash01(gx, gy, salt) {
    let h = ((gx * 374761393) ^ (gy * 668265263) ^ ((salt || 0) * 1442695041)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function drawMapBackground(c, minGx, maxGx, minGy, maxGy, lod) {
    const x0 = clamp(minGx | 0, 0, GRID_SIZE - 1);
    const x1 = clamp(maxGx | 0, 0, GRID_SIZE - 1);
    const y0 = clamp(minGy | 0, 0, GRID_SIZE - 1);
    const y1 = clamp(maxGy | 0, 0, GRID_SIZE - 1);

    if (lod === 'far') {
      const mc = ensureMacroMapCanvas();
      if (mc) {
        c.drawImage(mc, 0, 0, WORLD_W, WORLD_H);
      } else {
        c.fillStyle = '#253c24';
        c.fillRect(0, 0, WORLD_W, WORLD_H);
      }
      if (mapBgReady && mapBgImg) {
        c.save();
        c.globalAlpha = 0.22;
        c.drawImage(mapBgImg, 0, 0, WORLD_W, WORLD_H);
        c.restore();
      }
      c.save();
      c.strokeStyle = 'rgba(255,255,255,0.07)';
      c.lineWidth = Math.max(12, 1.2 / Math.max(0.032, cam.zoom));
      for (let g = 20; g < GRID_SIZE; g += 20) {
        c.beginPath(); c.moveTo(g * TILE_PX, 0); c.lineTo(g * TILE_PX, WORLD_H); c.stroke();
        c.beginPath(); c.moveTo(0, g * TILE_PX); c.lineTo(WORLD_W, g * TILE_PX); c.stroke();
      }
      c.restore();
      return;
    }

    const bmMap = (WD && WD.BIOMES) ? WD.BIOMES : {};
    const isClose = lod === 'close';

    // 1. Terreno orgânico sem quinas quadriculadas (base contínua + manchas suaves de bioma)
    const gxStart = Math.max(0, x0 - 1), gxEnd = Math.min(GRID_SIZE - 1, x1 + 1);
    const gyStart = Math.max(0, y0 - 1), gyEnd = Math.min(GRID_SIZE - 1, y1 + 1);
    for (let gy = gyStart; gy <= gyEnd; gy++) {
      const py = gy * TILE_PX;
      for (let gx = gxStart; gx <= gxEnd; gx++) {
        const px = gx * TILE_PX;
        const bmId = WD ? WD.biomeAt(gx, gy) : 'plains';
        const bm = bmMap[bmId] || { groundA: '#3d5a2b', groundB: '#4a6b34', accent: '#84cc16' };
        c.fillStyle = bm.groundA;
        c.fillRect(px, py, TILE_PX + 1, TILE_PX + 1);
      }
    }
    c.save();
    for (let gy = gyStart; gy <= gyEnd; gy++) {
      const py = gy * TILE_PX;
      for (let gx = gxStart; gx <= gxEnd; gx++) {
        const px = gx * TILE_PX;
        const bmId = WD ? WD.biomeAt(gx, gy) : 'plains';
        const bm = bmMap[bmId] || { groundA: '#3d5a2b', groundB: '#4a6b34', accent: '#84cc16' };
        const n1 = tileHash01(gx, gy, 1);
        const n2 = tileHash01(gx, gy, 3);
        c.globalAlpha = 0.28 + n1 * 0.14;
        c.fillStyle = bm.groundB;
        c.beginPath();
        c.arc(px + (0.2 + n1 * 0.6) * TILE_PX, py + (0.2 + n2 * 0.6) * TILE_PX, TILE_PX * 0.78, 0, Math.PI * 2);
        c.fill();
      }
    }
    c.restore();

    // 2. Textura ilustrada sutil de 1798563308190.jpg em blocos de 12x12 tiles (mantém estética medieval coesa)
    if (mapBgReady && mapBgImg) {
      const chunkTiles = 12;
      const chunkPx = chunkTiles * TILE_PX;
      const cMinX = Math.floor(x0 / chunkTiles);
      const cMaxX = Math.floor(x1 / chunkTiles);
      const cMinY = Math.floor(y0 / chunkTiles);
      const cMaxY = Math.floor(y1 / chunkTiles);
      c.save();
      c.globalAlpha = isClose ? 0.22 : 0.14;
      for (let cy = cMinY; cy <= cMaxY; cy++) {
        for (let cx = cMinX; cx <= cMaxX; cx++) {
          const fx = (cx & 1) ? -1 : 1;
          const fy = (cy & 1) ? -1 : 1;
          if (fx === 1 && fy === 1) {
            c.drawImage(mapBgImg, cx * chunkPx, cy * chunkPx, chunkPx, chunkPx);
          } else {
            c.save();
            c.translate(cx * chunkPx + (fx < 0 ? chunkPx : 0), cy * chunkPx + (fy < 0 ? chunkPx : 0));
            c.scale(fx, fy);
            c.drawImage(mapBgImg, 0, 0, chunkPx, chunkPx);
            c.restore();
          }
        }
      }
      c.restore();
    }

    // 3. Estradas arteriais suaves (sem feixes cruzando todos os nós)
    if (isClose || lod === 'mid') {
      const visSpots = WD && WD.provider ? WD.provider.queryViewport({ minGx: x0 - 2, maxGx: x1 + 2, minGy: y0 - 2, maxGy: y1 + 2 }) : { castles: [], spawns: [] };
      const allVis = visSpots.castles.concat(visSpots.spawns);
      c.save();
      c.lineCap = 'round';
      c.lineJoin = 'round';
      c.strokeStyle = 'rgba(138, 108, 66, 0.24)';
      c.lineWidth = isClose ? 12 : 16;
      let roadCount = 0;
      for (let i = 0; i < allVis.length && roadCount < 8; i++) {
        const s = allVis[i];
        if (!s || (s.kind !== 'bot' && s.kind !== 'resource')) continue;
        if (Math.hypot(s.x - CASTLE_POS.x, s.y - CASTLE_POS.y) > TILE_PX * 7) continue;
        const poly = getRoutePoly(s.id);
        if (!poly || poly.pts.length < 2) continue;
        c.beginPath();
        c.moveTo(poly.pts[0].x, poly.pts[0].y);
        for (let k = 1; k < poly.pts.length; k++) c.lineTo(poly.pts[k].x, poly.pts[k].y);
        c.stroke();
        roadCount++;
      }
      c.restore();
    }

    // 3b. Rio contínuo sinuoso + pontes de pedra reais (culling vertical)
    const rMinY = Math.max(-1, y0 - 2);
    const rMaxY = Math.min(GRID_SIZE, y1 + 2);
    let riverInView = false;
    const rPts = [];
    for (let gy = rMinY; gy <= rMaxY; gy++) {
      const gxRiver = WD ? WD.riverXAtGridY(gy) : 45.2;
      if (gxRiver >= x0 - 3 && gxRiver <= x1 + 3) riverInView = true;
      rPts.push({ x: (gxRiver + 0.5) * TILE_PX, y: (gy + 0.5) * TILE_PX });
    }
    if (riverInView && rPts.length >= 2) {
      const traceCurve = () => {
        c.beginPath();
        c.moveTo(rPts[0].x, rPts[0].y);
        for (let i = 1; i < rPts.length - 1; i++) {
          const mx = (rPts[i].x + rPts[i + 1].x) * 0.5;
          const my = (rPts[i].y + rPts[i + 1].y) * 0.5;
          c.quadraticCurveTo(rPts[i].x, rPts[i].y, mx, my);
        }
        c.lineTo(rPts[rPts.length - 1].x, rPts[rPts.length - 1].y);
      };
      c.save();
      c.lineCap = 'round';
      c.lineJoin = 'round';
      c.strokeStyle = 'rgba(176, 146, 98, 0.56)'; c.lineWidth = 74; traceCurve(); c.stroke();
      c.strokeStyle = '#184764'; c.lineWidth = 54; traceCurve(); c.stroke();
      c.strokeStyle = '#25668a'; c.lineWidth = 34; traceCurve(); c.stroke();
      c.restore();

      const bridges = (WD && Array.isArray(WD.BRIDGE_CELLS)) ? WD.BRIDGE_CELLS : [];
      for (let i = 0; i < bridges.length; i++) {
        const b = bridges[i];
        if (b.gx < x0 - 2 || b.gx > x1 + 2 || b.gy < y0 - 2 || b.gy > y1 + 2) continue;
        const bx = ((WD ? WD.riverXAtGridY(b.gy) : b.gx) + 0.5) * TILE_PX;
        const by = (b.gy + 0.5) * TILE_PX;
        c.save();
        c.fillStyle = 'rgba(9, 18, 28, 0.38)';
        rr(c, bx - 64, by - 16, 128, 42, 8); c.fill();
        c.fillStyle = '#6b5e4d';
        c.strokeStyle = '#3d3328';
        c.lineWidth = 2.2;
        rr(c, bx - 62, by - 22, 124, 44, 7); c.fill(); c.stroke();
        c.fillStyle = '#a39176';
        rr(c, bx - 60, by - 15, 120, 30, 5); c.fill();
        c.strokeStyle = 'rgba(61, 51, 40, 0.45)';
        c.lineWidth = 1.4;
        for (let ox = -44; ox <= 44; ox += 22) {
          c.beginPath(); c.moveTo(bx + ox, by - 15); c.lineTo(bx + ox, by + 15); c.stroke();
        }
        c.restore();
      }
    }

    // 4. Micro-detalhes de bioma (Close LOD apenas)
    if (isClose) {
      c.save();
      for (let gy = y0; gy <= y1; gy++) {
        const py = gy * TILE_PX;
        for (let gx = x0; gx <= x1; gx++) {
          if (WD && (WD.isRiverTile(gx, gy) || WD.isBridgeCell(gx, gy))) continue;
          const h1 = tileHash01(gx, gy, 7);
          if (h1 < 0.36) continue;
          const px = gx * TILE_PX;
          const h2 = tileHash01(gx, gy, 19);
          const ox = px + 18 + h2 * (TILE_PX - 36);
          const oy = py + 18 + tileHash01(gx, gy, 31) * (TILE_PX - 36);
          const bmId = WD ? WD.biomeAt(gx, gy) : 'plains';
          if (bmId === 'forest') {
            ell(c, ox + 2, oy + 7, 11, 5, 'rgba(0,0,0,0.22)');
            circ(c, ox, oy, 11, '#1a3a22', '#0d2312', 1.2);
            circ(c, ox - 3, oy - 3, 7, '#2f6039');
          } else if (bmId === 'desert') {
            c.strokeStyle = 'rgba(217, 169, 98, 0.36)';
            c.lineWidth = 2.2;
            c.beginPath();
            c.arc(ox, oy + 6, 15, Math.PI * 1.15, Math.PI * 1.85);
            c.stroke();
            if (h1 > 0.78) circ(c, ox + 8, oy, 4, '#b48a4f', '#6b4d24', 1);
          } else if (bmId === 'swamp') {
            ell(c, ox, oy + 3, 14, 7, 'rgba(20, 82, 80, 0.45)', h2 * 0.6);
            c.strokeStyle = 'rgba(94, 234, 212, 0.25)';
            c.lineWidth = 1;
            c.beginPath(); c.ellipse(ox, oy + 3, 10, 4.5, h2 * 0.6, 0, Math.PI); c.stroke();
          } else if (bmId === 'mountain') {
            polyPath(c, [[ox - 10, oy + 6], [ox - 2, oy - 9], [ox + 10, oy + 6]], '#574a4d', '#231c1e', 1.2);
            if (h1 > 0.84) {
              c.strokeStyle = 'rgba(249, 115, 22, 0.55)';
              c.lineWidth = 1.6;
              c.beginPath(); c.moveTo(ox - 6, oy + 5); c.lineTo(ox + 2, oy - 1); c.lineTo(ox + 8, oy + 7); c.stroke();
            }
          } else {
            c.fillStyle = h2 > 0.5 ? 'rgba(132, 204, 22, 0.35)' : 'rgba(250, 204, 21, 0.28)';
            c.beginPath(); c.arc(ox, oy, 2.2, 0, Math.PI * 2); c.fill();
            c.beginPath(); c.arc(ox + 6, oy + 3, 1.8, 0, Math.PI * 2); c.fill();
          }
        }
      }
      c.restore();
    }

    // 5. Grade tática sutil & fronteira de setor 10x10 & Zona Central (45..55)
    c.save();
    if (isClose) {
      c.strokeStyle = 'rgba(255,255,255,0.045)';
      c.lineWidth = 1;
      c.beginPath();
      for (let gx = x0; gx <= x1 + 1; gx++) {
        c.moveTo(gx * TILE_PX, y0 * TILE_PX);
        c.lineTo(gx * TILE_PX, (y1 + 1) * TILE_PX);
      }
      for (let gy = y0; gy <= y1 + 1; gy++) {
        c.moveTo(x0 * TILE_PX, gy * TILE_PX);
        c.lineTo((x1 + 1) * TILE_PX, gy * TILE_PX);
      }
      c.stroke();
    }
    c.strokeStyle = 'rgba(217, 178, 74, 0.14)';
    c.lineWidth = Math.max(1.5, 1.8 / Math.max(0.16, cam.zoom));
    for (let gx = Math.ceil(x0 / 10) * 10; gx <= x1 + 1; gx += 10) {
      c.beginPath(); c.moveTo(gx * TILE_PX, y0 * TILE_PX); c.lineTo(gx * TILE_PX, (y1 + 1) * TILE_PX); c.stroke();
    }
    for (let gy = Math.ceil(y0 / 10) * 10; gy <= y1 + 1; gy += 10) {
      c.beginPath(); c.moveTo(x0 * TILE_PX, gy * TILE_PX); c.lineTo((x1 + 1) * TILE_PX, gy * TILE_PX); c.stroke();
    }
    if (x1 >= 44 && x0 <= 56 && y1 >= 44 && y0 <= 56) {
      c.strokeStyle = 'rgba(249, 115, 22, 0.42)';
      c.lineWidth = 2.6;
      c.setLineDash([12, 8]);
      c.strokeRect(45 * TILE_PX, 45 * TILE_PX, 11 * TILE_PX, 11 * TILE_PX);
    }
    c.restore();
  }

  function generateDynamicProps() {
    const rand = hashRand(42077);
    const dragon = getSpotById('mob_dragon') || { x: 47 * TILE_PX, y: 50 * TILE_PX };

    clouds = [];
    for (let i = 0; i < 16; i++) {
      clouds.push({
        x: rand() * WORLD_W,
        y: rand() * WORLD_H,
        rx: 170 + rand() * 140,
        ry: 65 + rand() * 48,
        speed: 14 + rand() * 12,
        alpha: 0.08 + rand() * 0.05
      });
    }

    flock = [
      { x: CASTLE_POS.x - 420, y: CASTLE_POS.y - 240, vx: 66, wing: 0.2, phase: 0.0, s: 1.0 },
      { x: CASTLE_POS.x - 458, y: CASTLE_POS.y - 264, vx: 66, wing: 1.4, phase: 1.2, s: 0.86 },
      { x: CASTLE_POS.x - 472, y: CASTLE_POS.y - 218, vx: 66, wing: 2.6, phase: 2.5, s: 0.92 }
    ];

    glints = [];
    for (let i = 0; i < 64; i++) {
      const gy = (i / 64) * (GRID_SIZE - 1);
      const rx = WD ? WD.riverXAtGridY(gy) : 45.2;
      glints.push({
        x: (rx + 0.5 + (rand() - 0.5) * 0.7) * TILE_PX,
        y: (gy + rand()) * TILE_PX,
        phase: rand() * 6.28,
        spd: 2.1 + rand() * 2.4,
        w: 6 + rand() * 8
      });
    }

    embers = [];
    for (let i = 0; i < 24; i++) {
      const life = 1.4 + rand() * 2.4;
      embers.push({
        x: dragon.x - 85 + rand() * 170,
        y: dragon.y - 60 + rand() * 120,
        vx: (rand() - 0.5) * 14,
        vy: 16 + rand() * 24,
        r: 1.4 + rand() * 2.2,
        life: rand() * life,
        maxLife: life,
        phase: rand() * 6.28
      });
    }
  }

  // =========================================================
  // RENDERIZAÇÃO ANIMADA SOBRE O MUNDO CONTÍNUO (60 FPS)
  // =========================================================
  function drawRiverAnimation(c, minGx, maxGx, minGy, maxGy, lod) {
    if (lod === 'far') return;
    const x0 = clamp((minGx | 0) - 2, 0, GRID_SIZE - 1);
    const x1 = clamp((maxGx | 0) + 2, 0, GRID_SIZE - 1);
    const y0 = clamp((minGy | 0) - 1, 0, GRID_SIZE - 1);
    const y1 = clamp((maxGy | 0) + 1, 0, GRID_SIZE - 1);
    c.save();
    c.lineCap = 'round';
    for (let gy = y0; gy <= y1; gy++) {
      const rx = WD ? WD.riverXAtGridY(gy) : 45.2;
      const gxRound = Math.round(rx);
      if (gxRound < x0 || gxRound > x1) continue;
      if (WD && WD.isBridgeCell(gxRound, gy)) {
        const bx = (gxRound + 0.5) * TILE_PX;
        const by = (gy + 0.5) * TILE_PX;
        c.strokeStyle = 'rgba(224,242,254,' + (0.28 + Math.sin(simTime * 3.5 + gy) * 0.1).toFixed(2) + ')';
        c.lineWidth = 2.4;
        c.beginPath(); c.moveTo(bx - 24, by + 24); c.quadraticCurveTo(bx, by + 33, bx + 24, by + 24); c.stroke();
        continue;
      }
      const cx = (rx + 0.5) * TILE_PX;
      const wy = gy * TILE_PX + ((simTime * 42 + gy * 29) % (TILE_PX * 0.72));
      c.strokeStyle = (gy % 2 === 0) ? 'rgba(224,242,254,0.26)' : 'rgba(186,230,253,0.17)';
      c.lineWidth = (gy % 2 === 0) ? 2.3 : 1.5;
      c.beginPath();
      c.moveTo(cx + ((gy % 3) - 1) * 12, wy);
      c.lineTo(cx + ((gy % 3) - 1) * 12, wy + 24);
      c.stroke();
    }
    if (lod === 'close') {
      const minX = x0 * TILE_PX, maxX = (x1 + 1) * TILE_PX;
      const minY = y0 * TILE_PX, maxY = (y1 + 1) * TILE_PX;
      for (let i = 0; i < glints.length; i++) {
        const g = glints[i];
        if (g.x < minX || g.x > maxX || g.y < minY || g.y > maxY) continue;
        const a = Math.max(0, Math.sin(simTime * g.spd + g.phase));
        if (a < 0.28) continue;
        c.strokeStyle = 'rgba(240, 249, 255, ' + (a * 0.54).toFixed(2) + ')';
        c.lineWidth = 1.8;
        c.beginPath(); c.moveTo(g.x - g.w * a, g.y); c.lineTo(g.x + g.w * a, g.y); c.stroke();
      }
    }
    c.restore();
  }

  function drawActiveTrails(c, now) {
    for (let i = 0; i < state.marches.length; i++) {
      const m = state.marches[i], info = getMarchMotion(m, now);
      if (info.phase === 'ready' || isGatheringInside(m, info)) continue;
      const poly = info.poly;
      c.save(); c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = 5;
      c.setLineDash([12, 10]); c.lineDashOffset = info.phase === 'returning' ? simTime * 44 : -simTime * 44;
      c.strokeStyle = m.type === 'aid'
        ? 'rgba(56,189,248,0.78)'
        : (m.type === 'raid' || m.type === 'intercept'
          ? (info.phase === 'returning' ? 'rgba(74,222,128,0.74)' : 'rgba(251,191,36,0.82)')
          : (info.phase === 'returning' ? 'rgba(74,222,128,0.74)' : 'rgba(250,204,21,0.74)'));
      const maxDist = m.type === 'intercept' ? clamp(Number(m.interceptFrac) || 0.45, 0.15, 0.85) * poly.total : poly.total;
      c.beginPath();
      if (info.phase === 'returning') {
        const currentDist = clamp((1 - info.progress / 100) * maxDist, 0, maxDist);
        const current = samplePolyline(poly, currentDist);
        c.moveTo(current.x, current.y);
        for (let j = poly.cum.length - 2; j >= 0; j--) {
          if (poly.cum[j] < currentDist - 0.01) c.lineTo(poly.pts[j].x, poly.pts[j].y);
        }
      } else {
        c.moveTo(poly.pts[0].x, poly.pts[0].y);
        let acc = 0;
        for (let j = 1; j < poly.pts.length; j++) {
          const seg = Math.hypot(poly.pts[j].x - poly.pts[j - 1].x, poly.pts[j].y - poly.pts[j - 1].y);
          if (acc + seg >= maxDist) {
            const p = samplePolyline(poly, maxDist);
            c.lineTo(p.x, p.y);
            break;
          }
          c.lineTo(poly.pts[j].x, poly.pts[j].y);
          acc += seg;
        }
      }
      c.stroke(); c.restore();
    }
    // Linha vermelha pulsante conectando o invasor ao Castelo do jogador
    if (state.invasion) {
      const im = getInvasionMotion(state.invasion, now);
      if (im && im.poly && im.phase !== 'defending') {
        const pulse = 0.52 + Math.sin(simTime * 7.5) * 0.28;
        c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
        c.strokeStyle = 'rgba(239,68,68,' + (pulse * 0.42).toFixed(2) + ')';
        c.lineWidth = 10;
        c.beginPath(); c.moveTo(im.poly.pts[0].x, im.poly.pts[0].y);
        for (let j = 1; j < im.poly.pts.length; j++) c.lineTo(im.poly.pts[j].x, im.poly.pts[j].y);
        c.stroke();
        c.setLineDash([14, 10]); c.lineDashOffset = -simTime * 54;
        c.strokeStyle = 'rgba(254,202,202,' + pulse.toFixed(2) + ')';
        c.lineWidth = 3.8;
        c.stroke();
        c.restore();
      }
    }
  }

  function getWorldSprite(key) {
    const rec = worldSprites[key];
    return (rec && rec.ready && rec.img) ? rec.img : null;
  }

  function getEquippedCastleSkinId() {
    try {
      const save = JSON.parse(localStorage.getItem('trono_de_sangue_v2') || '{}');
      const id = String(save.equippedCastle || 'fortaleza-real').replace(/_/g, '-');
      return ['fortaleza-real', 'bastilha-glacial', 'santuario-elfico', 'cidadela-solar', 'bastiao-obsidiana', 'palacio-celestial'].includes(id) ? id : 'fortaleza-real';
    } catch (_) {
      return 'fortaleza-real';
    }
  }

  function getEquippedMarchSkinId() {
    try {
      const save = JSON.parse(localStorage.getItem('trono_de_sangue_v2') || '{}');
      const id = String(save.equippedMarch || 'marcha-real').replace(/_/g, '-');
      return ['marcha-glacial','marcha-brasas'].includes(id) ? id : 'marcha-real';
    } catch (_) { return 'marcha-real'; }
  }
  function getMarchSkinSpriteKey(id) {
    return id === 'marcha-brasas' ? 'castle_skin_marcha_brasas' : id === 'marcha-glacial' ? 'castle_skin_bastilha_glacial' : 'castle_skin_fortaleza_real';
  }
  function getEquippedMarchSpeedMult() {
    const id=getEquippedMarchSkinId();
    return id === 'marcha-brasas' ? 1.07 : id === 'marcha-glacial' ? 1.05 : 1.02;
  }

  // O save usa slugs com hífen; WORLD_SPRITE_FILES usa underscores nos IDs.
  // Esta conversão única mantém drawCastle e os diagnósticos alinhados ao catálogo.
  function getCastleSkinSpriteKey(skinId) {
    return 'castle_skin_' + String(skinId || 'fortaleza-real').replace(/-/g, '_');
  }

  // Atualiza o mapa no mesmo frame após equipar na cidade; storage cobre outras WebViews/abas.
  window.addEventListener('tds-castle-skin-changed', () => {
    if (isWorldTabActive()) renderCanvas();
  });
  window.addEventListener('tds-march-changed', () => {
    if (isWorldTabActive()) renderCanvas();
  });
  window.addEventListener('storage', (event) => {
    if (event && event.key === 'trono_de_sangue_v2' && isWorldTabActive()) renderCanvas();
  });

  function drawSpriteFitted(c, img, cx, cy, targetW, opts) {
    if (!img || img.complete === false || !((img.naturalWidth || img.width || 0) > 0) || !((img.naturalHeight || img.height || 0) > 0)) return null;
    const iw = img.naturalWidth || img.width || targetW;
    const ih = img.naturalHeight || img.height || targetW;
    const o = opts || {};
    let dw = targetW;
    let dh = targetW * (ih / Math.max(1, iw));
    if (o.targetH > 0) {
      dh = o.targetH;
      dw = dh * (iw / Math.max(1, ih));
    }
    const sx = o.scaleX !== undefined ? o.scaleX : 1;
    const sy = o.scaleY !== undefined ? o.scaleY : 1;
    const rot = o.rot || 0;
    const skewX = o.skewX || 0;
    const hitF = o.hitF || 0;
    const dy = o.anchorBottom ? -dh : -dh * 0.5;

    c.save();
    c.translate(cx, cy);
    if (rot) c.rotate(rot);
    if (skewX) c.transform(1, 0, skewX, 1, 0, 0);
    if (sx !== 1 || sy !== 1) c.scale(sx, sy);
    c.drawImage(img, -dw * 0.5, dy, dw, dh);
    if (hitF > 0.02) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha *= Math.min(0.68, hitF * 0.68);
      c.drawImage(img, -dw * 0.5, dy, dw, dh);
      c.restore();
    }
    c.restore();
    return { w: dw, h: dh };
  }

  function drawCircularSprite(c, img, x, y, r) {
    if (!img || !(img.naturalWidth || img.width) || !(img.naturalHeight || img.height)) return false;
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    const side = Math.min(iw, ih);
    c.save(); c.beginPath(); c.arc(x, y, r * 0.88, 0, Math.PI * 2); c.clip();
    c.drawImage(img, (iw - side) * 0.5, (ih - side) * 0.5, side, side, x - r * 0.88, y - r * 0.88, r * 1.76, r * 1.76);
    c.restore(); return true;
  }

  function spritePhase(seed) {
    const s = String(seed == null ? '' : seed); let h = 2166136261;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    return ((h >>> 0) % 6283) / 1000;
  }

  function drawActivePulseRing(c, x, y, rx, ry, col) {
    const p = 0.45 + Math.sin(simTime * 5.2) * 0.25;
    c.save();
    c.globalAlpha = p;
    c.strokeStyle = col || '#fde047';
    c.lineWidth = 2.6;
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    c.stroke();
    c.restore();
  }

  function drawBotCastle(c, bot, march, info, now, lod) {
    const x = bot.x, y = bot.y, lv = getSpotLevel(bot);
    const isAlly = bot.relation === 'ally';
    const rt = march && combatRuntime[march.id];
    const lungeX = rt && march.type === 'raid' ? -rt.lungeE * 10 : 0;
    const hitF = spotFlash[bot.id] || 0;
    const cdLeft = getBotCooldownLeft(bot.id, now);
    const onCd = !march && cdLeft > 0;
    const wallMain = isAlly ? '#cbd5e1' : '#334155';
    const wallDark = isAlly ? '#64748b' : '#1e293b';
    const roofLit = isAlly ? '#2563eb' : (bot.bannerCol || '#b91c1c');
    const roofDark = isAlly ? '#1e3a8a' : '#3b0764';
    const sp = getWorldSprite(isAlly ? 'bot_ally' : 'bot_rival');
    const activeLod = lod || getZoomLod();
    const z = Math.max(0.16, cam.zoom || 0.50);
    const border = isAlly ? '#60a5fa' : (bot.trimCol || '#f43f5e');
    const bg = isAlly ? 'rgba(10,24,52,0.94)' : 'rgba(38,10,28,0.94)';
    const txt = isAlly ? '#e0f2fe' : '#fce7f3';

    if (activeLod === 'mid') {
      const r = 12 / z;
      c.save();
      if (onCd && !isAlly) c.globalAlpha = 0.65;
      glow(c, x, y, r * 1.9, isAlly ? 'rgba(56,189,248,0.28)' : 'rgba(244,63,94,0.28)', 'rgba(0,0,0,0)');
      if (march && info && info.phase !== 'ready') {
        drawActivePulseRing(c, x, y, r * 1.45, r * 0.72, isAlly ? '#60a5fa' : '#fb7185');
      }
      c.fillStyle = bg;
      c.strokeStyle = border;
      c.lineWidth = Math.max(1.5, 2 / z);
      c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); c.stroke();
      if (!drawCircularSprite(c, sp, x, y, r)) {
        c.font = Math.round(13.5 / z) + 'px "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
        c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText(isAlly ? '🛡️' : '🏴', x, y + 0.5 / z);
      } else {
        c.strokeStyle = border; c.lineWidth = Math.max(1.2, 1.8 / z);
        c.beginPath(); c.arc(x, y, r * (1.02 + Math.sin(simTime * 3.2 + spritePhase(bot.id)) * 0.018), 0, Math.PI * 2); c.stroke();
      }
      c.restore();
      queueOrDrawLabel(c, x, y + 16 / z, '[' + bot.tag + '] Nv.' + lv, border, bg, txt, true);
      return;
    }

    const uScale = getWorldEntityScale(z) / z;
    const targetH = isAlly ? 74 : 76;
    const drawH = targetH * uScale;

    c.save();
    if (onCd && !isAlly) c.globalAlpha = 0.64;
    if (march && info && info.phase !== 'ready') {
      drawActivePulseRing(c, x, y + 10 * uScale, 32 * uScale, 14 * uScale, isAlly ? '#60a5fa' : '#fb7185');
    }
    castShadow(c, x + 3 * uScale, y + 12 * uScale, (sp ? 33 : 30) * uScale, (sp ? 13 : 12) * uScale, 0.36);
    const botPulse = 0.14 + (Math.sin(simTime * 2.7 + spritePhase(bot.id)) + 1) * 0.055;
    if (isAlly) glow(c, x, y + 2 * uScale, 38 * uScale, 'rgba(56,189,248,' + botPulse.toFixed(2) + ')', 'rgba(56,189,248,0)');
    else glow(c, x, y + 2 * uScale, 38 * uScale, 'rgba(190,24,93,' + botPulse.toFixed(2) + ')', 'rgba(190,24,93,0)');

    if (sp) {
      drawSpriteFitted(c, sp, x + lungeX, y + 19 * uScale, drawH, { targetH: drawH, anchorBottom: true, hitF });
      if (!isAlly && !onCd) {
        const bp = 0.28 + Math.sin(simTime * 8.5 + x * 0.05) * 0.12;
        glow(c, x + lungeX - 20 * uScale, y - 8 * uScale, 10 * uScale, 'rgba(251,146,60,' + bp.toFixed(2) + ')', 'rgba(251,146,60,0)');
        glow(c, x + lungeX + 20 * uScale, y - 7 * uScale, 10 * uScale, 'rgba(251,146,60,' + bp.toFixed(2) + ')', 'rgba(251,146,60,0)');
      }
    } else {
      // Fallback vetorial caso PNG falhe
      c.fillStyle = hitF > 0 ? '#fef08a' : wallDark; c.strokeStyle = '#090d16'; c.lineWidth = 2.2;
      rr(c, x - 40, y - 16, 80, 34, 5); c.fill(); c.stroke();
      c.fillStyle = hitF > 0 ? '#fff7ed' : wallMain;
      rr(c, x - 40, y - 28, 80, 19, 5); c.fill(); c.stroke();
      c.fillStyle = '#0f172a'; rr(c, x - 11, y - 4, 22, 20, 6); c.fill();
      glow(c, x, y + 6, 16, isAlly ? 'rgba(250,204,21,0.36)' : 'rgba(244,63,94,0.32)', 'rgba(0,0,0,0)');
      [x - 38, x + 38].forEach((tx, idx) => {
        circ(c, tx, y - 20, 11.5, wallMain, '#090d16', 1.8);
        polyPath(c, [[tx - 11, y - 22], [tx, y - 40], [tx, y - 18]], roofLit, '#090d16', 1.2);
        polyPath(c, [[tx, y - 40], [tx + 11, y - 22], [tx, y - 18]], roofDark, '#090d16', 1.2);
        drawBanner(c, tx, y - 40, 11, 13, bot.bannerCol, bot.trimCol, idx * 1.9 + 0.5);
      });
      c.fillStyle = hitF > 0 ? '#fef08a' : wallMain;
      c.fillRect(x - 16, y - 40, 17, 30); c.strokeRect(x - 16, y - 40, 17, 30);
      c.fillStyle = hitF > 0 ? '#fde68a' : wallDark;
      c.fillRect(x + 1, y - 40, 15, 30); c.strokeRect(x + 1, y - 40, 15, 30);
      polyPath(c, [[x - 21, y - 40], [x, y - 64], [x, y - 37]], roofLit, '#090d16', 1.6);
      polyPath(c, [[x, y - 64], [x + 21, y - 40], [x, y - 37]], roofDark, '#090d16', 1.6);
      drawBanner(c, x, y - 64, 19, 21, bot.bannerCol, bot.trimCol, 0.7);
    }
    c.restore();

    if (march && info && info.phase === 'acting' && march.type === 'raid' && rt) {
      drawBar(c, x, y - (sp ? 59 : 36) * uScale, 42 * uScale, Math.max(7, 4.5 * uScale), rt.enemyHp, '#ef4444', rt.enemyTrail);
    }

    const lblY = y + (sp ? 25 : 19) * uScale;
    const invPill = clamp(0.76 / Math.max(0.4, cam.zoom), 0.88, 1.24);
    const statusGap = Math.ceil(23 * invPill);
    if (onCd) {
      queueOrDrawLabel(c, x, lblY, (isAlly ? '🤝 ' : '🛡️ ') + formatDuration(cdLeft / 1000), '#94a3b8', 'rgba(15,23,42,0.88)', '#cbd5e1', true);
    } else {
      queueOrDrawLabel(c, x, lblY, '[' + bot.tag + '] ' + bot.short + ' Nv.' + lv, border, bg, txt, true);
      if (march && info) {
        const ph = info.phase === 'outbound' ? 'Indo' : (info.phase === 'acting' ? (march.type === 'aid' ? 'Reforço' : 'Cerco') : 'Voltando');
        queueOrDrawLabel(c, x, lblY - statusGap, ph + ' ' + formatDuration(info.remSec), '#fde047', bg, '#fef08a', true);
      }
    }
  }

  function drawBotPatrol(c, bot, now) {
    const bs = state && state.botState && state.botState[bot.id];
    if (!bs || !bs.patrol) return;
    const info = getBotPatrolMotion(bot, bs.patrol, now);
    if (!info) return;
    if (Math.hypot(info.x - bot.x, info.y - bot.y) < 56) return;
    const bob = info.phase === 'acting' ? Math.sin(simTime * 6) * 2 : Math.abs(Math.sin(info.dist * 0.22)) * -2.6;
    c.save(); c.translate(info.x, info.y);
    ell(c, 1, 7, 13, 4.5, 'rgba(0,0,0,0.34)');
    c.save(); c.scale(info.dir < 0 ? -1 : 1, 1);
    [-6, 6].forEach((ox, idx) => {
      const oy = idx === 0 ? -1 : 1;
      const b = oy + (idx === 0 ? bob : -bob * 0.6);
      c.fillStyle = bot.bannerCol; c.strokeStyle = '#0f172a'; c.lineWidth = 1.1;
      c.fillRect(ox - 3, b - 7, 6, 8); c.strokeRect(ox - 3, b - 7, 6, 8);
      circ(c, ox, b - 10, 3.2, '#e2e8f0', '#0f172a', 0.9);
      if (idx === 0) drawBanner(c, ox - 2, b - 11, 9, 12, bot.bannerCol, bot.trimCol, idx + 0.5);
    });
    c.restore();
    if (info.phase === 'acting') glow(c, 0, -4, 15, bot.relation === 'ally' ? 'rgba(96,165,250,0.45)' : 'rgba(244,63,94,0.45)', 'rgba(0,0,0,0)');
    c.restore();
  }

  function drawInvader(c, now) {
    const inv = state && state.invasion;
    if (!inv) return;
    const im = getInvasionMotion(inv, now);
    if (!im) return;
    const pulse = 0.45 + Math.sin(simTime * 8) * 0.25;
    c.save(); c.translate(im.x, im.y);
    glow(c, 0, 4, 34, 'rgba(239,68,68,' + (pulse * 0.55).toFixed(2) + ')', 'rgba(239,68,68,0)');
    castShadow(c, 2, 10, 22, 8, 0.45);
    c.save(); c.scale(im.dir < 0 ? -1 : 1, 1);
    const bob = Math.abs(Math.sin(simTime * 11)) * -3;
    if (inv.isBeast) {
      const fur = inv.archetype === 'beast_scorpion' ? '#b45309' : (inv.archetype === 'beast_lion' ? '#dc2626' : '#475569');
      ell(c, 0, bob, 16, 9, fur, -0.05);
      c.strokeStyle = '#0f172a'; c.lineWidth = 1.6; c.stroke();
      circ(c, 11, bob - 5, 7, inv.archetype === 'beast_lion' ? '#991b1b' : fur, '#0f172a', 1.4);
      circ(c, 14, bob - 6, 2.2, '#facc15');
    } else {
      [-9, 2, 11].forEach((ox, idx) => {
        const b = bob * (idx % 2 === 0 ? 1 : 0.7);
        c.fillStyle = '#7f1d1d'; c.strokeStyle = '#090d16'; c.lineWidth = 1.1;
        c.fillRect(ox - 4, b - 10, 8, 11); c.strokeRect(ox - 4, b - 10, 8, 11);
        circ(c, ox, b - 14, 4.2, '#cbd5e1', '#090d16', 1);
        if (idx === 0) drawBanner(c, ox - 2, b - 16, 12, 16, '#dc2626', '#fde047', 1.3);
      });
    }
    c.restore();

    if (im.phase === 'fighting') {
      const m = inv.interceptMarchId ? state.marches.find((x) => x.id === inv.interceptMarchId) : null;
      const rt = m && combatRuntime[m.id];
      if (rt) drawBar(c, 0, -34, 52, 7, rt.enemyHp, '#ef4444', rt.enemyTrail);
    } else if (im.phase === 'defending') {
      const hpRatio = clamp((inv.fightEndsAt - now) / INVASION_FIGHT_MS, 0, 1);
      drawBar(c, 0, -36, 56, 7.5, hpRatio, '#ef4444');
    }
    queueOrDrawLabel(c, im.x, im.y + 26, '⚠️ ' + (im.phase === 'marching' ? formatDuration(im.remSec) : (im.phase === 'fighting' ? 'Combate!' : 'Portão!')), '#ef4444', 'rgba(69,10,10,0.94)', '#fecaca', true, true);
    c.restore();
  }

  let labelQueue = null;
  let medallionQueue = null;

  function queueOrDrawLabel(c, x, y, text, border, bg, textColor, small, noClamp, opts) {
    if (labelQueue) {
      labelQueue.push({ kind: 'pill', x, y, text, border, bg, textColor, small, noClamp, opts });
      return;
    }
    drawLabelPill(c, x, y, text, border, bg, textColor, small, noClamp, opts);
  }

  function queueOrDrawBar(c, x, y, w, h, ratio, fill, trailRatio) {
    if (labelQueue) {
      labelQueue.push({ kind: 'bar', x, y, w, h, ratio, fill, trailRatio });
      return;
    }
    drawBar(c, x, y, w, h, ratio, fill, trailRatio);
  }

  function drawLabelPill(c, x, y, text, border, bg, textColor, small, noClamp, opts) {
    c.save();
    const rawZoom = cam.zoom || 0.50;
    const isFar = rawZoom < 0.25;
    const z = isFar ? Math.max(0.032, rawZoom) : Math.max(0.16, rawZoom);
    const inv = isFar
      ? clamp(0.88 / z, 1.0, 28)
      : (rawZoom < 0.48
          ? clamp(0.84 / Math.max(0.16, rawZoom), 0.95, 4.6)
          : clamp(0.76 / Math.max(0.4, rawZoom), 0.88, 1.24));
    c.font = '700 ' + (small ? 11.5 : 12.5) + 'px "Inter", system-ui, sans-serif';
    const avImg = opts && opts.avatarImg;
    const hasAv = !!(avImg && avImg.complete && avImg.naturalWidth > 0);
    const avBox = small ? 16 : 18;
    const avPad = hasAv ? (avBox + 5) : 0;
    const pw = Math.ceil(c.measureText(text).width) + 16 + avPad;
    const ph = small ? 21 : 23;
    let drawX = x;
    let drawY = y;
    if (!noClamp) {
      const halfWorldW = (pw * inv) * 0.5;
      const halfWorldH = (ph * inv) * 0.5;
      const padWX = Math.max(14, 12 / z);
      const padWY = Math.max(14, 12 / z);
      drawX = clamp(drawX, halfWorldW + padWX, WORLD_W - halfWorldW - padWX);
      drawY = clamp(drawY, halfWorldH + padWY, WORLD_H - halfWorldH - padWY);
      // Mantém rótulos visíveis inteiros com folga das bordas, do HUD superior e dos controles fixos (+/-/casa/espadas/lupa)
      const visHalfW = (viewW * 0.5) / z;
      const visHalfH = (viewH * 0.5) / z;
      const visLeft = cam.x - visHalfW;
      const visRight = cam.x + visHalfW;
      const visTop = cam.y - visHalfH;
      const visBottom = cam.y + visHalfH;
      if (visRight - visLeft > pw * inv + 24 && x >= visLeft - halfWorldW * 0.65 && x <= visRight + halfWorldW * 0.65 && y >= visTop - 16 / z && y <= visBottom + 16 / z) {
        const rightCtrlPad = (y <= visTop + 254 / z || y >= visBottom - 62 / z) ? (48 / z) : (10 / z);
        const minX = visLeft + halfWorldW + 10 / z;
        const maxX = Math.max(minX, visRight - halfWorldW - rightCtrlPad);
        drawX = clamp(drawX, minX, maxX);
        const topHudPad = (stageEl && stageEl.classList && stageEl.classList.contains('ts-we-inv-on') ? 76 : 44) / z;
        if (y >= visTop - 8 / z && y < visTop + topHudPad + halfWorldH) {
          drawY = clamp(drawY, visTop + topHudPad + halfWorldH, visBottom - halfWorldH - 12 / z);
        }
      }
    }
    c.translate(drawX, drawY);
    c.scale(inv, inv);
    c.fillStyle = bg || 'rgba(10,15,28,0.94)';
    c.strokeStyle = border || '#d9b24a';
    c.lineWidth = 1.8;
    rr(c, -pw / 2, -ph / 2, pw, ph, ph / 2);
    c.fill();
    c.stroke();
    if (hasAv) {
      const ax = -pw / 2 + 4;
      const ay = -avBox / 2;
      c.save();
      rr(c, ax, ay, avBox, avBox, 5);
      c.clip();
      const iw = avImg.naturalWidth || avBox;
      const ih = avImg.naturalHeight || avBox;
      const side = Math.min(iw, ih);
      c.drawImage(avImg, (iw - side) * 0.5, (ih - side) * 0.5, side, side, ax, ay, avBox, avBox);
      c.restore();
      c.save();
      c.strokeStyle = '#facc15';
      c.lineWidth = 1.25;
      rr(c, ax, ay, avBox, avBox, 5);
      c.stroke();
      c.restore();
    }
    c.fillStyle = textColor || '#fef3c7';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.shadowColor = 'rgba(0,0,0,0.72)';
    c.shadowBlur = 2;
    c.fillText(text, avPad * 0.5, 0.5);
    c.restore();
  }

  function drawBar(c, x, y, w, h, ratio, fill, trailRatio) {
    const r = clamp(ratio, 0, 1);
    c.save(); c.fillStyle = 'rgba(8,12,22,0.92)'; c.strokeStyle = 'rgba(255,255,255,0.28)'; c.lineWidth = 1.4;
    rr(c, x - w / 2, y, w, h, h / 2); c.fill(); c.stroke();
    if (trailRatio !== undefined && trailRatio > r) {
      c.fillStyle = 'rgba(255,255,255,0.75)';
      rr(c, x - w / 2 + 1, y + 1, Math.max(0, (w - 2) * clamp(trailRatio, 0, 1)), h - 2, (h - 2) / 2); c.fill();
    }
    if (r > 0.005) {
      c.fillStyle = fill;
      rr(c, x - w / 2 + 1, y + 1, Math.max(2, (w - 2) * r), h - 2, (h - 2) / 2); c.fill();
    }
    c.restore();
  }

  function drawBanner(c, x, y, w, h, mainCol, trimCol, phase) {
    const wave = Math.sin(simTime * 5.4 + phase) * 3.5;
    c.strokeStyle = '#fde047'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - h); c.stroke();
    c.fillStyle = mainCol; c.beginPath();
    c.moveTo(x, y - h + 1);
    c.quadraticCurveTo(x + w * 0.5, y - h + 4 + wave, x + w, y - h + 6);
    c.lineTo(x + w * 0.78, y - h + 12 + wave * 0.4);
    c.lineTo(x + w, y - h + 18);
    c.quadraticCurveTo(x + w * 0.5, y - h + 16 + wave, x, y - h + 17);
    c.closePath(); c.fill();
    c.strokeStyle = trimCol; c.lineWidth = 1.1; c.stroke();
  }

  function drawCastleFx(c, x, y, scale, skinId) {
    if (document.visibilityState === 'hidden') return;
    const palette = {'fortaleza-real':'#f6d77a','bastilha-glacial':'#9cecff','santuario-elfico':'#a9efb0','cidadela-solar':'#ffd18a','bastiao-obsidiana':'#c6a4ff','palacio-celestial':'#d5e5ff'};
    const color = palette[skinId] || palette['fortaleza-real'];
    const phase = spritePhase('castle-fx-' + skinId);
    const pulse = 0.5 + Math.sin(simTime * 2.1 + phase) * 0.18;
    c.save(); c.globalAlpha = 0.20 + pulse * 0.22; c.strokeStyle = color; c.lineWidth = Math.max(1,1.5*scale);
    c.beginPath(); c.ellipse(x,y+11*scale,34*scale,(8+pulse*3)*scale,0,0,Math.PI*2); c.stroke();
    for(let i=0;i<4;i++){const t=(simTime*0.22+phase+i*0.25)%1;const px=x+Math.cos(t*Math.PI*2+i)*(24+i*2)*scale;const py=y-(8+t*30)*scale;c.globalAlpha=(1-t)*0.62;circ(c,px,py,(1+(1-t))*scale,color);}
    c.restore();
  }

  function drawCastle(c, lod) {
    const x = CASTLE_POS.x, y = CASTLE_POS.y, pending = totalPendingLoot();
    const equippedSkinId = getEquippedCastleSkinId();
    const skinSpriteKey = getCastleSkinSpriteKey(equippedSkinId);
    const skinSpriteRec = worldSprites[skinSpriteKey];
    // Não mostrar o telhado padrão enquanto a skin equipada ainda está a carregar.
    const sp = skinSpriteRec ? (skinSpriteRec.ready ? skinSpriteRec.img : (skinSpriteRec.failed ? getWorldSprite('castle_player') : null)) : getWorldSprite('castle_player');
    lastCastleSkinDraw = { equippedSkinId, spriteKey: sp ? (skinSpriteRec && sp === skinSpriteRec.img ? skinSpriteKey : 'castle_player') : null, spriteSrc: sp ? sp.currentSrc || sp.src : null, spriteReady: !!(skinSpriteRec && skinSpriteRec.ready) };
    const activeLod = lod || getZoomLod();
    const idn = WD ? WD.getPlayerIdentity() : { name: 'Cavaleiro', label: 'Cavaleiro', fortLv: 1, power: 0, avatarSrc: 'assets/heroes/alaric.png' };
    refreshPlayerAvatarImg(idn.avatarSrc);
    const avImg = (playerAvImg && playerAvImg.complete && playerAvImg.naturalWidth > 0) ? playerAvImg : null;
    const z = Math.max(0.16, cam.zoom || 0.50);
    const castleTitle = (avImg ? '' : '🏰 ') + idn.label + ' • Nv.' + idn.fortLv;
    const castlePow = Number(idn.power) > 0 ? Number(idn.power) : ((window.TDS_GAME && typeof window.TDS_GAME.getKingdomPower === 'function') ? Number(window.TDS_GAME.getKingdomPower()) || 0 : 0);
    const castleCloseTitle = castlePow > 0 ? (castleTitle + ' • ⚡' + formatNum(castlePow)) : castleTitle;

    if (activeLod === 'mid') {
      const r = 13.5 / z;
      c.save();
      glow(c, x, y, r * 2.1, pending > 0 ? 'rgba(74,222,128,0.34)' : 'rgba(250,204,21,0.30)', 'rgba(0,0,0,0)');
      c.fillStyle = 'rgba(12,28,22,0.95)';
      c.strokeStyle = '#facc15';
      c.lineWidth = Math.max(1.8, 2.4 / z);
      c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); c.stroke();
      if (!drawCircularSprite(c, sp, x, y, r)) {
        c.font = Math.round(15 / z) + 'px "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
        c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('🏰', x, y + 0.5 / z);
      } else {
        c.strokeStyle = pending > 0 ? '#4ade80' : '#fde047';
        c.globalAlpha = 0.58 + Math.sin(simTime * 4.2) * 0.18;
        c.lineWidth = Math.max(1.2, 1.7 / z); c.beginPath(); c.arc(x, y, r * 1.045, 0, Math.PI * 2); c.stroke();
      }
      c.restore();
      queueOrDrawLabel(c, x, y + 17 / z, castleTitle, '#facc15', 'rgba(12,18,32,0.95)', '#fef3c7', true, false, { avatarImg: avImg });
      if (pending > 0) {
        queueOrDrawLabel(c, x, y - 16 / z, '🎁 +' + formatNum(pending), '#86efac', 'rgba(20,83,45,0.92)', '#dcfce7', true);
      }
      return;
    }

    const uScale = getWorldEntityScale(z) / z;
    const drawH = 82 * uScale;
    c.save();
    if (explorePulse > 0) {
      c.strokeStyle = 'rgba(250,204,21,' + (explorePulse * 0.78).toFixed(2) + ')';
      c.lineWidth = 5; c.beginPath(); c.arc(x, y - 6 * uScale, 39 * uScale + (1 - explorePulse) * 260, 0, Math.PI * 2); c.stroke();
    }
    c.save(); const baseShadow = c.createRadialGradient(x,y+26*uScale,2*uScale,x,y+26*uScale,49*uScale); baseShadow.addColorStop(0,'rgba(0,0,0,0.42)'); baseShadow.addColorStop(0.72,'rgba(0,0,0,0.20)'); baseShadow.addColorStop(1,'rgba(0,0,0,0)'); c.fillStyle=baseShadow; c.beginPath(); c.ellipse(x,y+26*uScale,49*uScale,17*uScale,0,0,Math.PI*2); c.fill(); c.restore(); drawCastleFx(c,x,y,uScale,equippedSkinId);
    const castlePhase = spritePhase('player-castle');
    const castlePulse = 0.5 + Math.sin(simTime * 2.8 + castlePhase) * 0.18;
    glow(c, x, y + 2 * uScale, 48 * uScale, pending > 0 ? 'rgba(74,222,128,' + (castlePulse * 0.52).toFixed(2) + ')' : 'rgba(250,204,21,' + (castlePulse * 0.38).toFixed(2) + ')', 'rgba(0,0,0,0)');
    c.save(); c.strokeStyle = pending > 0 ? 'rgba(74,222,128,0.72)' : 'rgba(250,204,21,0.62)';
    c.lineWidth = 1.8 * uScale; c.setLineDash([9 * uScale, 7 * uScale]); c.lineDashOffset = -simTime * 12;
    c.beginPath(); c.ellipse(x, y + 13 * uScale, 36 * uScale, 12 * uScale, 0, 0, Math.PI * 2); c.stroke(); c.restore();

    if (sp) {
      drawSpriteFitted(c, sp, x, y + 24 * uScale, drawH, { targetH: drawH, anchorBottom: true });
      const tg = 0.45 + Math.sin(simTime * 8.5 + castlePhase) * 0.14;
      glow(c, x + 11 * uScale, y - 4 * uScale, 11 * uScale, 'rgba(251,191,36,' + tg.toFixed(2) + ')', 'rgba(251,146,60,0)');
      glow(c, x - 17 * uScale, y - 18 * uScale, 8 * uScale, 'rgba(251,146,60,' + (tg * 0.8).toFixed(2) + ')', 'rgba(251,146,60,0)');
      for (let ember = 0; ember < 3; ember++) {
        const ep = (simTime * (0.42 + ember * 0.07) + castlePhase + ember * 0.31) % 1;
        const ex = x + (ember % 2 ? 11 : -17) * uScale + Math.sin(ep * 6 + ember) * 2.5 * uScale;
        const ey = y - (8 + ep * 22) * uScale;
        c.save(); c.globalAlpha = (1 - ep) * 0.68; circ(c, ex, ey, (1.2 + (1 - ep)) * uScale, '#fb923c'); c.restore();
      }
    } else {
      // Fallback vetorial caso PNG falhe
      c.fillStyle = '#475569'; c.strokeStyle = '#0f172a'; c.lineWidth = 2.5;
      rr(c, x - 58, y - 22, 116, 46, 6); c.fill(); c.stroke();
      c.fillStyle = '#94a3b8'; rr(c, x - 58, y - 38, 116, 26, 6); c.fill(); c.stroke();
      c.fillStyle = '#334155'; c.fillRect(x - 46, y - 26, 92, 32);
      for (let mx = x - 44; mx <= x + 36; mx += 16) {
        c.fillStyle = '#cbd5e1'; c.fillRect(mx, y + 12, 9, 8); c.strokeRect(mx, y + 12, 9, 8);
      }
      c.fillStyle = '#1e293b'; rr(c, x - 16, y - 48, 32, 26, 9); c.fill();
      c.fillStyle = '#78350f'; rr(c, x - 11, y - 44, 22, 20, 6); c.fill();
      glow(c, x, y - 32, 30, 'rgba(251,191,36,' + (0.34 + Math.sin(simTime * 8) * 0.08).toFixed(2) + ')', 'rgba(251,146,60,0)');
      [[x - 56, y - 36], [x + 56, y - 36], [x - 56, y + 18], [x + 56, y + 18]].forEach((t) => {
        ell(c, t[0] + 10, t[1] + 9, 16, 8, 'rgba(0,0,0,0.34)');
        circ(c, t[0], t[1], 15, '#94a3b8', '#0f172a', 2);
        polyPath(c, [[t[0] - 14, t[1] - 2], [t[0], t[1] - 25], [t[0], t[1] + 2]], '#2563eb', '#0f172a', 1.4);
        polyPath(c, [[t[0], t[1] - 25], [t[0] + 14, t[1] - 2], [t[0], t[1] + 2]], '#1e3a8a', '#0f172a', 1.4);
        circ(c, t[0], t[1] - 26, 2.6, '#fde047');
      });
      drawBanner(c, x - 56, y - 61, 14, 16, '#b91c1c', '#fde047', 1.1);
      drawBanner(c, x + 56, y - 61, 14, 16, '#b91c1c', '#fde047', 2.8);
      ell(c, x + 16, y - 6, 30, 14, 'rgba(0,0,0,0.32)');
      c.fillStyle = '#e2e8f0'; c.strokeStyle = '#1e293b'; c.lineWidth = 2.4;
      c.fillRect(x - 25, y - 50, 26, 44); c.strokeRect(x - 25, y - 50, 26, 44);
      c.fillStyle = '#94a3b8';
      c.fillRect(x + 1, y - 50, 24, 44); c.strokeRect(x + 1, y - 50, 24, 44);
      [-12, 10].forEach((ox) => { c.fillStyle = '#facc15'; rr(c, x + ox - 3, y - 36, 6, 10, 3); c.fill(); });
      polyPath(c, [[x - 32, y - 50], [x, y - 88], [x, y - 46]], '#2563eb', '#0f172a', 1.8);
      polyPath(c, [[x, y - 88], [x + 32, y - 50], [x, y - 46]], '#172554', '#0f172a', 1.8);
      drawBanner(c, x, y - 88, 26, 26, '#dc2626', '#fde047', 0);
      const tg = 0.6 + Math.sin(simTime * 9.5) * 0.16;
      [x - 20, x + 20].forEach((tx) => glow(c, tx, y - 34, 15, 'rgba(251,191,36,' + tg.toFixed(2) + ')', 'rgba(251,146,60,0)'));
    }
    c.restore();

    if (hudEl && lastHudPending !== pending) syncHud(true);
    const drInfo = getTrioDragon();
    if (drInfo && drInfo.fliesOnMap) {
      drawOrbitingDragon(c, x, y, uScale, drInfo);
    }
    queueOrDrawLabel(c, x, y + (sp ? 29 : 25) * uScale, castleCloseTitle, '#facc15', 'rgba(12,18,32,0.95)', '#fef3c7', false, false, { avatarImg: avImg });
    if (pending > 0) {
      queueOrDrawLabel(c, x, getCastleTowerTopY() - 16 / z, '🎁 +' + formatNum(pending), '#86efac', 'rgba(20,83,45,0.92)', '#dcfce7', true);
    }
  }

  function drawOrbitingDragon(c, cx, cy, uScale, drInfo) {
    const stage = safeInt(drInfo.stageIndex, 1, 1, 3);
    const ang = simTime * (stage === 1 ? 1.15 : (stage === 2 ? 0.95 : 0.78));
    const rx = (34 + stage * 5) * uScale;
    const ry = (11 + stage * 2) * uScale;
    const dx = cx + Math.cos(ang) * rx;
    const dy = cy - (60 + stage * 4) * uScale + Math.sin(ang) * ry + Math.sin(simTime * 5.4) * 2.5 * uScale;
    const dir = -Math.sin(ang) >= 0 ? 1 : -1;
    const flap = Math.sin(simTime * 11.5) * 0.65;
    const sc = (0.72 + stage * 0.16) * uScale;
    const bodyCol = stage === 3 ? '#ea580c' : (stage === 2 ? '#2563eb' : '#16a34a');
    const wingCol = stage === 3 ? '#facc15' : (stage === 2 ? '#60a5fa' : '#4ade80');

    c.save();
    // Sombra sutil projetada no topo da torre
    c.globalAlpha = 0.22;
    ell(c, dx, cy - 36 * uScale, 9 * sc, 3.2 * sc, '#000');
    c.restore();

    c.save();
    if (stage >= 2) {
      glow(c, dx, dy, 16 * sc, stage === 3 ? 'rgba(251,146,60,0.34)' : 'rgba(96,165,250,0.26)', 'rgba(0,0,0,0)');
    }
    c.translate(dx, dy);
    c.scale(dir * sc, sc);
    // Cauda ondulante
    c.strokeStyle = bodyCol; c.lineWidth = 2.6; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-7, 1); c.quadraticCurveTo(-14, Math.sin(simTime * 9) * 4, -19, -2); c.stroke();
    // Asa traseira
    c.fillStyle = wingCol; c.strokeStyle = '#0f172a'; c.lineWidth = 0.9;
    c.beginPath(); c.moveTo(-2, -1); c.lineTo(-9, -11 + flap * 9); c.lineTo(3, -5 + flap * 5); c.closePath(); c.fill(); c.stroke();
    // Corpo e pescoço
    ell(c, 0, 0, 8.5, 4.2, bodyCol);
    c.strokeStyle = '#0f172a'; c.lineWidth = 1.05; c.stroke();
    // Cabeça com chifres dourados
    ell(c, 9, -2.6, 4.5, 3, bodyCol);
    c.stroke();
    c.fillStyle = '#fde047';
    c.beginPath(); c.moveTo(7.5, -5); c.lineTo(5.5, -9.5); c.lineTo(9.5, -5.5); c.closePath(); c.fill();
    circ(c, 10.6, -3.2, 0.95, '#fef08a');
    // Asa frontal
    c.fillStyle = wingCol;
    c.beginPath(); c.moveTo(0, -1); c.lineTo(-5, -13 - flap * 9); c.lineTo(6, -6 - flap * 5); c.closePath(); c.fill(); c.stroke();
    // Fogo sutil para Ancião
    if (stage === 3 && Math.sin(simTime * 7) > 0.3) {
      glow(c, 14, -2, 6, 'rgba(253,224,71,0.85)', 'rgba(239,68,68,0)');
    }
    c.restore();
  }

  function drawResourceSpot(c, spot, march, info, now) {
    const x = spot.x, y = spot.y, lv = getSpotLevel(spot);
    const respawnAt = getSpotRespawnAt(spot.id), onCd = !march && respawnAt > now;
    const resKind = spot.res || (spot.id === 'res_food' ? 'food' : (spot.id === 'res_stone' ? 'stone' : (spot.id === 'res_iron' ? 'iron' : 'wood')));
    const spKey = (spot.spriteKey && WORLD_SPRITE_FILES[spot.spriteKey]) ? spot.spriteKey : ('res_' + resKind);
    const sp = getWorldSprite(spKey);
    const lod = getZoomLod();
    const z = Math.max(0.16, cam.zoom || 0.50);
    const gathering = isGatheringInside(march, info);
    const animTime = simTime + spritePhase(spot.id);
    const rv = !onCd ? getTrioRichVein(spot.id, now) : null;

    if (lod === 'mid') {
      if (onCd && !march) return;
      const r = (rv ? 10.5 : 8.5) / z;
      const bdr = rv ? '#fde047' : '#d9b24a';
      const bg = rv ? 'rgba(56,36,6,0.94)' : 'rgba(10,15,28,0.90)';
      c.save();
      if (rv) glow(c, x, y, r * 1.8, 'rgba(250,204,21,0.38)', 'rgba(250,204,21,0)');
      else if (march && info && info.phase !== 'ready') drawActivePulseRing(c, x, y, r * 1.45, r * 0.72, '#fde047');
      c.fillStyle = bg;
      c.strokeStyle = bdr;
      c.lineWidth = Math.max(1.2, 1.8 / z);
      c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); c.stroke();
      if (!drawCircularSprite(c, sp, x, y, r)) {
        c.font = Math.round(11.5 / z) + 'px "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
        c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(spot.icon || '🌲', x, y + 0.5 / z);
      } else {
        c.strokeStyle = bdr; c.globalAlpha = 0.58 + Math.sin(animTime * 3.5 + spritePhase(spot.id)) * 0.16;
        c.lineWidth = Math.max(1, 1.4 / z); c.beginPath(); c.arc(x, y, r * 1.04, 0, Math.PI * 2); c.stroke();
      }
      c.restore();
      if (rv || march) {
        queueOrDrawLabel(c, x, y + 14 / z, (rv ? '✨×' + rv.mult + ' ' : '') + spot.icon + ' Nv.' + lv, bdr, bg, '#fef3c7', true);
      } else {
        queueOrDrawLabel(c, x, y + 14 / z, spot.icon + ' Nv.' + lv, bdr, bg, '#fef3c7', true);
      }
      return;
    }

    const uScale = getWorldEntityScale(z) / z;
    const targetH = resKind === 'stone' ? 56 : 54;
    const drawH = targetH * uScale;

    c.save(); if (onCd) c.globalAlpha = 0.56;
    if (rv) {
      const vp = 0.52 + Math.sin(animTime * 4.4) * 0.22;
      glow(c, x, y + 2 * uScale, 36 * uScale, 'rgba(250,204,21,' + (vp * 0.42).toFixed(2) + ')', 'rgba(250,204,21,0)');
      c.save();
      c.strokeStyle = 'rgba(253,224,71,' + vp.toFixed(2) + ')';
      c.lineWidth = 1.9;
      c.setLineDash([5, 5]);
      c.lineDashOffset = -animTime * 18;
      c.beginPath();
      c.ellipse(x, y + 10 * uScale, 28 * uScale, 11.5 * uScale, 0, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    }
    if (onCd) {
      const rp = 0.45 + Math.sin(animTime * 3.2) * 0.2;
      c.save();
      c.strokeStyle = (resKind === 'food' || resKind === 'wood') ? ('rgba(74,222,128,' + rp.toFixed(2) + ')') : ('rgba(148,163,184,' + rp.toFixed(2) + ')');
      c.lineWidth = 2;
      c.setLineDash([5, 5]);
      c.lineDashOffset = -animTime * 14;
      c.beginPath();
      c.ellipse(x, y + 10 * uScale, 25 * uScale, 10.5 * uScale, 0, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    } else if (march && info && info.phase !== 'ready') {
      drawActivePulseRing(c, x, y + 10 * uScale, 28 * uScale, 12 * uScale, '#fde047');
    }
    castShadow(c, x + 2.5 * uScale, y + 9 * uScale, (sp ? 28 : 24) * uScale, (sp ? 11 : 10) * uScale, 0.30);

    if (sp) {
      const swayStrength = gathering ? 0.042 : 0.018;
      const baseSway = (resKind === 'wood' || resKind === 'food') ? Math.sin(animTime * (gathering ? 6.2 : 2.1)) * swayStrength : 0;
      drawSpriteFitted(c, sp, x, y + 16 * uScale, drawH, { targetH: drawH, anchorBottom: true, rot: baseSway });
      if (resKind === 'iron' && !onCd) {
        const lg = gathering ? (0.72 + Math.sin(animTime * 11.5) * 0.2) : (0.52 + Math.sin(animTime * 7.2) * 0.16);
        glow(c, x - 11 * uScale, y - 5 * uScale, (gathering ? 16 : 10) * uScale, 'rgba(250,204,21,' + lg.toFixed(2) + ')', 'rgba(250,204,21,0)');
      } else if (resKind === 'food' && !onCd) {
        const wg = gathering ? (0.28 + Math.sin(animTime * 6.5) * 0.08) : (0.14 + Math.sin(animTime * 2.5) * 0.05);
        glow(c, x + 8 * uScale, y + 2 * uScale, (gathering ? 28 : 22) * uScale, 'rgba(250,204,21,' + wg.toFixed(2) + ')', 'rgba(250,204,21,0)');
      }
      // Brisa ociosa: folhagem e espigas continuam vivas mesmo sem marcha.
      if (!gathering && !onCd && (resKind === 'wood' || resKind === 'food')) {
        const breeze = Math.sin(animTime * 1.7) * 2.2 * uScale;
        c.save(); c.globalAlpha = 0.34 + Math.sin(animTime * 2.3) * 0.08;
        c.strokeStyle = resKind === 'wood' ? '#86efac' : '#fde68a'; c.lineWidth = 1.15 * uScale;
        for (let leaf = 0; leaf < 2; leaf++) {
          const lx = x + (leaf ? 12 : -12) * uScale + breeze * (leaf ? -1 : 1);
          const ly = y - (13 + leaf * 5) * uScale + Math.cos(animTime * 1.4 + leaf) * uScale;
          c.beginPath(); c.ellipse(lx, ly, 4.2 * uScale, 1.8 * uScale, breeze * 0.025, 0, Math.PI * 2); c.stroke();
        }
        c.restore();
      }
      if (!onCd && (resKind === 'stone' || resKind === 'iron')) {
        const metalSweep = Math.max(0, Math.sin(animTime * 1.35 + 0.8));
        if (metalSweep > 0.82) {
          c.save(); c.globalAlpha = (metalSweep - 0.82) * 4.5;
          glow(c, x + Math.sin(animTime * 1.1) * 10 * uScale, y - 7 * uScale, 15 * uScale, 'rgba(255,255,255,0.72)', 'rgba(148,163,184,0)');
          c.restore();
        }
      }
      // Efeitos leves de trabalho enquanto as tropas coletam dentro do recurso
      if (gathering) {
        if (resKind === 'stone' || resKind === 'iron') {
          const sparkPulse = (animTime * 3.8) % 1;
          if (sparkPulse < 0.24 || rv) {
            c.save(); c.globalAlpha = rv ? 0.78 : (1 - sparkPulse / 0.24) * 0.65;
            c.strokeStyle = '#fef08a'; c.lineWidth = 1.4 * uScale;
            for (let k = 0; k < 3; k++) {
              const sx = x + (k - 1) * 5 * uScale, sy = y - (7 + (k % 2) * 3) * uScale;
              c.beginPath(); c.moveTo(sx - 2 * uScale, sy); c.lineTo(sx + 2 * uScale, sy - 4 * uScale); c.stroke();
            }
            c.restore();
          }
        }
        if (resKind === 'food') {
          // Pás do moinho girando acelerado + brisa dourada varrendo o trigal
          c.save();
          c.translate(x + 2 * uScale, y - 19 * uScale);
          c.rotate(animTime * 5.8);
          for (let b = 0; b < 4; b++) {
            c.rotate(Math.PI / 2);
            c.strokeStyle = 'rgba(254,243,199,0.85)';
            c.lineWidth = Math.max(1.4, 1.5 * uScale);
            c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -14 * uScale); c.stroke();
            c.fillStyle = 'rgba(253,224,71,0.55)';
            c.fillRect(0.8 * uScale, -13 * uScale, 3.6 * uScale, 8.5 * uScale);
          }
          c.restore();
          c.save();
          c.strokeStyle = 'rgba(254,240,138,0.62)';
          c.lineWidth = Math.max(1.3, 1.4 * uScale);
          c.lineCap = 'round';
          for (let w = 0; w < 2; w++) {
            const ph = (animTime * 1.9 + w * 0.5) % 1;
            const bx = x + (-20 + ph * 34) * uScale;
            const by = y + (4 + w * 7) * uScale;
            c.globalAlpha = Math.sin(ph * Math.PI) * 0.7;
            c.beginPath();
            c.moveTo(bx - 8 * uScale, by);
            c.quadraticCurveTo(bx, by - 4 * uScale, bx + 8 * uScale, by + 1 * uScale);
            c.stroke();
          }
          c.restore();
        } else if (resKind === 'wood') {
          // Balanço sutil de folhagem esmeralda no topo da floresta
          c.save();
          c.strokeStyle = 'rgba(134,239,172,0.55)';
          c.lineWidth = Math.max(1.2, 1.2 * uScale);
          const rustle = Math.sin(animTime * 8.2) * 3.5 * uScale;
          c.beginPath();
          c.arc(x - 10 * uScale + rustle, y - 16 * uScale, 8 * uScale, -1.2, -0.1);
          c.stroke();
          c.beginPath();
          c.arc(x + 11 * uScale - rustle * 0.7, y - 11 * uScale, 7 * uScale, -1.4, -0.2);
          c.stroke();
          c.restore();
        } else if (resKind === 'stone') {
          // Pequenas faíscas rápidas de picareta batendo na pedreira
          const beat = (animTime * 4.4) % 1;
          if (beat < 0.38) {
            const a = 1 - beat / 0.38;
            const px = x + (Math.floor(animTime * 2.2) % 2 === 0 ? -8 : 7) * uScale;
            const py = y - 5 * uScale;
            c.save();
            c.globalAlpha = a * 0.92;
            c.strokeStyle = '#fef08a';
            c.lineWidth = Math.max(1.4, 1.6 * uScale);
            for (let k = 0; k < 4; k++) {
              const ang = k * (Math.PI / 2) + 0.45;
              const r0 = (2 + beat * 4) * uScale;
              const r1 = (6 + beat * 11) * uScale;
              c.beginPath();
              c.moveTo(px + Math.cos(ang) * r0, py + Math.sin(ang) * r0);
              c.lineTo(px + Math.cos(ang) * r1, py + Math.sin(ang) * r1);
              c.stroke();
            }
            c.restore();
          }
        }
      }
    } else if (resKind === 'wood') {
      c.fillStyle = '#92400e'; c.strokeStyle = '#291507'; c.lineWidth = 2;
      c.fillRect(x - 26, y - 18, 18, 26); c.strokeRect(x - 26, y - 18, 18, 26);
      c.fillStyle = '#6c2e0a'; c.fillRect(x - 8, y - 18, 14, 26); c.strokeRect(x - 8, y - 18, 14, 26);
      c.fillStyle = '#475569'; c.fillRect(x - 16, y - 38, 6, 12); c.strokeRect(x - 16, y - 38, 6, 12);
      polyPath(c, [[x - 31, y - 16], [x - 10, y - 36], [x - 10, y - 16]], '#b45309', '#291507', 1.8);
      polyPath(c, [[x - 10, y - 36], [x + 12, y - 16], [x - 10, y - 16]], '#78350f', '#291507', 1.8);
      for (let i = 0; i < 3; i++) {
        c.fillStyle = '#b45309'; c.fillRect(x + 9, y - 11 + i * 7, 26, 7); c.strokeRect(x + 9, y - 11 + i * 7, 26, 7);
        ell(c, x + 35, y - 7.5 + i * 7, 3, 3.5, '#fde68a');
      }
    } else if (resKind === 'food') {
      c.fillStyle = '#ca8a04'; c.strokeStyle = '#713f12'; c.lineWidth = 2;
      rr(c, x - 46, y - 15, 92, 36, 9); c.fill(); c.stroke();
      const windShift = Math.sin(animTime * (gathering ? 6.2 : 2.4)) * (gathering ? 5 : 3);
      c.strokeStyle = '#fde047'; c.lineWidth = 2.4;
      for (let row = 0; row < 4; row++) {
        c.beginPath(); c.moveTo(x - 38 + windShift, y - 7 + row * 8); c.lineTo(x + 38 + windShift, y - 7 + row * 8); c.stroke();
      }
      ell(c, x + 18, y - 4, 16, 8, 'rgba(60,38,10,0.28)');
      polyPath(c, [[x - 13, y - 5], [x - 8, y - 36], [x, y - 36], [x, y - 5]], '#f5f5f4', '#44403c', 1.8);
      polyPath(c, [[x, y - 36], [x + 8, y - 36], [x + 13, y - 5], [x, y - 5]], '#d6d3d1', '#44403c', 1.8);
      circ(c, x, y - 36, 6, '#92400e', '#451a03', 1.5);
      c.save(); c.translate(x, y - 29); c.rotate(animTime * (gathering ? 5.2 : 1.15));
      c.strokeStyle = '#fef3c7'; c.lineWidth = 3;
      for (let k = 0; k < 4; k++) {
        c.rotate(Math.PI / 2); c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -26); c.stroke();
        c.fillStyle = 'rgba(254,243,199,0.88)'; c.fillRect(1, -24, 6.5, 16);
      }
      c.restore();
    } else if (resKind === 'stone') {
      polyPath(c, [[x - 44, y + 12], [x - 28, y - 24], [x + 8, y - 32], [x + 4, y + 12]], '#94a3b8', '#1e293b', 2);
      polyPath(c, [[x + 8, y - 32], [x + 40, y - 10], [x + 44, y + 12], [x + 4, y + 12]], '#475569', '#1e293b', 2);
      c.fillStyle = '#e2e8f0'; c.fillRect(x - 22, y - 4, 18, 12); c.strokeRect(x - 22, y - 4, 18, 12);
      c.fillStyle = '#cbd5e1'; c.fillRect(x + 2, y - 9, 22, 14); c.strokeRect(x + 2, y - 9, 22, 14);
      c.strokeStyle = '#92400e'; c.lineWidth = 3.5;
      c.beginPath(); c.moveTo(x + 25, y + 12); c.lineTo(x + 25, y - 30); c.lineTo(x - 5, y - 40); c.stroke();
      c.strokeStyle = '#e2e8f0'; c.lineWidth = 1.2;
      c.beginPath(); c.moveTo(x - 5, y - 40); c.lineTo(x - 5, y - 16); c.stroke();
    } else if (resKind === 'iron') {
      c.fillStyle = '#64748b'; c.strokeStyle = '#0f172a'; c.lineWidth = 2.2;
      c.beginPath(); c.arc(x, y + 6, 38, Math.PI, 0); c.lineTo(x + 40, y + 16); c.lineTo(x - 40, y + 16); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#090d16'; rr(c, x - 18, y - 18, 36, 32, 10); c.fill();
      c.strokeStyle = '#92400e'; c.lineWidth = 4;
      c.beginPath(); c.moveTo(x - 19, y + 14); c.lineTo(x - 19, y - 19); c.lineTo(x + 19, y - 19); c.lineTo(x + 19, y + 14); c.stroke();
      glow(c, x + 20, y - 12, 18, 'rgba(250,204,21,' + (0.78 + Math.sin(animTime * 7) * 0.16).toFixed(2) + ')', 'rgba(250,204,21,0)');
      c.strokeStyle = '#94a3b8'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(x - 6, y + 12); c.lineTo(x - 12, y + 26); c.moveTo(x + 6, y + 12); c.lineTo(x + 12, y + 26); c.stroke();
      c.fillStyle = '#475569'; c.fillRect(x - 12, y + 13, 14, 9); c.strokeRect(x - 12, y + 13, 14, 9);
    }
    c.restore();

    const lblY = y + (sp ? 22 : 19) * uScale;
    const invPill = clamp(0.76 / Math.max(0.4, cam.zoom), 0.88, 1.24);
    const statusGap = Math.ceil(23 * invPill);
    if (onCd) {
      const cdIco = (resKind === 'food' || resKind === 'wood') ? '🌱' : '⏳';
      queueOrDrawLabel(c, x, lblY, cdIco + ' ' + spot.icon + ' ' + formatDuration((respawnAt - now) / 1000), cdIco === '🌱' ? '#86efac' : '#94a3b8', 'rgba(15,23,42,0.9)', '#e2e8f0', true);
    } else {
      queueOrDrawLabel(c, x, lblY, spot.icon + ' ' + spot.short + ' Nv.' + lv, rv ? '#fde047' : '#d9b24a', rv ? 'rgba(56,36,6,0.94)' : 'rgba(10,15,28,0.92)', rv ? '#fef9c3' : '#fef3c7', true);
      if (rv) {
        queueOrDrawLabel(c, x, lblY - statusGap, '✨ ×' + rv.mult + ' • ' + formatDuration(rv.remSec), '#facc15', 'rgba(69,39,4,0.96)', '#fef08a', true);
      }
      if (march && info) {
        const ph = info.phase === 'outbound' ? 'Indo' : (info.phase === 'acting' ? 'Coleta' : 'Voltando');
        const mGap = rv ? (statusGap * 2) : statusGap;
        queueOrDrawLabel(c, x, lblY - mGap, ph + ' ' + formatDuration(info.remSec), '#fde047', 'rgba(28,22,8,0.95)', '#fef08a', true);
        queueOrDrawBar(c, x, lblY + Math.ceil(14 * invPill), 78, 6, info.progress / 100, info.phase === 'returning' ? '#4ade80' : '#facc15');
      }
    }
  }

  function resolveEnemySpriteKey(spot) {
    if (spot && spot.spriteKey && WORLD_SPRITE_FILES[spot.spriteKey]) return spot.spriteKey;
    if (!spot) return 'camp';
    if (spot.archetype === 'beast_hidra' || spot.archetype === 'beast_hydra') return 'beast_hidra';
    if (spot.isBoss) return 'beast_dragon';
    if (spot.archetype === 'beast_grifo' || spot.archetype === 'beast_griffin') return 'beast_grifo';
    if (spot.archetype === 'beast_aguia' || spot.archetype === 'beast_eagle') return 'beast_aguia';
    if (spot.archetype === 'beast_urso' || spot.archetype === 'beast_bear') return 'beast_urso';
    if (spot.archetype === 'beast_serpente' || spot.archetype === 'beast_serpent') return 'beast_serpente';
    if (spot.archetype === 'beast_javali' || spot.archetype === 'beast_boar') return 'beast_javali';
    if (spot.archetype === 'beast_wolf') return 'beast_wolf';
    if (spot.archetype === 'beast_scorpion') return 'beast_scorpion';
    if (spot.archetype === 'beast_lion') return 'beast_lion';
    return 'camp'; // mob_west, mob_east, raider_camp, raider_horde
  }

  function drawEnemySpot(c, spot, march, info, now) {
    const rt = march && combatRuntime[march.id];
    const lungeX = rt ? -rt.lungeE * 13 : 0;
    const hitF = spotFlash[spot.id] || 0;
    const x = spot.x + lungeX, y = spot.y, lv = getSpotLevel(spot);
    const respawnAt = getSpotRespawnAt(spot.id), onCd = !march && respawnAt > now;
    const spKey = resolveEnemySpriteKey(spot);
    const sp = getWorldSprite(spKey);
    const lod = getZoomLod();
    const z = Math.max(0.16, cam.zoom || 0.50);
    const animTime = simTime + spritePhase(spot.id);

    if (lod === 'mid') {
      const bossSt = getRpgBossState(spot.id);
      const bossOnCd = onCd || (bossSt && bossSt.respawnSec > 0);
      if (bossOnCd && !march) return;
      const r = (spot.isBoss ? 12.5 : (spot.isBeast ? 10 : 10.5)) / z;
      const bdr = spKey === 'beast_hidra' ? '#10b981' : (spot.isBoss ? '#ef4444' : (spot.isBeast ? '#f59e0b' : '#f87171'));
      const bg = spot.isBeast && !spot.isBoss ? 'rgba(42,24,10,0.94)' : 'rgba(38,12,16,0.94)';
      c.save();
      if (march && info && info.phase !== 'ready') {
        drawActivePulseRing(c, spot.x, spot.y, r * 1.45, r * 0.72, bdr);
      }
      if (spot.isBoss) {
        glow(c, spot.x, spot.y, r * 1.9, spKey === 'beast_hidra' ? 'rgba(16,185,129,0.34)' : 'rgba(249,115,22,0.34)', 'rgba(0,0,0,0)');
      }
      c.fillStyle = bg;
      c.strokeStyle = bdr;
      c.lineWidth = Math.max(1.4, 2 / z);
      c.beginPath(); c.arc(spot.x, spot.y, r, 0, Math.PI * 2); c.fill(); c.stroke();
      if (!drawCircularSprite(c, sp, spot.x, spot.y, r)) {
        c.font = Math.round(13 / z) + 'px "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
        c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(spot.icon || '⚔️', spot.x, spot.y + 0.5 / z);
      } else {
        c.strokeStyle = bdr; c.globalAlpha = 0.58 + Math.sin(animTime * 3.2 + spritePhase(spot.id)) * 0.16;
        c.lineWidth = Math.max(1, 1.4 / z); c.beginPath(); c.arc(spot.x, spot.y, r * 1.04, 0, Math.PI * 2); c.stroke();
      }
      c.restore();
      queueOrDrawLabel(c, spot.x, spot.y + 15.5 / z, spot.icon + ' ' + spot.short + ' Nv.' + lv, bdr, bg, spot.isBeast && !spot.isBoss ? '#fef3c7' : '#fee2e2', true);
      return;
    }

    const uScale = getWorldEntityScale(z) / z;
    const targetH = (spKey === 'beast_dragon' ? 72
      : (spKey === 'beast_hidra' ? 70
      : (spKey === 'beast_grifo' ? 56
      : (spKey === 'beast_aguia' ? 52
      : (spKey === 'beast_urso' ? 52
      : (spKey === 'beast_lion' || spot.archetype === 'beast_lion' ? 49
      : (spKey === 'beast_serpente' ? 48
      : (spKey === 'beast_scorpion' || spot.archetype === 'beast_scorpion' ? 46
      : (spKey === 'beast_javali' || spKey === 'beast_wolf' || spot.archetype === 'beast_wolf' ? 44
      : (spot.archetype === 'raider_horde' ? 58 : 56))))))))));
    const drawH = targetH * uScale;

    c.save(); if (onCd) c.globalAlpha = 0.45;
    if (march && info && info.phase !== 'ready') {
      drawActivePulseRing(c, spot.x, spot.y + 10 * uScale, (spot.isBoss ? 34 : 27) * uScale, (spot.isBoss ? 14 : 11) * uScale, spot.isBoss ? '#ef4444' : '#f59e0b');
    }
    const isFlyingBeast = spKey === 'beast_aguia' || spKey === 'beast_grifo' || spKey === 'beast_dragon';
    const flightShadow = isFlyingBeast ? (0.72 + (Math.sin(animTime * 3.1) + 1) * 0.08) : 1;
    castShadow(c, spot.x + 2.5 * uScale, spot.y + 11 * uScale, (spot.isBoss ? 33 : 24) * uScale * flightShadow, (spot.isBoss ? 13 : 10) * uScale * flightShadow, 0.36);

    if (sp) {
      if (spot.isBoss) {
        const lavaPulse = 0.28 + Math.sin(animTime * 3.1) * 0.14;
        if (spKey === 'beast_hidra') {
          glow(c, spot.x, spot.y + 2 * uScale, 56 * uScale, 'rgba(16,185,129,' + lavaPulse.toFixed(2) + ')', 'rgba(6,95,70,0)');
          const bob = onCd ? 0 : Math.sin(animTime * (rt ? 5.2 : 2.7)) * (rt ? 4.5 : 2.8);
          const breath = onCd ? 1 : (1 + Math.sin(animTime * 2.4) * 0.032);
          drawSpriteFitted(c, sp, x, y + 18 * uScale + bob, drawH, { targetH: drawH, anchorBottom: true, scaleX: breath, scaleY: 1 + (breath - 1) * 0.85, skewX: onCd ? 0 : Math.sin(animTime * 2.1) * 0.012, hitF });
        } else {
          glow(c, spot.x, spot.y + 2 * uScale, 58 * uScale, 'rgba(249,115,22,' + lavaPulse.toFixed(2) + ')', 'rgba(239,68,68,0)');
          const bob = onCd ? 0 : Math.sin(animTime * (rt ? 5.6 : 2.9)) * (rt ? 5 : 3.2);
          const breath = onCd ? 1 : (1 + Math.sin(animTime * (rt ? 6.0 : 2.6)) * 0.035);
          const wingBeat = onCd ? 0 : Math.sin(animTime * 5.6);
          drawSpriteFitted(c, sp, x, y + 18 * uScale + bob, drawH, { targetH: drawH, anchorBottom: true, rot: onCd ? 0 : Math.sin(animTime * 1.9) * 0.018, scaleX: breath + Math.abs(wingBeat) * 0.018, scaleY: 1 + (breath - 1) * 0.9 + wingBeat * 0.018, hitF });
          const fireJaw = rt ? rt.fireAnim : 0;
          if (fireJaw > 0.1 && !onCd) glow(c, x - 18 * uScale, y - 16 * uScale + bob, 14 * uScale, 'rgba(254,240,138,' + (fireJaw * 0.9).toFixed(2) + ')', 'rgba(249,115,22,0)');
        }
      } else if (spKey === 'beast_grifo' || spKey === 'beast_aguia') {
        const aura = 0.18 + Math.sin(animTime * 3.4) * 0.08;
        glow(c, spot.x, spot.y + 2 * uScale, 32 * uScale, (spKey === 'beast_grifo' ? 'rgba(250,204,21,' : 'rgba(56,189,248,') + aura.toFixed(2) + ')', 'rgba(0,0,0,0)');
        const hover = onCd ? 0 : (-3.5 * uScale + Math.sin(animTime * (spKey === 'beast_aguia' ? 4.2 : 3.4)) * 3.0 * uScale);
        const wingBeat = onCd ? 0 : Math.sin(animTime * (spKey === 'beast_aguia' ? 7.2 : 5.8));
        const tilt = onCd ? 0 : Math.sin(animTime * 2.5) * 0.028;
        const lift = onCd ? 1 : 1 + wingBeat * 0.025;
        drawSpriteFitted(c, sp, x, y + 15 * uScale + hover, drawH, { targetH: drawH, anchorBottom: true, rot: tilt, scaleX: 1 + Math.abs(wingBeat) * 0.018, scaleY: lift, hitF });
      } else if (spKey === 'beast_serpente') {
        const tilt = onCd ? 0 : Math.sin(animTime * 2.7) * 0.026;
        const breath = onCd ? 1 : (1 + Math.sin(animTime * 3.2) * 0.028);
        const snakeWave = onCd ? 0 : Math.sin(animTime * 2.8) * 0.035;
        drawSpriteFitted(c, sp, x, y + 16 * uScale, drawH, { targetH: drawH, anchorBottom: true, rot: tilt, scaleX: breath, scaleY: breath, skewX: snakeWave, hitF });
      } else if (spKey === 'beast_urso' || spKey === 'beast_javali') {
        const bob = onCd ? 0 : Math.sin(animTime * (spKey === 'beast_javali' ? 3.8 : 2.6)) * 1.8 * uScale;
        const breath = onCd ? 1 : (1 + Math.sin(animTime * 3.1) * 0.028);
        drawSpriteFitted(c, sp, x, y + 16 * uScale + bob, drawH, { targetH: drawH, anchorBottom: true, scaleX: breath, scaleY: 1 / Math.max(0.96, breath * 0.99), hitF });
      } else if (spKey === 'beast_lion' || spot.archetype === 'beast_lion') {
        const aura = 0.22 + Math.sin(animTime * 3.6) * 0.1;
        glow(c, spot.x, spot.y + 4, 34 * uScale, 'rgba(220,38,38,' + aura.toFixed(2) + ')', 'rgba(220,38,38,0)');
        const breath = onCd ? 1 : (1 + Math.sin(animTime * 3.1) * 0.03);
        const bob = onCd ? 0 : Math.sin(animTime * 3.1) * 2;
        drawSpriteFitted(c, sp, x, y + 16 * uScale + bob, drawH, { targetH: drawH, anchorBottom: true, scaleX: breath, scaleY: 1 / Math.max(0.96, breath * 0.99), hitF });
      } else if (spKey === 'beast_scorpion' || spot.archetype === 'beast_scorpion') {
        const tilt = onCd ? 0 : Math.sin(animTime * 2.8) * 0.024;
        const breath = onCd ? 1 : (1 + Math.sin(animTime * 3.4) * 0.025);
        drawSpriteFitted(c, sp, x, y + 16 * uScale, drawH, { targetH: drawH, anchorBottom: true, rot: tilt, scaleX: breath, scaleY: breath, hitF });
      } else if (spKey === 'beast_wolf' || spot.archetype === 'beast_wolf') {
        const bob = onCd ? 0 : Math.sin(animTime * 3.6) * 1.8;
        const breath = onCd ? 1 : (1 + Math.sin(animTime * 3.6) * 0.026);
        drawSpriteFitted(c, sp, x, y + 15 * uScale + bob, drawH, { targetH: drawH, anchorBottom: true, scaleX: breath, scaleY: breath, hitF });
      } else {
        // Acampamentos hostis (Bandidos, Saqueadores, Renegados, Horda)
        drawSpriteFitted(c, sp, x, y + 17 * uScale, drawH, { targetH: drawH, anchorBottom: true, hitF });
        if (!onCd) {
          const flk = 0.42 + Math.sin(animTime * 11.5 + spot.x * 0.03) * 0.16;
          glow(c, x - 2 * uScale, y - 4 * uScale, 15 * uScale, 'rgba(251,146,60,' + flk.toFixed(2) + ')', 'rgba(239,68,68,0)');
          if (spot.id === 'mob_east' || spot.archetype === 'raider_horde') {
            glow(c, x + 14 * uScale, y - 10 * uScale, 10 * uScale, 'rgba(249,115,22,' + (flk * 0.85).toFixed(2) + ')', 'rgba(239,68,68,0)');
          }
          for (let ember = 0; ember < 2; ember++) {
            const ep = (animTime * (0.48 + ember * 0.13) + spritePhase(spot.id) + ember * 0.47) % 1;
            const ex = x + (-3 + ember * 8) * uScale + Math.sin(ep * 5 + ember) * 2 * uScale;
            const ey = y + (10 - ep * 22) * uScale;
            c.save(); c.globalAlpha = (1 - ep) * 0.72; circ(c, ex, ey, (1.1 + (1 - ep) * 0.7) * uScale, '#fb923c'); c.restore();
          }
        }
      }
    } else if (spot.id === 'mob_west') {
      c.strokeStyle = '#5c3a21'; c.lineWidth = 3.2;
      for (let k = -3; k <= 3; k++) { c.beginPath(); c.moveTo(spot.x + k * 12, spot.y - 24); c.lineTo(spot.x + k * 12, spot.y - 11); c.stroke(); }
      polyPath(c, [[x - 38, y + 6], [x - 16, y - 26], [x - 14, y + 6]], hitF > 0 ? '#fff7ed' : '#b91c1c', '#291010', 1.8);
      polyPath(c, [[x - 16, y - 26], [x + 6, y + 6], [x - 14, y + 6]], hitF > 0 ? '#fde68a' : '#7f1d1d', '#291010', 1.8);
      polyPath(c, [[x + 6, y + 10], [x + 25, y - 18], [x + 27, y + 10]], hitF > 0 ? '#fff7ed' : '#c2410c', '#291010', 1.8);
      polyPath(c, [[x + 25, y - 18], [x + 44, y + 10], [x + 27, y + 10]], hitF > 0 ? '#fde68a' : '#7c2d12', '#291010', 1.8);
      if (!onCd) {
        const flk = Math.sin(animTime * 13) * 3;
        glow(c, x + 2, y + 12, 34, 'rgba(251,146,60,0.58)', 'rgba(239,68,68,0)');
        polyPath(c, [[x - 5, y + 16], [x + 2, y + 1 + flk * 0.6], [x + 9, y + 16]], '#f97316');
        circ(c, x + 2, y + 12, 3.6, '#fef08a');
        const bBob = Math.sin(animTime * 4) * 1.6;
        circ(c, x - 24, y + 11 + bBob, 4.2, '#451a03', '#0f172a', 1);
        circ(c, x + 24, y + 12 - bBob, 4.2, '#451a03', '#0f172a', 1);
      }
    } else if (spot.id === 'mob_east') {
      c.fillStyle = hitF > 0 ? '#fca5a5' : '#1e293b'; c.strokeStyle = '#090d16'; c.lineWidth = 2.4;
      rr(c, x - 40, y - 16, 80, 34, 4); c.fill(); c.stroke();
      c.fillStyle = hitF > 0 ? '#fecaca' : '#475569'; rr(c, x - 40, y - 30, 80, 20, 4); c.fill(); c.stroke();
      c.fillStyle = '#0f172a'; rr(c, x - 12, y - 4, 24, 22, 6); c.fill();
      [x - 38, x + 38].forEach((tx) => {
        circ(c, tx, y - 22, 13.5, hitF > 0 ? '#fecaca' : '#475569', '#090d16', 2);
        if (!onCd) glow(c, tx, y - 35, 18, 'rgba(249,115,22,0.88)', 'rgba(249,115,22,0)');
      });
      drawBanner(c, x, y - 28, 21, 24, '#991b1b', '#f87171', 1.6);
    } else if (spot.isBoss) {
      const lavaPulse = 0.28 + Math.sin(animTime * 3.1) * 0.14;
      glow(c, spot.x, spot.y + 4, 118, 'rgba(249,115,22,' + lavaPulse.toFixed(2) + ')', 'rgba(239,68,68,0)');
      if (!onCd) {
        const wingFlap = Math.sin(animTime * (rt ? 10 : 4.2));
        const breath = 1 + Math.sin(animTime * 2.8) * 0.045;
        const bob = Math.sin(animTime * 3.2) * 4;
        const fireJaw = rt ? rt.fireAnim : 0;
        ell(c, x + 12, y + 28, 48 + Math.abs(wingFlap) * 14, 16, 'rgba(0,0,0,0.40)');
        c.save(); c.translate(x, y - 10 + bob); c.scale(breath, breath);
        c.fillStyle = hitF > 0 ? '#fef08a' : '#7f1d1d'; c.strokeStyle = '#1c0707'; c.lineWidth = 2;
        c.beginPath(); c.moveTo(4, -6); c.quadraticCurveTo(38, -58 + wingFlap * 20, 68, -28 + wingFlap * 26); c.quadraticCurveTo(40, -10 + wingFlap * 8, 12, 4); c.closePath(); c.fill(); c.stroke();
        const tw = Math.sin(animTime * 4) * 9;
        c.strokeStyle = hitF > 0 ? '#fef08a' : '#991b1b'; c.lineWidth = 9.5; c.lineCap = 'round';
        c.beginPath(); c.moveTo(14, 12); c.quadraticCurveTo(46, 22 + tw, 64, 8 + tw); c.stroke();
        ell(c, 0, 2, 28, 18, hitF > 0 ? '#fde047' : '#b91c1c', -0.15);
        c.strokeStyle = '#2a0808'; c.lineWidth = 2.4; c.stroke();
        ell(c, -4, 9, 15, 7.5, '#f59e0b', -0.1);
        c.fillStyle = hitF > 0 ? '#fef08a' : '#991b1b';
        c.beginPath(); c.moveTo(-6, -4); c.quadraticCurveTo(-24, -56 - wingFlap * 18, 18, -46 - wingFlap * 20); c.quadraticCurveTo(4, -14 - wingFlap * 6, 4, 2); c.closePath(); c.fill(); c.stroke();
        polyPath(c, [[-16, -4], [-40, -24], [-54, -14], [-44 - fireJaw * 4, -2 + fireJaw * 6], [-20, 7]], hitF > 0 ? '#fef08a' : '#dc2626', '#2a0808', 2.2);
        if (fireJaw > 0.1) glow(c, -48, -6, 18, 'rgba(254,240,138,' + (fireJaw * 0.9).toFixed(2) + ')', 'rgba(249,115,22,0)');
        c.strokeStyle = '#fef3c7'; c.lineWidth = 2.5;
        c.beginPath(); c.moveTo(-36, -22); c.lineTo(-26, -36); c.moveTo(-32, -20); c.lineTo(-18, -32); c.stroke();
        circ(c, -40, -15, 3, '#fde047');
        c.restore();
      }
    } else if (spot.archetype === 'raiders' || spot.archetype === 'raider_horde') {
      const isHorde = spot.archetype === 'raider_horde';
      c.strokeStyle = '#4a2c16'; c.lineWidth = 3.6;
      const spikes = isHorde ? 5 : 4;
      for (let k = -spikes; k <= spikes; k++) {
        const sx = spot.x + k * 10.5;
        c.beginPath(); c.moveTo(sx, spot.y - (isHorde ? 30 : 25)); c.lineTo(sx, spot.y - 12); c.stroke();
      }
      const tw = isHorde ? 30 : 24, th = isHorde ? 34 : 28;
      polyPath(c, [[x - tw, y + 6], [x - 2, y - th], [x, y + 6]], hitF > 0 ? '#fff7ed' : (isHorde ? '#1f2937' : '#991b1b'), '#0f0a0a', 1.8);
      polyPath(c, [[x - 2, y - th], [x + tw, y + 6], [x, y + 6]], hitF > 0 ? '#fde68a' : (isHorde ? '#7f1d1d' : '#450a0a'), '#0f0a0a', 1.8);
      polyPath(c, [[x - 6, y + 6], [x - 2, y - th + 8], [x + 4, y + 6]], isHorde ? '#dc2626' : '#f59e0b');
      polyPath(c, [[x + 12, y + 12], [x + 28, y - 16], [x + 30, y + 12]], hitF > 0 ? '#fff7ed' : '#7c2d12', '#1c0a06', 1.6);
      polyPath(c, [[x + 28, y - 16], [x + 45, y + 12], [x + 30, y + 12]], hitF > 0 ? '#fde68a' : '#431407', '#1c0a06', 1.6);
      if (!onCd) {
        if (isHorde) {
          [x - 24, x + 24].forEach((bx) => {
            c.fillStyle = '#334155'; c.fillRect(bx - 4, y - 16, 8, 8);
            glow(c, bx, y - 20, 18, 'rgba(249,115,22,0.85)', 'rgba(239,68,68,0)');
          });
          drawBanner(c, x - 34, y - 14, 17, 22, '#111827', '#ef4444', 0.8);
          drawBanner(c, x + 2, y - 26, 20, 26, '#dc2626', '#fde047', 2.2);
        } else {
          const flk = Math.sin(animTime * 13) * 2.5;
          glow(c, x + 1, y + 14, 30, 'rgba(251,146,60,0.58)', 'rgba(239,68,68,0)');
          polyPath(c, [[x - 5, y + 17], [x + 1, y + 3 + flk * 0.6], [x + 7, y + 17]], '#f97316');
          circ(c, x + 1, y + 13, 3.2, '#fef08a');
          drawBanner(c, x - 26, y - 16, 16, 20, '#991b1b', '#facc15', 1.4);
        }
      }
    } else if (spot.archetype === 'beast_wolf') {
      polyPath(c, [[spot.x - 36, spot.y + 8], [spot.x - 16, spot.y - 24], [spot.x + 22, spot.y - 22], [spot.x + 38, spot.y + 8]], '#334155', '#0f172a', 2);
      ell(c, spot.x - 4, spot.y - 2, 16, 11, '#090d16');
      if (!onCd) {
        const breath = 1 + Math.sin(animTime * 3.8) * 0.05;
        c.save(); c.translate(x, y + 6); c.scale(breath, breath);
        ell(c, 0, 1, 18, 10, hitF > 0 ? '#fef08a' : '#64748b', -0.06);
        circ(c, -22, -6, 2.2, '#facc15');
        c.restore();
      }
    } else if (spot.archetype === 'beast_scorpion') {
      polyPath(c, [[spot.x - 38, spot.y + 10], [spot.x - 18, spot.y - 16], [spot.x + 28, spot.y - 14], [spot.x + 40, spot.y + 10]], '#854d0e', '#422006', 1.8);
      if (!onCd) {
        ell(c, x, y + 6, 16, 9, hitF > 0 ? '#fef08a' : '#b45309');
        circ(c, -16, 2, 2, '#facc15');
      }
    } else if (spot.archetype === 'beast_lion') {
      polyPath(c, [[spot.x - 42, spot.y + 12], [spot.x - 26, spot.y - 8], [spot.x + 28, spot.y - 10], [spot.x + 42, spot.y + 12]], '#573626', '#29140e', 1.8);
      if (!onCd) {
        ell(c, x, y, 22, 12, hitF > 0 ? '#fef08a' : '#f59e0b');
        circ(c, -14, -4, 14, '#991b1b');
      }
    }
    c.restore();

    if (march && info && info.phase === 'acting' && rt) {
      drawBar(c, spot.x, spot.y - (spot.isBoss ? 58 : (sp ? 42 : 30)) * uScale, (spot.isBoss ? 49 : 38) * uScale, Math.max(7, 4.5 * uScale), rt.enemyHp, '#ef4444', rt.enemyTrail);
    }
    const lblY = spot.y + (spot.isBoss ? 25 : (sp ? 22 : 20)) * uScale;
    const bossSt = getRpgBossState(spot.id);
    const bossOnCd = onCd || (bossSt && bossSt.respawnSec > 0);
    const pillBorder = spot.isBoss ? '#ef4444' : (spot.isBeast ? '#f59e0b' : '#f87171');
    const pillBg = spot.isBeast && !spot.isBoss ? 'rgba(42,24,10,0.94)' : 'rgba(38,12,16,0.94)';
    const pillTxt = spot.isBeast && !spot.isBoss ? '#fef3c7' : '#fee2e2';
    const invPill = clamp(0.76 / Math.max(0.4, cam.zoom), 0.88, 1.24);
    const statusGap = Math.ceil(23 * invPill);
    if (bossOnCd) {
      const waitSec = Math.max(respawnAt > now ? (respawnAt - now) / 1000 : 0, bossSt ? bossSt.respawnSec : 0);
      queueOrDrawLabel(c, spot.x, lblY, spot.icon + ' ' + formatDuration(waitSec), '#94a3b8', 'rgba(20,14,18,0.88)', '#cbd5e1', true);
    } else {
      if (bossSt && !(march && info && info.phase === 'acting' && rt) && labelQueue) {
        const bw = (spot.isBoss ? 58 : 48) * uScale;
        const bh = Math.max(6, 5.2 * uScale);
        const by = spot.y - (spot.isBoss ? 58 : 44) * uScale;
        labelQueue.push({ kind: 'bossbar', x: spot.x, y: by, w: bw, h: bh, ratio: clamp(bossSt.pct / 100, 0, 1), hasRally: !!(bossSt.rally && !bossSt.rally.resolved) });
      }
      queueOrDrawLabel(c, spot.x, lblY, spot.icon + ' ' + spot.short + ' Nv.' + lv, pillBorder, pillBg, pillTxt, true);
      if (march && info) {
        const ph = info.phase === 'outbound' ? 'Indo' : (info.phase === 'acting' ? 'Caçando' : 'Voltando');
        queueOrDrawLabel(c, spot.x, lblY - statusGap, ph + ' ' + formatDuration(info.remSec), '#fde047', 'rgba(42,12,16,0.95)', '#fef08a', true);
      } else if (bossSt && bossSt.rally && !bossSt.rally.resolved) {
        queueOrDrawLabel(c, spot.x, lblY - statusGap, '📯 Rally ' + formatDuration((bossSt.rally.launchAt - now) / 1000), '#f87171', 'rgba(54,14,18,0.95)', '#fef08a', true);
      }
    }
  }

  function drawHorse(c, ox, oy, cycle, coatCol, shadeCol, maneCol, isFront, hitF) {
    const gallop = Math.sin(cycle);
    const gallopOpp = Math.sin(cycle + Math.PI);
    const rearLift = Math.sin(cycle + 1.1);
    const bob = Math.abs(gallop) * -2.8;
    c.save(); c.translate(ox, oy + bob);

    // Patas traseiras e dianteiras em galope sincronizado ao deslocamento
    c.lineCap = 'round';
    c.strokeStyle = shadeCol; c.lineWidth = 3.2;
    c.beginPath();
    c.moveTo(-10, 4); c.lineTo(-13 + rearLift * 7.5, 13);
    c.moveTo(6, 3); c.lineTo(9 + gallopOpp * 7.2, 12);
    c.stroke();

    c.strokeStyle = hitF ? '#fde047' : coatCol; c.lineWidth = 3.4;
    c.beginPath();
    c.moveTo(-7, 4); c.lineTo(-10 + gallopOpp * 8.2, 13.5);
    c.moveTo(9, 3); c.lineTo(13 + gallop * 8.8, 12.5);
    c.stroke();
    // Cascos escuros
    c.fillStyle = '#1c1917';
    circ(c, -10 + gallopOpp * 8.2, 13.8, 1.5, '#1c1917');
    circ(c, 13 + gallop * 8.8, 12.8, 1.5, '#1c1917');

    // Cauda esvoaçante
    const tw = Math.sin(cycle * 0.9) * 3;
    c.strokeStyle = maneCol; c.lineWidth = 3.2;
    c.beginPath(); c.moveTo(-13, -1); c.quadraticCurveTo(-22, 1 + tw, -24, 8 + tw * 0.6); c.stroke();

    // Corpo musculoso
    ell(c, -1, 1, 13.5, 7, hitF ? '#fef08a' : coatCol, -0.05);
    c.strokeStyle = '#451a03'; c.lineWidth = 1.25; c.stroke();
    // Peitoral real turquesa e dourado
    polyPath(c, [[7, -3], [13.5, -1], [11.5, 6], [6, 5]], '#0891b2', '#facc15', 1.1);
    // Faixa carmesim nas costas
    polyPath(c, [[-6, -5.5], [3, -5.5], [1, 1], [-5, 1]], '#b91c1c', '#fde047', 0.9);

    // Pescoço arqueado & cabeça nobre
    const neckPitch = gallop * 0.09;
    c.save(); c.translate(9, -3); c.rotate(neckPitch);
    polyPath(c, [[-3, 3], [2, -11], [7, -10], [4, 4]], hitF ? '#fef08a' : coatCol, '#451a03', 1.1);
    // Crina esvoaçante
    c.strokeStyle = maneCol; c.lineWidth = 3;
    c.beginPath(); c.moveTo(-1, 1); c.quadraticCurveTo(-4, -5, 1, -11); c.stroke();
    // Cabeça
    polyPath(c, [[1, -12], [10.5, -7], [9, -3], [1, -6]], hitF ? '#fef08a' : coatCol, '#451a03', 1.1);
    // Brida dourada
    c.strokeStyle = '#facc15'; c.lineWidth = 1.3;
    c.beginPath(); c.moveTo(2, -10); c.lineTo(8.5, -5.5); c.stroke();
    // Pluma egípcia real (vermelho/turquesa) no topo da cabeça
    polyPath(c, [[2, -12], [-2, -20], [5, -18], [5, -12]], isFront ? '#dc2626' : '#06b6d4', '#fde047', 0.9);
    if (isFront) circ(c, 5.5, -7.8, 1.1, '#0f172a');
    c.restore();
    c.restore();
  }

  function drawSpokedWheel(c, cx, cy, r, angle, isFront) {
    c.save(); c.translate(cx, cy);
    // Aro externo escuro (bronze/couro) + dourado
    circ(c, 0, 0, r, null, '#451a03', isFront ? 3.2 : 2.6);
    circ(c, 0, 0, r - 1.3, null, '#facc15', isFront ? 1.8 : 1.4);
    // 6 raios girando conforme a distância real percorrida
    c.save(); c.rotate(angle);
    c.strokeStyle = isFront ? '#fde047' : '#ca8a04';
    c.lineWidth = isFront ? 1.8 : 1.4;
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI * 2 * i) / 6;
      c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * (r - 1.6), Math.sin(a) * (r - 1.6)); c.stroke();
    }
    c.restore();
    // Cubo central turquesa com rebite dourado
    circ(c, 0, 0, isFront ? 3.1 : 2.4, '#06b6d4', '#78350f', 1.1);
    circ(c, 0, 0, 1.1, '#fef08a');
    c.restore();
  }

  function getWorldEntityScale(zoom) {
    const z = Math.max(0.16, Number(zoom) || 0.50);
    if (z < 0.48) {
      return clamp(Math.pow(z / 0.50, 0.45), 0.58, 0.96);
    }
    return clamp(Math.pow(z / 0.50, 0.25), 0.86, 1.48);
  }
  const computeMarchUnitCssScale = getWorldEntityScale;

  function getMarchFormationSpec(m, info) {
    const tr = (m && m.troops && typeof m.troops === 'object') ? m.troops : {};
    const inf = safeInt(tr.infantry, 0, 0);
    const arc = safeInt(tr.archers, 0, 0);
    const cav = safeInt(tr.cavalry, 0, 0);
    const heroIds = [];
    const heroObjs = [];
    if (m && Array.isArray(m.heroes)) {
      for (let i = 0; i < m.heroes.length && heroIds.length < 2; i++) {
        const hid = m.heroes[i];
        const ho = getHeroById(hid);
        if (ho && heroIds.indexOf(hid) === -1) {
          heroIds.push(hid);
          heroObjs.push(ho);
        }
      }
    }
    const heroId = heroIds[0] || null;
    const heroObj = heroObjs[0] || null;
    const isGather = !!(m && m.type === 'gather');
    const isReturningLoot = !!(info && info.phase === 'returning' && info.carrying);
    const showWagon = isGather || isReturningLoot;
    const slots = [];

    // Offsets (ox, oy) e alturas alvo (h) em pixels CSS na hierarquia unificada v15 (zoom ~0.50)
    if (showWagon) {
      slots.push({ kind: 'supply_wagon', ox: arc > 0 ? -48 : -36, oy: 6, h: 30, bobAmp: 1.0, bobSpd: 1.8 });
    }
    if (arc > 0) {
      slots.push({ kind: 'archers', ox: -31, oy: -12, h: 31, count: arc, bobAmp: 1.3, bobSpd: 1.0, phase: 2.1 });
    }
    if (inf > 0) {
      slots.push({ kind: 'infantry', ox: -24, oy: 13, h: 32, count: inf, bobAmp: 1.4, bobSpd: 1.0, phase: 0.9 });
    }
    slots.push({ kind: 'chariot', ox: 0, oy: 2, h: 43, bobAmp: 1.2, bobSpd: 2.0, phase: 0 });
    if (cav > 0) {
      slots.push({ kind: 'cavalry', ox: 18, oy: -14, h: 34, count: cav, bobAmp: 2.0, bobSpd: 1.45, phase: 1.4 });
    }
    if (heroIds[1]) {
      slots.push({
        kind: 'hero', heroId: heroIds[1], heroObj: heroObjs[1], rank: 2,
        ox: 25, oy: 16, h: 41,
        bobAmp: heroIds[1] === 'kael' ? 2.0 : 1.4, bobSpd: heroIds[1] === 'kael' ? 1.4 : 1.05, phase: 1.2
      });
    }
    if (heroIds[0]) {
      slots.push({
        kind: 'hero', heroId: heroIds[0], heroObj: heroObjs[0], rank: 1,
        ox: heroIds[1] ? 44 : 36, oy: heroIds[1] ? 3 : 5, h: 45,
        bobAmp: heroIds[0] === 'kael' ? 2.2 : 1.5, bobSpd: heroIds[0] === 'kael' ? 1.4 : 1.05, phase: 0.4
      });
    }
    const total = inf + arc + cav;
    const parts = [];
    if (inf > 0) parts.push('I' + inf);
    if (arc > 0) parts.push('A' + arc);
    if (cav > 0) parts.push('C' + cav);
    const summary = parts.length ? parts.join('/') : (total + 't');
    const namesLabel = heroObjs.length >= 2 ? (heroObjs[0].name + ' & ' + heroObjs[1].name) : (heroObj ? heroObj.name : 'Marcha');
    return { heroId, heroObj, heroIds, heroObjs, namesLabel, troops: { infantry: inf, archers: arc, cavalry: cav }, total, summary, showWagon, slots };
  }

  function showMarchTooltip(m) {
    if (!m) return;
    const info = getMarchMotion(m, Date.now());
    const spec = getMarchFormationSpec(m, info);
    const spot = getSpotById(m.spotId);
    const hName = spec.heroObjs && spec.heroObjs.length ? spec.namesLabel : 'Sem Herói';
    const phLabel = info.phase === 'outbound' ? 'Indo' : (info.phase === 'acting' ? (m.type === 'gather' ? 'Coletando' : (m.type === 'aid' ? 'Reforçando' : 'Em combate')) : 'Retornando');
    const detail = 'Inf:' + spec.troops.infantry + ' Arq:' + spec.troops.archers + ' Cav:' + spec.troops.cavalry;
    showToast(hName + ' • ' + (spot ? spot.short : 'Marcha') + ' (' + phLabel + ' ' + formatDuration(info.remSec) + ') • ' + detail, 'ok');
  }

  function shortHeroName(ho) {
    if (!ho || !ho.name) return '';
    if (ho.short) return String(ho.short);
    return String(ho.name).replace(/^(Sir|Lady|Lorde|Lord|Bar[ãa]o|Duque|General|Imperador|Dama|Mestre|Valk[íi]ria|Or[áa]culo|Ser)\s+/i, '').trim() || ho.name;
  }

  function fitBadgeText(c, txt, maxW) {
    const s = String(txt || '');
    if (c.measureText(s).width <= maxW) return s;
    let out = s;
    while (out.length > 2 && c.measureText(out + '…').width > maxW) {
      out = out.slice(0, -1).trimEnd();
    }
    return out + '…';
  }

  function drawHeroMarchBadge(c, x, y, spec, walking) {
    const heroes = (spec.heroObjs && spec.heroObjs.length) ? spec.heroObjs : [];
    const primaryCol = heroes[0] ? (heroes[0].borderColor || heroes[0].color) : '#facc15';
    const secondaryCol = heroes[1] ? (heroes[1].borderColor || heroes[1].color) : null;
    const isPrism = !!(heroes[0] && heroes[0].tier === 'SSS+');
    const shortNames = heroes.length >= 2
      ? (shortHeroName(heroes[0]) + ' & ' + shortHeroName(heroes[1]))
      : (heroes[0] ? shortHeroName(heroes[0]) : 'Marcha');
    const summary = spec.summary || '';
    const singleLine = summary ? (shortNames + ' • ' + summary) : shortNames;
    const z = Math.max(0.34, cam.zoom || 0.50);
    // Escala 1:1 pura em screen-space (remove escala dupla de zoom/getWorldEntityScale)
    const bScale = 1 / z;
    const r = 11; // 22px de diâmetro CSS (compacto: faixa 20–24px)
    const avatarCount = heroes.length >= 2 ? 2 : 1;
    const gapAv = 2;
    const avatarsW = avatarCount * (r * 2) + (avatarCount - 1) * gapAv;
    const padL = 3, padR = 24, gapTxt = 5;
    const MAX_PILL_W = 162;
    const maxTextW = Math.max(44, MAX_PILL_W - (padL + avatarsW + gapTxt + padR));

    c.save();
    c.translate(x, y + (walking ? Math.sin(simTime * 4.2) * (0.9 / z) : 0));
    c.scale(bScale, bScale);
    c.font = '700 10px "Inter", system-ui, sans-serif';
    const singleW = c.measureText(singleLine).width;
    let lines;
    if (!summary || padL + avatarsW + gapTxt + singleW + padR <= MAX_PILL_W) {
      lines = [fitBadgeText(c, singleLine, maxTextW)];
    } else {
      lines = [
        fitBadgeText(c, shortNames, maxTextW),
        fitBadgeText(c, summary, maxTextW)
      ];
    }
    let textW = 0;
    for (let i = 0; i < lines.length; i++) {
      const lw = c.measureText(lines[i]).width;
      if (lw > textW) textW = lw;
    }
    const pw = Math.min(MAX_PILL_W, Math.ceil(padL + avatarsW + gapTxt + textW + padR));
    const ph = lines.length > 1 ? 29 : 26;
    const left = -pw * 0.5;

    // Pílula escura compacta com borda fina na cor do tier do(s) herói(s)
    c.fillStyle = 'rgba(9,14,26,0.92)';
    if ((secondaryCol || isPrism) && typeof c.createLinearGradient === 'function') {
      const g = c.createLinearGradient(left, 0, left + pw, 0);
      if (isPrism) {
        g.addColorStop(0, '#fb7185');
        g.addColorStop(0.5, '#fde047');
        g.addColorStop(1, '#38bdf8');
      } else {
        g.addColorStop(0, primaryCol);
        g.addColorStop(0.55, secondaryCol);
        g.addColorStop(1, primaryCol);
      }
      c.strokeStyle = g;
    } else {
      c.strokeStyle = primaryCol;
    }
    c.lineWidth = 1.4;
    rr(c, left, -ph * 0.5, pw, ph, ph * 0.5);
    c.fill();
    c.stroke();

    // Retratos circulares compactos (~22px) com mesmo fundo escuro neutro e borda fina na cor do tier
    const innerR = r - 0.75;
    for (let i = 0; i < avatarCount; i++) {
      const ho = heroes[i] || null;
      const col = ho ? (ho.borderColor || ho.color) : primaryCol;
      const portrait = ho
        ? (marchSprites.portraits[ho.id] || (window.TDS_HEROES && typeof window.TDS_HEROES.getHeroCanvasImage === 'function' ? window.TDS_HEROES.getHeroCanvasImage(ho.id) : null))
        : null;
      const px = left + padL + r + i * (r * 2 + gapAv);
      c.save();
      c.beginPath();
      c.arc(px, 0, innerR, 0, Math.PI * 2);
      c.clip();
      c.fillStyle = '#0f172a';
      c.fillRect(px - r, -r, r * 2, r * 2);
      if (portrait) {
        c.drawImage(portrait, px - innerR, -innerR, innerR * 2, innerR * 2);
      } else {
        c.font = '11px system-ui, sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(ho ? (ho.mono || ho.icon) : '⚔️', px, 0.5);
      }
      c.restore();
      c.strokeStyle = col;
      c.lineWidth = 1.5;
      c.beginPath();
      c.arc(px, 0, innerR, 0, Math.PI * 2);
      c.stroke();
    }

    // Texto curto e legível (10px), quebrando em 2 linhas curtas acima de ~145px
    const tx = left + padL + avatarsW + gapTxt;
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.font = '700 10px "Inter", system-ui, sans-serif';
    if (lines.length === 1) {
      c.fillStyle = '#f8fafc';
      c.fillText(lines[0], tx, 0.5);
    } else {
      c.fillStyle = '#f8fafc';
      c.fillText(lines[0], tx, -5.5);
      c.fillStyle = '#cbd5e1';
      c.fillText(lines[1], tx, 5.8);
    }
    // Indicador próprio de marcha/combate, com contraste constante sobre o mapa.
    const marchIconX = left + pw - 12;
    c.fillStyle = walking ? 'rgba(20,83,45,0.98)' : 'rgba(120,53,15,0.98)';
    c.strokeStyle = walking ? '#86efac' : '#fcd34d';
    c.lineWidth = 1.2;
    c.beginPath(); c.arc(marchIconX, 0, 8.5, 0, Math.PI * 2); c.fill(); c.stroke();
    c.font = '900 10px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#fff7ed'; c.fillText(walking ? '➤' : '⚔', marchIconX, 0.5);
    c.restore();

    return { halfWWorld: (pw * 0.5) * bScale, halfHWorld: (ph * 0.5) * bScale, pw, ph, lines };
  }

  function drawVectorChariotFallback(c, m, info, gallopCycle, wheelAngle, cabBounce, sheen, walking, fighting, hitF) {
    const isRaid = m.type === 'raid' || m.type === 'intercept';
    drawSpokedWheel(c, -18, 4 + cabBounce * 0.4, 9.2, wheelAngle + 0.5, false);
    drawHorse(c, 16, -4.5, gallopCycle + 1.85, '#e7cfa2', '#785a32', '#92400e', false, hitF);
    c.strokeStyle = '#78350f'; c.lineWidth = 3.6; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-8, 6 + cabBounce); c.lineTo(18, -1); c.stroke();
    c.strokeStyle = '#facc15'; c.lineWidth = 1.6;
    c.beginPath(); c.moveTo(-8, 5 + cabBounce); c.lineTo(18, -2); c.stroke();
    c.save(); c.translate(-12, -1 + cabBounce);
    c.strokeStyle = '#ca8a04'; c.lineWidth = 2.1;
    c.beginPath(); c.moveTo(-11, 2); c.lineTo(-11, -24); c.stroke();
    drawBanner(c, -11, -13, 18, 22, isRaid ? '#dc2626' : '#0891b2', '#fde047', 0.4);
    circ(c, -11, -25, 2.3, '#fde047', '#78350f', 0.8);
    const cWave = Math.sin(simTime * (walking ? 12 : 6)) * 3.2;
    const cReach = walking ? 17 : 11;
    polyPath(c, [[-2, -16], [-cReach, -4 + cWave * 0.6], [-cReach + 3, 4 + cWave * 0.4], [-2, -2]], isRaid ? '#b91c1c' : '#0e7490', '#fde047', 0.9);
    c.fillStyle = '#fef3c7'; c.strokeStyle = '#78350f'; c.lineWidth = 1.1;
    c.fillRect(-4, -9, 8.5, 11); c.strokeRect(-4, -9, 8.5, 11);
    c.fillStyle = hitF ? '#fef08a' : '#c28855';
    c.fillRect(-3.8, -16.5, 8.2, 8.5);
    polyPath(c, [[-4.5, -16], [4.8, -16], [3.8, -11.5], [-3.6, -11.5]], '#06b6d4', '#facc15', 1.1);
    circ(c, 0.5, -20.5, 4.4, hitF ? '#fef08a' : '#c28855', '#451a03', 1);
    polyPath(c, [[-5.5, -19], [-4.5, -25], [2.5, -26.5], [5.8, -22.5], [3.2, -18.5], [-2.5, -16.5]], '#facc15', '#1e3a8a', 1.2);
    circ(c, 4.5, -23.5, 1.3, '#fde047');
    c.restore();
    c.save(); c.translate(-12, cabBounce);
    polyPath(c, [[-11, 7], [-11, -3], [3, -6], [10.5, -1], [10, 7]], hitF ? '#fef08a' : '#ca8a04', '#451a03', 1.6);
    polyPath(c, [[-9.5, 5], [-9.5, -1], [2, -3.5], [8, 0], [7.5, 5]], '#0891b2');
    c.strokeStyle = '#dc2626'; c.lineWidth = 2.4;
    c.beginPath(); c.moveTo(-10.5, -2.5); c.lineTo(3, -5.5); c.lineTo(10, -0.8); c.stroke();
    circ(c, 0, 1.5, 3.2, '#fde047', '#991b1b', 0.9);
    c.strokeStyle = 'rgba(255,255,255,' + (0.28 + sheen * 0.45).toFixed(2) + ')'; c.lineWidth = 1.1;
    c.beginPath(); c.moveTo(-6, -1.5); c.lineTo(2, -3.5); c.stroke();
    c.restore();
    drawSpokedWheel(c, -12, 8.5 + cabBounce * 0.45, 10.6, wheelAngle, true);
    drawHorse(c, 21, 1.5, gallopCycle, '#fef3c7', '#9a6b3e', '#d97706', true, hitF);
  }

  function drawSquad(c, m, info) {
    const rt = combatRuntime[m.id];
    const walking = info.phase === 'outbound' || info.phase === 'returning';
    const working = info.phase === 'acting' && m.type === 'gather';
    const fighting = info.phase === 'acting' && (m.type === 'raid' || m.type === 'intercept');
    const lungeX = (fighting && rt) ? rt.lungeP * 14 * info.dir : 0;
    const hitF = (fighting && rt && rt.hitFlashP > 0.05) ? clamp(rt.hitFlashP, 0, 1) : 0;
    const x = info.x + lungeX, y = info.y;
    const dist = walking ? (squadDist[m.id] || 0) : (fighting ? simTime * 48 : 0);
    const wheelAngle = dist * 0.14;
    const marchPhase = spritePhase(m.id);
    const gallopCycle = (walking ? dist * 0.22 : (fighting ? simTime * 11 : simTime * 2.2)) + marchPhase;
    const roadTilt = walking ? clamp((info.ty || 0) * 0.16, -0.14, 0.14) : 0;
    const cabBounce = walking ? Math.sin(gallopCycle * 2) * 1.4 : (fighting ? Math.sin(simTime * 12) * 1.5 : Math.sin(simTime * 3) * 0.5);
    const sheen = (Math.sin(simTime * 5.2) + 1) * 0.5;
    const z = Math.max(0.22, cam.zoom || 0.50);
    const cssScale = computeMarchUnitCssScale(z);
    // Converte altura alvo em CSS px para unidades do mundo (compensação amortecida de zoom)
    const uScale = cssScale / z;
    const spec = getMarchFormationSpec(m, info);

    // Compacta levemente o espaçamento horizontal na ponte de pedra ou durante o combate para não invadir bordas/castelos
    const onBridge = (WD && Array.isArray(WD.BRIDGE_CELLS))
      ? WD.BRIDGE_CELLS.some((b) => Math.hypot(info.x - (b.gx + 0.5) * TILE_PX, info.y - (b.gy + 0.5) * TILE_PX) < 120)
      : (Math.abs(info.x - BRIDGE_POS.x) < 115 && Math.abs(info.y - BRIDGE_POS.y) < 75);
    const spreadX = onBridge ? 0.72 : (walking ? 0.94 : 0.76);
    const spreadY = walking ? 0.88 : 0.78;

    c.save();
    c.translate(x, y);

    c.save();
    c.scale(info.dir < 0 ? -1 : 1, 1);
    c.scale(uScale, uScale);

    // Ordena por Y (profundidade 2.5D: fundo -> frente)
    const sorted = spec.slots.slice().sort((a, b) => a.oy - b.oy);
    for (let i = 0; i < sorted.length; i++) {
      const sl = sorted[i];
      const sx = sl.ox * spreadX;
      const sy = sl.oy * spreadY;
      const unitSeed = marchPhase + (sl.phase || 0);
      const phase = gallopCycle * (sl.bobSpd || 1) + unitSeed;
      const bob = walking ? Math.abs(Math.sin(phase)) * -(sl.bobAmp || 1.4) : (fighting ? Math.sin(simTime * 10 + unitSeed) * 1.2 : Math.sin(simTime * 2.6 + unitSeed) * 0.45);
      const tilt = sl.kind === 'chariot' ? roadTilt : (walking ? roadTilt * 0.45 : 0);
      const wagonTilt = sl.kind === 'supply_wagon' ? (tilt + (info.phase === 'returning' && info.carrying ? Math.sin(wheelAngle * 0.5) * 0.045 : Math.sin(gallopCycle * 1.7) * 0.018)) : tilt;
      const lift = clamp(-bob / 6, 0, 0.72);

      // Sombra oval suave no chão sob cada unidade da coluna
      const shRx = sl.kind === 'chariot' ? 30 : (sl.kind === 'supply_wagon' ? 22 : (sl.kind === 'hero' ? 18 : 19));
      const shRy = sl.kind === 'chariot' ? 8.5 : 6.2;
      castShadow(c, sx + 1, sy + 12, shRx * (1 - lift * 0.28), shRy * (1 - lift * 0.24), 0.36 * (1 - lift * 0.52));

      if (sl.kind === 'hero') {
        const hObj = sl.heroObj || spec.heroObj;
        const auraCol = hObj ? (hObj.borderColor || hObj.color) : '#facc15';
        // Halo/anel oval suave no chão na cor oficial do herói/tier para destacar sobre estrada, grama e ponte
        glow(c, sx, sy + 11, 26, auraCol + '48', auraCol + '00');
        c.save();
        c.strokeStyle = auraCol;
        c.globalAlpha = 0.72 + Math.sin(simTime * 4.5 + (sl.phase || 0)) * 0.16;
        c.lineWidth = 2.0;
        c.beginPath();
        c.ellipse(sx, sy + 11, 20, 7.6, 0, 0, Math.PI * 2);
        c.stroke();
        c.restore();

        const hImg = marchSprites.heroes[sl.heroId];
        if (hImg && hImg.complete !== false && (hImg.naturalWidth || hImg.width || 0) > 0 && (hImg.naturalHeight || hImg.height || 0) > 0) {
          drawSpriteFitted(c, hImg, sx, sy + 13 + bob, sl.h, { targetH: sl.h, anchorBottom: true, rot: tilt, hitF });
        } else {
          const svgCrest = (window.TDS_HEROES && typeof window.TDS_HEROES.getHeroCanvasImage === 'function')
            ? window.TDS_HEROES.getHeroCanvasImage(sl.heroId)
            : null;
          c.save();
          c.translate(sx, sy - 16 + bob);
          if (info.dir < 0) c.scale(-1, 1);
          if (svgCrest) {
            const sz = Math.max(26, Math.round(sl.h * 0.76));
            c.drawImage(svgCrest, -sz * 0.5, -sz * 0.5, sz, sz);
          } else {
            circ(c, 0, 0, 14, auraCol, '#0f172a', 1.8);
            c.font = '800 11px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
            c.fillStyle = '#fffbeb';
            c.fillText(hObj ? (hObj.mono || hObj.icon) : '👑', 0, 0.5);
          }
          c.restore();
        }
      } else if (sl.kind === 'chariot') {
        const chImg = marchSprites.chariot;
        if (chImg && chImg.complete !== false && (chImg.naturalWidth || chImg.width || 0) > 0 && (chImg.naturalHeight || chImg.height || 0) > 0) {
          const wheelSway = walking ? Math.sin(gallopCycle * 2) * 0.014 : 0;
          const squash = walking ? 1 + Math.sin(phase) * 0.018 : 1 + Math.sin(unitSeed + simTime * 2) * 0.008;
          drawSpriteFitted(c, chImg, sx, sy + 14 + bob, sl.h, { targetH: sl.h, anchorBottom: true, rot: tilt + wheelSway, scaleX: squash, scaleY: 1 / squash, hitF });
        } else {
          c.save(); c.translate(sx, sy + 2); c.rotate(tilt); c.scale(1.26, 1.26);
          drawVectorChariotFallback(c, m, info, gallopCycle, wheelAngle, cabBounce, sheen, walking, fighting, hitF > 0.25);
          c.restore();
        }
      } else {
        const tImg = marchSprites.troops[sl.kind];
        if (tImg && tImg.complete !== false && (tImg.naturalWidth || tImg.width || 0) > 0 && (tImg.naturalHeight || tImg.height || 0) > 0) {
          const troopSquash = walking ? 1 + Math.sin(phase) * (sl.kind === 'cavalry' ? 0.035 : 0.018) : 1 + Math.sin(unitSeed + simTime * 2.2) * 0.007;
          drawSpriteFitted(c, tImg, sx, sy + 12 + bob, sl.h, { targetH: sl.h, anchorBottom: true, rot: wagonTilt, scaleX: troopSquash, scaleY: 1 / troopSquash, hitF });
        } else {
          const fallbackCol = sl.kind === 'cavalry' ? '#facc15' : (sl.kind === 'archers' ? '#4ade80' : (sl.kind === 'supply_wagon' ? '#d97706' : '#60a5fa'));
          circ(c, sx, sy - 6 + bob, 11, fallbackCol, '#0f172a', 1.5);
        }
        // Carroça visivelmente cheia na volta conforme o tipo de recurso/saque
        if (sl.kind === 'supply_wagon' && info.phase === 'returning' && info.carrying) {
          const cRes = m.type === 'gather' ? m.res : 'gold';
          c.save();
          c.translate(sx - 2, sy - 8 + bob);
          c.rotate(wagonTilt);
          if (cRes === 'food') {
            // Sacas douradas de trigo
            [[-5.5, 0, '#d97706'], [1.5, -1, '#eab308'], [-2, -4.5, '#facc15']].forEach(([ox, oy, col]) => {
              ell(c, ox, oy, 4.6, 3.6, col, -0.15);
              c.strokeStyle = '#713f12'; c.lineWidth = 0.9; c.stroke();
            });
            c.strokeStyle = '#fef08a'; c.lineWidth = 1.1;
            c.beginPath(); c.moveTo(-2, -8); c.lineTo(1, -11.5); c.moveTo(0, -7.5); c.lineTo(3.5, -10.5); c.stroke();
          } else if (cRes === 'wood') {
            // Toras amarradas com pontas claras
            [[-5.5, -1], [-1, -1], [-3.2, -5.2]].forEach(([ox, oy]) => {
              c.fillStyle = '#92400e'; c.strokeStyle = '#451a03'; c.lineWidth = 0.9;
              rr(c, ox - 4.8, oy - 2.3, 9.6, 4.6, 2); c.fill(); c.stroke();
              ell(c, ox + 4.4, oy, 1.3, 2.0, '#fde68a');
            });
          } else if (cRes === 'stone') {
            // Blocos de pedra lapidada
            [[-6, -3.5, 6.2, 4.6, '#94a3b8'], [0.4, -3.5, 6.2, 4.6, '#cbd5e1'], [-2.8, -7.8, 6.4, 4.5, '#e2e8f0']].forEach(([rx, ry, rw, rh, col]) => {
              c.fillStyle = col; c.strokeStyle = '#334155'; c.lineWidth = 0.9;
              rr(c, rx, ry, rw, rh, 1.1); c.fill(); c.stroke();
            });
          } else if (cRes === 'iron') {
            // Pilha de minério escuro com veios prateados/dourados
            polyPath(c, [[-7, 1], [-5, -6], [0, -8], [5.5, -5.5], [7, 1]], '#475569', '#0f172a', 1.0);
            circ(c, -2, -3.5, 1.5, '#cbd5e1');
            circ(c, 2.2, -4, 1.4, '#fde047');
            circ(c, 0, -1, 1.3, '#94a3b8');
          } else {
            // Baú/barras de ouro em saque de combate/aliança
            c.fillStyle = '#ca8a04'; c.strokeStyle = '#451a03'; c.lineWidth = 1.0;
            rr(c, -6, -5.5, 12, 7.2, 1.8); c.fill(); c.stroke();
            c.fillStyle = '#fde047';
            c.fillRect(-4.5, -4, 3.6, 2.2); c.fillRect(0.8, -4.5, 3.6, 2.4);
            glow(c, 0, -3.5, 9, 'rgba(253,224,71,0.55)', 'rgba(253,224,71,0)');
          }
          c.restore();
        }
      }
      if (walking && (sl.kind === 'chariot' || sl.kind === 'supply_wagon' || sl.kind === 'cavalry')) {
        for (let dust = 0; dust < 2; dust++) {
          const dp = (simTime * 1.8 + unitSeed + dust * 0.48) % 1;
          c.save(); c.globalAlpha = (1 - dp) * 0.28;
          circ(c, sx - 17 - dp * 9, sy + 10 + dust * 2 - dp * 5, (1.1 + dp) * (sl.kind === 'cavalry' ? 1.1 : 1.5), '#d6c3a1');
          c.restore();
        }
      }
    }

    c.restore();

    // Barra de HP em combate fica junto da coluna; medalhão compacto (fora do flip) vai logo acima da carruagem
    if (fighting && rt) {
      drawBar(c, 0, -44 * uScale, Math.max(64, 62 * uScale), Math.max(6.5, 6 * uScale), rt.playerHp, rt.playerHp > 0.45 ? '#22c55e' : '#f59e0b', rt.playerTrail);
    }
    if (working) {
      glow(c, 0, 0, 32 * uScale, 'rgba(250,204,21,0.18)', 'rgba(250,204,21,0)');
    }
    const badgeY = (fighting && rt) ? (-44 * uScale - 21 / z) : (-28 * uScale - 17 / z);
    const carryIcon = (info.carrying && info.phase === 'returning')
      ? (m.type === 'raid' || m.type === 'intercept' ? '🧰' : ((RES_LABELS[m.res] && RES_LABELS[m.res].icon) || '📦'))
      : null;
    const medEntry = { x, y: y + badgeY, spec, walking, carryIcon, working, z, march: m };
    if (medallionQueue) {
      medallionQueue.push(medEntry);
    } else {
      drawMarchMedallionEntry(c, medEntry);
    }
    c.restore();
  }

  function drawMarchMedallionEntry(c, entry) {
    const z = entry.z || Math.max(0.34, cam.zoom || 0.50);
    const badgeBox = drawHeroMarchBadge(c, entry.x, entry.y, entry.spec, entry.walking);
    const sideX = (badgeBox && badgeBox.halfWWorld ? badgeBox.halfWWorld : 48 / z) + 10 / z;
    const marchSkinId = entry.march && entry.march.marchSkinId ? entry.march.marchSkinId : getEquippedMarchSkinId();
    const marchSpriteKey = getMarchSkinSpriteKey(marchSkinId);
    const marchSprite = getWorldSprite(marchSpriteKey);
    const marchSpriteReady = drawCircularSprite(c, marchSprite, entry.x + sideX, entry.y - 10 / z, 9 / z);
    lastMarchSkinDraw = { marchId: entry.march ? entry.march.id : null, marchSkinId, spriteKey: marchSpriteKey, spriteReady: marchSpriteReady };
    if (entry.carryIcon) {
      const lBob = Math.sin(simTime * 8) * (1.8 / z);
      circ(c, entry.x - sideX, entry.y + lBob, 7.5 / z, 'rgba(20,14,6,0.92)', '#fde047', 1.3);
      c.font = (10 / z).toFixed(2) + 'px system-ui, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(entry.carryIcon, entry.x - sideX, entry.y + 0.5 / z + lBob);
    }
    if (entry.working) {
      const wBob = Math.sin(simTime * 7) * (1.6 / z);
      circ(c, entry.x + sideX, entry.y + wBob, 7.5 / z, 'rgba(24,20,8,0.92)', '#fde047', 1.3);
      c.font = (10 / z).toFixed(2) + 'px system-ui, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('⛏️', entry.x + sideX, entry.y + 0.5 / z + wBob);
    }
  }

  function drawVfxAndAtmosphere(c) {
    // Fumaça animada (fogueiras, braseiros, chamas)
    for (let i = 0; i < smoke.length; i++) {
      const s = smoke[i], a = clamp(s.life / s.maxLife, 0, 1);
      c.save(); c.globalAlpha = a * 0.85; circ(c, s.x, s.y, s.r, s.color); c.restore();
    }
    // Partículas (poeira, faíscas)
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i], a = clamp(p.life / p.maxLife, 0, 1);
      c.save(); c.globalAlpha = a; circ(c, p.x, p.y, p.r * (0.5 + a * 0.5), p.color); c.restore();
    }
    // Ondas de impacto
    for (let i = 0; i < rings.length; i++) {
      const r = rings[i], t = 1 - clamp(r.life / r.maxLife, 0, 1);
      c.save(); c.globalAlpha = (1 - t) * 0.85; c.strokeStyle = r.color; c.lineWidth = 4 * (1 - t) + 1;
      c.beginPath(); c.arc(r.x, r.y, 6 + r.maxR * t, 0, Math.PI * 2); c.stroke(); c.restore();
    }
    // Flechas em arco com sombra no solo
    for (let i = 0; i < arrows.length; i++) {
      const ar = arrows[i], t = 1 - clamp(ar.life / ar.maxLife, 0, 1);
      const gx = lerp(ar.x0, ar.x1, t), gy = lerp(ar.y0, ar.y1, t);
      const h = Math.sin(t * Math.PI) * ar.arcH;
      const ax = gx, ay = gy - h;
      const ang = Math.atan2((ar.y1 - ar.y0) - Math.cos(t * Math.PI) * Math.PI * ar.arcH, ar.x1 - ar.x0);
      ell(c, gx, gy + 8, 5, 2, 'rgba(0,0,0,0.22)');
      c.save(); c.translate(ax, ay); c.rotate(ang);
      c.strokeStyle = ar.color; c.lineWidth = 2.2;
      c.beginPath(); c.moveTo(-11, 0); c.lineTo(7, 0); c.stroke();
      polyPath(c, [[6, -3], [12, 0], [6, 3]], '#ffffff');
      c.restore();
    }
    // Chamas densas da baforada do Dragão
    for (let i = 0; i < flames.length; i++) {
      const f = flames[i], a = clamp(f.life / f.maxLife, 0, 1);
      c.save(); c.globalAlpha = a * 0.88;
      circ(c, f.x, f.y, f.r, a > 0.65 ? '#fef08a' : (a > 0.35 ? '#fb923c' : '#dc2626'));
      c.restore();
    }
    // Cortes luminosos duplos (halo + núcleo branco) e garras triplas das feras
    for (let i = 0; i < slashes.length; i++) {
      const s = slashes[i], a = clamp(s.life / s.maxLife, 0, 1);
      c.save(); c.translate(s.x, s.y); c.scale(s.dir, 1); c.lineCap = 'round';
      if (s.claw) {
        c.rotate(-0.42);
        for (let k = -1; k <= 1; k++) {
          const cy = k * 9.5;
          c.globalAlpha = a * 0.65; c.strokeStyle = s.color; c.lineWidth = 6.5 * a + 1.5;
          c.beginPath(); c.moveTo(-22, cy - 10); c.quadraticCurveTo(0, cy - 2, 22, cy + 12); c.stroke();
          c.globalAlpha = a; c.strokeStyle = '#fff7ed'; c.lineWidth = 2.4 * a + 0.8;
          c.beginPath(); c.moveTo(-18, cy - 8); c.quadraticCurveTo(0, cy - 1, 18, cy + 10); c.stroke();
        }
      } else {
        c.globalAlpha = a * 0.55; c.strokeStyle = s.color; c.lineWidth = 10 * a + 2;
        c.beginPath(); c.arc(0, 0, s.r, -Math.PI * 0.45, Math.PI * 0.38); c.stroke();
        c.globalAlpha = a; c.strokeStyle = '#ffffff'; c.lineWidth = 3.5 * a + 1;
        c.beginPath(); c.arc(0, 0, s.r, -Math.PI * 0.42, Math.PI * 0.34); c.stroke();
      }
      c.restore();
    }
    // Moedas pulando com sombra
    for (let i = 0; i < coins.length; i++) {
      const co = coins[i], a = clamp(co.life / 0.45, 0, 1), sx = Math.max(0.25, Math.abs(Math.cos(co.spin)));
      c.save(); c.globalAlpha = a;
      ell(c, co.x, co.groundY + 4, 4.5, 2, 'rgba(0,0,0,0.28)');
      c.fillStyle = '#facc15'; c.strokeStyle = '#a16207'; c.lineWidth = 1.4;
      c.beginPath(); c.ellipse(co.x, co.y, 6.2 * sx, 6.2, 0, 0, Math.PI * 2); c.fill(); c.stroke();
      c.restore();
    }
    // Brasas perto do Dragão
    for (let i = 0; i < embers.length; i++) {
      const e = embers[i], a = Math.sin(clamp(e.life / e.maxLife, 0, 1) * Math.PI);
      c.save(); c.globalAlpha = a * 0.92; circ(c, e.x, e.y, e.r, i % 2 === 0 ? '#fb923c' : '#fde047'); c.restore();
    }
    // Sombras de nuvens + Bando de pássaros
    for (let i = 0; i < clouds.length; i++) {
      const cl = clouds[i]; ell(c, cl.x, cl.y, cl.rx, cl.ry, 'rgba(8,14,24,' + cl.alpha + ')', -0.1);
    }
    c.save();
    for (let i = 0; i < flock.length; i++) {
      const b = flock[i], wf = Math.sin(b.wing) * 5 * b.s;
      c.strokeStyle = 'rgba(0,0,0,0.18)'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(b.x + 28, b.y + 42); c.lineTo(b.x + 38, b.y + 42); c.stroke();
      c.strokeStyle = '#0f172a'; c.lineWidth = 2.2; c.lineCap = 'round';
      c.beginPath();
      c.moveTo(b.x - 10 * b.s, b.y - wf);
      c.quadraticCurveTo(b.x - 4 * b.s, b.y - 4 * b.s, b.x, b.y);
      c.quadraticCurveTo(b.x + 4 * b.s, b.y - 4 * b.s, b.x + 10 * b.s, b.y - wf);
      c.stroke();
    }
    c.restore();
    // Dano com leitura reforçada; críticos ganham subida mais rápida, brilho e escala própria.
    for (let i = 0; i < floats.length; i++) {
      const f = floats[i], critical = !!f.critical;
      const progress = 1 - clamp(f.life / f.maxLife, 0, 1);
      const a = clamp(f.life / 0.42, 0, 1);
      const pop = critical
        ? 1 + Math.sin(Math.min(1, progress * 1.35) * Math.PI) * 0.18
        : (f.life > f.maxLife - 0.16 ? 1 + (f.maxLife - f.life) * 1.6 : 1);
      c.save(); c.globalAlpha = a;
      c.font = '900 ' + Math.round(critical ? 22 * f.scale * pop : 17 * f.scale * pop) + 'px "Inter", system-ui, sans-serif';
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
      c.shadowColor = critical ? 'rgba(250,204,21,0.92)' : 'transparent';
      c.shadowBlur = critical ? 11 : 0;
      c.lineWidth = critical ? 6 : 5; c.strokeStyle = 'rgba(8,6,10,0.98)';
      c.strokeText(f.text, f.x, f.y);
      c.fillStyle = critical ? '#fff1a8' : f.color; c.fillText(f.text, f.x, f.y);
      c.restore();
    }
  }

  function drawSearchHighlight(c, now) {
    if (!searchHighlight) return;
    if (now >= searchHighlight.until) { searchHighlight = null; return; }
    const tLeft = (searchHighlight.until - now) / 1000;
    const fade = tLeft < 0.9 ? clamp(tLeft / 0.9, 0, 1) : 1;
    const phase = (simTime * 1.45) % 1;
    const x = searchHighlight.x, y = searchHighlight.y + 4, col = searchHighlight.color || '#fde047';
    c.save();
    c.globalAlpha = fade * (0.2 + 0.14 * Math.sin(simTime * 6.5));
    c.fillStyle = col;
    c.beginPath(); c.ellipse(x, y, 52, 36, 0, 0, Math.PI * 2); c.fill();
    for (let k = 0; k < 2; k++) {
      const p = (phase + k * 0.5) % 1;
      const rx = 34 + p * 58, ry = 24 + p * 40;
      c.globalAlpha = fade * (1 - p) * 0.92;
      c.strokeStyle = col; c.lineWidth = 3.4 - p * 1.5;
      c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.stroke();
    }
    const rot = simTime * 1.15;
    c.globalAlpha = fade * 0.94;
    c.strokeStyle = '#ffffff'; c.lineWidth = 2.4;
    for (let a = 0; a < 4; a++) {
      const ang = rot + a * (Math.PI / 2);
      const ax = x + Math.cos(ang) * 62, ay = y + Math.sin(ang) * 44;
      c.beginPath(); c.moveTo(ax, ay); c.lineTo(ax - Math.cos(ang) * 11, ay - Math.sin(ang) * 8); c.stroke();
    }
    c.restore();
  }

  function getDayNightPhase(now) {
    if (dayNightMode === 'day') return { phase: 'day', hour: 12, tint: null, tintAlpha: 0, warmAmt: 0 };
    let h;
    if (typeof debugHour === 'number' && Number.isFinite(debugHour)) {
      h = ((debugHour % 24) + 24) % 24;
    } else {
      const d = new Date(Number.isFinite(now) ? now : Date.now());
      h = d.getHours() + d.getMinutes() / 60;
    }
    if (h >= 8 && h < 17) {
      return { phase: 'day', hour: h, tint: null, tintAlpha: 0, warmAmt: 0 };
    }
    if (h >= 17 && h < 20) {
      const t = (h - 17) / 3;
      const r = Math.round(lerp(245, 22, t));
      const g = Math.round(lerp(132, 32, t));
      const b = Math.round(lerp(56, 72, t));
      const a = lerp(0.08, 0.24, t);
      return { phase: 'dusk', hour: h, tint: 'rgba(' + r + ',' + g + ',' + b + ',' + a.toFixed(3) + ')', tintAlpha: a, warmAmt: lerp(0.18, 0.95, t) };
    }
    if (h >= 5 && h < 8) {
      const t = (h - 5) / 3;
      const r = Math.round(lerp(24, 255, t));
      const g = Math.round(lerp(34, 185, t));
      const b = Math.round(lerp(72, 125, t));
      const a = lerp(0.22, 0.0, t);
      return { phase: 'dawn', hour: h, tint: a > 0.01 ? 'rgba(' + r + ',' + g + ',' + b + ',' + a.toFixed(3) + ')' : null, tintAlpha: a, warmAmt: lerp(0.85, 0, t) };
    }
    // Noite suave (mantém leitura confortável no celular)
    return { phase: 'night', hour: h, tint: 'rgba(16,26,64,0.26)', tintAlpha: 0.26, warmAmt: 1.0 };
  }

  function drawNightLights(c, warmAmt, now, minGx, maxGx, minGy, maxGy) {
    if (!warmAmt || warmAmt <= 0.04) return;
    const z = Math.max(0.18, cam.zoom || 0.50);
    const uScale = getWorldEntityScale(z) / z;
    const flk = (seed) => (0.86 + Math.sin(simTime * 7.4 + seed) * 0.14);
    const light = (lx, ly, r, col, alpha) => {
      const a = clamp(alpha * warmAmt, 0, 0.85);
      glow(c, lx, ly, r * uScale, 'rgba(' + col + ',' + a.toFixed(2) + ')', 'rgba(' + col + ',0)');
    };

    const inVis = (gx, gy) => gx >= minGx - 1 && gx <= maxGx + 1 && gy >= minGy - 1 && gy <= maxGy + 1;
    if (inVis(CASTLE_POS.gx, CASTLE_POS.gy)) {
      light(CASTLE_POS.x, CASTLE_POS.y - 4 * uScale, 30, '251,191,36', 0.42 * flk(0.3));
      light(CASTLE_POS.x - 16 * uScale, CASTLE_POS.y - 18 * uScale, 16, '253,224,71', 0.46 * flk(1.2));
      light(CASTLE_POS.x + 15 * uScale, CASTLE_POS.y - 19 * uScale, 16, '253,224,71', 0.46 * flk(2.5));
    }

    const vis = WD && WD.provider ? WD.provider.queryViewport({ minGx: minGx - 1, maxGx: maxGx + 1, minGy: minGy - 1, maxGy: maxGy + 1 }) : { castles: [], spawns: [] };
    const items = vis.castles.concat(vis.spawns);
    for (let i = 0; i < items.length; i++) {
      const s = items[i];
      if (s.kind === 'bot') {
        const isAlly = s.relation === 'ally';
        const col = isAlly ? '253,224,71' : '251,146,60';
        light(s.x, s.y - 5 * uScale, 24, col, 0.38 * flk(s.x * 0.03));
      } else if (s.kind === 'monster' && !s.isBeast && getSpotRespawnAt(s.id) <= now) {
        light(s.x, s.y - 3 * uScale, 26, '251,146,60', 0.44 * flk(s.x * 0.09));
      } else if (s.isBoss && getSpotRespawnAt(s.id) <= now) {
        const col = s.creatureId === 'hidra_pantano' ? '45,212,191' : '249,115,22';
        light(s.x, s.y + 2 * uScale, 46, col, 0.34 * flk(2.0));
      }
    }
  }

  function drawBossHpBar(c, cx, cy, w, h, ratio, hasRally) {
    const r = clamp(Number(ratio) || 0, 0, 1);
    const x0 = cx - w / 2;
    const y0 = cy - h / 2;
    c.save();
    c.fillStyle = 'rgba(12,16,28,0.92)';
    c.strokeStyle = hasRally ? '#fde047' : 'rgba(248,113,113,0.9)';
    c.lineWidth = Math.max(1.2, 1.4 / Math.max(0.4, cam.zoom || 0.5) * 0.72);
    rr(c, x0 - 1.5, y0 - 1.5, w + 3, h + 3, (h + 3) / 2);
    c.fill(); c.stroke();
    if (r > 0) {
      const grad = c.createLinearGradient(x0, 0, x0 + w, 0);
      grad.addColorStop(0, '#dc2626');
      grad.addColorStop(1, '#f97316');
      c.fillStyle = grad;
      rr(c, x0, y0, Math.max(3, w * r), h, h / 2);
      c.fill();
    }
    // Marcadores de fase: 25%, 50%, 75%
    c.fillStyle = 'rgba(254,240,138,0.88)';
    [0.25, 0.5, 0.75].forEach((mk) => {
      c.fillRect(x0 + w * mk - 0.8, y0 - 0.5, 1.6, h + 1);
    });
    c.restore();
  }

  function drawCaravan(c, now) {
    const cv = getCaravanInfo(now);
    if (!cv) return;
    const lod = getZoomLod();
    const route = getCaravanWorldRoute();
    if (route && route.length > 1) {
      c.save();
      c.strokeStyle = 'rgba(250,204,21,0.42)';
      c.lineWidth = Math.max(2.5, 3.2 / Math.max(0.25, cam.zoom || 0.5) * 0.55);
      c.setLineDash([10, 10]);
      c.lineDashOffset = -simTime * 34;
      c.beginPath();
      c.moveTo(route[0].x, route[0].y);
      for (let i = 1; i < route.length; i++) c.lineTo(route[i].x, route[i].y);
      c.stroke();
      c.restore();
    }
    const z = Math.max(0.18, cam.zoom || 0.50);
    const uScale = getWorldEntityScale(z) / z;
    const rawCavSp = marchSprites.caravan;
    const cavSp = rawCavSp && rawCavSp.complete !== false && (rawCavSp.naturalWidth || rawCavSp.width || 0) > 0 && (rawCavSp.naturalHeight || rawCavSp.height || 0) > 0 ? rawCavSp : null;
    const caravanPhase = spritePhase('golden-caravan');
    const bob = Math.sin(simTime * 5.8 + caravanPhase) * (cavSp ? 0.9 : 1.4);
    const dir = cv.dir >= 0 ? 1 : -1;

    c.save();
    castShadow(c, cv.x + 1 * uScale, cv.y + 8.5 * uScale, 20 * uScale, 6 * uScale, 0.34);
    glow(c, cv.x, cv.y - 1 * uScale, 28 * uScale, 'rgba(253,224,71,0.22)', 'rgba(253,224,71,0)');

    if (cavSp) {
      c.translate(cv.x, cv.y + bob);
      c.rotate(Math.sin(simTime * 5.8 + caravanPhase) * 0.012);
      c.scale((dir >= 0 ? -1 : 1) * uScale, uScale);
      const iw = cavSp.naturalWidth || cavSp.width || 512;
      const ih = cavSp.naturalHeight || cavSp.height || 384;
      const drawW = lod === 'mid' ? 30 : 39;
      const drawH = drawW * (ih / Math.max(1, iw));
      c.drawImage(cavSp, -drawW * 0.5, 9 - drawH, drawW, drawH);
    } else {
      c.translate(cv.x, cv.y + bob);
      c.scale(dir * uScale, uScale);
      c.fillStyle = '#78350f'; c.strokeStyle = '#fde047'; c.lineWidth = 1.6;
      rr(c, -22, -10, 36, 15, 3); c.fill(); c.stroke();
      c.fillStyle = '#b91c1c'; c.strokeStyle = '#facc15'; c.lineWidth = 1.5;
      c.beginPath(); c.moveTo(-22, -10); c.quadraticCurveTo(-4, -26, 14, -10); c.closePath(); c.fill(); c.stroke();
      circ(c, -10, -24 + Math.sin(simTime * 8) * 2, 2.6, '#fef08a');
    }
    c.restore();
    if (cv.phase === 'outbound' || cv.phase === 'returning') {
      for (let dust = 0; dust < 2; dust++) {
        const dp = (simTime * 1.35 + caravanPhase + dust * 0.5) % 1;
        c.save(); c.globalAlpha = (1 - dp) * 0.25;
        circ(c, cv.x - dir * (16 + dp * 10) * uScale, cv.y + (8 + dust * 2 - dp * 4) * uScale, (1.2 + dp) * uScale, '#d6c3a1'); c.restore();
      }
    }

    const lblY = cv.y + 21 * uScale;
    const lblText = lod === 'mid' ? ('💰 ' + formatDuration(cv.remSec)) : ('💰 Caravana • ' + formatDuration(cv.remSec));
    queueOrDrawLabel(c, cv.x, lblY, lblText, '#facc15', 'rgba(42,28,8,0.96)', '#fef08a', true);
  }

  function drawRetaliationPatrol(c, now) {
    let ret = null;
    try {
      if (window.TDS_TRIO && typeof window.TDS_TRIO.getRetaliation === 'function') ret = window.TDS_TRIO.getRetaliation(now);
    } catch (_) {}
    if (!ret) return;
    const src = getSpotById(ret.clanId);
    if (!src) return;
    const dynPoly = getRoutePoly(ret.clanId);
    const route = (dynPoly && dynPoly.pts && dynPoly.pts.length >= 2) ? dynPoly.pts : [CASTLE_POS, src];
    // Caminho reverso: do castelo do barão até Seu Castelo
    const rev = route.slice().reverse();
    const px = src.x + (CASTLE_POS.x - src.x) * ret.progress;
    const py = src.y + (CASTLE_POS.y - src.y) * ret.progress;
    // Se tiver rota, segue os pontos dela
    let rx = px, ry = py, dir = CASTLE_POS.x >= src.x ? 1 : -1;
    if (rev.length >= 2) {
      const cum = [0]; let tot = 0;
      for (let i = 1; i < rev.length; i++) {
        tot += Math.hypot(rev[i].x - rev[i - 1].x, rev[i].y - rev[i - 1].y);
        cum.push(tot);
      }
      const targetD = ret.progress * Math.max(1, tot);
      for (let i = 1; i < rev.length; i++) {
        if (targetD <= cum[i] || i === rev.length - 1) {
          const segLen = Math.max(1, cum[i] - cum[i - 1]);
          const f = clamp((targetD - cum[i - 1]) / segLen, 0, 1);
          rx = rev[i - 1].x + (rev[i].x - rev[i - 1].x) * f;
          ry = rev[i - 1].y + (rev[i].y - rev[i - 1].y) * f;
          dir = rev[i].x >= rev[i - 1].x ? 1 : -1;
          break;
        }
      }
    }
    const z = Math.max(0.16, cam.zoom || 0.50);
    const uScale = getWorldEntityScale(z) / z;
    c.save();
    c.strokeStyle = 'rgba(239,68,68,' + (0.48 + Math.sin(simTime * 5.2) * 0.22).toFixed(2) + ')';
    c.lineWidth = 3.2;
    c.setLineDash([8, 8]);
    c.lineDashOffset = -simTime * 28;
    c.beginPath();
    c.moveTo(rev[0].x, rev[0].y);
    for (let i = 1; i < rev.length; i++) c.lineTo(rev[i].x, rev[i].y);
    c.stroke();
    c.restore();

    c.save();
    castShadow(c, rx, ry + 10 * uScale, 18 * uScale, 6.5 * uScale, 0.35);
    glow(c, rx, ry, 24 * uScale, 'rgba(239,68,68,0.42)', 'rgba(239,68,68,0)');
    c.translate(rx, ry + Math.sin(simTime * 7.5) * 1.6);
    c.scale(dir * uScale, uScale);
    circ(c, 0, 0, 13, '#7f1d1d', '#fca5a5', 2);
    c.fillStyle = '#fef2f2';
    c.font = '700 13px system-ui,sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('⚔', 0, 0.5);
    c.restore();
    queueOrDrawLabel(c, rx, ry - 25 * uScale, '⚠️ [' + ret.clanTag + '] ' + formatDuration(ret.remSec), '#f87171', 'rgba(69,10,10,0.96)', '#fee2e2', true);
  }

  function syncCoordPill(force) {
    if (!coordPillEl) coordPillEl = document.getElementById(COORD_PILL_ID);
    if (!coordPillEl) return;
    const gx = WD ? WD.worldToGrid(cam.x, cam.y).gx : clamp(Math.floor(cam.x / TILE_PX), 0, 99);
    const gy = WD ? WD.worldToGrid(cam.x, cam.y).gy : clamp(Math.floor(cam.y / TILE_PX), 0, 99);
    const bmId = WD ? WD.biomeAt(gx, gy) : 'plains';
    const bmName = (WD && WD.BIOMES && WD.BIOMES[bmId]) ? WD.BIOMES[bmId].name : 'Planície';
    const sig = gx + ',' + gy + '|' + bmId;
    if (!force && sig === lastCoordSig) return;
    lastCoordSig = sig;
    coordPillEl.textContent = '📍 X:' + gx + ' • Y:' + gy + ' • ' + bmName;
  }

  function drawStrategicFarLayer(c, now) {
    const z = Math.max(0.032, cam.zoom || 0.06);
    const inv = 1 / z;
    // Grade macro e zona central (45..55, 45..55)
    c.save();
    c.strokeStyle = 'rgba(217, 178, 74, 0.28)';
    c.lineWidth = 1.4 * inv;
    c.setLineDash([6 * inv, 4 * inv]);
    c.strokeRect(45 * TILE_PX, 45 * TILE_PX, 11 * TILE_PX, 11 * TILE_PX);
    c.restore();

    // Pontos dos recursos (discretos para destacar facções e chefes)
    const dotRes = 2.4 * inv;
    const dotNormal = 4.6 * inv;
    const dotBot = 5.8 * inv;
    const dotBoss = 7.4 * inv;

    for (let i = 0; i < SPOTS.length; i++) {
      const s = SPOTS[i];
      if (s.kind === 'resource') {
        const rv = getTrioRichVein(s.id, now);
        c.fillStyle = rv ? 'rgba(250, 204, 21, 0.92)' : 'rgba(134, 239, 172, 0.36)';
        c.beginPath(); c.arc(s.x, s.y, rv ? dotNormal : dotRes, 0, Math.PI * 2); c.fill();
      } else if (s.kind === 'bot') {
        const isAlly = s.relation === 'ally';
        c.fillStyle = isAlly ? '#3b82f6' : '#ef4444';
        c.strokeStyle = isAlly ? '#dbeafe' : '#1f080a';
        c.lineWidth = 1.4 * inv;
        c.beginPath(); c.arc(s.x, s.y, dotBot, 0, Math.PI * 2); c.fill(); c.stroke();
      } else if (s.isBoss) {
        if (getSpotRespawnAt(s.id) > now) continue;
        glow(c, s.x, s.y, 16 * inv, 'rgba(250, 204, 21, 0.45)', 'rgba(250, 204, 21, 0)');
        c.fillStyle = '#facc15';
        c.strokeStyle = '#78350f';
        c.lineWidth = 1.5 * inv;
        c.beginPath(); c.arc(s.x, s.y, dotBoss, 0, Math.PI * 2); c.fill(); c.stroke();
      } else {
        if (getSpotRespawnAt(s.id) > now) continue;
        c.fillStyle = '#ef4444';
        c.beginPath(); c.arc(s.x, s.y, dotNormal * 0.86, 0, Math.PI * 2); c.fill();
      }
    }

    // Caravana Dourada (ponto amarelo brilhante)
    const cv = getCaravanInfo(now);
    if (cv) {
      glow(c, cv.x, cv.y, 15 * inv, 'rgba(253, 224, 71, 0.5)', 'rgba(253, 224, 71, 0)');
      c.fillStyle = '#fef08a';
      c.strokeStyle = '#b45309';
      c.lineWidth = 1.4 * inv;
      c.beginPath(); c.arc(cv.x, cv.y, dotBoss * 0.9, 0, Math.PI * 2); c.fill(); c.stroke();
    }

    // Trilhas de marchas ativas visíveis na visão estratégica
    for (let i = 0; i < state.marches.length; i++) {
      const m = state.marches[i], info = getMarchMotion(m, now);
      if (info.phase === 'ready') continue;
      c.fillStyle = '#fde047';
      c.beginPath(); c.arc(info.x, info.y, dotNormal, 0, Math.PI * 2); c.fill();
    }

    // Jogador: ponto verde brilhante + anel pulsante + rótulo legível
    const pulse = 0.55 + Math.sin(simTime * 4.2) * 0.3;
    c.save();
    c.strokeStyle = 'rgba(34, 197, 94, ' + pulse.toFixed(2) + ')';
    c.lineWidth = 2.2 * inv;
    c.beginPath(); c.arc(CASTLE_POS.x, CASTLE_POS.y, 12.5 * inv, 0, Math.PI * 2); c.stroke();
    c.fillStyle = '#22c55e';
    c.strokeStyle = '#f0fdf4';
    c.lineWidth = 1.8 * inv;
    c.beginPath(); c.arc(CASTLE_POS.x, CASTLE_POS.y, 8 * inv, 0, Math.PI * 2); c.fill(); c.stroke();
    c.restore();

    const idn = WD ? WD.getPlayerIdentity() : { label: 'Você' };
    drawLabelPill(c, CASTLE_POS.x, CASTLE_POS.y + 18 * inv, '🏰 ' + idn.label + ' (' + CASTLE_POS.gx + ',' + CASTLE_POS.gy + ')', '#4ade80', 'rgba(6, 36, 18, 0.94)', '#dcfce7', true, true);
  }

  function renderCanvas(frameNow) {
    if (!ctx || !canvasEl) return;
    ensureRouteOriginFresh();
    const now = Number.isFinite(frameNow) ? frameNow : Date.now();
    const dn = getDayNightPhase(now);
    const lod = getZoomLod();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#0d1816'; ctx.fillRect(0, 0, viewW, viewH);

    let shX = 0, shY = 0;
    if (cam.shakeTime > 0) {
      const p = cam.shakeTime / Math.max(0.01, cam.shakeDur);
      shX = (Math.random() - 0.5) * 2 * cam.shakeMag * p;
      shY = (Math.random() - 0.5) * 2 * cam.shakeMag * p;
    }

    const visHalfW = (viewW * 0.5) / Math.max(0.03, cam.zoom);
    const visHalfH = (viewH * 0.5) / Math.max(0.03, cam.zoom);
    const minGx = clamp(Math.floor((cam.x - visHalfW) / TILE_PX) - 1, 0, GRID_SIZE - 1);
    const maxGx = clamp(Math.ceil((cam.x + visHalfW) / TILE_PX) + 1, 0, GRID_SIZE - 1);
    const minGy = clamp(Math.floor((cam.y - visHalfH) / TILE_PX) - 1, 0, GRID_SIZE - 1);
    const maxGy = clamp(Math.ceil((cam.y + visHalfH) / TILE_PX) + 1, 0, GRID_SIZE - 1);

    ctx.save();
    ctx.translate(viewW / 2 + shX, viewH / 2 + shY);
    ctx.scale(cam.zoom, cam.zoom); ctx.translate(-cam.x, -cam.y);

    drawMapBackground(ctx, minGx, maxGx, minGy, maxGy, lod);

    if (lod === 'far') {
      drawStrategicFarLayer(ctx, now);
      drawActiveTrails(ctx, now);
      for (let i = 0; i < state.marches.length; i++) {
        const m = state.marches[i], info = getMarchMotion(m, now);
        if (info.phase !== 'ready' && !isGatheringInside(m, info)) drawSquad(ctx, m, info);
      }
      if (dn.tint) {
        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = dn.tint;
        ctx.fillRect(0, 0, viewW, viewH);
        ctx.restore();
      }
      ctx.restore();
      syncCoordPill(false);
      updateCastleArrow();
      return;
    }

    drawRiverAnimation(ctx, minGx, maxGx, minGy, maxGy, lod);
    drawActiveTrails(ctx, now);

    const vis = (WD && WD.provider)
      ? WD.provider.queryViewport({ minGx: minGx - 2, maxGx: maxGx + 2, minGy: minGy - 2, maxGy: maxGy + 2 })
      : { castles: SPOTS.filter((s) => s.kind === 'bot'), spawns: SPOTS.filter((s) => s.kind !== 'bot') };

    for (let i = 0; i < vis.castles.length; i++) {
      if (vis.castles[i].kind === 'bot') drawBotPatrol(ctx, vis.castles[i], now);
    }
    labelQueue = [];
    medallionQueue = [];
    try {
      if (CASTLE_POS.gx >= minGx - 3 && CASTLE_POS.gx <= maxGx + 3 && CASTLE_POS.gy >= minGy - 3 && CASTLE_POS.gy <= maxGy + 3) {
        drawCastle(ctx, lod);
      } else if (hudEl && lastHudPending !== totalPendingLoot()) {
        syncHud(true);
      }
      for (let i = 0; i < vis.spawns.length; i++) {
        const s = vis.spawns[i];
        let m = findMarchForSpot(s.id);
        if (m && m.type === 'intercept') m = null;
        const info = m ? getMarchMotion(m, now) : null;
        if (s.kind === 'resource') drawResourceSpot(ctx, s, m, info, now, lod);
        else drawEnemySpot(ctx, s, m, info, now, lod);
      }
      for (let i = 0; i < vis.castles.length; i++) {
        const cObj = vis.castles[i];
        if (cObj.kind !== 'bot') continue;
        let m = findMarchForSpot(cObj.id);
        if (m && m.type === 'intercept') m = null;
        const info = m ? getMarchMotion(m, now) : null;
        drawBotCastle(ctx, cObj, m, info, now, lod);
      }
      drawSearchHighlight(ctx, now);
      drawCaravan(ctx, now);
      drawInvader(ctx, now);
      drawRetaliationPatrol(ctx, now);
      for (let i = 0; i < state.marches.length; i++) {
        const m = state.marches[i], info = getMarchMotion(m, now);
        if (info.phase !== 'ready' && !isGatheringInside(m, info)) drawSquad(ctx, m, info);
      }
      if (dn.tint) {
        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = dn.tint;
        ctx.fillRect(0, 0, viewW, viewH);
        ctx.restore();
      }
      if (dn.warmAmt > 0.04) {
        drawNightLights(ctx, dn.warmAmt, now, minGx, maxGx, minGy, maxGy);
      }
      const medItems = medallionQueue;
      medallionQueue = null;
      if (lod === 'close') {
        for (let i = 0; i < medItems.length; i++) {
          drawMarchMedallionEntry(ctx, medItems[i]);
        }
      }
      const lblItems = labelQueue;
      labelQueue = null;
      const placedLabels = [];
      for (let i = 0; i < lblItems.length; i++) {
        const it = lblItems[i];
        if (it.kind === 'bar') {
          drawBar(ctx, it.x, it.y, it.w, it.h, it.ratio, it.fill, it.trailRatio);
        } else if (it.kind === 'bossbar') {
          drawBossHpBar(ctx, it.x, it.y, it.w, it.h, it.ratio, it.hasRally);
        } else {
          let labelY = it.y;
          if (lod !== 'close' && !it.noClamp) {
            const rawZoom = cam.zoom || 0.5;
            const inv = rawZoom < 0.25
              ? clamp(0.88 / Math.max(0.032, rawZoom), 1, 28)
              : clamp(0.84 / Math.max(0.16, rawZoom), 0.95, 4.6);
            ctx.save();
            ctx.font = '700 ' + (it.small ? 11.5 : 12.5) + 'px "Inter", system-ui, sans-serif';
            const halfW = (ctx.measureText(it.text).width + 16) * inv * 0.5;
            ctx.restore();
            const halfH = (it.small ? 21 : 23) * inv * 0.5;
            for (let attempt = 0; attempt < 5; attempt++) {
              const collision = placedLabels.some((p) =>
                Math.abs(it.x - p.x) < halfW + p.halfW + 7 / Math.max(0.16, rawZoom) &&
                Math.abs(labelY - p.y) < halfH + p.halfH + 4 / Math.max(0.16, rawZoom)
              );
              if (!collision) break;
              labelY -= (halfH * 2 + 7 / Math.max(0.16, rawZoom));
            }
            placedLabels.push({ x: it.x, y: labelY, halfW, halfH });
          }
          drawLabelPill(ctx, it.x, labelY, it.text, it.border, it.bg, it.textColor, it.small, it.noClamp, it.opts);
        }
      }
    } finally {
      labelQueue = null;
      medallionQueue = null;
    }
    if (lod === 'close') drawVfxAndAtmosphere(ctx);
    ctx.restore();

    const vRad = Math.max(viewW, viewH) * 0.72;
    const vig = ctx.createRadialGradient(viewW / 2, viewH / 2, vRad * 0.45, viewW / 2, viewH / 2, vRad);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(0.82, 'rgba(10,18,24,0.16)');
    vig.addColorStop(1, 'rgba(6,12,18,0.46)');
    ctx.fillStyle = vig; ctx.fillRect(0, 0, viewW, viewH);

    syncCoordPill(false);
    updateCastleArrow();
  }

  // =========================================================
  // LOOP 60 FPS, RESIZE & UI
  // =========================================================
  const isWorldTabActive = () => {
    const t = document.getElementById('tab-world');
    return !!(t && t.classList.contains('active'));
  };
  function syncWorldBodyClass() {
    if (!document.body || !document.body.classList) return;
    document.body.classList.toggle(WORLD_BODY_CLS, isWorldTabActive());
  }
  function resizeCanvas() {
    if (!frameEl || !canvasEl) return;
    const rect = frameEl.getBoundingClientRect();
    const w = Math.max(240, Math.round(rect.width || 360));
    const h = Math.max(320, Math.round(rect.height || 500));
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (w !== viewW || h !== viewH || canvasEl.width !== Math.round(w * dpr) || canvasEl.height !== Math.round(h * dpr)) {
      viewW = w; viewH = h;
      canvasEl.width = Math.round(w * dpr); canvasEl.height = Math.round(h * dpr);
      clampCamera();
    }
  }
  function stopLoop() {
    if (rafId !== null && typeof window.cancelAnimationFrame === 'function') window.cancelAnimationFrame(rafId);
    rafId = null; lastFrameTs = 0;
  }
  function ensureLoop() {
    if (rafId !== null || typeof window.requestAnimationFrame !== 'function') return;
    if (document.hidden || !isWorldTabActive()) return;
    const step = (ts) => {
      rafId = null;
      if (document.hidden || !isWorldTabActive()) { lastFrameTs = 0; return; }
      const dt = lastFrameTs > 0 ? Math.min(0.05, Math.max(0.001, (ts - lastFrameTs) / 1000)) : 0.016;
      lastFrameTs = ts; simTime += dt;
      const frameNow = Date.now();
      updateSimulation(dt, frameNow); renderCanvas(frameNow);
      rafId = window.requestAnimationFrame(step);
    };
    rafId = window.requestAnimationFrame(step);
  }
  function removeLegacyNodes() {
    ['ts-we-root', 'ts-we-map-layer', 'ts-we-strip'].forEach((id) => {
      const el = document.getElementById(id); if (el && el.parentNode) el.parentNode.removeChild(el);
    });
  }

  function injectStyles() {
    const old = document.getElementById(STYLE_ID); if (old && old.parentNode) old.parentNode.removeChild(old);
    const style = document.createElement('style'); style.id = STYLE_ID;
    style.textContent = [
      /* Mais altura útil para o Mapa 2D e espaço inferior limpo na aba Mundo */
      'body.' + WORLD_BODY_CLS + ' #tab-world { padding-bottom: calc(var(--ts-nav-h, calc(64px + env(safe-area-inset-bottom, 0px))) + 88px) !important; }',
      'body.' + WORLD_BODY_CLS + ' #tab-world > .section-title { margin: 2px 0 6px !important; font-size: 0.96rem !important; }',
      '#world-frame.ts-we-engine-active {',
      '  position: relative !important; width: 100% !important;',
      '  height: clamp(430px, 68dvh, 660px) !important; max-height: calc(100dvh - 190px) !important;',
      '  aspect-ratio: auto !important; overflow: hidden !important; background: #14221a !important;',
      '}',
      '#world-frame.ts-we-engine-active > .map-bg, #world-frame.ts-we-engine-active > #world-fx-canvas,',
      '#world-frame.ts-we-engine-active > .march-svg, #world-frame.ts-we-engine-active > .march-hud {',
      '  display: none !important; visibility: hidden !important; opacity: 0 !important; pointer-events: none !important;',
      '}',
      /* Reposiciona Online / Eventos / Aliança / Ranking em barra horizontal compacta fora do mapa na aba Mundo */
      'body.' + WORLD_BODY_CLS + ' #tdso-fab, body.' + WORLD_BODY_CLS + ' #ts-lo-btn,',
      'body.' + WORLD_BODY_CLS + ' #ts-al-btn, body.' + WORLD_BODY_CLS + ' #ts-rg-btn {',
      '  top: auto !important; right: auto !important;',
      '  bottom: calc(var(--ts-nav-h, calc(64px + env(safe-area-inset-bottom, 0px))) + 44px) !important;',
      '  width: calc(min(100vw, 620px) / 4 - 7px) !important; height: 28px !important;',
      '  padding: 0 4px !important; font-size: 9.8px !important; line-height: 1 !important;',
      '  display: inline-flex !important; align-items: center !important; justify-content: center !important;',
      '  gap: 3px !important; white-space: nowrap !important; overflow: hidden !important;',
      '  text-overflow: ellipsis !important; box-sizing: border-box !important; transform: none !important;',
      '  border-radius: 999px !important; box-shadow: 0 3px 10px rgba(0,0,0,0.48) !important;',
      '}',
      'body.' + WORLD_BODY_CLS + ' #tdso-fab { left: calc(50% - min(50vw, 310px) + 6px) !important; }',
      'body.' + WORLD_BODY_CLS + ' #ts-lo-btn { left: calc(50% - min(25vw, 155px) + 3px) !important; }',
      'body.' + WORLD_BODY_CLS + ' #ts-al-btn { left: calc(50% + 2px) !important; }',
      'body.' + WORLD_BODY_CLS + ' #ts-rg-btn { left: calc(50% + min(25vw, 155px) + 1px) !important; }',
      'body.' + WORLD_BODY_CLS + '.tdso-modal-open #tdso-fab, body.' + WORLD_BODY_CLS + '.tdso-modal-open #ts-lo-btn,',
      'body.' + WORLD_BODY_CLS + '.tdso-modal-open #ts-al-btn, body.' + WORLD_BODY_CLS + '.tdso-modal-open #ts-rg-btn {',
      '  visibility: hidden !important; pointer-events: none !important;',
      '}',

      '#' + STAGE_ID + ' { position: absolute; inset: 0; z-index: 20; border-radius: inherit; overflow: hidden; background: #14221a; user-select: none; -webkit-user-select: none; }',
      '#' + CANVAS_ID + ' { display: block; width: 100%; height: 100%; touch-action: none; cursor: grab; }',
      '#' + CANVAS_ID + ':active { cursor: grabbing; }',
      '#' + HUD_ID + ' { position: absolute; top: 6px; left: 6px; right: 6px; z-index: 26; display: flex; flex-wrap: nowrap; align-items: center; justify-content: space-between; gap: 4px; padding: 5px 6px; border-radius: 10px; background: rgba(10,16,28,0.9); backdrop-filter: blur(6px); border: 1px solid rgba(217,178,74,0.55); box-shadow: 0 4px 12px rgba(0,0,0,0.48); font: 700 clamp(8.6px, 2.5vw, 10px)/1.1 "Inter", system-ui, sans-serif; color: #f8e5a8; overflow: hidden; }',
      '.ts-we-hud-left { display: flex; align-items: center; gap: clamp(3px, 1.3vw, 6px); flex: 1 1 auto; min-width: 0; white-space: nowrap; overflow: hidden; }',
      '.ts-we-hud-pill { color: #e2e8f0; font-variant-numeric: tabular-nums; display: inline-flex; align-items: center; gap: 2px; white-space: nowrap; flex-shrink: 0; }',
      '.ts-we-hud-pill.energy { color: #fde68a; }',
      '.ts-we-hud-pill.energy.low { color: #fca5a5; }',
      '.ts-we-hud-right { display: flex; align-items: center; gap: 3px; flex-shrink: 0; white-space: nowrap; }',
      '.ts-we-hbtn { border: 1px solid rgba(254,240,138,0.68); border-radius: 8px; padding: 4px clamp(5px, 1.7vw, 7px); cursor: pointer; white-space: nowrap; flex-shrink: 0; font: 700 clamp(8.3px, 2.35vw, 9.6px)/1 "Inter", system-ui, sans-serif; color: #1b1304; background: linear-gradient(180deg,#fde047,#ca8a04); font-variant-numeric: tabular-nums; }',
      '.ts-we-hbtn:active { transform: scale(0.95); }',
      '.ts-we-hbtn.green { background: linear-gradient(180deg,#4ade80,#16a34a); border-color: #bbf7d0; color: #052e16; }',
      '#' + CONTROLS_ID + ' { position: absolute; top: 46px; right: 7px; z-index: 27; display: flex; flex-direction: column; gap: 5px; pointer-events: auto; }',
      '#' + INV_ALERT_ID + ' { position: absolute; top: 41px; left: 7px; right: 7px; z-index: 28; display: none; align-items: center; justify-content: space-between; gap: 6px; padding: 5px 8px; border-radius: 9px; background: linear-gradient(90deg, rgba(127,29,29,0.95), rgba(69,10,10,0.95)); border: 1.5px solid #f87171; color: #fee2e2; font: 800 10px/1.15 "Inter", system-ui, sans-serif; box-shadow: 0 4px 14px rgba(239,68,68,0.45); animation: tsWeInvPulse 1.4s ease-in-out infinite; }',
      '#' + CARAVAN_ALERT_ID + ' { position: absolute; top: 41px; left: 7px; right: 7px; z-index: 28; display: none; align-items: center; justify-content: space-between; gap: 6px; padding: 4px 8px; border-radius: 9px; background: linear-gradient(90deg, rgba(120,53,15,0.94), rgba(69,26,3,0.94)); border: 1.5px solid #facc15; color: #fef08a; font: 800 9.8px/1.15 "Inter", system-ui, sans-serif; box-shadow: 0 4px 14px rgba(250,204,21,0.3); }',
      '#' + STAGE_ID + '.ts-we-inv-on #' + CARAVAN_ALERT_ID + ' { top: 72px; }',
      '#ts-we-trio-alert { position: absolute; bottom: 10px; left: 8px; right: 204px; z-index: 27; display: none; flex-wrap: wrap; align-items: center; gap: 4px; pointer-events: none; font-family: "Inter", system-ui, sans-serif; }',
      '.ts-we-trio-pill { pointer-events: auto; display: inline-flex; align-items: center; gap: 4px; padding: 3px 8px; border-radius: 999px; font: 800 9.4px/1.15 "Inter", system-ui, sans-serif; background: rgba(15,23,42,0.92); border: 1px solid rgba(250,204,21,0.65); color: #fef08a; box-shadow: 0 4px 12px rgba(0,0,0,0.52); cursor: pointer; white-space: nowrap; font-variant-numeric: tabular-nums; }',
      '.ts-we-trio-pill.ret { background: linear-gradient(90deg,rgba(127,29,29,0.96),rgba(69,10,10,0.96)); border-color: #f87171; color: #fee2e2; animation: tsWeInvPulse 1.4s ease-in-out infinite; }',
      '.ts-we-trio-pill.host { background: rgba(67,20,7,0.94); border-color: #fb923c; color: #fed7aa; }',
      '.ts-we-trio-pill.streak { background: rgba(66,42,10,0.94); border-color: #facc15; color: #fde047; }',
      '.ts-we-hostbox { padding: 7px 9px; border-radius: 10px; background: rgba(45,14,18,0.88); border: 1px solid rgba(251,146,60,0.55); display: flex; flex-direction: column; gap: 4px; font-size: 10.2px; color: #ffedd5; }',
      '.ts-we-hostbar { height: 8px; border-radius: 999px; background: rgba(15,23,42,0.92); border: 1px solid rgba(251,146,60,0.45); overflow: hidden; }',
      '.ts-we-hostfill { height: 100%; background: linear-gradient(90deg,#f59e0b,#dc2626); transition: width 0.25s; }',
      '.ts-we-cav-btn { flex-shrink: 0; border: 1px solid #fef08a; border-radius: 7px; padding: 3px 8px; background: linear-gradient(180deg,#facc15,#ca8a04); color: #1c1204; font: 800 9.4px/1 system-ui, sans-serif; cursor: pointer; }',
      '.ts-we-cav-btn:active { transform: scale(0.95); }',
      '.ts-we-affbox { padding: 7px 9px; border-radius: 10px; background: rgba(15,23,42,0.88); border: 1px solid rgba(250,204,21,0.4); display: flex; flex-direction: column; gap: 3px; font-size: 10.2px; color: #e2e8f0; }',
      '.ts-we-affbox.has-combo { border-color: #facc15; background: linear-gradient(180deg, rgba(66,42,10,0.6), rgba(15,23,42,0.92)); }',
      '.ts-we-bossbox { padding: 8px 9px; border-radius: 10px; background: rgba(45,14,18,0.88); border: 1px solid rgba(248,113,113,0.55); display: flex; flex-direction: column; gap: 5px; font-size: 10.5px; color: #fee2e2; }',
      '.ts-we-bhbar { position: relative; height: 9px; border-radius: 999px; background: rgba(15,23,42,0.9); border: 1px solid rgba(248,113,113,0.5); overflow: hidden; }',
      '.ts-we-bhfill { height: 100%; background: linear-gradient(90deg,#dc2626,#f97316); }',
      '.ts-we-bhtick { position: absolute; top: 0; bottom: 0; width: 1.5px; background: rgba(254,240,138,0.82); }',
      '@keyframes tsWeInvPulse { 0%,100% { border-color: #f87171; } 50% { border-color: #fde047; } }',
      '.ts-we-inv-txt { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-variant-numeric: tabular-nums; }',
      '.ts-we-inv-btn { flex-shrink: 0; border: 1px solid #fecaca; border-radius: 7px; padding: 4px 9px; background: #dc2626; color: #fff; font: 800 9.6px/1 system-ui, sans-serif; cursor: pointer; }',
      '.ts-we-inv-btn:active { transform: scale(0.95); }',
      '#' + STAGE_ID + '.ts-we-inv-on #' + TRACKER_ID + ' { top: 76px; }',
      '#' + STAGE_ID + '.ts-we-inv-on #' + CONTROLS_ID + ' { top: 78px; }',
      '#' + STAGE_ID + '.ts-we-cav-on:not(.ts-we-inv-on) #' + TRACKER_ID + ' { top: 72px; }',
      '#' + STAGE_ID + '.ts-we-cav-on:not(.ts-we-inv-on) #' + CONTROLS_ID + ' { top: 74px; }',
      '#' + STAGE_ID + '.ts-we-inv-on.ts-we-cav-on #' + TRACKER_ID + ' { top: 102px; }',
      '#' + STAGE_ID + '.ts-we-inv-on.ts-we-cav-on #' + CONTROLS_ID + ' { top: 104px; }',
      '.ts-we-cbtn.warn { background: rgba(127,29,29,0.92); border-color: #f87171; color: #fef08a; font-size: 13px; }',
      '.ts-we-cbtn.daybtn { font-size: 8px; line-height: 1; font-weight: 800; letter-spacing: -0.02em; flex-direction: column; gap: 1px; color: #fde68a; border-color: rgba(250,204,21,0.7); }',
      '.ts-we-cbtn.daybtn .d-ico { font-size: 12px; line-height: 1; }',
      '.ts-we-cbtn.daybtn.is-day { background: rgba(30,41,59,0.92); border-color: #fde047; color: #fef08a; }',
      '.ts-we-arc-layer { position: fixed; inset: 0; pointer-events: none; z-index: 1000020; overflow: hidden; }',
      '.ts-we-arc-dot { position: fixed; width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center; font-size: 12px; line-height: 1; background: rgba(10,15,28,0.9); border: 1.5px solid #facc15; box-shadow: 0 3px 10px rgba(0,0,0,0.55); will-change: transform, opacity; }',
      '@keyframes tsWeResPulse { 0% { transform: scale(1); box-shadow: 0 0 0 0 rgba(250,204,21,0.0); } 45% { transform: scale(1.18); box-shadow: 0 0 12px 2px rgba(250,204,21,0.65); } 100% { transform: scale(1); box-shadow: 0 0 0 0 rgba(250,204,21,0.0); } }',
      '.ts-we-res-pulse { animation: tsWeResPulse 0.3s ease-out !important; }',
      '#' + TRACKER_ID + ' { position: absolute; top: 44px; left: 7px; z-index: 26; width: 152px; max-width: calc(55% - 18px); display: none; flex-direction: column; gap: 4px; pointer-events: none; font-family: "Inter", system-ui, sans-serif; }',
      '#' + TRACKER_ID + '.collapsed { width: auto; max-width: calc(68% - 14px); }',
      '.ts-we-tr-head { pointer-events: auto; cursor: pointer; align-self: flex-start; display: inline-flex; align-items: center; gap: 4px; padding: 4px 8px; border-radius: 999px; background: rgba(10,16,28,0.92); border: 1px solid rgba(217,178,74,0.68); color: #fde68a; font: 800 9.6px/1 system-ui, sans-serif; letter-spacing: 0.02em; font-variant-numeric: tabular-nums; box-shadow: 0 3px 8px rgba(0,0,0,0.48); white-space: nowrap; }',
      '.ts-we-tr-head:active { transform: scale(0.96); }',
      '.ts-we-tr-head.compact { padding: 5px 10px; border-color: rgba(250,204,21,0.82); color: #fef3c7; }',
      '.ts-we-tr-item { pointer-events: auto; width: 100%; display: flex; flex-direction: column; gap: 3px; padding: 5px 7px; border-radius: 9px; text-align: left; cursor: pointer; background: rgba(10,16,28,0.9); backdrop-filter: blur(5px); border: 1px solid rgba(217,178,74,0.52); color: #f8fafc; box-shadow: 0 4px 12px rgba(0,0,0,0.52); }',
      '.ts-we-tr-item:active { transform: scale(0.96); }',
      '.ts-we-tr-item.raid { border-color: rgba(248,113,113,0.68); }',
      '.ts-we-tr-item.ret { border-color: rgba(74,222,128,0.68); }',
      '.ts-we-tr-row { display: flex; align-items: center; justify-content: space-between; gap: 4px; min-width: 0; font-size: 9.8px; line-height: 1.1; }',
      '.ts-we-tr-name { font-weight: 700; color: #fef3c7; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }',
      '.ts-we-tr-status { font-weight: 800; font-size: 8.8px; padding: 1.5px 5px; border-radius: 999px; background: rgba(250,204,21,0.18); color: #fde047; white-space: nowrap; flex-shrink: 0; }',
      '.ts-we-tr-item.raid .ts-we-tr-status { background: rgba(239,68,68,0.24); color: #fecaca; }',
      '.ts-we-tr-item.ret .ts-we-tr-status { background: rgba(34,197,94,0.22); color: #bbf7d0; }',
      '.ts-we-tr-time { font-variant-numeric: tabular-nums; font-weight: 700; font-size: 9.5px; color: #e2e8f0; }',
      '.ts-we-tr-bar { width: 100%; height: 4px; border-radius: 999px; background: rgba(255,255,255,0.14); overflow: hidden; }',
      '.ts-we-tr-fill { height: 100%; background: linear-gradient(90deg,#facc15,#4ade80); }',
      '.ts-we-tr-item.raid .ts-we-tr-fill { background: linear-gradient(90deg,#f97316,#ef4444); }',
      '.ts-we-tr-item.ret .ts-we-tr-fill { background: linear-gradient(90deg,#22c55e,#86efac); }',
      '#' + ARROW_ID + ' { position: absolute; left: 0; top: 0; z-index: 27; display: none; align-items: center; gap: 5px; padding: 5px 10px 5px 7px; border-radius: 999px; background: rgba(10,16,28,0.93); backdrop-filter: blur(5px); border: 1.5px solid rgba(250,204,21,0.88); color: #fef3c7; font: 800 10px/1 "Inter", system-ui, sans-serif; box-shadow: 0 5px 16px rgba(0,0,0,0.65); cursor: pointer; white-space: nowrap; transform: translate(-50%, -50%); }',
      '#' + ARROW_ID + ':active { opacity: 0.85; }',
      '.ts-we-ha-icon { display: inline-flex; align-items: center; justify-content: center; width: 16px; height: 16px; border-radius: 50%; background: rgba(250,204,21,0.22); color: #fde047; font-size: 10px; line-height: 1; transition: transform 0.08s linear; }',
      '.ts-we-cbtn { width: 32px; height: 32px; border-radius: 9px; padding: 0; cursor: pointer; display: grid; place-items: center; background: rgba(11,18,32,0.9); color: #fef3c7; border: 1px solid rgba(217,178,74,0.6); font: 700 15px/1 system-ui, sans-serif; box-shadow: 0 3px 10px rgba(0,0,0,0.55); }',
      '.ts-we-cbtn:active { transform: scale(0.92); }',
      '#' + SEARCH_BTN_ID + ' { position: absolute; right: 8px; bottom: 10px; z-index: 27; width: 38px; height: 38px; border-radius: 50%; padding: 0; cursor: pointer; display: grid; place-items: center; pointer-events: auto; background: linear-gradient(145deg, rgba(28,39,62,0.95), rgba(10,16,28,0.96)); border: 1.5px solid rgba(217,178,74,0.82); color: #fef3c7; font-size: 17px; line-height: 1; box-shadow: 0 5px 16px rgba(0,0,0,0.62); }',
      '#' + SEARCH_BTN_ID + ':active { transform: scale(0.92); }',
      '#' + SEARCH_BTN_ID + '.open { border-color: #fde047; box-shadow: 0 0 0 3px rgba(250,204,21,0.28), 0 5px 16px rgba(0,0,0,0.68); }',
      '#' + SEARCH_PANEL_ID + ' { position: absolute; right: 8px; bottom: 56px; z-index: 30; width: min(334px, calc(100% - 16px)); max-height: min(326px, calc(100% - 140px)); display: none; flex-direction: column; overflow: hidden; border-radius: 14px; background: linear-gradient(180deg, rgba(19,29,48,0.97), rgba(10,16,28,0.98)); backdrop-filter: blur(8px); border: 1.5px solid rgba(217,178,74,0.78); box-shadow: 0 14px 36px rgba(0,0,0,0.78); color: #f1f5f9; font-family: "Inter", system-ui, sans-serif; }',
      '.ts-we-sp-head { flex-shrink: 0; display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 8px 10px; background: rgba(14,22,38,0.95); border-bottom: 1px solid rgba(217,178,74,0.28); }',
      '.ts-we-sp-head strong { font: 700 12.5px/1.1 "Cinzel", Georgia, serif; color: #fef3c7; }',
      '.ts-we-sp-close { width: 24px; height: 24px; border-radius: 50%; border: 1px solid rgba(255,255,255,0.22); background: rgba(255,255,255,0.08); color: #f8fafc; font-size: 12px; cursor: pointer; line-height: 1; }',
      '.ts-we-sp-tabs { flex-shrink: 0; display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; padding: 7px 8px; border-bottom: 1px solid rgba(255,255,255,0.08); background: rgba(10,16,28,0.6); }',
      '.ts-we-sp-tab { border: 1px solid rgba(217,178,74,0.28); background: rgba(255,255,255,0.05); color: #cbd5e1; border-radius: 8px; padding: 6px 3px; font: 700 9.6px/1.1 "Inter", system-ui, sans-serif; cursor: pointer; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }',
      '.ts-we-sp-tab.active { background: linear-gradient(180deg, #facc15, #ca8a04); color: #171204; border-color: #fef08a; }',
      '.ts-we-sp-list { flex: 1 1 auto; min-height: 0; overflow-y: auto; -webkit-overflow-scrolling: touch; padding: 8px; display: flex; flex-direction: column; gap: 6px; }',
      '.ts-we-sp-item { display: flex; align-items: center; gap: 8px; padding: 7px 8px; border-radius: 10px; background: rgba(255,255,255,0.05); border: 1px solid rgba(217,178,74,0.22); }',
      '.ts-we-sp-item.ally { border-color: rgba(96,165,250,0.45); background: rgba(37,99,235,0.1); }',
      '.ts-we-sp-item.rival { border-color: rgba(248,113,113,0.4); background: rgba(185,28,28,0.08); }',
      '.ts-we-sp-ico { width: 30px; height: 30px; border-radius: 8px; display: grid; place-items: center; font-size: 16px; background: rgba(10,16,28,0.8); border: 1px solid rgba(217,178,74,0.34); flex-shrink: 0; }',
      '.ts-we-sp-info { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 2px; }',
      '.ts-we-sp-name { font: 700 11px/1.15 "Inter", system-ui, sans-serif; color: #fef3c7; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }',
      '.ts-we-sp-meta { font: 600 9.6px/1.15 "Inter", system-ui, sans-serif; color: #94a3b8; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-variant-numeric: tabular-nums; }',
      '.ts-we-sp-meta.ally { color: #93c5fd; }',
      '.ts-we-sp-meta.busy { color: #fde68a; }',
      '.ts-we-sp-meta.wait { color: #fca5a5; }',
      '.ts-we-sp-acts { display: flex; flex-direction: column; gap: 3px; flex-shrink: 0; }',
      '.ts-we-sp-loc { border: 1px solid #fef08a; border-radius: 7px; padding: 4px 8px; background: linear-gradient(180deg, #facc15, #ca8a04); color: #171204; font: 800 9.6px/1 "Inter", system-ui, sans-serif; cursor: pointer; white-space: nowrap; }',
      '.ts-we-sp-open { border: 1px solid rgba(217,178,74,0.45); border-radius: 7px; padding: 3px 8px; background: rgba(255,255,255,0.08); color: #fde68a; font: 700 9px/1 "Inter", system-ui, sans-serif; cursor: pointer; white-space: nowrap; }',
      '.ts-we-sp-loc:active, .ts-we-sp-open:active { transform: scale(0.95); }',
      '#' + OVERLAY_ID + ' { position: fixed; inset: 0; z-index: 1000004; display: none; align-items: center; justify-content: center; padding: 12px; background: rgba(3,7,18,0.8); backdrop-filter: blur(4px); }',
      '.ts-we-modal { width: 100%; max-width: 412px; max-height: calc(100dvh - 24px); overflow-y: auto; -webkit-overflow-scrolling: touch; background: linear-gradient(180deg,#162033,#0c1320); border: 1.5px solid rgba(217,178,74,0.72); border-radius: 16px; color: #f1f5f9; box-shadow: 0 18px 46px rgba(0,0,0,0.82); font-family: "Inter", system-ui, sans-serif; }',
      '.ts-we-mhead { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 11px 13px; border-bottom: 1px solid rgba(217,178,74,0.26); position: sticky; top: 0; z-index: 2; background: rgba(20,29,46,0.96); backdrop-filter: blur(6px); }',
      '.ts-we-mhead-l { display: flex; align-items: center; gap: 7px; min-width: 0; }',
      '.ts-we-mhead h3 { margin: 0; font: 700 14.5px/1.2 "Cinzel", Georgia, serif; color: #fef3c7; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }',
      '.ts-we-back { border: 1px solid rgba(217,178,74,0.45); background: rgba(255,255,255,0.06); color: #fde68a; border-radius: 8px; padding: 4px 8px; font: 700 11px/1 system-ui, sans-serif; cursor: pointer; flex-shrink: 0; }',
      '.ts-we-close { width: 30px; height: 30px; flex-shrink: 0; border-radius: 50%; border: 1px solid rgba(255,255,255,0.22); background: rgba(255,255,255,0.08); color: #f8fafc; font-size: 14px; cursor: pointer; }',
      '.ts-we-mbody { padding: 12px 13px 14px; display: flex; flex-direction: column; gap: 10px; font-size: 12px; }',
      '.ts-we-statbox { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; }',
      '.ts-we-stat { background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.1); border-radius: 10px; padding: 7px 9px; display: flex; flex-direction: column; gap: 2px; }',
      '.ts-we-stat span { font-size: 9.5px; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.04em; }',
      '.ts-we-stat strong { font-size: 13.5px; color: #fef3c7; font-variant-numeric: tabular-nums; }',
      /* Cartão de Alvo (Step 1) */
      '.ts-we-tcard { display: flex; align-items: center; gap: 11px; padding: 10px; border-radius: 12px; background: linear-gradient(135deg, rgba(217,178,74,0.12), rgba(15,23,42,0.72)); border: 1px solid rgba(217,178,74,0.34); }',
      '.ts-we-tcard.raid { background: linear-gradient(135deg, rgba(239,68,68,0.14), rgba(15,23,42,0.76)); border-color: rgba(248,113,113,0.4); }',
      '.ts-we-ticon { width: 48px; height: 48px; border-radius: 12px; display: grid; place-items: center; font-size: 25px; flex-shrink: 0; background: rgba(15,23,42,0.8); border: 1px solid rgba(217,178,74,0.42); }',
      '.ts-we-tinfo { min-width: 0; flex: 1; display: flex; flex-direction: column; gap: 3px; }',
      '.ts-we-tname { font: 700 13.5px/1.2 "Cinzel", Georgia, serif; color: #fef3c7; display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }',
      '.ts-we-lvpill { font: 800 9.5px/1 system-ui, sans-serif; padding: 2px 6px; border-radius: 999px; background: rgba(250,204,21,0.18); border: 1px solid rgba(250,204,21,0.5); color: #fde68a; }',
      '.ts-we-lvpill.raid { background: rgba(239,68,68,0.2); border-color: rgba(248,113,113,0.55); color: #fecaca; }',
      '.ts-we-tsub { font-size: 11px; color: #cbd5e1; }',
      '.ts-we-energy-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 7px 10px; border-radius: 10px; background: rgba(250,204,21,0.08); border: 1px solid rgba(250,204,21,0.28); font-size: 11.5px; }',
      '.ts-we-energy-row strong { color: #fde047; font-variant-numeric: tabular-nums; }',
      '.ts-we-energy-pill { font-size: 10.5px; color: #cbd5e1; font-variant-numeric: tabular-nums; }',
      '.ts-we-loot-box { display: flex; flex-direction: column; gap: 6px; }',
      '.ts-we-sec-lbl { font: 800 10px/1 system-ui, sans-serif; color: #cbd5e1; text-transform: uppercase; letter-spacing: 0.06em; display: flex; justify-content: space-between; align-items: center; }',
      '.ts-we-loot-row { display: flex; flex-wrap: wrap; gap: 6px; }',
      '.ts-we-chip { display: inline-flex; align-items: center; gap: 4px; padding: 5px 9px; border-radius: 999px; background: rgba(255,255,255,0.07); border: 1px solid rgba(217,178,74,0.34); font: 700 11.5px/1 system-ui, sans-serif; color: #fef3c7; font-variant-numeric: tabular-nums; }',
      '.ts-we-chip.live { background: rgba(34,197,94,0.16); border-color: rgba(74,222,128,0.5); color: #bbf7d0; font-size: 10.5px; }',
      /* Seleção de Heróis (Step 2) */
      '.ts-we-hslots { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; }',
      '.ts-we-hslot { display: flex; align-items: center; gap: 8px; padding: 8px 9px; border-radius: 11px; text-align: left; cursor: pointer; background: rgba(255,255,255,0.05); border: 1.5px solid rgba(217,178,74,0.32); color: #f1f5f9; width: 100%; }',
      '.ts-we-hslot.active { border-color: #facc15; background: rgba(250,204,21,0.14); }',
      '.ts-we-hslot.empty { border-style: dashed; opacity: 0.85; }',
      '.ts-we-hava { width: 32px; height: 32px; border-radius: 9px; display: grid; place-items: center; font-size: 17px; background: rgba(15,23,42,0.85); border: 1px solid rgba(255,255,255,0.18); flex-shrink: 0; }',
      '.ts-we-htxt { min-width: 0; display: flex; flex-direction: column; gap: 1px; }',
      '.ts-we-hrole { font-size: 9px; text-transform: uppercase; letter-spacing: 0.04em; color: #94a3b8; }',
      '.ts-we-hname { font: 700 11.5px/1.15 system-ui, sans-serif; color: #fef3c7; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }',
      '.ts-we-hbon { font: 700 9.8px/1.1 system-ui, sans-serif; color: #86efac; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }',
      '.ts-we-hpicker { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; padding: 8px; border-radius: 11px; background: rgba(9,14,26,0.94); border: 1px solid rgba(217,178,74,0.38); max-height: 215px; overflow-y: auto; -webkit-overflow-scrolling: touch; }',
      '.ts-we-hopt { display: flex; align-items: center; gap: 6px; padding: 6px 7px; border-radius: 9px; cursor: pointer; text-align: left; background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.14); color: #e2e8f0; min-width: 0; }',
      '.ts-we-hopt.selected { border-color: #facc15; background: rgba(250,204,21,0.18); }',
      '.ts-we-hopt.in-other { border-color: rgba(96,165,250,0.45); }',
      '.ts-we-hopt-meta { min-width: 0; flex: 1; display: flex; flex-direction: column; gap: 1px; }',
      '.ts-we-hopt-meta strong { font-size: 10.6px; color: #fef3c7; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; display: flex; align-items: center; gap: 4px; }',
      '.ts-we-hopt-meta span { font-size: 9.2px; color: #86efac; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }',
      '.ts-we-htier { display: inline-flex; align-items: center; justify-content: center; padding: 1px 4px; border-radius: 4px; font: 900 8px/1.15 "Inter", system-ui, sans-serif; border: 1px solid currentColor; background: rgba(15,23,42,0.9); flex-shrink: 0; }',
      '.ts-we-htier.prismatic { background: linear-gradient(120deg,#991b1b,#9333ea,#0284c7); color: #fffbeb; border-color: #fde047; }',
      '.ts-we-hopt.clear { grid-column: 1 / -1; justify-content: center; color: #fca5a5; border-color: rgba(248,113,113,0.32); font: 700 10.5px/1 system-ui, sans-serif; padding: 7px; }',
      /* Presets e Sliders de Tropas */
      '.ts-we-presets { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 6px; }',
      '.ts-we-pbtn { padding: 7px 6px; border-radius: 8px; cursor: pointer; background: rgba(255,255,255,0.06); border: 1px solid rgba(217,178,74,0.42); color: #fde68a; font: 700 10.8px/1 system-ui, sans-serif; }',
      '.ts-we-pbtn.active { background: rgba(250,204,21,0.22); border-color: #facc15; color: #fef9c3; }',
      '.ts-we-pbtn:active { transform: scale(0.96); }',
      '.ts-we-tlist { display: flex; flex-direction: column; gap: 7px; }',
      '.ts-we-trow { padding: 7px 9px; border-radius: 10px; background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.09); display: flex; flex-direction: column; gap: 4px; }',
      '.ts-we-trow-head { display: flex; align-items: center; justify-content: space-between; font-size: 11.5px; }',
      '.ts-we-trow-head strong { font-variant-numeric: tabular-nums; color: #fef3c7; }',
      '.ts-we-tctrl { display: flex; align-items: center; gap: 6px; }',
      '.ts-we-tctrl input[type="range"] { flex: 1; accent-color: #eab308; min-width: 0; }',
      '.ts-we-step { width: 26px; height: 24px; border-radius: 6px; border: 1px solid rgba(217,178,74,0.38); background: rgba(255,255,255,0.07); color: #fde68a; font: 800 13px/1 system-ui, sans-serif; cursor: pointer; padding: 0; flex-shrink: 0; }',
      '.ts-we-step:disabled { opacity: 0.35; cursor: not-allowed; }',
      /* Indicador Tático e Métricas */
      '.ts-we-tactical { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 10px; border-radius: 10px; font: 800 12px/1.15 system-ui, sans-serif; border: 1.5px solid transparent; }',
      '.ts-we-tactical.win { background: rgba(22,163,74,0.2); border-color: #4ade80; color: #bbf7d0; }',
      '.ts-we-tactical.even { background: rgba(202,138,4,0.22); border-color: #facc15; color: #fef08a; }',
      '.ts-we-tactical.lose { background: rgba(185,28,28,0.24); border-color: #f87171; color: #fecaca; }',
      '.ts-we-tactical.gather { background: rgba(59,130,246,0.16); border-color: rgba(147,197,253,0.55); color: #dbeafe; }',
      '.ts-we-tactical span:last-child { font-size: 11px; font-variant-numeric: tabular-nums; opacity: 0.95; }',
      '.ts-we-metrics { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 6px; }',
      '.ts-we-metric { background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.1); border-radius: 9px; padding: 6px 5px; text-align: center; display: flex; flex-direction: column; gap: 2px; }',
      '.ts-we-metric span { font-size: 9px; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.03em; }',
      '.ts-we-metric strong { font-size: 11.5px; color: #fef3c7; font-variant-numeric: tabular-nums; white-space: nowrap; }',
      '.ts-we-slider-row { display: flex; flex-direction: column; gap: 6px; }',
      '.ts-we-slider-row input[type="range"] { width: 100%; accent-color: #eab308; }',
      '.ts-we-qbtns { display: flex; gap: 6px; }',
      '.ts-we-qbtn { flex: 1; padding: 6px 8px; border-radius: 8px; cursor: pointer; background: rgba(255,255,255,0.07); border: 1px solid rgba(217,178,74,0.38); color: #fde68a; font: 700 11px/1 system-ui, sans-serif; }',
      '.ts-we-btn { border: 1px solid rgba(254,240,138,0.72); border-radius: 11px; padding: 11px 14px; background: linear-gradient(180deg,#facc15,#ca8a04); color: #1f1404; font: 800 13px/1 "Inter", system-ui, sans-serif; cursor: pointer; width: 100%; }',
      '.ts-we-btn.red { background: linear-gradient(180deg,#ef4444,#991b1b); border-color: #fca5a5; color: #fff; }',
      '.ts-we-btn.green { background: linear-gradient(180deg,#4ade80,#15803d); border-color: #bbf7d0; color: #052e16; }',
      '.ts-we-btn:disabled { opacity: 0.45; cursor: not-allowed; }',
      '.ts-we-note { color: #cbd5e1; font-size: 11.2px; line-height: 1.38; margin: 0; }',
      '.ts-we-note.good { color: #86efac; } .ts-we-note.bad { color: #fca5a5; }',
      '.ts-we-mbar { height: 7px; background: rgba(255,255,255,0.12); border-radius: 999px; overflow: hidden; }',
      '.ts-we-mfill { height: 100%; background: linear-gradient(90deg,#facc15,#4ade80); } .ts-we-mfill.raid { background: linear-gradient(90deg,#f97316,#ef4444); }',
      '#' + TOAST_ID + ' { position: fixed; top: calc(env(safe-area-inset-top, 0px) + 12px); left: 50%; transform: translateX(-50%) translateY(-10px); z-index: 1000016; opacity: 0; pointer-events: none; padding: 6px 12px; border-radius: 999px; max-width: calc(100vw - 24px); text-align: center; font: 700 10.6px/1.25 "Inter", system-ui, sans-serif; color: #fef3c7; background: rgba(15,23,42,0.95); border: 1px solid rgba(217,178,74,0.68); box-shadow: 0 8px 24px rgba(0,0,0,0.6); transition: opacity 0.2s, transform 0.2s; }',
      '#' + STAGE_ID + ' > #' + TOAST_ID + ' { position: absolute; top: 44px; z-index: 31; width: max-content; max-width: calc(100% - 16px); padding: 5px 11px; font-size: 10.2px; }',
      '#' + STAGE_ID + '.ts-we-inv-on > #' + TOAST_ID + ' { top: 76px; }',
      '#' + STAGE_ID + '.ts-we-cav-on:not(.ts-we-inv-on) > #' + TOAST_ID + ' { top: 72px; }',
      '#' + STAGE_ID + '.ts-we-inv-on.ts-we-cav-on > #' + TOAST_ID + ' { top: 102px; }',
      '#' + TOAST_ID + '.show { opacity: 1; transform: translateX(-50%) translateY(0); } #' + TOAST_ID + '.win { border-color: #86efac; color: #dcfce7; } #' + TOAST_ID + '.err { border-color: #f87171; color: #fee2e2; }',
      '#' + COORD_PILL_ID + ' { position: absolute; left: auto; right: 52px; bottom: 13px; z-index: 25; display: inline-flex; align-items: center; gap: 4px; padding: 4px 8px; border-radius: 999px; border: 1px solid rgba(217,178,74,0.55); background: rgba(9,14,25,0.88); backdrop-filter: blur(5px); color: #fef3c7; font: 700 9.6px/1 "Inter", system-ui, sans-serif; font-variant-numeric: tabular-nums; cursor: pointer; box-shadow: 0 3px 10px rgba(0,0,0,0.55); max-width: 148px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }',
      '#' + COORD_PILL_ID + ':active { transform: scale(0.96); }',
      '.ts-we-sp-input-row { display: flex; gap: 5px; align-items: center; margin-bottom: 1px; }',
      '.ts-we-sp-input { flex: 1; min-width: 0; background: #090f1d; color: #f8fafc; border: 1px solid rgba(217,178,74,0.48); border-radius: 8px; padding: 6px 8px; font: 600 11px/1.2 "Inter", system-ui, sans-serif; outline: none; }',
      '.ts-we-sp-input:focus { border-color: #fde047; }',
      '.ts-we-sp-go { border: 1px solid rgba(250,204,21,0.65); border-radius: 8px; padding: 6px 10px; background: linear-gradient(180deg,#facc15,#ca8a04); color: #1c1203; font: 800 10.5px/1 "Inter", system-ui, sans-serif; cursor: pointer; flex-shrink: 0; }',
      '.ts-we-reloc-box { background: rgba(15,23,42,0.75); border: 1px solid rgba(217,178,74,0.36); border-radius: 10px; padding: 8px 9px; display: flex; flex-direction: column; gap: 6px; }',
      '.ts-we-reloc-head { display: flex; align-items: center; justify-content: space-between; font: 700 10.5px/1.2 "Inter", system-ui, sans-serif; color: #cbd5e1; }',
      '.ts-we-reloc-row { display: flex; align-items: center; gap: 6px; }',
      '.ts-we-reloc-row label { display: flex; align-items: center; gap: 4px; font: 700 10.5px/1 system-ui, sans-serif; color: #fde68a; background: rgba(2,6,23,0.65); border: 1px solid rgba(148,163,184,0.32); border-radius: 7px; padding: 4px 6px; flex: 1; min-width: 0; }',
      '.ts-we-reloc-row input { width: 100%; min-width: 0; background: transparent; border: 0; color: #f8fafc; font: 700 11.5px/1 system-ui, sans-serif; outline: none; }',
      '.ts-we-reloc-row .ts-we-qbtn { flex: 0 0 auto; padding: 6px 10px; }',
      '.ts-we-reloc-presets { display: flex; flex-wrap: wrap; gap: 4px; }',
      '.ts-we-reloc-chip { border: 1px solid rgba(217,178,74,0.35); border-radius: 999px; background: rgba(30,41,59,0.85); color: #e2e8f0; padding: 3px 7px; font: 700 9.4px/1.15 system-ui, sans-serif; cursor: pointer; }',
      '@media (max-width: 410px) { #' + HUD_ID + ' { padding: 4px 5px; font-size: 9px; gap: 3px; } .ts-we-hud-left { gap: 4px; } .ts-we-hbtn { padding: 4px 5px; font-size: 8.6px; } body.' + WORLD_BODY_CLS + ' #tdso-fab, body.' + WORLD_BODY_CLS + ' #ts-lo-btn, body.' + WORLD_BODY_CLS + ' #ts-al-btn, body.' + WORLD_BODY_CLS + ' #ts-rg-btn { font-size: 9px !important; padding: 0 2px !important; } .ts-we-hslots { gap: 5px; } .ts-we-hslot { padding: 6px 7px; } .ts-we-metrics { gap: 4px; } .ts-we-metric strong { font-size: 10.6px; } #' + COORD_PILL_ID + ' { font-size: 8.5px; padding: 3px 6px; right: 50px; bottom: 13px; max-width: 146px; } #ts-we-trio-alert { right: 200px; } }',
      '@media (max-width: 375px) { #' + HUD_ID + ' { padding: 3px 4px; font-size: 8.3px; gap: 2px; } .ts-we-hud-left { gap: 3px; } .ts-we-hbtn { padding: 4px 4px; font-size: 8.1px; } }'
    ].join('\n');
    document.head.appendChild(style);
  }

  function showToast(msg, tone) {
    if (!toastEl) {
      toastEl = document.createElement('div'); toastEl.id = TOAST_ID;
      toastEl.setAttribute('role', 'status'); toastEl.setAttribute('aria-live', 'polite');
    }
    const modalOpen = !!(overlayEl && overlayEl.style.display === 'flex');
    const desiredParent = (!modalOpen && stageEl && isWorldTabActive()) ? stageEl : document.body;
    if (toastEl.parentNode !== desiredParent) {
      desiredParent.appendChild(toastEl);
    }
    toastEl.style.top = '';
    if (desiredParent === document.body && !modalOpen) {
      try {
        const topHud = document.querySelector('.hud-top');
        if (topHud && typeof topHud.getBoundingClientRect === 'function') {
          const r = topHud.getBoundingClientRect();
          if (r && r.bottom > 20) toastEl.style.top = Math.round(r.bottom + 6) + 'px';
        }
      } catch (_) {}
    }
    toastEl.textContent = String(msg || '');
    toastEl.className = 'show' + (tone === 'err' ? ' err' : (tone === 'win' ? ' win' : ''));
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { if (toastEl) toastEl.className = ''; }, 2800);
  }

  function syncHud(force) {
    if (!hudEl) return;
    const energy = syncEnergy(Date.now());
    const avail = getAvailableGuards(), pending = totalPendingLoot();
    const sig = avail + '|' + energy + '|' + state.marches.length + '|' + pending;
    if (!force && sig === lastHudSig) return;
    lastHudSig = sig;
    lastHudPending = pending;
    const eLow = energy < 15 ? ' low' : '';
    hudEl.innerHTML =
      '<div class="ts-we-hud-left">' +
      '<span class="ts-we-hud-pill" title="Tropas livres">🛡️<strong>' + formatNum(avail) + '</strong></span>' +
      '<span class="ts-we-hud-pill energy' + eLow + '" title="Energia do Comandante">⚡<strong>' + energy + '/' + ENERGY_MAX + '</strong></span>' +
      '<span class="ts-we-hud-pill" title="Marchas ativas">🚩<strong>' + state.marches.length + '/' + MAX_MARCHES + '</strong></span>' +
      '</div>' +
      '<div class="ts-we-hud-right">' + (pending > 0 ? '<button type="button" class="ts-we-hbtn green" id="ts-we-btn-apply" title="Aplicar saque pendente ao Reino">🎁 Aplicar +' + formatNum(pending) + '</button>' : '') +
      '<button type="button" class="ts-we-hbtn" id="ts-we-btn-explore">Explorar</button></div>';
    const exp = hudEl.querySelector('#ts-we-btn-explore');
    if (exp) exp.addEventListener('click', () => { unlockAudio(); exploreRegion(); });
    const ap = hudEl.querySelector('#ts-we-btn-apply');
    if (ap) ap.addEventListener('click', () => {
      unlockAudio();
      const res = commitPendingLootToKingdom();
      showToast(res.ok ? 'Aplicando saque ao Reino...' : 'Aguarde o jogo iniciar o save para aplicar.', res.ok ? 'win' : 'err');
    });
    if (force) syncTracker(Date.now(), true);
  }

  function getMarchStatusLabel(m, phase) {
    if (phase === 'outbound') return m.type === 'intercept' ? 'Intercept.' : (m.type === 'caravan' ? 'Emboscada' : (m.type === 'aid' ? 'Reforço' : 'Indo'));
    if (phase === 'acting') return m.type === 'aid' ? 'Ajudando' : ((m.type === 'raid' || m.type === 'intercept' || m.type === 'caravan') ? 'Caçando' : 'Coletando');
    if (phase === 'returning') return 'Retornando';
    return 'Pronto';
  }

  function syncInvasionAlert(now, force) {
    if (!invAlertEl || !state) return;
    const inv = state.invasion;
    if (!inv) {
      if (lastInvAlertSig !== 'off') {
        lastInvAlertSig = 'off';
        invAlertEl.style.display = 'none';
        invAlertEl.innerHTML = '';
        if (stageEl && stageEl.classList) stageEl.classList.remove('ts-we-inv-on');
      }
      return;
    }
    const t = Number.isFinite(now) ? now : Date.now();
    const im = getInvasionMotion(inv, t);
    const remStr = formatDuration(im ? im.remSec : 0);
    const msg = inv.status === 'marching'
      ? ('⚠️ Invasão ao Castelo! Chegada em ' + remStr)
      : (inv.status === 'intercepted' ? '⚔️ Interceptação em combate!' : '🏰 Defesa nos portões!');
    const sig = inv.id + '|' + inv.status + '|' + msg;
    if (!force && sig === lastInvAlertSig) return;
    lastInvAlertSig = sig;
    if (stageEl && stageEl.classList) stageEl.classList.add('ts-we-inv-on');
    invAlertEl.style.display = 'flex';
    invAlertEl.innerHTML =
      '<span class="ts-we-inv-txt">' + esc(msg) + '</span>' +
      '<button type="button" class="ts-we-inv-btn" id="ts-we-inv-see">Ver</button>';
    const seeBtn = invAlertEl.querySelector('#ts-we-inv-see');
    if (seeBtn) {
      seeBtn.addEventListener('click', () => {
        unlockAudio();
        const curInv = state.invasion;
        if (!curInv) return;
        const curIm = getInvasionMotion(curInv, Date.now());
        if (curIm) focusOnWorld(curIm.x, curIm.y, 0.96);
        if (curInv.status === 'marching') openInvasionModal();
      });
    }
  }

  function syncCaravanAlert(now, force) {
    if (!caravanAlertEl) return;
    const t = Number.isFinite(now) ? now : Date.now();
    const cv = getCaravanInfo(t);
    if (!cv) {
      if (lastCaravanAlertSig !== 'off') {
        lastCaravanAlertSig = 'off';
        caravanAlertEl.style.display = 'none';
        caravanAlertEl.innerHTML = '';
        if (stageEl && stageEl.classList) stageEl.classList.remove('ts-we-cav-on');
      }
      return;
    }
    const remStr = formatDuration(cv.remSec);
    const msg = '💰 Caravana Dourada • ' + remStr + ' (🪙+' + formatNum(cv.gold) + ')';
    const sig = cv.id + '|' + remStr;
    if (!force && sig === lastCaravanAlertSig) return;
    lastCaravanAlertSig = sig;
    if (stageEl && stageEl.classList) stageEl.classList.add('ts-we-cav-on');
    caravanAlertEl.style.display = 'flex';
    caravanAlertEl.innerHTML =
      '<span class="ts-we-inv-txt">' + esc(msg) + '</span>' +
      '<button type="button" class="ts-we-cav-btn" id="ts-we-cav-see">Interceptar</button>';
    const b = caravanAlertEl.querySelector('#ts-we-cav-see');
    if (b) b.addEventListener('click', () => { unlockAudio(); focusCaravan(true); });
  }

  function syncTrioAlert(now, force) {
    if (!trioAlertEl) return;
    const t = Number.isFinite(now) ? now : Date.now();
    const pills = [];
    let ret = null, highHost = [], streak = null, rv = null;
    try {
      if (window.TDS_TRIO) {
        ret = window.TDS_TRIO.getRetaliation(t);
        highHost = window.TDS_TRIO.getHighHostilityAlerts();
        streak = window.TDS_TRIO.getGatherStreak(t);
        rv = window.TDS_TRIO.getRichVein(null, t);
      }
    } catch (_) {}

    if (ret) {
      pills.push('<button type="button" class="ts-we-trio-pill ret" data-trio-act="ret">⚠️ Retaliação [' + esc(ret.clanTag) + '] em ' + formatDuration(ret.remSec) + '</button>');
    }
    if (highHost.length > 0 && !ret) {
      const txt = highHost.map((b) => '[' + b.tag + '] ' + b.value + '%').join(' • ');
      pills.push('<button type="button" class="ts-we-trio-pill host" data-trio-act="host" data-clan="' + esc(highHost[0].id) + '">😠 ' + esc(txt) + '</button>');
    }
    if (streak && streak.armed) {
      const pct = Math.round((streak.nextBonus || 0.10) * 100);
      const lbl = streak.level > 0
        ? ('🔥 Seq. Nv.' + streak.level + ' → +' + pct + '% • ' + formatDuration(streak.remSec))
        : ('🔥 Colete em ' + formatDuration(streak.remSec) + ' (+' + pct + '%)');
      pills.push('<span class="ts-we-trio-pill streak">' + esc(lbl) + '</span>');
    }
    if (rv) {
      const rSpot = getSpotById(rv.spotId);
      pills.push('<button type="button" class="ts-we-trio-pill" data-trio-act="vein" data-spot="' + esc(rv.spotId) + '">✨ ' + esc(rSpot ? rSpot.short : 'Veio') + ' ×' + rv.mult + ' • ' + formatDuration(rv.remSec) + '</button>');
    }

    const sig = pills.join('|');
    if (!force && sig === lastTrioAlertSig) return;
    lastTrioAlertSig = sig;
    if (!pills.length) {
      trioAlertEl.style.display = 'none';
      trioAlertEl.innerHTML = '';
      updateCastleArrow();
      return;
    }
    trioAlertEl.style.display = 'flex';
    trioAlertEl.innerHTML = pills.join('');
    trioAlertEl.querySelectorAll('[data-trio-act]').forEach((el) => {
      el.addEventListener('click', () => {
        const act = el.getAttribute('data-trio-act');
        if (act === 'ret' && ret) {
          const src = getSpotById(ret.clanId);
          if (src) focusOnWorld((src.x + CASTLE_POS.x) / 2, (src.y + CASTLE_POS.y) / 2, 0.72);
        } else if (act === 'host') {
          const cid = el.getAttribute('data-clan');
          if (cid) locateSpotById(cid);
        } else if (act === 'vein') {
          const sid = el.getAttribute('data-spot');
          if (sid) locateSpotById(sid);
        }
      });
    });
    updateCastleArrow();
  }

  function syncTracker(now, force) {
    if (!trackerEl || !state) return;
    const t = Number.isFinite(now) ? now : Date.now();
    const list = state.marches;
    if (!list || list.length === 0) {
      if (lastTrackerSig !== '0') {
        lastTrackerSig = '0';
        trackerEl.style.display = 'none';
        trackerEl.classList.remove('collapsed');
        trackerEl.innerHTML = '';
      }
      return;
    }
    const infos = list.map((m) => ({ m, info: getMarchMotion(m, t), spot: getSpotById(m.spotId) }));
    let soonestRemSec = infos[0].info.remSec;
    for (let i = 1; i < infos.length; i++) {
      if (infos[i].info.remSec < soonestRemSec) soonestRemSec = infos[i].info.remSec;
    }
    const sig = list.length + '|' + (trackerCollapsed ? 'C' : 'E') + '|' + infos.map((x) => x.m.id + ':' + x.info.phase).join(',');
    if (force || sig !== lastTrackerSig) {
      lastTrackerSig = sig;
      trackerEl.style.display = 'flex';
      trackerEl.classList.toggle('collapsed', trackerCollapsed);
      if (trackerCollapsed) {
        trackerEl.innerHTML =
          '<button type="button" class="ts-we-tr-head compact" data-tr-toggle="1" aria-expanded="false" aria-label="Expandir marchas">' +
          list.length + '/' + MAX_MARCHES + ' • <span data-tr-head-time="1">' + formatDuration(soonestRemSec) + '</span> ▾</button>';
      } else {
        const rows = infos.map(({ m, info, spot }) => {
          const st = getMarchStatusLabel(m, info.phase);
          const cls = info.phase === 'returning' ? ' ret' : (m.type === 'raid' ? ' raid' : '');
          const ic = (spot && spot.icon) || m.icon || '🚩';
          const nm = (spot && spot.short) || m.spotName || 'Alvo';
          return '<div class="ts-we-tr-item' + cls + '" data-track-id="' + esc(m.id) + '" role="button" tabindex="0">' +
            '<div class="ts-we-tr-row"><span class="ts-we-tr-name">' + ic + ' ' + esc(nm) + '</span>' +
            '<span class="ts-we-tr-status">' + esc(st) + '</span></div>' +
            '<div class="ts-we-tr-row"><span class="ts-we-tr-time" data-tr-time="' + esc(m.id) + '">' + formatClockHMS(info.remSec) + '</span>' +
            '<span style="display:inline-flex;align-items:center;gap:3px;">' +
              '<button type="button" data-track-sp="' + esc(m.id) + '" style="font-size:8.4px;font-weight:800;color:#1a1203;background:linear-gradient(180deg,#facc15,#ca8a04);border:1px solid #fef08a;border-radius:999px;padding:1.5px 5px;cursor:pointer;line-height:1.1;">⚡Acel</button>' +
              '<span style="font-size:8.4px;font-weight:800;color:#fde68a;background:rgba(250,204,21,0.16);border:1px solid rgba(250,204,21,0.42);border-radius:999px;padding:1.5px 5px;line-height:1.1;">Ir ↗</span>' +
            '</span></div>' +
            '<div class="ts-we-tr-bar"><div class="ts-we-tr-fill" data-tr-fill="' + esc(m.id) + '" style="width:' + info.progress.toFixed(1) + '%"></div></div>' +
            '</div>';
        }).join('');
        trackerEl.innerHTML =
          '<button type="button" class="ts-we-tr-head" data-tr-toggle="1" aria-expanded="true" aria-label="Recolher marchas">Marchas ' +
          list.length + '/' + MAX_MARCHES + ' ▴</button>' + rows;
      }
      const togBtn = trackerEl.querySelector('[data-tr-toggle]');
      if (togBtn) {
        togBtn.addEventListener('click', (e) => {
          if (e && e.stopPropagation) e.stopPropagation();
          unlockAudio();
          trackerCollapsed = !trackerCollapsed;
          syncTracker(Date.now(), true);
        });
      }
      trackerEl.querySelectorAll('[data-track-sp]').forEach((spBtn) => {
        spBtn.addEventListener('click', (e) => {
          if (e && e.stopPropagation) e.stopPropagation();
          unlockAudio();
          const mid = spBtn.getAttribute('data-track-sp');
          if (window.TDS_SPEEDUPS && typeof window.TDS_SPEEDUPS.open === 'function') {
            window.TDS_SPEEDUPS.open({ type: 'march', marchId: mid });
          }
        });
      });
      trackerEl.querySelectorAll('[data-track-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          unlockAudio();
          const mid = btn.getAttribute('data-track-id');
          const found = state.marches.find((x) => x.id === mid);
          if (found) {
            const liveInfo = getMarchMotion(found, Date.now());
            focusOnWorld(liveInfo.x, liveInfo.y, Math.max(cam.zoom, 1.42));
          }
        });
      });
      return;
    }
    if (trackerCollapsed) {
      const hTime = trackerEl.querySelector('[data-tr-head-time]');
      if (hTime) hTime.textContent = formatDuration(soonestRemSec);
      return;
    }
    infos.forEach(({ m, info }) => {
      const tEl = trackerEl.querySelector('[data-tr-time="' + m.id + '"]');
      const fEl = trackerEl.querySelector('[data-tr-fill="' + m.id + '"]');
      if (tEl) tEl.textContent = formatClockHMS(info.remSec);
      if (fEl) fEl.style.width = info.progress.toFixed(1) + '%';
    });
  }

  function updateCastleArrow() {
    if (!arrowEl || !canvasEl) return;
    if (getZoomLod() === 'far') {
      if (lastArrowSig !== 'off') {
        lastArrowSig = 'off';
        arrowEl.style.display = 'none';
      }
      return;
    }
    const sx = (CASTLE_POS.x - cam.x) * cam.zoom + viewW / 2;
    const sy = (CASTLE_POS.y - cam.y) * cam.zoom + viewH / 2;
    if (sx >= 24 && sx <= viewW - 24 && sy >= 54 && sy <= viewH - 24) {
      if (lastArrowSig !== 'off') {
        lastArrowSig = 'off';
        arrowEl.style.display = 'none';
      }
      return;
    }
    const cx = viewW / 2;
    const cy = viewH / 2 + 12;
    const dx = sx - cx;
    const dy = sy - cy;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const minX = 64;
    const maxX = Math.max(minX + 10, viewW - 148);
    const invOn = !!(state && state.invasion);
    const minY = invOn ? 88 : 66;
    const maxY = Math.max(minY + 10, viewH - 38);
    let t = Infinity;
    if (ux > 0.0001) t = Math.min(t, (maxX - cx) / ux);
    else if (ux < -0.0001) t = Math.min(t, (minX - cx) / ux);
    if (uy > 0.0001) t = Math.min(t, (maxY - cy) / uy);
    else if (uy < -0.0001) t = Math.min(t, (minY - cy) / uy);
    if (!Number.isFinite(t) || t < 0) t = 0;
    let px = Math.round(clamp(cx + ux * t, minX, maxX));
    let py = Math.round(clamp(cy + uy * t, minY, maxY));
    if (px > viewW - 104 && py < (invOn ? 202 : 168)) py = Math.min(maxY, invOn ? 206 : 172);
    if (state && state.marches && state.marches.length > 0 && px < 190 && py < (invOn ? 210 : 176)) py = Math.min(maxY, invOn ? 214 : 180);
    if (px < 146 && py > viewH - 64) py = Math.max(minY, viewH - 68);
    if (px > viewW - 118 && py > viewH - 68) py = Math.max(minY, viewH - 72);
    if (trioAlertEl && trioAlertEl.style.display !== 'none') {
      const th = trioAlertEl.offsetHeight || 0;
      let maxRight = 0;
      const kids = trioAlertEl.children;
      for (let i = 0; i < kids.length; i++) {
        const r = kids[i].offsetLeft + kids[i].offsetWidth;
        if (r > maxRight) maxRight = r;
      }
      const avoidX = (maxRight > 0 ? maxRight + 16 : viewW - 56) + 56;
      if (th > 0 && px < avoidX && py > viewH - th - 36) {
        py = Math.max(minY, viewH - th - 36);
      }
    }

    const angDeg = Math.round((Math.atan2(dy, dx) * 180) / Math.PI);
    const distKm = Math.max(1, Math.round(Math.hypot((CASTLE_POS.x - cam.x) / TILE_PX, (CASTLE_POS.y - cam.y) / TILE_PX)));
    const sig = px + '|' + py + '|' + angDeg + '|' + distKm;
    if (sig === lastArrowSig) return;
    lastArrowSig = sig;
    arrowEl.style.display = 'inline-flex';
    arrowEl.style.left = px + 'px';
    arrowEl.style.top = py + 'px';
    const ic = arrowEl.querySelector('.ts-we-ha-icon');
    const tx = arrowEl.querySelector('.ts-we-ha-txt');
    if (ic) ic.style.transform = 'rotate(' + angDeg + 'deg)';
    if (tx) tx.textContent = 'Castelo (' + CASTLE_POS.gx + ',' + CASTLE_POS.gy + ') • ' + distKm + 'c';
  }

  function bindCanvasInputs() {
    if (!canvasEl) return;
    const touchDist = () => {
      const v = Array.from(gesture.pointers.values());
      return v.length < 2 ? 0 : Math.hypot(v[0].x - v[1].x, v[0].y - v[1].y);
    };
    canvasEl.addEventListener('pointerdown', (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      unlockAudio();
      cam.targetX = null; cam.targetY = null; cam.targetZoom = null; cam.vx = 0; cam.vy = 0;
      gesture.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (typeof canvasEl.setPointerCapture === 'function') { try { canvasEl.setPointerCapture(e.pointerId); } catch (_) {} }
      if (gesture.pointers.size === 1) {
        gesture.isDragging = true; gesture.movedDist = 0; gesture.lastX = e.clientX; gesture.lastY = e.clientY; gesture.lastTime = Date.now();
      } else if (gesture.pointers.size === 2) {
        gesture.isDragging = false; gesture.movedDist = 99; gesture.pinchDist = touchDist(); gesture.pinchZoom = cam.zoom;
      }
    });
    canvasEl.addEventListener('pointermove', (e) => {
      if (!gesture.pointers.has(e.pointerId)) return;
      gesture.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (gesture.pointers.size === 2) {
        const d = touchDist();
        if (gesture.pinchDist > 12 && d > 12) { cam.zoom = clamp(gesture.pinchZoom * (d / gesture.pinchDist), computeMinZoom(), cam.maxZoom); clampCamera(); }
        return;
      }
      if (gesture.isDragging) {
        const dx = e.clientX - gesture.lastX, dy = e.clientY - gesture.lastY, now = Date.now();
        const dt = Math.max(8, now - gesture.lastTime) / 1000;
        gesture.movedDist += Math.hypot(dx, dy);
        cam.x -= dx / cam.zoom; cam.y -= dy / cam.zoom; cam.vx = dx / dt; cam.vy = dy / dt;
        gesture.lastX = e.clientX; gesture.lastY = e.clientY; gesture.lastTime = now; clampCamera();
      }
    });
    const onUp = (e) => {
      const tap = gesture.pointers.size === 1 && gesture.movedDist < 9;
      gesture.pointers.delete(e.pointerId);
      if (gesture.pointers.size === 0) gesture.isDragging = false;
      if (tap) {
        if (searchOpen) closeSearchPanel();
        cam.vx = 0; cam.vy = 0;
        const wp = screenToWorld(e.clientX, e.clientY);
        if (getZoomLod() === 'far') {
          focusOnWorld(wp.x, wp.y, 0.78);
          return;
        }
        const hit = hitTestWorld(wp.x, wp.y);
        if (hit) {
          if (hit.kind === 'caravan') openCaravanModal();
          else if (hit.kind === 'invasion') openInvasionModal();
          else if (hit.kind === 'march') showMarchTooltip(hit.march);
          else if (hit.kind === 'spot') openSpotModal(hit.spot.id);
          else if (hit.kind === 'castle') openCastleModal();
        }
      }
    };
    canvasEl.addEventListener('pointerup', onUp);
    canvasEl.addEventListener('pointercancel', onUp);
    canvasEl.addEventListener('wheel', (e) => { if (e.preventDefault) e.preventDefault(); zoomBy(e.deltaY < 0 ? 1 : -1); }, { passive: false });
  }

  function classifySearchTab(spot) {
    if (!spot) return '';
    if (spot.kind === 'resource') return 'resources';
    if (spot.kind === 'bot' || spot.kind === 'player') return 'bots';
    if (spot.isBeast || spot.isBoss) return 'beasts';
    return 'raiders';
  }

  function getSearchSpots(tab) {
    const key = tab || searchTab || 'beasts';
    const q = String(searchQuery || '').trim();
    if (WD && WD.provider && typeof WD.provider.search === 'function') {
      const mapped = key === 'bots' ? 'kingdoms' : key;
      return WD.provider.search(q, mapped);
    }
    const list = SPOTS.filter((s) => classifySearchTab(s) === key);
    return list.slice().sort((a, b) => getSpotLevel(a) - getSpotLevel(b) || a.short.localeCompare(b.short));
  }

  function locateCoordTarget(gx, gy, label) {
    const c = WD && typeof WD.gridToWorld === 'function' ? WD.gridToWorld(gx, gy) : { gx, gy, x: (gx + 0.5) * TILE_PX, y: (gy + 0.5) * TILE_PX };
    closeSearchPanel();
    searchHighlight = { spotId: '__coord_' + c.gx + '_' + c.gy, x: c.x, y: c.y, color: '#38bdf8', until: Date.now() + 6200 };
    focusOnWorld(c.x, c.y, Math.max(0.76, Math.min(1.05, cam.zoom < 0.72 ? 0.84 : cam.zoom)));
    ensureLoop();
    showToast('🧭 ' + (label || ('X:' + c.gx + ' • Y:' + c.gy)) + ' centralizado!', 'win');
    return true;
  }

  function locateSpotById(spotId, openAfter) {
    if (spotId === 'player_castle') {
      closeSearchPanel();
      searchHighlight = { spotId: 'player_castle', x: CASTLE_POS.x, y: CASTLE_POS.y, color: '#22c55e', until: Date.now() + 6200 };
      centerOnCastle(true);
      if (openAfter) openCastleModal();
      else showToast('🏰 Seu Castelo localizado (X:' + CASTLE_POS.gx + ', Y:' + CASTLE_POS.gy + ')!', 'win');
      return true;
    }
    if (typeof spotId === 'string' && spotId.indexOf('__coord_') === 0) {
      const m = spotId.match(/^__coord_(\d+)_(\d+)$/);
      if (m) return locateCoordTarget(Number(m[1]), Number(m[2]));
    }
    const spot = getSpotById(spotId);
    if (!spot) return false;
    closeSearchPanel();
    const col = spot.kind === 'resource'
      ? '#4ade80'
      : (spot.kind === 'bot' ? (isAllyBot(spot) ? '#60a5fa' : '#f43f5e') : (spot.isBoss ? '#facc15' : (spot.isBeast ? '#fb923c' : '#fde047')));
    searchHighlight = { spotId: spot.id, x: spot.x, y: spot.y, color: col, until: Date.now() + 6200 };
    focusOnWorld(spot.x, spot.y, Math.max(0.78, Math.min(1.08, cam.zoom < 0.74 ? 0.86 : cam.zoom)));
    ensureLoop();
    if (openAfter) openSpotModal(spot.id);
    else showToast('📍 ' + spot.name + ' (X:' + spot.gx + ', Y:' + spot.gy + ') localizado!', 'win');
    return true;
  }

  function buildSearchRowsHtml(items, now) {
    const sigParts = [searchTab, searchQuery];
    const rowsHtml = items.map((s) => {
      if (s.isCoord) {
        sigParts.push(s.id);
        return (
          '<div class="ts-we-sp-item coord">' +
          '<div class="ts-we-sp-ico">🧭</div>' +
          '<div class="ts-we-sp-info">' +
          '<div class="ts-we-sp-name">' + esc(s.name) + '</div>' +
          '<div class="ts-we-sp-meta ally">' + esc(s.subtitle || '') + '</div>' +
          '</div>' +
          '<div class="ts-we-sp-acts">' +
          '<button type="button" class="ts-we-sp-open" data-locate-spot="' + esc(s.id) + '">Ir</button>' +
          '</div></div>'
        );
      }
      if (s.kind === 'player') {
        const distTxt = 'Você • (' + s.gx + ',' + s.gy + ')';
        sigParts.push('player:' + s.gx + ',' + s.gy);
        return (
          '<div class="ts-we-sp-item ally">' +
          '<div class="ts-we-sp-ico">🏰</div>' +
          '<div class="ts-we-sp-info">' +
          '<div class="ts-we-sp-name">' + esc(s.name) + ' <span style="color:#86efac;">Nv.' + safeInt(s.level, 1, 1) + '</span></div>' +
          '<div class="ts-we-sp-meta ally">' + esc(distTxt) + ' • Poder ' + formatNum(s.power) + '</div>' +
          '</div>' +
          '<div class="ts-we-sp-acts">' +
          '<button type="button" class="ts-we-sp-loc" data-locate-spot="player_castle">Localizar</button>' +
          '<button type="button" class="ts-we-sp-open" data-open-spot="player_castle">Abrir</button>' +
          '</div></div>'
        );
      }
      const lv = getSpotLevel(s);
      const distCells = Math.max(1, Math.round(Math.hypot((s.gx || 0) - CASTLE_POS.gx, (s.gy || 0) - CASTLE_POS.gy)));
      const coordTag = '(' + s.gx + ',' + s.gy + ')';
      const m = findMarchForSpot(s.id);
      const rsp = getSpotRespawnAt(s.id);
      const bcd = s.kind === 'bot' ? getBotCooldownLeft(s.id, now) : 0;
      const waitMs = Math.max(rsp - now, bcd);
      let metaText = '';
      let metaCls = '';
      if (m && m.type !== 'intercept') {
        metaText = 'Em marcha • ' + coordTag + ' • ' + distCells + 'c';
        metaCls = 'busy';
      } else if (waitMs > 0) {
        metaText = (isAllyBot(s) ? 'Apoio em ' : 'Retorno ') + formatDuration(waitMs / 1000) + ' • ' + coordTag;
        metaCls = 'wait';
      } else if (s.kind === 'resource') {
        const rm = RES_LABELS[s.res] || RES_LABELS.wood;
        metaText = rm.icon + ' ' + formatNum(getSpotStock(s)) + ' • ' + coordTag + ' • ' + distCells + 'c';
      } else if (isAllyBot(s)) {
        metaText = '🤝 Aliado • +' + formatNum(s.helpGold || 50) + ' Ouro • ' + coordTag;
        metaCls = 'ally';
      } else if (isRivalBot(s)) {
        metaText = '⚔️ Rival • Pod. ' + formatNum(getSpotEnemyPower(s)) + ' • ' + coordTag;
      } else {
        metaText = '⚔️ Pod. ' + formatNum(getSpotEnemyPower(s)) + ' • ' + coordTag + ' • ' + distCells + 'c';
      }
      sigParts.push(s.id + ':' + lv + ':' + metaText);
      const itemCls = s.kind === 'bot' ? (isAllyBot(s) ? ' ally' : ' rival') : '';
      return (
        '<div class="ts-we-sp-item' + itemCls + '">' +
        '<div class="ts-we-sp-ico">' + s.icon + '</div>' +
        '<div class="ts-we-sp-info">' +
        '<div class="ts-we-sp-name">' + esc(s.name) + ' <span style="color:#fde68a;">Nv.' + lv + '</span></div>' +
        '<div class="ts-we-sp-meta ' + metaCls + '">' + esc(metaText) + '</div>' +
        '</div>' +
        '<div class="ts-we-sp-acts">' +
        '<button type="button" class="ts-we-sp-loc" data-locate-spot="' + s.id + '">Localizar</button>' +
        '<button type="button" class="ts-we-sp-open" data-open-spot="' + s.id + '">Abrir</button>' +
        '</div></div>'
      );
    }).join('');
    return { rowsHtml, sig: sigParts.join('|') };
  }

  function wireSearchResultButtons(listEl) {
    if (!listEl) return;
    listEl.querySelectorAll('[data-locate-spot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        unlockAudio();
        locateSpotById(btn.getAttribute('data-locate-spot'), false);
      });
    });
    listEl.querySelectorAll('[data-open-spot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        unlockAudio();
        locateSpotById(btn.getAttribute('data-open-spot'), true);
      });
    });
  }

  function renderSearchPanel(force) {
    if (!searchPanelEl) return;
    if (!searchOpen) {
      if (lastSearchSig !== 'off') {
        lastSearchSig = 'off';
        searchPanelEl.style.display = 'none';
      }
      if (searchBtnEl && searchBtnEl.classList) searchBtnEl.classList.remove('open');
      return;
    }
    const now = Date.now();
    const items = getSearchSpots(searchTab);
    const tabsMeta = [
      { id: 'beasts', label: 'Feras' },
      { id: 'raiders', label: 'Saquead.' },
      { id: 'resources', label: 'Recursos' },
      { id: 'bots', label: 'Reinos' }
    ];
    const built = buildSearchRowsHtml(items, now);
    if (!force && built.sig === lastSearchSig) return;
    lastSearchSig = built.sig;
    if (searchBtnEl && searchBtnEl.classList) searchBtnEl.classList.add('open');
    searchPanelEl.style.display = 'flex';

    // Mantém input intacto se o shell já existe para nunca perder o foco de digitação
    const existingList = searchPanelEl.querySelector('.ts-we-sp-list');
    const existingInput = searchPanelEl.querySelector('#ts-we-search-input');
    if (existingList && existingInput && !force) {
      existingList.innerHTML = built.rowsHtml || '<div style="text-align:center;color:#94a3b8;padding:12px;">Nenhum alvo encontrado.</div>';
      wireSearchResultButtons(existingList);
      return;
    }

    const tabsHtml = tabsMeta.map((t) =>
      '<button type="button" class="ts-we-sp-tab' + (searchTab === t.id ? ' active' : '') + '" data-search-tab="' + t.id + '">' + esc(t.label) + '</button>'
    ).join('');
    searchPanelEl.innerHTML =
      '<div class="ts-we-sp-head"><strong>🔍 Busca Tática & Coordenadas</strong><button type="button" class="ts-we-sp-close" id="ts-we-sp-close" aria-label="Fechar busca">✕</button></div>' +
      '<div class="ts-we-sp-input-row">' +
        '<input type="text" id="ts-we-search-input" class="ts-we-sp-input" placeholder="Nome, [TAG], criatura ou X,Y (ex: 42,58)" value="' + esc(searchQuery) + '" />' +
        '<button type="button" class="ts-we-sp-go" id="ts-we-search-go">Ir</button>' +
      '</div>' +
      '<div class="ts-we-sp-tabs">' + tabsHtml + '</div>' +
      '<div class="ts-we-sp-list">' + (built.rowsHtml || '<div style="text-align:center;color:#94a3b8;padding:12px;">Nenhum alvo encontrado.</div>') + '</div>';

    const clsBtn = searchPanelEl.querySelector('#ts-we-sp-close');
    if (clsBtn) clsBtn.addEventListener('click', closeSearchPanel);

    const inpEl = searchPanelEl.querySelector('#ts-we-search-input');
    const goEl = searchPanelEl.querySelector('#ts-we-search-go');
    const triggerDirectSearch = () => {
      const listNow = getSearchSpots(searchTab);
      if (listNow && listNow.length) {
        locateSpotById(listNow[0].id, false);
      } else if (WD && WD.provider && typeof WD.provider.parseCoordQuery === 'function') {
        const c = WD.provider.parseCoordQuery(searchQuery);
        if (c) locateCoordTarget(c.gx, c.gy);
      }
    };
    if (inpEl) {
      inpEl.addEventListener('input', () => {
        searchQuery = inpEl.value || '';
        const listEl = searchPanelEl.querySelector('.ts-we-sp-list');
        if (listEl) {
          const b = buildSearchRowsHtml(getSearchSpots(searchTab), Date.now());
          lastSearchSig = b.sig;
          listEl.innerHTML = b.rowsHtml || '<div style="text-align:center;color:#94a3b8;padding:12px;">Nenhum alvo encontrado.</div>';
          wireSearchResultButtons(listEl);
        }
      });
      inpEl.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') { ev.preventDefault(); triggerDirectSearch(); }
      });
    }
    if (goEl) goEl.addEventListener('click', triggerDirectSearch);

    searchPanelEl.querySelectorAll('[data-search-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        searchTab = btn.getAttribute('data-search-tab') || 'beasts';
        renderSearchPanel(true);
      });
    });
    wireSearchResultButtons(searchPanelEl.querySelector('.ts-we-sp-list'));
  }

  function openSearchPanel(tab, prefillQuery) {
    if (tab && (tab === 'beasts' || tab === 'raiders' || tab === 'resources' || tab === 'bots')) searchTab = tab;
    if (typeof prefillQuery === 'string') searchQuery = prefillQuery;
    searchOpen = true;
    renderSearchPanel(true);
  }
  function closeSearchPanel() {
    searchOpen = false;
    renderSearchPanel(true);
  }
  function toggleSearchPanel() {
    searchOpen = !searchOpen;
    renderSearchPanel(true);
  }

  function ensureEngineDom() {
    removeLegacyNodes();
    frameEl = document.getElementById('world-frame') || document.querySelector('.world-frame');
    if (!frameEl) return false;
    frameEl.classList.add('ts-we-engine-active');
    stageEl = document.getElementById(STAGE_ID);
    if (!stageEl) {
      stageEl = document.createElement('div'); stageEl.id = STAGE_ID;
      canvasEl = document.createElement('canvas'); canvasEl.id = CANVAS_ID; canvasEl.setAttribute('aria-label', 'Mapa 2D Interativo 100x100');
      hudEl = document.createElement('div'); hudEl.id = HUD_ID;
      coordPillEl = document.createElement('button'); coordPillEl.type = 'button'; coordPillEl.id = COORD_PILL_ID;
      coordPillEl.setAttribute('aria-label', 'Coordenada atual no mapa');
      coordPillEl.title = 'Toque para buscar coordenada';
      coordPillEl.addEventListener('click', () => { unlockAudio(); openSearchPanel(null, CASTLE_POS.gx + ',' + CASTLE_POS.gy); });
      invAlertEl = document.createElement('div'); invAlertEl.id = INV_ALERT_ID;
      caravanAlertEl = document.createElement('div'); caravanAlertEl.id = CARAVAN_ALERT_ID;
      trioAlertEl = document.createElement('div'); trioAlertEl.id = 'ts-we-trio-alert';
      trackerEl = document.createElement('div'); trackerEl.id = TRACKER_ID;
      arrowEl = document.createElement('button'); arrowEl.type = 'button'; arrowEl.id = ARROW_ID;
      arrowEl.setAttribute('aria-label', 'Voltar ao Castelo');
      arrowEl.innerHTML = '<span class="ts-we-ha-icon">➤</span><span class="ts-we-ha-txt">Castelo</span>';
      arrowEl.addEventListener('click', () => { unlockAudio(); centerOnCastle(true); });
      controlsEl = document.createElement('div'); controlsEl.id = CONTROLS_ID;
      controlsEl.innerHTML =
        '<button type="button" class="ts-we-cbtn" id="ts-we-zoom-in" aria-label="Aproximar zoom">+</button>' +
        '<button type="button" class="ts-we-cbtn" id="ts-we-zoom-out" aria-label="Afastar zoom">−</button>' +
        '<button type="button" class="ts-we-cbtn" id="ts-we-center" aria-label="Centralizar no Castelo" title="Centralizar no Castelo">⌂</button>' +
        '<button type="button" class="ts-we-cbtn warn" id="ts-we-provoke" aria-label="Provocar Invasão" title="Provocar Invasão">⚔️</button>' +
        '<button type="button" class="ts-we-cbtn daybtn" id="ts-we-daymode" style="display:flex;align-items:center;justify-content:center;" aria-label="Alternar ciclo Dia/Noite" title="Ciclo Dia/Noite"><span class="d-ico">🌗</span><span>Auto</span></button>';
      searchBtnEl = document.createElement('button'); searchBtnEl.type = 'button'; searchBtnEl.id = SEARCH_BTN_ID;
      searchBtnEl.setAttribute('aria-label', 'Busca Tática no Mapa');
      searchBtnEl.setAttribute('title', 'Busca Tática');
      searchBtnEl.textContent = '🔍';
      searchBtnEl.addEventListener('click', () => { unlockAudio(); toggleSearchPanel(); });
      searchPanelEl = document.createElement('div'); searchPanelEl.id = SEARCH_PANEL_ID;
      searchPanelEl.setAttribute('role', 'region');
      searchPanelEl.setAttribute('aria-label', 'Busca Tática');
      stageEl.appendChild(canvasEl); stageEl.appendChild(hudEl); stageEl.appendChild(coordPillEl); stageEl.appendChild(invAlertEl); stageEl.appendChild(caravanAlertEl); stageEl.appendChild(trioAlertEl); stageEl.appendChild(trackerEl); stageEl.appendChild(arrowEl); stageEl.appendChild(controlsEl); stageEl.appendChild(searchBtnEl); stageEl.appendChild(searchPanelEl); frameEl.appendChild(stageEl);
      ctx = canvasEl.getContext('2d'); bindCanvasInputs();
      controlsEl.querySelector('#ts-we-zoom-in').addEventListener('click', () => zoomBy(1));
      controlsEl.querySelector('#ts-we-zoom-out').addEventListener('click', () => zoomBy(-1));
      controlsEl.querySelector('#ts-we-center').addEventListener('click', () => centerOnCastle(true));
      controlsEl.querySelector('#ts-we-provoke').addEventListener('click', () => { unlockAudio(); triggerInvasion(true); });
      const dmBtn = controlsEl.querySelector('#ts-we-daymode');
      const paintDayBtn = () => {
        if (!dmBtn) return;
        const isDay = dayNightMode === 'day';
        dmBtn.classList.toggle('is-day', isDay);
        dmBtn.innerHTML = isDay ? '<span class="d-ico">☀️</span><span>Dia</span>' : '<span class="d-ico">🌗</span><span>Auto</span>';
        dmBtn.title = isDay ? 'Sempre claro (toque para Auto)' : 'Ciclo Dia/Noite automático (toque para Dia)';
      };
      paintDayBtn();
      if (dmBtn) {
        dmBtn.addEventListener('click', () => {
          unlockAudio();
          dayNightMode = dayNightMode === 'day' ? 'auto' : 'day';
          try { sessionStorage.setItem(DAYMODE_KEY, dayNightMode); } catch (_) {}
          paintDayBtn();
          renderCanvas();
          showToast(dayNightMode === 'day' ? '☀️ Mapa sempre claro.' : '🌗 Ciclo Dia/Noite automático.', 'ok');
        });
      }
    } else {
      canvasEl = document.getElementById(CANVAS_ID); hudEl = document.getElementById(HUD_ID);
      invAlertEl = document.getElementById(INV_ALERT_ID);
      caravanAlertEl = document.getElementById(CARAVAN_ALERT_ID);
      trioAlertEl = document.getElementById('ts-we-trio-alert');
      trackerEl = document.getElementById(TRACKER_ID); arrowEl = document.getElementById(ARROW_ID);
      controlsEl = document.getElementById(CONTROLS_ID);
      searchBtnEl = document.getElementById(SEARCH_BTN_ID);
      searchPanelEl = document.getElementById(SEARCH_PANEL_ID);
      if (canvasEl && !ctx) ctx = canvasEl.getContext('2d');
    }
    if (!overlayEl) {
      overlayEl = document.createElement('div'); overlayEl.id = OVERLAY_ID;
      overlayEl.setAttribute('role', 'dialog'); overlayEl.setAttribute('aria-modal', 'true');
      overlayEl.addEventListener('click', (e) => { if (e.target === overlayEl) closeModal(); });
      document.body.appendChild(overlayEl);
    }
    resizeCanvas(); syncHud(true); syncInvasionAlert(Date.now(), true); syncCaravanAlert(Date.now(), true); syncTrioAlert(Date.now(), true); renderSearchPanel(false); updateCastleArrow(); return true;
  }

  function getSpotEnemyPower(spot) {
    if (!spot || !isAttackableSpot(spot)) return 0;
    const lv = getSpotLevel(spot);
    return Math.round(spot.power * (1 + (lv - spot.level) * 0.14));
  }

  function clampDraftToFree() {
    const free = getFreeTroopsByType();
    draft.troops.infantry = clamp(safeInt(draft.troops.infantry, 0, 0), 0, free.infantry);
    draft.troops.archers = clamp(safeInt(draft.troops.archers, 0, 0), 0, free.archers);
    draft.troops.cavalry = clamp(safeInt(draft.troops.cavalry, 0, 0), 0, free.cavalry);
    return free;
  }

  function applyTroopPreset(mode) {
    const free = getFreeTroopsByType();
    const avail = free.infantry + free.archers + free.cavalry;
    const useCap = !!(window.TDS_CITADEL_SYS && window.TDS_CITADEL_SYS.__v1);
    const maxAllowed = useCap ? Math.min(avail, getMarchTroopCap()) : avail;
    if (mode === 'clear' || maxAllowed <= 0) {
      draft.troops = { infantry: 0, archers: 0, cavalry: 0 };
      draft.preset = 'clear';
      return;
    }
    if (mode === 'max') {
      if (!useCap || avail <= maxAllowed) {
        draft.troops = { infantry: free.infantry, archers: free.archers, cavalry: free.cavalry };
      } else {
        const pick = { infantry: 0, archers: 0, cavalry: 0 };
        const order = ['cavalry', 'archers', 'infantry'];
        let rem = maxAllowed;
        for (let i = 0; i < order.length && rem > 0; i++) {
          const k = order[i];
          const take = Math.min(free[k], rem);
          pick[k] = take; rem -= take;
        }
        draft.troops = pick;
      }
      draft.preset = 'max';
      return;
    }
    // Equilibrada: ~75% das tropas livres distribuídas igualmente entre as 3 classes
    const target = Math.min(maxAllowed, avail <= 3 ? avail : Math.max(1, Math.round(avail * 0.75)));
    const pick = { infantry: 0, archers: 0, cavalry: 0 };
    const order = ['infantry', 'archers', 'cavalry'];
    let rem = target;
    let guard = 0;
    while (rem > 0 && guard < 200) {
      guard++;
      let progressed = false;
      for (let i = 0; i < order.length && rem > 0; i++) {
        const k = order[i];
        if (pick[k] < free[k]) {
          pick[k]++;
          rem--;
          progressed = true;
        }
      }
      if (!progressed) break;
    }
    draft.troops = pick;
    draft.preset = 'balanced';
  }

  function initDraftHeroes() {
    const saved = Array.isArray(state.lastHeroes) ? state.lastHeroes : ['alaric', 'lyra'];
    const c0 = saved[0] ? getHeroById(saved[0]) : null;
    const h0 = isPlayableHero(c0) ? saved[0] : null;
    const c1 = saved[1] ? getHeroById(saved[1]) : null;
    const h1 = (isPlayableHero(c1) && saved[1] !== h0) ? saved[1] : null;
    draft.heroes = [h0, h1];
    draft.pickerSlot = -1;
  }

  function assignDraftHero(slotIdx, heroId) {
    if (slotIdx !== 0 && slotIdx !== 1) return;
    if (!heroId) {
      draft.heroes[slotIdx] = null;
    } else {
      const ch = getHeroById(heroId);
      if (isPlayableHero(ch)) {
        const other = slotIdx === 0 ? 1 : 0;
        if (draft.heroes[other] === heroId) {
          draft.heroes[other] = draft.heroes[slotIdx] || null;
        }
        draft.heroes[slotIdx] = heroId;
      }
    }
    draft.pickerSlot = -1;
  }

  function refreshPrepReadouts(spot, opts) {
    if (!overlayEl || !spot) return;
    const mode = (opts && opts.mode) || (isAllyBot(spot) ? 'aid' : (isAttackableSpot(spot) ? 'raid' : 'gather'));
    const now = Date.now();
    const energy = syncEnergy(now);
    const energyCost = (opts && Number.isFinite(opts.energyCost)) ? opts.energyCost : getEnergyCost(spot);
    const free = clampDraftToFree();
    const stats = computeMarchStats(draft.troops, draft.heroes, spot);

    TROOP_META.forEach((tm) => {
      const cur = draft.troops[tm.id];
      const maxT = free[tm.id];
      const valEl = overlayEl.querySelector('#ts-we-tval-' + tm.id);
      const rngEl = overlayEl.querySelector('#ts-we-trange-' + tm.id);
      const decEl = overlayEl.querySelector('#ts-we-tdec-' + tm.id);
      const incEl = overlayEl.querySelector('#ts-we-tinc-' + tm.id);
      if (valEl) valEl.textContent = formatNum(cur) + ' / ' + formatNum(maxT);
      if (rngEl) {
        rngEl.max = String(Math.max(0, maxT));
        rngEl.value = String(cur);
        rngEl.disabled = maxT <= 0;
      }
      if (decEl) decEl.disabled = cur <= 0;
      if (incEl) incEl.disabled = cur >= maxT;
    });

    const pBtns = overlayEl.querySelectorAll('.ts-we-pbtn');
    pBtns.forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-preset') === draft.preset);
    });

    const tacEl = overlayEl.querySelector('#ts-we-tactical');
    if (tacEl) {
      if (mode === 'raid' || mode === 'intercept' || mode === 'caravan') {
        const ePow = (opts && Number.isFinite(opts.enemyPow)) ? opts.enemyPow : getSpotEnemyPower(spot);
        if (stats.count <= 0) {
          tacEl.className = 'ts-we-tactical lose';
          tacEl.innerHTML = '<span>⚪ Selecione tropas</span><span>0 vs ' + formatNum(ePow) + '</span>';
        } else {
          const b = getTacticalBadge(stats.power, ePow);
          tacEl.className = 'ts-we-tactical ' + b.cls;
          tacEl.innerHTML = '<span>' + b.icon + ' ' + esc(b.label) + '</span><span>' + formatNum(stats.power) + ' vs ' + formatNum(ePow) + '</span>';
        }
      } else if (mode === 'aid') {
        const reward = Math.round((spot.helpGold || 50) * getLiveOpsMult('saque_dobro') * (stats.affinity.lootMult || 1) * (stats.heroBonus.lootMult || 1));
        tacEl.className = 'ts-we-tactical ' + (stats.count > 0 ? 'gather' : 'lose');
        tacEl.innerHTML = '<span>🤝 Reforço Aliado</span><span>🪙 +' + formatNum(reward) + ' Ouro</span>';
      } else {
        const meta = RES_LABELS[spot.res] || RES_LABELS.gold;
        const stock = getSpotStock(spot);
        const pct = stock > 0 ? Math.min(100, Math.round((Math.min(stock, stats.carryCap) / stock) * 100)) : 0;
        const liveMult = getLiveOpsMult('saque_dobro');
        tacEl.className = 'ts-we-tactical ' + (stats.count > 0 ? (pct >= 80 ? 'win' : 'gather') : 'lose');
        const extraG = [];
        if (liveMult > 1) extraG.push(liveMult + 'x');
        if ((stats.richVeinMult || 1) >= 2) extraG.push('✨×' + stats.richVeinMult);
        if ((stats.streakNextPct || 0) > 0) extraG.push('🔥+' + stats.streakNextPct + '%');
        tacEl.innerHTML = '<span>' + meta.icon + ' Coleta Est.: +' + formatNum(stats.gatherYield) + (extraG.length ? ' (' + extraG.join(' ') + ')' : '') + '</span><span>' + pct + '% do nó</span>';
      }
    }

    const affBox = overlayEl.querySelector('#ts-we-affinity-box');
    if (affBox) {
      const aff = stats.affinity;
      if (aff && aff.items && aff.items.length > 0) {
        affBox.style.display = 'flex';
        affBox.classList.toggle('has-combo', !!aff.combo);
        const lines = aff.items.map((it) =>
          '<div><strong style="color:' + it.color + ';">[' + esc(it.tier || 'A') + '] ' + it.icon + ' ' + esc(it.short) + ' Nv.' + it.level + ':</strong> ' + esc(it.note) + '</div>'
        ).join('');
        const comboHtml = aff.combo
          ? '<div style="color:#fde047;font-weight:800;margin-top:2px;">✨ Combo de Esquadrão: ' + esc(aff.combo.name) + ' (' + esc(aff.combo.summary) + (aff.combo.isBest ? ' • ideal neste alvo' : ' • parcial neste alvo') + ')</div>'
          : '';
        const sumHtml = '<div style="color:#93c5fd;font-size:9.6px;">Total vs ' + esc(aff.categoryLabel) + ' (varia por alvo/nível): <strong>' + esc(aff.summary) + '</strong></div>';
        affBox.innerHTML = lines + comboHtml + sumHtml;
      } else {
        affBox.style.display = 'none';
      }
    }

    const tcEl = overlayEl.querySelector('#ts-we-m-troops-count');
    if (tcEl) {
      const freeTot = (free.infantry || 0) + (free.archers || 0) + (free.cavalry || 0);
      tcEl.textContent = formatNum(stats.count) + ' / ' + formatNum(freeTot) + ' tropas';
    }

    const metPow = overlayEl.querySelector('#ts-we-met-power');
    const metTrv = overlayEl.querySelector('#ts-we-met-travel');
    const metCar = overlayEl.querySelector('#ts-we-met-carry');
    const trvMs = mode === 'intercept' ? Math.max(2000, Math.round(stats.travelMs * 0.45)) : (mode === 'aid' ? Math.max(2400, Math.round(stats.travelMs * 0.85)) : stats.travelMs);
    if (metPow) metPow.textContent = '⚔️ ' + formatNum(stats.power);
    if (metTrv) metTrv.textContent = '⏱️ ' + formatClockHMS(trvMs / 1000);
    if (metCar) metCar.textContent = '🎒 ' + formatNum(stats.carryCap);

    const eEl = overlayEl.querySelector('#ts-we-m-energy');
    if (eEl) eEl.textContent = energy + '/' + ENERGY_MAX;
    const rgEl = overlayEl.querySelector('#ts-we-m-regen');
    if (rgEl) {
      const ns = getEnergyNextSec(now);
      rgEl.textContent = energy >= ENERGY_MAX ? 'Cheia' : ('+1 em ' + ns + 's');
    }

    const marchBtn = overlayEl.querySelector('#ts-we-march-btn');
    if (marchBtn) {
      const fullMarches = state.marches.length >= MAX_MARCHES;
      const noEnergy = energy < energyCost;
      const noTroops = stats.count <= 0;
      marchBtn.disabled = fullMarches || noEnergy || noTroops;
      if (fullMarches) marchBtn.textContent = 'Limite de Marchas (2/2)';
      else if (noEnergy) marchBtn.textContent = 'Energia Insuficiente (' + energy + '/' + energyCost + ')';
      else if (noTroops) marchBtn.textContent = 'Selecione ao menos 1 tropa';
      else if (mode === 'caravan') marchBtn.textContent = '💰 Emboscar Caravana (⚡-' + energyCost + ')';
      else if (mode === 'intercept') marchBtn.textContent = '⚔️ Interceptar (⚡-' + energyCost + ')';
      else if (mode === 'aid') marchBtn.textContent = '🤝 Enviar Reforço (⚡-' + energyCost + ')';
      else marchBtn.textContent = (mode === 'raid' ? '⚔️ Marchar (⚡-' : '🚩 Marchar (⚡-') + energyCost + ')';
    }
  }

  function openSpotModal(spotId) {
    const spot = getSpotById(spotId); if (!spot) return;
    if (searchOpen) closeSearchPanel();
    syncEnergy(Date.now());
    initDraftHeroes();
    applyTroopPreset('balanced');
    activeModal = { kind: 'spot', spotId: spot.id, step: 'card' };
    renderModal(); if (overlayEl) overlayEl.style.display = 'flex';
  }
  function openCaravanModal() {
    const cv = getCaravanInfo(Date.now());
    if (!cv) { showToast('Nenhuma Caravana Dourada na estrada agora.', 'err'); return; }
    if (searchOpen) closeSearchPanel();
    syncEnergy(Date.now());
    initDraftHeroes();
    applyTroopPreset('max');
    activeModal = { kind: 'caravan', step: 'card' };
    renderModal(); if (overlayEl) overlayEl.style.display = 'flex';
  }
  function focusCaravan(openAfter) {
    const cv = getCaravanInfo(Date.now());
    if (!cv) { showToast('Caravana Dourada indisponível no momento.', 'err'); return false; }
    closeSearchPanel();
    searchHighlight = { spotId: 'caravan_gold', x: cv.x, y: cv.y, color: '#facc15', until: Date.now() + 5600 };
    focusOnWorld(cv.x, cv.y, Math.max(0.95, cam.zoom));
    ensureLoop();
    if (openAfter) openCaravanModal();
    return true;
  }
  function repeatMarch(entry) {
    if (!entry || !entry.spotId) { showToast('Registro inválido para repetir marcha.', 'err'); return false; }
    const spot = getSpotById(entry.spotId);
    if (!spot) { showToast('Destino não encontrado no mapa.', 'err'); return false; }
    const now = Date.now();
    syncEnergy(now);
    const bossSt = getRpgBossState(spot.id);
    if (getSpotRespawnAt(spot.id) > now || (bossSt && bossSt.respawnSec > 0)) {
      showToast(spot.short + ' ainda está em recuperação.', 'err'); return false;
    }
    if (spot.kind === 'bot' && getBotCooldownLeft(spot.id, now) > 0) {
      showToast(spot.short + ' em trégua/cooldown. Aguarde.', 'err'); return false;
    }
    if (state.marches.length >= MAX_MARCHES) {
      showToast('Limite de ' + MAX_MARCHES + ' marchas simultâneas atingido!', 'err'); return false;
    }
    if (findMarchForSpot(spot.id)) {
      showToast('Já há uma marcha ativa para ' + spot.short + '.', 'err'); return false;
    }
    const cost = getEnergyCost(spot);
    if (state.energy < cost) {
      showToast('Energia insuficiente (' + state.energy + '/' + cost + ').', 'err'); return false;
    }
    const free = getFreeTroopsByType();
    const req = entry.troops || { infantry: 0, archers: 0, cavalry: 0 };
    if (safeInt(req.infantry, 0, 0) > free.infantry || safeInt(req.archers, 0, 0) > free.archers || safeInt(req.cavalry, 0, 0) > free.cavalry) {
      showToast('Tropas livres insuficientes p/ repetir (livre: I' + free.infantry + '/A' + free.archers + '/C' + free.cavalry + ').', 'err');
      return false;
    }
    const totalReq = safeInt(req.infantry, 0, 0) + safeInt(req.archers, 0, 0) + safeInt(req.cavalry, 0, 0);
    if (totalReq <= 0) {
      showToast('Registro sem tropas para repetir.', 'err'); return false;
    }
    const nav = document.querySelector('.nav-btn[data-tab="world"]');
    if (nav && typeof nav.click === 'function') nav.click();
    handleWorldOpen();
    let ok = false;
    if (entry.type === 'gather') ok = startGather(spot.id, req, entry.heroes || []);
    else if (entry.type === 'aid') ok = startAllyAid(spot.id, req, entry.heroes || []);
    else ok = startRaid(spot.id, req, entry.heroes || []);
    if (ok) focusOnWorld(spot.x, spot.y, Math.max(0.88, cam.zoom));
    return !!ok;
  }
  function openInvasionModal() {
    if (!state.invasion) { showToast('Nenhuma invasão ativa no momento.', 'err'); return; }
    if (searchOpen) closeSearchPanel();
    syncEnergy(Date.now());
    initDraftHeroes();
    applyTroopPreset('max');
    activeModal = { kind: 'invasion', step: 'card' };
    renderModal(); if (overlayEl) overlayEl.style.display = 'flex';
  }
  function openCastleModal() {
    if (searchOpen) closeSearchPanel();
    syncEnergy(Date.now());
    activeModal = { kind: 'castle' };
    renderModal(); if (overlayEl) overlayEl.style.display = 'flex';
  }
  function closeModal() { activeModal = null; if (overlayEl) overlayEl.style.display = 'none'; }

  function renderModal() {
    if (!overlayEl || !activeModal) return;
    const now = Date.now();
    const energy = syncEnergy(now);
    const nextRegenSec = getEnergyNextSec(now);
    const regenLabel = energy >= ENERGY_MAX ? 'Cheia' : ('+1 em ' + nextRegenSec + 's');

    if (activeModal.kind === 'castle') {
      const pending = totalPendingLoot(), summary = formatLootSummary(state.pendingLoot);
      const free = getFreeTroopsByType();
      const wallLv = getWallLevel();
      const garPow = getGarrisonDefensePower();
      const canonPow = (window.TDS_GAME && typeof window.TDS_GAME.getKingdomPower === 'function') ? Number(window.TDS_GAME.getKingdomPower()) : 0;
      const idn = WD && typeof WD.getPlayerIdentity === 'function' ? WD.getPlayerIdentity() : { label: 'Cavaleiro', fortLv: 1, power: canonPow || getPlayerAttackPower(), avatarSrc: 'assets/heroes/alaric.png' };
      const castleKingdomPower = canonPow > 0 ? canonPow : (idn.power || getPlayerAttackPower());
      const bm = WD && WD.BIOMES ? (WD.BIOMES[WD.biomeAt(CASTLE_POS.gx, CASTLE_POS.gy)] || WD.BIOMES.plains) : { name: 'Planície' };
      overlayEl.innerHTML =
        '<div class="ts-we-modal"><div class="ts-we-mhead"><div style="display:flex;align-items:center;gap:8px;min-width:0;">' +
        '<img src="' + esc(idn.avatarSrc || 'assets/heroes/alaric.png') + '" alt="Avatar" style="width:30px;height:30px;border-radius:8px;border:1.5px solid #d9b24a;object-fit:cover;object-position:50% 18%;flex-shrink:0;" />' +
        '<div style="min-width:0;"><h3 style="margin:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">🏰 ' + esc(idn.label) + '</h3>' +
        '<div style="font-size:10px;color:#cbd5e1;">Fortaleza Nv.' + idn.fortLv + ' • X:' + CASTLE_POS.gx + ' Y:' + CASTLE_POS.gy + ' • ' + esc(bm.name) + '</div></div>' +
        '</div><button type="button" class="ts-we-close" id="ts-we-mclose">✕</button></div>' +
        '<div class="ts-we-mbody"><div class="ts-we-statbox">' +
        '<div class="ts-we-stat"><span>Tropas Livres</span><strong>' + formatNum(getAvailableGuards()) + ' / ' + formatNum(getTotalTroops()) + '</strong></div>' +
        '<div class="ts-we-stat"><span>Energia</span><strong>⚡ <span id="ts-we-m-energy">' + energy + '/' + ENERGY_MAX + '</span></strong></div>' +
        '<div class="ts-we-stat"><span>Defesa (Muralha Nv.' + wallLv + ')</span><strong style="color:#93c5fd;">🛡️ ' + formatNum(garPow) + '</strong></div>' +
        '<div class="ts-we-stat"><span>Poder Reino</span><strong>⚔️ ' + formatNum(castleKingdomPower) + '</strong></div>' +
        '<div class="ts-we-stat"><span>Invasões Repelidas</span><strong>' + formatNum(state.stats.invasionsDefended) + '</strong></div>' +
        '<div class="ts-we-stat"><span>Aliados Ajudados</span><strong>' + formatNum(state.stats.botsHelped) + '</strong></div></div>' +
        '<p class="ts-we-note">Disponível: 🛡️ ' + formatNum(free.infantry) + ' Inf • 🏹 ' + formatNum(free.archers) + ' Arq • 🐎 ' + formatNum(free.cavalry) + ' Cav • Regen: <strong id="ts-we-m-regen">' + esc(regenLabel) + '</strong></p>' +
        '<div class="ts-we-reloc-box">' +
          '<div class="ts-we-reloc-head"><span>🗺️ Realocar Castelo (Grade 0–99)</span><span style="color:#fde68a;">Atual: (' + CASTLE_POS.gx + ', ' + CASTLE_POS.gy + ')</span></div>' +
          '<div class="ts-we-reloc-row">' +
            '<label>X <input type="number" id="ts-we-reloc-x" min="0" max="99" value="' + CASTLE_POS.gx + '" /></label>' +
            '<label>Y <input type="number" id="ts-we-reloc-y" min="0" max="99" value="' + CASTLE_POS.gy + '" /></label>' +
            '<button type="button" class="ts-we-qbtn" id="ts-we-reloc-btn">Mover</button>' +
            '<button type="button" class="ts-we-qbtn" id="ts-we-reloc-rand" title="Escolher ponto livre aleatório">🎲</button>' +
          '</div>' +
          '<div class="ts-we-reloc-presets">' +
            '<button type="button" class="ts-we-reloc-chip" data-rel="47,53">🔥 Centro (47,53)</button>' +
            '<button type="button" class="ts-we-reloc-chip" data-rel="24,42">🌲 Floresta (24,42)</button>' +
            '<button type="button" class="ts-we-reloc-chip" data-rel="74,64">🏜️ Deserto (74,64)</button>' +
          '</div>' +
        '</div>' +
        (pending > 0 ? '<p class="ts-we-note good">Saque pendente: <strong>' + esc(summary) + '</strong></p><button type="button" class="ts-we-btn green" id="ts-we-mapply">Aplicar Saque no Reino</button>' : '<p class="ts-we-note">Defenda invasões automaticamente com a guarnição + Muralha ou intercepte na estrada com a Carruagem.</p>') +
        '<button type="button" class="ts-we-btn red" id="ts-we-minvade"' + (state.invasion ? ' disabled' : '') + '>' + (state.invasion ? '⚠️ Invasão em Andamento' : '⚔️ Provocar Invasão (Testar)') + '</button>' +
        '<button type="button" class="ts-we-btn" id="ts-we-mcenter">Centralizar Câmera</button></div></div>';
      overlayEl.querySelector('#ts-we-mclose').addEventListener('click', closeModal);
      overlayEl.querySelector('#ts-we-mcenter').addEventListener('click', () => { centerOnCastle(true); closeModal(); });
      const ap = overlayEl.querySelector('#ts-we-mapply');
      if (ap) ap.addEventListener('click', () => { commitPendingLootToKingdom(); closeModal(); });
      const pv = overlayEl.querySelector('#ts-we-minvade');
      if (pv) pv.addEventListener('click', () => { triggerInvasion(true); closeModal(); });
      const rxEl = overlayEl.querySelector('#ts-we-reloc-x');
      const ryEl = overlayEl.querySelector('#ts-we-reloc-y');
      overlayEl.querySelectorAll('[data-rel]').forEach((chip) => {
        chip.addEventListener('click', () => {
          const parts = String(chip.getAttribute('data-rel') || '').split(',');
          if (rxEl && parts[0]) rxEl.value = parts[0];
          if (ryEl && parts[1]) ryEl.value = parts[1];
        });
      });
      const rRand = overlayEl.querySelector('#ts-we-reloc-rand');
      if (rRand && WD && typeof WD.findSafeRelocateCoord === 'function') {
        rRand.addEventListener('click', () => {
          const p = WD.findSafeRelocateCoord();
          if (rxEl) rxEl.value = String(p.gx);
          if (ryEl) ryEl.value = String(p.gy);
        });
      }
      const rGo = overlayEl.querySelector('#ts-we-reloc-btn');
      if (rGo) {
        rGo.addEventListener('click', () => {
          const gx = rxEl ? Number(rxEl.value) : CASTLE_POS.gx;
          const gy = ryEl ? Number(ryEl.value) : CASTLE_POS.gy;
          const out = relocateCastle(gx, gy);
          if (!out.ok) showToast(out.reason || 'Coordenada indisponível.', 'err');
          else closeModal();
        });
      }
      return;
    }

    const isInvModal = activeModal.kind === 'invasion';
    const isCavModal = activeModal.kind === 'caravan';
    const inv = isInvModal ? state.invasion : null;
    if (isInvModal && !inv) { closeModal(); return; }
    const cvInfo = isCavModal ? getCaravanInfo(now) : null;
    if (isCavModal && !cvInfo) { closeModal(); return; }

    const spot = isCavModal
      ? makeCaravanSpot(cvInfo)
      : (isInvModal ? (getSpotById(inv.sourceSpotId) || SPOTS[0]) : getSpotById(activeModal.spotId));
    if (!spot) return;

    const lv = isInvModal ? inv.level : (isCavModal ? 3 : getSpotLevel(spot));
    const march = isCavModal
      ? (state.marches.find((x) => x.type === 'caravan') || null)
      : (isInvModal ? (inv.interceptMarchId ? state.marches.find((x) => x.id === inv.interceptMarchId) : null) : findMarchForSpot(spot.id));
    const bossSt = (!isInvModal && !isCavModal) ? getRpgBossState(spot.id) : null;
    const respawnAt = (isInvModal || isCavModal) ? 0 : Math.max(getSpotRespawnAt(spot.id), (bossSt && bossSt.respawnUntil) || 0);
    const botCdLeft = (!isInvModal && !isCavModal && spot.kind === 'bot') ? getBotCooldownLeft(spot.id, now) : 0;
    const multSaque = getLiveOpsMult('saque_dobro');

    if (march && !(isInvModal && inv.status !== 'marching' && inv.status !== 'intercepted')) {
      const info = getMarchMotion(march, now), isReady = march.type === 'gather' && info.phase === 'ready';
      const label = info.phase === 'outbound'
        ? (march.type === 'intercept' ? 'Correndo para interceptar' : (march.type === 'caravan' ? 'Indo emboscar Caravana' : (march.type === 'aid' ? 'Levando reforço aliado' : 'Marchando pelas estradas')))
        : (info.phase === 'acting'
          ? (march.type === 'aid' ? 'Entregando reforço' : ((march.type === 'raid' || march.type === 'intercept' || march.type === 'caravan') ? 'Combate em andamento' : 'Coletando recursos'))
          : (info.phase === 'returning' ? 'Retornando ao Castelo' : 'Pronto'));
      const hNames = getHeroBonusSummary(march.heroes).names;
      overlayEl.innerHTML =
        '<div class="ts-we-modal"><div class="ts-we-mhead"><h3>' + esc((isInvModal ? inv.icon : spot.icon) + ' ' + (isInvModal ? inv.name : spot.name)) + '</h3><button type="button" class="ts-we-close" id="ts-we-mclose">✕</button></div>' +
        '<div class="ts-we-mbody"><div class="ts-we-statbox">' +
        '<div class="ts-we-stat"><span>Fase Atual</span><strong id="ts-we-mphase">' + esc(label) + '</strong></div>' +
        '<div class="ts-we-stat"><span>Restante</span><strong id="ts-we-mrem">' + formatDuration(info.remSec) + '</strong></div></div>' +
        (hNames.length ? '<p class="ts-we-note">Comandantes: <strong>' + esc(hNames.join(' & ')) + '</strong> • ' + formatNum(march.guards) + ' tropas</p>' : '') +
        '<div class="ts-we-mbar"><div id="ts-we-mfill" class="ts-we-mfill ' + ((march.type === 'raid' || march.type === 'intercept' || march.type === 'caravan') ? 'raid' : '') + '" style="width:' + info.progress.toFixed(1) + '%"></div></div>' +
        (isReady ? '<button type="button" class="ts-we-btn green" id="ts-we-mcol">Recolher Saque</button>' : '<button type="button" class="ts-we-btn" id="ts-we-mclose2">Acompanhar no Mapa</button>') + '</div></div>';
      overlayEl.querySelector('#ts-we-mclose').addEventListener('click', closeModal);
      const c2 = overlayEl.querySelector('#ts-we-mclose2'); if (c2) c2.addEventListener('click', closeModal);
      const col = overlayEl.querySelector('#ts-we-mcol'); if (col) col.addEventListener('click', () => { collectReadyGather(march.id); closeModal(); });
      return;
    }

    if (respawnAt > now || botCdLeft > 0) {
      const waitMs = Math.max(respawnAt - now, botCdLeft);
      const isAlly = isAllyBot(spot);
      overlayEl.innerHTML =
        '<div class="ts-we-modal"><div class="ts-we-mhead"><h3>' + esc(spot.icon + ' ' + spot.name) + '</h3><button type="button" class="ts-we-close" id="ts-we-mclose">✕</button></div>' +
        '<div class="ts-we-mbody"><p class="ts-we-note">' + (isAlly ? 'Aliado já reforçado recentemente. Nova ajuda em ' : 'Em recuperação / trégua. Retorno em ') + '<strong id="ts-we-mresp">' + formatDuration(waitMs / 1000) + '</strong>.</p>' +
        '<button type="button" class="ts-we-btn" id="ts-we-mclose2">Voltar ao Mapa</button></div></div>';
      overlayEl.querySelector('#ts-we-mclose').addEventListener('click', closeModal);
      overlayEl.querySelector('#ts-we-mclose2').addEventListener('click', closeModal);
      return;
    }

    const mode = isCavModal ? 'caravan' : (isInvModal ? 'intercept' : (isAllyBot(spot) ? 'aid' : (isAttackableSpot(spot) ? 'raid' : 'gather')));
    const isRaid = mode === 'raid' || mode === 'intercept' || mode === 'caravan';
    const energyCost = mode === 'caravan' ? cvInfo.energyCost : (mode === 'intercept' ? 10 : getEnergyCost(spot));
    const avail = getAvailableGuards();
    const prepOpts = { mode, energyCost, enemyPow: isCavModal ? cvInfo.power : (isInvModal ? inv.power : getSpotEnemyPower(spot)) };

    // STEP 1: CARTÃO DE ALVO
    if (activeModal.step !== 'prep') {
      const baseTravelStr = formatClockHMS((isCavModal ? computeMarchStats(draft.troops, draft.heroes, spot).travelMs : routeTravelMs(spot.id, 1)) / 1000);
      let statBoxes = '';
      let lootChips = '';
      let subText = '';
      let cardTitle = isInvModal ? inv.name : spot.name;
      let cardIcon = isInvModal ? inv.icon : spot.icon;
      let prepLabel = '⚔️ Preparar Marcha';
      let btnCls = isRaid ? 'red' : '';
      let extraBossHtml = '';

      if (mode === 'caravan') {
        statBoxes =
          '<div class="ts-we-stat"><span>Escolta da Caravana</span><strong style="color:#fde047;">⚔️ ' + formatNum(cvInfo.power) + '</strong></div>' +
          '<div class="ts-we-stat"><span>Tempo Restante</span><strong style="color:#fca5a5;">⏱ ' + formatDuration(cvInfo.remSec) + '</strong></div>';
        lootChips =
          '<span class="ts-we-chip">🪙 +' + formatNum(Math.round(cvInfo.gold * multSaque)) + ' Ouro</span>' +
          '<span class="ts-we-chip live">🎁 ' + (Math.round(cvInfo.chestChance * 100) >= 100 ? 'Baú Misterioso garantido' : (Math.round(cvInfo.chestChance * 100) + '% Baú Misterioso')) + '</span>';
        subText = 'Comboio real cruzando a estrada amarela e a ponte! Intercepte antes de escapar.';
        prepLabel = '💰 Preparar Emboscada';
        btnCls = '';
      } else if (mode === 'intercept') {
        const im = getInvasionMotion(inv, now);
        const garPow = getGarrisonDefensePower();
        const bMeta = RES_LABELS[inv.rewardRes] || RES_LABELS.wood;
        statBoxes =
          '<div class="ts-we-stat"><span>Poder do Invasor</span><strong style="color:#fca5a5;">⚔️ ' + formatNum(inv.power) + '</strong></div>' +
          '<div class="ts-we-stat"><span>Defesa Muralha Nv.' + getWallLevel() + '</span><strong style="color:#93c5fd;">🛡️ ' + formatNum(garPow) + '</strong></div>';
        lootChips =
          '<span class="ts-we-chip">🪙 +' + formatNum(inv.rewardGold) + ' Ouro</span>' +
          '<span class="ts-we-chip">' + bMeta.icon + ' +' + formatNum(inv.rewardAmt) + ' ' + bMeta.name + '</span>';
        subText = 'Chegada em ' + formatDuration(im ? im.remSec : 0) + ' • Intercepte na estrada ou defenda nos portões';
        prepLabel = '⚔️ Interceptar com Carruagem';
      } else if (mode === 'aid') {
        const rewardGold = Math.round((spot.helpGold || 50) * multSaque);
        statBoxes =
          '<div class="ts-we-stat"><span>Relação</span><strong style="color:#93c5fd;">🤝 Aliado</strong></div>' +
          '<div class="ts-we-stat"><span>Poder do Reino</span><strong style="color:#fde047;">🛡️ ' + formatNum(spot.power) + '</strong></div>';
        lootChips =
          '<span class="ts-we-chip">🪙 +' + formatNum(rewardGold) + ' Ouro</span>' +
          (multSaque > 1 ? '<span class="ts-we-chip live">LiveOps ' + multSaque + 'x</span>' : '');
        subText = 'Reino Aliado • Envie reforço para ganhar Ouro • Viagem ~' + baseTravelStr;
        prepLabel = '🤝 Enviar Ajuda / Reforço';
        btnCls = 'green';
      } else if (mode === 'raid') {
        const ePow = getSpotEnemyPower(spot);
        const pPow = getPlayerAttackPower();
        const goldR = Math.round(spot.gold * (1 + (lv - spot.level) * 0.22) * multSaque);
        const bonusR = Math.round(spot.bonusAmt * (1 + (lv - spot.level) * 0.18) * multSaque);
        const bMeta = RES_LABELS[spot.bonusRes] || RES_LABELS.wood;
        statBoxes =
          '<div class="ts-we-stat"><span>Poder Recomendado</span><strong style="color:#fca5a5;">⚔️ ' + formatNum(ePow) + '</strong></div>' +
          '<div class="ts-we-stat"><span>Seu Poder Base</span><strong style="color:#86efac;">🛡️ ' + formatNum(pPow) + '</strong></div>';
        lootChips =
          '<span class="ts-we-chip">🪙 +' + formatNum(goldR) + ' Ouro</span>' +
          '<span class="ts-we-chip">' + bMeta.icon + ' +' + formatNum(bonusR) + ' ' + bMeta.name + '</span>' +
          (multSaque > 1 ? '<span class="ts-we-chip live">LiveOps ' + multSaque + 'x</span>' : '');
        subText = (isRivalBot(spot)
          ? 'Castelo Rival • Atacar e saquear recursos'
          : (spot.isBoss ? 'Chefe de Incursão • Combate Épico' : (spot.isBeast ? 'Fera Selvagem • Caça com saque rico' : (spot.isRaider ? 'Saqueadores • Bando hostil com Ouro e recursos' : 'Incursão PvE • Vitória rende Ouro e recursos')))) + ' • Viagem ~' + baseTravelStr;
        if (isRivalBot(spot)) {
          prepLabel = '⚔️ Atacar / Saquear';
          let hostVal = 0;
          try {
            if (window.TDS_TRIO && typeof window.TDS_TRIO.getBaronHostility === 'function') {
              hostVal = window.TDS_TRIO.getBaronHostility(spot.id);
            }
          } catch (_) {}
          const hNote = hostVal >= 100
            ? '⚠️ Retaliação ativa!'
            : (hostVal >= 60 ? '😠 Clã prestes a retaliar em 100%!' : 'Atacar a região aumenta a Hostilidade.');
          extraBossHtml =
            '<div class="ts-we-hostbox">' +
              '<div style="display:flex;justify-content:space-between;align-items:center;font-weight:800;">' +
                '<span>😠 Hostilidade [' + esc(spot.tag || 'RIVAL') + ']</span>' +
                '<span style="color:' + (hostVal >= 60 ? '#fca5a5' : '#fde68a') + ';">' + hostVal + '% / 100%</span>' +
              '</div>' +
              '<div class="ts-we-hostbar"><div class="ts-we-hostfill" style="width:' + hostVal + '%"></div></div>' +
              '<div style="font-size:9.5px;color:#fed7aa;">' + hNote + '</div>' +
            '</div>';
        }
        if (bossSt) {
          const rActive = bossSt.rally && !bossSt.rally.resolved;
          extraBossHtml =
            '<div class="ts-we-bossbox">' +
              '<div style="display:flex;justify-content:space-between;align-items:center;font-weight:800;">' +
                '<span>👑 Vida Persistente</span>' +
                '<span style="color:#fde047;">' + formatNum(bossSt.hp) + ' / ' + formatNum(bossSt.maxHp) + ' (' + Math.round(bossSt.pct) + '%)</span>' +
              '</div>' +
              '<div class="ts-we-bhbar"><div class="ts-we-bhfill" style="width:' + bossSt.pct + '%"></div>' +
                '<span class="ts-we-bhtick" style="left:25%"></span><span class="ts-we-bhtick" style="left:50%"></span><span class="ts-we-bhtick" style="left:75%"></span></div>' +
              '<div style="font-size:9.6px;color:#cbd5e1;">Fases: ' + bossSt.milestones.map((m) => (bossSt.claimedMilestones.includes(m) ? '✅' : '○') + m + '%').join(' • ') + ' • Abate dropa 🎁 Baú!</div>' +
              '<button type="button" class="ts-we-btn" id="ts-we-boss-rally-btn" style="padding:7px 10px;font-size:11px;">' + (rActive ? '📯 Ver Rally Ativo na Aliança' : '📯 Convocar Rally da Aliança') + '</button>' +
            '</div>';
        }
      } else {
        const meta = RES_LABELS[spot.res] || RES_LABELS.gold;
        const stock = getSpotStock(spot);
        const rvCard = getTrioRichVein(spot.id, now);
        const stCard = getTrioStreak(now);
        const rvMult = rvCard ? rvCard.mult : 1;
        const stMult = stCard && stCard.armed ? (1 + stCard.nextBonus) : 1;
        statBoxes =
          '<div class="ts-we-stat"><span>Estoque no Nó</span><strong>' + meta.icon + ' ' + formatNum(stock) + '</strong></div>' +
          '<div class="ts-we-stat"><span>Tempo de Coleta</span><strong>' + spot.durationSec + 's</strong></div>';
        lootChips =
          '<span class="ts-we-chip">' + meta.icon + ' até +' + formatNum(Math.round(stock * multSaque * rvMult * stMult)) + ' ' + meta.name + '</span>' +
          (rvCard ? '<span class="ts-we-chip live">✨ Veio Rico ×' + rvCard.mult + ' (' + formatDuration(rvCard.remSec) + ')</span>' : '') +
          (stCard && stCard.armed ? '<span class="ts-we-chip live">🔥 Seq. Nv.' + stCard.nextLevel + ' (+' + Math.round(stCard.nextBonus * 100) + '%)</span>' : '') +
          (multSaque > 1 ? '<span class="ts-we-chip live">LiveOps ' + multSaque + 'x</span>' : '');
        subText = (rvCard ? '✨ Veio Rico! Chance extra de Escama/Baú • ' : 'Nó de Coleta • ') + 'Viagem ~' + baseTravelStr;
      }

      const fullMarches = state.marches.length >= MAX_MARCHES;
      const noTroops = avail <= 0;
      const noEnergy = energy < energyCost;
      const invBusy = mode === 'intercept' && inv.status !== 'marching';
      const canPrep = !fullMarches && !noTroops && !noEnergy && !invBusy;
      const prepText = invBusy
        ? 'Invasor já em combate!'
        : (fullMarches ? 'Limite de Marchas (2/2)' : (noTroops ? 'Sem Tropas Livres' : (noEnergy ? 'Energia Insuficiente (' + energy + '/' + energyCost + ')' : prepLabel)));

      overlayEl.innerHTML =
        '<div class="ts-we-modal">' +
        '<div class="ts-we-mhead"><h3>' + esc(cardIcon + ' ' + (isInvModal ? 'Invasão' : spot.short)) + '</h3><button type="button" class="ts-we-close" id="ts-we-mclose">✕</button></div>' +
        '<div class="ts-we-mbody">' +
        '<div class="ts-we-tcard ' + (isRaid ? 'raid' : '') + '">' +
        '<div class="ts-we-ticon">' + cardIcon + '</div>' +
        '<div class="ts-we-tinfo">' +
        '<div class="ts-we-tname">' + esc(cardTitle) + ' <span class="ts-we-lvpill ' + (isRaid ? 'raid' : '') + '">Nv. ' + lv + '</span></div>' +
        '<div class="ts-we-tsub"' + (mode === 'intercept' ? ' id="ts-we-inv-sub"' : '') + '>' + esc(subText) + '</div>' +
        '</div></div>' +
        extraBossHtml +
        '<div class="ts-we-statbox">' + statBoxes + '</div>' +
        '<div class="ts-we-loot-box"><div class="ts-we-sec-lbl"><span>' + (mode === 'aid' ? 'Recompensa de Ajuda' : 'Saque Possível') + '</span><span>' + (mode === 'gather' ? 'Por viagem' : (mode === 'aid' ? 'Ao retornar' : 'Ao vencer')) + '</span></div>' +
        '<div class="ts-we-loot-row">' + lootChips + '</div></div>' +
        '<div class="ts-we-energy-row"><span>Custo de Energia: <strong>⚡ -' + energyCost + '</strong></span>' +
        '<span class="ts-we-energy-pill">Você: <strong id="ts-we-m-energy">' + energy + '/' + ENERGY_MAX + '</strong> (<span id="ts-we-m-regen">' + esc(regenLabel) + '</span>)</span></div>' +
        '<button type="button" class="ts-we-btn ' + btnCls + '" id="ts-we-prep-btn" ' + (canPrep ? '' : 'disabled') + '>' + esc(prepText) + '</button>' +
        '</div></div>';

      overlayEl.querySelector('#ts-we-mclose').addEventListener('click', closeModal);
      const rb = overlayEl.querySelector('#ts-we-boss-rally-btn');
      if (rb && bossSt) {
        rb.addEventListener('click', () => {
          if (window.TDS_WORLD_RPG && (!bossSt.rally || bossSt.rally.resolved)) {
            window.TDS_WORLD_RPG.startBossRally(spot.id);
          }
          closeModal();
          if (window.TDS_ALLIANCE && typeof window.TDS_ALLIANCE.openRallies === 'function') {
            window.TDS_ALLIANCE.openRallies();
          }
        });
      }
      const pBtn = overlayEl.querySelector('#ts-we-prep-btn');
      if (pBtn) pBtn.addEventListener('click', () => {
        activeModal.step = 'prep';
        renderModal();
      });
      return;
    }

    // STEP 2: TELA DE SELEÇÃO DE MARCHA (HERÓIS + TROPAS + INDICADOR TÁTICO)
    const free = clampDraftToFree();
    const hTierPill = (h) => {
      const t = h && h.tier ? h.tier : 'A';
      const col = (h && (h.borderColor || h.color)) || '#94a3b8';
      return '<span class="ts-we-htier' + (t === 'SSS+' ? ' prismatic' : '') + '" style="color:' + col + ';border-color:' + col + ';">' + esc(t) + '</span>';
    };
    const hAvaHtml = (h, sz) => {
      if (!h) return '➕';
      if (window.TDS_HEROES && typeof window.TDS_HEROES.buildHeroPortraitHtml === 'function') {
        return window.TDS_HEROES.buildHeroPortraitHtml(h, sz || 30);
      }
      const url = 'assets/heroes/' + h.id + '.png';
      const svgFb = (!h.starter && window.TDS_HEROES && typeof window.TDS_HEROES.buildHeroSvg === 'function')
        ? window.TDS_HEROES.buildHeroSvg(h, sz || 28)
        : ('<span>' + h.icon + '</span>');
      return '<span style="position:relative;display:inline-flex;align-items:center;justify-content:center;width:' + (sz || 28) + 'px;height:' + (sz || 28) + 'px;border-radius:7px;overflow:hidden;">' +
        '<img src="' + url + '" alt="' + esc(h.name) + '" style="width:100%;height:100%;object-fit:cover;object-position:50% 18%;display:block;" onerror="var p=this.parentNode;if(p){this.style.display=\'none\';var s=p.querySelector(\'.ts-we-fb\');if(s)s.style.display=\'grid\';}"/>' +
        '<span class="ts-we-fb" style="display:none;place-items:center;width:100%;height:100%;">' + svgFb + '</span>' +
        '</span>';
    };
    const hSlotHtml = (idx) => {
      const hid = draft.heroes[idx];
      const h = hid ? getHeroById(hid) : null;
      const roleLbl = idx === 0 ? 'Principal' : 'Secundário';
      const activeCls = draft.pickerSlot === idx ? ' active' : '';
      if (!h || !isPlayableHero(h)) {
        return '<button type="button" class="ts-we-hslot empty' + activeCls + '" data-hslot="' + idx + '">' +
          '<div class="ts-we-hava">➕</div><div class="ts-we-htxt"><span class="ts-we-hrole">' + roleLbl + '</span>' +
          '<span class="ts-we-hname">Escolher Herói</span><span class="ts-we-hbon" style="color:#94a3b8;">Toque p/ selecionar</span></div></button>';
      }
      const bCol = h.borderColor || h.color || '#d9b24a';
      return '<button type="button" class="ts-we-hslot' + activeCls + '" style="border-color:' + bCol + '99;" data-hslot="' + idx + '">' +
        '<div class="ts-we-hava" style="border-color:' + bCol + 'aa;">' + hAvaHtml(h, 28) + '</div>' +
        '<div class="ts-we-htxt"><span class="ts-we-hrole">' + roleLbl + ' ' + hTierPill(h) + ' ' + (h.stars > 1 ? (h.stars + '★') : '') + '</span>' +
        '<span class="ts-we-hname">' + esc(h.name) + '</span>' +
        '<span class="ts-we-hbon">' + esc(h.shortBonus) + '</span></div></button>';
    };

    let pickerHtml = '';
    if (draft.pickerSlot === 0 || draft.pickerSlot === 1) {
      const curSlot = draft.pickerSlot;
      const otherSlot = curSlot === 0 ? 1 : 0;
      const tierOrder = { 'SSS+': 5, SSS: 4, SS: 3, S: 2, A: 1 };
      const roster = getAllPlayableHeroes().slice().sort((a, b) => (tierOrder[b.tier] || 1) - (tierOrder[a.tier] || 1));
      const opts = roster.map((h) => {
        const isSel = draft.heroes[curSlot] === h.id;
        const inOther = draft.heroes[otherSlot] === h.id;
        const bCol = h.borderColor || h.color || '#64748b';
        return '<button type="button" class="ts-we-hopt' + (isSel ? ' selected' : '') + (inOther ? ' in-other' : '') + '" style="border-color:' + (isSel ? '#facc15' : bCol + '88') + ';" data-pick-hero="' + h.id + '">' +
          '<span style="display:grid;place-items:center;width:26px;height:26px;font-size:17px;flex-shrink:0;">' + hAvaHtml(h, 26) + '</span>' +
          '<span class="ts-we-hopt-meta"><strong>' + hTierPill(h) + ' ' + esc(h.short || h.name) + (h.stars > 1 ? (' ' + h.stars + '★') : '') + (inOther ? ' ⇄' : '') + '</strong><span>' + esc(h.shortBonus) + '</span></span></button>';
      }).join('');
      const rmBtn = draft.heroes[curSlot]
        ? '<button type="button" class="ts-we-hopt clear" data-pick-hero="">Remover do slot ' + (curSlot === 0 ? 'Principal' : 'Secundário') + '</button>'
        : '';
      const recBtn = (window.TDS_HEROES && typeof window.TDS_HEROES.openRecruitModal === 'function')
        ? '<button type="button" class="ts-we-hopt clear" style="color:#d8b4fe;border-color:rgba(168,85,247,0.45);" id="ts-we-open-recruit">🎟️ Recrutar Novos Heróis (' + formatNum(window.TDS_HEROES.getTokens()) + ' fichas)</button>'
        : '';
      pickerHtml = '<div class="ts-we-hpicker">' + opts + rmBtn + recBtn + '</div>';
    }

    const troopRowsHtml = TROOP_META.map((tm) => {
      const maxT = free[tm.id];
      const cur = draft.troops[tm.id];
      return '<div class="ts-we-trow">' +
        '<div class="ts-we-trow-head"><span>' + tm.icon + ' <span style="color:' + tm.color + ';font-weight:700;">' + tm.name + '</span></span>' +
        '<strong id="ts-we-tval-' + tm.id + '">' + formatNum(cur) + ' / ' + formatNum(maxT) + '</strong></div>' +
        '<div class="ts-we-tctrl">' +
        '<button type="button" class="ts-we-step" id="ts-we-tdec-' + tm.id + '" data-step-t="' + tm.id + '" data-delta="-1"' + (cur <= 0 ? ' disabled' : '') + '>−</button>' +
        '<input type="range" id="ts-we-trange-' + tm.id + '" data-range-t="' + tm.id + '" min="0" max="' + Math.max(0, maxT) + '" value="' + cur + '"' + (maxT <= 0 ? ' disabled' : '') + ' />' +
        '<button type="button" class="ts-we-step" id="ts-we-tinc-' + tm.id + '" data-step-t="' + tm.id + '" data-delta="1"' + (cur >= maxT ? ' disabled' : '') + '>+</button>' +
        '</div></div>';
    }).join('');

    const stats = computeMarchStats(draft.troops, draft.heroes, spot);
    const freeTot = (free.infantry || 0) + (free.archers || 0) + (free.cavalry || 0);
    const ePow = prepOpts.enemyPow;

    overlayEl.innerHTML =
      '<div class="ts-we-modal">' +
      '<div class="ts-we-mhead"><div class="ts-we-mhead-l"><button type="button" class="ts-we-back" id="ts-we-back">← Alvo</button>' +
      '<h3>' + esc((isInvModal ? inv.icon : spot.icon) + ' ' + (isInvModal ? 'Interceptar' : spot.short) + ' • Nv.' + lv) + '</h3></div>' +
      '<button type="button" class="ts-we-close" id="ts-we-mclose">✕</button></div>' +
      '<div class="ts-we-mbody">' +
      '<div class="ts-we-sec-lbl"><span>Comandantes (até 2)</span><span>⚡ <span id="ts-we-m-energy">' + energy + '/' + ENERGY_MAX + '</span> • <span id="ts-we-m-regen">' + esc(regenLabel) + '</span></span></div>' +
      '<div class="ts-we-hslots">' + hSlotHtml(0) + hSlotHtml(1) + '</div>' +
      pickerHtml +
      '<div id="ts-we-affinity-box" class="ts-we-affbox" style="display:none;"></div>' +
      '<div class="ts-we-sec-lbl"><span>Composição de Tropas</span><span id="ts-we-m-troops-count">' + formatNum(stats.count) + ' / ' + formatNum(freeTot) + ' tropas</span></div>' +
      '<div class="ts-we-presets">' +
      '<button type="button" class="ts-we-pbtn" data-preset="balanced">Equilibrada</button>' +
      '<button type="button" class="ts-we-pbtn" data-preset="max">Máximo</button>' +
      '<button type="button" class="ts-we-pbtn" data-preset="clear">Limpar</button></div>' +
      '<div class="ts-we-tlist">' + troopRowsHtml + '</div>' +
      '<div id="ts-we-tactical" class="ts-we-tactical"></div>' +
      '<div class="ts-we-metrics">' +
      '<div class="ts-we-metric"><span>Poder Marcha</span><strong id="ts-we-met-power">⚔️ ' + formatNum(stats.power) + '</strong></div>' +
      '<div class="ts-we-metric"><span>Viagem (Ida)</span><strong id="ts-we-met-travel">⏱️ ' + formatClockHMS(stats.travelMs / 1000) + '</strong></div>' +
      '<div class="ts-we-metric"><span>Carga Máx.</span><strong id="ts-we-met-carry">🎒 ' + formatNum(stats.carryCap) + '</strong></div>' +
      '</div>' +
      (isRaid ? '<p class="ts-we-note">Inimigo: <strong>⚔️ ' + formatNum(ePow) + '</strong> • Energia: <strong>⚡ -' + energyCost + '</strong> (Carruagem do Faraó em velocidade real).</p>' : (mode === 'aid' ? '<p class="ts-we-note">Sem risco de derrota! Sua carruagem leva apoio e volta com Ouro aliado.</p>' : '<p class="ts-we-note">Coleta: <strong>' + spot.durationSec + 's</strong> no local • Energia: <strong>⚡ -' + energyCost + '</strong> (Kael acelera ida/volta).</p>')) +
      '<button type="button" class="ts-we-btn ' + (isRaid ? 'red' : 'green') + '" id="ts-we-march-btn">Marchar</button>' +
      '</div></div>';

    overlayEl.querySelector('#ts-we-mclose').addEventListener('click', closeModal);
    overlayEl.querySelector('#ts-we-back').addEventListener('click', () => {
      draft.pickerSlot = -1;
      activeModal.step = 'card';
      renderModal();
    });

    overlayEl.querySelectorAll('[data-hslot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const s = Number(btn.getAttribute('data-hslot'));
        draft.pickerSlot = draft.pickerSlot === s ? -1 : s;
        renderModal();
      });
    });

    overlayEl.querySelectorAll('[data-pick-hero]').forEach((btn) => {
      btn.addEventListener('click', () => {
        assignDraftHero(draft.pickerSlot, btn.getAttribute('data-pick-hero') || null);
        renderModal();
      });
    });
    const recShortcut = overlayEl.querySelector('#ts-we-open-recruit');
    if (recShortcut) {
      recShortcut.addEventListener('click', () => {
        closeModal();
        if (window.TDS_HEROES && typeof window.TDS_HEROES.openRecruitModal === 'function') {
          window.TDS_HEROES.openRecruitModal();
        }
      });
    }

    overlayEl.querySelectorAll('.ts-we-pbtn').forEach((btn) => {
      btn.addEventListener('click', () => {
        applyTroopPreset(btn.getAttribute('data-preset') || 'balanced');
        refreshPrepReadouts(spot, prepOpts);
      });
    });

    overlayEl.querySelectorAll('[data-range-t]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const k = inp.getAttribute('data-range-t');
        const freeNow = getFreeTroopsByType();
        draft.troops[k] = clamp(safeInt(inp.value, 0, 0), 0, freeNow[k]);
        draft.preset = 'custom';
        refreshPrepReadouts(spot, prepOpts);
      });
    });

    overlayEl.querySelectorAll('[data-step-t]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = btn.getAttribute('data-step-t');
        const delta = Number(btn.getAttribute('data-delta')) || 0;
        const freeNow = getFreeTroopsByType();
        draft.troops[k] = clamp((draft.troops[k] || 0) + delta, 0, freeNow[k]);
        draft.preset = 'custom';
        refreshPrepReadouts(spot, prepOpts);
      });
    });

    const mBtn = overlayEl.querySelector('#ts-we-march-btn');
    if (mBtn) {
      mBtn.addEventListener('click', () => {
        if (mode === 'caravan') startCaravanIntercept(draft.troops, draft.heroes);
        else if (mode === 'intercept') startIntercept(draft.troops, draft.heroes);
        else if (mode === 'aid') startAllyAid(spot.id, draft.troops, draft.heroes);
        else if (mode === 'raid') startRaid(spot.id, draft.troops, draft.heroes);
        else startGather(spot.id, draft.troops, draft.heroes);
      });
    }

    refreshPrepReadouts(spot, prepOpts);
  }

  function handleWorldOpen() {
    syncWorldBodyClass();
    if (!isWorldTabActive()) { stopLoop(); return; }
    if (!ensureEngineDom()) return;
    loadMapBackground();
    loadWorldSprites();
    loadMarchSheets();
    if (!clouds.length) generateDynamicProps();
    resizeCanvas();
    const r = frameEl ? frameEl.getBoundingClientRect() : null;
    if (!hasCenteredInitial && r && r.width >= 100 && r.height >= 100) {
      hasCenteredInitial = true; centerOnCastle(false);
    }
    syncHud(true); renderCanvas(); ensureLoop();
  }

  function relocateCastle(gx, gy) {
    if (!WD || typeof WD.relocatePlayerCastle !== 'function') {
      return { ok: false, reason: 'Sistema de mapa indisponível.' };
    }
    const res = WD.relocatePlayerCastle(gx, gy);
    if (!res.ok) return res;
    ensureRouteOriginFresh();
    if (isWorldTabActive()) {
      centerOnCastle(true);
      renderCanvas();
    }
    if (activeModal && activeModal.kind === 'castle') closeModal();
    const c = res.coord || CASTLE_POS;
    const bName = (WD.BIOMES[c.biome] && WD.BIOMES[c.biome].name) || '';
    showToast('🏰 Castelo realocado para (X:' + c.gx + ', Y:' + c.gy + (bName ? ' • ' + bName : '') + ')!', 'win');
    return res;
  }

  function init() {
    injectStyles(); loadState(); generateDynamicProps(); loadMapBackground(); loadWorldSprites(); loadMarchSheets();
    let shouldReopen = false;
    try { if (sessionStorage.getItem(REOPEN_FLAG) === '1') { sessionStorage.removeItem(REOPEN_FLAG); shouldReopen = true; } } catch (_) {}

    const worldTab = document.getElementById('tab-world');
    if (worldTab && typeof MutationObserver === 'function') {
      tabObserver = new MutationObserver(() => { syncWorldBodyClass(); if (worldTab.classList.contains('active')) handleWorldOpen(); else stopLoop(); });
      tabObserver.observe(worldTab, { attributes: true, attributeFilter: ['class'] });
    }
    if (typeof ResizeObserver === 'function') {
      const target = document.getElementById('world-frame');
      if (target) { resizeObserver = new ResizeObserver(() => { if (isWorldTabActive()) { resizeCanvas(); renderCanvas(); } }); resizeObserver.observe(target); }
    }
    window.addEventListener('resize', () => { if (isWorldTabActive()) { resizeCanvas(); renderCanvas(); } }, { passive: true });
    window.addEventListener('tds-citadel-sys-ready', () => { if (isWorldTabActive()) syncHud(true); });
    window.addEventListener('tds-profile-updated', () => { refreshPlayerAvatarImg(); if (isWorldTabActive()) renderCanvas(); });
    window.addEventListener('tds-power-updated', () => {
      if (isWorldTabActive()) {
        renderCanvas();
        if (activeModal && activeModal.kind === 'castle' && overlayEl && overlayEl.style.display === 'flex') renderModal();
      }
    });
    window.addEventListener('tds-castle-relocated', () => { ensureRouteOriginFresh(); if (isWorldTabActive()) renderCanvas(); });
    setTimeout(() => { if (isWorldTabActive()) syncHud(true); }, 180);
    document.addEventListener('click', (e) => {
      if (e.target && typeof e.target.closest === 'function' && e.target.closest('.nav-btn[data-tab="world"]')) { setTimeout(handleWorldOpen, 30); }
    }, { passive: true });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (overlayEl && overlayEl.style.display === 'flex') closeModal();
      else if (searchOpen) closeSearchPanel();
    });
    document.addEventListener('visibilitychange', () => { if (document.hidden) stopLoop(); else if (isWorldTabActive()) handleWorldOpen(); });

    syncWorldBodyClass();
    if (shouldReopen) {
      setTimeout(() => {
        const nav = document.querySelector('.nav-btn[data-tab="world"]');
        if (nav && typeof nav.click === 'function') nav.click();
        handleWorldOpen();
      }, 60);
    } else { handleWorldOpen(); }
  }

  function getMarchInfo(marchId) {
    if (!state || !Array.isArray(state.marches)) return null;
    const m = state.marches.find((x) => x.id === marchId);
    if (!m) return null;
    const now = Date.now();
    const info = getMarchMotion(m, now);
    if (info.phase === 'ready') return null;
    const spot = getSpotById(m.spotId);
    const phaseStartAt = info.phase === 'outbound' ? m.startedAt : (info.phase === 'acting' ? m.arriveAt : m.actionEndsAt);
    const phaseEndAt = info.phase === 'outbound' ? m.arriveAt : (info.phase === 'acting' ? m.actionEndsAt : m.returnEndsAt);
    return {
      id: m.id,
      type: m.type,
      phase: info.phase,
      spotId: m.spotId,
      spotName: (spot && spot.short) || m.spotName || 'Alvo',
      phaseStartAt,
      phaseEndAt,
      remMs: Math.max(0, phaseEndAt - now)
    };
  }

  function speedupMarch(marchId, pct, ms) {
    if (!state || !Array.isArray(state.marches)) return false;
    const m = state.marches.find((x) => x.id === marchId);
    if (!m) return false;
    const now = Date.now();
    const info = getMarchMotion(m, now);
    if (info.phase === 'ready') return false;

    const p = Number(pct) || 0;
    const fixedMs = Math.max(0, Math.round(Number(ms) || 0));
    const phaseEnd = info.phase === 'outbound' ? m.arriveAt : (info.phase === 'acting' ? m.actionEndsAt : m.returnEndsAt);
    const rem = Math.max(0, phaseEnd - now);
    if (rem <= 0) return false;
    const delta = p > 0 ? Math.max(1000, Math.round(rem * Math.min(0.99, p))) : Math.min(rem, fixedMs);
    if (delta <= 0) return false;

    if (info.phase === 'outbound') {
      const next = Math.max(now, m.arriveAt - delta);
      const shift = m.arriveAt - next;
      m.arriveAt = next;
      m.actionEndsAt = Math.max(m.arriveAt, m.actionEndsAt - shift);
      m.returnEndsAt = Math.max(m.actionEndsAt, m.returnEndsAt - shift);
    } else if (info.phase === 'acting') {
      const next = Math.max(now, m.actionEndsAt - delta);
      const shift = m.actionEndsAt - next;
      m.actionEndsAt = next;
      m.returnEndsAt = Math.max(m.actionEndsAt, m.returnEndsAt - shift);
    } else if (info.phase === 'returning') {
      m.returnEndsAt = Math.max(now, m.returnEndsAt - delta);
    }

    saveState();
    updateSimulation(0.016, now);
    syncHud(true);
    syncTracker(now, true);
    if (isWorldTabActive()) renderCanvas();
    ensureLoop();
    return true;
  }

  window.TDS_WORLD_EXP = {
    __v5: true, __v6: true, __v7: true, __v8: true, __v9: true, __v10: true, __v11: true, __v12: true, __v13: true, __v14: true, __v15: true, __v16: true, __v17: true, __v18: true, __v19: true, __v25: true, __v26: true,
    addPendingLoot: (res, amt) => { addPendingLoot(res, amt); saveState(); syncHud(true); return true; },
    showToast,
    repeatMarch,
    focusCaravan,
    openCaravanModal,
    startCaravanIntercept,
    getTroopsByType,
    getDayNightPhase: () => getDayNightPhase(Date.now()),
    setDayNightMode: (mode) => {
      dayNightMode = mode === 'day' ? 'day' : 'auto';
      try { sessionStorage.setItem(DAYMODE_KEY, dayNightMode); } catch (_) {}
      const dmBtn = document.getElementById('ts-we-daymode');
      if (dmBtn) {
        const isDay = dayNightMode === 'day';
        dmBtn.classList.toggle('is-day', isDay);
        dmBtn.innerHTML = isDay ? '<span class="d-ico">☀️</span><span>Dia</span>' : '<span class="d-ico">🌗</span><span>Auto</span>';
      }
      renderCanvas();
      return getDayNightPhase(Date.now());
    },
    setDebugHour: (h) => { debugHour = (typeof h === 'number' && Number.isFinite(h)) ? h : null; renderCanvas(); return getDayNightPhase(Date.now()); },
    launchLootArcBurst,
    isGatheringInside,
    setTrackerCollapsed: (v) => { trackerCollapsed = !!v; syncTracker(Date.now(), true); },
    spritesStatus,
    worldSize: { w: WORLD_W, h: WORLD_H, cols: GRID_SIZE, rows: GRID_SIZE, tilePx: TILE_PX },
    bridge: { x1: BRIDGE_POS.x - 48, x2: BRIDGE_POS.x + 48, cx: BRIDGE_POS.x, y: BRIDGE_POS.y },
    getCastlePos: () => ({ x: CASTLE_POS.x, y: CASTLE_POS.y, gx: CASTLE_POS.gx, gy: CASTLE_POS.gy }),
    relocateCastle,
    getWorldData: () => WD,
    getZoomLod,
    openCastleModal,
    getMapBackgroundInfo: () => ({ src: mapBgSrc, ready: mapBgReady, candidates: MAP_BG_CANDIDATES.slice() }),
    getMarchSkinRenderInfo: (marchId) => {
      const march = state && Array.isArray(state.marches) ? state.marches.find((item) => item.id === marchId) : null;
      const marchSkinId = march && march.marchSkinId ? march.marchSkinId : getEquippedMarchSkinId();
      const spriteKey = getMarchSkinSpriteKey(marchSkinId);
      const rec = worldSprites[spriteKey] || null;
      return { marchId: march ? march.id : null, marchSkinId, spriteKey, spriteSrc: rec ? rec.src : null, spriteReady: !!(rec && rec.ready), speedMult: march ? march.speedMult : null, skinSpeedMult: marchSkinId === 'marcha-brasas' ? 1.07 : marchSkinId === 'marcha-glacial' ? 1.05 : 1.02, lastDraw: lastMarchSkinDraw ? Object.assign({}, lastMarchSkinDraw) : null };
    },
    getCastleSkinRenderInfo: () => {
      const equippedSkinId = getEquippedCastleSkinId();
      const spriteKey = getCastleSkinSpriteKey(equippedSkinId);
      const rec = worldSprites[spriteKey] || null;
      return { equippedSkinId, spriteKey, spriteSrc: rec ? rec.src : null, spriteExists: !!rec, spriteReady: !!(rec && rec.ready), spriteFailed: !!(rec && rec.failed), imageComplete: !!(rec && rec.img && rec.img.complete), naturalWidth: rec && rec.img ? (rec.img.naturalWidth || 0) : 0, loaderStarted: worldSpritesStarted, worldTabActive: isWorldTabActive(), documentVisibility: document.visibilityState, usesDefaultFallback: !!(lastCastleSkinDraw && lastCastleSkinDraw.spriteKey === 'castle_player'), lastDraw: lastCastleSkinDraw ? Object.assign({}, lastCastleSkinDraw) : null };
    },
    getWorldSpritesInfo: () => {
      const keys = Object.keys(WORLD_SPRITE_FILES);
      const ready = keys.filter((k) => !!(worldSprites[k] && worldSprites[k].ready));
      const failed = keys.filter((k) => !!(worldSprites[k] && worldSprites[k].failed));
      return { base: WORLD_SPRITE_BASE, files: Object.assign({}, WORLD_SPRITE_FILES), total: keys.length, ready, failed };
    },
    getWorldEntityScale,
    computeMarchUnitCssScale,
    getMarchFormationSpec,
    getMarchInfo,
    speedupMarch,
    getRoutes: () => {
      const out = {};
      SPOTS.slice(0, 32).forEach((s) => { out[s.id] = getRoutePoly(s.id).pts; });
      return out;
    },
    open: handleWorldOpen, getState: () => state, closeModal,
    applyPending: commitPendingLootToKingdom, centerCamera: () => centerOnCastle(true),
    exploreRegion, sfx: SFX,
    getEnergy: () => syncEnergy(Date.now()),
    addEnergy: (amt) => {
      const now = Date.now();
      const cur = syncEnergy(now);
      const n = Math.max(0, Math.round(Number(amt) || 0));
      const next = Math.min(ENERGY_MAX, cur + n);
      const added = Math.max(0, next - cur);
      const overflow = Math.max(0, n - added);
      state.energy = next;
      state.energyUpdatedAt = next >= ENERGY_MAX ? now : (state.energyUpdatedAt || now);
      saveState();
      syncHud(true);
      return { added, energy: next, overflow, max: ENERGY_MAX };
    },
    getHeroes: () => HEROES.slice(),
    getFreeTroops: () => getFreeTroopsByType(),
    getMarchCap: getMarchTroopCap,
    getCitadelBonuses,
    previewMarchStats: computeMarchStats,
    dispatchGather: startGather,
    getSpots: () => SPOTS.slice(),
    getBots: () => SPOTS.filter((s) => s.kind === 'bot'),
    getGarrisonPower: getGarrisonDefensePower,
    triggerInvasion,
    openInvasion: openInvasionModal,
    locateSpot: locateSpotById,
    openSearch: openSearchPanel,
    closeSearch: closeSearchPanel,
    getSearchResults: getSearchSpots,
    getHighlight: () => (searchHighlight ? Object.assign({}, searchHighlight) : null),
    focusWorld: focusOnWorld,
    getCamera: () => ({ x: cam.x, y: cam.y, zoom: cam.zoom, lod: getZoomLod() }),
    updateArrow: updateCastleArrow,
    openSpot: openSpotModal
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
