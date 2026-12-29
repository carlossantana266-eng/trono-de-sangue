(function () {
  'use strict';

  if (window.__TDS_SALVAGE_LOADED__) return;
  window.__TDS_SALVAGE_LOADED__ = true;

  const SAVE_KEY = 'trono_de_sangue_v2';
  const SALVAGE_KEY = 'trono_espolios_v1';
  const DEFAULT_RESOURCES = { food: 450, wood: 420, stone: 360, iron: 210, gold: 150 };
  const RES_KEYS = ['gold', 'food', 'wood', 'stone', 'iron'];
  const RES_META = {
    gold: { label: 'Ouro', icon: '🪙' },
    food: { label: 'Comida', icon: '🌾' },
    wood: { label: 'Madeira', icon: '🪵' },
    stone: { label: 'Pedra', icon: '🪨' },
    iron: { label: 'Ferro', icon: '⛓️' }
  };

  const MAX_WORKSHOP_LV = 10;
  const BASE_YARD_CAP = 20;
  const origSetItem = Storage.prototype.setItem;

  const RARITY_META = {
    comum: { label: 'Comum', color: '#cbd5e1', bg: 'rgba(148,163,184,0.14)', border: '#64748b' },
    raro: { label: 'Raro', color: '#93c5fd', bg: 'rgba(59,130,246,0.16)', border: '#3b82f6' },
    epico: { label: 'Épico', color: '#e9d5ff', bg: 'rgba(168,85,247,0.18)', border: '#a855f7' }
  };

  const ITEM_CATALOG = [
    // Comuns
    {
      id: 'espada_quebrada',
      name: 'Espada Quebrada',
      icon: '🗡️',
      rarity: 'comum',
      slot: 'Arma',
      restoreSec: 45,
      dismantle: { gold: 45, iron: 35, wood: 20, stone: 10, food: 0 },
      restoredName: 'Lâmina Temperada',
      atkPct: 1,
      prodPct: 0
    },
    {
      id: 'armadura_enferrujada',
      name: 'Armadura Enferrujada',
      icon: '🦺',
      rarity: 'comum',
      slot: 'Armadura',
      restoreSec: 50,
      dismantle: { gold: 40, iron: 40, stone: 20, wood: 0, food: 10 },
      restoredName: 'Cota Reforçada',
      atkPct: 1,
      prodPct: 1
    },
    {
      id: 'escudo_lascado',
      name: 'Escudo Lascado',
      icon: '🛡️',
      rarity: 'comum',
      slot: 'Armadura',
      restoreSec: 40,
      dismantle: { gold: 30, wood: 40, iron: 20, stone: 10, food: 15 },
      restoredName: 'Broquel do Vale',
      atkPct: 0,
      prodPct: 1
    },
    {
      id: 'carroca_saque',
      name: 'Carroça Abandonada',
      icon: '🛒',
      rarity: 'comum',
      slot: 'Cerco',
      restoreSec: 40,
      dismantle: { gold: 35, food: 45, wood: 40, stone: 10, iron: 0 },
      restoredName: 'Furgão de Suprimentos',
      atkPct: 0,
      prodPct: 2
    },
    // Raros
    {
      id: 'roda_catapulta',
      name: 'Roda de Catapulta',
      icon: '⚙️',
      rarity: 'raro',
      slot: 'Cerco',
      restoreSec: 120,
      dismantle: { gold: 110, wood: 85, stone: 75, iron: 60, food: 20 },
      restoredName: 'Eixo de Cerco',
      atkPct: 3,
      prodPct: 1
    },
    {
      id: 'elmo_cavaleiro',
      name: 'Elmo de Cavaleiro',
      icon: '🪖',
      rarity: 'raro',
      slot: 'Armadura',
      restoreSec: 110,
      dismantle: { gold: 120, iron: 90, stone: 45, wood: 15, food: 25 },
      restoredName: 'Elmo da Guarda',
      atkPct: 2,
      prodPct: 2
    },
    {
      id: 'estandarte_rasgado',
      name: 'Estandarte Rasgado',
      icon: '🚩',
      rarity: 'raro',
      slot: 'Relíquia',
      restoreSec: 100,
      dismantle: { gold: 105, wood: 60, food: 80, stone: 30, iron: 20 },
      restoredName: 'Flâmula Real',
      atkPct: 1,
      prodPct: 3
    },
    {
      id: 'arco_balista',
      name: 'Arco de Balista',
      icon: '🏹',
      rarity: 'raro',
      slot: 'Arma',
      restoreSec: 135,
      dismantle: { gold: 130, wood: 95, iron: 75, stone: 25, food: 15 },
      restoredName: 'Balista de Torre',
      atkPct: 4,
      prodPct: 0
    },
    // Épicos
    {
      id: 'reliquia_real',
      name: 'Relíquia Real',
      icon: '👑',
      rarity: 'epico',
      slot: 'Relíquia',
      restoreSec: 270,
      dismantle: { gold: 320, food: 140, wood: 140, stone: 140, iron: 140 },
      restoredName: 'Insígnia da Coroa',
      atkPct: 5,
      prodPct: 5
    },
    {
      id: 'nucleo_forja',
      name: 'Núcleo da Forja Antiga',
      icon: '💎',
      rarity: 'epico',
      slot: 'Arma',
      restoreSec: 300,
      dismantle: { gold: 280, iron: 240, stone: 180, wood: 80, food: 60 },
      restoredName: 'Talismã de Brasa',
      atkPct: 7,
      prodPct: 3
    },
    {
      id: 'coroa_partida',
      name: 'Coroa Partida',
      icon: '⚜️',
      rarity: 'epico',
      slot: 'Relíquia',
      restoreSec: 240,
      dismantle: { gold: 400, food: 120, wood: 100, stone: 120, iron: 120 },
      restoredName: 'Diadema Soberano',
      atkPct: 4,
      prodPct: 6
    }
  ];

  const ITEM_BY_ID = Object.create(null);
  ITEM_CATALOG.forEach((it) => { ITEM_BY_ID[it.id] = it; });

  const EXPEDITION_SITES = [
    {
      id: 'ponte_sul',
      name: 'Ruínas da Ponte Sul',
      icon: '🌉',
      desc: 'Posto abandonado com espólios rápidos de patrulha.',
      durSec: 45,
      minItems: 1,
      maxItems: 2,
      odds: { comum: 74, raro: 22, epico: 4 }
    },
    {
      id: 'campo_cinzas',
      name: 'Campo de Batalha das Cinzas',
      icon: '⚔️',
      desc: 'Destroços de um cerco antigo ricos em ferro e armas.',
      durSec: 180,
      minItems: 2,
      maxItems: 3,
      odds: { comum: 52, raro: 36, epico: 12 }
    },
    {
      id: 'cripta_coroa',
      name: 'Cripta da Coroa Antiga',
      icon: '🏚️',
      desc: 'Salões selados que guardam estandartes e relíquias reais.',
      durSec: 600,
      minItems: 3,
      maxItems: 4,
      odds: { comum: 34, raro: 44, epico: 22 }
    },
    {
      id: 'bastiao_caido',
      name: 'Bastião de Cerco Caído',
      icon: '🏰',
      desc: 'Muralha arruinada com máquinas de guerra e tesouros épicos.',
      durSec: 1800,
      minItems: 4,
      maxItems: 5,
      odds: { comum: 18, raro: 48, epico: 34 }
    }
  ];

  const SITE_BY_ID = Object.create(null);
  EXPEDITION_SITES.forEach((s) => { SITE_BY_ID[s.id] = s; });

  function defaultState() {
    return {
      version: 1,
      pending: { gold: 0, food: 0, wood: 0, stone: 0, iron: 0 },
      workshops: {
        dismantleLv: 1,
        restoreLv: 1
      },
      expeditions: [],
      yard: [],
      restoring: [],
      equipment: [],
      stats: {
        expeditionsDone: 0,
        dismantled: 0,
        restored: 0
      },
      nextUid: 1
    };
  }

  function safeInt(v, fallback, minVal) {
    const n = Math.floor(Number(v));
    if (!Number.isFinite(n)) return fallback;
    return minVal !== undefined ? Math.max(minVal, n) : n;
  }

  function clampLevel(v) {
    return Math.min(MAX_WORKSHOP_LV, safeInt(v, 1, 1));
  }

  function loadState() {
    const def = defaultState();
    try {
      const raw = localStorage.getItem(SALVAGE_KEY);
      if (!raw) return def;
      const p = JSON.parse(raw);
      if (!p || typeof p !== 'object') return def;

      const pending = { gold: 0, food: 0, wood: 0, stone: 0, iron: 0 };
      if (p.pending && typeof p.pending === 'object') {
        RES_KEYS.forEach((k) => {
          pending[k] = safeInt(p.pending[k], 0);
        });
      }

      const workshops = {
        dismantleLv: clampLevel(p.workshops && p.workshops.dismantleLv),
        restoreLv: clampLevel(p.workshops && p.workshops.restoreLv)
      };

      const expeditions = Array.isArray(p.expeditions)
        ? p.expeditions
          .filter((x) => x && SITE_BY_ID[x.siteId] && Number(x.endsAt) > 0)
          .map((x) => ({
            uid: safeInt(x.uid, 0, 0),
            siteId: x.siteId,
            startedAt: safeInt(x.startedAt, Date.now(), 0),
            endsAt: safeInt(x.endsAt, Date.now(), 0)
          }))
        : [];

      const yard = Array.isArray(p.yard)
        ? p.yard
          .filter((x) => x && ITEM_BY_ID[x.itemId])
          .map((x) => ({
            uid: safeInt(x.uid, 0, 0),
            itemId: x.itemId,
            collectedAt: safeInt(x.collectedAt, Date.now(), 0)
          }))
        : [];

      const restoring = Array.isArray(p.restoring)
        ? p.restoring
          .filter((x) => x && ITEM_BY_ID[x.itemId] && Number(x.endsAt) > 0)
          .map((x) => ({
            uid: safeInt(x.uid, 0, 0),
            itemId: x.itemId,
            startedAt: safeInt(x.startedAt, Date.now(), 0),
            endsAt: safeInt(x.endsAt, Date.now(), 0)
          }))
        : [];

      const equipment = Array.isArray(p.equipment)
        ? p.equipment
          .filter((x) => x && ITEM_BY_ID[x.itemId])
          .map((x) => {
            const meta = ITEM_BY_ID[x.itemId];
            return {
              uid: safeInt(x.uid, 0, 0),
              itemId: x.itemId,
              name: typeof x.name === 'string' && x.name ? x.name : meta.restoredName,
              icon: meta.icon,
              slot: meta.slot,
              rarity: meta.rarity,
              atkPct: safeInt(x.atkPct, meta.atkPct, 0),
              prodPct: safeInt(x.prodPct, meta.prodPct, 0),
              restoredAt: safeInt(x.restoredAt, Date.now(), 0)
            };
          })
        : [];

      return {
        version: 1,
        pending,
        workshops,
        expeditions,
        yard,
        restoring,
        equipment,
        stats: {
          expeditionsDone: safeInt(p.stats && p.stats.expeditionsDone, 0, 0),
          dismantled: safeInt(p.stats && p.stats.dismantled, 0, 0),
          restored: safeInt(p.stats && p.stats.restored, 0, 0)
        },
        nextUid: safeInt(p.nextUid, 1, 1)
      };
    } catch (_) {
      return def;
    }
  }

  let state = loadState();
  let activeTab = 'saque';
  let rarityFilter = 'todos';
  let confirmEpicUid = null;
  let overlay = null;
  let card = null;
  let openBtn = null;
  let badgeEl = null;
  let toastTimer = null;
  let tickTimer = null;

  function saveState() {
    try {
      origSetItem.call(localStorage, SALVAGE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function nextId() {
    const id = state.nextUid;
    state.nextUid += 1;
    return id;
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

  function getBalances() {
    const save = readGameSave();
    const res = (save && save.resources && typeof save.resources === 'object') ? save.resources : DEFAULT_RESOURCES;
    const out = {};
    RES_KEYS.forEach((k) => {
      out[k] = Math.max(0, Math.floor((Number(res[k]) || 0) + (Number(state.pending[k]) || 0)));
    });
    return out;
  }

  function hasPendingResources() {
    return RES_KEYS.some((k) => (Number(state.pending[k]) || 0) !== 0);
  }

  function addResources(delta) {
    RES_KEYS.forEach((k) => {
      const amt = Math.floor(Number(delta && delta[k]) || 0);
      if (amt !== 0) state.pending[k] = Math.floor((Number(state.pending[k]) || 0) + amt);
    });
    saveState();
    refreshBadge();
  }

  function canAfford(cost) {
    const bal = getBalances();
    return RES_KEYS.every((k) => bal[k] >= Math.floor(Number(cost && cost[k]) || 0));
  }

  function spendResources(cost) {
    const bal = getBalances();
    for (let i = 0; i < RES_KEYS.length; i++) {
      const k = RES_KEYS[i];
      const need = Math.floor(Number(cost && cost[k]) || 0);
      if (need > bal[k]) {
        showToast('Falta ' + RES_META[k].label + ' (precisa ' + formatNum(need) + ').', true);
        return false;
      }
    }
    RES_KEYS.forEach((k) => {
      const need = Math.floor(Number(cost && cost[k]) || 0);
      if (need > 0) state.pending[k] = Math.floor((Number(state.pending[k]) || 0) - need);
    });
    saveState();
    refreshBadge();
    return true;
  }

  function applyPendingToKingdom() {
    const save = readGameSave();
    if (!save || !save.resources || typeof save.resources !== 'object') {
      showToast('Faça 1 ação na Cidadela primeiro para criar o save do Reino.', true);
      return false;
    }
    RES_KEYS.forEach((k) => {
      const delta = Math.floor(Number(state.pending[k]) || 0);
      if (delta !== 0) {
        save.resources[k] = Math.max(0, Math.floor((Number(save.resources[k]) || 0) + delta));
      }
    });
    try {
      origSetItem.call(localStorage, SAVE_KEY, JSON.stringify(save));
      state.pending = { gold: 0, food: 0, wood: 0, stone: 0, iron: 0 };
      saveState();
      Storage.prototype.setItem = function (k, v) {
        if (this === localStorage && k === SAVE_KEY) return;
        return origSetItem.call(this, k, v);
      };
      showToast('Recursos de Espólios aplicados ao Reino! Atualizando...');
      setTimeout(() => { location.reload(); }, 650);
      return true;
    } catch (_) {
      showToast('Não foi possível gravar no save principal.', true);
      return false;
    }
  }

  // ===== Cálculos das Oficinas =====
  function getMaxExpeditionSlots() {
    const lv = state.workshops.dismantleLv;
    if (lv >= 9) return 4;
    if (lv >= 6) return 3;
    if (lv >= 3) return 2;
    return 1;
  }

  function getMaxRestoreSlots() {
    const lv = state.workshops.restoreLv;
    if (lv >= 8) return 4;
    if (lv >= 5) return 3;
    if (lv >= 2) return 2;
    return 1;
  }

  function getYardCapacity() {
    return BASE_YARD_CAP + (state.workshops.restoreLv - 1) * 4;
  }

  function getExpeditionSpeedMult() {
    return Math.max(0.5, 1 - (state.workshops.dismantleLv - 1) * 0.06);
  }

  function getRestoreSpeedMult() {
    return Math.max(0.4, 1 - (state.workshops.restoreLv - 1) * 0.08);
  }

  function getDismantleYieldMult() {
    return 1 + (state.workshops.dismantleLv - 1) * 0.12;
  }

  function getRareBonusPct() {
    return (state.workshops.restoreLv - 1) * 4;
  }

  function getSiteDurationMs(site) {
    return Math.max(15000, Math.round(site.durSec * 1000 * getExpeditionSpeedMult()));
  }

  function getRestoreDurationMs(item) {
    return Math.max(15000, Math.round(item.restoreSec * 1000 * getRestoreSpeedMult()));
  }

  function getEffectiveOdds(site) {
    const bonus = getRareBonusPct();
    const epic = Math.min(55, site.odds.epico + Math.round(bonus * 0.45));
    const raro = Math.min(60, site.odds.raro + Math.round(bonus * 0.55));
    const comum = Math.max(5, 100 - epic - raro);
    const total = comum + raro + epic;
    return {
      comum: Math.round((comum / total) * 100),
      raro: Math.round((raro / total) * 100),
      epico: Math.max(0, 100 - Math.round((comum / total) * 100) - Math.round((raro / total) * 100))
    };
  }

  function getDismantleYield(item) {
    const mult = getDismantleYieldMult();
    const out = {};
    RES_KEYS.forEach((k) => {
      const base = Math.floor(Number(item.dismantle && item.dismantle[k]) || 0);
      if (base > 0) out[k] = Math.round(base * mult);
    });
    return out;
  }

  function getWorkshopUpgradeCost(kind) {
    const lv = kind === 'dismantle' ? state.workshops.dismantleLv : state.workshops.restoreLv;
    const scale = Math.pow(1.48, lv - 1);
    if (kind === 'dismantle') {
      return {
        gold: Math.round(180 * scale),
        wood: Math.round(160 * scale),
        stone: Math.round(150 * scale),
        iron: Math.round(140 * scale)
      };
    }
    return {
      gold: Math.round(220 * scale),
      wood: Math.round(150 * scale),
      stone: Math.round(160 * scale),
      iron: Math.round(120 * scale),
      food: Math.round(130 * scale)
    };
  }

  function getPassiveBonuses() {
    let atkPct = 0;
    let prodPct = 0;
    state.equipment.forEach((eq) => {
      atkPct += Math.max(0, Number(eq.atkPct) || 0);
      prodPct += Math.max(0, Number(eq.prodPct) || 0);
    });
    return { atkPct, prodPct, count: state.equipment.length };
  }

  // ===== Formatação e Segurança =====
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

  function formatDuration(ms) {
    const sec = Math.max(0, Math.ceil(ms / 1000));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    if (h > 0) return h + 'h ' + String(m).padStart(2, '0') + 'm ' + String(s).padStart(2, '0') + 's';
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function formatResList(obj) {
    return RES_KEYS
      .filter((k) => Number(obj && obj[k]) > 0)
      .map((k) => RES_META[k].icon + ' ' + formatNum(obj[k]))
      .join(' · ');
  }

  function showToast(msg, isErr) {
    let el = document.getElementById('ts-sv-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'ts-sv-toast';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.className = 'show' + (isErr ? ' err' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.className = ''; }, 2700);
  }

  function playSfx(kind) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = kind === 'epic' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(kind === 'dismantle' ? 320 : (kind === 'epic' ? 580 : 440), ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(kind === 'dismantle' ? 180 : 720, ctx.currentTime + 0.14);
      gain.gain.setValueAtTime(0.06, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.18);
      setTimeout(() => { if (ctx.close) ctx.close().catch(() => {}); }, 260);
    } catch (_) {}
  }

  // ===== Ações de Jogo =====
  function rollRarity(odds) {
    const r = Math.random() * 100;
    if (r < odds.epico) return 'epico';
    if (r < odds.epico + odds.raro) return 'raro';
    return 'comum';
  }

  function pickItemByRarity(rarity) {
    const pool = ITEM_CATALOG.filter((it) => it.rarity === rarity);
    if (!pool.length) return ITEM_CATALOG[0];
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function startExpedition(siteId) {
    const site = SITE_BY_ID[siteId];
    if (!site) return;
    if (state.expeditions.length >= getMaxExpeditionSlots()) {
      showToast('Todos os slots de expedição estão ocupados. Evolua a Forja de Desmonte.', true);
      return;
    }
    const now = Date.now();
    const durMs = getSiteDurationMs(site);
    state.expeditions.push({
      uid: nextId(),
      siteId: site.id,
      startedAt: now,
      endsAt: now + durMs
    });
    saveState();
    playSfx('ok');
    showToast('Expedição enviada para ' + site.name + ' (' + formatDuration(durMs) + ').');
    render();
    refreshBadge();
  }

  function collectExpedition(uid) {
    const idx = state.expeditions.findIndex((x) => x.uid === uid);
    if (idx === -1) return;
    const exp = state.expeditions[idx];
    if (Date.now() < exp.endsAt) {
      showToast('A expedição ainda está em campo.', true);
      return;
    }
    const site = SITE_BY_ID[exp.siteId];
    const cap = getYardCapacity();
    const freeSlots = cap - state.yard.length;
    if (freeSlots <= 0) {
      showToast('Pátio de Espólios cheio! Desmonte ou restaure itens antes de coletar.', true);
      return;
    }
    const desiredCount = site.minItems + Math.floor(Math.random() * (site.maxItems - site.minItems + 1));
    const count = Math.min(desiredCount, freeSlots);
    const odds = getEffectiveOdds(site);
    const got = [];
    let bestRarity = 'comum';

    for (let i = 0; i < count; i++) {
      const rarity = rollRarity(odds);
      if (rarity === 'epico') bestRarity = 'epico';
      else if (rarity === 'raro' && bestRarity === 'comum') bestRarity = 'raro';
      const item = pickItemByRarity(rarity);
      state.yard.unshift({
        uid: nextId(),
        itemId: item.id,
        collectedAt: Date.now()
      });
      got.push(item.icon + ' ' + item.name);
    }

    state.expeditions.splice(idx, 1);
    state.stats.expeditionsDone += 1;
    saveState();
    playSfx(bestRarity === 'epico' ? 'epic' : 'ok');

    const truncatedNote = count < desiredCount ? ' (pátio encheu)' : '';
    showToast('Coletado: ' + got.join(', ') + truncatedNote);
    render();
    refreshBadge();
  }

  function dismantleItem(uid) {
    const idx = state.yard.findIndex((x) => x.uid === uid);
    if (idx === -1) return;
    const entry = state.yard[idx];
    const meta = ITEM_BY_ID[entry.itemId];
    if (!meta) return;

    if (meta.rarity === 'epico' && confirmEpicUid !== uid) {
      confirmEpicUid = uid;
      showToast('Toque novamente em Desmontar para confirmar o desmonte de item Épico.', true);
      render();
      return;
    }

    confirmEpicUid = null;
    const gain = getDismantleYield(meta);
    state.yard.splice(idx, 1);
    state.stats.dismantled += 1;
    addResources(gain);
    playSfx('dismantle');
    showToast('Desmontado ' + meta.name + ': ' + formatResList(gain));
    render();
  }

  function startRestore(uid) {
    const idx = state.yard.findIndex((x) => x.uid === uid);
    if (idx === -1) return;
    if (state.restoring.length >= getMaxRestoreSlots()) {
      showToast('Oficina de Restauração cheia! Evolua a oficina para liberar mais slots.', true);
      return;
    }
    const entry = state.yard[idx];
    const meta = ITEM_BY_ID[entry.itemId];
    if (!meta) return;

    confirmEpicUid = null;
    const now = Date.now();
    const durMs = getRestoreDurationMs(meta);
    state.yard.splice(idx, 1);
    state.restoring.push({
      uid: nextId(),
      itemId: meta.id,
      startedAt: now,
      endsAt: now + durMs
    });
    saveState();
    playSfx('ok');
    showToast('Restaurando ' + meta.name + ' (' + formatDuration(durMs) + ').');
    render();
    refreshBadge();
  }

  function collectRestored(uid) {
    const idx = state.restoring.findIndex((x) => x.uid === uid);
    if (idx === -1) return;
    const job = state.restoring[idx];
    if (Date.now() < job.endsAt) {
      showToast('Restauração ainda em andamento.', true);
      return;
    }
    const meta = ITEM_BY_ID[job.itemId];
    if (!meta) {
      state.restoring.splice(idx, 1);
      saveState();
      render();
      return;
    }
    state.restoring.splice(idx, 1);
    state.stats.restored += 1;
    state.equipment.unshift({
      uid: nextId(),
      itemId: meta.id,
      name: meta.restoredName,
      icon: meta.icon,
      slot: meta.slot,
      rarity: meta.rarity,
      atkPct: meta.atkPct,
      prodPct: meta.prodPct,
      restoredAt: Date.now()
    });
    saveState();
    playSfx(meta.rarity === 'epico' ? 'epic' : 'ok');
    showToast('Peça pronta: ' + meta.icon + ' ' + meta.restoredName + '!');
    render();
    refreshBadge();
  }

  function upgradeWorkshop(kind) {
    const currentLv = kind === 'dismantle' ? state.workshops.dismantleLv : state.workshops.restoreLv;
    if (currentLv >= MAX_WORKSHOP_LV) {
      showToast('Esta oficina já está no nível máximo!', true);
      return;
    }
    const cost = getWorkshopUpgradeCost(kind);
    if (!spendResources(cost)) return;
    if (kind === 'dismantle') {
      state.workshops.dismantleLv = clampLevel(currentLv + 1);
      showToast('Forja de Desmonte evoluída para Nv. ' + state.workshops.dismantleLv + '!');
    } else {
      state.workshops.restoreLv = clampLevel(currentLv + 1);
      showToast('Oficina de Restauração evoluída para Nv. ' + state.workshops.restoreLv + '!');
    }
    saveState();
    playSfx('epic');
    render();
  }

  // ===== Badge e Montagem do Botão =====
  function countReadyActions() {
    const now = Date.now();
    let ready = 0;
    state.expeditions.forEach((x) => { if (now >= x.endsAt) ready += 1; });
    state.restoring.forEach((x) => { if (now >= x.endsAt) ready += 1; });
    return ready;
  }

  function refreshBadge() {
    if (!badgeEl) return;
    const ready = countReadyActions();
    const pending = hasPendingResources();
    if (ready > 0) {
      badgeEl.textContent = String(ready);
      badgeEl.className = 'ready';
      badgeEl.style.display = 'inline-flex';
    } else if (pending) {
      badgeEl.textContent = '+';
      badgeEl.className = 'pending';
      badgeEl.style.display = 'inline-flex';
    } else {
      badgeEl.style.display = 'none';
    }
  }

  function mountButtonIntoDock() {
    if (!openBtn) return;
    const dock = document.getElementById('ts-bottom-dock');
    if (dock) {
      if (openBtn.parentElement !== dock) {
        dock.appendChild(openBtn);
      }
      openBtn.classList.add('in-dock');
    } else if (!openBtn.parentElement) {
      openBtn.classList.remove('in-dock');
      document.body.appendChild(openBtn);
    }
  }

  // ===== Estilos Isolados =====
  function injectStyles() {
    if (document.getElementById('ts-sv-styles')) return;
    const css = document.createElement('style');
    css.id = 'ts-sv-styles';
    css.textContent = `
      #ts-sv-btn {
        position: fixed; right: 12px; bottom: 156px; z-index: 36;
        display: inline-flex; align-items: center; gap: 4px;
        background: linear-gradient(180deg, rgba(64, 42, 18, 0.96) 0%, rgba(36, 24, 14, 0.96) 100%);
        color: #f8e5a8; border: 1px solid #d9b24a; border-radius: 8px;
        padding: 5px 8px; min-height: 25px;
        font: 700 10px/1 system-ui, -apple-system, sans-serif;
        cursor: pointer; white-space: nowrap;
        box-shadow: 0 2px 8px rgba(0,0,0,0.55);
      }
      #ts-bottom-dock #ts-sv-btn,
      #ts-sv-btn.in-dock {
        position: static !important; inset: auto !important;
        margin: 0 !important; flex-shrink: 0;
      }
      @media (max-width: 380px) {
        #ts-bottom-dock #ts-sv-btn {
          padding: 5px 6px !important;
          font-size: 9.5px !important;
        }
      }
      #ts-sv-badge {
        display: none; align-items: center; justify-content: center;
        min-width: 14px; height: 14px; padding: 0 3px;
        border-radius: 999px; font: 800 9px/1 system-ui, sans-serif;
        color: #fff; background: #ef4444; border: 1px solid #141008;
      }
      #ts-sv-badge.pending { background: #16a34a; }

      #ts-sv-overlay {
        position: fixed; inset: 0; z-index: 999999;
        background: rgba(5, 8, 16, 0.82); backdrop-filter: blur(4px);
        display: none; align-items: center; justify-content: center;
        padding: 10px; box-sizing: border-box;
      }
      .ts-sv-card {
        width: 100%; max-width: 430px; max-height: 88dvh;
        display: flex; flex-direction: column; overflow: hidden;
        background: linear-gradient(180deg, #161f33 0%, #0d1322 100%);
        color: #f6f7fb; border: 1.5px solid #d9b24a; border-radius: 16px;
        box-shadow: 0 18px 46px rgba(0, 0, 0, 0.82);
        font: 13px/1.38 'Inter', system-ui, -apple-system, sans-serif;
      }
      .ts-sv-head {
        flex-shrink: 0; display: flex; justify-content: space-between; align-items: center;
        padding: 12px 14px 10px; background: #121a2b; border-bottom: 1px solid rgba(217,178,74,0.34);
      }
      .ts-sv-head h3 {
        margin: 0; font-family: 'Cinzel', Georgia, serif; font-size: 15px; color: #f8e5a8;
        letter-spacing: 0.03em;
      }
      .ts-sv-close {
        width: 30px; height: 30px; border-radius: 8px;
        border: 1px solid rgba(217,178,74,0.42); background: #1d283f;
        color: #f8e5a8; font-size: 16px; cursor: pointer;
      }
      .ts-sv-top {
        flex-shrink: 0; padding: 8px 12px; background: #101726;
        border-bottom: 1px solid rgba(255,255,255,0.08); display: grid; gap: 7px;
      }
      .ts-sv-bal {
        display: flex; flex-wrap: wrap; gap: 6px; justify-content: space-between;
        font-size: 11px; font-weight: 700; color: #fde68a;
        background: #0a0f1a; border: 1px solid rgba(217,178,74,0.25);
        border-radius: 9px; padding: 6px 8px; font-variant-numeric: tabular-nums;
      }
      .ts-sv-sync {
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
        background: rgba(20, 83, 45, 0.55); border: 1px solid #22c55e;
        border-radius: 9px; padding: 7px 9px; font-size: 11px; color: #dcfce7;
      }
      .ts-sv-tabs {
        display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 4px;
      }
      .ts-sv-tab {
        padding: 7px 2px; border-radius: 9px; border: 1px solid rgba(217,178,74,0.28);
        background: #172136; color: #a1adc2; font: 700 9.6px/1 system-ui, sans-serif;
        cursor: pointer; text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      }
      .ts-sv-tab.active {
        background: linear-gradient(180deg, #e5be53 0%, #ab7f1c 100%);
        color: #141008; border-color: #fef08a;
      }
      .ts-sv-body {
        flex: 1 1 auto; min-height: 0; overflow-y: auto; -webkit-overflow-scrolling: touch;
        padding: 12px; display: flex; flex-direction: column; gap: 9px;
      }
      .ts-sv-box {
        background: #131c2e; border: 1px solid rgba(217,178,74,0.25);
        border-radius: 11px; padding: 10px; display: flex; flex-direction: column; gap: 6px;
      }
      .ts-sv-row {
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
      }
      .ts-sv-wrap { display: flex; flex-wrap: wrap; gap: 6px; }
      .ts-sv-title { font-weight: 700; color: #f8e5a8; font-size: 13px; }
      .ts-sv-muted { color: #a1adc2; font-size: 11.5px; }
      .ts-sv-meta { color: #fde68a; font-size: 11px; font-weight: 600; }
      .ts-sv-pill {
        display: inline-block; padding: 2px 7px; border-radius: 999px;
        font-size: 10px; font-weight: 700; border: 1px solid transparent; white-space: nowrap;
      }
      .ts-sv-track {
        width: 100%; height: 8px; background: #0a0f1a; border-radius: 999px;
        overflow: hidden; border: 1px solid rgba(255,255,255,0.08);
      }
      .ts-sv-fill {
        height: 100%; background: linear-gradient(90deg, #b4861e 0%, #fde047 100%);
        border-radius: 999px; transition: width 0.4s linear;
      }
      .ts-sv-fill.done { background: linear-gradient(90deg, #16a34a 0%, #4ade80 100%); }
      .ts-sv-btn {
        min-height: 34px; padding: 7px 10px; border-radius: 8px;
        border: 1px solid #fef08a; cursor: pointer;
        background: linear-gradient(180deg, #e5be53 0%, #ab7f1c 100%);
        color: #141008; font: 800 11.5px/1 system-ui, sans-serif; white-space: nowrap;
      }
      .ts-sv-btn.alt {
        background: #1c273d; color: #f8e5a8; border-color: rgba(217,178,74,0.45);
      }
      .ts-sv-btn.green {
        background: linear-gradient(180deg, #22c55e 0%, #15803d 100%);
        color: #052e16; border-color: #86efac;
      }
      .ts-sv-btn.danger {
        background: #3b1620; color: #fecaca; border-color: #ef4444;
      }
      .ts-sv-btn.sm { min-height: 28px; padding: 5px 8px; font-size: 10.5px; }
      .ts-sv-btn.full { width: 100%; }
      .ts-sv-btn:disabled { opacity: 0.45; cursor: default; }
      .ts-sv-chip {
        padding: 5px 9px; border-radius: 999px; font: 700 10.5px/1 system-ui, sans-serif;
        border: 1px solid rgba(255,255,255,0.14); background: #172136; color: #a1adc2; cursor: pointer;
      }
      .ts-sv-chip.active { background: #d9b24a; color: #141008; border-color: #fef08a; }
      .ts-sv-empty { text-align: center; color: #a1adc2; font-size: 12px; padding: 14px 6px; }
      .ts-sv-stat-grid {
        display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px;
      }
      .ts-sv-stat {
        background: #0d1424; border: 1px solid rgba(217,178,74,0.28);
        border-radius: 10px; padding: 8px 10px; text-align: center;
      }
      .ts-sv-stat strong { display: block; font-size: 15px; color: #f8e5a8; }
      .ts-sv-stat span { font-size: 10.5px; color: #a1adc2; }
      #ts-sv-toast {
        position: fixed; top: 18px; left: 50%; transform: translateX(-50%);
        z-index: 1000012; background: #172136; color: #f8e5a8;
        border: 1.5px solid #d9b24a; border-radius: 10px; padding: 9px 14px;
        font: 700 12px/1.3 system-ui, sans-serif; opacity: 0; pointer-events: none;
        transition: opacity 0.25s ease; max-width: 90vw; text-align: center;
        box-shadow: 0 8px 24px rgba(0,0,0,0.68);
      }
      #ts-sv-toast.show { opacity: 1; }
      #ts-sv-toast.err { background: #331919; color: #fecaca; border-color: #ef4444; }
    `;
    document.head.appendChild(css);
  }

  // ===== Renderização =====
  function rarityPillHtml(rarity) {
    const rm = RARITY_META[rarity] || RARITY_META.comum;
    return '<span class="ts-sv-pill" style="color:' + rm.color + ';background:' + rm.bg + ';border-color:' + rm.border + ';">' + esc(rm.label) + '</span>';
  }

  function renderSaqueTab(now) {
    const maxSlots = getMaxExpeditionSlots();
    const parts = [];

    // Expedições ativas
    parts.push('<div class="ts-sv-row"><span class="ts-sv-title">Expedições Ativas</span><span class="ts-sv-meta">' + state.expeditions.length + ' / ' + maxSlots + ' slots</span></div>');

    if (!state.expeditions.length) {
      parts.push('<div class="ts-sv-box"><div class="ts-sv-empty">Nenhuma expedição em campo. Escolha um local abaixo para saquear espólios!</div></div>');
    } else {
      state.expeditions.forEach((exp) => {
        const site = SITE_BY_ID[exp.siteId];
        if (!site) return;
        const total = Math.max(1000, exp.endsAt - exp.startedAt);
        const rem = Math.max(0, exp.endsAt - now);
        const pct = Math.min(100, Math.round(((total - rem) / total) * 100));
        const done = rem <= 0;

        parts.push(
          '<div class="ts-sv-box" data-exp-uid="' + exp.uid + '">' +
            '<div class="ts-sv-row">' +
              '<span class="ts-sv-title">' + esc(site.icon + ' ' + site.name) + '</span>' +
              '<span class="ts-sv-meta" data-timer-exp="' + exp.uid + '">' + (done ? 'Pronta!' : formatDuration(rem)) + '</span>' +
            '</div>' +
            '<div class="ts-sv-track"><div class="ts-sv-fill ' + (done ? 'done' : '') + '" data-bar-exp="' + exp.uid + '" style="width:' + pct + '%;"></div></div>' +
            (done
              ? '<button type="button" class="ts-sv-btn green full" data-collect-exp="' + exp.uid + '">Coletar Espólios</button>'
              : '<div class="ts-sv-muted">Batedores vasculhando o terreno...</div>') +
          '</div>'
        );
      });
    }

    // Locais disponíveis
    const yardInfo = state.yard.length + ' / ' + getYardCapacity();
    parts.push('<div class="ts-sv-row" style="margin-top:4px;"><span class="ts-sv-title">Locais de Saque</span><span class="ts-sv-muted">Pátio: ' + yardInfo + '</span></div>');

    const slotFull = state.expeditions.length >= maxSlots;
    EXPEDITION_SITES.forEach((site) => {
      const odds = getEffectiveOdds(site);
      const durMs = getSiteDurationMs(site);
      parts.push(
        '<div class="ts-sv-box">' +
          '<div class="ts-sv-row">' +
            '<span class="ts-sv-title">' + esc(site.icon + ' ' + site.name) + '</span>' +
            '<span class="ts-sv-meta">⏱ ' + formatDuration(durMs) + '</span>' +
          '</div>' +
          '<div class="ts-sv-muted">' + esc(site.desc) + '</div>' +
          '<div class="ts-sv-wrap">' +
            '<span class="ts-sv-pill" style="color:#f8e5a8;background:#1c273d;border-color:rgba(217,178,74,0.35);">' + site.minItems + '–' + site.maxItems + ' espólios</span>' +
            '<span class="ts-sv-pill" style="color:#cbd5e1;border-color:#64748b;">Comum ' + odds.comum + '%</span>' +
            '<span class="ts-sv-pill" style="color:#93c5fd;border-color:#3b82f6;">Raro ' + odds.raro + '%</span>' +
            '<span class="ts-sv-pill" style="color:#e9d5ff;border-color:#a855f7;">Épico ' + odds.epico + '%</span>' +
          '</div>' +
          '<button type="button" class="ts-sv-btn full" data-start-exp="' + esc(site.id) + '"' + (slotFull ? ' disabled' : '') + '>' +
            (slotFull ? 'Sem slots disponíveis' : 'Enviar Expedição') +
          '</button>' +
        '</div>'
      );
    });

    return parts.join('');
  }

  function renderPatioTab() {
    const cap = getYardCapacity();
    const restoreFull = state.restoring.length >= getMaxRestoreSlots();
    const parts = [];

    parts.push(
      '<div class="ts-sv-row">' +
        '<span class="ts-sv-title">Pátio de Espólios</span>' +
        '<span class="ts-sv-meta">' + state.yard.length + ' / ' + cap + ' itens</span>' +
      '</div>' +
      '<div class="ts-sv-wrap">' +
        ['todos', 'comum', 'raro', 'epico'].map((f) => {
          const lbl = f === 'todos' ? 'Todos' : RARITY_META[f].label;
          return '<button type="button" class="ts-sv-chip ' + (rarityFilter === f ? 'active' : '') + '" data-filter="' + f + '">' + lbl + '</button>';
        }).join('') +
      '</div>'
    );

    const list = state.yard.filter((entry) => {
      if (rarityFilter === 'todos') return true;
      const meta = ITEM_BY_ID[entry.itemId];
      return meta && meta.rarity === rarityFilter;
    });

    if (!list.length) {
      parts.push('<div class="ts-sv-box"><div class="ts-sv-empty">' +
        (state.yard.length ? 'Nenhum espólio desse filtro.' : 'Seu pátio está vazio. Envie uma expedição na aba Saque!') +
      '</div></div>');
      return parts.join('');
    }

    list.forEach((entry) => {
      const meta = ITEM_BY_ID[entry.itemId];
      if (!meta) return;
      const gain = getDismantleYield(meta);
      const durMs = getRestoreDurationMs(meta);
      const confirmDismantle = meta.rarity === 'epico' && confirmEpicUid === entry.uid;

      const bonusTxt = [
        meta.atkPct > 0 ? '+' + meta.atkPct + '% ATK' : '',
        meta.prodPct > 0 ? '+' + meta.prodPct + '% Prod.' : ''
      ].filter(Boolean).join(' · ');

      parts.push(
        '<div class="ts-sv-box" style="border-color:' + RARITY_META[meta.rarity].border + ';">' +
          '<div class="ts-sv-row">' +
            '<span class="ts-sv-title">' + esc(meta.icon + ' ' + meta.name) + '</span>' +
            rarityPillHtml(meta.rarity) +
          '</div>' +
          '<div class="ts-sv-muted">Desmonte: <strong style="color:#86efac;">' + esc(formatResList(gain)) + '</strong></div>' +
          '<div class="ts-sv-muted">Restauração (' + formatDuration(durMs) + '): <strong style="color:#fde68a;">' + esc(meta.restoredName) + '</strong> (' + esc(meta.slot + ' · ' + bonusTxt) + ')</div>' +
          '<div class="ts-sv-row" style="margin-top:2px;">' +
            '<button type="button" class="ts-sv-btn ' + (confirmDismantle ? 'danger' : 'alt') + '" style="flex:1;" data-dismantle="' + entry.uid + '">' +
              (confirmDismantle ? 'Confirmar Desmonte' : 'Desmontar') +
            '</button>' +
            '<button type="button" class="ts-sv-btn" style="flex:1;" data-restore="' + entry.uid + '"' + (restoreFull ? ' disabled' : '') + '>' +
              (restoreFull ? 'Oficina Cheia' : 'Restaurar') +
            '</button>' +
          '</div>' +
        '</div>'
      );
    });

    return parts.join('');
  }

  function renderOficinasTab(now) {
    const parts = [];
    const dLv = state.workshops.dismantleLv;
    const rLv = state.workshops.restoreLv;
    const dMax = dLv >= MAX_WORKSHOP_LV;
    const rMax = rLv >= MAX_WORKSHOP_LV;
    const dCost = getWorkshopUpgradeCost('dismantle');
    const rCost = getWorkshopUpgradeCost('restore');

    // Fila de restauração
    parts.push('<div class="ts-sv-row"><span class="ts-sv-title">Restaurações em Andamento</span><span class="ts-sv-meta">' + state.restoring.length + ' / ' + getMaxRestoreSlots() + ' slots</span></div>');

    if (!state.restoring.length) {
      parts.push('<div class="ts-sv-box"><div class="ts-sv-empty">Nenhum item na bancada. Escolha um espólio na aba Pátio para restaurar.</div></div>');
    } else {
      state.restoring.forEach((job) => {
        const meta = ITEM_BY_ID[job.itemId];
        if (!meta) return;
        const total = Math.max(1000, job.endsAt - job.startedAt);
        const rem = Math.max(0, job.endsAt - now);
        const pct = Math.min(100, Math.round(((total - rem) / total) * 100));
        const done = rem <= 0;

        parts.push(
          '<div class="ts-sv-box" data-rest-uid="' + job.uid + '">' +
            '<div class="ts-sv-row">' +
              '<span class="ts-sv-title">' + esc(meta.icon + ' ' + meta.name + ' → ' + meta.restoredName) + '</span>' +
              '<span class="ts-sv-meta" data-timer-rest="' + job.uid + '">' + (done ? 'Pronta!' : formatDuration(rem)) + '</span>' +
            '</div>' +
            '<div class="ts-sv-track"><div class="ts-sv-fill ' + (done ? 'done' : '') + '" data-bar-rest="' + job.uid + '" style="width:' + pct + '%;"></div></div>' +
            (done
              ? '<button type="button" class="ts-sv-btn green full" data-collect-rest="' + job.uid + '">Coletar Peça Restaurada</button>'
              : '<div class="ts-sv-muted">Ferreiros reparando a relíquia...</div>') +
          '</div>'
        );
      });
    }

    // Forja de Desmonte
    parts.push(
      '<div class="ts-sv-box" style="margin-top:4px;">' +
        '<div class="ts-sv-row"><span class="ts-sv-title">🔨 Forja de Desmonte</span><span class="ts-sv-meta">Nv. ' + dLv + ' / ' + MAX_WORKSHOP_LV + '</span></div>' +
        '<div class="ts-sv-muted">Rendimento de desmonte: <strong style="color:#86efac;">+' + Math.round((getDismantleYieldMult() - 1) * 100) + '%</strong> · Tempo de expedição: <strong style="color:#fde68a;">-' + Math.round((1 - getExpeditionSpeedMult()) * 100) + '%</strong> · Slots de expedição: <strong>' + getMaxExpeditionSlots() + '</strong> (próximos em Nv. 3/6/9)</div>' +
        (dMax
          ? '<div class="ts-sv-meta">Nível máximo atingido!</div>'
          : '<div class="ts-sv-muted">Custo Nv. ' + (dLv + 1) + ': ' + esc(formatResList(dCost)) + '</div>' +
            '<button type="button" class="ts-sv-btn full" data-upgrade-ws="dismantle"' + (canAfford(dCost) ? '' : ' disabled') + '>Evoluir Forja de Desmonte</button>') +
      '</div>'
    );

    // Oficina de Restauração
    parts.push(
      '<div class="ts-sv-box">' +
        '<div class="ts-sv-row"><span class="ts-sv-title">🏛️ Oficina de Restauração</span><span class="ts-sv-meta">Nv. ' + rLv + ' / ' + MAX_WORKSHOP_LV + '</span></div>' +
        '<div class="ts-sv-muted">Tempo de restauração: <strong style="color:#fde68a;">-' + Math.round((1 - getRestoreSpeedMult()) * 100) + '%</strong> · Bônus raridade: <strong style="color:#e9d5ff;">+' + getRareBonusPct() + '%</strong> · Slots de bancada: <strong>' + getMaxRestoreSlots() + '</strong> (Nv. 2/5/8) · Pátio: <strong>' + getYardCapacity() + '</strong></div>' +
        (rMax
          ? '<div class="ts-sv-meta">Nível máximo atingido!</div>'
          : '<div class="ts-sv-muted">Custo Nv. ' + (rLv + 1) + ': ' + esc(formatResList(rCost)) + '</div>' +
            '<button type="button" class="ts-sv-btn full" data-upgrade-ws="restore"' + (canAfford(rCost) ? '' : ' disabled') + '>Evoluir Oficina de Restauração</button>') +
      '</div>'
    );

    return parts.join('');
  }

  function renderPecasTab() {
    const bonuses = getPassiveBonuses();
    const parts = [
      '<div class="ts-sv-stat-grid">' +
        '<div class="ts-sv-stat"><strong>+' + bonuses.atkPct + '%</strong><span>Bônus Passivo Ataque</span></div>' +
        '<div class="ts-sv-stat"><strong>+' + bonuses.prodPct + '%</strong><span>Bônus Passivo Produção</span></div>' +
      '</div>' +
      '<div class="ts-sv-muted" style="text-align:center;">Peças restauradas ficam guardadas aqui para equipar nos heróis na <strong>Fase 2</strong>.</div>'
    ];

    if (!state.equipment.length) {
      parts.push('<div class="ts-sv-box"><div class="ts-sv-empty">Nenhuma peça restaurada ainda. Use a Oficina de Restauração!</div></div>');
      return parts.join('');
    }

    state.equipment.forEach((eq) => {
      const rm = RARITY_META[eq.rarity] || RARITY_META.comum;
      const bonusTxt = [
        eq.atkPct > 0 ? '+' + eq.atkPct + '% ATK' : '',
        eq.prodPct > 0 ? '+' + eq.prodPct + '% Prod.' : ''
      ].filter(Boolean).join(' · ');
      parts.push(
        '<div class="ts-sv-box" style="border-color:' + rm.border + ';">' +
          '<div class="ts-sv-row">' +
            '<span class="ts-sv-title">' + esc(eq.icon + ' ' + eq.name) + '</span>' +
            rarityPillHtml(eq.rarity) +
          '</div>' +
          '<div class="ts-sv-row">' +
            '<span class="ts-sv-muted">Slot: ' + esc(eq.slot) + ' · ' + esc(bonusTxt) + '</span>' +
            '<span class="ts-sv-pill" style="color:#86efac;background:rgba(22,163,74,0.16);border-color:#22c55e;">Fase 2</span>' +
          '</div>' +
        '</div>'
      );
    });

    parts.push(
      '<div class="ts-sv-box" style="opacity:0.86;">' +
        '<div class="ts-sv-muted" style="text-align:center;">Expedições concluídas: <strong>' + state.stats.expeditionsDone + '</strong> · Desmontes: <strong>' + state.stats.dismantled + '</strong> · Restaurações: <strong>' + state.stats.restored + '</strong></div>' +
      '</div>'
    );

    return parts.join('');
  }

  function render() {
    if (!card || !overlay || overlay.style.display !== 'flex') return;
    const now = Date.now();
    const bal = getBalances();
    const pending = hasPendingResources();
    const readyCount = countReadyActions();

    const balHtml = RES_KEYS.map((k) => '<span>' + RES_META[k].icon + ' ' + formatNum(bal[k]) + '</span>').join('');
    const pendingSummary = RES_KEYS
      .filter((k) => (Number(state.pending[k]) || 0) !== 0)
      .map((k) => {
        const v = Number(state.pending[k]) || 0;
        return RES_META[k].icon + (v > 0 ? '+' : '') + formatNum(v);
      }).join(' ');

    const tabs = [
      { id: 'saque', label: 'Saque' },
      { id: 'patio', label: 'Pátio (' + state.yard.length + ')' },
      { id: 'oficinas', label: 'Oficinas' },
      { id: 'pecas', label: 'Peças (' + state.equipment.length + ')' },
      { id: 'acel', label: '⚡ Acel.' }
    ];

    let bodyHtml = '';
    if (activeTab === 'saque') bodyHtml = renderSaqueTab(now);
    else if (activeTab === 'patio') bodyHtml = renderPatioTab();
    else if (activeTab === 'oficinas') bodyHtml = renderOficinasTab(now);
    else if (activeTab === 'acel') {
      bodyHtml = (window.TDS_SPEEDUPS && typeof window.TDS_SPEEDUPS.renderBackpackHtml === 'function')
        ? window.TDS_SPEEDUPS.renderBackpackHtml(window.__TDS_SV_ACEL_CAT || 'all')
        : '<div class="ts-sv-empty">Módulo de aceleradores carregando...</div>';
    } else bodyHtml = renderPecasTab();

    card.innerHTML =
      '<div class="ts-sv-head">' +
        '<h3>⚒️ Espólios & Oficinas' + (readyCount > 0 ? ' · ' + readyCount + ' pronto(s)' : '') + '</h3>' +
        '<button type="button" class="ts-sv-close" id="ts-sv-close" aria-label="Fechar">✕</button>' +
      '</div>' +
      '<div class="ts-sv-top">' +
        '<div class="ts-sv-bal">' + balHtml + '</div>' +
        (pending
          ? '<div class="ts-sv-sync"><span>Saldo pendente: <strong>' + esc(pendingSummary) + '</strong></span><button type="button" class="ts-sv-btn green sm" id="ts-sv-sync-btn">Aplicar ao Reino</button></div>'
          : '') +
        '<div class="ts-sv-tabs">' +
          tabs.map((t) => '<button type="button" class="ts-sv-tab ' + (activeTab === t.id ? 'active' : '') + '" data-sv-tab="' + t.id + '">' + esc(t.label) + '</button>').join('') +
        '</div>' +
      '</div>' +
      '<div class="ts-sv-body" id="ts-sv-body">' + bodyHtml + '</div>';

    const closeBtn = card.querySelector('#ts-sv-close');
    if (closeBtn) closeBtn.addEventListener('click', closePanel);

    const syncBtn = card.querySelector('#ts-sv-sync-btn');
    if (syncBtn) syncBtn.addEventListener('click', applyPendingToKingdom);

    card.querySelectorAll('[data-sv-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTab = btn.getAttribute('data-sv-tab');
        confirmEpicUid = null;
        render();
      });
    });

    if (activeTab === 'acel' && window.TDS_SPEEDUPS && typeof window.TDS_SPEEDUPS.bindBackpackEvents === 'function') {
      window.TDS_SPEEDUPS.bindBackpackEvents(card.querySelector('#ts-sv-body'), (nextCat) => {
        window.__TDS_SV_ACEL_CAT = nextCat;
        render();
      });
    }

    card.querySelectorAll('[data-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        rarityFilter = btn.getAttribute('data-filter');
        render();
      });
    });

    card.querySelectorAll('[data-start-exp]').forEach((btn) => {
      btn.addEventListener('click', () => startExpedition(btn.getAttribute('data-start-exp')));
    });

    card.querySelectorAll('[data-collect-exp]').forEach((btn) => {
      btn.addEventListener('click', () => collectExpedition(Number(btn.getAttribute('data-collect-exp'))));
    });

    card.querySelectorAll('[data-dismantle]').forEach((btn) => {
      btn.addEventListener('click', () => dismantleItem(Number(btn.getAttribute('data-dismantle'))));
    });

    card.querySelectorAll('[data-restore]').forEach((btn) => {
      btn.addEventListener('click', () => startRestore(Number(btn.getAttribute('data-restore'))));
    });

    card.querySelectorAll('[data-collect-rest]').forEach((btn) => {
      btn.addEventListener('click', () => collectRestored(Number(btn.getAttribute('data-collect-rest'))));
    });

    card.querySelectorAll('[data-upgrade-ws]').forEach((btn) => {
      btn.addEventListener('click', () => upgradeWorkshop(btn.getAttribute('data-upgrade-ws')));
    });
  }

  function updateTimersInPlace() {
    refreshBadge();
    if (!overlay || overlay.style.display !== 'flex' || !card) return;
    const now = Date.now();
    let becameReady = false;

    state.expeditions.forEach((exp) => {
      const rem = Math.max(0, exp.endsAt - now);
      const total = Math.max(1000, exp.endsAt - exp.startedAt);
      const pct = Math.min(100, Math.round(((total - rem) / total) * 100));
      const tEl = card.querySelector('[data-timer-exp="' + exp.uid + '"]');
      const bEl = card.querySelector('[data-bar-exp="' + exp.uid + '"]');
      if (tEl) {
        if (rem <= 0 && !card.querySelector('[data-collect-exp="' + exp.uid + '"]')) becameReady = true;
        else if (rem > 0) tEl.textContent = formatDuration(rem);
      }
      if (bEl) bEl.style.width = pct + '%';
    });

    state.restoring.forEach((job) => {
      const rem = Math.max(0, job.endsAt - now);
      const total = Math.max(1000, job.endsAt - job.startedAt);
      const pct = Math.min(100, Math.round(((total - rem) / total) * 100));
      const tEl = card.querySelector('[data-timer-rest="' + job.uid + '"]');
      const bEl = card.querySelector('[data-bar-rest="' + job.uid + '"]');
      if (tEl) {
        if (rem <= 0 && !card.querySelector('[data-collect-rest="' + job.uid + '"]')) becameReady = true;
        else if (rem > 0) tEl.textContent = formatDuration(rem);
      }
      if (bEl) bEl.style.width = pct + '%';
    });

    if (becameReady) render();
  }

  function openPanel() {
    if (!overlay) return;
    overlay.style.display = 'flex';
    render();
  }

  function closePanel() {
    if (!overlay) return;
    confirmEpicUid = null;
    overlay.style.display = 'none';
  }

  function mount() {
    injectStyles();

    openBtn = document.createElement('button');
    openBtn.id = 'ts-sv-btn';
    openBtn.type = 'button';
    openBtn.setAttribute('aria-label', 'Abrir Espólios e Oficinas');
    openBtn.innerHTML = '<span>⚒️ Espólios</span><span id="ts-sv-badge"></span>';
    badgeEl = openBtn.querySelector('#ts-sv-badge');
    openBtn.addEventListener('click', openPanel);

    overlay = document.createElement('div');
    overlay.id = 'ts-sv-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Espólios e Oficinas');

    card = document.createElement('div');
    card.className = 'ts-sv-card';
    overlay.appendChild(card);
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closePanel();
    });
    document.body.appendChild(overlay);

    mountButtonIntoDock();
    setTimeout(mountButtonIntoDock, 250);
    setTimeout(mountButtonIntoDock, 700);
    refreshBadge();

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && overlay && overlay.style.display === 'flex') closePanel();
    });

    if (tickTimer) clearInterval(tickTimer);
    tickTimer = setInterval(updateTimersInPlace, 1000);

    // API somente-leitura / gancho seguro para Fase 2
    window.TDSSalvage = {
      open: openPanel,
      close: closePanel,
      getState: () => JSON.parse(JSON.stringify(state)),
      getPassiveBonuses
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
