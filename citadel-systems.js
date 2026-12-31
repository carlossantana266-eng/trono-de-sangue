/* Trono de Sangue — Sistemas SLG da Cidadela v1 (citadel-systems.js)
 * 100% isolado: persistência própria em localStorage ('trono_citadel_systems_v1'),
 * sem alterar game.js, extras.js, ui-hud-layout.js ou ranking-global.js e sem
 * corromper trono_de_sangue_v2 nem trono_mundo_exp_v2.
 *
 * 3 Sistemas completos:
 * 1) Hospital (Enfermaria Militar): leitos escaláveis por nível + Ciência, fila de cura
 *    com cronômetro HH:MM:SS, sliders por tipo, cura instantânea com Ouro, integração real
 *    de baixas/feridos e perda por excedente vinda de world-expeditions.js.
 * 2) Ciência (Árvore de Pesquisas na Academia): 3 abas (Militar, Economia, Defesa & Saúde)
 *    com 11 pesquisas evoluíveis (Nv.1–5), pré-requisitos, 1 fila com balão sobre a Academia
 *    e bônus reais aplicados em combate, marcha, coleta, treino, hospital e Muralha.
 * 3) Três Quartéis Especializados simultâneos (Infantaria, Arqueiros, Cavalaria):
 *    nível próprio evoluível, desbloqueio de Tiers I → II → III, 3 filas independentes
 *    rodando ao mesmo tempo com balões/cronômetros individuais sobre a Cidadela.
 */
(function () {
  'use strict';

  if (window.TDS_CITADEL_SYS && window.TDS_CITADEL_SYS.__v2) return;

  const SAVE_KEY = 'trono_de_sangue_v2';
  const SYS_KEY = 'trono_citadel_systems_v1';
  const STYLE_ID = 'ts-cs-styles';
  const LAYER_ID = 'ts-cs-layer';
  const OVERLAY_ID = 'ts-cs-overlay';
  const TOAST_ID = 'ts-cs-toast';

  const origSetItem = Storage.prototype.setItem;

  const BASE_POWER = { infantry: 14, archers: 22, cavalry: 36 };
  const TROOP_KEYS = ['infantry', 'archers', 'cavalry'];

  const RES_META = {
    food:  { label: 'Comida',  icon: '🌾', col: '#facc15' },
    wood:  { label: 'Madeira', icon: '🪵', col: '#fbbf24' },
    stone: { label: 'Pedra',   icon: '🪨', col: '#cbd5e1' },
    iron:  { label: 'Ferro',   icon: '⛓️', col: '#93c5fd' },
    gold:  { label: 'Ouro',    icon: '🪙', col: '#fde047' }
  };

  // Posições calibradas sobre assets/cidadela-bg.webp (3:4 mobile 360–412px) sem cobrir o cavaleiro nem outros pinos
  const MAP_ANCHORS = {
    infantry: { left: 28, top: 52.8 }, // rótulo fixo centrado sobre o Quartel nativo (51%), placa cresce p/ cima
    archers:  { left: 29, top: 15.8 }, // jardim murado livre no topo esquerdo (bem acima de Fazenda e Fortaleza)
    cavalry:  { left: 71, top: 15.8 }, // colina livre no topo direito (bem acima de Pedreira e Fortaleza)
    hospital: { left: 90, top: 43.5 }, // casinha de telhado vermelho, à direita e um pouco acima de Ciência
    science:  { left: 72, top: 44.2 }  // alinhado de forma limpa sobre o pino Academia (72%, 49%)
  };

  // 3 Quartéis Especializados com 3 tiers cada
  const BARRACKS_DEFS = {
    infantry: {
      id: 'infantry',
      title: 'Quartel de Infantaria',
      short: 'Infantaria',
      icon: '🛡️',
      accent: '#60a5fa',
      bg: '#162c4a',
      units: [
        { tier: 1, tierRoman: 'I',   unitId: 'inf_t1', name: 'Milícia',     reqLv: 1, power: 14, sec: 5,  cost: { food: 5,  wood: 2, iron: 2 } },
        { tier: 2, tierRoman: 'II',  unitId: 'inf_t2', name: 'Espadachim',  reqLv: 2, power: 20, sec: 8,  cost: { food: 8,  wood: 4, iron: 5 } },
        { tier: 3, tierRoman: 'III', unitId: 'inf_t3', name: 'Guarda Real', reqLv: 4, power: 28, sec: 12, cost: { food: 13, wood: 6, iron: 9 } }
      ]
    },
    archers: {
      id: 'archers',
      title: 'Quartel de Arqueiros',
      short: 'Arqueiros',
      icon: '🏹',
      accent: '#4ade80',
      bg: '#133126',
      units: [
        { tier: 1, tierRoman: 'I',   unitId: 'arc_t1', name: 'Arqueiro Leve',     reqLv: 1, power: 22, sec: 7,  cost: { food: 5,  wood: 6,  iron: 3 } },
        { tier: 2, tierRoman: 'II',  unitId: 'arc_t2', name: 'Besteiro',          reqLv: 2, power: 30, sec: 10, cost: { food: 8,  wood: 10, iron: 6 } },
        { tier: 3, tierRoman: 'III', unitId: 'arc_t3', name: 'Arqueiro de Elite', reqLv: 4, power: 40, sec: 14, cost: { food: 12, wood: 15, iron: 10 } }
      ]
    },
    cavalry: {
      id: 'cavalry',
      title: 'Quartel de Cavalaria',
      short: 'Cavalaria',
      icon: '🐎',
      accent: '#fde047',
      bg: '#3b2810',
      units: [
        { tier: 1, tierRoman: 'I',   unitId: 'cav_t1', name: 'Batedor',            reqLv: 1, power: 36, sec: 9,  cost: { food: 9,  wood: 5,  iron: 7 } },
        { tier: 2, tierRoman: 'II',  unitId: 'cav_t2', name: 'Cavaleiro de Ferro', reqLv: 2, power: 46, sec: 13, cost: { food: 14, wood: 8,  iron: 12 } },
        { tier: 3, tierRoman: 'III', unitId: 'cav_t3', name: 'Cavalaria Pesada',   reqLv: 4, power: 58, sec: 18, cost: { food: 21, wood: 12, iron: 19 } }
      ]
    }
  };

  // Custo de cura proporcional (~40% do custo Tier I)
  const HEAL_UNIT_COST = {
    infantry: { food: 2, wood: 1, iron: 1, sec: 2.6, goldInstant: 2 },
    archers:  { food: 2, wood: 3, iron: 1, sec: 3.4, goldInstant: 2 },
    cavalry:  { food: 4, wood: 2, iron: 3, sec: 4.5, goldInstant: 3 }
  };

  // Árvore de Ciência (3 abas, 11 pesquisas evoluíveis Nv. 1 a 5)
  const SCIENCE_TABS = [
    { id: 'military', label: 'Militar', icon: '⚔️' },
    { id: 'economy',  label: 'Economia', icon: '📦' },
    { id: 'defense',  label: 'Defesa & Saúde', icon: '🛡️' }
  ];

  const SCIENCE_DEFS = [
    // Militar
    { id: 'inf_atk',   tab: 'military', icon: '🛡️', name: 'Treinamento de Infantaria', desc: '+5% Ataque de Infantaria por nível.',           maxLv: 5, req: null,                               baseSec: 22, baseCost: { food: 90,  wood: 60,  iron: 70 } },
    { id: 'arc_atk',   tab: 'military', icon: '🏹', name: 'Pontaria de Arqueiros',     desc: '+5% Ataque de Arqueiros por nível.',            maxLv: 5, req: null,                               baseSec: 24, baseCost: { food: 80,  wood: 100, iron: 65 } },
    { id: 'cav_atk',   tab: 'military', icon: '🐎', name: 'Carga de Cavalaria',        desc: '+5% Ataque de Cavalaria por nível.',            maxLv: 5, req: { id: 'inf_atk', lv: 1 },           baseSec: 28, baseCost: { food: 120, wood: 75,  iron: 105 } },
    { id: 'march_spd', tab: 'military', icon: '⚡', name: 'Marcha Rápida',             desc: '+6% Velocidade de marcha por nível.',           maxLv: 5, req: null,                               baseSec: 20, baseCost: { food: 85,  wood: 85,  stone: 50 } },
    { id: 'march_cap', tab: 'military', icon: '🚩', name: 'Comando de Campo',          desc: '+15 capacidade de tropas por marcha por nível.',maxLv: 5, req: { id: 'march_spd', lv: 1 },         baseSec: 30, baseCost: { food: 130, wood: 110, iron: 90 } },
    // Economia
    { id: 'gather_load',  tab: 'economy', icon: '🎒', name: 'Coleta Eficiente',     desc: '+8% capacidade de carga/coleta por nível.',      maxLv: 5, req: null,                              baseSec: 20, baseCost: { wood: 90,  stone: 75,  food: 60 } },
    { id: 'train_spd',    tab: 'economy', icon: '⏱️', name: 'Logística de Guerra',  desc: '+7% velocidade de treino nos 3 quartéis.',       maxLv: 5, req: null,                              baseSec: 26, baseCost: { food: 100, wood: 95,  iron: 85 } },
    { id: 'gather_bonus', tab: 'economy', icon: '⛏️', name: 'Engenheiros',          desc: '+8% bônus nos recursos coletados por nível.',    maxLv: 5, req: { id: 'gather_load', lv: 1 },      baseSec: 28, baseCost: { wood: 115, stone: 105, iron: 80 } },
    // Defesa & Saúde
    { id: 'hosp_cap', tab: 'defense', icon: '🏥', name: 'Triagem de Campo',   desc: '+20% capacidade de leitos do Hospital por nível.', maxLv: 5, req: null,                           baseSec: 22, baseCost: { food: 95,  wood: 85,  stone: 85 } },
    { id: 'heal_spd', tab: 'defense', icon: '🌿', name: 'Ervas Medicinais',   desc: '+8% velocidade de cura no Hospital por nível.',    maxLv: 5, req: { id: 'hosp_cap', lv: 1 },      baseSec: 24, baseCost: { food: 110, wood: 95,  iron: 60 } },
    { id: 'wall_def', tab: 'defense', icon: '🏰', name: 'Fortificação',       desc: '+10% bônus de defesa da Muralha contra invasões.', maxLv: 5, req: { id: 'hosp_cap', lv: 1 },      baseSec: 28, baseCost: { stone: 130, wood: 90, iron: 95 } }
  ];

  // SVGs compactos e nítidos
  const SVGS = {
    infantry: '<svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="16" fill="#1e3a5f" stroke="#93c5fd" stroke-width="2"/><path d="M18 7l8 4v7c0 5.5-3.4 9.5-8 11-4.6-1.5-8-5.5-8-11v-7l8-4z" fill="#60a5fa" stroke="#e0f2fe" stroke-width="1.4"/><path d="M18 11v13M13 16h10" stroke="#0f172a" stroke-width="2.2" stroke-linecap="round"/></svg>',
    archers:  '<svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="16" fill="#173b2c" stroke="#86efac" stroke-width="2"/><path d="M13 9c7 2 10 6.5 10 9s-3 7-10 9" fill="none" stroke="#f59e0b" stroke-width="2.5" stroke-linecap="round"/><line x1="13" y1="9" x2="13" y2="27" stroke="#e2e8f0" stroke-width="1.2"/><line x1="8" y1="18" x2="27" y2="18" stroke="#fef08a" stroke-width="2.2" stroke-linecap="round"/><polygon points="28,18 23,15 23,21" fill="#e2e8f0"/></svg>',
    cavalry:  '<svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="16" fill="#422c12" stroke="#fde047" stroke-width="2"/><path d="M12 27v-7l2-5-2-3 4-3 3 2 5 2-2 4 3 4v6H12z" fill="#fde047" stroke="#78350f" stroke-width="1.4" stroke-linejoin="round"/><circle cx="18.5" cy="13.5" r="1.2" fill="#451a03"/></svg>',
    hospital: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="4" fill="#fef2f2" stroke="#b91c1c" stroke-width="1.6"/><path d="M12 7.5v9M7.5 12h9" stroke="#dc2626" stroke-width="3" stroke-linecap="round"/></svg>',
    science:  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6M10 3v5.5L5.2 17A2.8 2.8 0 0 0 7.7 21h8.6a2.8 2.8 0 0 0 2.5-4L14 8.5V3" fill="#1e3a5f" stroke="#7dd3fc" stroke-width="1.7" stroke-linejoin="round"/><path d="M7.5 15.5h9l1.3 2.5a1.1 1.1 0 0 1-1 1.6H7.2a1.1 1.1 0 0 1-1-1.6z" fill="#38bdf8"/></svg>'
  };

  // ===== Utilidades =====
  function safeInt(v, fallback, minVal, maxVal) {
    const n = Math.floor(Number(v));
    if (!Number.isFinite(n)) return fallback;
    let out = minVal !== undefined ? Math.max(minVal, n) : n;
    if (maxVal !== undefined) out = Math.min(maxVal, out);
    return out;
  }

  function formatNum(n) {
    return Math.max(0, Math.floor(Number(n) || 0)).toLocaleString('pt-BR');
  }

  function formatClock(ms) {
    const total = Math.max(0, Math.ceil(ms / 1000));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function zeroTroops() { return { infantry: 0, archers: 0, cavalry: 0 }; }
  function zeroRes() { return { food: 0, wood: 0, stone: 0, iron: 0, gold: 0 }; }

  function readGameSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function getScienceDef(id) {
    for (let i = 0; i < SCIENCE_DEFS.length; i++) if (SCIENCE_DEFS[i].id === id) return SCIENCE_DEFS[i];
    return null;
  }

  function getUnitDef(cat, tierOrId) {
    const b = BARRACKS_DEFS[cat];
    if (!b) return BARRACKS_DEFS.infantry.units[0];
    for (let i = 0; i < b.units.length; i++) {
      if (b.units[i].tier === tierOrId || b.units[i].unitId === tierOrId) return b.units[i];
    }
    return b.units[0];
  }

  // ===== Estado Persistido (trono_citadel_systems_v1) =====
  function defaultState() {
    const save = readGameSave();
    const nativeBarracks = save && save.levels ? safeInt(save.levels.quartel, 1, 1, 50) : 1;
    const sciLevels = {};
    SCIENCE_DEFS.forEach((d) => { sciLevels[d.id] = 0; });
    return {
      version: 1,
      troopDelta: zeroTroops(),
      bonusPower: zeroTroops(),
      pendingSpend: zeroRes(),
      hospital: {
        level: 1,
        wounded: zeroTroops(),
        queue: null,
        totalHealed: 0,
        totalLostOverflow: 0,
        lastReport: null
      },
      science: {
        levels: sciLevels,
        queue: null
      },
      barracks: {
        infantry: { level: nativeBarracks, queue: null },
        archers:  { level: 1, queue: null },
        cavalry:  { level: 1, queue: null }
      }
    };
  }

  function loadState() {
    const base = defaultState();
    try {
      const raw = localStorage.getItem(SYS_KEY);
      if (!raw) return base;
      const p = JSON.parse(raw);
      if (!p || typeof p !== 'object') return base;
      if (p.troopDelta && typeof p.troopDelta === 'object') {
        TROOP_KEYS.forEach((k) => {
          const n = Math.floor(Number(p.troopDelta[k]));
          base.troopDelta[k] = Number.isFinite(n) ? n : 0;
        });
      }
      if (p.bonusPower && typeof p.bonusPower === 'object') {
        TROOP_KEYS.forEach((k) => {
          base.bonusPower[k] = Math.max(0, Math.round(Number(p.bonusPower[k]) || 0));
        });
      }
      if (p.pendingSpend && typeof p.pendingSpend === 'object') {
        Object.keys(base.pendingSpend).forEach((k) => {
          base.pendingSpend[k] = safeInt(p.pendingSpend[k], 0, 0, 50000000);
        });
      }
      if (p.hospital && typeof p.hospital === 'object') {
        base.hospital.level = safeInt(p.hospital.level, 1, 1, 20);
        if (p.hospital.wounded) {
          TROOP_KEYS.forEach((k) => { base.hospital.wounded[k] = safeInt(p.hospital.wounded[k], 0, 0, 999999); });
        }
        base.hospital.queue = (p.hospital.queue && typeof p.hospital.queue === 'object' && p.hospital.queue.endsAt) ? p.hospital.queue : null;
        base.hospital.totalHealed = safeInt(p.hospital.totalHealed, 0, 0);
        base.hospital.totalLostOverflow = safeInt(p.hospital.totalLostOverflow, 0, 0);
        base.hospital.lastReport = (p.hospital.lastReport && typeof p.hospital.lastReport === 'object') ? p.hospital.lastReport : null;
      }
      if (p.science && typeof p.science === 'object') {
        if (p.science.levels) {
          SCIENCE_DEFS.forEach((d) => {
            base.science.levels[d.id] = safeInt(p.science.levels[d.id], 0, 0, d.maxLv);
          });
        }
        base.science.queue = (p.science.queue && typeof p.science.queue === 'object' && p.science.queue.id) ? p.science.queue : null;
      }
      if (p.barracks && typeof p.barracks === 'object') {
        TROOP_KEYS.forEach((cat) => {
          const b = p.barracks[cat];
          if (b && typeof b === 'object') {
            base.barracks[cat].level = safeInt(b.level, base.barracks[cat].level, 1, 20);
            base.barracks[cat].queue = (b.queue && typeof b.queue === 'object' && b.queue.endsAt) ? b.queue : null;
          }
        });
      }
    } catch (_) {}
    return base;
  }

  let state = loadState();

  function saveState() {
    try { origSetItem.call(localStorage, SYS_KEY, JSON.stringify(state)); } catch (_) {}
    if (typeof queueMicrotask === 'function') queueMicrotask(notifyExternalPower);
    else Promise.resolve().then(notifyExternalPower);
  }

  // ===== Bônus de Ciência, Tropas Efetivas & Recursos Disponíveis =====
  function getBonuses() {
    const lv = state.science.levels || {};
    const infAtkLv = safeInt(lv.inf_atk, 0, 0, 5);
    const arcAtkLv = safeInt(lv.arc_atk, 0, 0, 5);
    const cavAtkLv = safeInt(lv.cav_atk, 0, 0, 5);
    const marchSpdLv = safeInt(lv.march_spd, 0, 0, 5);
    const marchCapLv = safeInt(lv.march_cap, 0, 0, 5);
    const gatherLoadLv = safeInt(lv.gather_load, 0, 0, 5);
    const trainSpdLv = safeInt(lv.train_spd, 0, 0, 5);
    const gatherBonusLv = safeInt(lv.gather_bonus, 0, 0, 5);
    const hospCapLv = safeInt(lv.hosp_cap, 0, 0, 5);
    const healSpdLv = safeInt(lv.heal_spd, 0, 0, 5);
    const wallDefLv = safeInt(lv.wall_def, 0, 0, 5);

    return {
      infAtkMult: 1 + infAtkLv * 0.05,
      arcAtkMult: 1 + arcAtkLv * 0.05,
      cavAtkMult: 1 + cavAtkLv * 0.05,
      marchSpdMult: 1 + marchSpdLv * 0.06,
      marchCapBonus: marchCapLv * 15,
      gatherLoadMult: 1 + gatherLoadLv * 0.08,
      trainSpdMult: Math.max(0.55, 1 - trainSpdLv * 0.07), // multiplica duração
      gatherBonusMult: 1 + gatherBonusLv * 0.08,
      hospCapMult: 1 + hospCapLv * 0.20,
      healSpdMult: Math.max(0.5, 1 - healSpdLv * 0.08),   // multiplica duração
      wallDefMult: 1 + wallDefLv * 0.10
    };
  }

  function getBaseTroops() {
    const save = readGameSave();
    const t = save && save.troops && typeof save.troops === 'object' ? save.troops : {};
    return {
      infantry: safeInt(t.infantry, 0, 0, 999999),
      archers: safeInt(t.archers, 0, 0, 999999),
      cavalry: safeInt(t.cavalry, 0, 0, 999999)
    };
  }

  function getEffectiveTroops() {
    const base = getBaseTroops();
    return {
      infantry: Math.max(0, base.infantry + (Number(state.troopDelta.infantry) || 0)),
      archers:  Math.max(0, base.archers  + (Number(state.troopDelta.archers)  || 0)),
      cavalry:  Math.max(0, base.cavalry  + (Number(state.troopDelta.cavalry)  || 0))
    };
  }

  function getTierPowerBonus(troopsObj) {
    const eff = getEffectiveTroops();
    let total = 0;
    TROOP_KEYS.forEach((cat) => {
      const bp = Math.max(0, Number(state.bonusPower[cat]) || 0);
      if (bp <= 0 || eff[cat] <= 0) return;
      const used = troopsObj ? safeInt(troopsObj[cat], 0, 0, eff[cat]) : eff[cat];
      total += bp * (used / eff[cat]);
    });
    return Math.round(total);
  }

  function getEffectiveResources() {
    const save = readGameSave();
    const r = save && save.resources && typeof save.resources === 'object' ? save.resources : {};
    return {
      food:  Math.max(0, safeInt(r.food, 0, 0)  - safeInt(state.pendingSpend.food, 0, 0)),
      wood:  Math.max(0, safeInt(r.wood, 0, 0)  - safeInt(state.pendingSpend.wood, 0, 0)),
      stone: Math.max(0, safeInt(r.stone, 0, 0) - safeInt(state.pendingSpend.stone, 0, 0)),
      iron:  Math.max(0, safeInt(r.iron, 0, 0)  - safeInt(state.pendingSpend.iron, 0, 0)),
      gold:  Math.max(0, safeInt(r.gold, 0, 0)  - safeInt(state.pendingSpend.gold, 0, 0))
    };
  }

  function canAfford(cost) {
    const avail = getEffectiveResources();
    for (const k of Object.keys(cost || {})) {
      if ((avail[k] || 0) < (cost[k] || 0)) return false;
    }
    return true;
  }

  function spendResources(cost) {
    if (!canAfford(cost)) return false;
    Object.keys(cost || {}).forEach((k) => {
      const amt = safeInt(cost[k], 0, 0);
      if (amt > 0) state.pendingSpend[k] = safeInt(state.pendingSpend[k], 0, 0) + amt;
    });
    saveState();
    return true;
  }

  function refundResources(cost) {
    Object.keys(cost || {}).forEach((k) => {
      const amt = safeInt(cost[k], 0, 0);
      if (amt > 0) state.pendingSpend[k] = Math.max(0, safeInt(state.pendingSpend[k], 0, 0) - amt);
    });
    saveState();
  }

  function getTotalWounded() {
    return safeInt(state.hospital.wounded.infantry, 0, 0)
      + safeInt(state.hospital.wounded.archers, 0, 0)
      + safeInt(state.hospital.wounded.cavalry, 0, 0);
  }

  function getHospitalCapacity() {
    const base = 25 + Math.max(0, state.hospital.level - 1) * 20;
    return Math.round(base * getBonuses().hospCapMult);
  }

  function getMarchCap() {
    const save = readGameSave();
    const fortLv = save && save.levels ? safeInt(save.levels.fortaleza, 1, 1, 50) : 1;
    return fortLv * 20 + getBonuses().marchCapBonus;
  }

  function getBarracksUpgradeCost(cat) {
    const lv = safeInt(state.barracks[cat].level, 1, 1, 20);
    return {
      food:  Math.round(80  * Math.pow(1.48, lv - 1)),
      wood:  Math.round(95  * Math.pow(1.50, lv - 1)),
      stone: Math.round(70  * Math.pow(1.48, lv - 1)),
      iron:  Math.round(55  * Math.pow(1.46, lv - 1))
    };
  }

  function getHospitalUpgradeCost() {
    const lv = safeInt(state.hospital.level, 1, 1, 20);
    return {
      food:  Math.round(75  * Math.pow(1.46, lv - 1)),
      wood:  Math.round(90  * Math.pow(1.48, lv - 1)),
      stone: Math.round(100 * Math.pow(1.52, lv - 1)),
      iron:  Math.round(45  * Math.pow(1.42, lv - 1))
    };
  }

  function getScienceCost(def, targetLv) {
    const mult = Math.pow(1.52, Math.max(0, targetLv - 1));
    const out = {};
    Object.keys(def.baseCost).forEach((k) => { out[k] = Math.round(def.baseCost[k] * mult); });
    return out;
  }

  function getScienceDurationMs(def, targetLv) {
    const save = readGameSave();
    const acadLv = save && save.levels ? safeInt(save.levels.academia, 1, 1, 50) : 1;
    const acadSpeed = Math.max(0.55, 1 - (acadLv - 1) * 0.05);
    return Math.max(8000, Math.round(def.baseSec * Math.pow(1.38, targetLv - 1) * acadSpeed * 1000));
  }

  function getTrainDurationMs(cat, unitDef, qty) {
    const bLv = safeInt(state.barracks[cat].level, 1, 1, 20);
    const bMult = Math.max(0.52, 1 - (bLv - 1) * 0.05);
    const sciMult = getBonuses().trainSpdMult;
    return Math.max(8000, Math.round(unitDef.sec * qty * bMult * sciMult * 1000));
  }

  function getHealCostAndTime(troopsObj) {
    const cost = { food: 0, wood: 0, iron: 0 };
    let sec = 0;
    let goldInstant = 0;
    let count = 0;
    TROOP_KEYS.forEach((k) => {
      const q = safeInt(troopsObj && troopsObj[k], 0, 0);
      if (q <= 0) return;
      const u = HEAL_UNIT_COST[k];
      cost.food += u.food * q;
      cost.wood += u.wood * q;
      cost.iron += u.iron * q;
      sec += u.sec * q;
      goldInstant += u.goldInstant * q;
      count += q;
    });
    const durMs = count > 0 ? Math.max(6000, Math.round(sec * getBonuses().healSpdMult * 1000)) : 0;
    return { count, cost, durationMs: durMs, goldInstant: count > 0 ? Math.max(6, goldInstant) : 0 };
  }

  // ===== Integração Real de Baixas (chamada por world-expeditions.js) =====
  function reportCasualties(lossesObj, contextLabel) {
    const eff = getEffectiveTroops();
    const actualLoss = zeroTroops();
    let totalLost = 0;
    TROOP_KEYS.forEach((k) => {
      const req = safeInt(lossesObj && lossesObj[k], 0, 0);
      const l = Math.min(eff[k], req);
      actualLoss[k] = l;
      totalLost += l;
    });
    if (totalLost <= 0) {
      return { totalLost: 0, woundedAdded: zeroTroops(), overflowLost: zeroTroops(), totalWounded: 0, totalOverflow: 0, cap: getHospitalCapacity() };
    }

    // Remove tropas perdidas/feridas do pool ativo (ajustando bonusPower proporcionalmente)
    TROOP_KEYS.forEach((k) => {
      if (actualLoss[k] <= 0) return;
      const prevEff = Math.max(1, eff[k]);
      const keepRatio = Math.max(0, (prevEff - actualLoss[k]) / prevEff);
      state.bonusPower[k] = Math.round((Number(state.bonusPower[k]) || 0) * keepRatio);
      state.troopDelta[k] = (Number(state.troopDelta[k]) || 0) - actualLoss[k];
    });

    // Converte ~85% das perdas em feridos (mínimo 1 se houve baixa) e envia ao Hospital até o limite de leitos
    const cap = getHospitalCapacity();
    const queuedWounded = state.hospital.queue && state.hospital.queue.troops
      ? (safeInt(state.hospital.queue.troops.infantry, 0, 0) + safeInt(state.hospital.queue.troops.archers, 0, 0) + safeInt(state.hospital.queue.troops.cavalry, 0, 0))
      : 0;
    let freeBeds = Math.max(0, cap - getTotalWounded() - queuedWounded);

    const woundedAdded = zeroTroops();
    const overflowLost = zeroTroops();
    let totalWounded = 0;
    let totalOverflow = 0;
    let totalDeadBase = 0;

    TROOP_KEYS.forEach((k) => {
      const l = actualLoss[k];
      if (l <= 0) return;
      const toWound = Math.min(l, Math.max(1, Math.round(l * 0.85)));
      totalDeadBase += (l - toWound);
      const fit = Math.min(toWound, freeBeds);
      const over = toWound - fit;
      if (fit > 0) {
        state.hospital.wounded[k] = safeInt(state.hospital.wounded[k], 0, 0) + fit;
        woundedAdded[k] = fit;
        totalWounded += fit;
        freeBeds -= fit;
      }
      if (over > 0) {
        overflowLost[k] = over;
        totalOverflow += over;
      }
    });

    state.hospital.totalLostOverflow = safeInt(state.hospital.totalLostOverflow, 0, 0) + totalOverflow;
    state.hospital.lastReport = {
      ts: Date.now(),
      label: String(contextLabel || 'Combate').slice(0, 48),
      totalLost,
      totalWounded,
      totalDeadBase,
      totalOverflow,
      cap
    };
    saveState();
    syncMapBubbles(true);
    return { totalLost, woundedAdded, overflowLost, totalWounded, totalDeadBase, totalOverflow, cap };
  }

  // ===== Ações dos 3 Sistemas =====
  function startTraining(cat, tier, qtyRaw) {
    const bDef = BARRACKS_DEFS[cat];
    const bState = state.barracks[cat];
    if (!bDef || !bState) return { ok: false, msg: 'Quartel inválido.' };
    if (bState.queue) return { ok: false, msg: 'Fila ocupada neste quartel.' };
    const unit = getUnitDef(cat, tier);
    if (bState.level < unit.reqLv) return { ok: false, msg: 'Evolua o quartel para Nv.' + unit.reqLv + '.' };
    const qty = safeInt(qtyRaw, 1, 1, 50);
    const totalCost = {
      food: unit.cost.food * qty,
      wood: unit.cost.wood * qty,
      iron: unit.cost.iron * qty
    };
    if (!spendResources(totalCost)) return { ok: false, msg: 'Recursos insuficientes.' };
    const now = Date.now();
    const durMs = getTrainDurationMs(cat, unit, qty);
    bState.queue = {
      tier: unit.tier,
      tierRoman: unit.tierRoman,
      unitId: unit.unitId,
      name: unit.name,
      qty,
      powerPerUnit: unit.power,
      startedAt: now,
      endsAt: now + durMs,
      durationMs: durMs,
      cost: totalCost
    };
    saveState();
    syncMapBubbles(true);
    showToast(bDef.icon + ' Treinando ' + qty + '× ' + unit.name + ' (' + formatClock(durMs) + ')!', 'ok');
    return { ok: true, durationMs: durMs, queue: bState.queue };
  }

  function claimTraining(cat) {
    const bState = state.barracks[cat];
    const bDef = BARRACKS_DEFS[cat];
    if (!bState || !bState.queue) return { ok: false };
    const job = bState.queue;
    if (Date.now() < job.endsAt) return { ok: false, msg: 'Treino ainda em andamento.' };
    state.troopDelta[cat] = (Number(state.troopDelta[cat]) || 0) + safeInt(job.qty, 0, 0);
    const extraPerUnit = Math.max(0, (Number(job.powerPerUnit) || BASE_POWER[cat]) - BASE_POWER[cat]);
    if (extraPerUnit > 0) {
      state.bonusPower[cat] = Math.round((Number(state.bonusPower[cat]) || 0) + job.qty * extraPerUnit);
    }
    bState.queue = null;
    saveState();
    syncMapBubbles(true);
    showToast('✅ +' + job.qty + ' ' + job.name + ' adicionados à ' + bDef.short + '!', 'ok');
    return { ok: true, qty: job.qty, cat };
  }

  function cancelTraining(cat) {
    const bState = state.barracks[cat];
    if (!bState || !bState.queue) return false;
    refundResources(bState.queue.cost || {});
    bState.queue = null;
    saveState();
    syncMapBubbles(true);
    showToast('Treino cancelado (100% devolvido).', 'ok');
    return true;
  }

  function upgradeBarracks(cat) {
    const bState = state.barracks[cat];
    const bDef = BARRACKS_DEFS[cat];
    if (!bState || !bDef) return false;
    if (bState.level >= 20) return false;
    const cost = getBarracksUpgradeCost(cat);
    if (!spendResources(cost)) { showToast('Recursos insuficientes para evoluir.', 'err'); return false; }
    bState.level += 1;
    saveState();
    syncMapBubbles(true);
    showToast(bDef.icon + ' ' + bDef.title + ' evoluído para Nv.' + bState.level + '!', 'ok');
    return true;
  }

  function upgradeHospital() {
    if (state.hospital.level >= 20) return false;
    const cost = getHospitalUpgradeCost();
    if (!spendResources(cost)) { showToast('Recursos insuficientes para evoluir o Hospital.', 'err'); return false; }
    state.hospital.level += 1;
    saveState();
    syncMapBubbles(true);
    showToast('🏥 Hospital evoluído para Nv.' + state.hospital.level + ' (' + getHospitalCapacity() + ' leitos)!', 'ok');
    return true;
  }

  function startHealing(troopsObj, instantWithGold) {
    if (state.hospital.queue) return { ok: false, msg: 'Já existe uma cura em andamento.' };
    const chosen = zeroTroops();
    let total = 0;
    TROOP_KEYS.forEach((k) => {
      const q = Math.min(safeInt(state.hospital.wounded[k], 0, 0), safeInt(troopsObj && troopsObj[k], 0, 0));
      chosen[k] = q;
      total += q;
    });
    if (total <= 0) return { ok: false, msg: 'Selecione ao menos 1 ferido.' };

    const info = getHealCostAndTime(chosen);
    const fullCost = Object.assign({}, info.cost, instantWithGold ? { gold: info.goldInstant } : {});
    if (!spendResources(fullCost)) return { ok: false, msg: instantWithGold ? 'Recursos ou Ouro insuficientes.' : 'Recursos insuficientes.' };

    TROOP_KEYS.forEach((k) => { state.hospital.wounded[k] = Math.max(0, safeInt(state.hospital.wounded[k], 0, 0) - chosen[k]); });

    if (instantWithGold) {
      TROOP_KEYS.forEach((k) => { state.troopDelta[k] = (Number(state.troopDelta[k]) || 0) + chosen[k]; });
      state.hospital.totalHealed += total;
      saveState();
      syncMapBubbles(true);
      showToast('✨ ' + total + ' tropas curadas instantaneamente!', 'ok');
      return { ok: true, instant: true, total };
    }

    const now = Date.now();
    state.hospital.queue = {
      troops: chosen,
      total,
      startedAt: now,
      endsAt: now + info.durationMs,
      durationMs: info.durationMs,
      cost: info.cost,
      goldInstant: info.goldInstant
    };
    saveState();
    syncMapBubbles(true);
    showToast('🏥 Curando ' + total + ' feridos (' + formatClock(info.durationMs) + ')!', 'ok');
    return { ok: true, instant: false, total, durationMs: info.durationMs };
  }

  function finishHealingInstant() {
    const q = state.hospital.queue;
    if (!q) return false;
    const remFrac = Math.max(0.25, Math.min(1, (q.endsAt - Date.now()) / Math.max(1, q.durationMs)));
    const goldCost = Math.max(4, Math.ceil((q.goldInstant || 6) * remFrac));
    if (!spendResources({ gold: goldCost })) { showToast('Ouro insuficiente (' + goldCost + ').', 'err'); return false; }
    TROOP_KEYS.forEach((k) => { state.troopDelta[k] = (Number(state.troopDelta[k]) || 0) + safeInt(q.troops[k], 0, 0); });
    state.hospital.totalHealed += safeInt(q.total, 0, 0);
    state.hospital.queue = null;
    saveState();
    syncMapBubbles(true);
    showToast('✨ Cura concluída! +' + q.total + ' tropas voltaram ao exército.', 'ok');
    return true;
  }

  function claimHealing() {
    const q = state.hospital.queue;
    if (!q || Date.now() < q.endsAt) return { ok: false };
    TROOP_KEYS.forEach((k) => { state.troopDelta[k] = (Number(state.troopDelta[k]) || 0) + safeInt(q.troops[k], 0, 0); });
    state.hospital.totalHealed += safeInt(q.total, 0, 0);
    state.hospital.queue = null;
    saveState();
    syncMapBubbles(true);
    showToast('✅ +' + q.total + ' tropas curadas voltaram ao pool ativo!', 'ok');
    return { ok: true, total: q.total };
  }

  function startScience(techId) {
    if (state.science.queue) return { ok: false, msg: 'Já há uma pesquisa em andamento.' };
    const def = getScienceDef(techId);
    if (!def) return { ok: false, msg: 'Pesquisa inválida.' };
    const curLv = safeInt(state.science.levels[def.id], 0, 0, def.maxLv);
    if (curLv >= def.maxLv) return { ok: false, msg: 'Nível máximo atingido!' };
    if (def.req && safeInt(state.science.levels[def.req.id], 0, 0) < def.req.lv) {
      const rDef = getScienceDef(def.req.id);
      return { ok: false, msg: 'Requer ' + (rDef ? rDef.name : def.req.id) + ' Nv.' + def.req.lv + '.' };
    }
    const targetLv = curLv + 1;
    const cost = getScienceCost(def, targetLv);
    if (!spendResources(cost)) return { ok: false, msg: 'Recursos insuficientes.' };
    const now = Date.now();
    const durMs = getScienceDurationMs(def, targetLv);
    state.science.queue = {
      id: def.id,
      name: def.name,
      targetLv,
      startedAt: now,
      endsAt: now + durMs,
      durationMs: durMs,
      cost
    };
    saveState();
    syncMapBubbles(true);
    showToast('🔬 Pesquisando ' + def.name + ' Nv.' + targetLv + ' (' + formatClock(durMs) + ')!', 'ok');
    return { ok: true, durationMs: durMs, targetLv };
  }

  function claimScience() {
    const q = state.science.queue;
    if (!q || Date.now() < q.endsAt) return { ok: false };
    const def = getScienceDef(q.id);
    if (def) state.science.levels[def.id] = Math.min(def.maxLv, q.targetLv);
    state.science.queue = null;
    saveState();
    syncMapBubbles(true);
    showToast('🔬 Ciência concluída: ' + (q.name || q.id) + ' Nv.' + q.targetLv + '!', 'ok');
    return { ok: true, id: q.id, level: q.targetLv };
  }

  function cancelScience() {
    const q = state.science.queue;
    if (!q) return false;
    refundResources(q.cost || {});
    state.science.queue = null;
    saveState();
    syncMapBubbles(true);
    showToast('Pesquisa cancelada (100% devolvido).', 'ok');
    return true;
  }

  // Opcional: sincroniza o delta acumulado e gastos no save principal (sem corromper o jogo)
  function syncToMainSave() {
    try {
      const save = readGameSave();
      if (!save) { showToast('Save principal indisponível.', 'err'); return false; }
      save.resources = Object.assign(zeroRes(), save.resources || {});
      save.troops = Object.assign(zeroTroops(), save.troops || {});
      Object.keys(state.pendingSpend).forEach((k) => {
        const sp = safeInt(state.pendingSpend[k], 0, 0);
        if (sp > 0) save.resources[k] = Math.max(0, safeInt(save.resources[k], 0, 0) - sp);
      });
      TROOP_KEYS.forEach((k) => {
        const d = Number(state.troopDelta[k]) || 0;
        if (d !== 0) save.troops[k] = Math.max(0, safeInt(save.troops[k], 0, 0) + d);
      });
      state.pendingSpend = zeroRes();
      state.troopDelta = zeroTroops();
      saveState();
      origSetItem.call(localStorage, SAVE_KEY, JSON.stringify(save));
      Storage.prototype.setItem = function (k, v) {
        if (this === localStorage && k === SAVE_KEY) return;
        return origSetItem.call(this, k, v);
      };
      setTimeout(() => { try { location.reload(); } catch (_) {} }, 450);
      showToast('Reino sincronizado! Recarregando...', 'ok');
      return true;
    } catch (_) {
      return false;
    }
  }

  // ===== UI, CSS & Balões sobre #citadel-map =====
  let layerEl = null, overlayEl = null, cardEl = null, toastEl = null, toastTimer = 0;
  let anchors = {}, lastSig = {};
  let activeModal = null; // { kind: 'barracks'|'hospital'|'science', cat?, tab? }
  let draftTrain = { infantry: { tier: 1, qty: 5 }, archers: { tier: 1, qty: 5 }, cavalry: { tier: 1, qty: 5 } };
  let draftHeal = zeroTroops();
  let uiTimer = null;
  let allowNativeAcademia = false;
  let allowNativeQuartel = false;

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      /* Remove rótulo duplicado do Quartel nativo (substituído pelo marcador unificado Infantaria Nv. X) */
      #citadel-map .map-pin[data-building="quartel"] { opacity: 0 !important; pointer-events: none !important; }
      #${LAYER_ID} { position: absolute; inset: 0; z-index: 24; pointer-events: none; overflow: hidden; }
      .ts-cs-anchor { position: absolute; transform: translate(-50%, -100%); pointer-events: none; }
      .ts-cs-anchor.center { transform: translate(-50%, -50%); }
      .ts-cs-bstack { display: flex; flex-direction: column; align-items: center; gap: 3px; pointer-events: none; }
      .ts-cs-blabel {
        pointer-events: auto; display: inline-flex; align-items: center; gap: 3px;
        padding: 2.5px 6px 2.5px 4px; border-radius: 999px; cursor: pointer; white-space: nowrap;
        font: 800 8.8px/1 'Inter', system-ui, -apple-system, sans-serif; color: #f8fafc;
        border: 1.3px solid rgba(234,198,92,0.78); touch-action: manipulation;
        background: linear-gradient(180deg, rgba(16,25,44,0.95), rgba(9,14,24,0.97));
        box-shadow: 0 3px 10px rgba(0,0,0,0.68);
      }
      .ts-cs-blabel.infantry { border-color: #60a5fa; color: #dbeafe; }
      .ts-cs-blabel.archers  { border-color: #4ade80; color: #dcfce7; }
      .ts-cs-blabel.cavalry  { border-color: #fde047; color: #fef9c3; }
      .ts-cs-blabel svg { width: 12px; height: 12px; flex-shrink: 0; display: block; }
      .ts-cs-blv { color: #fde68a; font-weight: 800; font-size: 8.2px; }
      .ts-cs-pin {
        pointer-events: auto; position: relative; display: inline-flex; align-items: center; gap: 3px;
        padding: 3px 6px 3px 4px; border-radius: 999px; cursor: pointer; white-space: nowrap;
        font: 800 9px/1 'Inter', system-ui, -apple-system, sans-serif; color: #f8fafc;
        border: 1.5px solid #93c5fd; touch-action: manipulation;
        background: linear-gradient(180deg, rgba(17,27,46,0.95), rgba(9,14,24,0.97));
        box-shadow: 0 4px 12px rgba(0,0,0,0.65);
      }
      .ts-cs-pin.mini { padding: 2px 6px; font-size: 8px; border-width: 1.2px; }
      .ts-cs-pin::after {
        content: ''; position: absolute; left: 50%; bottom: -5px; transform: translateX(-50%);
        border: 4px solid transparent; border-top-color: currentColor; opacity: 0.7;
      }
      .ts-cs-pin.mini::after { display: none; }
      .ts-cs-pin svg { width: 14px; height: 14px; flex-shrink: 0; display: block; }
      .ts-cs-pin.infantry { border-color: #60a5fa; color: #dbeafe; }
      .ts-cs-pin.archers  { border-color: #4ade80; color: #dcfce7; }
      .ts-cs-pin.cavalry  { border-color: #fde047; color: #fef9c3; }
      .ts-cs-pin.hospital { border-color: #f87171; color: #fee2e2; }
      .ts-cs-pin.hospital:not(.ready) { flex-direction: column; justify-content: center; align-items: center; gap: 2px; width: 60px; min-width: 44px; max-width: 60px; min-height: 24px; padding: 2px 0; border-width: 1px; font-size: 8px; line-height: 1; letter-spacing: 0; border-radius: 7px; }
      .ts-cs-pin.hospital:not(.ready)::after { display: none; }
      .ts-cs-pin.hospital:not(.ready) .ts-cs-hospital-meta { display: flex; align-items: center; justify-content: center; gap: 2px; height: 9px; font-size: 8px; line-height: 1; }
      .ts-cs-pin.hospital:not(.ready) svg { width: 9px; height: 9px; }
      .ts-cs-pin.hospital:not(.ready) .ts-cs-badge { padding: 0 1px; font-size: 7px; line-height: 1.1; border-width: 1px; }
      .ts-cs-pin.hospital.alert {
        background: linear-gradient(180deg, rgba(153,27,27,0.96), rgba(69,10,10,0.98));
        border-color: #fde047; animation: tsCsPulse 1.15s ease-in-out infinite alternate;
      }
      .ts-cs-pin.science { border-color: #38bdf8; color: #e0f2fe; padding: 2.5px 7px 2.5px 5px; font-size: 8.6px; }
      .ts-cs-pin.science svg { width: 13px; height: 13px; }
      .ts-cs-pin.ready {
        background: linear-gradient(180deg, #22c55e, #15803d); border-color: #bbf7d0; color: #ecfdf5;
        animation: tsCsPulse 0.9s ease-in-out infinite alternate;
      }
      @keyframes tsCsPulse {
        from { filter: brightness(1); box-shadow: 0 4px 12px rgba(0,0,0,0.65); }
        to   { filter: brightness(1.18); box-shadow: 0 5px 18px rgba(250,204,21,0.55); }
      }
      .ts-cs-plaque {
        pointer-events: auto; position: relative; display: flex; align-items: center; gap: 4px;
        min-width: 82px; max-width: 100px; padding: 3px 5px 3px 4px; border-radius: 8px;
        border: 1.5px solid rgba(234,198,92,0.88); cursor: pointer;
        background: linear-gradient(180deg, rgba(15,23,42,0.96), rgba(8,12,22,0.98));
        box-shadow: 0 5px 14px rgba(0,0,0,0.74); color: #f8fafc;
      }
      .ts-cs-plaque.hospital { border-color: #f87171; }
      .ts-cs-plaque.science  { border-color: #38bdf8; }
      .ts-cs-ava { position: relative; width: 20px; height: 20px; flex-shrink: 0; }
      .ts-cs-ava svg { width: 100%; height: 100%; display: block; }
      .ts-cs-tier {
        position: absolute; right: -3px; bottom: -2px; min-width: 10px; height: 9px; padding: 0 1.5px;
        border-radius: 3px; background: #090d16; border: 1px solid #fde047; color: #fef08a;
        font: 800 6.5px/1 'Inter', system-ui, sans-serif; display: grid; place-items: center;
      }
      .ts-cs-pinfo { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
      .ts-cs-ptimer { font: 800 8.2px/1 'Inter', system-ui, sans-serif; color: #fef3c7; font-variant-numeric: tabular-nums; white-space: nowrap; }
      .ts-cs-pbar { width: 100%; height: 3px; border-radius: 999px; background: rgba(255,255,255,0.16); overflow: hidden; }
      .ts-cs-pfill { height: 100%; background: linear-gradient(90deg, #eab308, #4ade80); }
      .ts-cs-badge {
        padding: 1px 4px; border-radius: 999px; background: #dc2626; color: #fff;
        font: 800 8px/1.1 system-ui, sans-serif; border: 1px solid #fecaca;
      }
      .ts-cs-lv { font-size: 8px; opacity: 0.85; color: #fde68a; }

      /* Modal Responsivo Mobile 360–412px */
      #${OVERLAY_ID} {
        position: fixed; inset: 0; z-index: 1000010; display: none;
        align-items: center; justify-content: center; padding: 10px;
        background: rgba(3,7,18,0.84); backdrop-filter: blur(5px);
      }
      .ts-cs-card {
        width: 100%; max-width: 408px; max-height: 88dvh; display: flex; flex-direction: column;
        overflow: hidden; border-radius: 16px; border: 1.5px solid rgba(217,178,74,0.8);
        background: linear-gradient(180deg, #162033 0%, #0b1220 100%);
        color: #f1f5f9; font-family: 'Inter', system-ui, -apple-system, sans-serif;
        box-shadow: 0 20px 50px rgba(0,0,0,0.88);
      }
      .ts-cs-head {
        flex-shrink: 0; display: flex; align-items: center; justify-content: space-between; gap: 8px;
        padding: 11px 13px; background: #111a2c; border-bottom: 1px solid rgba(217,178,74,0.28);
      }
      .ts-cs-head h3 { margin: 0; font: 700 14px/1.2 'Cinzel', Georgia, serif; color: #fef3c7; }
      .ts-cs-close {
        width: 28px; height: 28px; border-radius: 50%; border: 1px solid rgba(255,255,255,0.24);
        background: rgba(255,255,255,0.08); color: #f8fafc; font-size: 14px; cursor: pointer;
      }
      .ts-cs-body {
        flex: 1 1 auto; min-height: 0; overflow-y: auto; -webkit-overflow-scrolling: touch;
        padding: 11px 12px 14px; display: flex; flex-direction: column; gap: 9px; font-size: 11.5px;
      }
      .ts-cs-row { display: flex; justify-content: space-between; align-items: center; gap: 6px; flex-wrap: wrap; }
      .ts-cs-meta {
        display: flex; justify-content: space-between; align-items: center; gap: 6px; flex-wrap: wrap;
        padding: 7px 9px; border-radius: 9px; background: rgba(255,255,255,0.045);
        border: 1px solid rgba(255,255,255,0.09); font-size: 10.5px; color: #cbd5e1;
      }
      .ts-cs-meta strong { color: #fde68a; font-variant-numeric: tabular-nums; }
      .ts-cs-tabs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px; }
      .ts-cs-tab {
        padding: 7px 4px; border-radius: 8px; border: 1px solid rgba(217,178,74,0.3);
        background: rgba(15,23,42,0.75); color: #cbd5e1; font: 700 10.2px/1.1 system-ui, sans-serif;
        cursor: pointer; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      }
      .ts-cs-tab.active { background: linear-gradient(180deg,#facc15,#ca8a04); color: #171204; border-color: #fef08a; }
      .ts-cs-box {
        background: rgba(255,255,255,0.04); border: 1px solid rgba(217,178,74,0.22);
        border-radius: 10px; padding: 9px; display: flex; flex-direction: column; gap: 7px;
      }
      .ts-cs-box.warn { border-color: rgba(248,113,113,0.5); background: rgba(127,29,29,0.2); }
      .ts-cs-units { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px; }
      .ts-cs-unit {
        display: flex; flex-direction: column; align-items: center; gap: 3px; text-align: center;
        padding: 7px 3px; border-radius: 10px; cursor: pointer; color: #e2e8f0;
        border: 1.5px solid rgba(255,255,255,0.14); background: rgba(12,19,34,0.8);
      }
      .ts-cs-unit.active { border-color: #fde047; background: rgba(161,98,7,0.24); }
      .ts-cs-unit.locked { opacity: 0.5; }
      .ts-cs-unit-ico { width: 32px; height: 32px; position: relative; }
      .ts-cs-unit-ico svg { width: 100%; height: 100%; display: block; }
      .ts-cs-unit-name { font-size: 9.8px; font-weight: 800; line-height: 1.1; color: #fef3c7; }
      .ts-cs-unit-sub { font-size: 8.6px; color: #94a3b8; }
      .ts-cs-box input[type="range"] { width: 100%; accent-color: #eab308; }
      .ts-cs-qbtns { display: flex; gap: 4px; }
      .ts-cs-qbtn {
        flex: 1; padding: 5px 2px; border-radius: 7px; border: 1px solid rgba(217,178,74,0.38);
        background: rgba(255,255,255,0.06); color: #fde68a; font: 700 10px/1 system-ui, sans-serif; cursor: pointer;
      }
      .ts-cs-costs { display: flex; flex-wrap: wrap; gap: 5px; }
      .ts-cs-cost {
        flex: 1 1 62px; display: flex; flex-direction: column; align-items: center; gap: 1px;
        padding: 5px 4px; border-radius: 7px; font-size: 10px; font-weight: 700;
        background: rgba(9,14,24,0.72); border: 1px solid rgba(255,255,255,0.1);
      }
      .ts-cs-cost.ok { color: #86efac; border-color: rgba(74,222,128,0.35); }
      .ts-cs-cost.bad { color: #fca5a5; border-color: rgba(248,113,113,0.45); }
      .ts-cs-cost span { font-size: 8.5px; color: #94a3b8; font-weight: 600; }
      .ts-cs-btn {
        width: 100%; padding: 9px 12px; border-radius: 10px; cursor: pointer;
        border: 1px solid #fef08a; font: 800 12px/1.1 'Inter', system-ui, sans-serif;
        background: linear-gradient(180deg,#facc15,#ca8a04); color: #1a1204;
      }
      .ts-cs-btn.green { background: linear-gradient(180deg,#4ade80,#16a34a); border-color: #bbf7d0; color: #052e16; }
      .ts-cs-btn.blue  { background: linear-gradient(180deg,#38bdf8,#0284c7); border-color: #bae6fd; color: #082f49; }
      .ts-cs-btn.red   { background: linear-gradient(180deg,#ef4444,#991b1b); border-color: #fca5a5; color: #fff; }
      .ts-cs-btn.ghost { background: rgba(255,255,255,0.08); border-color: rgba(217,178,74,0.38); color: #fde68a; font-size: 10.5px; padding: 7px 10px; }
      .ts-cs-btn:disabled { opacity: 0.45; cursor: not-allowed; }
      .ts-cs-sci-item {
        background: rgba(15,23,42,0.72); border: 1px solid rgba(56,189,248,0.28);
        border-radius: 10px; padding: 8px 9px; display: flex; flex-direction: column; gap: 5px;
      }
      .ts-cs-sci-item.max { border-color: rgba(74,222,128,0.45); }
      .ts-cs-sci-item.locked { opacity: 0.65; }
      .ts-cs-note { margin: 0; font-size: 10px; color: #94a3b8; line-height: 1.3; text-align: center; }
      #${TOAST_ID} {
        position: fixed; top: 14px; left: 50%; transform: translateX(-50%) translateY(-14px);
        z-index: 2147483350; opacity: 0; pointer-events: none; max-width: calc(100vw - 24px);
        padding: 8px 13px; border-radius: 999px; font: 700 11px/1.2 'Inter', system-ui, sans-serif;
        color: #fef3c7; background: rgba(15,23,42,0.96); border: 1px solid rgba(217,178,74,0.75);
        box-shadow: 0 8px 24px rgba(0,0,0,0.68); transition: opacity 0.2s, transform 0.2s;
      }
      #${TOAST_ID}.show { opacity: 1; transform: translateX(-50%) translateY(0); }
      #${TOAST_ID}.ok { border-color: #86efac; color: #dcfce7; }
      #${TOAST_ID}.err { border-color: #f87171; color: #fee2e2; }
      @media (max-width: 375px) {
        .ts-cs-pin { font-size: 8.2px; padding: 2px 5px 2px 3px; }
        .ts-cs-pin svg { width: 12px; height: 12px; }
        .ts-cs-plaque { min-width: 78px; max-width: 98px; }
        .ts-cs-ava { width: 19px; height: 19px; }
        .ts-cs-ptimer { font-size: 8px; }
      }
    `;
    (document.head || document.documentElement).appendChild(style);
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
    toastEl.className = 'show' + (tone === 'err' ? ' err' : (tone === 'ok' ? ' ok' : ''));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { if (toastEl) toastEl.className = ''; }, 2900);
  }

  function costChipsHtml(cost) {
    const avail = getEffectiveResources();
    return Object.keys(cost || {}).map((k) => {
      const need = safeInt(cost[k], 0, 0);
      const rm = RES_META[k] || { label: k, icon: '•' };
      const ok = (avail[k] || 0) >= need;
      return '<div class="ts-cs-cost ' + (ok ? 'ok' : 'bad') + '"><span>' + rm.icon + ' ' + rm.label + '</span>' + formatNum(need) + '</div>';
    }).join('');
  }

  function buildLayer() {
    const mapEl = document.getElementById('citadel-map');
    if (!mapEl) return false;
    const old = document.getElementById(LAYER_ID);
    if (old && old.parentElement) old.parentElement.removeChild(old);

    layerEl = document.createElement('div');
    layerEl.id = LAYER_ID;
    anchors = {};
    Object.keys(MAP_ANCHORS).forEach((key) => {
      const pos = MAP_ANCHORS[key];
      const anc = document.createElement('div');
      anc.className = 'ts-cs-anchor';
      anc.setAttribute('data-cs-anchor', key);
      anc.style.left = pos.left + '%';
      anc.style.top = pos.top + '%';
      layerEl.appendChild(anc);
      anchors[key] = anc;
    });
    mapEl.appendChild(layerEl);
    lastSig = {};
    syncMapBubbles(true);
    return true;
  }

  function syncMapBubbles(force) {
    if (!layerEl) return;
    const now = Date.now();

    // 1. Três Quartéis Especializados
    TROOP_KEYS.forEach((cat) => {
      const anc = anchors[cat];
      if (!anc) return;
      const bState = state.barracks[cat];
      const bDef = BARRACKS_DEFS[cat];
      const q = bState.queue;
      const fullLabel = bDef.short + ' Nv. ' + bState.level;
      const fixedLabelHtml =
        '<button type="button" class="ts-cs-blabel ' + cat + '" data-cs-open="b:' + cat + '" aria-label="' + bDef.title + '">' +
          SVGS[cat] + '<span>' + bDef.short + '</span><span class="ts-cs-blv">Nv.' + bState.level + '</span>' +
        '</button>';
      if (!q) {
        const sig = 'idle|' + bState.level;
        if (force || lastSig[cat] !== sig) {
          lastSig[cat] = sig;
          const topHtml = cat === 'infantry'
            ? '' // unificado: um único marcador clicável limpo no local do Quartel
            : '<button type="button" class="ts-cs-pin mini ' + cat + '" data-cs-open="b:' + cat + '" aria-label="Treinar ' + bDef.short + '">Treinar</button>';
          anc.innerHTML = '<div class="ts-cs-bstack">' + topHtml + fixedLabelHtml + '</div>';
          anc.querySelectorAll('button').forEach((btn) => {
            btn.addEventListener('click', (e) => { if (e && e.stopPropagation) e.stopPropagation(); openBarracks(cat); });
          });
        }
      } else if (now >= q.endsAt) {
        const sig = 'ready|' + q.unitId + '|' + q.qty + '|' + bState.level;
        if (force || lastSig[cat] !== sig) {
          lastSig[cat] = sig;
          anc.innerHTML =
            '<div class="ts-cs-bstack">' +
              '<button type="button" class="ts-cs-pin mini ready" data-cs-claim="b:' + cat + '" aria-label="Resgatar ' + q.qty + ' ' + q.name + '">Pronto! +' + q.qty + '</button>' +
              fixedLabelHtml +
            '</div>';
          const claimBtn = anc.querySelector('[data-cs-claim]');
          if (claimBtn) claimBtn.addEventListener('click', (e) => { if (e && e.stopPropagation) e.stopPropagation(); claimTraining(cat); });
          const openBtn = anc.querySelector('[data-cs-open]');
          if (openBtn) openBtn.addEventListener('click', (e) => { if (e && e.stopPropagation) e.stopPropagation(); openBarracks(cat); });
        }
      } else {
        const pct = Math.max(0, Math.min(100, ((now - q.startedAt) / Math.max(1, q.durationMs)) * 100));
        const mode = 'run|' + q.unitId + '|' + q.qty + '|' + bState.level;
        if (force || lastSig[cat] !== mode) {
          lastSig[cat] = mode;
          anc.innerHTML =
            '<div class="ts-cs-bstack">' +
              '<button type="button" class="ts-cs-plaque" data-cs-open="b:' + cat + '" aria-label="' + fullLabel + ' em treino">' +
                '<span class="ts-cs-ava">' + SVGS[cat] + '<span class="ts-cs-tier">' + q.tierRoman + '</span></span>' +
                '<span class="ts-cs-pinfo"><span class="ts-cs-ptimer" id="ts-cs-t-' + cat + '">' + formatClock(q.endsAt - now) + '</span>' +
                '<span class="ts-cs-pbar"><span class="ts-cs-pfill" id="ts-cs-f-' + cat + '" style="width:' + pct.toFixed(1) + '%;"></span></span></span>' +
              '</button>' +
              fixedLabelHtml +
            '</div>';
          anc.querySelectorAll('button').forEach((btn) => {
            btn.addEventListener('click', (e) => { if (e && e.stopPropagation) e.stopPropagation(); openBarracks(cat); });
          });
        } else {
          const tEl = anc.querySelector('#ts-cs-t-' + cat);
          const fEl = anc.querySelector('#ts-cs-f-' + cat);
          if (tEl) tEl.textContent = formatClock(q.endsAt - now);
          if (fEl) fEl.style.width = pct.toFixed(1) + '%';
        }
      }
    });

    // 2. Hospital (Enfermaria Militar)
    const hAnc = anchors.hospital;
    if (hAnc) {
      const hq = state.hospital.queue;
      const woundedCnt = getTotalWounded();
      if (hq && now >= hq.endsAt) {
        const sig = 'hready|' + hq.total;
        if (force || lastSig.hospital !== sig) {
          lastSig.hospital = sig;
          hAnc.innerHTML =
            '<button type="button" class="ts-cs-pin ready" id="ts-cs-hosp-btn" aria-label="Concluir cura no Hospital">' +
              SVGS.hospital + '<span>Curados! +' + hq.total + '</span>' +
            '</button>';
          hAnc.querySelector('button').addEventListener('click', (e) => { if (e && e.stopPropagation) e.stopPropagation(); claimHealing(); });
        }
      } else if (hq) {
        const pct = Math.max(0, Math.min(100, ((now - hq.startedAt) / Math.max(1, hq.durationMs)) * 100));
        const mode = 'hrun|' + hq.total;
        if (force || lastSig.hospital !== mode) {
          lastSig.hospital = mode;
          hAnc.innerHTML =
            '<button type="button" class="ts-cs-plaque hospital" id="ts-cs-hosp-btn" aria-label="Cura em andamento">' +
              '<span class="ts-cs-ava">' + SVGS.hospital + '</span>' +
              '<span class="ts-cs-pinfo"><span class="ts-cs-ptimer" id="ts-cs-t-hosp">' + formatClock(hq.endsAt - now) + '</span>' +
              '<span class="ts-cs-pbar"><span class="ts-cs-pfill" id="ts-cs-f-hosp" style="width:' + pct.toFixed(1) + '%;"></span></span></span>' +
            '</button>';
          hAnc.querySelector('button').addEventListener('click', (e) => { if (e && e.stopPropagation) e.stopPropagation(); openHospital(); });
        } else {
          const tEl = hAnc.querySelector('#ts-cs-t-hosp');
          const fEl = hAnc.querySelector('#ts-cs-f-hosp');
          if (tEl) tEl.textContent = formatClock(hq.endsAt - now);
          if (fEl) fEl.style.width = pct.toFixed(1) + '%';
        }
      } else {
        const sig = 'hidle|' + state.hospital.level + '|' + woundedCnt;
        if (force || lastSig.hospital !== sig) {
          lastSig.hospital = sig;
          hAnc.innerHTML =
            '<button type="button" class="ts-cs-pin hospital' + (woundedCnt > 0 ? ' alert' : '') + '" id="ts-cs-hosp-btn" aria-label="Abrir Hospital">' +
              '<span class="ts-cs-hospital-meta">' + SVGS.hospital + '<span>+' + (woundedCnt > 0 ? '<span class="ts-cs-badge">' + woundedCnt + '</span>' : '<span class="ts-cs-lv">Nv.' + state.hospital.level + '</span>') + '</span>' +
              '<span>Hospital</span>' +
            '</button>';
          hAnc.querySelector('button').addEventListener('click', (e) => { if (e && e.stopPropagation) e.stopPropagation(); openHospital(); });
        }
      }
    }

    // 3. Ciência (balão sobre a Academia)
    const sAnc = anchors.science;
    if (sAnc) {
      const sq = state.science.queue;
      if (sq && now >= sq.endsAt) {
        const sig = 'sready|' + sq.id + '|' + sq.targetLv;
        if (force || lastSig.science !== sig) {
          lastSig.science = sig;
          sAnc.innerHTML =
            '<button type="button" class="ts-cs-pin ready" id="ts-cs-sci-btn" aria-label="Concluir pesquisa de Ciência">' +
              SVGS.science + '<span>Pronta!</span>' +
            '</button>';
          sAnc.querySelector('button').addEventListener('click', (e) => { if (e && e.stopPropagation) e.stopPropagation(); claimScience(); });
        }
      } else if (sq) {
        const pct = Math.max(0, Math.min(100, ((now - sq.startedAt) / Math.max(1, sq.durationMs)) * 100));
        const mode = 'srun|' + sq.id + '|' + sq.targetLv;
        if (force || lastSig.science !== mode) {
          lastSig.science = mode;
          sAnc.innerHTML =
            '<button type="button" class="ts-cs-plaque science" id="ts-cs-sci-btn" aria-label="Pesquisa em andamento">' +
              '<span class="ts-cs-ava">' + SVGS.science + '</span>' +
              '<span class="ts-cs-pinfo"><span class="ts-cs-ptimer" id="ts-cs-t-sci">' + formatClock(sq.endsAt - now) + '</span>' +
              '<span class="ts-cs-pbar"><span class="ts-cs-pfill" id="ts-cs-f-sci" style="width:' + pct.toFixed(1) + '%;"></span></span></span>' +
            '</button>';
          sAnc.querySelector('button').addEventListener('click', (e) => { if (e && e.stopPropagation) e.stopPropagation(); openScience(); });
        } else {
          const tEl = sAnc.querySelector('#ts-cs-t-sci');
          const fEl = sAnc.querySelector('#ts-cs-f-sci');
          if (tEl) tEl.textContent = formatClock(sq.endsAt - now);
          if (fEl) fEl.style.width = pct.toFixed(1) + '%';
        }
      } else {
        const sig = 'sidle';
        if (force || lastSig.science !== sig) {
          lastSig.science = sig;
          sAnc.innerHTML =
            '<button type="button" class="ts-cs-pin science" id="ts-cs-sci-btn" aria-label="Abrir árvore de Ciência">' +
              SVGS.science + '<span>Ciência</span>' +
            '</button>';
          sAnc.querySelector('button').addEventListener('click', (e) => { if (e && e.stopPropagation) e.stopPropagation(); openScience(); });
        }
      }
    }
  }

  // ===== Modais =====
  function ensureOverlay() {
    if (overlayEl) return;
    overlayEl = document.createElement('div');
    overlayEl.id = OVERLAY_ID;
    overlayEl.setAttribute('role', 'dialog');
    overlayEl.setAttribute('aria-modal', 'true');
    cardEl = document.createElement('div');
    cardEl.className = 'ts-cs-card';
    overlayEl.appendChild(cardEl);
    overlayEl.addEventListener('click', (e) => { if (e.target === overlayEl) closeModal(); });
    document.body.appendChild(overlayEl);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && activeModal) closeModal(); });
  }

  function openBarracks(cat) {
    const key = BARRACKS_DEFS[cat] ? cat : 'infantry';
    ensureOverlay();
    activeModal = { kind: 'barracks', cat: key };
    overlayEl.style.display = 'flex';
    renderModal();
  }

  function openHospital() {
    ensureOverlay();
    TROOP_KEYS.forEach((k) => { draftHeal[k] = safeInt(state.hospital.wounded[k], 0, 0); });
    activeModal = { kind: 'hospital' };
    overlayEl.style.display = 'flex';
    renderModal();
  }

  function openScience(tab) {
    ensureOverlay();
    activeModal = { kind: 'science', tab: (tab && SCIENCE_TABS.some((t) => t.id === tab)) ? tab : 'military' };
    overlayEl.style.display = 'flex';
    renderModal();
  }

  function closeModal() {
    activeModal = null;
    if (overlayEl) overlayEl.style.display = 'none';
  }

  function renderBarracksModal() {
    const cat = activeModal.cat;
    const bDef = BARRACKS_DEFS[cat];
    const bState = state.barracks[cat];
    const effTroops = getEffectiveTroops();
    const now = Date.now();
    const q = bState.queue;
    const upCost = getBarracksUpgradeCost(cat);
    const tabsHtml = TROOP_KEYS.map((k) =>
      '<button type="button" class="ts-cs-tab' + (k === cat ? ' active' : '') + '" data-b-tab="' + k + '">' + BARRACKS_DEFS[k].icon + ' ' + BARRACKS_DEFS[k].short + '</button>'
    ).join('');

    if (q) {
      const finished = now >= q.endsAt;
      const pct = Math.max(0, Math.min(100, ((now - q.startedAt) / Math.max(1, q.durationMs)) * 100));
      cardEl.innerHTML =
        '<div class="ts-cs-head"><h3>' + bDef.icon + ' ' + bDef.title + '</h3><button type="button" class="ts-cs-close" id="ts-cs-x">✕</button></div>' +
        '<div class="ts-cs-body">' +
          '<div class="ts-cs-tabs">' + tabsHtml + '</div>' +
          '<div class="ts-cs-meta"><span>Nível <strong>' + bState.level + '</strong></span><span>' + bDef.short + ' ativos: <strong>' + formatNum(effTroops[cat]) + '</strong></span></div>' +
          '<div class="ts-cs-box" style="align-items:center;text-align:center;">' +
            '<div style="width:46px;height:46px;position:relative;">' + SVGS[cat] + '<span class="ts-cs-tier" style="font-size:8.5px;height:14px;">' + q.tierRoman + '</span></div>' +
            '<strong style="font-size:13.5px;color:#fef3c7;">' + q.qty + '× ' + esc(q.name) + ' (' + q.tierRoman + ')</strong>' +
            '<span id="ts-cs-m-clock" style="font-size:16px;font-weight:800;font-variant-numeric:tabular-nums;color:' + (finished ? '#86efac' : '#fde047') + ';">' + (finished ? 'PRONTO!' : formatClock(q.endsAt - now)) + '</span>' +
            '<div class="ts-cs-pbar" style="height:7px;"><div class="ts-cs-pfill" id="ts-cs-m-fill" style="width:' + pct.toFixed(1) + '%;"></div></div>' +
          '</div>' +
          (finished
            ? '<button type="button" class="ts-cs-btn green" id="ts-cs-b-claim">Resgatar +' + q.qty + ' ' + esc(q.name) + '</button>'
            : '<button type="button" class="ts-cs-btn" id="ts-cs-b-sp">⚡ Acelerar Treino</button>' +
              '<button type="button" class="ts-cs-btn red" id="ts-cs-b-cancel">Cancelar Treino (100% reembolso)</button>') +
          '<p class="ts-cs-note">As 3 filas (Infantaria, Arqueiros e Cavalaria) treinam simultaneamente!</p>' +
          (cat === 'infantry' ? '<button type="button" class="ts-cs-btn ghost" id="ts-cs-quartel-native">🏛️ Upgrade Quartel (Prédio nativo)</button>' : '') +
        '</div>';
      wireBarracksCommon();
      wireNativeQuartelBtn();
      const cl = cardEl.querySelector('#ts-cs-b-claim'); if (cl) cl.addEventListener('click', () => { claimTraining(cat); renderModal(); });
      const bsp = cardEl.querySelector('#ts-cs-b-sp'); if (bsp) bsp.addEventListener('click', () => { if (window.TDS_SPEEDUPS && typeof window.TDS_SPEEDUPS.open === 'function') window.TDS_SPEEDUPS.open({ type: 'train', cat }); });
      const cn = cardEl.querySelector('#ts-cs-b-cancel'); if (cn) cn.addEventListener('click', () => { cancelTraining(cat); renderModal(); });
      return;
    }

    const d = draftTrain[cat];
    const unit = getUnitDef(cat, d.tier);
    const qty = safeInt(d.qty, 5, 1, 50);
    d.qty = qty;
    const totalCost = { food: unit.cost.food * qty, wood: unit.cost.wood * qty, iron: unit.cost.iron * qty };
    const durMs = getTrainDurationMs(cat, unit, qty);
    const unlocked = bState.level >= unit.reqLv;
    const afford = canAfford(totalCost);
    const powerGain = qty * unit.power;

    const unitsHtml = bDef.units.map((u) => {
      const lock = bState.level < u.reqLv;
      return '<button type="button" class="ts-cs-unit' + (d.tier === u.tier ? ' active' : '') + (lock ? ' locked' : '') + '" data-b-tier="' + u.tier + '">' +
        '<span class="ts-cs-unit-ico">' + SVGS[cat] + '<span class="ts-cs-tier">' + u.tierRoman + '</span></span>' +
        '<span class="ts-cs-unit-name">' + esc(u.name) + '</span>' +
        '<span class="ts-cs-unit-sub">' + (lock ? ('Nv.' + u.reqLv) : ('+' + u.power + ' ATQ')) + '</span>' +
      '</button>';
    }).join('');

    cardEl.innerHTML =
      '<div class="ts-cs-head"><h3>' + bDef.icon + ' ' + bDef.title + '</h3><button type="button" class="ts-cs-close" id="ts-cs-x">✕</button></div>' +
      '<div class="ts-cs-body">' +
        '<div class="ts-cs-tabs">' + tabsHtml + '</div>' +
        '<div class="ts-cs-meta"><span>Quartel <strong>Nv.' + bState.level + '</strong></span><span>Ativos: <strong>' + formatNum(effTroops[cat]) + '</strong> • Vel. Ciência: <strong>-' + Math.round((1 - getBonuses().trainSpdMult) * 100) + '%</strong></span></div>' +
        '<div class="ts-cs-units">' + unitsHtml + '</div>' +
        '<div class="ts-cs-box">' +
          '<div class="ts-cs-row"><span>Quantidade: <strong style="color:#fde68a;">' + qty + '</strong></span><span>Tempo: <strong style="color:#86efac;">' + formatClock(durMs) + '</strong></span></div>' +
          '<input type="range" id="ts-cs-b-rng" min="1" max="50" value="' + qty + '" />' +
          '<div class="ts-cs-qbtns">' +
            '<button type="button" class="ts-cs-qbtn" data-bq="5">5</button>' +
            '<button type="button" class="ts-cs-qbtn" data-bq="10">10</button>' +
            '<button type="button" class="ts-cs-qbtn" data-bq="20">20</button>' +
            '<button type="button" class="ts-cs-qbtn" data-bq="50">50</button>' +
          '</div>' +
          '<div class="ts-cs-row" style="font-size:10.5px;color:#cbd5e1;"><span>Poder ganho: <strong style="color:#fde047;">+' + formatNum(powerGain) + '</strong></span><span>Tier ' + unit.tierRoman + '</span></div>' +
        '</div>' +
        '<div class="ts-cs-costs">' + costChipsHtml(totalCost) + '</div>' +
        '<button type="button" class="ts-cs-btn" id="ts-cs-b-start"' + (unlocked && afford ? '' : ' disabled') + '>' +
          (!unlocked ? ('Requer ' + bDef.title + ' Nv.' + unit.reqLv) : (!afford ? 'Recursos insuficientes' : ('Treinar ' + qty + '× ' + unit.name))) +
        '</button>' +
        '<div class="ts-cs-box">' +
          '<div class="ts-cs-row"><strong>Evoluir Quartel → Nv.' + (bState.level + 1) + '</strong><span style="font-size:9.5px;color:#94a3b8;">Desbloqueia tiers e -5% tempo</span></div>' +
          '<div class="ts-cs-costs">' + costChipsHtml(upCost) + '</div>' +
          '<button type="button" class="ts-cs-btn ghost" id="ts-cs-b-up"' + (canAfford(upCost) ? '' : ' disabled') + '>Evoluir para Nv.' + (bState.level + 1) + '</button>' +
        '</div>' +
        (cat === 'infantry' ? '<button type="button" class="ts-cs-btn ghost" id="ts-cs-quartel-native">🏛️ Upgrade Quartel (Prédio nativo)</button>' : '') +
      '</div>';

    wireBarracksCommon();
    cardEl.querySelectorAll('[data-b-tier]').forEach((b) => {
      b.addEventListener('click', () => { d.tier = safeInt(b.getAttribute('data-b-tier'), 1, 1, 3); renderModal(); });
    });
    const rng = cardEl.querySelector('#ts-cs-b-rng');
    if (rng) rng.addEventListener('input', () => { d.qty = safeInt(rng.value, 1, 1, 50); renderModal(); });
    cardEl.querySelectorAll('[data-bq]').forEach((b) => {
      b.addEventListener('click', () => { d.qty = safeInt(b.getAttribute('data-bq'), 5, 1, 50); renderModal(); });
    });
    const st = cardEl.querySelector('#ts-cs-b-start');
    if (st) st.addEventListener('click', () => { const r = startTraining(cat, d.tier, d.qty); if (r.ok) renderModal(); else showToast(r.msg, 'err'); });
    const up = cardEl.querySelector('#ts-cs-b-up');
    if (up) up.addEventListener('click', () => { if (upgradeBarracks(cat)) renderModal(); });
    wireNativeQuartelBtn();
  }

  function wireNativeQuartelBtn() {
    const qNat = cardEl && cardEl.querySelector('#ts-cs-quartel-native');
    if (qNat) qNat.addEventListener('click', () => {
      closeModal();
      const pin = document.querySelector('#citadel-map .map-pin[data-building="quartel"]');
      if (pin && typeof pin.click === 'function') {
        allowNativeQuartel = true;
        try { pin.click(); } finally { allowNativeQuartel = false; }
      }
    });
  }

  function wireBarracksCommon() {
    const x = cardEl.querySelector('#ts-cs-x'); if (x) x.addEventListener('click', closeModal);
    cardEl.querySelectorAll('[data-b-tab]').forEach((b) => {
      b.addEventListener('click', () => { activeModal.cat = b.getAttribute('data-b-tab'); renderModal(); });
    });
  }

  function renderHospitalModal() {
    const now = Date.now();
    const h = state.hospital;
    const cap = getHospitalCapacity();
    const wTotal = getTotalWounded();
    const upCost = getHospitalUpgradeCost();
    const rep = h.lastReport;
    const repHtml = rep
      ? '<div class="ts-cs-box warn"><div class="ts-cs-row"><strong>📋 Último Relatório (' + esc(rep.label) + ')</strong></div>' +
        '<span style="font-size:10.5px;color:#fecaca;">Baixas: ' + rep.totalLost + ' • Feridos no Hospital: ' + rep.totalWounded +
        (rep.totalOverflow > 0 ? (' • <strong>Perdidos sem leito: ' + rep.totalOverflow + '</strong>') : '') + '</span></div>'
      : '';

    if (h.queue) {
      const q = h.queue;
      const finished = now >= q.endsAt;
      const pct = Math.max(0, Math.min(100, ((now - q.startedAt) / Math.max(1, q.durationMs)) * 100));
      const remFrac = Math.max(0.25, Math.min(1, (q.endsAt - now) / Math.max(1, q.durationMs)));
      const instantGold = Math.max(4, Math.ceil((q.goldInstant || 6) * remFrac));
      cardEl.innerHTML =
        '<div class="ts-cs-head"><h3>🏥 Hospital (Enfermaria Militar)</h3><button type="button" class="ts-cs-close" id="ts-cs-x">✕</button></div>' +
        '<div class="ts-cs-body">' +
          '<div class="ts-cs-meta"><span>Nível <strong>' + h.level + '</strong></span><span>Leitos: <strong>' + (wTotal + q.total) + ' / ' + cap + '</strong></span></div>' +
          repHtml +
          '<div class="ts-cs-box" style="align-items:center;text-align:center;">' +
            '<div style="width:44px;height:44px;">' + SVGS.hospital + '</div>' +
            '<strong style="font-size:13.5px;color:#fef3c7;">Curando ' + q.total + ' tropas feridas</strong>' +
            '<span id="ts-cs-m-clock" style="font-size:16px;font-weight:800;font-variant-numeric:tabular-nums;color:' + (finished ? '#86efac' : '#fde047') + ';">' + (finished ? 'CURADOS!' : formatClock(q.endsAt - now)) + '</span>' +
            '<div class="ts-cs-pbar" style="height:7px;"><div class="ts-cs-pfill" id="ts-cs-m-fill" style="width:' + pct.toFixed(1) + '%;"></div></div>' +
          '</div>' +
          (finished
            ? '<button type="button" class="ts-cs-btn green" id="ts-cs-h-claim">Receber +' + q.total + ' Tropas Curadas</button>'
            : '<button type="button" class="ts-cs-btn green" id="ts-cs-h-sp">⚡ Acelerar Cura</button>' +
              '<button type="button" class="ts-cs-btn" id="ts-cs-h-inst">✨ Cura Instantânea (🪙 ' + instantGold + ' Ouro)</button>') +
        '</div>';
      cardEl.querySelector('#ts-cs-x').addEventListener('click', closeModal);
      const cl = cardEl.querySelector('#ts-cs-h-claim'); if (cl) cl.addEventListener('click', () => { claimHealing(); renderModal(); });
      const hsp = cardEl.querySelector('#ts-cs-h-sp'); if (hsp) hsp.addEventListener('click', () => { if (window.TDS_SPEEDUPS && typeof window.TDS_SPEEDUPS.open === 'function') window.TDS_SPEEDUPS.open({ type: 'heal' }); });
      const ins = cardEl.querySelector('#ts-cs-h-inst'); if (ins) ins.addEventListener('click', () => { if (finishHealingInstant()) renderModal(); });
      return;
    }

    TROOP_KEYS.forEach((k) => { draftHeal[k] = Math.min(safeInt(h.wounded[k], 0, 0), safeInt(draftHeal[k], 0, 0)); });
    const info = getHealCostAndTime(draftHeal);
    const slidersHtml = TROOP_KEYS.map((k) => {
      const w = safeInt(h.wounded[k], 0, 0);
      const b = BARRACKS_DEFS[k];
      return '<div class="ts-cs-box">' +
        '<div class="ts-cs-row"><span>' + b.icon + ' <strong>' + b.short + '</strong></span><span style="color:#fde68a;font-variant-numeric:tabular-nums;">' + draftHeal[k] + ' / ' + w + ' feridos</span></div>' +
        '<input type="range" data-h-rng="' + k + '" min="0" max="' + w + '" value="' + draftHeal[k] + '"' + (w <= 0 ? ' disabled' : '') + ' />' +
      '</div>';
    }).join('');

    cardEl.innerHTML =
      '<div class="ts-cs-head"><h3>🏥 Hospital (Enfermaria Militar)</h3><button type="button" class="ts-cs-close" id="ts-cs-x">✕</button></div>' +
      '<div class="ts-cs-body">' +
        '<div class="ts-cs-meta"><span>Nível <strong>' + h.level + '</strong></span><span>Leitos: <strong>' + wTotal + ' / ' + cap + '</strong> • Curados: <strong>' + formatNum(h.totalHealed) + '</strong></span></div>' +
        repHtml +
        (wTotal === 0 ? '<p class="ts-cs-note" style="color:#86efac;">Nenhum ferido aguardando cura! Suas baixas em combate virão para cá.</p>' : '') +
        slidersHtml +
        (info.count > 0
          ? '<div class="ts-cs-meta"><span>Total: <strong>' + info.count + ' tropas</strong></span><span>Tempo: <strong>' + formatClock(info.durationMs) + '</strong></span></div>' +
            '<div class="ts-cs-costs">' + costChipsHtml(info.cost) + '</div>' +
            '<button type="button" class="ts-cs-btn green" id="ts-cs-h-start"' + (canAfford(info.cost) ? '' : ' disabled') + '>Curar ' + info.count + ' feridos</button>' +
            '<button type="button" class="ts-cs-btn" id="ts-cs-h-inst"' + (canAfford(Object.assign({}, info.cost, { gold: info.goldInstant })) ? '' : ' disabled') + '>✨ Cura Instantânea (+🪙 ' + info.goldInstant + ' Ouro)</button>'
          : '') +
        '<div class="ts-cs-box">' +
          '<div class="ts-cs-row"><strong>Evoluir Hospital → Nv.' + (h.level + 1) + '</strong><span style="font-size:9.5px;color:#94a3b8;">+20 leitos base</span></div>' +
          '<div class="ts-cs-costs">' + costChipsHtml(upCost) + '</div>' +
          '<button type="button" class="ts-cs-btn ghost" id="ts-cs-h-up"' + (canAfford(upCost) ? '' : ' disabled') + '>Evoluir para Nv.' + (h.level + 1) + '</button>' +
        '</div>' +
      '</div>';

    cardEl.querySelector('#ts-cs-x').addEventListener('click', closeModal);
    cardEl.querySelectorAll('[data-h-rng]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const k = inp.getAttribute('data-h-rng');
        draftHeal[k] = safeInt(inp.value, 0, 0, safeInt(h.wounded[k], 0, 0));
        renderModal();
      });
    });
    const hs = cardEl.querySelector('#ts-cs-h-start');
    if (hs) hs.addEventListener('click', () => { const r = startHealing(draftHeal, false); if (r.ok) renderModal(); else showToast(r.msg, 'err'); });
    const hi = cardEl.querySelector('#ts-cs-h-inst');
    if (hi) hi.addEventListener('click', () => { const r = startHealing(draftHeal, true); if (r.ok) renderModal(); else showToast(r.msg, 'err'); });
    const hu = cardEl.querySelector('#ts-cs-h-up');
    if (hu) hu.addEventListener('click', () => { if (upgradeHospital()) renderModal(); });
  }

  function renderScienceModal() {
    const tab = activeModal.tab || 'military';
    const sq = state.science.queue;
    const now = Date.now();
    const tabsHtml = SCIENCE_TABS.map((t) =>
      '<button type="button" class="ts-cs-tab' + (tab === t.id ? ' active' : '') + '" data-s-tab="' + t.id + '">' + t.icon + ' ' + esc(t.label) + '</button>'
    ).join('');

    let queueHtml = '';
    if (sq) {
      const finished = now >= sq.endsAt;
      const pct = Math.max(0, Math.min(100, ((now - sq.startedAt) / Math.max(1, sq.durationMs)) * 100));
      queueHtml =
        '<div class="ts-cs-box" style="border-color:#38bdf8;">' +
          '<div class="ts-cs-row"><strong>🔬 ' + esc(sq.name) + ' → Nv.' + sq.targetLv + '</strong>' +
          '<strong id="ts-cs-m-clock" style="color:' + (finished ? '#86efac' : '#7dd3fc') + ';font-variant-numeric:tabular-nums;">' + (finished ? 'PRONTA!' : formatClock(sq.endsAt - now)) + '</strong></div>' +
          '<div class="ts-cs-pbar" style="height:6px;"><div class="ts-cs-pfill" id="ts-cs-m-fill" style="width:' + pct.toFixed(1) + '%;"></div></div>' +
          (finished
            ? '<button type="button" class="ts-cs-btn green" id="ts-cs-s-claim">Concluir Pesquisa</button>'
            : '<button type="button" class="ts-cs-btn" id="ts-cs-s-sp">⚡ Acelerar Pesquisa</button>' +
              '<button type="button" class="ts-cs-btn red" id="ts-cs-s-cancel">Cancelar (100% reembolso)</button>') +
        '</div>';
    }

    const itemsHtml = SCIENCE_DEFS.filter((d) => d.tab === tab).map((d) => {
      const lv = safeInt(state.science.levels[d.id], 0, 0, d.maxLv);
      const isMax = lv >= d.maxLv;
      const reqMissing = d.req && safeInt(state.science.levels[d.req.id], 0, 0) < d.req.lv;
      const rDef = reqMissing ? getScienceDef(d.req.id) : null;
      const targetLv = Math.min(d.maxLv, lv + 1);
      const cost = getScienceCost(d, targetLv);
      const durMs = getScienceDurationMs(d, targetLv);
      const canGo = !sq && !isMax && !reqMissing && canAfford(cost);
      return '<div class="ts-cs-sci-item' + (isMax ? ' max' : (reqMissing ? ' locked' : '')) + '">' +
        '<div class="ts-cs-row"><strong>' + d.icon + ' ' + esc(d.name) + '</strong><span style="color:#fde68a;font-weight:800;">Nv. ' + lv + '/' + d.maxLv + '</span></div>' +
        '<span style="font-size:10px;color:#cbd5e1;">' + esc(d.desc) + '</span>' +
        (isMax
          ? '<span style="font-size:10px;color:#86efac;font-weight:700;">✅ Pesquisa concluída no nível máximo</span>'
          : (reqMissing
            ? '<span style="font-size:9.8px;color:#fca5a5;">🔒 Requer ' + esc(rDef ? rDef.name : d.req.id) + ' Nv.' + d.req.lv + '</span>'
            : '<div class="ts-cs-costs">' + costChipsHtml(cost) + '</div>' +
              '<button type="button" class="ts-cs-btn blue" data-s-go="' + d.id + '"' + (canGo ? '' : ' disabled') + '>' +
                (sq ? 'Fila ocupada' : ('Pesquisar Nv.' + targetLv + ' (' + formatClock(durMs) + ')')) +
              '</button>')) +
      '</div>';
    }).join('');

    cardEl.innerHTML =
      '<div class="ts-cs-head"><h3>🔬 Ciência — Academia</h3><button type="button" class="ts-cs-close" id="ts-cs-x">✕</button></div>' +
      '<div class="ts-cs-body">' +
        '<div class="ts-cs-tabs">' + tabsHtml + '</div>' +
        queueHtml +
        itemsHtml +
        '<button type="button" class="ts-cs-btn ghost" id="ts-cs-acad-native">🏛️ Melhorar prédio Academia (reduz tempo)</button>' +
      '</div>';

    cardEl.querySelector('#ts-cs-x').addEventListener('click', closeModal);
    cardEl.querySelectorAll('[data-s-tab]').forEach((b) => {
      b.addEventListener('click', () => { activeModal.tab = b.getAttribute('data-s-tab'); renderModal(); });
    });
    const cl = cardEl.querySelector('#ts-cs-s-claim'); if (cl) cl.addEventListener('click', () => { claimScience(); renderModal(); });
    const ssp = cardEl.querySelector('#ts-cs-s-sp'); if (ssp) ssp.addEventListener('click', () => { if (window.TDS_SPEEDUPS && typeof window.TDS_SPEEDUPS.open === 'function') window.TDS_SPEEDUPS.open({ type: 'research' }); });
    const cn = cardEl.querySelector('#ts-cs-s-cancel'); if (cn) cn.addEventListener('click', () => { cancelScience(); renderModal(); });
    cardEl.querySelectorAll('[data-s-go]').forEach((b) => {
      b.addEventListener('click', () => { const r = startScience(b.getAttribute('data-s-go')); if (r.ok) renderModal(); else showToast(r.msg, 'err'); });
    });
    const nat = cardEl.querySelector('#ts-cs-acad-native');
    if (nat) nat.addEventListener('click', () => {
      closeModal();
      const pin = document.querySelector('#citadel-map .map-pin[data-building="academia"]');
      if (pin && typeof pin.click === 'function') {
        allowNativeAcademia = true;
        try { pin.click(); } finally { allowNativeAcademia = false; }
      }
    });
  }

  function renderModal() {
    if (!activeModal || !cardEl) return;
    if (activeModal.kind === 'barracks') renderBarracksModal();
    else if (activeModal.kind === 'hospital') renderHospitalModal();
    else if (activeModal.kind === 'science') renderScienceModal();
  }

  function tick() {
    const now = Date.now();
    const tab = document.getElementById('tab-citadel');
    if (tab && tab.classList.contains('active') && !document.hidden) {
      syncMapBubbles(false);
    }
    if (!activeModal || !cardEl || !overlayEl || overlayEl.style.display !== 'flex') return;
    let q = null;
    if (activeModal.kind === 'barracks') q = state.barracks[activeModal.cat].queue;
    else if (activeModal.kind === 'hospital') q = state.hospital.queue;
    else if (activeModal.kind === 'science') q = state.science.queue;
    if (!q) return;
    const cEl = cardEl.querySelector('#ts-cs-m-clock');
    const fEl = cardEl.querySelector('#ts-cs-m-fill');
    if (now >= q.endsAt && cEl && !/PRONT|CURAD/i.test(cEl.textContent || '')) {
      renderModal();
      return;
    }
    if (cEl && now < q.endsAt) cEl.textContent = formatClock(q.endsAt - now);
    if (fEl) {
      const pct = Math.max(0, Math.min(100, ((now - q.startedAt) / Math.max(1, q.durationMs)) * 100));
      fEl.style.width = pct.toFixed(1) + '%';
    }
  }

  function speedupTraining(cat, ms) {
    const key = BARRACKS_DEFS[cat] ? cat : 'infantry';
    const bState = state.barracks[key];
    if (!bState || !bState.queue) return false;
    const dec = Math.max(0, Math.round(Number(ms) || 0));
    bState.queue.endsAt -= dec;
    saveState();
    if (Date.now() >= bState.queue.endsAt) {
      claimTraining(key);
    } else {
      syncMapBubbles(true);
    }
    if (activeModal && activeModal.kind === 'barracks' && activeModal.cat === key) renderModal();
    return true;
  }

  function speedupHealing(ms) {
    const h = state.hospital;
    if (!h || !h.queue) return false;
    const dec = Math.max(0, Math.round(Number(ms) || 0));
    h.queue.endsAt -= dec;
    saveState();
    if (Date.now() >= h.queue.endsAt) {
      claimHealing();
    } else {
      syncMapBubbles(true);
    }
    if (activeModal && activeModal.kind === 'hospital') renderModal();
    return true;
  }

  function speedupScience(ms) {
    const s = state.science;
    if (!s || !s.queue) return false;
    const dec = Math.max(0, Math.round(Number(ms) || 0));
    s.queue.endsAt -= dec;
    saveState();
    if (Date.now() >= s.queue.endsAt) {
      claimScience();
    } else {
      syncMapBubbles(true);
    }
    if (activeModal && activeModal.kind === 'science') renderModal();
    return true;
  }

  function notifyExternalPower() {
    try {
      if (window.TDS_GAME && typeof window.TDS_GAME.refreshUI === 'function') window.TDS_GAME.refreshUI();
      if (window.TDS_PROFILE && typeof window.TDS_PROFILE.refresh === 'function') window.TDS_PROFILE.refresh();
    } catch (_) {}
  }

  function mount() {
    injectStyles();
    buildLayer();

    // Conecta diretamente o clique no prédio Academia existente à árvore de Ciência
    document.addEventListener('click', (e) => {
      if (allowNativeAcademia) return;
      const t = e.target;
      if (!t || typeof t.closest !== 'function') return;
      const acad = t.closest('#citadel-map .map-pin[data-building="academia"]');
      if (acad) {
        if (e.preventDefault) e.preventDefault();
        if (e.stopPropagation) e.stopPropagation();
        openScience('military');
      }
    }, true);

    if (typeof window.MutationObserver === 'function') {
      const tab = document.getElementById('tab-citadel');
      if (tab) {
        try {
          const obs = new window.MutationObserver(() => {
            if (tab.classList.contains('active')) syncMapBubbles(true);
          });
          obs.observe(tab, { attributes: true, attributeFilter: ['class'] });
        } catch (_) {}
      }
    }

    if (uiTimer) clearInterval(uiTimer);
    uiTimer = setInterval(tick, 450);
    notifyExternalPower();

    try {
      if (typeof window.CustomEvent === 'function' && typeof window.dispatchEvent === 'function') {
        window.dispatchEvent(new window.CustomEvent('tds-citadel-sys-ready'));
      }
    } catch (_) {}
  }

  window.TDS_CITADEL_SYS = {
    __v1: true,
    __v2: true,
    __v3: true,
    managedBarracks: true,
    getState: () => state,
    getBonuses,
    getEffectiveTroops,
    getEffectiveResources,
    getTierPowerBonus,
    getMarchCap,
    getHospitalCapacity,
    getTotalWounded,
    reportCasualties,
    startTraining,
    claimTraining,
    cancelTraining,
    speedupTraining,
    upgradeBarracks,
    upgradeHospital,
    startHealing,
    finishHealingInstant,
    claimHealing,
    speedupHealing,
    startScience,
    claimScience,
    cancelScience,
    speedupScience,
    syncToMainSave,
    openBarracks,
    openHospital,
    openScience,
    closeModal,
    syncBubbles: () => syncMapBubbles(true),
    getAnchors: () => Object.assign({}, MAP_ANCHORS),
    getBarracksDefs: () => BARRACKS_DEFS,
    getScienceDefs: () => SCIENCE_DEFS.slice()
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true });
  else mount();
})();
