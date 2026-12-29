/* Trono de Sangue — Mapa Interativo da Aba Mundo (world-expeditions.js)
 * 100% isolado: não altera game.js, extras.js ou outros módulos.
 * Adiciona na aba Mundo:
 * - Mapa medieval escuro com grade/terreno e Castelo no centro
 * - 9 pontos interativos (nós de recursos Nv. 1-5 e monstros PvE) renováveis
 * - Coleta cronometrada (30s-120s) com slider 25%/50%/100%, até 2 marchas simultâneas
 * - Incursões contra monstros com marcha animada (3-5s), faíscas e tremor leve
 * - Persistência em localStorage (trono_mundo_exp_v1) e sync atômico seguro com trono_de_sangue_v2
 */
(function () {
  'use strict';

  if (window.TDS_WORLD_EXP && window.TDS_WORLD_EXP.__initialized) return;

  const SAVE_KEY = 'trono_de_sangue_v2';
  const STORE_KEY = 'trono_mundo_exp_v1';
  const REOPEN_FLAG = 'ts_we_reopen_world';
  const STYLE_ID = 'ts-we-styles';
  const ROOT_ID = 'ts-we-root';
  const OVERLAY_ID = 'ts-we-overlay';
  const TOAST_ID = 'ts-we-toast';

  const MAX_MARCHES = 2;
  const EXPLORE_COOLDOWN_MS = 2000;
  const RESPAWN_DELAY_MS = 10000;
  const MAX_PENDING = 5000000;
  const origSetItem = Storage.prototype.setItem;

  // 9 âncoras distribuídas ao redor do Castelo (50, 50) sem sobreposição em telas 360px+
  const SLOTS = [
    { x: 50, y: 14 },
    { x: 71, y: 25 },
    { x: 86, y: 44 },
    { x: 78, y: 67 },
    { x: 63, y: 84 },
    { x: 38, y: 80 },
    { x: 17, y: 68 },
    { x: 18, y: 44 },
    { x: 26, y: 22 }
  ];

  const RESOURCE_TEMPLATES = [
    { id: 'wood',  name: 'Floresta de Madeira', short: 'Madeira',  icon: '🌲', res: 'wood',  baseStock: 180, color: '#86efac' },
    { id: 'iron',  name: 'Mina de Ferro',       short: 'Ferro',    icon: '⛏️', res: 'iron',  baseStock: 120, color: '#93c5fd' },
    { id: 'stone', name: 'Pedreira',            short: 'Pedreira', icon: '🪨', res: 'stone', baseStock: 160, color: '#cbd5e1' },
    { id: 'food',  name: 'Fazenda Real',        short: 'Fazenda',  icon: '🌾', res: 'food',  baseStock: 210, color: '#fde047' },
    { id: 'gold',  name: 'Veio de Ouro',        short: 'Ouro',     icon: '🪙', res: 'gold',  baseStock: 95,  color: '#facc15' }
  ];

  const MONSTER_TEMPLATES = [
    { id: 'goblin', name: 'Bando Goblin',        short: 'Goblins',   icon: '👺', lv: 1, power: 155, gold: 45,  bonusRes: 'wood',  bonusAmt: 60 },
    { id: 'wolf',   name: 'Alcateia Sombria',    short: 'Alcateia',  icon: '🐺', lv: 2, power: 255, gold: 75,  bonusRes: 'food',  bonusAmt: 90 },
    { id: 'bandit', name: 'Acampamento Bandido', short: 'Bandidos',  icon: '⛺', lv: 3, power: 420, gold: 125, bonusRes: 'stone', bonusAmt: 115 },
    { id: 'knight', name: 'Cavaleiro Renegado',  short: 'Renegado',  icon: '🛡️', lv: 4, power: 680, gold: 210, bonusRes: 'iron',  bonusAmt: 140 },
    { id: 'boss',   name: 'Chefe de Incursão',   short: 'Chefe',     icon: '🐉', lv: 5, power: 1020, gold: 380, bonusRes: 'gold',  bonusAmt: 120 }
  ];

  const RES_LABELS = {
    food:  { name: 'Comida',  icon: '🌾' },
    wood:  { name: 'Madeira', icon: '🪵' },
    stone: { name: 'Pedra',   icon: '🪨' },
    iron:  { name: 'Ferro',   icon: '⛓️' },
    gold:  { name: 'Ouro',    icon: '🪙' }
  };

  let state = null;
  let rootEl = null;
  let overlayEl = null;
  let toastEl = null;
  let toastTimer = null;
  let tickTimer = null;
  let tabObserver = null;
  let activeModalNodeId = null;
  let selectedGuards = 1;
  let nextSeq = 1;
  let lastBanner = '';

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

  function getCastleInfo() {
    const save = readGameSave();
    const lvEl = document.getElementById('hud-castle-lv');
    const nameEl = document.getElementById('hud-castle-name');
    const lvFromSave = save && save.levels ? safeInt(save.levels.fortaleza, 1, 1, 99) : 1;
    const lvFromDom = lvEl ? safeInt((lvEl.textContent || '').replace(/[^\d]/g, ''), lvFromSave, 1, 99) : lvFromSave;
    const name = (nameEl && nameEl.textContent && nameEl.textContent.trim()) ? nameEl.textContent.trim() : 'Seu Castelo';
    return { lv: lvFromDom, name: name };
  }

  function getTotalTroopsFromSave() {
    const save = readGameSave();
    if (save && save.troops && typeof save.troops === 'object') {
      const sum = safeInt(save.troops.infantry, 0, 0) +
        safeInt(save.troops.archers, 0, 0) +
        safeInt(save.troops.cavalry, 0, 0);
      return sum;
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
      const m = state.marches[i];
      if (m.type === 'gather') used += safeInt(m.guards, 0, 0);
    }
    return used;
  }

  function getAvailableGuards() {
    return Math.max(0, getTotalTroopsFromSave() - getBusyGuards());
  }

  function getPlayerAttackPower() {
    const dom = document.getElementById('world-atk');
    let base = 0;
    if (dom) {
      base = safeInt((dom.textContent || '').replace(/[^\d]/g, ''), 0, 0);
    }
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

  function gatherDurationSec(level) {
    const table = [0, 30, 50, 75, 100, 120];
    return table[safeInt(level, 1, 1, 5)] || 30;
  }

  function raidDurationMs(x, y) {
    const dist = Math.hypot(x - 50, y - 50);
    // 3.0s a 5.0s conforme a distância até o castelo
    const ms = Math.round(3000 + Math.min(2000, (dist / 42) * 2000));
    return Math.max(3000, Math.min(5000, ms));
  }

  function makeResourceNode(slotIdx, tpl, level) {
    const lv = safeInt(level, 1, 1, 5);
    const pos = SLOTS[slotIdx] || SLOTS[0];
    const stock = Math.round(tpl.baseStock * (1 + (lv - 1) * 0.58));
    return {
      id: 'res_' + slotIdx + '_' + Date.now() + '_' + (nextSeq++),
      slot: slotIdx,
      kind: 'resource',
      tplId: tpl.id,
      name: tpl.name,
      short: tpl.short,
      icon: tpl.icon,
      res: tpl.res,
      level: lv,
      stock: stock,
      maxStock: stock,
      durationSec: gatherDurationSec(lv),
      x: pos.x,
      y: pos.y
    };
  }

  function makeMonsterNode(slotIdx, tpl) {
    const pos = SLOTS[slotIdx] || SLOTS[0];
    const mult = getLiveOpsMult('saque_dobro');
    return {
      id: 'mob_' + slotIdx + '_' + Date.now() + '_' + (nextSeq++),
      slot: slotIdx,
      kind: 'monster',
      tplId: tpl.id,
      name: tpl.name,
      short: tpl.short,
      icon: tpl.icon,
      level: tpl.lv,
      power: tpl.power,
      gold: Math.round(tpl.gold * mult),
      bonusRes: tpl.bonusRes,
      bonusAmt: Math.round(tpl.bonusAmt * mult),
      x: pos.x,
      y: pos.y
    };
  }

  function shuffledIndices(n) {
    const arr = [];
    for (let i = 0; i < n; i++) arr.push(i);
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function generateRegionNodes(keepBusy) {
    const keptNodes = [];
    const busySlots = new Set();

    if (keepBusy && state && Array.isArray(state.marches)) {
      const busyIds = new Set(state.marches.map((m) => m.nodeId));
      for (let i = 0; i < state.nodes.length; i++) {
        const n = state.nodes[i];
        if (busyIds.has(n.id)) {
          keptNodes.push(n);
          busySlots.add(n.slot);
        }
      }
    }

    const freeSlots = shuffledIndices(SLOTS.length).filter((s) => !busySlots.has(s));
    const result = keptNodes.slice();

    const castleLv = getCastleInfo().lv;
    const resOrder = RESOURCE_TEMPLATES.slice();
    const mobOrder = MONSTER_TEMPLATES.slice();
    const usedRes = new Set(keptNodes.filter((n) => n.kind === 'resource').map((n) => n.tplId));

    // Garante até 5 nós de recursos variados e 4 monstros PvE (9 pontos ao todo)
    const targetResCount = 5;
    let currentRes = keptNodes.filter((n) => n.kind === 'resource').length;

    while (freeSlots.length > 0 && currentRes < targetResCount) {
      const slot = freeSlots.shift();
      let pick = resOrder.find((r) => !usedRes.has(r.id));
      if (!pick) pick = resOrder[Math.floor(Math.random() * resOrder.length)];
      usedRes.add(pick.id);
      const maxLv = Math.min(5, Math.max(2, castleLv + 2));
      const lv = 1 + Math.floor(Math.random() * maxLv);
      result.push(makeResourceNode(slot, pick, lv));
      currentRes++;
    }

    // Preenche slots restantes com monstros equilibrados (1 fraco, 1-2 médios, 1 forte/chefe)
    const mobPool = [mobOrder[0], mobOrder[1], mobOrder[2], Math.random() < 0.45 ? mobOrder[4] : mobOrder[3]];
    let mobIdx = 0;
    while (freeSlots.length > 0) {
      const slot = freeSlots.shift();
      const tpl = mobPool[mobIdx % mobPool.length];
      mobIdx++;
      result.push(makeMonsterNode(slot, tpl));
    }

    return result.sort((a, b) => a.slot - b.slot);
  }

  function defaultState() {
    return {
      version: 1,
      nodes: [],
      marches: [],
      respawns: [],
      pendingLoot: { food: 0, wood: 0, stone: 0, iron: 0, gold: 0 },
      stats: { gathers: 0, raidsWon: 0 },
      lastExploreAt: 0
    };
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

  function loadState() {
    let loaded = null;
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) loaded = JSON.parse(raw);
    } catch (_) {}

    const base = defaultState();
    if (loaded && typeof loaded === 'object') {
      base.pendingLoot = sanitizePendingLoot(loaded.pendingLoot);
      base.stats = {
        gathers: safeInt(loaded.stats && loaded.stats.gathers, 0, 0),
        raidsWon: safeInt(loaded.stats && loaded.stats.raidsWon, 0, 0)
      };
      base.lastExploreAt = safeInt(loaded.lastExploreAt, 0, 0);
      base.nodes = Array.isArray(loaded.nodes)
        ? loaded.nodes.filter((n) => n && typeof n === 'object' && n.id && (n.kind === 'resource' || n.kind === 'monster') && n.slot >= 0 && n.slot < SLOTS.length)
        : [];
      base.marches = Array.isArray(loaded.marches)
        ? loaded.marches.filter((m) => m && typeof m === 'object' && m.id && m.nodeId && (m.type === 'gather' || m.type === 'raid') && Number.isFinite(Number(m.endsAt)))
        : [];
      base.respawns = Array.isArray(loaded.respawns)
        ? loaded.respawns.filter((r) => r && typeof r === 'object' && Number.isFinite(Number(r.at)) && r.slot >= 0 && r.slot < SLOTS.length)
        : [];
    }

    state = base;
    if (state.nodes.length === 0) {
      state.nodes = generateRegionNodes(false);
      saveState();
    }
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
      if (v > 0) parts.push(RES_LABELS[k].icon + ' +' + formatNum(v));
    });
    return parts.join(' · ');
  }

  function addPendingLoot(res, amount) {
    if (!RES_LABELS[res]) return;
    const amt = safeInt(amount, 0, 0, MAX_PENDING);
    if (amt <= 0) return;
    state.pendingLoot[res] = Math.min(MAX_PENDING, safeInt(state.pendingLoot[res], 0, 0) + amt);
  }

  function commitPendingLootToKingdom(reopenWorld) {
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

      if (reopenWorld) {
        try { sessionStorage.setItem(REOPEN_FLAG, '1'); } catch (_) {}
      }

      // Escudo temporário para evitar que o autosave de 1s do game.js sobrescreva o crédito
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
    }, 3000);
  }

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = [
      '#' + ROOT_ID + ' {',
      '  margin: 0 0 14px; display: flex; flex-direction: column; gap: 9px;',
      '  font-family: "Inter", system-ui, -apple-system, sans-serif;',
      '}',
      '.ts-we-head {',
      '  display: flex; align-items: center; justify-content: space-between; gap: 8px;',
      '  flex-wrap: wrap;',
      '}',
      '.ts-we-title {',
      '  font-family: "Cinzel", Georgia, serif; font-size: 0.92rem; font-weight: 700;',
      '  color: #f8e5a8; display: flex; align-items: center; gap: 6px;',
      '}',
      '.ts-we-sub { font-size: 11px; color: #94a3b8; }',
      '.ts-we-syncbar {',
      '  display: flex; align-items: center; justify-content: space-between; gap: 8px;',
      '  padding: 8px 10px; border-radius: 10px; font-size: 11.5px; color: #ecfdf5;',
      '  background: linear-gradient(180deg, rgba(20, 83, 45, 0.92) 0%, rgba(12, 46, 26, 0.95) 100%);',
      '  border: 1px solid #4ade80; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.42);',
      '}',
      '.ts-we-syncbar strong { color: #fef08a; }',
      '.ts-we-banner {',
      '  padding: 7px 10px; border-radius: 9px; font-size: 11.5px; font-weight: 600;',
      '  background: rgba(217, 178, 74, 0.14); border: 1px solid rgba(217, 178, 74, 0.45);',
      '  color: #fde68a; text-align: center;',
      '}',
      '.ts-we-map {',
      '  position: relative; width: 100%; aspect-ratio: 1 / 1; max-height: 410px;',
      '  border-radius: 16px; overflow: hidden;',
      '  border: 1.5px solid rgba(217, 178, 74, 0.62);',
      '  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.62), inset 0 0 36px rgba(0, 0, 0, 0.55);',
      '  background:',
      '    radial-gradient(circle at 50% 50%, rgba(38, 62, 45, 0.65) 0%, rgba(18, 28, 36, 0.88) 46%, rgba(10, 15, 26, 0.98) 100%),',
      '    repeating-linear-gradient(0deg, rgba(217, 178, 74, 0.06) 0 1px, transparent 1px 12.5%),',
      '    repeating-linear-gradient(90deg, rgba(217, 178, 74, 0.06) 0 1px, transparent 1px 12.5%),',
      '    #0c1220;',
      '}',
      '.ts-we-map::before {',
      '  content: ""; position: absolute; inset: 0; pointer-events: none; z-index: 1;',
      '  background:',
      '    radial-gradient(ellipse 36% 24% at 18% 22%, rgba(34, 84, 52, 0.34), transparent 70%),',
      '    radial-gradient(ellipse 40% 26% at 84% 72%, rgba(88, 68, 42, 0.28), transparent 72%),',
      '    radial-gradient(ellipse 28% 18% at 78% 18%, rgba(45, 62, 86, 0.32), transparent 72%),',
      '    linear-gradient(128deg, transparent 36%, rgba(30, 88, 128, 0.22) 45%, rgba(56, 189, 248, 0.14) 48%, transparent 56%);',
      '}',
      '.ts-we-map.ts-we-shake { animation: tsWeShake 0.22s ease-out; }',
      '@keyframes tsWeShake {',
      '  0%, 100% { transform: translate3d(0, 0, 0); }',
      '  20% { transform: translate3d(-4px, 2px, 0); }',
      '  45% { transform: translate3d(4px, -2px, 0); }',
      '  72% { transform: translate3d(-2px, 1px, 0); }',
      '}',
      '.ts-we-compass {',
      '  position: absolute; top: 8px; left: 9px; z-index: 2; pointer-events: none;',
      '  font: 700 9.5px/1 "Cinzel", Georgia, serif; letter-spacing: 0.08em;',
      '  color: rgba(248, 229, 168, 0.65); padding: 3px 6px; border-radius: 6px;',
      '  background: rgba(9, 14, 24, 0.58); border: 1px solid rgba(217, 178, 74, 0.26);',
      '}',
      '.ts-we-legend {',
      '  position: absolute; top: 8px; right: 9px; z-index: 2; pointer-events: none;',
      '  font: 700 9.5px/1 system-ui, sans-serif; color: #cbd5e1;',
      '  padding: 3px 7px; border-radius: 999px;',
      '  background: rgba(9, 14, 24, 0.66); border: 1px solid rgba(217, 178, 74, 0.3);',
      '}',
      '.ts-we-svg {',
      '  position: absolute; inset: 0; width: 100%; height: 100%;',
      '  z-index: 3; pointer-events: none;',
      '}',
      '.ts-we-line {',
      '  stroke: #4ade80; stroke-width: 1.4; stroke-dasharray: 2.6 2.2;',
      '  stroke-linecap: round; fill: none;',
      '  animation: tsWeDash 0.7s linear infinite;',
      '}',
      '.ts-we-line.raid { stroke: #f87171; stroke-width: 1.6; }',
      '@keyframes tsWeDash { from { stroke-dashoffset: 9.6; } to { stroke-dashoffset: 0; } }',
      '.ts-we-castle {',
      '  position: absolute; left: 50%; top: 50%; z-index: 5;',
      '  transform: translate(-50%, -50%);',
      '  display: flex; flex-direction: column; align-items: center; gap: 2px;',
      '  pointer-events: none;',
      '}',
      '.ts-we-castle-disc {',
      '  width: 52px; height: 52px; border-radius: 50%;',
      '  display: grid; place-items: center; font-size: 24px;',
      '  background: radial-gradient(circle at 35% 30%, #d9b24a 0%, #7d5210 62%, #2a1c08 100%);',
      '  border: 2px solid #fef08a;',
      '  box-shadow: 0 0 18px rgba(250, 204, 21, 0.42), 0 6px 14px rgba(0, 0, 0, 0.7);',
      '}',
      '.ts-we-castle-lbl {',
      '  font: 700 9.5px/1 system-ui, sans-serif; color: #fef08a;',
      '  background: rgba(10, 15, 26, 0.9); border: 1px solid rgba(254, 240, 138, 0.52);',
      '  padding: 2px 6px; border-radius: 999px; white-space: nowrap;',
      '  max-width: 112px; overflow: hidden; text-overflow: ellipsis;',
      '}',
      '.ts-we-node {',
      '  position: absolute; z-index: 6; transform: translate(-50%, -50%);',
      '  background: transparent; border: none; padding: 0; cursor: pointer;',
      '  display: flex; flex-direction: column; align-items: center; gap: 2px;',
      '  min-width: 44px; min-height: 44px; justify-content: center;',
      '  -webkit-tap-highlight-color: transparent;',
      '}',
      '.ts-we-node:active { transform: translate(-50%, -50%) scale(0.93); }',
      '.ts-we-disc {',
      '  position: relative; width: 38px; height: 38px; border-radius: 11px;',
      '  display: grid; place-items: center; font-size: 18px;',
      '  background: linear-gradient(180deg, rgba(24, 38, 56, 0.96) 0%, rgba(12, 19, 32, 0.96) 100%);',
      '  border: 1.5px solid rgba(134, 239, 172, 0.68);',
      '  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.62);',
      '}',
      '.ts-we-node.monster .ts-we-disc {',
      '  background: linear-gradient(180deg, rgba(66, 20, 26, 0.96) 0%, rgba(28, 12, 18, 0.96) 100%);',
      '  border-color: rgba(248, 113, 113, 0.8);',
      '}',
      '.ts-we-node.boss .ts-we-disc {',
      '  border-color: #fde047;',
      '  box-shadow: 0 0 12px rgba(239, 68, 68, 0.6), 0 4px 12px rgba(0, 0, 0, 0.7);',
      '}',
      '.ts-we-node.busy .ts-we-disc {',
      '  border-color: #fde047;',
      '  box-shadow: 0 0 12px rgba(250, 204, 21, 0.52), 0 4px 12px rgba(0, 0, 0, 0.62);',
      '}',
      '.ts-we-node.ready .ts-we-disc {',
      '  border-color: #4ade80;',
      '  box-shadow: 0 0 14px rgba(74, 222, 128, 0.75), 0 4px 12px rgba(0, 0, 0, 0.62);',
      '  animation: tsWeReadyPulse 1.1s ease-in-out infinite alternate;',
      '}',
      '@keyframes tsWeReadyPulse {',
      '  from { transform: scale(1); }',
      '  to { transform: scale(1.08); }',
      '}',
      '.ts-we-lv {',
      '  position: absolute; top: -5px; right: -5px;',
      '  min-width: 16px; height: 16px; padding: 0 3px; border-radius: 999px;',
      '  background: #0f172a; border: 1px solid #d9b24a; color: #fef08a;',
      '  font: 800 8.5px/1 system-ui, sans-serif; display: grid; place-items: center;',
      '}',
      '.ts-we-tag {',
      '  font: 700 8.5px/1 system-ui, sans-serif; color: #f8fafc;',
      '  background: rgba(10, 15, 26, 0.9); border: 1px solid rgba(255, 255, 255, 0.16);',
      '  padding: 2px 5px; border-radius: 999px; white-space: nowrap;',
      '  font-variant-numeric: tabular-nums;',
      '}',
      '.ts-we-tag.ready { background: #16a34a; border-color: #86efac; color: #fff; }',
      '.ts-we-tag.timer { border-color: #fde047; color: #fde68a; }',
      '.ts-we-mini-bar {',
      '  width: 36px; height: 3px; border-radius: 999px; overflow: hidden;',
      '  background: rgba(10, 15, 26, 0.9); border: 1px solid rgba(255, 255, 255, 0.14);',
      '}',
      '.ts-we-mini-fill { height: 100%; background: #4ade80; transition: width 0.4s linear; }',
      '.ts-we-mini-fill.raid { background: #f87171; }',
      '.ts-we-mover {',
      '  position: absolute; z-index: 8; transform: translate(-50%, -50%);',
      '  width: 24px; height: 24px; border-radius: 999px; pointer-events: none;',
      '  display: grid; place-items: center; font-size: 12px;',
      '  background: rgba(20, 83, 45, 0.95); border: 1.5px solid #86efac;',
      '  box-shadow: 0 0 10px rgba(74, 222, 128, 0.72);',
      '}',
      '.ts-we-mover.raid {',
      '  background: rgba(127, 29, 29, 0.96); border-color: #fca5a5;',
      '  box-shadow: 0 0 10px rgba(248, 113, 113, 0.85);',
      '}',
      '.ts-we-fx-burst {',
      '  position: absolute; z-index: 9; pointer-events: none;',
      '  transform: translate(-50%, -50%); font-size: 24px;',
      '  animation: tsWeClash 0.75s cubic-bezier(0.16, 1, 0.3, 1) forwards;',
      '}',
      '@keyframes tsWeClash {',
      '  0%   { opacity: 0; transform: translate(-50%, -50%) scale(0.45) rotate(-18deg); }',
      '  25%  { opacity: 1; transform: translate(-50%, -50%) scale(1.25) rotate(8deg); }',
      '  100% { opacity: 0; transform: translate(-50%, -82%) scale(0.9) rotate(0deg); }',
      '}',
      '.ts-we-spark {',
      '  position: absolute; z-index: 9; width: 9px; height: 3px; border-radius: 999px;',
      '  pointer-events: none; margin: -1.5px 0 0 -4.5px;',
      '}',
      '.ts-we-bar-card {',
      '  background: linear-gradient(180deg, #162035 0%, #0f1727 100%);',
      '  border: 1px solid rgba(217, 178, 74, 0.36); border-radius: 12px;',
      '  padding: 9px 10px; display: flex; flex-direction: column; gap: 7px;',
      '}',
      '.ts-we-bar-head {',
      '  display: flex; justify-content: space-between; align-items: center;',
      '  font-size: 11.5px; font-weight: 700; color: #f8e5a8;',
      '}',
      '.ts-we-march-row {',
      '  display: flex; flex-direction: column; gap: 5px;',
      '  padding: 7px 8px; border-radius: 9px;',
      '  background: rgba(9, 14, 24, 0.72); border: 1px solid rgba(255, 255, 255, 0.08);',
      '}',
      '.ts-we-march-row.raid { border-color: rgba(248, 113, 113, 0.4); }',
      '.ts-we-march-row.ready { border-color: rgba(74, 222, 128, 0.7); }',
      '.ts-we-march-top {',
      '  display: flex; justify-content: space-between; align-items: center; gap: 6px;',
      '  font-size: 11.5px; color: #f1f5f9;',
      '}',
      '.ts-we-track {',
      '  width: 100%; height: 6px; border-radius: 999px; overflow: hidden;',
      '  background: #0a0f19; border: 1px solid rgba(255, 255, 255, 0.08);',
      '}',
      '.ts-we-fill { height: 100%; background: linear-gradient(90deg, #16a34a, #86efac); transition: width 0.35s linear; }',
      '.ts-we-fill.raid { background: linear-gradient(90deg, #b91c1c, #fca5a5); }',
      '.ts-we-btn {',
      '  background: linear-gradient(180deg, #e5be53 0%, #ab7f1c 100%);',
      '  color: #141008; border: 1px solid #fef08a; border-radius: 9px;',
      '  padding: 7px 11px; font: 800 11.5px/1 system-ui, sans-serif;',
      '  cursor: pointer; white-space: nowrap;',
      '}',
      '.ts-we-btn.alt {',
      '  background: linear-gradient(180deg, #24324d 0%, #162033 100%);',
      '  color: #f8e5a8; border-color: rgba(217, 178, 74, 0.52);',
      '}',
      '.ts-we-btn.green {',
      '  background: linear-gradient(180deg, #22c55e 0%, #15803d 100%);',
      '  color: #fff; border-color: #86efac;',
      '}',
      '.ts-we-btn.red {',
      '  background: linear-gradient(180deg, #ef4444 0%, #991b1b 100%);',
      '  color: #fff; border-color: #fca5a5;',
      '}',
      '.ts-we-btn.sm { padding: 5px 9px; font-size: 10.5px; }',
      '.ts-we-btn.full { width: 100%; padding: 10px 12px; font-size: 12.5px; }',
      '.ts-we-btn:disabled { opacity: 0.48; cursor: not-allowed; }',
      '#' + OVERLAY_ID + ' {',
      '  position: fixed; inset: 0; z-index: 1000004;',
      '  background: rgba(4, 8, 16, 0.82); backdrop-filter: blur(4px);',
      '  display: none; align-items: center; justify-content: center;',
      '  padding: 12px; box-sizing: border-box;',
      '  animation: tsWeFadeIn 0.18s ease-out;',
      '}',
      '.ts-we-card {',
      '  width: 100%; max-width: 390px; max-height: 86dvh; overflow-y: auto;',
      '  background: linear-gradient(180deg, #172136 0%, #0d1423 100%);',
      '  border: 1.5px solid #d9b24a; border-radius: 16px;',
      '  padding: 14px; color: #f6f7fb; box-shadow: 0 18px 46px rgba(0, 0, 0, 0.85);',
      '  display: flex; flex-direction: column; gap: 10px;',
      '  animation: tsWePop 0.22s cubic-bezier(0.16, 1, 0.3, 1);',
      '}',
      '@keyframes tsWeFadeIn { from { opacity: 0; } to { opacity: 1; } }',
      '@keyframes tsWePop { from { opacity: 0; transform: translate3d(0, 12px, 0) scale(0.94); } to { opacity: 1; transform: translate3d(0, 0, 0) scale(1); } }',
      '.ts-we-modal-head {',
      '  display: flex; justify-content: space-between; align-items: center; gap: 8px;',
      '  border-bottom: 1px solid rgba(217, 178, 74, 0.28); padding-bottom: 8px;',
      '}',
      '.ts-we-modal-title {',
      '  font-family: "Cinzel", Georgia, serif; font-size: 15px; font-weight: 700;',
      '  color: #f8e5a8; display: flex; align-items: center; gap: 6px;',
      '}',
      '.ts-we-close {',
      '  width: 30px; height: 30px; border-radius: 8px; cursor: pointer;',
      '  background: #202c44; color: #fde68a; border: 1px solid rgba(217, 178, 74, 0.45);',
      '  font-size: 14px; font-weight: 700;',
      '}',
      '.ts-we-stats {',
      '  display: grid; grid-template-columns: repeat(2, 1fr); gap: 7px;',
      '}',
      '.ts-we-stat {',
      '  background: rgba(10, 15, 26, 0.72); border: 1px solid rgba(255, 255, 255, 0.08);',
      '  border-radius: 9px; padding: 7px 9px; font-size: 11px; color: #94a3b8;',
      '}',
      '.ts-we-stat strong { display: block; color: #fef08a; font-size: 13px; margin-top: 2px; }',
      '.ts-we-slider-box {',
      '  background: rgba(10, 15, 26, 0.65); border: 1px solid rgba(217, 178, 74, 0.28);',
      '  border-radius: 10px; padding: 10px; display: flex; flex-direction: column; gap: 8px;',
      '}',
      '.ts-we-range { width: 100%; accent-color: #d9b24a; }',
      '.ts-we-pcts { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }',
      '.ts-we-odds {',
      '  display: inline-block; padding: 3px 8px; border-radius: 999px;',
      '  font-size: 11px; font-weight: 700;',
      '}',
      '.ts-we-odds.high { background: rgba(22, 163, 74, 0.25); color: #86efac; border: 1px solid #4ade80; }',
      '.ts-we-odds.mid  { background: rgba(217, 178, 74, 0.22); color: #fde68a; border: 1px solid #facc15; }',
      '.ts-we-odds.low  { background: rgba(220, 38, 38, 0.25); color: #fca5a5; border: 1px solid #f87171; }',
      '#' + TOAST_ID + ' {',
      '  position: fixed; top: 18px; left: 50%; transform: translateX(-50%);',
      '  z-index: 1000012; padding: 9px 14px; border-radius: 10px;',
      '  background: #141c2e; color: #f8e5a8; border: 1.5px solid #d9b24a;',
      '  font: 700 12px/1.3 system-ui, sans-serif; opacity: 0; pointer-events: none;',
      '  transition: opacity 0.22s ease; max-width: 90vw; text-align: center;',
      '  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.72);',
      '}',
      '#' + TOAST_ID + '.show { opacity: 1; }',
      '#' + TOAST_ID + '.err { border-color: #ef4444; color: #fecaca; }',
      '#' + TOAST_ID + '.win { border-color: #4ade80; color: #bbf7d0; }'
    ].join('\n');
    (document.head || document.documentElement).appendChild(style);
  }

  function findMarchForNode(nodeId) {
    for (let i = 0; i < state.marches.length; i++) {
      if (state.marches[i].nodeId === nodeId) return state.marches[i];
    }
    return null;
  }

  function computeGatherYield(node, guards) {
    const total = Math.max(1, getTotalTroopsFromSave());
    // Cada guarda carrega uma fração clara (garante colheita generosa mesmo com 15 tropas iniciais)
    const carryPerGuard = Math.max(12, Math.round(node.maxStock / Math.max(6, Math.min(total, 18))));
    const raw = Math.min(node.stock, Math.max(15, guards * carryPerGuard));
    return Math.round(raw * getLiveOpsMult('saque_dobro'));
  }

  function spawnMapCombatFx(xPct, yPct, iconChar, labelText) {
    if (!rootEl) return;
    const map = rootEl.querySelector('.ts-we-map');
    if (!map) return;

    map.classList.remove('ts-we-shake');
    if (typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(() => map.classList.add('ts-we-shake'));
    } else {
      map.classList.add('ts-we-shake');
    }
    setTimeout(() => map.classList.remove('ts-we-shake'), 240);

    const clash = document.createElement('div');
    clash.className = 'ts-we-fx-burst';
    clash.style.left = xPct + '%';
    clash.style.top = yPct + '%';
    clash.textContent = iconChar || '⚔️';
    map.appendChild(clash);
    setTimeout(() => { if (clash.parentNode) clash.parentNode.removeChild(clash); }, 780);

    const colors = ['#fef08a', '#fb923c', '#f87171', '#ffffff'];
    for (let i = 0; i < 8; i++) {
      const sp = document.createElement('span');
      sp.className = 'ts-we-spark';
      sp.style.left = xPct + '%';
      sp.style.top = yPct + '%';
      sp.style.background = colors[i % colors.length];
      map.appendChild(sp);

      const angle = (Math.PI * 2 * i) / 8;
      const dist = 24 + Math.random() * 26;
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

    if (window.TDS_JUICE && typeof window.TDS_JUICE.triggerImpact === 'function' && typeof map.getBoundingClientRect === 'function') {
      const r = map.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        window.TDS_JUICE.triggerImpact(r.left + (r.width * xPct) / 100, r.top + (r.height * yPct) / 100, labelText || '⚔️ Impacto!', colors);
      }
    }
  }

  function findByDataAttr(parent, attrName, value) {
    if (!parent || typeof parent.querySelectorAll !== 'function') return null;
    const list = parent.querySelectorAll('[' + attrName + ']');
    for (let i = 0; i < list.length; i++) {
      if (list[i].getAttribute(attrName) === value) return list[i];
    }
    return null;
  }

  function scheduleRespawn(slot, kind) {
    state.respawns.push({
      slot: slot,
      kind: kind,
      at: Date.now() + RESPAWN_DELAY_MS
    });
  }

  function processRespawnsAndRaids() {
    const now = Date.now();
    let changed = false;

    // 1. Resolve incursões (raids) concluídas automaticamente após marcha de 3-5s
    const keepMarches = [];
    for (let i = 0; i < state.marches.length; i++) {
      const m = state.marches[i];
      if (m.type === 'raid' && now >= m.endsAt) {
        changed = true;
        const nodeIdx = state.nodes.findIndex((n) => n.id === m.nodeId);
        const node = nodeIdx >= 0 ? state.nodes[nodeIdx] : null;
        const x = node ? node.x : m.toX;
        const y = node ? node.y : m.toY;
        const ratio = m.playerPower / Math.max(1, m.enemyPower);
        const won = ratio >= 0.85 || (ratio >= 0.6 && Math.random() < ratio * 0.85);

        if (won) {
          addPendingLoot('gold', m.gold);
          addPendingLoot(m.bonusRes, m.bonusAmt);
          state.stats.raidsWon = safeInt(state.stats.raidsWon, 0, 0) + 1;
          const lootStr = formatLootSummary({ gold: m.gold, [m.bonusRes]: m.bonusAmt });
          lastBanner = '🏆 Vitória contra ' + m.nodeName + '! ' + lootStr;
          showToast('Vitória vs ' + m.nodeName + '! ' + lootStr, 'win');
          spawnMapCombatFx(x, y, '⚔️', '🏆 Vitória!');
          if (nodeIdx >= 0) {
            scheduleRespawn(node.slot, 'monster');
            state.nodes.splice(nodeIdx, 1);
          }
        } else {
          lastBanner = '🛡️ Recuada diante de ' + m.nodeName + '. Recrute mais tropas ou melhore heróis!';
          showToast('Derrota contra ' + m.nodeName + '. Tropas retornaram em segurança.', 'err');
          spawnMapCombatFx(x, y, '🛡️', '🛡️ Recuada');
        }
      } else {
        keepMarches.push(m);
      }
    }
    state.marches = keepMarches;

    // 2. Respawn de monstros ou nós esgotados
    const keepRespawns = [];
    for (let i = 0; i < state.respawns.length; i++) {
      const rp = state.respawns[i];
      const occupied = state.nodes.some((n) => n.slot === rp.slot);
      if (occupied) {
        changed = true;
        continue;
      }
      if (now >= rp.at) {
        changed = true;
        if (rp.kind === 'monster') {
          const tpl = MONSTER_TEMPLATES[Math.floor(Math.random() * MONSTER_TEMPLATES.length)];
          state.nodes.push(makeMonsterNode(rp.slot, tpl));
        } else {
          const tpl = RESOURCE_TEMPLATES[Math.floor(Math.random() * RESOURCE_TEMPLATES.length)];
          const lv = 1 + Math.floor(Math.random() * Math.min(5, Math.max(2, getCastleInfo().lv + 2)));
          state.nodes.push(makeResourceNode(rp.slot, tpl, lv));
        }
      } else {
        keepRespawns.push(rp);
      }
    }
    state.respawns = keepRespawns;

    if (changed) {
      saveState();
      render();
    }
  }

  function collectGatherMarch(marchId) {
    const idx = state.marches.findIndex((m) => m.id === marchId);
    if (idx < 0) return;
    const m = state.marches[idx];
    if (m.type !== 'gather' || Date.now() < m.endsAt) return;

    addPendingLoot(m.res, m.yieldAmount);
    state.stats.gathers = safeInt(state.stats.gathers, 0, 0) + 1;
    state.marches.splice(idx, 1);

    const nodeIdx = state.nodes.findIndex((n) => n.id === m.nodeId);
    if (nodeIdx >= 0) {
      const node = state.nodes[nodeIdx];
      node.stock = Math.max(0, safeInt(node.stock, 0, 0) - safeInt(m.rawYield || m.yieldAmount, 0, 0));
      if (node.stock <= 10) {
        scheduleRespawn(node.slot, 'resource');
        state.nodes.splice(nodeIdx, 1);
      }
    }
    saveState();

    const meta = RES_LABELS[m.res] || RES_LABELS.gold;
    const resCommit = commitPendingLootToKingdom(true);
    if (resCommit.ok) {
      showToast(meta.icon + ' +' + formatNum(m.yieldAmount) + ' ' + meta.name + ' recolhido! Atualizando reino...', 'win');
    } else {
      lastBanner = meta.icon + ' +' + formatNum(m.yieldAmount) + ' ' + meta.name + ' salvo como saldo pendente!';
      showToast(lastBanner, 'win');
      render();
    }
  }

  function startGather(nodeId, guards) {
    const node = state.nodes.find((n) => n.id === nodeId && n.kind === 'resource');
    if (!node) return;
    if (state.marches.length >= MAX_MARCHES) {
      showToast('Limite de ' + MAX_MARCHES + ' marchas simultâneas atingido!', 'err');
      return;
    }
    if (findMarchForNode(node.id)) {
      showToast('Já existe uma marcha neste ponto.', 'err');
      return;
    }
    const avail = getAvailableGuards();
    if (avail <= 0) {
      showToast('Sem guardas livres! Aguarde o retorno ou recrute no Quartel.', 'err');
      return;
    }
    const count = Math.max(1, Math.min(avail, safeInt(guards, avail, 1)));
    const yieldAmt = computeGatherYield(node, count);
    const rawYield = Math.min(node.stock, Math.round(yieldAmt / getLiveOpsMult('saque_dobro')));
    const now = Date.now();
    const durMs = node.durationSec * 1000;

    state.marches.push({
      id: 'm_' + now + '_' + (nextSeq++),
      type: 'gather',
      nodeId: node.id,
      nodeName: node.name,
      nodeIcon: node.icon,
      res: node.res,
      guards: count,
      yieldAmount: yieldAmt,
      rawYield: rawYield,
      toX: node.x,
      toY: node.y,
      startedAt: now,
      endsAt: now + durMs
    });
    saveState();
    closeModal();
    const meta = RES_LABELS[node.res] || RES_LABELS.gold;
    lastBanner = '🚶 ' + count + ' guardas marchando para ' + node.name + ' (' + formatDuration(node.durationSec) + ').';
    showToast(count + ' guardas enviados para ' + node.short + ' (' + meta.icon + ' +' + formatNum(yieldAmt) + ')', 'win');
    render();
  }

  function startRaid(nodeId) {
    const node = state.nodes.find((n) => n.id === nodeId && n.kind === 'monster');
    if (!node) return;
    if (state.marches.length >= MAX_MARCHES) {
      showToast('Limite de ' + MAX_MARCHES + ' marchas simultâneas atingido!', 'err');
      return;
    }
    if (findMarchForNode(node.id)) {
      showToast('Já existe um ataque em curso contra este alvo.', 'err');
      return;
    }
    const pPower = getPlayerAttackPower();
    if (pPower <= 0) {
      showToast('Recrute tropas no Quartel antes de atacar!', 'err');
      return;
    }

    const now = Date.now();
    const durMs = raidDurationMs(node.x, node.y);
    state.marches.push({
      id: 'r_' + now + '_' + (nextSeq++),
      type: 'raid',
      nodeId: node.id,
      nodeName: node.name,
      nodeIcon: node.icon,
      enemyPower: node.power,
      playerPower: pPower,
      gold: node.gold,
      bonusRes: node.bonusRes,
      bonusAmt: node.bonusAmt,
      toX: node.x,
      toY: node.y,
      startedAt: now,
      endsAt: now + durMs
    });
    saveState();
    closeModal();
    lastBanner = '⚔️ Incursão lançada contra ' + node.name + '!';
    showToast('Tropa marchando para ' + node.name + '...', 'win');
    render();
  }

  function exploreRegion() {
    const now = Date.now();
    if (now - state.lastExploreAt < EXPLORE_COOLDOWN_MS) return;
    state.lastExploreAt = now;
    state.respawns = [];
    state.nodes = generateRegionNodes(true);
    saveState();
    lastBanner = '🧭 Nova região explorada! ' + state.nodes.length + ' pontos encontrados.';
    showToast('Região renovada com novos recursos e inimigos!', 'win');
    render();
  }

  function openNodeModal(nodeId) {
    const node = state.nodes.find((n) => n.id === nodeId);
    if (!node) return;

    const existing = findMarchForNode(node.id);
    if (existing && existing.type === 'gather' && Date.now() >= existing.endsAt) {
      collectGatherMarch(existing.id);
      return;
    }

    activeModalNodeId = node.id;
    if (node.kind === 'resource') {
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
    activeModalNodeId = null;
    if (overlayEl) overlayEl.style.display = 'none';
  }

  function renderModal() {
    if (!overlayEl || overlayEl.style.display !== 'flex' || !activeModalNodeId) return;
    const node = state.nodes.find((n) => n.id === activeModalNodeId);
    if (!node) {
      closeModal();
      return;
    }

    const march = findMarchForNode(node.id);
    const fullCap = state.marches.length >= MAX_MARCHES;
    const now = Date.now();

    if (node.kind === 'resource') {
      const meta = RES_LABELS[node.res] || RES_LABELS.gold;
      const avail = getAvailableGuards();
      const clamped = avail > 0 ? Math.max(1, Math.min(avail, selectedGuards)) : 0;
      const estYield = avail > 0 ? computeGatherYield(node, clamped) : 0;
      const mult = getLiveOpsMult('saque_dobro');

      let body =
        '<div class="ts-we-card">' +
          '<div class="ts-we-modal-head">' +
            '<div class="ts-we-modal-title">' + esc(node.icon) + ' ' + esc(node.name) + ' <span style="font-size:11px;color:#fde68a;">Nv. ' + node.level + '</span></div>' +
            '<button type="button" class="ts-we-close" id="ts-we-close" aria-label="Fechar">✕</button>' +
          '</div>' +
          '<div class="ts-we-stats">' +
            '<div class="ts-we-stat">Estoque disponível<strong>' + esc(meta.icon) + ' ' + formatNum(node.stock) + '</strong></div>' +
            '<div class="ts-we-stat">Duração da coleta<strong>⏱ ' + formatDuration(node.durationSec) + '</strong></div>' +
            '<div class="ts-we-stat">Guardas livres<strong>' + formatNum(avail) + ' / ' + formatNum(getTotalTroopsFromSave()) + '</strong></div>' +
            '<div class="ts-we-stat">Retorno estimado<strong>' + esc(meta.icon) + ' +' + formatNum(estYield) + (mult > 1 ? ' (' + mult + 'x)' : '') + '</strong></div>' +
          '</div>';

      if (march) {
        const rem = Math.max(0, (march.endsAt - now) / 1000);
        if (rem <= 0) {
          body += '<button type="button" class="ts-we-btn green full" id="ts-we-modal-collect">Recolher ' + esc(meta.icon) + ' +' + formatNum(march.yieldAmount) + '</button>';
        } else {
          body += '<div class="ts-we-banner">Marcha em andamento · restante: <strong id="ts-we-modal-rem">' + formatDuration(rem) + '</strong></div>';
        }
      } else {
        body +=
          '<div class="ts-we-slider-box">' +
            '<div style="display:flex;justify-content:space-between;font-size:11.5px;color:#f8e5a8;">' +
              '<span>Guardas na coleta</span><strong id="ts-we-gval">' + formatNum(clamped) + '</strong>' +
            '</div>' +
            '<input type="range" class="ts-we-range" id="ts-we-range" min="' + (avail > 0 ? 1 : 0) + '" max="' + Math.max(1, avail) + '" value="' + clamped + '"' + (avail <= 0 ? ' disabled' : '') + ' />' +
            '<div class="ts-we-pcts">' +
              '<button type="button" class="ts-we-btn alt sm" data-we-pct="0.25"' + (avail <= 0 ? ' disabled' : '') + '>25%</button>' +
              '<button type="button" class="ts-we-btn alt sm" data-we-pct="0.5"' + (avail <= 0 ? ' disabled' : '') + '>50%</button>' +
              '<button type="button" class="ts-we-btn alt sm" data-we-pct="1"' + (avail <= 0 ? ' disabled' : '') + '>100%</button>' +
            '</div>' +
          '</div>' +
          '<button type="button" class="ts-we-btn full" id="ts-we-send"' + (avail <= 0 || fullCap ? ' disabled' : '') + '>' +
            (fullCap ? 'Limite de 2 marchas atingido' : (avail <= 0 ? 'Sem guardas disponíveis' : 'Enviar Guardas')) +
          '</button>';
      }
      body += '</div>';
      overlayEl.innerHTML = body;

      const closeBtn = overlayEl.querySelector('#ts-we-close');
      if (closeBtn) closeBtn.addEventListener('click', closeModal);
      const collectBtn = overlayEl.querySelector('#ts-we-modal-collect');
      if (collectBtn) collectBtn.addEventListener('click', () => { closeModal(); collectGatherMarch(march.id); });
      const rangeEl = overlayEl.querySelector('#ts-we-range');
      if (rangeEl) {
        rangeEl.addEventListener('input', () => {
          selectedGuards = safeInt(rangeEl.value, 1, 1, Math.max(1, avail));
          const gv = overlayEl.querySelector('#ts-we-gval');
          if (gv) gv.textContent = formatNum(selectedGuards);
          const statRet = overlayEl.querySelectorAll('.ts-we-stat strong')[3];
          if (statRet) {
            const est = computeGatherYield(node, selectedGuards);
            statRet.textContent = meta.icon + ' +' + formatNum(est) + (mult > 1 ? ' (' + mult + 'x)' : '');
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
      if (sendBtn) sendBtn.addEventListener('click', () => startGather(node.id, clamped));
      return;
    }

    // Modal de Incursão (Monstro PvE)
    const pPower = getPlayerAttackPower();
    const ratio = pPower / Math.max(1, node.power);
    const oddsClass = ratio >= 0.9 ? 'high' : (ratio >= 0.65 ? 'mid' : 'low');
    const oddsLabel = ratio >= 0.9 ? 'Vitória Alta' : (ratio >= 0.65 ? 'Batalha Equilibrada' : 'Arriscada');
    const bMeta = RES_LABELS[node.bonusRes] || RES_LABELS.wood;
    const marchSec = (raidDurationMs(node.x, node.y) / 1000).toFixed(1).replace('.', ',');

    let body =
      '<div class="ts-we-card">' +
        '<div class="ts-we-modal-head">' +
          '<div class="ts-we-modal-title">' + esc(node.icon) + ' ' + esc(node.name) + ' <span style="font-size:11px;color:#fca5a5;">Nv. ' + node.level + '</span></div>' +
          '<button type="button" class="ts-we-close" id="ts-we-close" aria-label="Fechar">✕</button>' +
        '</div>' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
          '<span class="ts-we-odds ' + oddsClass + '">' + oddsLabel + '</span>' +
          '<span style="font-size:11px;color:#cbd5e1;">Marcha: ~' + marchSec + 's</span>' +
        '</div>' +
        '<div class="ts-we-stats">' +
          '<div class="ts-we-stat">Poder do inimigo<strong>⚔️ ' + formatNum(node.power) + '</strong></div>' +
          '<div class="ts-we-stat">Seu ataque<strong>🛡️ ' + formatNum(pPower) + '</strong></div>' +
          '<div class="ts-we-stat">Recompensa Ouro<strong>🪙 +' + formatNum(node.gold) + '</strong></div>' +
          '<div class="ts-we-stat">Bônus extra<strong>' + esc(bMeta.icon) + ' +' + formatNum(node.bonusAmt) + '</strong></div>' +
        '</div>';

    if (march) {
      body += '<div class="ts-we-banner">Ataque em marcha! Restante: <strong id="ts-we-modal-rem">' + formatDuration((march.endsAt - now) / 1000) + '</strong></div>';
    } else {
      body +=
        '<button type="button" class="ts-we-btn red full" id="ts-we-attack"' + (fullCap ? ' disabled' : '') + '>' +
          (fullCap ? 'Limite de 2 marchas atingido' : '⚔️ Atacar / Incursão') +
        '</button>';
    }
    body += '</div>';
    overlayEl.innerHTML = body;

    const closeBtn = overlayEl.querySelector('#ts-we-close');
    if (closeBtn) closeBtn.addEventListener('click', closeModal);
    const atkBtn = overlayEl.querySelector('#ts-we-attack');
    if (atkBtn) atkBtn.addEventListener('click', () => startRaid(node.id));
  }

  function ensureRoot() {
    if (rootEl && rootEl.isConnected) return rootEl;
    const worldTab = document.getElementById('tab-world');
    if (!worldTab) return null;
    const existing = document.getElementById(ROOT_ID);
    if (existing) {
      rootEl = existing;
      return rootEl;
    }
    rootEl = document.createElement('div');
    rootEl.id = ROOT_ID;
    const title = worldTab.querySelector('.section-title');
    if (title && title.nextSibling) {
      worldTab.insertBefore(rootEl, title.nextSibling);
    } else {
      worldTab.prepend(rootEl);
    }
    return rootEl;
  }

  function render() {
    const container = ensureRoot();
    if (!container) return;

    const castle = getCastleInfo();
    const now = Date.now();
    const pendingTotal = totalPendingLoot();

    // SVG de linhas tracejadas das marchas ativas
    let svgLines = '';
    let moversHtml = '';
    for (let i = 0; i < state.marches.length; i++) {
      const m = state.marches[i];
      const dur = Math.max(1000, m.endsAt - m.startedAt);
      const pct = Math.max(0, Math.min(1, (now - m.startedAt) / dur));
      const mx = 50 + (m.toX - 50) * pct;
      const my = 50 + (m.toY - 50) * pct;
      svgLines += '<line class="ts-we-line ' + (m.type === 'raid' ? 'raid' : '') + '" x1="50" y1="50" x2="' + m.toX + '" y2="' + m.toY + '" />';
      moversHtml += '<div class="ts-we-mover ' + (m.type === 'raid' ? 'raid' : '') + '" data-we-mover="' + esc(m.id) + '" style="left:' + mx.toFixed(1) + '%;top:' + my.toFixed(1) + '%;">' +
        (m.type === 'raid' ? '⚔️' : '🚶') + '</div>';
    }

    let nodesHtml = '';
    for (let i = 0; i < state.nodes.length; i++) {
      const n = state.nodes[i];
      const march = findMarchForNode(n.id);
      const isReady = march && march.type === 'gather' && now >= march.endsAt;
      const isBusy = !!march && !isReady;
      const remSec = march ? Math.max(0, (march.endsAt - now) / 1000) : 0;
      const pct = march ? Math.max(0, Math.min(100, ((now - march.startedAt) / Math.max(1000, march.endsAt - march.startedAt)) * 100)) : 0;

      const cls = 'ts-we-node ' + (n.kind === 'monster' ? 'monster' : 'resource') +
        (n.tplId === 'boss' ? ' boss' : '') +
        (isReady ? ' ready' : (isBusy ? ' busy' : ''));

      const tagHtml = isReady
        ? '<span class="ts-we-tag ready" data-we-ntimer="' + esc(n.id) + '">Recolher</span>'
        : (isBusy
            ? '<span class="ts-we-tag timer" data-we-ntimer="' + esc(n.id) + '">' + formatDuration(remSec) + '</span>'
            : '<span class="ts-we-tag">' + esc(n.short) + '</span>');

      const miniBarHtml = isBusy
        ? '<div class="ts-we-mini-bar"><div class="ts-we-mini-fill ' + (march.type === 'raid' ? 'raid' : '') + '" data-we-nfill="' + esc(n.id) + '" style="width:' + pct.toFixed(1) + '%;"></div></div>'
        : '';

      nodesHtml +=
        '<button type="button" class="' + cls + '" data-we-node="' + esc(n.id) + '" style="left:' + n.x + '%;top:' + n.y + '%;" aria-label="' + esc(n.name) + ' nível ' + n.level + '">' +
          '<span class="ts-we-disc">' + esc(n.icon) + '<span class="ts-we-lv">' + n.level + '</span></span>' +
          tagHtml +
          miniBarHtml +
        '</button>';
    }

    let marchesHtml = '';
    if (state.marches.length === 0) {
      marchesHtml = '<div style="font-size:11.5px;color:#94a3b8;text-align:center;padding:4px 0;">Toque em um recurso ou monstro no mapa para enviar uma marcha.</div>';
    } else {
      for (let i = 0; i < state.marches.length; i++) {
        const m = state.marches[i];
        const dur = Math.max(1000, m.endsAt - m.startedAt);
        const remSec = Math.max(0, (m.endsAt - now) / 1000);
        const pct = Math.max(0, Math.min(100, ((now - m.startedAt) / dur) * 100));
        const isReady = m.type === 'gather' && remSec <= 0;
        const meta = m.type === 'gather' ? (RES_LABELS[m.res] || RES_LABELS.gold) : RES_LABELS.gold;

        marchesHtml +=
          '<div class="ts-we-march-row ' + (m.type === 'raid' ? 'raid' : '') + (isReady ? ' ready' : '') + '">' +
            '<div class="ts-we-march-top">' +
              '<span>' + esc(m.nodeIcon) + ' <strong>' + esc(m.nodeName) + '</strong>' +
                (m.type === 'gather' ? ' (' + m.guards + 'g · ' + esc(meta.icon) + '+' + formatNum(m.yieldAmount) + ')' : ' (Incursão)') +
              '</span>' +
              (isReady
                ? '<button type="button" class="ts-we-btn green sm" data-we-collect="' + esc(m.id) + '">Recolher</button>'
                : '<strong style="color:#fde68a;font-variant-numeric:tabular-nums;" data-we-mtimer="' + esc(m.id) + '">' + formatDuration(remSec) + '</strong>') +
            '</div>' +
            '<div class="ts-we-track"><div class="ts-we-fill ' + (m.type === 'raid' ? 'raid' : '') + '" data-we-mfill="' + esc(m.id) + '" style="width:' + pct.toFixed(1) + '%;"></div></div>' +
          '</div>';
      }
    }

    const syncBar = pendingTotal > 0
      ? '<div class="ts-we-syncbar"><span>Saque pronto: <strong>' + esc(formatLootSummary(state.pendingLoot)) + '</strong></span><button type="button" class="ts-we-btn green sm" id="ts-we-sync-btn">Aplicar ao Reino</button></div>'
      : '';

    const bannerHtml = lastBanner
      ? '<div class="ts-we-banner">' + esc(lastBanner) + '</div>'
      : '';

    container.innerHTML =
      '<div class="ts-we-head">' +
        '<div><div class="ts-we-title">🗺️ Expedições do Mundo</div><div class="ts-we-sub">Guardas livres: ' + formatNum(getAvailableGuards()) + ' · Vitórias: ' + formatNum(state.stats.raidsWon) + '</div></div>' +
        '<button type="button" class="ts-we-btn alt sm" id="ts-we-explore">🧭 Explorar Região</button>' +
      '</div>' +
      syncBar +
      bannerHtml +
      '<div class="ts-we-map">' +
        '<span class="ts-we-compass">N ▲</span>' +
        '<span class="ts-we-legend">' + state.nodes.length + ' pontos</span>' +
        '<svg class="ts-we-svg" viewBox="0 0 100 100" preserveAspectRatio="none">' + svgLines + '</svg>' +
        '<div class="ts-we-castle"><div class="ts-we-castle-disc">🏰</div><span class="ts-we-castle-lbl">' + esc(castle.name) + ' · Nv.' + castle.lv + '</span></div>' +
        nodesHtml +
        moversHtml +
      '</div>' +
      '<div class="ts-we-bar-card">' +
        '<div class="ts-we-bar-head"><span>🚩 Marchas Ativas</span><span>' + state.marches.length + ' / ' + MAX_MARCHES + '</span></div>' +
        marchesHtml +
      '</div>';

    const expBtn = container.querySelector('#ts-we-explore');
    if (expBtn) expBtn.addEventListener('click', exploreRegion);

    const syncBtn = container.querySelector('#ts-we-sync-btn');
    if (syncBtn) {
      syncBtn.addEventListener('click', () => {
        const res = commitPendingLootToKingdom(true);
        if (res.ok) showToast('Aplicando recursos ao Reino...', 'win');
        else showToast('Aguarde o jogo iniciar o save antes de aplicar.', 'err');
      });
    }

    container.querySelectorAll('[data-we-node]').forEach((btn) => {
      btn.addEventListener('click', () => openNodeModal(btn.getAttribute('data-we-node')));
    });

    container.querySelectorAll('[data-we-collect]').forEach((btn) => {
      btn.addEventListener('click', () => collectGatherMarch(btn.getAttribute('data-we-collect')));
    });
  }

  function updateTimersInPlace() {
    if (!rootEl || !rootEl.isConnected) return;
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
        const nTimer = findByDataAttr(rootEl, 'data-we-ntimer', m.nodeId);
        if (nTimer && nTimer.textContent !== 'Recolher') {
          needsFullRender = true;
          break;
        }
      }

      const mt = findByDataAttr(rootEl, 'data-we-mtimer', m.id);
      if (mt) mt.textContent = formatDuration(remSec);
      const mf = findByDataAttr(rootEl, 'data-we-mfill', m.id);
      if (mf) mf.style.width = pct.toFixed(1) + '%';

      const nt = findByDataAttr(rootEl, 'data-we-ntimer', m.nodeId);
      if (nt && remSec > 0) nt.textContent = formatDuration(remSec);
      const nf = findByDataAttr(rootEl, 'data-we-nfill', m.nodeId);
      if (nf) nf.style.width = pct.toFixed(1) + '%';

      const mover = findByDataAttr(rootEl, 'data-we-mover', m.id);
      if (mover) {
        const frac = pct / 100;
        mover.style.left = (50 + (m.toX - 50) * frac).toFixed(1) + '%';
        mover.style.top = (50 + (m.toY - 50) * frac).toFixed(1) + '%';
      }

      if (overlayEl && overlayEl.style.display === 'flex' && activeModalNodeId === m.nodeId) {
        const remEl = overlayEl.querySelector('#ts-we-modal-rem');
        if (remEl) remEl.textContent = formatDuration(remSec);
        if (remSec <= 0 && m.type === 'gather') renderModal();
      }
    }

    if (needsFullRender) {
      processRespawnsAndRaids();
      render();
    } else if (state.respawns.some((r) => now >= r.at)) {
      processRespawnsAndRaids();
    }
  }

  function isWorldTabActive() {
    const t = document.getElementById('tab-world');
    return !!(t && t.classList.contains('active'));
  }

  function tick() {
    processRespawnsAndRaids();
    if (!document.hidden && isWorldTabActive()) {
      ensureRoot();
      updateTimersInPlace();
    }
  }

  function handleWorldOpen() {
    ensureRoot();
    processRespawnsAndRaids();
    render();
  }

  function init() {
    injectStyles();
    loadState();

    // Se acabou de recolher recursos com reload, reabre automaticamente a aba Mundo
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
      const btn = e.target.closest('.nav-btn[data-tab="world"]');
      if (btn) setTimeout(handleWorldOpen, 30);
    }, { passive: true });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && overlayEl && overlayEl.style.display === 'flex') closeModal();
    });

    if (shouldReopen) {
      setTimeout(() => {
        const worldNav = document.querySelector('.nav-btn[data-tab="world"]');
        if (worldNav && typeof worldNav.click === 'function') worldNav.click();
        handleWorldOpen();
      }, 60);
    } else if (isWorldTabActive()) {
      handleWorldOpen();
    } else {
      ensureRoot();
      render();
    }

    clearInterval(tickTimer);
    tickTimer = setInterval(tick, 450);
  }

  window.TDS_WORLD_EXP = {
    __initialized: true,
    open: handleWorldOpen,
    explore: exploreRegion,
    getState: () => state,
    closeModal: closeModal,
    applyPending: () => commitPendingLootToKingdom(true)
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
