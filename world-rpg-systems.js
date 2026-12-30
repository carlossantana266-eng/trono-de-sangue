/* Trono de Sangue — Sistemas RPG do Mundo v1 (world-rpg-systems.js)
 * Módulo 100% isolado (chave própria localStorage: trono_world_rpg_v1).
 * Integra sem editar cronicas-pack.js, liveops-events.js, realtime-alliance.js, game.js ou assets/world/:
 * 1) Afinidade de Heróis por tipo de alvo + Combo de Esquadrão + XP/Nível dos heróis.
 * 2) Emboscada dinâmica: Caravana Dourada na estrada principal + Baús Misteriosos (Eventos).
 * 3) Chefes Persistentes (Dragão Nv.6 e Horda Nv.5) com barra de vida, fases 75/50/25/0%
 *    e Rally/Reforço local da Aliança com ranking de dano (Aliança > Rallies).
 * 4) Diário Visual de Marchas nas Crônicas (7ª aba "Diário") com botão "Repetir marcha".
 */
(function () {
  'use strict';

  if (window.TDS_WORLD_RPG && window.TDS_WORLD_RPG.__v1) return;

  const RPG_KEY = 'trono_world_rpg_v1';
  const STYLE_ID = 'ts-rpg-styles';
  const JOURNAL_LIMIT = 40;
  const CHEST_MAX = 99;
  const CARAVAN_TRAVEL_MS = 95000;
  const CARAVAN_MIN_CD_MS = 120000;
  const CARAVAN_MAX_CD_MS = 180000;
  const CARAVAN_FIRST_DELAY_MS = 9000;
  const RALLY_PREP_MS = 30000;
  const BOSS_RESPAWN_MS = 90000;

  const HERO_META = {
    alaric: { id: 'alaric', name: 'Sir Alaric', short: 'Alaric', icon: '🛡️', color: '#60a5fa', role: 'Guardião' },
    lyra:   { id: 'lyra',   name: 'Lyra',       short: 'Lyra',   icon: '🏹', color: '#4ade80', role: 'Caçadora' },
    kael:   { id: 'kael',   name: 'Kael',       short: 'Kael',   icon: '🐎', color: '#facc15', role: 'Cavaleiro' },
    bram:   { id: 'bram',   name: 'Bram',       short: 'Bram',   icon: '🎒', color: '#fb923c', role: 'Intendente' }
  };

  // Afinidades temáticas por categoria de alvo
  const AFFINITIES = {
    gather: {
      label: 'Coleta',
      alaric: { atkMult: 0,    speedMult: 0,    loadMult: 0.04, lootMult: 0,    note: 'Escolta (+4% carga)' },
      lyra:   { atkMult: 0,    speedMult: 0,    loadMult: 0.06, lootMult: 0,    note: 'Batedora (+6% carga)' },
      kael:   { atkMult: 0,    speedMult: 0.12, loadMult: 0,    lootMult: 0,    note: 'Veloz (+12% vel.)' },
      bram:   { atkMult: 0,    speedMult: 0.08, loadMult: 0.18, lootMult: 0.08, note: 'Mestre Coletor (+18% carga, +8% vel.)' }
    },
    raider: {
      label: 'Saqueadores/Rivais',
      alaric: { atkMult: 0.14, speedMult: 0,    loadMult: 0,    lootMult: 0.08, note: 'Quebra-Cerco (+14% atq, +8% saque)' },
      lyra:   { atkMult: 0.08, speedMult: 0,    loadMult: 0,    lootMult: 0.04, note: 'Flanco (+8% atq)' },
      kael:   { atkMult: 0.10, speedMult: 0.10, loadMult: 0,    lootMult: 0,    note: 'Carga (+10% atq, +10% vel.)' },
      bram:   { atkMult: 0,    speedMult: 0,    loadMult: 0.10, lootMult: 0.14, note: 'Saqueador (+14% saque)' }
    },
    beast: {
      label: 'Fera Selvagem',
      alaric: { atkMult: 0.10, speedMult: 0,    loadMult: 0,    lootMult: 0,    note: 'Escudo Firme (+10% atq)' },
      lyra:   { atkMult: 0.16, speedMult: 0,    loadMult: 0,    lootMult: 0.10, note: 'Caçadora Nato (+16% atq, +10% saque)' },
      kael:   { atkMult: 0.08, speedMult: 0.08, loadMult: 0,    lootMult: 0,    note: 'Perseguição (+8% atq, +8% vel.)' },
      bram:   { atkMult: 0,    speedMult: 0,    loadMult: 0.08, lootMult: 0.12, note: 'Coureiro (+12% saque)' }
    },
    boss: {
      label: 'Chefe Persistente',
      alaric: { atkMult: 0.15, speedMult: 0,    loadMult: 0,    lootMult: 0.10, note: 'Baluarte (+15% atq, +10% saque)' },
      lyra:   { atkMult: 0.15, speedMult: 0,    loadMult: 0,    lootMult: 0.10, note: 'Mira Mortal (+15% atq, +10% saque)' },
      kael:   { atkMult: 0.10, speedMult: 0.10, loadMult: 0,    lootMult: 0,    note: 'Investida (+10% atq, +10% vel.)' },
      bram:   { atkMult: 0,    speedMult: 0,    loadMult: 0.10, lootMult: 0.16, note: 'Tesoureiro (+16% saque)' }
    },
    caravan: {
      label: 'Caravana Dourada',
      alaric: { atkMult: 0.10, speedMult: 0,    loadMult: 0,    lootMult: 0.08, note: 'Bloqueio (+10% atq, +8% ouro)' },
      lyra:   { atkMult: 0.10, speedMult: 0,    loadMult: 0,    lootMult: 0.06, note: 'Emboscada (+10% atq)' },
      kael:   { atkMult: 0.12, speedMult: 0.18, loadMult: 0,    lootMult: 0.06, note: 'Interceptador (+18% vel., +12% atq)' },
      bram:   { atkMult: 0,    speedMult: 0,    loadMult: 0.15, lootMult: 0.22, note: 'Pilhar Ouro (+22% saque)' }
    },
    aid: {
      label: 'Reforço Aliado',
      alaric: { atkMult: 0.05, speedMult: 0,    loadMult: 0,    lootMult: 0.06, note: 'Guarda Aliada (+6% ouro)' },
      lyra:   { atkMult: 0.05, speedMult: 0,    loadMult: 0,    lootMult: 0.04, note: 'Patrulha (+4% ouro)' },
      kael:   { atkMult: 0,    speedMult: 0.15, loadMult: 0,    lootMult: 0.05, note: 'Correio (+15% vel.)' },
      bram:   { atkMult: 0,    speedMult: 0,    loadMult: 0.10, lootMult: 0.15, note: 'Suprimento (+15% ouro)' }
    }
  };

  // Combos de dupla ("Combo de Esquadrão")
  const DUO_COMBOS = {
    'alaric+lyra': { name: 'Muralha & Arco',      atkMult: 0.08, speedMult: 0,    loadMult: 0,    lootMult: 0.06, bestFor: ['boss', 'raider', 'beast'] },
    'alaric+kael': { name: 'Vanguarda de Ferro',  atkMult: 0.10, speedMult: 0.06, loadMult: 0,    lootMult: 0,    bestFor: ['raider', 'boss', 'caravan'] },
    'kael+lyra':   { name: 'Caçada Relâmpago',    atkMult: 0.08, speedMult: 0.10, loadMult: 0,    lootMult: 0,    bestFor: ['beast', 'caravan', 'boss'] },
    'bram+kael':   { name: 'Rota Dourada',        atkMult: 0,    speedMult: 0.12, loadMult: 0.12, lootMult: 0.12, bestFor: ['gather', 'caravan', 'aid'] },
    'alaric+bram': { name: 'Comboio Protegido',   atkMult: 0.04, speedMult: 0,    loadMult: 0.12, lootMult: 0.08, bestFor: ['gather', 'raider'] },
    'bram+lyra':      { name: 'Batedores do Campo',  atkMult: 0.06, speedMult: 0.04, loadMult: 0.10, lootMult: 0.06, bestFor: ['gather', 'beast'] },
    'cedric+helena':  { name: 'Ordem Dourada',       atkMult: 0.12, speedMult: 0.06, loadMult: 0,    lootMult: 0.10, bestFor: ['raider', 'boss', 'caravan'] },
    'isolde+valerius':{ name: 'Cerco Imperial',      atkMult: 0.16, speedMult: 0,    loadMult: 0,    lootMult: 0.10, bestFor: ['boss', 'raider'] },
    'nyx+valerius':   { name: 'Eclipse Soberano',    atkMult: 0.12, speedMult: 0.14, loadMult: 0,    lootMult: 0.08, bestFor: ['boss', 'caravan', 'beast'] },
    'bram+thrain':    { name: 'Caravana da Forja',   atkMult: 0,    speedMult: 0.08, loadMult: 0.18, lootMult: 0.14, bestFor: ['gather', 'caravan'] }
  };

  function getHeroMeta(id) {
    if (!id) return null;
    if (HERO_META[id]) return HERO_META[id];
    try {
      if (window.TDS_HEROES && typeof window.TDS_HEROES.getHeroById === 'function') {
        const h = window.TDS_HEROES.getHeroById(id);
        if (h) return { id: h.id, name: h.name, short: h.short, icon: h.icon, color: h.color, borderColor: h.borderColor, tier: h.tier, role: h.role };
      }
    } catch (_) {}
    return null;
  }

  // Rota exata pela estrada amarela e ponte de pedra (882,898) de 1798563308190.jpg
  const CARAVAN_ROUTE = [
    { x: 278,  y: 472 },  // Estrada próxima a [LUA] Lady Lyra
    { x: 336,  y: 536 },
    { x: 312,  y: 632 },
    { x: 408,  y: 676 },
    { x: 516,  y: 728 },
    { x: 588,  y: 822 },
    { x: 684,  y: 848 },
    { x: 786,  y: 882 },
    { x: 882,  y: 898 },  // Ponte de pedra principal
    { x: 966,  y: 948 },
    { x: 1032, y: 988 },
    { x: 1066, y: 1042 }  // Estrada arenosa próxima a [SANG] General Vex
  ];

  const CARAVAN_POLY = (() => {
    const cum = [0];
    let total = 0;
    for (let i = 1; i < CARAVAN_ROUTE.length; i++) {
      total += Math.hypot(CARAVAN_ROUTE[i].x - CARAVAN_ROUTE[i - 1].x, CARAVAN_ROUTE[i].y - CARAVAN_ROUTE[i - 1].y);
      cum.push(total);
    }
    return { pts: CARAVAN_ROUTE, cum, total: Math.max(1, total) };
  })();

  // Chefes Persistentes
  const BOSS_DEFS = {
    mob_dragon: {
      id: 'mob_dragon',
      name: 'Dragão Nv.6',
      short: 'Dragão',
      icon: '🐉',
      maxHp: 3200,
      basePower: 980,
      milestones: [75, 50, 25],
      milestoneGold: 120,
      milestoneRes: 'stone',
      milestoneAmt: 70,
      killGold: 520,
      killRes: 'stone',
      killAmt: 260,
      killChests: 1
    },
    raider_horde: {
      id: 'raider_horde',
      name: 'Horda Nv.5',
      short: 'Horda',
      icon: '🏴',
      maxHp: 2200,
      basePower: 720,
      milestones: [75, 50, 25],
      milestoneGold: 90,
      milestoneRes: 'iron',
      milestoneAmt: 60,
      killGold: 380,
      killRes: 'iron',
      killAmt: 220,
      killChests: 1
    }
  };

  // Aliados simulados coerentes (estrutura pronta para sync futuro com Supabase)
  const SIM_ALLIES = [
    { id: 'sim_kael',   name: '[SOL] Lorde Kael', icon: '🛡️', baseDmg: 260, variance: 90 },
    { id: 'sim_lyra',   name: '[LUA] Lady Lyra',  icon: '🏹', baseDmg: 230, variance: 80 },
    { id: 'sim_marcus', name: 'Sir Marcus',       icon: '🐎', baseDmg: 190, variance: 70 },
    { id: 'sim_elena',  name: 'Dama Elena',       icon: '✨', baseDmg: 170, variance: 65 }
  ];

  const LEVEL_XP = [0, 0, 80, 200, 360, 580, 860, 1220, 1660, 2200, 2850];
  const RES_LABELS = {
    food:  { name: 'Comida',  icon: '🌾', color: '#facc15' },
    wood:  { name: 'Madeira', icon: '🪵', color: '#d97706' },
    stone: { name: 'Pedra',   icon: '🪨', color: '#cbd5e1' },
    iron:  { name: 'Ferro',   icon: '⛓️', color: '#94a3b8' },
    gold:  { name: 'Ouro',    icon: '🪙', color: '#fde047' }
  };

  let state = null;
  let seq = 1;
  let journalTabActive = false;
  let uiTickTimer = null;
  let observersInstalled = false;
  let obsEvents = null;
  let obsAlliance = null;
  let obsCronicas = null;

  function clamp(v, mn, mx) { return Math.max(mn, Math.min(mx, v)); }
  function safeInt(v, fb, mn, mx) {
    const n = Math.floor(Number(v));
    if (!Number.isFinite(n)) return fb;
    let out = n;
    if (mn !== undefined) out = Math.max(mn, out);
    if (mx !== undefined) out = Math.min(mx, out);
    return out;
  }
  function formatNum(n) {
    const x = Math.round(Number(n) || 0);
    return x.toLocaleString('pt-BR');
  }
  function formatClock(sec) {
    const s = Math.max(0, Math.ceil(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
  }
  function formatTimeHM(ts) {
    const d = new Date(Number(ts) || Date.now());
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function pctTxt(v) {
    return '+' + Math.round((Number(v) || 0) * 100) + '%';
  }

  function makeDefaultBoss(id) {
    const def = BOSS_DEFS[id];
    return {
      hp: def.maxHp,
      maxHp: def.maxHp,
      claimedMilestones: [],
      kills: 0,
      respawnUntil: 0,
      rally: null,
      damageRanking: []
    };
  }

  function defaultState(now) {
    const t = Number(now) || Date.now();
    return {
      version: 1,
      heroXp: { alaric: 0, lyra: 0, kael: 0, bram: 0 },
      chests: 0,
      caravansCaught: 0,
      caravan: null,
      nextCaravanAt: t + CARAVAN_FIRST_DELAY_MS,
      bosses: {
        mob_dragon: makeDefaultBoss('mob_dragon'),
        raider_horde: makeDefaultBoss('raider_horde')
      },
      journal: []
    };
  }

  function loadState() {
    const now = Date.now();
    const def = defaultState(now);
    try {
      const raw = localStorage.getItem(RPG_KEY);
      if (!raw) { state = def; saveState(); return state; }
      const p = JSON.parse(raw);
      if (!p || typeof p !== 'object') { state = def; return state; }
      def.chests = safeInt(p.chests, 0, 0, CHEST_MAX);
      def.caravansCaught = safeInt(p.caravansCaught, 0, 0, 99999);
      def.nextCaravanAt = safeInt(p.nextCaravanAt, now + CARAVAN_FIRST_DELAY_MS, 0);
      if (p.heroXp && typeof p.heroXp === 'object') {
        Object.keys(p.heroXp).forEach((k) => {
          if (typeof k === 'string' && /^[a-z0-9_]{2,24}$/i.test(k)) {
            def.heroXp[k] = safeInt(p.heroXp[k], 0, 0, 999999);
          }
        });
      }
      if (p.caravan && typeof p.caravan === 'object' && !p.caravan.done) {
        const startsAt = safeInt(p.caravan.startsAt, now, 0);
        const endsAt = safeInt(p.caravan.endsAt, startsAt + CARAVAN_TRAVEL_MS, startsAt + 5000);
        def.caravan = {
          id: String(p.caravan.id || ('cav_' + startsAt)),
          startsAt,
          endsAt,
          reverse: !!p.caravan.reverse,
          gold: safeInt(p.caravan.gold, 340, 80, 5000),
          power: safeInt(p.caravan.power, 340, 100, 5000),
          chestChance: Number.isFinite(Number(p.caravan.chestChance)) ? clamp(Number(p.caravan.chestChance), 0, 1) : 0.75,
          energyCost: safeInt(p.caravan.energyCost, 14, 5, 50),
          interceptMarchId: p.caravan.interceptMarchId ? String(p.caravan.interceptMarchId) : null,
          done: false
        };
      }
      Object.keys(BOSS_DEFS).forEach((id) => {
        const src = p.bosses && p.bosses[id];
        const b = makeDefaultBoss(id);
        if (src && typeof src === 'object') {
          b.hp = clamp(safeInt(src.hp, b.maxHp, 0), 0, b.maxHp);
          b.kills = safeInt(src.kills, 0, 0, 99999);
          b.respawnUntil = safeInt(src.respawnUntil, 0, 0);
          b.claimedMilestones = Array.isArray(src.claimedMilestones)
            ? src.claimedMilestones.map((x) => Number(x)).filter((x) => BOSS_DEFS[id].milestones.includes(x))
            : [];
          b.damageRanking = Array.isArray(src.damageRanking)
            ? src.damageRanking.slice(0, 12).map((r) => ({
                name: String(r && r.name || 'Aliado'),
                dmg: safeInt(r && r.dmg, 0, 0, 999999),
                isPlayer: !!(r && r.isPlayer),
                isSim: !!(r && r.isSim)
              })).sort((a, b2) => b2.dmg - a.dmg)
            : [];
          if (src.rally && typeof src.rally === 'object' && !src.rally.resolved) {
            b.rally = {
              id: String(src.rally.id || ('ral_' + now)),
              spotId: id,
              startedAt: safeInt(src.rally.startedAt, now, 0),
              launchAt: safeInt(src.rally.launchAt, now + RALLY_PREP_MS, now),
              allies: Array.isArray(src.rally.allies) ? src.rally.allies.slice(0, 4).map((a) => ({
                id: String(a.id || 'sim'),
                name: String(a.name || 'Aliado'),
                icon: String(a.icon || '🛡️'),
                joinAt: safeInt(a.joinAt, now, 0),
                dmg: safeInt(a.dmg, 180, 10, 50000)
              })) : [],
              playerPower: safeInt(src.rally.playerPower, 280, 20, 500000),
              playerName: String(src.rally.playerName || getPlayerName()),
              resolved: false
            };
          }
        }
        def.bosses[id] = b;
      });
      if (Array.isArray(p.journal)) {
        def.journal = p.journal.slice(0, JOURNAL_LIMIT).filter((x) => x && typeof x === 'object');
      }
      state = def;
    } catch (_) {
      state = def;
    }
    return state;
  }

  function saveState() {
    try {
      localStorage.setItem(RPG_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function getPlayerName() {
    try {
      const a = window.TDS_ALLIANCE && typeof window.TDS_ALLIANCE.getState === 'function' ? window.TDS_ALLIANCE.getState() : null;
      if (a && a.profile && a.profile.jogador) return String(a.profile.jogador).slice(0, 24);
    } catch (_) {}
    try {
      const raw = localStorage.getItem('trono_alianca_v1');
      if (raw) {
        const p = JSON.parse(raw);
        if (p && p.profile && p.profile.jogador) return String(p.profile.jogador).slice(0, 24);
      }
    } catch (_) {}
    return 'Você';
  }

  function getLiveOpsMult(tipo) {
    try {
      if (window.TDS_LIVEOPS && typeof window.TDS_LIVEOPS.getMultiplier === 'function') {
        const m = Number(window.TDS_LIVEOPS.getMultiplier(tipo));
        if (Number.isFinite(m) && m > 0) return m;
      }
    } catch (_) {}
    return 1;
  }

  function addWorldLoot(res, amount) {
    const amt = Math.max(0, Math.round(Number(amount) || 0));
    if (amt <= 0) return false;
    try {
      if (window.TDS_WORLD_EXP && typeof window.TDS_WORLD_EXP.addPendingLoot === 'function') {
        return !!window.TDS_WORLD_EXP.addPendingLoot(res, amt);
      }
    } catch (_) {}
    return false;
  }

  function notify(msg, tone) {
    try {
      if (window.TDS_WORLD_EXP && typeof window.TDS_WORLD_EXP.showToast === 'function') {
        window.TDS_WORLD_EXP.showToast(msg, tone || 'win');
        return;
      }
    } catch (_) {}
    try {
      const el = document.getElementById('ts-we-toast');
      if (el) {
        if (el.parentNode === document.body) {
          const tb = document.getElementById('ts-hud-top-bar') || document.querySelector('.hud-top');
          if (tb && typeof tb.getBoundingClientRect === 'function') {
            const r = tb.getBoundingClientRect();
            if (r && r.bottom > 20) el.style.top = Math.round(r.bottom + 6) + 'px';
          }
        } else {
          el.style.top = '';
        }
        el.textContent = String(msg || '');
        el.className = 'show' + (tone === 'err' ? ' err' : (tone === 'win' ? ' win' : ''));
        setTimeout(() => { if (el) el.className = ''; }, 3000);
      }
    } catch (_) {}
  }

  function getHeroLevelInfo(heroId) {
    if (!state) loadState();
    const xp = safeInt(state.heroXp && state.heroXp[heroId], 0, 0, 999999);
    let lv = 1;
    for (let i = 2; i < LEVEL_XP.length; i++) {
      if (xp >= LEVEL_XP[i]) lv = i;
    }
    const curFloor = LEVEL_XP[lv] || 0;
    const nextNeed = LEVEL_XP[lv + 1] || (curFloor + 700);
    const pct = lv >= LEVEL_XP.length - 1 ? 100 : clamp(((xp - curFloor) / Math.max(1, nextNeed - curFloor)) * 100, 0, 100);
    const lvBonus = Math.min(0.20, (lv - 1) * 0.02);
    return { id: heroId, xp, level: lv, nextNeed, pct: Math.round(pct), lvBonus };
  }

  function awardHeroXp(heroIds, amount) {
    if (!state) loadState();
    const xpGain = Math.max(0, Math.round(Number(amount) || 0));
    const list = Array.isArray(heroIds) ? heroIds : [];
    const seen = Object.create(null);
    const leveledUp = [];
    for (let i = 0; i < Math.min(2, list.length); i++) {
      const id = list[i];
      const hm = getHeroMeta(id);
      if (!hm || seen[id]) continue;
      seen[id] = true;
      const before = getHeroLevelInfo(id).level;
      state.heroXp[id] = safeInt(state.heroXp[id], 0, 0) + xpGain;
      const after = getHeroLevelInfo(id).level;
      if (after > before) leveledUp.push(hm.name + ' Nv.' + after);
    }
    if (xpGain > 0 && Object.keys(seen).length > 0) saveState();
    if (leveledUp.length > 0) notify('⭐ Evolução: ' + leveledUp.join(', ') + '!', 'win');
    return { xpGain, leveledUp };
  }

  // =========================================================
  // 1) AFINIDADE DE HERÓIS POR ALVO & COMBO DE ESQUADRÃO
  // =========================================================
  function classifyTarget(spot) {
    if (!spot) return 'gather';
    if (spot.kind === 'caravan' || spot.id === 'caravan_gold') return 'caravan';
    if (spot.kind === 'resource') return 'gather';
    if (spot.kind === 'bot') return spot.relation === 'ally' ? 'aid' : 'raider';
    if (spot.isBoss || BOSS_DEFS[spot.id]) return 'boss';
    if (spot.isBeast) return 'beast';
    return 'raider';
  }

  function getNewHeroAffinity(id, category) {
    const map = {
      cedric:   { gather: { speedMult: 0.06, lootMult: 0.06, note: 'Escolta Dourada (+6% vel./saq.)' }, default: { atkMult: 0.12, lootMult: 0.10, speedMult: 0.06, note: 'Cavaleiro Dourado (+12% atq, +10% saque)' } },
      helena:   { gather: { loadMult: 0.08, note: 'Guarda Solar (+8% carga)' }, default: { atkMult: 0.12, lootMult: 0.06, note: 'Escudo Solar (+12% atq)' } },
      isolde:   { boss: { atkMult: 0.22, lootMult: 0.12, note: 'Caça-Chefes (+22% atq, +12% saque)' }, default: { atkMult: 0.14, lootMult: 0.08, note: 'Arqueira Rubra (+14% atq)' } },
      thrain:   { gather: { loadMult: 0.22, lootMult: 0.14, speedMult: 0.06, note: 'Forjador Mestre (+22% carga, +14% saque)' }, default: { loadMult: 0.12, lootMult: 0.14, note: 'Saque de Forja (+14% saque)' } },
      valerius: { boss: { atkMult: 0.24, lootMult: 0.14, note: 'Soberano de Rally (+24% atq, +14% saque)' }, default: { atkMult: 0.18, lootMult: 0.10, note: 'Soberano de Guerra (+18% atq)' } },
      nyx:      { gather: { speedMult: 0.18, note: 'Passo Astral (+18% vel.)' }, default: { atkMult: 0.08, speedMult: 0.16, note: 'Oráculo Astral (+16% vel., -feridos)' } },
      aurelion: { default: { atkMult: 0.20, speedMult: 0.10, loadMult: 0.14, lootMult: 0.16, note: 'Chama Sanguínea (+20% atq, +16% saque)' } }
    };
    const e = map[id];
    if (!e) return { atkMult: 0, speedMult: 0, loadMult: 0, lootMult: 0, note: '' };
    return e[category] || e.default;
  }

  function getAffinityInfo(heroIds, spot) {
    if (!state) loadState();
    const category = classifyTarget(spot);
    const table = AFFINITIES[category] || AFFINITIES.raider;
    const clean = [];
    const seen = Object.create(null);
    const list = Array.isArray(heroIds) ? heroIds : [];
    for (let i = 0; i < Math.min(2, list.length); i++) {
      const id = list[i];
      if (getHeroMeta(id) && !seen[id]) { seen[id] = true; clean.push(id); }
    }

    let atkMult = 1;
    let speedMult = 1;
    let loadMult = 1;
    let lootMult = 1;
    const items = [];

    clean.forEach((id) => {
      const meta = getHeroMeta(id);
      const aff = table[id] || getNewHeroAffinity(id, category);
      const lvInfo = getHeroLevelInfo(id);
      atkMult += (aff.atkMult || 0) + lvInfo.lvBonus;
      speedMult += (aff.speedMult || 0);
      loadMult += (aff.loadMult || 0) + (category === 'gather' ? lvInfo.lvBonus : 0);
      lootMult += (aff.lootMult || 0);
      items.push({
        id,
        name: meta.name,
        short: meta.short,
        icon: meta.icon,
        color: meta.color,
        tier: meta.tier || 'A',
        level: lvInfo.level,
        note: aff.note
      });
    });

    let combo = null;
    if (clean.length === 2) {
      const pairKey = clean.slice().sort().join('+');
      const def = DUO_COMBOS[pairKey] || (clean.includes('aurelion')
        ? { name: 'Supremacia Real', atkMult: 0.14, speedMult: 0.08, loadMult: 0.10, lootMult: 0.12, bestFor: ['boss', 'raider', 'beast', 'caravan', 'gather', 'aid'] }
        : null);
      if (def) {
        const isBest = def.bestFor.includes(category);
        const factor = isBest ? 1 : 0.6;
        const cAtk = Math.round((def.atkMult * factor) * 100) / 100;
        const cSpd = Math.round((def.speedMult * factor) * 100) / 100;
        const cLoad = Math.round((def.loadMult * factor) * 100) / 100;
        const cLoot = Math.round((def.lootMult * factor) * 100) / 100;
        atkMult += cAtk;
        speedMult += cSpd;
        loadMult += cLoad;
        lootMult += cLoot;
        const parts = [];
        if (cAtk > 0) parts.push('Atq ' + pctTxt(cAtk));
        if (cSpd > 0) parts.push('Vel ' + pctTxt(cSpd));
        if (cLoad > 0) parts.push('Carga ' + pctTxt(cLoad));
        if (cLoot > 0) parts.push('Saque ' + pctTxt(cLoot));
        combo = {
          name: def.name,
          isBest,
          summary: parts.join(' • '),
          atkMult: cAtk,
          speedMult: cSpd,
          loadMult: cLoad,
          lootMult: cLoot
        };
      }
    }

    const totParts = [];
    if (atkMult > 1.005) totParts.push('Atq ' + pctTxt(atkMult - 1));
    if (speedMult > 1.005) totParts.push('Vel ' + pctTxt(speedMult - 1));
    if (loadMult > 1.005) totParts.push('Carga ' + pctTxt(loadMult - 1));
    if (lootMult > 1.005) totParts.push('Saque ' + pctTxt(lootMult - 1));

    return {
      category,
      categoryLabel: table.label,
      atkMult,
      speedMult,
      loadMult,
      lootMult,
      items,
      combo,
      summary: totParts.length ? totParts.join(' • ') : 'Sem bônus de afinidade'
    };
  }

  // =========================================================
  // 2) CARAVANA DOURADA & BAÚS MISTERIOSOS
  // =========================================================
  function samplePolyline(poly, frac) {
    const targetDist = clamp(frac, 0, 1) * poly.total;
    for (let i = 1; i < poly.pts.length; i++) {
      if (targetDist <= poly.cum[i] || i === poly.pts.length - 1) {
        const segLen = Math.max(1, poly.cum[i] - poly.cum[i - 1]);
        const t = clamp((targetDist - poly.cum[i - 1]) / segLen, 0, 1);
        const a = poly.pts[i - 1], b = poly.pts[i];
        const dx = b.x - a.x, dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        return { x: a.x + dx * t, y: a.y + dy * t, tx: dx / len, ty: dy / len };
      }
    }
    return { x: poly.pts[0].x, y: poly.pts[0].y, tx: 1, ty: 0 };
  }

  function spawnCaravan(force) {
    if (!state) loadState();
    const now = Date.now();
    if (state.caravan && !state.caravan.done && !force) return state.caravan;
    const rev = Math.random() < 0.35;
    const gold = Math.round(280 + Math.random() * 140);
    const power = 320 + Math.round(Math.random() * 140);
    state.caravan = {
      id: 'cav_' + now + '_' + (seq++),
      startsAt: now,
      endsAt: now + CARAVAN_TRAVEL_MS,
      reverse: rev,
      gold,
      power,
      chestChance: state.caravansCaught === 0 ? 1 : 0.75,
      energyCost: 14,
      interceptMarchId: null,
      done: false
    };
    state.nextCaravanAt = now + CARAVAN_TRAVEL_MS + CARAVAN_MIN_CD_MS;
    saveState();
    updateEventBadgeDot();
    refreshEventsCard();
    return state.caravan;
  }

  function getCaravanState(now) {
    if (!state) loadState();
    const t = Number.isFinite(now) ? now : Date.now();
    const c = state.caravan;
    if (!c || c.done) return null;
    if (t >= c.endsAt) return null;
    const rawFrac = clamp((t - c.startsAt) / Math.max(1, c.endsAt - c.startsAt), 0, 1);
    const routeFrac = c.reverse ? (1 - rawFrac) : rawFrac;
    const pt = samplePolyline(CARAVAN_POLY, routeFrac);
    const tx = c.reverse ? -pt.tx : pt.tx;
    const ty = c.reverse ? -pt.ty : pt.ty;
    return {
      id: c.id,
      x: pt.x,
      y: pt.y,
      tx,
      ty,
      dir: tx >= -0.05 ? 1 : -1,
      progress: rawFrac * 100,
      routeFrac,
      remSec: Math.max(0, (c.endsAt - t) / 1000),
      gold: c.gold,
      power: c.power,
      chestChance: c.chestChance,
      energyCost: c.energyCost,
      interceptMarchId: c.interceptMarchId,
      startsAt: c.startsAt,
      endsAt: c.endsAt,
      reverse: c.reverse
    };
  }

  function tickCaravan(now) {
    if (!state) loadState();
    const t = Number.isFinite(now) ? now : Date.now();
    let changed = false;
    if (state.caravan) {
      if (state.caravan.done || (t >= state.caravan.endsAt && !state.caravan.interceptMarchId)) {
        state.caravan = null;
        state.nextCaravanAt = t + CARAVAN_MIN_CD_MS + Math.round(Math.random() * (CARAVAN_MAX_CD_MS - CARAVAN_MIN_CD_MS));
        changed = true;
      }
    } else if (t >= state.nextCaravanAt) {
      spawnCaravan(true);
      notify('💰 Caravana Dourada avistada na estrada amarela! Intercepte antes da ponte.', 'win');
      changed = true;
    }
    if (changed) {
      saveState();
      updateEventBadgeDot();
    }
    return changed;
  }

  function markCaravanIntercept(marchId) {
    if (!state || !state.caravan) return;
    state.caravan.interceptMarchId = marchId || null;
    saveState();
  }

  function resolveCaravanIntercept(won, march) {
    if (!state) loadState();
    const now = Date.now();
    const c = state.caravan;
    const loot = { gold: 0, food: 0, wood: 0, stone: 0, iron: 0 };
    let gotChest = 0;
    let gotTokens = 0;
    if (won && c) {
      const mult = getLiveOpsMult('saque_dobro');
      loot.gold = Math.round((march && march.gold ? march.gold : c.gold) * mult);
      addWorldLoot('gold', loot.gold);
      if (Math.random() <= (c.chestChance || 0.75)) {
        gotChest = 1;
        state.chests = clamp(state.chests + 1, 0, CHEST_MAX);
      }
      try {
        if (window.TDS_HEROES && typeof window.TDS_HEROES.addTokens === 'function') {
          gotTokens = window.TDS_HEROES.addTokens(1);
        }
      } catch (_) {}
      state.caravansCaught = safeInt(state.caravansCaught, 0) + 1;
      state.caravan = null;
      state.nextCaravanAt = now + CARAVAN_MIN_CD_MS + Math.round(Math.random() * (CARAVAN_MAX_CD_MS - CARAVAN_MIN_CD_MS));
    } else if (c) {
      c.interceptMarchId = null;
    }
    saveState();
    updateEventBadgeDot();
    refreshEventsCard();
    return { loot, gotChest, gotTokens };
  }

  function addChests(qty) {
    if (!state) loadState();
    const n = safeInt(qty, 0, 0, CHEST_MAX);
    if (n <= 0) return 0;
    state.chests = clamp(state.chests + n, 0, CHEST_MAX);
    saveState();
    updateEventBadgeDot();
    refreshEventsCard();
    return n;
  }

  function openMysteryChest() {
    if (!state) loadState();
    if (state.chests <= 0) {
      notify('Você não possui Baús Misteriosos no momento.', 'err');
      return null;
    }
    state.chests -= 1;
    const pool = ['food', 'wood', 'stone', 'iron'];
    const resKey = pool[Math.floor(Math.random() * pool.length)];
    const resAmt = 200 + Math.round(Math.random() * 220);
    const goldAmt = 120 + Math.round(Math.random() * 160);
    addWorldLoot('gold', goldAmt);
    addWorldLoot(resKey, resAmt);
    saveState();
    let scalesGot = 0;
    try {
      if (window.TDS_TRIO && typeof window.TDS_TRIO.addDragonScales === 'function') {
        scalesGot = window.TDS_TRIO.addDragonScales(Math.random() < 0.35 ? 2 : 1, '');
      }
    } catch (_) {}
    let tokensGot = 0;
    try {
      if (window.TDS_HEROES && typeof window.TDS_HEROES.addTokens === 'function') {
        tokensGot = window.TDS_HEROES.addTokens(1);
      }
    } catch (_) {}
    const rm = RES_LABELS[resKey] || RES_LABELS.gold;
    const msg = '🎁 Baú aberto: 🪙+' + formatNum(goldAmt) + ', ' + rm.icon + '+' + formatNum(resAmt) + (scalesGot > 0 ? (' • 💠+' + scalesGot + ' Escama' + (scalesGot > 1 ? 's' : '')) : '') + (tokensGot > 0 ? (' • 🎟️+' + tokensGot + ' Ficha') : '') + '!';
    notify(msg, 'win');
    updateEventBadgeDot();
    refreshEventsCard();
    if (journalTabActive) renderJournalIntoActiveCard();
    return { gold: goldAmt, resKey, resAmt, scales: scalesGot, tokens: tokensGot };
  }

  // =========================================================
  // 3) CHEFES PERSISTENTES & RALLY DA ALIANÇA
  // =========================================================
  function getBossState(spotId) {
    if (!state) loadState();
    const def = BOSS_DEFS[spotId];
    if (!def) return null;
    const b = state.bosses[spotId] || (state.bosses[spotId] = makeDefaultBoss(spotId));
    const now = Date.now();
    if (b.respawnUntil > 0 && now >= b.respawnUntil) {
      b.hp = b.maxHp;
      b.claimedMilestones = [];
      b.respawnUntil = 0;
      b.rally = null;
      saveState();
    }
    const pct = clamp((b.hp / Math.max(1, b.maxHp)) * 100, 0, 100);
    return {
      id: spotId,
      name: def.name,
      short: def.short,
      icon: def.icon,
      hp: b.hp,
      maxHp: b.maxHp,
      pct: Math.round(pct * 10) / 10,
      milestones: def.milestones.slice(),
      claimedMilestones: b.claimedMilestones.slice(),
      kills: b.kills,
      respawnUntil: b.respawnUntil,
      respawnSec: b.respawnUntil > now ? Math.max(0, (b.respawnUntil - now) / 1000) : 0,
      rally: b.rally ? Object.assign({}, b.rally) : null,
      damageRanking: b.damageRanking.slice(0, 8),
      def
    };
  }

  function recordDamageRank(b, name, dmg, isPlayer, isSim) {
    if (dmg <= 0) return;
    const nm = String(name || 'Aliado').slice(0, 26);
    const existing = b.damageRanking.find((r) => r.name === nm && !!r.isPlayer === !!isPlayer);
    if (existing) existing.dmg += Math.round(dmg);
    else b.damageRanking.push({ name: nm, dmg: Math.round(dmg), isPlayer: !!isPlayer, isSim: !!isSim });
    b.damageRanking.sort((x, y) => y.dmg - x.dmg);
    b.damageRanking = b.damageRanking.slice(0, 12);
  }

  function applyBossDamage(spotId, dmg, sourceName, opts) {
    if (!state) loadState();
    const def = BOSS_DEFS[spotId];
    if (!def) return null;
    const b = state.bosses[spotId] || (state.bosses[spotId] = makeDefaultBoss(spotId));
    const now = Date.now();
    if (b.respawnUntil > 0 && now < b.respawnUntil) return { skipped: true };
    if (b.respawnUntil > 0 && now >= b.respawnUntil) {
      b.hp = b.maxHp; b.claimedMilestones = []; b.respawnUntil = 0;
    }

    const deal = Math.max(10, Math.round(Number(dmg) || 0));
    b.hp = Math.max(0, b.hp - deal);
    const isPlayer = !(opts && opts.isSim);
    recordDamageRank(b, sourceName || getPlayerName(), deal, isPlayer, !!(opts && opts.isSim));

    const pctAfter = (b.hp / Math.max(1, b.maxHp)) * 100;
    const mult = getLiveOpsMult('saque_dobro');
    const rewards = { gold: 0, res: def.milestoneRes, amt: 0, chests: 0, milestonesHit: [], killed: false };

    def.milestones.forEach((ms) => {
      if (pctAfter <= ms && !b.claimedMilestones.includes(ms)) {
        b.claimedMilestones.push(ms);
        const mg = Math.round(def.milestoneGold * mult);
        const ma = Math.round(def.milestoneAmt * mult);
        rewards.gold += mg;
        rewards.amt += ma;
        rewards.milestonesHit.push(ms);
      }
    });

    if (b.hp <= 0) {
      rewards.killed = true;
      b.kills += 1;
      b.respawnUntil = now + BOSS_RESPAWN_MS;
      b.rally = null;
      const kg = Math.round(def.killGold * mult);
      const ka = Math.round(def.killAmt * mult);
      rewards.gold += kg;
      rewards.amt += ka;
      rewards.chests += def.killChests || 1;
      state.chests = clamp(state.chests + (def.killChests || 1), 0, CHEST_MAX);
    }

    if (rewards.gold > 0) addWorldLoot('gold', rewards.gold);
    if (rewards.amt > 0) addWorldLoot(def.milestoneRes, rewards.amt);
    let scalesDrop = 0;
    if (spotId === 'mob_dragon' && isPlayer) {
      scalesDrop = 1 + (rewards.milestonesHit.length * 2) + (rewards.killed ? 4 : 0);
      try {
        if (window.TDS_TRIO && typeof window.TDS_TRIO.addDragonScales === 'function') {
          window.TDS_TRIO.addDragonScales(scalesDrop, '');
        }
      } catch (_) {}
      rewards.scales = scalesDrop;
    }
    let tokensDrop = 0;
    if (isPlayer && (rewards.milestonesHit.length > 0 || rewards.killed)) {
      tokensDrop = rewards.milestonesHit.length + (rewards.killed ? 2 : 0);
      try {
        if (window.TDS_HEROES && typeof window.TDS_HEROES.addTokens === 'function') {
          window.TDS_HEROES.addTokens(tokensDrop);
        }
      } catch (_) {}
      rewards.tokens = tokensDrop;
    }
    saveState();

    if (rewards.killed) {
      notify('👑 ' + def.name + ' ABATIDO! +' + formatNum(rewards.gold) + ' Ouro + 🎁 ' + rewards.chests + ' Baú' + (scalesDrop > 0 ? (' + 💠' + scalesDrop + ' Escamas') : '') + (tokensDrop > 0 ? (' + 🎟️' + tokensDrop + ' Fichas') : '') + '!', 'win');
    } else if (rewards.milestonesHit.length > 0) {
      notify('🎯 Fase ' + rewards.milestonesHit.join('%/') + '% de ' + def.name + '! +' + formatNum(rewards.gold) + ' Ouro' + (scalesDrop > 0 ? (' • 💠+' + scalesDrop + ' Escamas') : '') + (tokensDrop > 0 ? (' • 🎟️+' + tokensDrop + ' Ficha' + (tokensDrop > 1 ? 's' : '')) : '') + '.', 'win');
    }
    updateAllianceBadgeDot();
    refreshAllianceCard();
    updateEventBadgeDot();
    return { dmg: deal, hp: b.hp, maxHp: b.maxHp, pct: Math.round(pctAfter), rewards };
  }

  function getEstimatedPlayerPower() {
    try {
      if (window.TDS_WORLD_EXP && typeof window.TDS_WORLD_EXP.getGarrisonPower === 'function') {
        const p = Number(window.TDS_WORLD_EXP.getGarrisonPower());
        if (Number.isFinite(p) && p > 0) return Math.max(120, Math.round(p * 0.9));
      }
    } catch (_) {}
    try {
      if (window.TDS_ALLIANCE && typeof window.TDS_ALLIANCE.getPlayerPower === 'function') {
        const p = Number(window.TDS_ALLIANCE.getPlayerPower());
        if (Number.isFinite(p) && p > 0) return Math.max(120, Math.round(p * 0.35));
      }
    } catch (_) {}
    return 240;
  }

  function startBossRally(spotId) {
    if (!state) loadState();
    const def = BOSS_DEFS[spotId];
    if (!def) { notify('Chefe inválido para Rally.', 'err'); return null; }
    const b = state.bosses[spotId] || (state.bosses[spotId] = makeDefaultBoss(spotId));
    const now = Date.now();
    if (b.respawnUntil > now) {
      notify(def.name + ' em recuperação (' + formatClock((b.respawnUntil - now) / 1000) + ').', 'err');
      return null;
    }
    if (b.rally && !b.rally.resolved) {
      notify('Já há um Rally ativo contra ' + def.name + '!', 'err');
      return b.rally;
    }
    const allies = SIM_ALLIES.map((a, idx) => ({
      id: a.id,
      name: a.name,
      icon: a.icon,
      joinAt: now + (idx + 1) * 4500,
      dmg: Math.round(a.baseDmg + Math.random() * a.variance)
    }));
    b.rally = {
      id: 'ral_' + now + '_' + (seq++),
      spotId,
      startedAt: now,
      launchAt: now + RALLY_PREP_MS,
      allies,
      playerPower: getEstimatedPlayerPower(),
      playerName: getPlayerName(),
      resolved: false
    };
    saveState();
    updateAllianceBadgeDot();
    refreshAllianceCard();
    notify('📯 Rally convocado contra ' + def.name + '! Aliados reforçando em 30s.', 'win');
    return b.rally;
  }

  function launchBossRallyNow(spotId) {
    if (!state) loadState();
    const def = BOSS_DEFS[spotId];
    if (!def) return null;
    const b = state.bosses[spotId];
    if (!b || !b.rally || b.rally.resolved) return null;
    const r = b.rally;
    const now = Date.now();
    r.resolved = true;

    let dragonMult = 1;
    try {
      if (window.TDS_TRIO && typeof window.TDS_TRIO.getDragonInfo === 'function') {
        dragonMult = Number(window.TDS_TRIO.getDragonInfo().rallyDmgMult) || 1;
      }
    } catch (_) {}
    let heroRallyBonus = { mult: 1, pct: 0, heroName: '' };
    try {
      if (window.TDS_HEROES && typeof window.TDS_HEROES.getRallyHeroBonus === 'function') {
        heroRallyBonus = window.TDS_HEROES.getRallyHeroBonus() || heroRallyBonus;
      }
    } catch (_) {}
    const pDmg = Math.max(120, Math.round(r.playerPower * 0.85 * dragonMult * (heroRallyBonus.mult || 1)));
    let totalDmg = pDmg;
    let lastRes = applyBossDamage(spotId, pDmg, r.playerName, { isSim: false });
    const allyNames = [];
    r.allies.forEach((a) => {
      // Ao disparar agora, aliados que já confirmaram ou pelo menos 2 primeiros marcham juntos
      if (now >= a.joinAt || allyNames.length < 2) {
        allyNames.push(a.name);
        totalDmg += a.dmg;
        if (b.hp > 0) {
          lastRes = applyBossDamage(spotId, a.dmg, a.name, { isSim: true }) || lastRes;
        }
      }
    });
    b.rally = null;
    saveState();

    let rallyScales = 0;
    try {
      if (window.TDS_TRIO && typeof window.TDS_TRIO.addDragonScales === 'function') {
        rallyScales = window.TDS_TRIO.addDragonScales(2, '');
      }
    } catch (_) {}

    const rew = (lastRes && lastRes.rewards) ? lastRes.rewards : { gold: 0, amt: 0, chests: 0, killed: false };
    recordJournal({
      type: 'rally',
      spotId,
      spotName: 'Rally: ' + def.name,
      icon: '📯',
      won: true,
      troops: { infantry: 0, archers: 0, cavalry: 0 },
      heroes: [],
      heroNames: [],
      comboLabel: allyNames.length + ' aliados',
      bonusText: 'Dano total ' + formatNum(totalDmg) + ' (você: ' + formatNum(pDmg) + (dragonMult > 1 ? (' • Dragão +' + Math.round((dragonMult - 1) * 100) + '%') : '') + (heroRallyBonus.pct > 0 ? (' • ' + heroRallyBonus.heroName + ' +' + heroRallyBonus.pct + '%') : '') + ')',
      loot: { gold: rew.gold || 0, [def.milestoneRes]: rew.amt || 0 },
      chests: rew.chests || 0,
      xp: 0,
      wounded: 0,
      overflow: 0,
      note: (rew.killed ? 'Chefe abatido pelo Rally!' : ('Chefe em ' + Math.round((b.hp / Math.max(1, b.maxHp)) * 100) + '% HP.')) + (rallyScales > 0 ? (' 💠+' + rallyScales + ' Escamas') : '')
    });

    notify('⚔️ Rally atingiu ' + def.name + ' (' + formatNum(totalDmg) + ' dano' + (rallyScales > 0 ? (' • 💠+' + rallyScales + ' Escamas') : '') + ')!', 'win');
    updateAllianceBadgeDot();
    refreshAllianceCard();
    return { totalDmg, playerDmg: pDmg, allies: allyNames, killed: !!rew.killed };
  }

  function tickRallies(now) {
    if (!state) loadState();
    const t = Number.isFinite(now) ? now : Date.now();
    let changed = false;
    Object.keys(BOSS_DEFS).forEach((id) => {
      const b = state.bosses[id];
      if (!b) return;
      if (b.respawnUntil > 0 && t >= b.respawnUntil) {
        b.hp = b.maxHp; b.claimedMilestones = []; b.respawnUntil = 0; changed = true;
      }
      if (b.rally && !b.rally.resolved && t >= b.rally.launchAt) {
        launchBossRallyNow(id);
        changed = true;
      }
    });
    if (changed) {
      saveState();
      updateAllianceBadgeDot();
    }
    return changed;
  }

  function getActiveRallyCount() {
    if (!state) return 0;
    let n = 0;
    Object.keys(BOSS_DEFS).forEach((id) => {
      if (state.bosses[id] && state.bosses[id].rally && !state.bosses[id].rally.resolved) n++;
    });
    return n;
  }

  // =========================================================
  // 4) DIÁRIO VISUAL NAS CRÔNICAS + REPETIR MARCHA
  // =========================================================
  function recordJournal(entry) {
    if (!state) loadState();
    if (!entry || typeof entry !== 'object') return;
    const item = {
      id: 'jr_' + Date.now() + '_' + (seq++),
      at: Date.now(),
      type: String(entry.type || 'gather'),
      spotId: entry.spotId ? String(entry.spotId) : '',
      spotName: String(entry.spotName || 'Alvo'),
      icon: String(entry.icon || '🚩'),
      won: entry.won !== false,
      troops: {
        infantry: safeInt(entry.troops && entry.troops.infantry, 0, 0),
        archers: safeInt(entry.troops && entry.troops.archers, 0, 0),
        cavalry: safeInt(entry.troops && entry.troops.cavalry, 0, 0)
      },
      heroes: Array.isArray(entry.heroes) ? entry.heroes.slice(0, 2).map(String) : [],
      heroNames: Array.isArray(entry.heroNames) ? entry.heroNames.slice(0, 2).map(String) : [],
      comboLabel: String(entry.comboLabel || ''),
      bonusText: String(entry.bonusText || ''),
      loot: Object.assign({ gold: 0, food: 0, wood: 0, stone: 0, iron: 0 }, entry.loot || {}),
      chests: safeInt(entry.chests, 0, 0),
      xp: safeInt(entry.xp, 0, 0),
      wounded: safeInt(entry.wounded, 0, 0),
      overflow: safeInt(entry.overflow, 0, 0),
      note: String(entry.note || ''),
      repeatable: entry.repeatable !== false && !!entry.spotId && ['gather', 'raid', 'aid'].includes(String(entry.type || ''))
    };
    state.journal.unshift(item);
    if (state.journal.length > JOURNAL_LIMIT) state.journal.length = JOURNAL_LIMIT;
    saveState();
    if (journalTabActive) renderJournalIntoActiveCard();
    return item;
  }

  function getJournal() {
    if (!state) loadState();
    return state.journal.slice();
  }

  // =========================================================
  // ESTILOS & INTEGRAÇÃO DOM (Eventos, Aliança e Crônicas)
  // =========================================================
  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const s = document.createElement('style');
    s.id = STYLE_ID;
    s.textContent = [
      '.ts-rpg-dot { position:absolute; top:-2px; right:-2px; width:9px; height:9px; border-radius:50%; background:#facc15; border:1.5px solid #0b1020; box-shadow:0 0 8px rgba(250,204,21,0.9); pointer-events:none; animation:tsRpgPulse 1.4s infinite; }',
      '.ts-rpg-dot.red { background:#ef4444; box-shadow:0 0 8px rgba(239,68,68,0.9); }',
      '@keyframes tsRpgPulse { 0%,100% { transform:scale(1); opacity:1; } 50% { transform:scale(1.25); opacity:0.7; } }',
      '.ts-rpg-card { background:linear-gradient(180deg,rgba(45,31,11,0.95),rgba(18,24,42,0.96)); border:1.5px solid rgba(250,204,21,0.68); border-radius:12px; padding:10px; margin-bottom:10px; color:#f8fafc; font-family:"Inter",system-ui,sans-serif; display:flex; flex-direction:column; gap:7px; }',
      '.ts-rpg-card.boss { background:linear-gradient(180deg,rgba(54,18,20,0.95),rgba(16,22,38,0.96)); border-color:rgba(248,113,113,0.68); }',
      '.ts-rpg-row { display:flex; align-items:center; justify-content:space-between; gap:6px; flex-wrap:wrap; }',
      '.ts-rpg-title { font:800 12.2px/1.2 "Inter",system-ui,sans-serif; color:#fde68a; }',
      '.ts-rpg-muted { font-size:10.6px; color:#cbd5e1; line-height:1.35; }',
      '.ts-rpg-pill { display:inline-flex; align-items:center; gap:3px; padding:2px 7px; border-radius:999px; font:800 9.6px/1.2 system-ui,sans-serif; background:rgba(250,204,21,0.16); border:1px solid rgba(250,204,21,0.5); color:#fef08a; white-space:nowrap; }',
      '.ts-rpg-pill.green { background:rgba(34,197,94,0.18); border-color:rgba(74,222,128,0.55); color:#bbf7d0; }',
      '.ts-rpg-pill.red { background:rgba(239,68,68,0.18); border-color:rgba(248,113,113,0.55); color:#fecaca; }',
      '.ts-rpg-pill.blue { background:rgba(59,130,246,0.18); border-color:rgba(96,165,250,0.55); color:#dbeafe; }',
      '.ts-rpg-btn { border:1px solid rgba(254,240,138,0.7); border-radius:8px; padding:6px 10px; font:800 10.6px/1.1 system-ui,sans-serif; cursor:pointer; background:linear-gradient(180deg,#facc15,#ca8a04); color:#1c1204; }',
      '.ts-rpg-btn.red { background:linear-gradient(180deg,#ef4444,#991b1b); border-color:#fca5a5; color:#fff; }',
      '.ts-rpg-btn.green { background:linear-gradient(180deg,#4ade80,#15803d); border-color:#bbf7d0; color:#052e16; }',
      '.ts-rpg-btn.alt { background:#1e293b; border-color:rgba(217,178,74,0.45); color:#fde68a; }',
      '.ts-rpg-btn:disabled { opacity:0.45; cursor:not-allowed; }',
      '.ts-rpg-btn:active { transform:scale(0.96); }',
      '.ts-rpg-hpbar { position:relative; height:10px; border-radius:999px; background:rgba(15,23,42,0.9); border:1px solid rgba(248,113,113,0.5); overflow:hidden; }',
      '.ts-rpg-hpfill { height:100%; background:linear-gradient(90deg,#dc2626,#f97316); transition:width 0.3s; }',
      '.ts-rpg-tick { position:absolute; top:0; bottom:0; width:1.5px; background:rgba(254,240,138,0.75); }',
      '.ts-rpg-rank { display:flex; flex-direction:column; gap:3px; padding:6px; border-radius:8px; background:rgba(2,6,23,0.55); border:1px solid rgba(255,255,255,0.08); font-size:10.3px; }',
      '.ts-rpg-rank-row { display:flex; justify-content:space-between; gap:6px; }',
      '.ts-rpg-rank-row.me { color:#fde047; font-weight:800; }',
      '.ts-rpg-boss-item { padding:7px; border-radius:9px; background:rgba(2,6,23,0.45); border:1px solid rgba(248,113,113,0.32); display:flex; flex-direction:column; gap:5px; }',
      /* Crônicas 7ª aba "Diário" — ícone acima do rótulo para caber 100% legível em 360-412px */
      '.ts-cr-tabs { grid-template-columns: repeat(7, minmax(0, 1fr)) !important; gap: 2px !important; }',
      '.ts-cr-tab { display: flex !important; flex-direction: column !important; align-items: center !important; justify-content: center !important; gap: 1px !important; padding: 5px 1px !important; font-size: 8.4px !important; line-height: 1.05 !important; letter-spacing: -0.02em; white-space: normal !important; text-align: center !important; overflow: visible !important; }',
      '.ts-cr-tab .ts-rpg-ti { font-size: 13px; line-height: 1; }',
      '.ts-cr-tab .ts-rpg-tl { font-size: 8.2px; line-height: 1.05; white-space: nowrap; }',
      '#ts-rpg-journal-pane { display:flex; flex-direction:column; gap:8px; }',
      '.ts-rpg-hero-strip { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:5px; }',
      '.ts-rpg-hmini { padding:6px; border-radius:8px; background:rgba(15,23,42,0.85); border:1px solid rgba(255,255,255,0.12); display:flex; flex-direction:column; gap:3px; font-size:10px; color:#f1f5f9; }',
      '.ts-rpg-xpbar { height:4px; border-radius:999px; background:rgba(255,255,255,0.12); overflow:hidden; }',
      '.ts-rpg-xpfill { height:100%; border-radius:999px; }',
      '.ts-rpg-jcard { padding:8px; border-radius:10px; background:rgba(15,23,42,0.88); border:1px solid rgba(217,178,74,0.32); display:flex; flex-direction:column; gap:5px; font-size:10.6px; color:#e2e8f0; }',
      '.ts-rpg-jcard.lose { border-color:rgba(248,113,113,0.48); }',
      '.ts-rpg-jcard.gather { border-color:rgba(74,222,128,0.36); }',
      '.ts-rpg-jcard.caravan { border-color:rgba(250,204,21,0.68); }',
      '.ts-rpg-jcard.boss, .ts-rpg-jcard.rally { border-color:rgba(248,113,113,0.62); }',
      '.ts-rpg-chips { display:flex; flex-wrap:wrap; gap:4px; }'
    ].join('\n');
    document.head.appendChild(s);
  }

  function updateEventBadgeDot() {
    const btn = document.getElementById('ts-lo-btn');
    if (btn) {
      if (getComputedStyle(btn).position === 'static') btn.style.position = 'relative';
      const show = !!(getCaravanState(Date.now()) || (state && state.chests > 0));
      let dot = btn.querySelector('.ts-rpg-dot.ev-dot');
      if (show && !dot) {
        dot = document.createElement('span');
        dot.className = 'ts-rpg-dot ev-dot';
        btn.appendChild(dot);
      } else if (!show && dot) {
        dot.remove();
      }
    }
    try {
      if (window.TDS_LIVEOPS && typeof window.TDS_LIVEOPS.refreshUi === 'function') window.TDS_LIVEOPS.refreshUi();
      else if (window.TDS_LIVEOPS && typeof window.TDS_LIVEOPS.refreshBadge === 'function') window.TDS_LIVEOPS.refreshBadge();
    } catch (_) {}
  }

  function updateAllianceBadgeDot() {
    const btn = document.getElementById('ts-al-btn');
    if (btn) {
      if (getComputedStyle(btn).position === 'static') btn.style.position = 'relative';
      const show = getActiveRallyCount() > 0;
      let dot = btn.querySelector('.ts-rpg-dot.al-dot');
      if (show && !dot) {
        dot = document.createElement('span');
        dot.className = 'ts-rpg-dot red al-dot';
        btn.appendChild(dot);
      } else if (!show && dot) {
        dot.remove();
      }
    }
    try {
      if (window.TDS_ALLIANCE && typeof window.TDS_ALLIANCE.refreshBadge === 'function') window.TDS_ALLIANCE.refreshBadge();
    } catch (_) {}
  }

  function gotoWorldAndFocus(fnName) {
    try {
      if (window.TDS_LIVEOPS && typeof window.TDS_LIVEOPS.close === 'function') window.TDS_LIVEOPS.close();
      if (window.TDS_ALLIANCE && typeof window.TDS_ALLIANCE.close === 'function') window.TDS_ALLIANCE.close();
      const nav = document.querySelector('.nav-btn[data-tab="world"]');
      if (nav && typeof nav.click === 'function') nav.click();
      setTimeout(() => {
        if (window.TDS_WORLD_EXP && typeof window.TDS_WORLD_EXP[fnName] === 'function') {
          window.TDS_WORLD_EXP[fnName]();
        }
      }, 80);
    } catch (_) {}
  }

  // --- Eventos: Card Caravana Dourada + Baús Misteriosos ---
  let lastEvSig = '';
  let lastAlSig = '';
  let updatingEv = false;
  let updatingAl = false;
  let updatingCr = false;

  function refreshEventsCard() {
    if (updatingEv) return;
    const overlay = document.getElementById('ts-lo-overlay');
    if (!overlay || overlay.style.display === 'none') { lastEvSig = ''; return; }
    const body = overlay.querySelector('.ts-lo-body');
    if (!body) return;
    const now = Date.now();
    const cv = getCaravanState(now);
    const chests = state ? state.chests : 0;
    const nextCdSec = state ? Math.max(0, Math.ceil((state.nextCaravanAt - now) / 1000)) : 0;
    const sig = (cv ? (cv.id + '|' + Math.ceil(cv.remSec)) : ('off|' + nextCdSec)) + '|c:' + chests;

    let box = body.querySelector('#ts-rpg-ev-card');
    if (box && sig === lastEvSig) return;
    lastEvSig = sig;
    updatingEv = true;
    try {
      if (!box) {
        box = document.createElement('div');
        box.id = 'ts-rpg-ev-card';
        box.className = 'ts-rpg-card';
        body.insertBefore(box, body.firstChild);
      }
      const chestRow = chests > 0
        ? '<div class="ts-rpg-row" style="padding-top:4px;border-top:1px solid rgba(250,204,21,0.2);">' +
            '<span class="ts-rpg-muted">🎁 Você tem <strong style="color:#fde047;">' + chests + ' Baú(s) Misterioso(s)</strong></span>' +
            '<button type="button" class="ts-rpg-btn green" data-rpg-open-chest="1">Abrir Baú</button>' +
          '</div>'
        : '';
      if (cv) {
        const chestPct = Math.round(cv.chestChance * 100);
        const chestDesc = chestPct >= 100
          ? '<strong style="color:#86efac;">Baú Misterioso garantido</strong>'
          : ('chance de Baú Misterioso (' + chestPct + '%)');
        box.innerHTML =
          '<div class="ts-rpg-row">' +
            '<span class="ts-rpg-title">💰 Caravana Dourada Ativa!</span>' +
            '<span class="ts-rpg-pill">⏱ ' + formatClock(cv.remSec) + '</span>' +
          '</div>' +
          '<div class="ts-rpg-muted">Atravessando a estrada amarela rumo à ponte • Saque: <strong style="color:#fde047;">🪙 +' + formatNum(cv.gold) + ' Ouro</strong> + ' + chestDesc + '.</div>' +
          '<div class="ts-rpg-row">' +
            '<span class="ts-rpg-pill blue">Poder ~' + formatNum(cv.power) + '</span>' +
            '<button type="button" class="ts-rpg-btn" data-rpg-goto-caravan="1">📍 Interceptar no Mapa</button>' +
          '</div>' + chestRow;
      } else {
        box.innerHTML =
          '<div class="ts-rpg-row">' +
            '<span class="ts-rpg-title">💰 Caravana Dourada</span>' +
            '<span class="ts-rpg-pill">Próxima em ' + formatClock(nextCdSec) + '</span>' +
          '</div>' +
          '<div class="ts-rpg-muted">Comboios reais cruzam a estrada principal do Mundo com Ouro extra e Baús Misteriosos.</div>' +
          chestRow;
      }
      const goBtn = box.querySelector('[data-rpg-goto-caravan]');
      if (goBtn) goBtn.addEventListener('click', () => {
        if (window.TDS_LIVEOPS && typeof window.TDS_LIVEOPS.close === 'function') window.TDS_LIVEOPS.close();
        const nav = document.querySelector('.nav-btn[data-tab="world"]');
        if (nav) nav.click();
        setTimeout(() => {
          if (window.TDS_WORLD_EXP && typeof window.TDS_WORLD_EXP.focusCaravan === 'function') {
            window.TDS_WORLD_EXP.focusCaravan(true);
          }
        }, 90);
      });
      const cb = box.querySelector('[data-rpg-open-chest]');
      if (cb) cb.addEventListener('click', () => openMysteryChest());
    } finally {
      updatingEv = false;
    }
  }

  // --- Aliança > Rallies: Chefes Persistentes & Rally ---
  function refreshAllianceCard() {
    if (updatingAl) return;
    const overlay = document.getElementById('ts-al-overlay');
    if (overlay && overlay.style.display === 'none') { lastAlSig = ''; return; }
    const pane = document.getElementById('ts-al-pane-rallies');
    if (!pane) return;
    const scroll = pane.querySelector('.ts-al-scroll');
    if (!scroll) return;
    const now = Date.now();
    const sig = Object.keys(BOSS_DEFS).map((id) => {
      const b = getBossState(id);
      const r = b.rally;
      const jc = r ? r.allies.filter((a) => now >= a.joinAt).length : 0;
      const rKey = r ? (r.id + ':' + Math.ceil((r.launchAt - now) / 1000) + ':' + jc) : '0';
      const rk = b.damageRanking.slice(0, 4).map((it) => it.name + '=' + it.dmg).join(',');
      return id + '|' + b.hp + '|' + Math.ceil(b.respawnSec) + '|' + b.kills + '|' + b.claimedMilestones.join('.') + '|' + rKey + '|' + rk;
    }).join(';;');

    let box = scroll.querySelector('#ts-rpg-boss-card');
    if (box && sig === lastAlSig) return;
    lastAlSig = sig;
    updatingAl = true;
    try {
      if (!box) {
        box = document.createElement('div');
        box.id = 'ts-rpg-boss-card';
        box.className = 'ts-rpg-card boss';
        scroll.insertBefore(box, scroll.firstChild);
      }

      const bossesHtml = Object.keys(BOSS_DEFS).map((id) => {
        const b = getBossState(id);
        const r = b.rally;
        const onRespawn = b.respawnSec > 0;
        const joinedCount = r ? r.allies.filter((a) => now >= a.joinAt).length : 0;
        const rallyHtml = r
          ? '<div class="ts-rpg-row">' +
              '<span class="ts-rpg-pill red">📯 Rally em ' + formatClock((r.launchAt - now) / 1000) + ' • ' + ((joinedCount + 1) === 1 ? '1 membro' : ((joinedCount + 1) + ' membros')) + '</span>' +
              '<button type="button" class="ts-rpg-btn red" data-rpg-launch="' + id + '">⚡ Disparar Agora</button>' +
            '</div>'
          : '<div class="ts-rpg-row">' +
              '<button type="button" class="ts-rpg-btn alt" data-rpg-locate="' + id + '">📍 Ver no Mapa</button>' +
              '<button type="button" class="ts-rpg-btn red" data-rpg-rally="' + id + '"' + (onRespawn ? ' disabled' : '') + '>' +
                (onRespawn ? ('Respawn ' + formatClock(b.respawnSec)) : '📯 Convocar Rally') +
              '</button>' +
            '</div>';
        const rankRows = b.damageRanking.slice(0, 4).map((it, idx) =>
          '<div class="ts-rpg-rank-row' + (it.isPlayer ? ' me' : '') + '">' +
            '<span>' + (idx + 1) + '. ' + esc(it.name) + '</span>' +
            '<strong>' + formatNum(it.dmg) + '</strong>' +
          '</div>'
        ).join('');
        return (
          '<div class="ts-rpg-boss-item">' +
            '<div class="ts-rpg-row">' +
              '<span class="ts-rpg-title">' + b.icon + ' ' + esc(b.name) + '</span>' +
              '<span class="ts-rpg-pill ' + (onRespawn ? 'blue' : 'red') + '">' +
                (onRespawn ? 'Abatido' : (formatNum(b.hp) + '/' + formatNum(b.maxHp) + ' (' + Math.round(b.pct) + '%)')) +
              '</span>' +
            '</div>' +
            '<div class="ts-rpg-hpbar">' +
              '<div class="ts-rpg-hpfill" style="width:' + b.pct + '%"></div>' +
              '<span class="ts-rpg-tick" style="left:25%"></span>' +
              '<span class="ts-rpg-tick" style="left:50%"></span>' +
              '<span class="ts-rpg-tick" style="left:75%"></span>' +
            '</div>' +
            '<div class="ts-rpg-muted">Fases: ' + b.milestones.map((m) => (b.claimedMilestones.includes(m) ? '✅' : '○') + m + '%').join(' • ') + ' • Abates: ' + b.kills + '</div>' +
            rallyHtml +
            (rankRows ? '<div class="ts-rpg-rank">' + rankRows + '</div>' : '') +
          '</div>'
        );
      }).join('');

      box.innerHTML =
        '<div class="ts-rpg-row">' +
          '<span class="ts-rpg-title">👑 Chefes Persistentes & Rally</span>' +
          '<span class="ts-rpg-pill">Sync local (demo)</span>' +
        '</div>' +
        '<div class="ts-rpg-muted">Dano acumulado entre ataques. Aliados da aliança reforçam o Rally com ranking local salvo no dispositivo (pronto para multiplayer futuro).</div>' +
        bossesHtml;

      box.querySelectorAll('[data-rpg-rally]').forEach((btn) => {
        btn.addEventListener('click', () => startBossRally(btn.getAttribute('data-rpg-rally')));
      });
      box.querySelectorAll('[data-rpg-launch]').forEach((btn) => {
        btn.addEventListener('click', () => launchBossRallyNow(btn.getAttribute('data-rpg-launch')));
      });
      box.querySelectorAll('[data-rpg-locate]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const sid = btn.getAttribute('data-rpg-locate');
          if (window.TDS_ALLIANCE && typeof window.TDS_ALLIANCE.close === 'function') window.TDS_ALLIANCE.close();
          const nav = document.querySelector('.nav-btn[data-tab="world"]');
          if (nav) nav.click();
          setTimeout(() => {
            if (window.TDS_WORLD_EXP && typeof window.TDS_WORLD_EXP.locateSpot === 'function') {
              window.TDS_WORLD_EXP.locateSpot(sid, false);
            }
          }, 90);
        });
      });
    } finally {
      updatingAl = false;
    }
  }

  // --- Crônicas: 7ª aba "Diário" ---
  let lastCrSig = '';

  function renderJournalIntoActiveCard(force) {
    const overlay = document.getElementById('ts-cr-overlay');
    if (!overlay) return;
    const card = overlay.querySelector('.ts-cr-card');
    const tabs = overlay.querySelector('.ts-cr-tabs');
    if (!card || !tabs) return;
    const origBody = tabs.nextElementSibling && tabs.nextElementSibling.id !== 'ts-rpg-journal-pane'
      ? tabs.nextElementSibling
      : null;
    if (origBody && origBody.style.display !== 'none') origBody.style.display = 'none';

    const entries = getJournal();
    const xpSig = Object.keys(HERO_META).map((id) => state.heroXp[id] || 0).join(',');
    const sig = xpSig + '|c:' + (state ? state.chests : 0) + '|j:' + entries.length + ':' + (entries[0] ? entries[0].id : '');

    let pane = card.querySelector('#ts-rpg-journal-pane');
    if (!force && pane && pane.style.display === 'flex' && sig === lastCrSig) return;
    lastCrSig = sig;
    if (!pane) {
      pane = document.createElement('div');
      pane.id = 'ts-rpg-journal-pane';
      card.appendChild(pane);
    }
    pane.style.display = 'flex';

    const heroCards = Object.keys(HERO_META).map((id) => {
      const m = HERO_META[id];
      const lv = getHeroLevelInfo(id);
      return (
        '<div class="ts-rpg-hmini">' +
          '<div class="ts-rpg-row"><strong>' + m.icon + ' ' + esc(m.short) + '</strong><span style="color:' + m.color + ';font-weight:800;">Nv.' + lv.level + '</span></div>' +
          '<div class="ts-rpg-xpbar"><div class="ts-rpg-xpfill" style="width:' + lv.pct + '%;background:' + m.color + ';"></div></div>' +
          '<span style="font-size:9px;color:#94a3b8;">' + lv.xp + ' XP' + (lv.lvBonus > 0 ? ' • +' + Math.round(lv.lvBonus * 100) + '% poder' : '') + '</span>' +
        '</div>'
      );
    }).join('');

    const chestBar = state && state.chests > 0
      ? '<div class="ts-rpg-card" style="margin-bottom:0;padding:8px;">' +
          '<div class="ts-rpg-row">' +
            '<span class="ts-rpg-title">🎁 Baús Misteriosos: ' + state.chests + '</span>' +
            '<button type="button" class="ts-rpg-btn green" id="ts-rpg-j-chest">Abrir Baú</button>' +
          '</div>' +
        '</div>'
      : '';

    const listHtml = entries.length === 0
      ? '<div class="ts-rpg-jcard"><div class="ts-rpg-muted" style="text-align:center;padding:8px;">Nenhuma marcha registrada ainda. Colete recursos, cace feras ou intercepte a Caravana Dourada no Mundo!</div></div>'
      : entries.map((e) => {
          const tInf = safeInt(e.troops && e.troops.infantry, 0, 0);
          const tArc = safeInt(e.troops && e.troops.archers, 0, 0);
          const tCav = safeInt(e.troops && e.troops.cavalry, 0, 0);
          const tParts = [];
          if (tInf > 0) tParts.push('I' + tInf);
          if (tArc > 0) tParts.push('A' + tArc);
          if (tCav > 0) tParts.push('C' + tCav);
          const lootParts = [];
          Object.keys(RES_LABELS).forEach((rk) => {
            const v = safeInt(e.loot && e.loot[rk], 0, 0);
            if (v > 0) lootParts.push('<span class="ts-rpg-pill">' + RES_LABELS[rk].icon + ' +' + formatNum(v) + '</span>');
          });
          if (e.chests > 0) lootParts.push('<span class="ts-rpg-pill green">🎁 +' + e.chests + ' Baú</span>');
          if (e.xp > 0) lootParts.push('<span class="ts-rpg-pill blue">⭐ +' + e.xp + ' XP</span>');
          if (e.wounded > 0) lootParts.push('<span class="ts-rpg-pill red">🏥 ' + e.wounded + ' feridos' + (e.overflow > 0 ? ' (' + e.overflow + ' perd.)' : '') + '</span>');

          const badgeCls = !e.won ? 'red' : (e.type === 'gather' ? 'green' : 'blue');
          const badgeTxt = !e.won ? 'Derrota' : (e.type === 'gather' ? 'Coleta' : (e.type === 'caravan' ? 'Caravana' : (e.type === 'rally' ? 'Rally' : (e.type === 'aid' ? 'Apoio' : 'Vitória'))));
          const cardCls = !e.won ? 'lose' : e.type;
          const repBtn = e.repeatable
            ? '<button type="button" class="ts-rpg-btn alt" data-rpg-repeat="' + esc(e.id) + '">↻ Repetir marcha</button>'
            : '';
          return (
            '<div class="ts-rpg-jcard ' + esc(cardCls) + '">' +
              '<div class="ts-rpg-row">' +
                '<strong style="color:#fef3c7;">' + esc(e.icon + ' ' + e.spotName) + '</strong>' +
                '<span class="ts-rpg-pill ' + badgeCls + '">' + badgeTxt + ' • ' + formatTimeHM(e.at) + '</span>' +
              '</div>' +
              '<div class="ts-rpg-muted">' +
                (e.heroNames && e.heroNames.length ? ('Heróis: <strong>' + esc(e.heroNames.join(' & ')) + '</strong>') : 'Sem herói') +
                (e.comboLabel ? (' • <span style="color:#fde047;">' + esc(e.comboLabel) + '</span>') : '') +
                (tParts.length ? (' • Tropas: ' + esc(tParts.join('/'))) : '') +
              '</div>' +
              (e.bonusText ? '<div class="ts-rpg-muted" style="color:#93c5fd;">' + esc(e.bonusText) + '</div>' : '') +
              (e.note ? '<div class="ts-rpg-muted">' + esc(e.note) + '</div>' : '') +
              (lootParts.length ? '<div class="ts-rpg-chips">' + lootParts.join('') + '</div>' : '') +
              (repBtn ? '<div class="ts-rpg-row" style="justify-content:flex-end;">' + repBtn + '</div>' : '') +
            '</div>'
          );
        }).join('');

    pane.innerHTML =
      '<div class="ts-rpg-hero-strip">' + heroCards + '</div>' +
      chestBar +
      listHtml;

    const jc = pane.querySelector('#ts-rpg-j-chest');
    if (jc) jc.addEventListener('click', () => openMysteryChest());

    pane.querySelectorAll('[data-rpg-repeat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const eid = btn.getAttribute('data-rpg-repeat');
        const entry = state.journal.find((x) => x.id === eid);
        if (!entry) return;
        if (window.TDS_WORLD_EXP && typeof window.TDS_WORLD_EXP.repeatMarch === 'function') {
          const ok = window.TDS_WORLD_EXP.repeatMarch(entry);
          if (ok) {
            const closeBtn = overlay.querySelector('.ts-cr-close');
            if (closeBtn) closeBtn.click();
            else overlay.style.display = 'none';
          }
        } else {
          notify('Abra o mapa Mundo para repetir a marcha.', 'err');
        }
      });
    });
  }

  function enhanceCronicasOverlay() {
    if (updatingCr) return;
    const overlay = document.getElementById('ts-cr-overlay');
    if (!overlay || overlay.style.display === 'none') { lastCrSig = ''; return; }
    const tabs = overlay.querySelector('.ts-cr-tabs');
    if (!tabs) return;
    updatingCr = true;
    try {
      if (!tabs.querySelector('[data-rpg-jtab]')) {
        const jt = document.createElement('button');
        jt.type = 'button';
        jt.className = 'ts-cr-tab' + (journalTabActive ? ' active' : '');
        jt.setAttribute('data-rpg-jtab', '1');
        jt.textContent = '📖 Diário';
        tabs.querySelectorAll('.ts-cr-tab').forEach((origBtn) => {
          origBtn.addEventListener('click', () => { journalTabActive = false; lastCrSig = ''; });
        });
        jt.addEventListener('click', () => {
          journalTabActive = true;
          lastCrSig = '';
          tabs.querySelectorAll('.ts-cr-tab').forEach((b) => b.classList.remove('active'));
          jt.classList.add('active');
          renderJournalIntoActiveCard(true);
        });
        tabs.appendChild(jt);
      }
      tabs.querySelectorAll('.ts-cr-tab').forEach((tb) => {
        if (tb.getAttribute('data-rpg-fmt')) return;
        const txt = (tb.textContent || '').trim();
        const sp = txt.indexOf(' ');
        if (sp > 0) {
          const ico = txt.slice(0, sp);
          const lbl = txt.slice(sp + 1).replace(/\.$/, '');
          tb.innerHTML = '<span class="ts-rpg-ti">' + esc(ico) + '</span><span class="ts-rpg-tl">' + esc(lbl) + '</span>';
          tb.setAttribute('data-rpg-fmt', '1');
        }
      });
      if (journalTabActive) {
        tabs.querySelectorAll('.ts-cr-tab').forEach((b) => {
          const isJ = b.getAttribute('data-rpg-jtab') === '1';
          if (b.classList.contains('active') !== isJ) b.classList.toggle('active', isJ);
        });
        renderJournalIntoActiveCard(false);
      }
    } finally {
      updatingCr = false;
    }
  }

  function installObservers() {
    if (observersInstalled || typeof MutationObserver !== 'function') return;
    observersInstalled = true;

    const hookTarget = () => {
      const lo = document.getElementById('ts-lo-overlay');
      if (lo && !obsEvents) {
        obsEvents = new MutationObserver(() => {
          if (updatingEv) return;
          if (lo.style.display !== 'none') refreshEventsCard();
        });
        obsEvents.observe(lo, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] });
      }
      const al = document.getElementById('ts-al-overlay');
      if (al && !obsAlliance) {
        obsAlliance = new MutationObserver(() => {
          if (updatingAl) return;
          if (al.style.display !== 'none') refreshAllianceCard();
        });
        obsAlliance.observe(al, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] });
      }
      const cr = document.getElementById('ts-cr-overlay');
      if (cr && !obsCronicas) {
        obsCronicas = new MutationObserver(() => {
          if (updatingCr) return;
          if (cr.style.display !== 'none') enhanceCronicasOverlay();
        });
        obsCronicas.observe(cr, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] });
      }
      updateEventBadgeDot();
      updateAllianceBadgeDot();
    };

    hookTarget();
    const bodyObs = new MutationObserver(hookTarget);
    if (document.body) bodyObs.observe(document.body, { childList: true });

    if (!uiTickTimer) {
      uiTickTimer = setInterval(() => {
        const now = Date.now();
        tickCaravan(now);
        tickRallies(now);
        const lo = document.getElementById('ts-lo-overlay');
        if (lo && lo.style.display !== 'none') refreshEventsCard();
        const al = document.getElementById('ts-al-overlay');
        if (al && al.style.display !== 'none') refreshAllianceCard();
      }, 1000);
    }
  }

  function init() {
    loadState();
    injectStyles();
    installObservers();
  }

  window.TDS_WORLD_RPG = {
    __v1: true,
    RPG_KEY,
    BOSS_DEFS,
    CARAVAN_ROUTE,
    getState: () => state,
    classifyTarget,
    getAffinityInfo,
    getHeroLevelInfo,
    awardHeroXp,
    spawnCaravan,
    getCaravanState,
    tickCaravan,
    markCaravanIntercept,
    resolveCaravanIntercept,
    addChests,
    openMysteryChest,
    getBossState,
    applyBossDamage,
    startBossRally,
    launchBossRallyNow,
    tickRallies,
    getActiveRallyCount,
    recordJournal,
    getJournal,
    refreshEventsCard,
    refreshAllianceCard,
    enhanceCronicasOverlay,
    openJournal: () => {
      journalTabActive = true;
      const btn = document.getElementById('ts-cr-btn');
      if (btn) btn.click();
      setTimeout(enhanceCronicasOverlay, 60);
    }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
