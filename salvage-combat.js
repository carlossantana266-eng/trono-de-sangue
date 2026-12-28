(function () {
  'use strict';

  if (window.__TDS_SALVAGE_COMBAT_LOADED__) return;
  window.__TDS_SALVAGE_COMBAT_LOADED__ = true;

  const SAVE_KEY = 'trono_de_sangue_v2';
  const EXTRAS_KEY = 'trono_extras_v1';
  const SALVAGE_KEY = 'trono_espolios_v1';
  const COMBAT_KEY = 'trono_combate_v1';
  const MAX_MARCH_HEROES = 3;
  const MAX_HISTORY = 5;
  const BASE_YARD_CAP = 20;
  const RES_KEYS = ['gold', 'food', 'wood', 'stone', 'iron'];
  const RES_META = {
    gold: { label: 'Ouro', icon: '🪙' },
    food: { label: 'Comida', icon: '🌾' },
    wood: { label: 'Madeira', icon: '🪵' },
    stone: { label: 'Pedra', icon: '🪨' },
    iron: { label: 'Ferro', icon: '⛓️' }
  };
  const SLOTS = ['Arma', 'Armadura', 'Cerco', 'Relíquia'];
  const SLOT_ICONS = {
    Arma: '⚔️',
    Armadura: '🛡️',
    Cerco: '⚙️',
    'Relíquia': '👑'
  };
  const RARITY_META = {
    comum: { label: 'Comum', color: '#cbd5e1', bg: 'rgba(148,163,184,0.14)', border: '#64748b' },
    raro: { label: 'Raro', color: '#93c5fd', bg: 'rgba(59,130,246,0.16)', border: '#3b82f6' },
    epico: { label: 'Épico', color: '#e9d5ff', bg: 'rgba(168,85,247,0.18)', border: '#a855f7' }
  };

  // Espelho do catálogo de espólios da Fase 1 para gerar recompensas compatíveis com o Pátio
  const ITEM_CATALOG = [
    { id: 'espada_quebrada', name: 'Espada Quebrada', restoredName: 'Lâmina Temperada', icon: '🗡️', rarity: 'comum', slot: 'Arma' },
    { id: 'armadura_enferrujada', name: 'Armadura Enferrujada', restoredName: 'Cota Reforçada', icon: '🦺', rarity: 'comum', slot: 'Armadura' },
    { id: 'escudo_lascado', name: 'Escudo Lascado', restoredName: 'Broquel do Vale', icon: '🛡️', rarity: 'comum', slot: 'Armadura' },
    { id: 'carroca_saque', name: 'Carroça Abandonada', restoredName: 'Furgão de Suprimentos', icon: '🛒', rarity: 'comum', slot: 'Cerco' },
    { id: 'roda_catapulta', name: 'Roda de Catapulta', restoredName: 'Eixo de Cerco', icon: '⚙️', rarity: 'raro', slot: 'Cerco' },
    { id: 'elmo_cavaleiro', name: 'Elmo de Cavaleiro', restoredName: 'Elmo da Guarda', icon: '🪖', rarity: 'raro', slot: 'Armadura' },
    { id: 'estandarte_rasgado', name: 'Estandarte Rasgado', restoredName: 'Flâmula Real', icon: '🚩', rarity: 'raro', slot: 'Relíquia' },
    { id: 'arco_balista', name: 'Arco de Balista', restoredName: 'Balista de Torre', icon: '🏹', rarity: 'raro', slot: 'Arma' },
    { id: 'reliquia_real', name: 'Relíquia Real', restoredName: 'Insígnia da Coroa', icon: '👑', rarity: 'epico', slot: 'Relíquia' },
    { id: 'nucleo_forja', name: 'Núcleo da Forja Antiga', restoredName: 'Talismã de Brasa', icon: '💎', rarity: 'epico', slot: 'Arma' },
    { id: 'coroa_partida', name: 'Coroa Partida', restoredName: 'Diadema Soberano', icon: '⚜️', rarity: 'epico', slot: 'Relíquia' }
  ];
  const ITEM_BY_ID = Object.create(null);
  ITEM_CATALOG.forEach((it) => { ITEM_BY_ID[it.id] = it; });

  // Atributos de combate atribuídos às peças restauradas da Fase 1 (sem alterar trono_espolios_v1)
  const GEAR_STATS = {
    espada_quebrada: { atk: 4, def: 1, spd: 2, loot: 0 },
    armadura_enferrujada: { atk: 1, def: 6, spd: 0, loot: 2 },
    escudo_lascado: { atk: 0, def: 8, spd: 0, loot: 2 },
    carroca_saque: { atk: 0, def: 2, spd: 5, loot: 8 },
    roda_catapulta: { atk: 8, def: 3, spd: 4, loot: 6 },
    elmo_cavaleiro: { atk: 3, def: 12, spd: 2, loot: 4 },
    estandarte_rasgado: { atk: 4, def: 4, spd: 6, loot: 10 },
    arco_balista: { atk: 12, def: 1, spd: 4, loot: 2 },
    reliquia_real: { atk: 12, def: 10, spd: 8, loot: 18 },
    nucleo_forja: { atk: 18, def: 4, spd: 5, loot: 8 },
    coroa_partida: { atk: 10, def: 12, spd: 10, loot: 22 }
  };

  // Elenco integrado com os 3 heróis nativos de game.js + 2 capitães da Guilda para marcha completa desde o início
  const HERO_ROSTER = [
    {
      id: 'aldric',
      name: 'Sir Aldric, o Baluarte',
      short: 'Sir Aldric',
      icon: '⚔️',
      role: 'Guardião',
      specialty: 'infantry',
      native: true,
      alwaysUnlocked: true,
      unlockHint: 'Herói inicial da Cidadela',
      base: { atk: 15, def: 12, spd: 10, loot: 0 }
    },
    {
      id: 'rowan',
      name: 'Sargento Rowan, Lança Rubra',
      short: 'Rowan',
      icon: '🐎',
      role: 'Capitão de Flanco',
      specialty: 'cavalry',
      native: false,
      alwaysUnlocked: true,
      unlockHint: 'Capitão da Guilda',
      base: { atk: 10, def: 6, spd: 20, loot: 5 }
    },
    {
      id: 'mirella',
      name: 'Dama Mirella, Mestre de Cerco',
      short: 'Mirella',
      icon: '🏹',
      role: 'Engenheira',
      specialty: 'archers',
      native: false,
      alwaysUnlocked: true,
      unlockHint: 'Capitã da Guilda',
      base: { atk: 12, def: 4, spd: 8, loot: 12 }
    },
    {
      id: 'lyra',
      name: 'Lady Lyra, Caçadora',
      short: 'Lady Lyra',
      icon: '🎯',
      role: 'Batedora Real',
      specialty: 'archers',
      native: true,
      alwaysUnlocked: false,
      unlockHint: 'Desbloqueie na aba Mundo (90 Ouro)',
      base: { atk: 10, def: 8, spd: 16, loot: 35 }
    },
    {
      id: 'kaelen',
      name: 'Lorde Kaelen, Sangue Frio',
      short: 'Lorde Kaelen',
      icon: '🩸',
      role: 'Assalto Real',
      specialty: 'cavalry',
      native: true,
      alwaysUnlocked: false,
      unlockHint: 'Desbloqueie na aba Mundo (180 Ouro)',
      base: { atk: 35, def: 10, spd: 22, loot: 20 }
    }
  ];
  const HERO_BY_ID = Object.create(null);
  HERO_ROSTER.forEach((h) => { HERO_BY_ID[h.id] = h; });

  // As 3 classes táticas (triângulo pedra-papel-tesoura)
  const TROOP_CLASSES = [
    {
      id: 'infantry',
      name: 'Infantaria',
      role: 'Linha de Frente',
      icon: '🛡️',
      atk: 12,
      def: 18,
      spd: 10,
      escort: 6,
      beats: 'archers',
      weakTo: 'cavalry',
      desc: 'Absorve dano e vence Arqueiros / Cerco.'
    },
    {
      id: 'cavalry',
      name: 'Cavalaria',
      role: 'Flanco Veloz',
      icon: '🐎',
      atk: 26,
      def: 14,
      spd: 22,
      escort: 4,
      beats: 'infantry',
      weakTo: 'archers',
      desc: 'Alta velocidade e vence Infantaria.'
    },
    {
      id: 'archers',
      name: 'Arqueiros / Cerco',
      role: 'Retaguarda',
      icon: '🏹',
      atk: 22,
      def: 8,
      spd: 12,
      escort: 4,
      beats: 'cavalry',
      weakTo: 'infantry',
      desc: 'Alto dano à distância e vence Cavalaria.'
    }
  ];
  const CLASS_BY_ID = Object.create(null);
  TROOP_CLASSES.forEach((c) => { CLASS_BY_ID[c.id] = c; });

  const RAID_TARGETS = [
    {
      id: 'saqueadores',
      name: 'Acampamento de Saqueadores',
      icon: '⛺',
      tier: 'Fácil',
      desc: 'Atiradores emboscados na estrada velha. Infantaria atravessa as flechas.',
      enemyPower: 260,
      enemyComp: { infantry: 20, cavalry: 20, archers: 60 },
      cooldownSec: 30,
      minItems: 1,
      maxItems: 2,
      odds: { comum: 72, raro: 24, epico: 4 },
      reward: { gold: 55, food: 95, wood: 85, stone: 50, iron: 45 }
    },
    {
      id: 'patrulha_ponte',
      name: 'Patrulha da Ponte Velha',
      icon: '🌉',
      tier: 'Médio',
      desc: 'Falange de escudeiros fechando a travessia. Cavalaria rompe a linha.',
      enemyPower: 520,
      enemyComp: { infantry: 60, cavalry: 20, archers: 20 },
      cooldownSec: 45,
      minItems: 2,
      maxItems: 2,
      odds: { comum: 55, raro: 35, epico: 10 },
      reward: { gold: 95, food: 130, wood: 120, stone: 95, iron: 90 }
    },
    {
      id: 'caravana_blindada',
      name: 'Caravana Blindada',
      icon: '🛡️',
      tier: 'Médio-Alto',
      desc: 'Escolta montada carregando cofres e peças. Arqueiros / Cerco abatem os flancos.',
      enemyPower: 860,
      enemyComp: { infantry: 20, cavalry: 60, archers: 20 },
      cooldownSec: 60,
      minItems: 2,
      maxItems: 3,
      odds: { comum: 38, raro: 46, epico: 16 },
      reward: { gold: 160, food: 180, wood: 160, stone: 150, iron: 145 }
    },
    {
      id: 'fortaleza_ruinas',
      name: 'Fortaleza em Ruínas',
      icon: '🏚️',
      tier: 'Difícil',
      desc: 'Guarnição disciplinada com torres de cerco e cavaleiros de guarda.',
      enemyPower: 1450,
      enemyComp: { infantry: 35, cavalry: 30, archers: 35 },
      cooldownSec: 90,
      minItems: 3,
      maxItems: 3,
      odds: { comum: 24, raro: 48, epico: 28 },
      reward: { gold: 260, food: 260, wood: 240, stone: 230, iron: 220 }
    },
    {
      id: 'bastilha_ferro',
      name: 'Bastilha do Senhor de Ferro',
      icon: '🏰',
      tier: 'Épico',
      desc: 'Reduto de elite repleto de armas antigas e relíquias da Coroa.',
      enemyPower: 2350,
      enemyComp: { infantry: 34, cavalry: 38, archers: 28 },
      cooldownSec: 150,
      minItems: 3,
      maxItems: 4,
      odds: { comum: 12, raro: 46, epico: 42 },
      reward: { gold: 420, food: 380, wood: 350, stone: 340, iron: 360 }
    }
  ];
  const TARGET_BY_ID = Object.create(null);
  RAID_TARGETS.forEach((t) => { TARGET_BY_ID[t.id] = t; });

  const origSetItem = Storage.prototype.setItem;

  // ===== Estado Persistente =====
  function defaultState() {
    return {
      version: 1,
      equipped: {}, // { heroId: { Arma: uid, Armadura: uid, Cerco: uid, Relíquia: uid } }
      formation: {
        heroes: ['aldric', 'rowan', 'mirella'],
        troops: null // null = usa toda a tropa disponível; objeto = seleção manual
      },
      cooldowns: {}, // { targetId: epochMs }
      pendingResources: { gold: 0, food: 0, wood: 0, stone: 0, iron: 0 },
      pendingYard: [], // [{ id, itemId, rolledAt }]
      lastReport: null,
      history: [],
      stats: { battlesWon: 0, battlesLost: 0, lootDropped: 0 },
      nextDropId: 1
    };
  }

  function safeInt(v, fallback, minVal) {
    const n = Math.floor(Number(v));
    if (!Number.isFinite(n)) return fallback;
    return minVal !== undefined ? Math.max(minVal, n) : n;
  }

  function loadState() {
    const def = defaultState();
    try {
      const raw = localStorage.getItem(COMBAT_KEY);
      if (!raw) return def;
      const p = JSON.parse(raw);
      if (!p || typeof p !== 'object') return def;

      const equipped = {};
      const usedUids = new Set();
      if (p.equipped && typeof p.equipped === 'object') {
        Object.keys(p.equipped).forEach((hid) => {
          if (!HERO_BY_ID[hid] || !p.equipped[hid] || typeof p.equipped[hid] !== 'object') return;
          const slotMap = {};
          SLOTS.forEach((sl) => {
            const uid = safeInt(p.equipped[hid][sl], 0, 0);
            if (uid > 0 && !usedUids.has(uid)) {
              usedUids.add(uid);
              slotMap[sl] = uid;
            }
          });
          if (Object.keys(slotMap).length) equipped[hid] = slotMap;
        });
      }

      const rawHeroes = p.formation && Array.isArray(p.formation.heroes) ? p.formation.heroes : def.formation.heroes;
      const heroes = [];
      rawHeroes.forEach((hid) => {
        if (HERO_BY_ID[hid] && heroes.indexOf(hid) === -1 && heroes.length < MAX_MARCH_HEROES) {
          heroes.push(hid);
        }
      });

      let troops = null;
      if (p.formation && p.formation.troops && typeof p.formation.troops === 'object') {
        troops = {
          infantry: safeInt(p.formation.troops.infantry, 0, 0),
          cavalry: safeInt(p.formation.troops.cavalry, 0, 0),
          archers: safeInt(p.formation.troops.archers, 0, 0)
        };
      }

      const cooldowns = {};
      if (p.cooldowns && typeof p.cooldowns === 'object') {
        Object.keys(p.cooldowns).forEach((tid) => {
          if (TARGET_BY_ID[tid]) {
            const until = safeInt(p.cooldowns[tid], 0, 0);
            if (until > 0) cooldowns[tid] = until;
          }
        });
      }

      const pendingResources = { gold: 0, food: 0, wood: 0, stone: 0, iron: 0 };
      if (p.pendingResources && typeof p.pendingResources === 'object') {
        RES_KEYS.forEach((k) => { pendingResources[k] = safeInt(p.pendingResources[k], 0); });
      }

      const pendingYard = Array.isArray(p.pendingYard)
        ? p.pendingYard
          .filter((x) => x && ITEM_BY_ID[x.itemId])
          .map((x) => ({
            id: safeInt(x.id, 0, 0),
            itemId: x.itemId,
            rolledAt: safeInt(x.rolledAt, Date.now(), 0)
          }))
        : [];

      const history = Array.isArray(p.history) ? p.history.slice(0, MAX_HISTORY) : [];
      const lastReport = p.lastReport && typeof p.lastReport === 'object' ? p.lastReport : null;

      return {
        version: 1,
        equipped,
        formation: { heroes: heroes.length ? heroes : ['aldric'], troops },
        cooldowns,
        pendingResources,
        pendingYard,
        lastReport,
        history,
        stats: {
          battlesWon: safeInt(p.stats && p.stats.battlesWon, 0, 0),
          battlesLost: safeInt(p.stats && p.stats.battlesLost, 0, 0),
          lootDropped: safeInt(p.stats && p.stats.lootDropped, 0, 0)
        },
        nextDropId: safeInt(p.nextDropId, 1, 1)
      };
    } catch (_) {
      return def;
    }
  }

  let combat = loadState();
  let activeCombatTab = null; // null | 'herois' | 'batalha'
  let selectedHeroId = 'aldric';
  let selectedSlot = 'Arma';
  let selectedTargetId = 'saqueadores';
  let observer = null;
  let isPatching = false;
  let toastTimer = null;
  let tickTimer = null;

  function saveCombat() {
    try {
      origSetItem.call(localStorage, COMBAT_KEY, JSON.stringify(combat));
    } catch (_) {}
  }

  // ===== Leitura Segura dos Saves Existentes =====
  function readJson(key) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function readSalvageState() {
    if (window.TDSSalvage && typeof window.TDSSalvage.getState === 'function') {
      try {
        const s = window.TDSSalvage.getState();
        if (s && typeof s === 'object') return s;
      } catch (_) {}
    }
    return readJson(SALVAGE_KEY);
  }

  function getGameSave() {
    return readJson(SAVE_KEY);
  }

  function getExtrasSave() {
    return readJson(EXTRAS_KEY);
  }

  function getPhase1Equipment() {
    const sv = readSalvageState();
    const list = sv && Array.isArray(sv.equipment) ? sv.equipment : [];
    return list
      .filter((eq) => eq && safeInt(eq.uid, 0, 0) > 0 && SLOTS.indexOf(eq.slot) !== -1)
      .map((eq) => {
        const uid = safeInt(eq.uid, 0, 0);
        const rarity = RARITY_META[eq.rarity] ? eq.rarity : 'comum';
        const base = GEAR_STATS[eq.itemId] || null;
        const rarityMult = rarity === 'epico' ? 3 : (rarity === 'raro' ? 2 : 1);
        const stats = base
          ? {
            atk: Math.max(base.atk, safeInt(eq.atkPct, 0, 0)),
            def: base.def,
            spd: base.spd,
            loot: Math.max(base.loot, safeInt(eq.prodPct, 0, 0) * 2)
          }
          : {
            atk: Math.max(1, safeInt(eq.atkPct, 0, 0) * 2),
            def: eq.slot === 'Armadura' ? rarityMult * 4 : rarityMult,
            spd: eq.slot === 'Cerco' || eq.slot === 'Relíquia' ? rarityMult * 2 : 1,
            loot: Math.max(0, safeInt(eq.prodPct, 0, 0) * 2)
          };
        return {
          uid,
          itemId: String(eq.itemId || ''),
          name: String(eq.name || (ITEM_BY_ID[eq.itemId] ? ITEM_BY_ID[eq.itemId].restoredName : 'Peça Restaurada')),
          icon: String(eq.icon || SLOT_ICONS[eq.slot] || '⚒️'),
          slot: eq.slot,
          rarity,
          stats
        };
      });
  }

  function getEquipmentByUid(list, uid) {
    for (let i = 0; i < list.length; i++) {
      if (list[i].uid === uid) return list[i];
    }
    return null;
  }

  function findOwnerOfUid(uid) {
    const hids = Object.keys(combat.equipped);
    for (let i = 0; i < hids.length; i++) {
      const hid = hids[i];
      const map = combat.equipped[hid];
      if (!map) continue;
      for (let j = 0; j < SLOTS.length; j++) {
        if (map[SLOTS[j]] === uid) return { heroId: hid, slot: SLOTS[j] };
      }
    }
    return null;
  }

  function pruneStaleEquipment(equipList) {
    const valid = new Set(equipList.map((e) => e.uid));
    let changed = false;
    Object.keys(combat.equipped).forEach((hid) => {
      const map = combat.equipped[hid];
      if (!map) return;
      SLOTS.forEach((sl) => {
        if (map[sl] && !valid.has(map[sl])) {
          delete map[sl];
          changed = true;
        }
      });
      if (!Object.keys(map).length) {
        delete combat.equipped[hid];
        changed = true;
      }
    });
    if (changed) saveCombat();
  }

  function isHeroUnlocked(hero) {
    if (hero.alwaysUnlocked) return true;
    const save = getGameSave();
    const list = save && Array.isArray(save.unlockedHeroes) ? save.unlockedHeroes : [];
    return list.indexOf(hero.id) !== -1;
  }

  function getHeroExtraMeta(heroId) {
    const ex = getExtrasSave();
    const lv = ex && ex.heroLevels ? Math.max(1, safeInt(ex.heroLevels[heroId], 1, 1)) : 1;
    const stars = ex && ex.heroStars ? Math.max(0, safeInt(ex.heroStars[heroId], 0, 0)) : 0;
    const extraAtkDef = Math.min(25, (lv - 1)) + Math.min(20, stars * 3);
    return { lv, stars, extraAtkDef };
  }

  function getHeroTotalStats(heroId, equipList) {
    const hero = HERO_BY_ID[heroId];
    if (!hero) return { atk: 0, def: 0, spd: 0, loot: 0, eqCount: 0, lv: 1, stars: 0 };
    const extra = getHeroExtraMeta(heroId);
    const total = {
      atk: hero.base.atk + extra.extraAtkDef,
      def: hero.base.def + extra.extraAtkDef,
      spd: hero.base.spd,
      loot: hero.base.loot,
      eqCount: 0,
      lv: extra.lv,
      stars: extra.stars
    };
    const slotMap = combat.equipped[heroId] || {};
    SLOTS.forEach((sl) => {
      const uid = slotMap[sl];
      if (!uid) return;
      const eq = getEquipmentByUid(equipList, uid);
      if (!eq) return;
      total.atk += eq.stats.atk;
      total.def += eq.stats.def;
      total.spd += eq.stats.spd;
      total.loot += eq.stats.loot;
      total.eqCount += 1;
    });
    return total;
  }

  function getAvailableTroops() {
    const save = getGameSave();
    const raw = save && save.troops && typeof save.troops === 'object' ? save.troops : {};
    const game = {
      infantry: safeInt(raw.infantry, 0, 0),
      cavalry: safeInt(raw.cavalry, 0, 0),
      archers: safeInt(raw.archers, 0, 0)
    };
    const total = {};
    TROOP_CLASSES.forEach((c) => {
      total[c.id] = game[c.id] + c.escort;
    });
    return { game, total };
  }

  function getMarchTroops() {
    const avail = getAvailableTroops().total;
    if (!combat.formation.troops) return Object.assign({}, avail);
    const out = {};
    TROOP_CLASSES.forEach((c) => {
      out[c.id] = Math.min(avail[c.id], Math.max(0, safeInt(combat.formation.troops[c.id], avail[c.id], 0)));
    });
    return out;
  }

  function getActiveMarchHeroes() {
    const list = [];
    combat.formation.heroes.forEach((hid) => {
      const h = HERO_BY_ID[hid];
      if (h && isHeroUnlocked(h) && list.indexOf(hid) === -1 && list.length < MAX_MARCH_HEROES) {
        list.push(hid);
      }
    });
    if (!list.length) list.push('aldric');
    return list;
  }

  // ===== Cálculo de Poder e Vantagem Tática =====
  function classAdvantageMult(attackerClass, defenderClass) {
    const meta = CLASS_BY_ID[attackerClass];
    if (!meta) return 1;
    if (meta.beats === defenderClass) return 1.3;
    if (meta.weakTo === defenderClass) return 0.78;
    return 1;
  }

  function computeMarchMetrics(targetId, equipList) {
    const target = TARGET_BY_ID[targetId] || RAID_TARGETS[0];
    const marchHeroes = getActiveMarchHeroes();
    const troops = getMarchTroops();
    const troopTotal = troops.infantry + troops.cavalry + troops.archers;

    const bonuses = { atk: 0, def: 0, spd: 0, loot: 0 };
    const specBoost = { infantry: 0, cavalry: 0, archers: 0 };
    let eqAtk = 0;
    let eqDef = 0;
    let eqSpd = 0;
    let eqLoot = 0;

    marchHeroes.forEach((hid) => {
      const hs = getHeroTotalStats(hid, equipList);
      bonuses.atk += hs.atk;
      bonuses.def += hs.def;
      bonuses.spd += hs.spd;
      bonuses.loot += hs.loot;
      const hero = HERO_BY_ID[hid];
      if (hero && specBoost[hero.specialty] !== undefined) specBoost[hero.specialty] += 8;
      const slotMap = combat.equipped[hid] || {};
      SLOTS.forEach((sl) => {
        const eq = slotMap[sl] ? getEquipmentByUid(equipList, slotMap[sl]) : null;
        if (!eq) return;
        eqAtk += eq.stats.atk;
        eqDef += eq.stats.def;
        eqSpd += eq.stats.spd;
        eqLoot += eq.stats.loot;
      });
    });

    let rawAtk = 0;
    let rawDef = 0;
    let weightedSpd = 0;
    let weightedCounter = 0;
    const enemyTotal = Math.max(1, target.enemyComp.infantry + target.enemyComp.cavalry + target.enemyComp.archers);

    TROOP_CLASSES.forEach((c) => {
      const count = troops[c.id];
      if (count <= 0) return;
      const specMult = 1 + specBoost[c.id] / 100;
      rawAtk += count * c.atk * specMult;
      rawDef += count * c.def * specMult;
      weightedSpd += count * c.spd;

      let vsEnemy = 0;
      TROOP_CLASSES.forEach((ec) => {
        const share = target.enemyComp[ec.id] / enemyTotal;
        vsEnemy += share * classAdvantageMult(c.id, ec.id);
      });
      weightedCounter += (count / Math.max(1, troopTotal)) * vsEnemy;
    });

    const totalAtk = rawAtk * (1 + bonuses.atk / 100);
    const totalDef = rawDef * (1 + bonuses.def / 100);
    const basePower = Math.round(totalAtk * 0.62 + totalDef * 0.38);
    const counterMult = troopTotal > 0 ? weightedCounter : 1;
    const effectivePower = Math.round(basePower * counterMult);
    const avgSpd = troopTotal > 0 ? weightedSpd / troopTotal : 0;
    const marchSpeed = Math.round(avgSpd * (1 + bonuses.spd / 100) * 10) / 10;
    const ratio = target.enemyPower > 0 ? effectivePower / target.enemyPower : 1;
    const cdReduction = Math.min(0.45, bonuses.spd * 0.008);
    const effectiveCdSec = Math.max(15, Math.round(target.cooldownSec * (1 - cdReduction)));

    let verdict = 'Alto Risco';
    let verdictColor = '#fca5a5';
    if (troopTotal === 0) {
      verdict = 'Sem Tropas';
      verdictColor = '#fca5a5';
    } else if (ratio >= 1.15) {
      verdict = 'Vitória Provável';
      verdictColor = '#86efac';
    } else if (ratio >= 0.9) {
      verdict = 'Batalha Equilibrada';
      verdictColor = '#fde68a';
    }

    return {
      target,
      marchHeroes,
      troops,
      troopTotal,
      bonuses,
      eqStats: { atk: eqAtk, def: eqDef, spd: eqSpd, loot: eqLoot },
      specBoost,
      totalAtk: Math.round(totalAtk),
      totalDef: Math.round(totalDef),
      basePower,
      counterMult,
      counterPct: Math.round((counterMult - 1) * 100),
      effectivePower,
      marchSpeed,
      ratio,
      effectiveCdSec,
      verdict,
      verdictColor
    };
  }

  function getBestCounterTip(target) {
    let bestClass = 'infantry';
    let bestScore = -1;
    TROOP_CLASSES.forEach((c) => {
      const score =
        target.enemyComp.infantry * classAdvantageMult(c.id, 'infantry') +
        target.enemyComp.cavalry * classAdvantageMult(c.id, 'cavalry') +
        target.enemyComp.archers * classAdvantageMult(c.id, 'archers');
      if (score > bestScore) {
        bestScore = score;
        bestClass = c.id;
      }
    });
    return CLASS_BY_ID[bestClass];
  }

  function getDominantPlayerClass(troops) {
    let best = 'infantry';
    let maxVal = -1;
    TROOP_CLASSES.forEach((c) => {
      if (troops[c.id] > maxVal) {
        maxVal = troops[c.id];
        best = c.id;
      }
    });
    return CLASS_BY_ID[best];
  }

  // ===== Ações de Equipamento & Formação =====
  function equipPiece(heroId, slot, uid) {
    const hero = HERO_BY_ID[heroId];
    if (!hero || !isHeroUnlocked(hero)) {
      showToast('Desbloqueie este herói primeiro na aba Mundo.', true);
      return;
    }
    const equipList = getPhase1Equipment();
    const piece = getEquipmentByUid(equipList, uid);
    if (!piece || piece.slot !== slot) {
      showToast('Peça não encontrada no inventário da Fase 1.', true);
      return;
    }

    // Remove do dono anterior se estiver equipada em outro herói
    const prevOwner = findOwnerOfUid(uid);
    let swappedFrom = null;
    if (prevOwner) {
      if (prevOwner.heroId === heroId && prevOwner.slot === slot) return;
      if (combat.equipped[prevOwner.heroId]) {
        delete combat.equipped[prevOwner.heroId][prevOwner.slot];
        if (!Object.keys(combat.equipped[prevOwner.heroId]).length) {
          delete combat.equipped[prevOwner.heroId];
        }
      }
      swappedFrom = HERO_BY_ID[prevOwner.heroId] ? HERO_BY_ID[prevOwner.heroId].short : prevOwner.heroId;
    }

    if (!combat.equipped[heroId]) combat.equipped[heroId] = {};
    combat.equipped[heroId][slot] = uid;
    saveCombat();
    playSfx('ok');
    showToast(
      swappedFrom
        ? piece.icon + ' ' + piece.name + ' transferida de ' + swappedFrom + ' para ' + hero.short + '!'
        : piece.icon + ' ' + piece.name + ' equipada em ' + hero.short + '!'
    );
    render();
  }

  function unequipSlot(heroId, slot) {
    if (!combat.equipped[heroId] || !combat.equipped[heroId][slot]) return;
    delete combat.equipped[heroId][slot];
    if (!Object.keys(combat.equipped[heroId]).length) delete combat.equipped[heroId];
    saveCombat();
    playSfx('ok');
    showToast('Peça desequipada de ' + (HERO_BY_ID[heroId] ? HERO_BY_ID[heroId].short : heroId) + '.');
    render();
  }

  function toggleHeroInMarch(heroId) {
    const hero = HERO_BY_ID[heroId];
    if (!hero || !isHeroUnlocked(hero)) {
      showToast('Desbloqueie ' + (hero ? hero.short : 'este herói') + ' na aba Mundo.', true);
      return;
    }
    const cur = getActiveMarchHeroes();
    const idx = cur.indexOf(heroId);
    if (idx !== -1) {
      if (cur.length <= 1) {
        showToast('A marcha precisa de pelo menos 1 herói líder.', true);
        return;
      }
      cur.splice(idx, 1);
    } else {
      if (cur.length >= MAX_MARCH_HEROES) {
        showToast('Limite de 3 heróis por marcha. Remova um antes de adicionar.', true);
        return;
      }
      cur.push(heroId);
    }
    combat.formation.heroes = cur;
    saveCombat();
    render();
  }

  function adjustMarchTroop(classId, delta) {
    const avail = getAvailableTroops().total;
    const cur = getMarchTroops();
    cur[classId] = Math.min(avail[classId], Math.max(0, cur[classId] + delta));
    combat.formation.troops = cur;
    saveCombat();
    render();
  }

  function applyTroopPreset(kind) {
    const avail = getAvailableTroops().total;
    if (kind === 'all') {
      combat.formation.troops = null;
    } else if (kind === 'focus') {
      const target = TARGET_BY_ID[selectedTargetId] || RAID_TARGETS[0];
      const counter = getBestCounterTip(target);
      const next = {};
      TROOP_CLASSES.forEach((c) => {
        next[c.id] = c.id === counter.id ? avail[c.id] : Math.max(0, Math.round(avail[c.id] * 0.45));
      });
      if (next.infantry + next.cavalry + next.archers === 0) next[counter.id] = avail[counter.id];
      combat.formation.troops = next;
    } else if (kind === 'clear_min') {
      combat.formation.troops = { infantry: Math.min(avail.infantry, 3), cavalry: 0, archers: 0 };
    }
    saveCombat();
    render();
  }

  // ===== Simulação & Resolução de Combate =====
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

  function launchBattle(targetId) {
    const target = TARGET_BY_ID[targetId];
    if (!target) return;
    const now = Date.now();
    const cdUntil = safeInt(combat.cooldowns[target.id], 0, 0);
    if (now < cdUntil) {
      showToast('Marcha descansando! Aguarde ' + formatDuration(cdUntil - now) + '.', true);
      return;
    }

    const equipList = getPhase1Equipment();
    pruneStaleEquipment(equipList);
    const m = computeMarchMetrics(target.id, equipList);
    if (m.troopTotal <= 0) {
      showToast('Selecione ao menos 1 tropa para iniciar a incursão.', true);
      return;
    }

    // Semente tática leve (±10% de variação de campo)
    const swing = 0.92 + Math.random() * 0.16;
    const finalRatio = m.ratio * swing;
    const won = finalRatio >= 0.92;
    const closeWin = won && finalRatio < 1.12;

    const tipClass = getBestCounterTip(target);
    const domClass = getDominantPlayerClass(m.troops);

    // 3 Rounds táticos visuais
    const r1Edge = Math.min(100, Math.max(20, Math.round(50 + (m.marchSpeed - 14) * 1.4 + (m.eqStats.spd * 0.6))));
    const r2Edge = Math.min(100, Math.max(15, Math.round(50 + m.counterPct * 1.5)));
    const r3Edge = Math.min(100, Math.max(15, Math.round(finalRatio * 52)));
    const rounds = [
      {
        title: '1. Vanguarda & Iniciativa',
        pct: r1Edge,
        text: 'Vel. ' + m.marchSpeed + ' (+' + m.bonuses.spd + '% heróis/peças) — ' +
          (r1Edge >= 55 ? 'Sua força tomou o terreno elevado primeiro!' : 'O inimigo preparou barricadas antes do choque.')
      },
      {
        title: '2. Choque de Classes',
        pct: r2Edge,
        text: m.counterPct > 3
          ? domClass.icon + ' ' + domClass.name + ' explorou vantagem tática (+' + m.counterPct + '% poder)!'
          : (m.counterPct < -3
            ? 'Formação sofreu contra-ataque (' + m.counterPct + '%). Prefira ' + tipClass.name + '.'
            : 'Duelo equilibrado entre as três classes de tropas.')
      },
      {
        title: '3. Investida dos Heróis',
        pct: r3Edge,
        text: won
          ? (closeWin ? 'Vitória apertada! Equipamentos restaurados decidiram o desfecho.' : 'Vitória esmagadora! Inimigos recuaram abandonando os espólios.')
          : 'A guarda recuou em ordem. Equipe peças melhores ou ajuste as classes.'
      }
    ];

    // Herói destaque (maior soma de atributos + equipamento)
    let mvpHero = HERO_BY_ID[m.marchHeroes[0]];
    let mvpScore = -1;
    m.marchHeroes.forEach((hid) => {
      const s = getHeroTotalStats(hid, equipList);
      const sc = s.atk + s.def + s.spd + s.loot;
      if (sc > mvpScore) { mvpScore = sc; mvpHero = HERO_BY_ID[hid]; }
    });

    // Baixas apenas narrativas/fadiga (não apaga tropas reais do save principal)
    const fatiguePct = won ? Math.max(5, Math.min(28, Math.round(24 / Math.max(0.8, finalRatio)))) : Math.min(45, Math.max(25, Math.round(35 / Math.max(0.6, finalRatio))));

    const resGain = {};
    const lootItems = [];
    if (won) {
      const lootMult = (closeWin ? 0.9 : 1) * (1 + m.bonuses.loot / 100);
      RES_KEYS.forEach((k) => {
        const base = safeInt(target.reward[k], 0, 0);
        if (base > 0) resGain[k] = Math.round(base * lootMult);
      });
      const count = target.minItems + Math.floor(Math.random() * (target.maxItems - target.minItems + 1));
      for (let i = 0; i < count; i++) {
        const rarity = rollRarity(target.odds);
        const item = pickItemByRarity(rarity);
        const drop = { id: combat.nextDropId++, itemId: item.id, rolledAt: now };
        combat.pendingYard.push(drop);
        lootItems.push({ itemId: item.id, name: item.name, icon: item.icon, rarity: item.rarity });
      }
      RES_KEYS.forEach((k) => {
        if (resGain[k]) combat.pendingResources[k] = safeInt(combat.pendingResources[k], 0) + resGain[k];
      });
      combat.stats.battlesWon += 1;
      combat.stats.lootDropped += lootItems.length;
    } else {
      RES_KEYS.forEach((k) => {
        const base = safeInt(target.reward[k], 0, 0);
        if (base > 0) {
          const cons = Math.max(5, Math.round(base * 0.15));
          resGain[k] = cons;
          combat.pendingResources[k] = safeInt(combat.pendingResources[k], 0) + cons;
        }
      });
      combat.stats.battlesLost += 1;
    }

    combat.cooldowns[target.id] = now + m.effectiveCdSec * 1000;

    const report = {
      at: now,
      targetId: target.id,
      targetName: target.name,
      targetIcon: target.icon,
      won,
      closeWin,
      playerPower: m.basePower,
      effectivePower: m.effectivePower,
      enemyPower: target.enemyPower,
      counterPct: m.counterPct,
      lootBonusPct: m.bonuses.loot,
      fatiguePct,
      mvpName: mvpHero ? mvpHero.icon + ' ' + mvpHero.short : 'Guarda',
      tip: 'Contra ' + target.name + ', priorize ' + tipClass.icon + ' ' + tipClass.name + '.',
      rounds,
      resGain,
      lootItems
    };

    combat.lastReport = report;
    combat.history.unshift({
      at: now,
      targetName: target.name,
      won,
      effectivePower: m.effectivePower,
      enemyPower: target.enemyPower,
      items: lootItems.length
    });
    if (combat.history.length > MAX_HISTORY) combat.history.length = MAX_HISTORY;

    saveCombat();
    playSfx(won ? 'win' : 'lose');
    showToast(
      won
        ? 'Vitória! ' + lootItems.length + ' espólio(s) prontos para enviar ao Pátio!'
        : 'Derrota em ' + target.name + '. Ajuste as classes ou equipamentos.',
      !won
    );
    render();
  }

  // ===== Sincronização Atômica com a Fase 1 (Pátio) e Save Principal (Reino) =====
  function hasPendingSync() {
    if (combat.pendingYard.length > 0) return true;
    return RES_KEYS.some((k) => safeInt(combat.pendingResources[k], 0) !== 0);
  }

  function syncRewardsToKingdom() {
    if (!hasPendingSync()) return;

    const svRaw = readSalvageState();
    const save = getGameSave();
    const needYard = combat.pendingYard.length > 0;
    const needRes = RES_KEYS.some((k) => safeInt(combat.pendingResources[k], 0) !== 0);

    let movedYard = 0;
    let remainingYard = combat.pendingYard.slice();
    let resApplied = false;

    try {
      // 1. Gravar espólios novos direto no Pátio da Fase 1 (preservando todo o estado atual da Fase 1)
      if (needYard) {
        const sv = svRaw && typeof svRaw === 'object'
          ? JSON.parse(JSON.stringify(svRaw))
          : {
            version: 1,
            pending: { gold: 0, food: 0, wood: 0, stone: 0, iron: 0 },
            workshops: { dismantleLv: 1, restoreLv: 1 },
            expeditions: [],
            yard: [],
            restoring: [],
            equipment: [],
            stats: { expeditionsDone: 0, dismantled: 0, restored: 0 },
            nextUid: 1
          };
        if (!Array.isArray(sv.yard)) sv.yard = [];
        const restoreLv = Math.min(10, safeInt(sv.workshops && sv.workshops.restoreLv, 1, 1));
        const cap = BASE_YARD_CAP + (restoreLv - 1) * 4;
        const free = Math.max(0, cap - sv.yard.length);

        if (free > 0) {
          let maxUid = safeInt(sv.nextUid, 1, 1);
          [sv.expeditions, sv.yard, sv.restoring, sv.equipment].forEach((arr) => {
            if (!Array.isArray(arr)) return;
            arr.forEach((x) => {
              const u = safeInt(x && x.uid, 0, 0);
              if (u >= maxUid) maxUid = u + 1;
            });
          });
          const toMove = remainingYard.slice(0, free);
          remainingYard = remainingYard.slice(free);
          toMove.forEach((drop) => {
            sv.yard.unshift({
              uid: maxUid++,
              itemId: drop.itemId,
              collectedAt: drop.rolledAt || Date.now()
            });
            movedYard += 1;
          });
          sv.nextUid = maxUid;
          origSetItem.call(localStorage, SALVAGE_KEY, JSON.stringify(sv));
        }
      }

      // 2. Gravar recursos direto no save principal (se existir)
      if (needRes && save && save.resources && typeof save.resources === 'object') {
        RES_KEYS.forEach((k) => {
          const delta = safeInt(combat.pendingResources[k], 0);
          if (delta !== 0) {
            save.resources[k] = Math.max(0, safeInt(save.resources[k], 0) + delta);
          }
        });
        origSetItem.call(localStorage, SAVE_KEY, JSON.stringify(save));
        resApplied = true;
      }

      if (movedYard === 0 && !resApplied) {
        if (needYard && !needRes) {
          showToast('Pátio da Fase 1 está cheio! Desmonte ou restaure itens primeiro.', true);
        } else {
          showToast('Faça 1 ação na Cidadela primeiro para criar o save do Reino.', true);
        }
        return;
      }

      // 3. Limpar apenas o que foi gravado com sucesso
      combat.pendingYard = remainingYard;
      if (resApplied) combat.pendingResources = { gold: 0, food: 0, wood: 0, stone: 0, iron: 0 };
      saveCombat();

      if (resApplied) {
        Storage.prototype.setItem = function (k, v) {
          if (this === localStorage && k === SAVE_KEY) return;
          return origSetItem.call(this, k, v);
        };
      }

      const note = remainingYard.length > 0 ? ' (' + remainingYard.length + ' espólio(s) ficaram na fila — Pátio cheio)' : '';
      showToast('Enviado: ' + movedYard + ' espólio(s)' + (resApplied ? ' e recursos' : '') + '! Atualizando...' + note);
      setTimeout(() => { location.reload(); }, 650);
    } catch (_) {
      showToast('Erro ao gravar recompensas. Nada foi perdido.', true);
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

  function formatDuration(ms) {
    const sec = Math.max(0, Math.ceil(ms / 1000));
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function formatResList(obj) {
    return RES_KEYS
      .filter((k) => safeInt(obj && obj[k], 0, 0) > 0)
      .map((k) => RES_META[k].icon + ' ' + formatNum(obj[k]))
      .join(' · ');
  }

  function formatStatsLine(st) {
    return [
      st.atk > 0 ? 'ATK +' + st.atk + '%' : '',
      st.def > 0 ? 'DEF +' + st.def + '%' : '',
      st.spd > 0 ? 'Vel +' + st.spd + '%' : '',
      st.loot > 0 ? 'Saque +' + st.loot + '%' : ''
    ].filter(Boolean).join(' · ') || 'Sem bônus';
  }

  function rarityPillHtml(rarity) {
    const rm = RARITY_META[rarity] || RARITY_META.comum;
    return '<span class="ts-sv-pill" style="color:' + rm.color + ';background:' + rm.bg + ';border-color:' + rm.border + ';">' + esc(rm.label) + '</span>';
  }

  function showToast(msg, isErr) {
    let el = document.getElementById('ts-cb-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'ts-cb-toast';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.className = 'show' + (isErr ? ' err' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.className = ''; }, 2900);
  }

  function playSfx(kind) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = kind === 'win' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(kind === 'lose' ? 230 : (kind === 'win' ? 520 : 410), ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(kind === 'lose' ? 140 : 740, ctx.currentTime + 0.16);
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
    if (document.getElementById('ts-cb-styles')) return;
    const css = document.createElement('style');
    css.id = 'ts-cb-styles';
    css.textContent = `
      #ts-sv-overlay .ts-sv-tabs {
        grid-template-columns: repeat(3, 1fr) !important;
      }
      #ts-sv-overlay .ts-sv-tab[data-cb-tab].active {
        background: linear-gradient(180deg, #dc2626 0%, #991b1b 100%);
        color: #fef3c7; border-color: #fca5a5;
      }
      .ts-cb-root { display: flex; flex-direction: column; gap: 9px; }
      .ts-cb-sync {
        display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;
        background: rgba(20, 83, 45, 0.58); border: 1px solid #22c55e;
        border-radius: 10px; padding: 8px 9px; font-size: 11px; color: #dcfce7;
      }
      .ts-cb-hero-strip {
        display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px;
      }
      @media (min-width: 390px) {
        .ts-cb-hero-strip { grid-template-columns: repeat(3, 1fr); }
      }
      .ts-cb-hero-chip {
        text-align: left; padding: 7px 8px; border-radius: 10px;
        border: 1px solid rgba(217,178,74,0.28); background: #141e33; color: #e2e8f0;
        cursor: pointer; font: 700 11px/1.2 system-ui, sans-serif;
      }
      .ts-cb-hero-chip.active {
        border-color: #fef08a; background: linear-gradient(180deg, #3a2d15 0%, #241b0e 100%); color: #fde68a;
      }
      .ts-cb-hero-chip.locked { opacity: 0.6; }
      .ts-cb-hero-chip small { display: block; font-size: 9.5px; color: #a1adc2; font-weight: 600; margin-top: 2px; }
      .ts-cb-slots {
        display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px;
      }
      .ts-cb-slot {
        display: flex; flex-direction: column; gap: 3px; text-align: left;
        padding: 8px; border-radius: 10px; border: 1px solid rgba(217,178,74,0.25);
        background: #0f1729; color: #f6f7fb; cursor: pointer;
        font: 600 11px/1.25 system-ui, sans-serif;
      }
      .ts-cb-slot.active { border-color: #fef08a; background: #1f2b44; }
      .ts-cb-slot strong { font-size: 11px; color: #f8e5a8; }
      .ts-cb-slot span { font-size: 10px; color: #94a3b8; }
      .ts-cb-stat4 {
        display: grid; grid-template-columns: repeat(4, 1fr); gap: 5px;
      }
      .ts-cb-stat4 div {
        background: #0b111e; border: 1px solid rgba(217,178,74,0.25);
        border-radius: 8px; padding: 6px 4px; text-align: center;
      }
      .ts-cb-stat4 strong { display: block; font-size: 12.5px; color: #f8e5a8; }
      .ts-cb-stat4 span { font-size: 9.5px; color: #a1adc2; }
      .ts-cb-triangle {
        display: flex; justify-content: space-between; gap: 4px; flex-wrap: wrap;
        font-size: 10px; color: #cbd5e1; background: #0b111e;
        border: 1px solid rgba(255,255,255,0.08); border-radius: 8px; padding: 6px 8px;
      }
      .ts-cb-troop-row {
        display: flex; align-items: center; justify-content: space-between; gap: 6px;
        background: #0f1729; border: 1px solid rgba(217,178,74,0.2);
        border-radius: 9px; padding: 7px 8px;
      }
      .ts-cb-step { display: inline-flex; align-items: center; gap: 4px; }
      .ts-cb-step button {
        min-width: 28px; min-height: 28px; border-radius: 7px;
        border: 1px solid rgba(217,178,74,0.4); background: #1d283f;
        color: #f8e5a8; font: 800 11px/1 system-ui, sans-serif; cursor: pointer;
      }
      .ts-cb-step strong { min-width: 26px; text-align: center; font-size: 12px; color: #fff; font-variant-numeric: tabular-nums; }
      .ts-cb-comp {
        display: flex; height: 7px; width: 100%; border-radius: 999px; overflow: hidden; background: #0a0f1a;
      }
      .ts-cb-report-win { border-color: #22c55e !important; background: linear-gradient(180deg, rgba(20,83,45,0.38) 0%, #131c2e 100%) !important; }
      .ts-cb-report-lose { border-color: #ef4444 !important; background: linear-gradient(180deg, rgba(127,29,29,0.35) 0%, #131c2e 100%) !important; }
      #ts-cb-toast {
        position: fixed; top: 56px; left: 50%; transform: translateX(-50%);
        z-index: 1000015; background: #172136; color: #f8e5a8;
        border: 1.5px solid #d9b24a; border-radius: 10px; padding: 9px 14px;
        font: 700 12px/1.3 system-ui, sans-serif; opacity: 0; pointer-events: none;
        transition: opacity 0.25s ease; max-width: 90vw; text-align: center;
        box-shadow: 0 8px 24px rgba(0,0,0,0.72);
      }
      #ts-cb-toast.show { opacity: 1; }
      #ts-cb-toast.err { background: #331919; color: #fecaca; border-color: #ef4444; }
    `;
    document.head.appendChild(css);
  }

  // ===== Renderização =====
  function renderPendingSyncBanner() {
    if (!hasPendingSync()) return '';
    const bits = [];
    if (combat.pendingYard.length > 0) bits.push(combat.pendingYard.length + ' espólio(s)');
    const resTxt = formatResList(combat.pendingResources);
    if (resTxt) bits.push(resTxt);
    return (
      '<div class="ts-cb-sync">' +
        '<span>Recompensas prontas: <strong>' + esc(bits.join(' · ')) + '</strong></span>' +
        '<button type="button" class="ts-sv-btn green sm" data-cb-sync="1">Enviar ao Pátio e Reino</button>' +
      '</div>'
    );
  }

  function renderHeroisTab(equipList) {
    const hero = HERO_BY_ID[selectedHeroId] || HERO_ROSTER[0];
    selectedHeroId = hero.id;
    const unlocked = isHeroUnlocked(hero);
    const hStats = getHeroTotalStats(hero.id, equipList);
    const specMeta = CLASS_BY_ID[hero.specialty];
    const slotMap = combat.equipped[hero.id] || {};
    const slotItems = equipList.filter((e) => e.slot === selectedSlot);

    const parts = [renderPendingSyncBanner()];

    // Seletor de Heróis
    parts.push(
      '<div class="ts-sv-row"><span class="ts-sv-title">Comandantes & Heróis</span><span class="ts-sv-meta">' + equipList.length + ' peça(s) restauradas</span></div>' +
      '<div class="ts-cb-hero-strip">' +
        HERO_ROSTER.map((h) => {
          const ok = isHeroUnlocked(h);
          const hs = getHeroTotalStats(h.id, equipList);
          return (
            '<button type="button" class="ts-cb-hero-chip ' + (h.id === hero.id ? 'active' : '') + (ok ? '' : ' locked') + '" data-cb-hero="' + esc(h.id) + '">' +
              esc(h.icon + ' ' + h.short) +
              '<small>' + (ok ? ('Nv.' + hs.lv + ' · ' + hs.eqCount + '/4 peças') : '🔒 Bloqueado') + '</small>' +
            '</button>'
          );
        }).join('') +
      '</div>'
    );

    // Resumo do Herói selecionado
    parts.push(
      '<div class="ts-sv-box" style="border-color:' + (unlocked ? 'rgba(217,178,74,0.45)' : '#64748b') + ';">' +
        '<div class="ts-sv-row">' +
          '<span class="ts-sv-title">' + esc(hero.icon + ' ' + hero.name) + '</span>' +
          '<span class="ts-sv-pill" style="color:#fde68a;background:#1c273d;border-color:rgba(217,178,74,0.4);">' + esc(specMeta.icon + ' ' + specMeta.name) + '</span>' +
        '</div>' +
        '<div class="ts-sv-muted">' + esc(hero.role) + (hStats.stars > 0 ? ' · ' + '★'.repeat(Math.min(5, hStats.stars)) : '') +
          ' · Especialidade: <strong>+8% ' + esc(specMeta.name) + '</strong></div>' +
        (unlocked ? '' : '<div class="ts-sv-meta" style="color:#fca5a5;">🔒 ' + esc(hero.unlockHint) + '</div>') +
        '<div class="ts-cb-stat4">' +
          '<div><strong>+' + hStats.atk + '%</strong><span>ATK</span></div>' +
          '<div><strong>+' + hStats.def + '%</strong><span>DEF</span></div>' +
          '<div><strong>+' + hStats.spd + '%</strong><span>Vel.</span></div>' +
          '<div><strong>+' + hStats.loot + '%</strong><span>Saque</span></div>' +
        '</div>' +
      '</div>'
    );

    // Slots de Equipamento (todos os 4 da Fase 1)
    parts.push(
      '<div class="ts-sv-row"><span class="ts-sv-title">Slots de Equipamento</span><span class="ts-sv-muted">Toque em um slot</span></div>' +
      '<div class="ts-cb-slots">' +
        SLOTS.map((sl) => {
          const uid = slotMap[sl];
          const eq = uid ? getEquipmentByUid(equipList, uid) : null;
          return (
            '<button type="button" class="ts-cb-slot ' + (selectedSlot === sl ? 'active' : '') + '" data-cb-slot="' + esc(sl) + '">' +
              '<strong>' + esc(SLOT_ICONS[sl] + ' ' + sl) + '</strong>' +
              '<span>' + (eq ? esc(eq.icon + ' ' + eq.name) : 'Vazio') + '</span>' +
              (eq ? '<span style="color:#86efac;">' + esc(formatStatsLine(eq.stats)) + '</span>' : '') +
            '</button>'
          );
        }).join('') +
      '</div>'
    );

    // Peças disponíveis para o slot selecionado
    parts.push(
      '<div class="ts-sv-row"><span class="ts-sv-title">Peças: ' + esc(SLOT_ICONS[selectedSlot] + ' ' + selectedSlot) + '</span>' +
      (slotMap[selectedSlot]
        ? '<button type="button" class="ts-sv-btn danger sm" data-cb-unequip="' + esc(hero.id) + ':' + esc(selectedSlot) + '">Desequipar</button>'
        : '<span class="ts-sv-muted">' + slotItems.length + ' disponível(is)</span>') +
      '</div>'
    );

    if (!slotItems.length) {
      parts.push('<div class="ts-sv-box"><div class="ts-sv-empty">Nenhuma peça restaurada para o slot <strong>' + esc(selectedSlot) + '</strong>. Restaure espólios nas abas Pátio e Oficinas!</div></div>');
    } else {
      slotItems.forEach((eq) => {
        const rm = RARITY_META[eq.rarity] || RARITY_META.comum;
        const owner = findOwnerOfUid(eq.uid);
        const isHere = owner && owner.heroId === hero.id && owner.slot === selectedSlot;
        const ownerName = owner && HERO_BY_ID[owner.heroId] ? HERO_BY_ID[owner.heroId].short : '';
        parts.push(
          '<div class="ts-sv-box" style="border-color:' + (isHere ? '#22c55e' : rm.border) + ';">' +
            '<div class="ts-sv-row">' +
              '<span class="ts-sv-title">' + esc(eq.icon + ' ' + eq.name) + '</span>' +
              rarityPillHtml(eq.rarity) +
            '</div>' +
            '<div class="ts-sv-muted" style="color:#fde68a;">' + esc(formatStatsLine(eq.stats)) + '</div>' +
            '<div class="ts-sv-row">' +
              '<span class="ts-sv-muted">' + (isHere ? '✅ Equipada aqui' : (ownerName ? 'Em uso por: ' + esc(ownerName) : 'Livre no inventário')) + '</span>' +
              (isHere
                ? '<button type="button" class="ts-sv-btn danger sm" data-cb-unequip="' + esc(hero.id) + ':' + esc(selectedSlot) + '">Remover</button>'
                : '<button type="button" class="ts-sv-btn sm" data-cb-equip="' + eq.uid + '"' + (unlocked ? '' : ' disabled') + '>' + (ownerName ? 'Trocar p/ ' + esc(hero.short) : 'Equipar') + '</button>') +
            '</div>' +
          '</div>'
        );
      });
    }

    return parts.join('');
  }

  function renderBattleReport(report) {
    if (!report) return '';
    return (
      '<div class="ts-sv-box ' + (report.won ? 'ts-cb-report-win' : 'ts-cb-report-lose') + '">' +
        '<div class="ts-sv-row">' +
          '<span class="ts-sv-title">' + (report.won ? '🏆 Vitória' : '💀 Derrota') + ' — ' + esc(report.targetIcon + ' ' + report.targetName) + '</span>' +
          '<span class="ts-sv-meta">' + formatNum(report.effectivePower) + ' vs ' + formatNum(report.enemyPower) + '</span>' +
        '</div>' +
        '<div class="ts-sv-muted">Destaque: <strong>' + esc(report.mvpName) + '</strong> · Vantagem de classe: <strong>' + (report.counterPct >= 0 ? '+' : '') + report.counterPct + '%</strong> · Fadiga da marcha: <strong>' + report.fatiguePct + '%</strong></div>' +
        report.rounds.map((r) => (
          '<div style="display:flex;flex-direction:column;gap:3px;">' +
            '<div class="ts-sv-row"><span style="font-size:10.5px;font-weight:700;color:#f8e5a8;">' + esc(r.title) + '</span><span style="font-size:10px;color:#cbd5e1;">' + r.pct + '%</span></div>' +
            '<div class="ts-sv-track"><div class="ts-sv-fill ' + (r.pct >= 52 ? 'done' : '') + '" style="width:' + r.pct + '%;"></div></div>' +
            '<div class="ts-sv-muted" style="font-size:10.5px;">' + esc(r.text) + '</div>' +
          '</div>'
        )).join('') +
        '<div class="ts-sv-muted" style="color:#86efac;">Recursos' + (report.won ? ' (+' + report.lootBonusPct + '% saque)' : ' (cons.)') + ': <strong>' + esc(formatResList(report.resGain)) + '</strong></div>' +
        (report.lootItems && report.lootItems.length
          ? '<div class="ts-sv-wrap">' + report.lootItems.map((it) => {
            const rm = RARITY_META[it.rarity] || RARITY_META.comum;
            return '<span class="ts-sv-pill" style="color:' + rm.color + ';background:' + rm.bg + ';border-color:' + rm.border + ';">' + esc(it.icon + ' ' + it.name) + '</span>';
          }).join('') + '</div>'
          : '<div class="ts-sv-muted" style="color:#fde68a;">💡 ' + esc(report.tip) + '</div>') +
      '</div>'
    );
  }

  function renderBatalhaTab(equipList, now) {
    const avail = getAvailableTroops();
    const target = TARGET_BY_ID[selectedTargetId] || RAID_TARGETS[0];
    selectedTargetId = target.id;
    const m = computeMarchMetrics(target.id, equipList);
    const tip = getBestCounterTip(target);
    const cdUntil = safeInt(combat.cooldowns[target.id], 0, 0);
    const onCd = now < cdUntil;

    const parts = [
      renderPendingSyncBanner(),
      '<div class="ts-cb-triangle">' +
        '<span>🛡️ Inf &gt; 🏹 Arq</span>' +
        '<span>🐎 Cav &gt; 🛡️ Inf</span>' +
        '<span>🏹 Arq &gt; 🐎 Cav</span>' +
      '</div>'
    ];

    // Formação de Heróis (até 3)
    parts.push(
      '<div class="ts-sv-row"><span class="ts-sv-title">Líderes da Marcha</span><span class="ts-sv-meta">' + m.marchHeroes.length + ' / ' + MAX_MARCH_HEROES + '</span></div>' +
      '<div class="ts-sv-wrap">' +
        HERO_ROSTER.map((h) => {
          const ok = isHeroUnlocked(h);
          const inMarch = m.marchHeroes.indexOf(h.id) !== -1;
          return '<button type="button" class="ts-sv-chip ' + (inMarch ? 'active' : '') + '" data-cb-march-hero="' + esc(h.id) + '"' + (ok ? '' : ' disabled') + '>' +
            esc(h.icon + ' ' + h.short) + (ok ? '' : ' 🔒') + '</button>';
        }).join('') +
      '</div>'
    );

    // Formação das 3 Classes de Tropas
    parts.push(
      '<div class="ts-sv-row"><span class="ts-sv-title">Tropas da Marcha</span>' +
        '<div class="ts-sv-wrap">' +
          '<button type="button" class="ts-sv-chip" data-cb-preset="all">Máx</button>' +
          '<button type="button" class="ts-sv-chip" data-cb-preset="focus">Counter</button>' +
        '</div>' +
      '</div>' +
      TROOP_CLASSES.map((c) => (
        '<div class="ts-cb-troop-row">' +
          '<div style="min-width:0;">' +
            '<div class="ts-sv-title" style="font-size:11.5px;">' + esc(c.icon + ' ' + c.name) + ' <span style="color:#94a3b8;font-size:10px;font-weight:500;">(' + esc(c.role) + ')</span></div>' +
            '<div class="ts-sv-muted" style="font-size:10px;">Quartel: ' + avail.game[c.id] + ' + Escolta: ' + c.escort + ' (Disp: ' + avail.total[c.id] + ')</div>' +
          '</div>' +
          '<div class="ts-cb-step">' +
            '<button type="button" data-cb-troop="' + c.id + ':-5">-5</button>' +
            '<strong>' + m.troops[c.id] + '</strong>' +
            '<button type="button" data-cb-troop="' + c.id + ':5">+5</button>' +
          '</div>' +
        '</div>'
      )).join('')
    );

    // Previsão de Combate para o alvo selecionado
    parts.push(
      '<div class="ts-sv-box" style="border-color:rgba(217,178,74,0.5);">' +
        '<div class="ts-sv-row">' +
          '<span class="ts-sv-title">Previsão: ' + esc(target.icon + ' ' + target.name) + '</span>' +
          '<span class="ts-sv-meta" style="color:' + m.verdictColor + ';">' + esc(m.verdict) + '</span>' +
        '</div>' +
        '<div class="ts-cb-stat4">' +
          '<div><strong>' + formatNum(m.effectivePower) + '</strong><span>Seu Poder</span></div>' +
          '<div><strong>' + formatNum(target.enemyPower) + '</strong><span>Inimigo</span></div>' +
          '<div><strong style="color:' + (m.counterPct >= 0 ? '#86efac' : '#fca5a5') + ';">' + (m.counterPct >= 0 ? '+' : '') + m.counterPct + '%</strong><span>Classe</span></div>' +
          '<div><strong>+' + m.bonuses.loot + '%</strong><span>Saque</span></div>' +
        '</div>' +
        '<div class="ts-sv-muted" style="font-size:10.5px;">' +
          'ATK: <strong>' + formatNum(m.totalAtk) + '</strong> · DEF: <strong>' + formatNum(m.totalDef) + '</strong> · Vel.: <strong>' + m.marchSpeed + '</strong> (CD ' + m.effectiveCdSec + 's) · ' +
          'Bônus das peças: <strong>' + esc(formatStatsLine(m.eqStats)) + '</strong>' +
        '</div>' +
        '<div class="ts-sv-muted" style="font-size:10.5px;color:#fde68a;">Recomendação: ' + esc(tip.icon + ' ' + tip.name) + ' · ' + esc(tip.desc) + '</div>' +
        '<button type="button" class="ts-sv-btn full" data-cb-attack="' + esc(target.id) + '" data-cb-cd-btn="' + esc(target.id) + '"' + (onCd || m.troopTotal <= 0 ? ' disabled' : '') + '>' +
          (onCd ? 'Descansando (' + formatDuration(cdUntil - now) + ')' : ('Atacar ' + target.name)) +
        '</button>' +
      '</div>'
    );

    if (combat.lastReport) parts.push(renderBattleReport(combat.lastReport));

    // Alvos de Incursão
    parts.push('<div class="ts-sv-row"><span class="ts-sv-title">Alvos de Incursão</span><span class="ts-sv-meta">V: ' + combat.stats.battlesWon + ' · D: ' + combat.stats.battlesLost + '</span></div>');
    RAID_TARGETS.forEach((t) => {
      const active = t.id === target.id;
      const tCd = safeInt(combat.cooldowns[t.id], 0, 0);
      const rem = Math.max(0, tCd - now);
      const best = getBestCounterTip(t);
      parts.push(
        '<div class="ts-sv-box" style="cursor:pointer;border-color:' + (active ? '#fef08a' : 'rgba(217,178,74,0.24)') + ';" data-cb-target="' + esc(t.id) + '">' +
          '<div class="ts-sv-row">' +
            '<span class="ts-sv-title">' + esc(t.icon + ' ' + t.name) + '</span>' +
            '<span class="ts-sv-meta" data-cb-cd-lbl="' + esc(t.id) + '">' + (rem > 0 ? ('⏱ ' + formatDuration(rem)) : esc(t.tier + ' · ' + formatNum(t.enemyPower))) + '</span>' +
          '</div>' +
          '<div class="ts-cb-comp">' +
            '<div style="width:' + t.enemyComp.infantry + '%;background:#60a5fa;" title="Infantaria"></div>' +
            '<div style="width:' + t.enemyComp.cavalry + '%;background:#f59e0b;" title="Cavalaria"></div>' +
            '<div style="width:' + t.enemyComp.archers + '%;background:#34d399;" title="Arqueiros"></div>' +
          '</div>' +
          '<div class="ts-sv-muted" style="font-size:10.5px;">' +
            '🛡️' + t.enemyComp.infantry + '% · 🐎' + t.enemyComp.cavalry + '% · 🏹' + t.enemyComp.archers + '% · Counter: <strong>' + esc(best.name) + '</strong>' +
          '</div>' +
          '<div class="ts-sv-muted" style="font-size:10.5px;">Espólios: <strong>' + t.minItems + '–' + t.maxItems + '</strong> (Épico ' + t.odds.epico + '%) · ' + esc(formatResList(t.reward)) + '</div>' +
        '</div>'
      );
    });

    if (combat.history.length) {
      parts.push(
        '<div class="ts-sv-box">' +
          '<span class="ts-sv-title" style="font-size:11.5px;">Histórico Recente</span>' +
          combat.history.map((h) => (
            '<div class="ts-sv-row" style="font-size:10.5px;color:#cbd5e1;">' +
              '<span>' + (h.won ? '🏆 ' : '💀 ') + esc(h.targetName) + '</span>' +
              '<span>' + formatNum(h.effectivePower) + '/' + formatNum(h.enemyPower) + (h.items ? ' · +' + h.items + ' esp.' : '') + '</span>' +
            '</div>'
          )).join('') +
        '</div>'
      );
    }

    return parts.join('');
  }

  // ===== Injeção Limpa no Modal de Espólios (Fase 1) =====
  function getCard() {
    const overlay = document.getElementById('ts-sv-overlay');
    if (!overlay) return null;
    return { overlay, card: overlay.querySelector('.ts-sv-card') };
  }

  function syncTabVisuals(card) {
    if (!card) return;
    const svTabs = card.querySelectorAll('[data-sv-tab]');
    const cbTabs = card.querySelectorAll('[data-cb-tab]');
    if (activeCombatTab) {
      svTabs.forEach((b) => b.classList.remove('active'));
      cbTabs.forEach((b) => {
        b.classList.toggle('active', b.getAttribute('data-cb-tab') === activeCombatTab);
      });
    } else {
      cbTabs.forEach((b) => b.classList.remove('active'));
    }
  }

  function ensureTabsInjected() {
    const refs = getCard();
    if (!refs || !refs.card) return;
    const tabsWrap = refs.card.querySelector('.ts-sv-tabs');
    if (!tabsWrap) return;

    isPatching = true;
    try {
      if (!tabsWrap.querySelector('#ts-cb-tab-herois')) {
        const bHero = document.createElement('button');
        bHero.type = 'button';
        bHero.id = 'ts-cb-tab-herois';
        bHero.className = 'ts-sv-tab';
        bHero.setAttribute('data-cb-tab', 'herois');
        bHero.textContent = 'Heróis';
        bHero.addEventListener('click', () => {
          activeCombatTab = 'herois';
          render();
        });
        tabsWrap.appendChild(bHero);
      }
      if (!tabsWrap.querySelector('#ts-cb-tab-batalha')) {
        const bBat = document.createElement('button');
        bBat.type = 'button';
        bBat.id = 'ts-cb-tab-batalha';
        bBat.className = 'ts-sv-tab';
        bBat.setAttribute('data-cb-tab', 'batalha');
        bBat.textContent = 'Batalha';
        bBat.addEventListener('click', () => {
          activeCombatTab = 'batalha';
          render();
        });
        tabsWrap.appendChild(bBat);
      }
      syncTabVisuals(refs.card);

      // Se a Fase 1 re-renderizou o modal enquanto estávamos em Heróis/Batalha, restaura nosso painel
      if (activeCombatTab && refs.overlay.style.display === 'flex' && !refs.card.querySelector('#ts-cb-root')) {
        renderInternal(refs.card);
      }
    } finally {
      isPatching = false;
    }
  }

  function updateCooldownsInPlace() {
    if (activeCombatTab !== 'batalha') return;
    const refs = getCard();
    if (!refs || refs.overlay.style.display !== 'flex' || !refs.card) return;
    const now = Date.now();
    let becameReady = false;

    RAID_TARGETS.forEach((t) => {
      const cdUntil = safeInt(combat.cooldowns[t.id], 0, 0);
      const rem = Math.max(0, cdUntil - now);
      const lbl = refs.card.querySelector('[data-cb-cd-lbl="' + t.id + '"]');
      if (lbl) {
        if (rem > 0) lbl.textContent = '⏱ ' + formatDuration(rem);
        else if (cdUntil > 0 && lbl.textContent.indexOf('⏱') !== -1) becameReady = true;
      }
      const btn = refs.card.querySelector('[data-cb-cd-btn="' + t.id + '"]');
      if (btn) {
        if (rem > 0) btn.textContent = 'Descansando (' + formatDuration(rem) + ')';
        else if (cdUntil > 0 && btn.disabled) becameReady = true;
      }
    });

    if (becameReady) render();
  }

  function renderInternal(card) {
    const body = card.querySelector('#ts-sv-body');
    if (!body || !activeCombatTab) return;
    const equipList = getPhase1Equipment();
    pruneStaleEquipment(equipList);
    const now = Date.now();
    const html = activeCombatTab === 'herois'
      ? renderHeroisTab(equipList)
      : renderBatalhaTab(equipList, now);

    body.innerHTML = '<div class="ts-cb-root" id="ts-cb-root">' + html + '</div>';
    syncTabVisuals(card);

    body.querySelectorAll('[data-cb-sync]').forEach((btn) => {
      btn.addEventListener('click', syncRewardsToKingdom);
    });
    body.querySelectorAll('[data-cb-hero]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedHeroId = btn.getAttribute('data-cb-hero');
        render();
      });
    });
    body.querySelectorAll('[data-cb-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedSlot = btn.getAttribute('data-cb-slot');
        render();
      });
    });
    body.querySelectorAll('[data-cb-equip]').forEach((btn) => {
      btn.addEventListener('click', () => {
        equipPiece(selectedHeroId, selectedSlot, Number(btn.getAttribute('data-cb-equip')));
      });
    });
    body.querySelectorAll('[data-cb-unequip]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pair = (btn.getAttribute('data-cb-unequip') || '').split(':');
        if (pair.length === 2) unequipSlot(pair[0], pair[1]);
      });
    });
    body.querySelectorAll('[data-cb-march-hero]').forEach((btn) => {
      btn.addEventListener('click', () => toggleHeroInMarch(btn.getAttribute('data-cb-march-hero')));
    });
    body.querySelectorAll('[data-cb-troop]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pair = (btn.getAttribute('data-cb-troop') || '').split(':');
        if (pair.length === 2) adjustMarchTroop(pair[0], Number(pair[1]));
      });
    });
    body.querySelectorAll('[data-cb-preset]').forEach((btn) => {
      btn.addEventListener('click', () => applyTroopPreset(btn.getAttribute('data-cb-preset')));
    });
    body.querySelectorAll('[data-cb-target]').forEach((el) => {
      el.addEventListener('click', () => {
        selectedTargetId = el.getAttribute('data-cb-target');
        render();
      });
    });
    body.querySelectorAll('[data-cb-attack]').forEach((btn) => {
      btn.addEventListener('click', () => launchBattle(btn.getAttribute('data-cb-attack')));
    });
  }

  function render() {
    const refs = getCard();
    if (!refs || !refs.card || refs.overlay.style.display !== 'flex') return;
    isPatching = true;
    try {
      ensureTabsInjected();
      if (activeCombatTab) renderInternal(refs.card);
    } finally {
      isPatching = false;
    }
  }

  function attachObserver() {
    const refs = getCard();
    if (!refs || !refs.card) return false;
    if (!refs.overlay.getAttribute('data-cb-cap')) {
      refs.overlay.setAttribute('data-cb-cap', '1');
      refs.overlay.addEventListener('click', (e) => {
        if (e.target && e.target.closest && e.target.closest('[data-sv-tab]')) {
          activeCombatTab = null;
        }
      }, true);
    }
    if (!observer && typeof MutationObserver === 'function') {
      observer = new MutationObserver(() => {
        if (isPatching) return;
        ensureTabsInjected();
      });
      observer.observe(refs.card, { childList: true });
    }
    ensureTabsInjected();
    return true;
  }

  function openTab(tabName) {
    activeCombatTab = tabName === 'batalha' ? 'batalha' : 'herois';
    if (window.TDSSalvage && typeof window.TDSSalvage.open === 'function') {
      window.TDSSalvage.open();
    }
    setTimeout(() => {
      attachObserver();
      render();
    }, 10);
  }

  function mount() {
    injectStyles();
    if (!attachObserver()) {
      setTimeout(attachObserver, 300);
      setTimeout(attachObserver, 900);
    }

    if (tickTimer) clearInterval(tickTimer);
    tickTimer = setInterval(updateCooldownsInPlace, 1000);

    // API segura para inspeção/futuras expansões
    window.TDSSalvageCombat = {
      openHeroes: () => openTab('herois'),
      openBattles: () => openTab('batalha'),
      getState: () => JSON.parse(JSON.stringify(combat)),
      getHeroStats: (heroId) => getHeroTotalStats(heroId, getPhase1Equipment()),
      getMarchPreview: (targetId) => computeMarchMetrics(targetId || selectedTargetId, getPhase1Equipment())
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
