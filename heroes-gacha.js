/* Trono de Sangue — Tiers de Heróis, Recrutamento por Ficha e Pacotes de Evento v1 (heroes-gacha.js)
 * Módulo 100% isolado (chave própria localStorage: trono_heroes_gacha_v1).
 * Preserva integralmente os 4 heróis iniciais (Sir Alaric, Lyra, Kael, Bram), seus níveis, XP e combos,
 * assets/world/ (zero PNGs novos — monogramas vetoriais SVG inline) e todas as chaves existentes.
 *
 * Expõe:
 *   window.TDS_HEROES   — catálogo de tiers/heróis, fragmentos, estrelas (1★–5★), recrutamento, pity e UI
 *   window.TDS_CHECKOUT — adaptador limpo de checkout (default 'demo' sem cobrança real; pronto p/ Pix/Play Billing)
 */
(function () {
  'use strict';

  if (window.TDS_HEROES && window.TDS_HEROES.__v1) return;

  const STORAGE_KEY = 'trono_heroes_gacha_v1';
  const STYLE_ID = 'ts-hg-styles';
  const PACKS_PANEL_ID = 'ts-hg-packs-panel';
  const RECRUIT_MODAL_ID = 'ts-hg-recruit-overlay';
  const DEMO_MODAL_ID = 'ts-hg-checkout-overlay';
  const CR_CARD_ID = 'ts-hg-cronicas-card';
  const EV_CARD_ID = 'ts-hg-events-card';
  const SAVE_KEY = 'trono_de_sangue_v2';
  const PACK_CYCLE_MS = 3 * 24 * 60 * 60 * 1000; // ciclo rotativo de 72h
  const HISTORY_LIMIT = 20;
  const INITIAL_DEMO_TOKENS = 3; // saldo simbólico único na 1ª criação (sem chave prévia)

  // ===== Tiers & Estrelas =====
  const TIERS = {
    A: {
      id: 'A', label: 'A', full: 'Inicial', order: 1,
      color: '#94a3b8', textColor: '#e2e8f0', border: '#64748b',
      bg: 'rgba(51,65,85,0.92)', glow: 'rgba(148,163,184,0.28)',
      dupShards: 10, starCosts: [0, 10, 20, 35, 55]
    },
    S: {
      id: 'S', label: 'S', full: 'Dourado', order: 2,
      color: '#facc15', textColor: '#fef08a', border: '#eab308',
      bg: 'linear-gradient(135deg,#713f12,#a16207)', glow: 'rgba(250,204,21,0.45)',
      dupShards: 15, starCosts: [0, 15, 30, 50, 80]
    },
    SS: {
      id: 'SS', label: 'SS', full: 'Carmesim', order: 3,
      color: '#f87171', textColor: '#fecaca', border: '#ef4444',
      bg: 'linear-gradient(135deg,#7f1d1d,#b91c1c)', glow: 'rgba(239,68,68,0.48)',
      dupShards: 25, starCosts: [0, 20, 40, 70, 110]
    },
    SSS: {
      id: 'SSS', label: 'SSS', full: 'Violeta Real', order: 4,
      color: '#c084fc', textColor: '#f3e8ff', border: '#a855f7',
      bg: 'linear-gradient(135deg,#581c87,#7e22ce)', glow: 'rgba(168,85,247,0.52)',
      dupShards: 40, starCosts: [0, 25, 50, 90, 140]
    },
    'SSS+': {
      id: 'SSS+', label: 'SSS+', full: 'Prismático', order: 5,
      color: '#fef08a', textColor: '#fffbeb', border: '#fb7185',
      bg: 'linear-gradient(135deg,#991b1b,#9333ea,#0284c7)', glow: 'rgba(251,146,60,0.68)',
      dupShards: 60, starCosts: [0, 30, 60, 100, 160], prismatic: true
    }
  };

  // Tabela transparente do Altar de Recrutamento Padrão (soma exata = 100.0%)
  const GACHA_RATES = [
    { tier: 'A',   pct: 68.0, label: 'Fragmentos Inicial (A)', desc: '+10 frag. de Alaric, Lyra, Kael ou Bram' },
    { tier: 'S',   pct: 23.5, label: 'Herói Dourado (S)',      desc: 'Ser Cedric ou Valkíria Helena' },
    { tier: 'SS',  pct: 6.5,  label: 'Herói Carmesim (SS)',    desc: 'Dama Isolde ou Mestre Thrain' },
    { tier: 'SSS', pct: 2.0,  label: 'Herói Violeta (SSS)',    desc: 'Lorde Valerius ou Oráculo Nyx' }
  ];
  const PITY_TARGETS = { s: 10, ss: 50, sss: 100 };

  // ===== Catálogo de Heróis (4 iniciais preservados + 7 novos com monograma SVG) =====
  const HERO_CATALOG = [
    {
      id: 'alaric', name: 'Sir Alaric', short: 'Alaric', mono: 'SA',
      tier: 'A', starter: true, icon: '🛡️', color: '#60a5fa', accent: '#1e3a8a',
      role: 'Guardião', spec: 'Infantaria', crest: 'shield',
      shortBonus: 'Inf. +15%', desc: '+15% Poder de Infantaria na marcha.',
      base: { infMult: 0.15, arcMult: 0, cavMult: 0, speedMult: 0, loadMult: 0, lootMult: 0, defMult: 0, bossDmgMult: 0, rallyDmgMult: 0, woundReduce: 0 }
    },
    {
      id: 'lyra', name: 'Lyra', short: 'Lyra', mono: 'LY',
      tier: 'A', starter: true, icon: '🏹', color: '#4ade80', accent: '#14532d',
      role: 'Caçadora', spec: 'Arqueiros', crest: 'bow',
      shortBonus: 'Arq. +15%', desc: '+15% Poder de Arqueiros na marcha.',
      base: { infMult: 0, arcMult: 0.15, cavMult: 0, speedMult: 0, loadMult: 0, lootMult: 0, defMult: 0, bossDmgMult: 0, rallyDmgMult: 0, woundReduce: 0 }
    },
    {
      id: 'kael', name: 'Kael', short: 'Kael', mono: 'KA',
      tier: 'A', starter: true, icon: '🐎', color: '#facc15', accent: '#713f12',
      role: 'Cavaleiro', spec: 'Cavalaria / Vel.', crest: 'lance',
      shortBonus: 'Cav./Vel. +20%', desc: '+20% Cavalaria e +20% Velocidade de marcha.',
      base: { infMult: 0, arcMult: 0, cavMult: 0.20, speedMult: 0.20, loadMult: 0, lootMult: 0, defMult: 0, bossDmgMult: 0, rallyDmgMult: 0, woundReduce: 0 }
    },
    {
      id: 'bram', name: 'Bram', short: 'Bram', mono: 'BR',
      tier: 'A', starter: true, icon: '🎒', color: '#fb923c', accent: '#7c2d12',
      role: 'Intendente', spec: 'Coleta / Carga', crest: 'pack',
      shortBonus: 'Carga +20%', desc: '+20% Capacidade de Carga e Coleta.',
      base: { infMult: 0, arcMult: 0, cavMult: 0, speedMult: 0, loadMult: 0.20, lootMult: 0, defMult: 0, bossDmgMult: 0, rallyDmgMult: 0, woundReduce: 0 }
    },
    // --- S (Dourado) ---
    {
      id: 'cedric', name: 'Ser Cedric', short: 'Cedric', mono: 'SC',
      tier: 'S', starter: false, icon: '⚔️', color: '#facc15', accent: '#854d0e',
      role: 'Cavaleiro Dourado', spec: 'Cavalaria / Saque', crest: 'lance',
      shortBonus: 'Cav.+24% Saq.+12%', desc: '+24% Cavalaria, +12% Saque e +8% Velocidade.',
      base: { infMult: 0, arcMult: 0, cavMult: 0.24, speedMult: 0.08, loadMult: 0, lootMult: 0.12, defMult: 0, bossDmgMult: 0, rallyDmgMult: 0, woundReduce: 0 }
    },
    {
      id: 'helena', name: 'Valkíria Helena', short: 'Helena', mono: 'VH',
      tier: 'S', starter: false, icon: '🛡️', color: '#fde047', accent: '#713f12',
      role: 'Escudo Solar', spec: 'Infantaria / Defesa', crest: 'wing',
      shortBonus: 'Inf.+24% Def.+12%', desc: '+24% Infantaria e +12% Defesa do Castelo.',
      base: { infMult: 0.24, arcMult: 0, cavMult: 0, speedMult: 0, loadMult: 0, lootMult: 0, defMult: 0.12, bossDmgMult: 0, rallyDmgMult: 0, woundReduce: 0 }
    },
    // --- SS (Carmesim) ---
    {
      id: 'isolde', name: 'Dama Isolde', short: 'Isolde', mono: 'DI',
      tier: 'SS', starter: false, icon: '🏹', color: '#f87171', accent: '#7f1d1d',
      role: 'Arqueira Rubra', spec: 'Arqueiros / Chefes', crest: 'bow',
      shortBonus: 'Arq.+28% Chf.+18%', desc: '+28% Arqueiros e +18% Dano contra Chefes.',
      base: { infMult: 0, arcMult: 0.28, cavMult: 0, speedMult: 0, loadMult: 0, lootMult: 0, defMult: 0, bossDmgMult: 0.18, rallyDmgMult: 0, woundReduce: 0 }
    },
    {
      id: 'thrain', name: 'Mestre Thrain', short: 'Thrain', mono: 'MT',
      tier: 'SS', starter: false, icon: '⚒️', color: '#fb7185', accent: '#881337',
      role: 'Forjador Real', spec: 'Coleta / Carga', crest: 'anvil',
      shortBonus: 'Crg.+34% Saq.+18%', desc: '+34% Carga Máx., +18% Saque e +8% Vel.',
      base: { infMult: 0, arcMult: 0, cavMult: 0, speedMult: 0.08, loadMult: 0.34, lootMult: 0.18, defMult: 0, bossDmgMult: 0, rallyDmgMult: 0, woundReduce: 0 }
    },
    // --- SSS (Violeta Real) ---
    {
      id: 'valerius', name: 'Lorde Valerius', short: 'Valerius', mono: 'LV',
      tier: 'SSS', starter: false, icon: '👑', color: '#c084fc', accent: '#4c1d95',
      role: 'Soberano Guerra', spec: 'Rally / Chefes', crest: 'crown',
      shortBonus: 'Rly.+22% Chf.+26%', desc: '+18% Tropas, +22% Rally e +26% Dano em Chefes.',
      base: { infMult: 0.18, arcMult: 0.18, cavMult: 0.18, speedMult: 0, loadMult: 0, lootMult: 0, defMult: 0, bossDmgMult: 0.26, rallyDmgMult: 0.22, woundReduce: 0 }
    },
    {
      id: 'nyx', name: 'Oráculo Nyx', short: 'Nyx', mono: 'ON',
      tier: 'SSS', starter: false, icon: '🔮', color: '#a78bfa', accent: '#312e81',
      role: 'Vidente Astral', spec: 'Vel. / -Feridos', crest: 'moon',
      shortBonus: 'Vel. +28% • -25% Feridos', desc: '+28% Vel. de Marcha, -25% Feridos e +10% Def.',
      base: { infMult: 0, arcMult: 0, cavMult: 0, speedMult: 0.28, loadMult: 0, lootMult: 0, defMult: 0.10, bossDmgMult: 0, rallyDmgMult: 0, woundReduce: 0.25 }
    },
    // --- SSS+ (Prismático / Chama Sanguínea — Exclusivo de Evento) ---
    {
      id: 'aurelion', name: 'Imperador Aurelion', short: 'Aurelion', mono: 'IA',
      tier: 'SSS+', starter: false, exclusive: true, icon: '🔥', color: '#fb7185', accent: '#4c1d95',
      role: 'Chama Sanguínea', spec: 'Global Supremo', crest: 'sun',
      shortBonus: 'Global: Atq. +28% • Saque/Carga +25% • Def./Chefes +20% • -15% Feridos', desc: '+28% Atq. Global, +25% Saque/Carga, +20% Def./Rally/Chefes e -15% Feridos.',
      base: { infMult: 0.28, arcMult: 0.28, cavMult: 0.28, speedMult: 0.15, loadMult: 0.25, lootMult: 0.25, defMult: 0.20, bossDmgMult: 0.20, rallyDmgMult: 0.20, woundReduce: 0.15 }
    }
  ];

  const HERO_MAP = Object.create(null);
  HERO_CATALOG.forEach((h) => { HERO_MAP[h.id] = h; });

  // Eventos de Pacote na Loja Paga (rotativos; preços em BRL)
  const PACKS = [
    {
      id: 'pack_s_hero',
      title: 'Pacote Herói S',
      subtitle: 'Escolha do Cavaleiro Dourado',
      tier: 'S',
      priceBrl: 9.90,
      priceLabel: 'R$ 9,90',
      limit: 3,
      badge: 'MELHOR ENTRADA',
      heroIds: ['cedric', 'helena'],
      heroChoiceText: 'Ser Cedric ou Valkíria Helena (ou +25 frag.)',
      tokens: 5,
      gold: 400,
      chests: 1,
      speedups: [{ id: 'gen_5m', qty: 3, label: '3× Geral 5m' }, { id: 'trn_5m', qty: 2, label: '2× Treino 5m' }]
    },
    {
      id: 'pack_ss_crimson',
      title: 'Cofre Carmesim SS',
      subtitle: 'Poder de Cerco e Forja',
      tier: 'SS',
      priceBrl: 24.90,
      priceLabel: 'R$ 24,90',
      limit: 2,
      badge: 'POPULAR',
      heroIds: ['isolde', 'thrain'],
      heroChoiceText: 'Dama Isolde / Mestre Thrain (ou +30 frag.)',
      tokens: 12,
      gold: 1000,
      chests: 2,
      speedups: [{ id: 'gen_15m', qty: 3, label: '3× Geral 15m' }, { id: 'march_25', qty: 2, label: '2× Marcha 25%' }]
    },
    {
      id: 'pack_sss_royal',
      title: 'Relíquia Real SSS',
      subtitle: 'Soberania de Rally',
      tier: 'SSS',
      priceBrl: 49.90,
      priceLabel: 'R$ 49,90',
      limit: 1,
      badge: 'OFERTA RARA',
      heroIds: ['valerius'],
      bonusShards: { nyx: 15 },
      heroChoiceText: 'Lorde Valerius (ou +45 frag.) + 15 frag. Nyx',
      tokens: 25,
      gold: 2500,
      chests: 4,
      speedups: [{ id: 'gen_1h', qty: 3, label: '3× Geral 1h' }, { id: 'march_50', qty: 2, label: '2× Marcha 50%' }]
    },
    {
      id: 'pack_sssp_aurelion',
      title: 'Evento Supremo SSS+ — Imperador Aurelion',
      subtitle: 'Edição Exclusiva Chama Sanguínea',
      tier: 'SSS+',
      priceBrl: 99.90,
      priceLabel: 'R$ 99,90',
      limit: 1,
      badge: 'EXCLUSIVO',
      heroIds: ['aurelion'],
      heroChoiceText: 'Imperador Aurelion SSS+ garantido (ou +75 frag.)',
      tokens: 50,
      gold: 6000,
      chests: 6,
      speedups: [
        { id: 'gen_1h', qty: 4, label: '4× Geral 1h' },
        { id: 'gen_3h', qty: 2, label: '2× Geral 3h' },
        { id: 'march_50', qty: 4, label: '4× Marcha 50%' }
      ]
    }
  ];

  // ===== Utilidades =====
  function safeInt(v, fb, min, max) {
    const n = Math.floor(Number(v));
    if (!Number.isFinite(n)) return fb;
    let out = n;
    if (Number.isFinite(min) && out < min) out = min;
    if (Number.isFinite(max) && out > max) out = max;
    return out;
  }
  function clamp(v, min, max) { return Math.min(max, Math.max(min, v)); }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function formatNum(n) { return Math.round(Number(n) || 0).toLocaleString('pt-BR'); }
  function formatCountdown(ms) {
    const s = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
    const d = Math.floor(s / 86400);
    const h = Math.floor((s % 86400) / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    const p2 = (x) => String(x).padStart(2, '0');
    return d > 0 ? (d + 'd ' + p2(h) + 'h ' + p2(m) + 'm') : (p2(h) + ':' + p2(m) + ':' + p2(sec));
  }
  function starStr(n) {
    const k = clamp(safeInt(n, 1, 1, 5), 1, 5);
    return '★'.repeat(k) + '☆'.repeat(5 - k);
  }
  function starMultFor(stars) {
    const s = clamp(safeInt(stars, 1, 1, 5), 1, 5);
    return 1 + (s - 1) * 0.12;
  }
  function pctTxt(v) { return '+' + Math.round((Number(v) || 0) * 100) + '%'; }

  // ===== Estado Persistente (chave própria trono_heroes_gacha_v1) =====
  function makeDefaultState() {
    const unlocked = {};
    const stars = {};
    const shards = {};
    HERO_CATALOG.forEach((h) => {
      if (h.starter) { unlocked[h.id] = true; stars[h.id] = 1; }
      shards[h.id] = 0;
    });
    return {
      version: 1,
      tokens: INITIAL_DEMO_TOKENS,
      demoGrantDone: true,
      unlocked,
      stars,
      shards,
      pity: { s: 0, ss: 0, sss: 0 },
      totalPulls: 0,
      history: [],
      packCycleEnd: Date.now() + PACK_CYCLE_MS,
      packPurchases: {},
      packReceipts: []
    };
  }

  let state = null;
  function loadState() {
    const def = makeDefaultState();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        state = def;
        saveState();
        return state;
      }
      const p = JSON.parse(raw);
      if (!p || typeof p !== 'object') {
        state = def;
        saveState();
        return state;
      }
      def.tokens = safeInt(p.tokens, 0, 0, 999999);
      def.demoGrantDone = !!p.demoGrantDone;
      def.totalPulls = safeInt(p.totalPulls, 0, 0, 9999999);
      if (p.pity && typeof p.pity === 'object') {
        def.pity.s = safeInt(p.pity.s, 0, 0, PITY_TARGETS.s - 1);
        def.pity.ss = safeInt(p.pity.ss, 0, 0, PITY_TARGETS.ss - 1);
        def.pity.sss = safeInt(p.pity.sss, 0, 0, PITY_TARGETS.sss - 1);
      }
      if (p.unlocked && typeof p.unlocked === 'object') {
        Object.keys(p.unlocked).forEach((k) => { if (HERO_MAP[k] && p.unlocked[k]) def.unlocked[k] = true; });
      }
      if (p.stars && typeof p.stars === 'object') {
        Object.keys(p.stars).forEach((k) => { if (HERO_MAP[k]) def.stars[k] = clamp(safeInt(p.stars[k], 1, 1, 5), 1, 5); });
      }
      HERO_CATALOG.forEach((h) => {
        if (h.starter) { def.unlocked[h.id] = true; if (!def.stars[h.id]) def.stars[h.id] = 1; }
      });
      if (p.shards && typeof p.shards === 'object') {
        Object.keys(p.shards).forEach((k) => { if (HERO_MAP[k]) def.shards[k] = safeInt(p.shards[k], 0, 0, 999999); });
      }
      if (Array.isArray(p.history)) def.history = p.history.slice(0, HISTORY_LIMIT);
      const end = safeInt(p.packCycleEnd, 0, 0);
      if (end > Date.now()) {
        def.packCycleEnd = end;
        def.packPurchases = (p.packPurchases && typeof p.packPurchases === 'object') ? Object.assign({}, p.packPurchases) : {};
      } else {
        def.packCycleEnd = Date.now() + PACK_CYCLE_MS;
        def.packPurchases = {};
      }
      if (Array.isArray(p.packReceipts)) def.packReceipts = p.packReceipts.slice(0, 20);
      state = def;
    } catch (_) {
      state = def;
    }
    return state;
  }

  function saveState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (_) {}
  }

  function ensureCycleFresh() {
    if (!state) loadState();
    if (Date.now() >= state.packCycleEnd) {
      state.packCycleEnd = Date.now() + PACK_CYCLE_MS;
      state.packPurchases = {};
      saveState();
    }
  }

  // ===== Monogramas Vetoriais SVG + Cache de Imagem p/ Canvas =====
  function crestGlyph(crest, stroke) {
    if (crest === 'shield') return '<path d="M16 5l9 3.5v7.5c0 6-4 9.5-9 11-5-1.5-9-5-9-11V8.5L16 5z" fill="none" stroke="' + stroke + '" stroke-width="1.3" opacity="0.45"/>';
    if (crest === 'bow')    return '<path d="M10 7c8 2 12 10 0 18M22 7L10 25" fill="none" stroke="' + stroke + '" stroke-width="1.3" opacity="0.4"/>';
    if (crest === 'lance')  return '<path d="M7 25L25 7M20 7h5v5" fill="none" stroke="' + stroke + '" stroke-width="1.5" opacity="0.45"/>';
    if (crest === 'wing')   return '<path d="M4 11c5 0 8 4 12 9 4-5 7-9 12-9-3 6-6 10-12 13-6-3-9-7-12-13z" fill="' + stroke + '" opacity="0.22"/>';
    if (crest === 'anvil')  return '<path d="M8 19h16l-2 4H10l-2-4zm3-5h10v4H11v-4z" fill="' + stroke + '" opacity="0.25"/>';
    if (crest === 'crown')  return '<path d="M7 11l3.5 4L16 7l5.5 8L25 11l-2 10H9L7 11z" fill="' + stroke + '" opacity="0.26"/>';
    if (crest === 'moon')   return '<path d="M19 7a9 9 0 1 0 5 15 7.2 7.2 0 0 1-5-15z" fill="' + stroke + '" opacity="0.28"/>';
    if (crest === 'sun')    return '<circle cx="16" cy="16" r="10.5" fill="none" stroke="' + stroke + '" stroke-width="1.2" stroke-dasharray="3 2" opacity="0.7"/><path d="M16 3l2 4h-4l2-4zm0 26l2-4h-4l2 4zM3 16l4-2v4l-4-2zm26 0l-4-2v4l4-2z" fill="' + stroke + '" opacity="0.55"/>';
    return '<rect x="9" y="10" width="14" height="12" rx="3" fill="none" stroke="' + stroke + '" stroke-width="1.3" opacity="0.35"/>';
  }

  function buildHeroSvg(hero, size) {
    const h = typeof hero === 'string' ? HERO_MAP[hero] : hero;
    if (!h) return '';
    const t = TIERS[h.tier] || TIERS.A;
    const sz = size || 40;
    const gid = 'hgg_' + h.id + '_' + sz;
    const isP = !!t.prismatic;
    const bgDefs = isP
      ? '<linearGradient id="' + gid + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#991b1b"/><stop offset="50%" stop-color="#7e22ce"/><stop offset="100%" stop-color="#0284c7"/></linearGradient>'
      : '<linearGradient id="' + gid + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="' + h.accent + '"/><stop offset="100%" stop-color="#0b1120"/></linearGradient>';
    const borderCol = isP ? '#fde047' : t.border;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="' + sz + '" height="' + sz + '" role="img" aria-label="' + esc(h.name) + '">' +
      '<defs>' + bgDefs + '</defs>' +
      '<path d="M16 1.5L29 6.5v9.8c0 7.6-5.4 12.1-13 14.2C8.4 28.4 3 23.9 3 16.3V6.5L16 1.5z" fill="url(#' + gid + ')" stroke="' + borderCol + '" stroke-width="2"/>' +
      crestGlyph(h.crest, isP ? '#fef08a' : t.color) +
      '<text x="16" y="19.6" text-anchor="middle" fill="#fffbeb" font-family="Georgia,serif" font-size="' + (h.mono.length > 2 ? '9.5' : '11') + '" font-weight="800" letter-spacing="0.4">' + esc(h.mono) + '</text>' +
      (isP ? '<circle cx="16" cy="5.2" r="1.7" fill="#fef08a"/>' : '') +
      '</svg>';
  }

  const PORTRAIT_BASE = 'assets/heroes/';
  function getHeroPortraitUrl(hero) {
    const h = typeof hero === 'string' ? HERO_MAP[hero] : hero;
    return h ? (PORTRAIT_BASE + h.id + '.png') : '';
  }

  function buildHeroPortraitHtml(hero, size) {
    const h = typeof hero === 'string' ? HERO_MAP[hero] : hero;
    if (!h) return '';
    const t = TIERS[h.tier] || TIERS.A;
    const sz = size || 40;
    const borderCol = t.prismatic ? '#fde047' : t.border;
    const url = getHeroPortraitUrl(h);
    const svg = buildHeroSvg(h, sz);
    return '<span class="ts-hg-portrait' + (t.prismatic ? ' prismatic' : '') + '" style="width:' + sz + 'px;height:' + sz + 'px;border-color:' + borderCol + ';">' +
      '<img src="' + esc(url) + '" alt="' + esc(h.name) + '" loading="lazy" decoding="async" onerror="var p=this.parentNode;if(p){this.style.display=\'none\';var s=p.querySelector(\'.ts-hg-svg-fb\');if(s)s.style.display=\'block\';}"/>' +
      '<span class="ts-hg-svg-fb" style="display:none;width:100%;height:100%;">' + svg + '</span>' +
      '</span>';
  }

  const canvasImgCache = Object.create(null);
  function getHeroCanvasImage(id) {
    const h = HERO_MAP[id];
    if (!h) return null;
    if (canvasImgCache[id] !== undefined) return canvasImgCache[id];
    canvasImgCache[id] = null;
    try {
      const png = new Image();
      png.decoding = 'async';
      png.onload = () => {
        if ((png.naturalWidth || png.width) > 0) canvasImgCache[id] = png;
      };
      png.onerror = () => {
        try {
          const svg = buildHeroSvg(h, 64);
          const fb = new Image();
          fb.onload = () => { canvasImgCache[id] = fb; };
          fb.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
        } catch (_) {}
      };
      png.src = getHeroPortraitUrl(h);
    } catch (_) {}
    return canvasImgCache[id];
  }

  // ===== Áudio Web Audio API (respeita botão mudo do jogo) =====
  let audioCtx = null;
  function isMuted() {
    try {
      const mb = document.getElementById('sound-toggle') || document.querySelector('[aria-label*="som" i], [aria-label*="mudo" i]');
      if (mb && (mb.classList.contains('muted') || mb.getAttribute('aria-pressed') === 'false' || /🔇/.test(mb.textContent || ''))) return true;
      if (localStorage.getItem('tds_muted') === '1') return true;
    } catch (_) {}
    return false;
  }
  function playTierChime(tierId) {
    if (isMuted()) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      const now = audioCtx.currentTime;
      const notes = tierId === 'SSS+' ? [523, 659, 784, 1046, 1318]
        : tierId === 'SSS' ? [440, 554, 659, 880]
        : tierId === 'SS'  ? [392, 494, 587, 784]
        : tierId === 'S'   ? [349, 440, 523]
        : [294, 349];
      notes.forEach((freq, i) => {
        const osc = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        osc.type = tierId === 'SSS+' || tierId === 'SSS' ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.065);
        g.gain.setValueAtTime(0.001, now + i * 0.065);
        g.gain.linearRampToValueAtTime(tierId === 'A' ? 0.04 : 0.075, now + i * 0.065 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.065 + 0.36);
        osc.connect(g); g.connect(audioCtx.destination);
        osc.start(now + i * 0.065);
        osc.stop(now + i * 0.065 + 0.38);
      });
    } catch (_) {}
  }

  // ===== Notificação segura =====
  function notify(msg, tone) {
    try {
      if (window.TDS_WORLD_EXP && typeof window.TDS_WORLD_EXP.showToast === 'function') {
        window.TDS_WORLD_EXP.showToast(msg, tone || 'win');
        return;
      }
    } catch (_) {}
    try {
      const el = document.getElementById('ts-ex-toast') || document.getElementById('ts-lo-toast') || document.getElementById('game-toast');
      if (el) {
        el.textContent = String(msg || '');
        el.classList.add('show');
        setTimeout(() => el.classList.remove('show'), 3000);
      }
    } catch (_) {}
  }

  // ===== API de Heróis, Fragmentos & Estrelas =====
  function isUnlocked(id) {
    if (!state) loadState();
    const h = HERO_MAP[id];
    if (!h) return false;
    return !!h.starter || !!state.unlocked[id];
  }
  function getStars(id) {
    if (!state) loadState();
    return clamp(safeInt(state.stars[id], 1, 1, 5), 1, 5);
  }
  function getShards(id) {
    if (!state) loadState();
    return safeInt(state.shards[id], 0, 0, 999999);
  }
  function getHeroById(id) {
    const h = HERO_MAP[id];
    if (!h) return null;
    if (!state) loadState();
    const t = TIERS[h.tier] || TIERS.A;
    const stars = getStars(h.id);
    const sm = starMultFor(stars);
    const b = h.base || {};
    return {
      id: h.id, name: h.name, short: h.short, mono: h.mono,
      tier: h.tier, tierMeta: t, starter: !!h.starter, exclusive: !!h.exclusive,
      icon: h.icon, color: h.color, borderColor: t.border, role: h.role, spec: h.spec,
      shortBonus: h.shortBonus, desc: h.desc,
      stars, shards: getShards(h.id), unlocked: isUnlocked(h.id),
      starMult: sm,
      infMult: (b.infMult || 0) * sm,
      arcMult: (b.arcMult || 0) * sm,
      cavMult: (b.cavMult || 0) * sm,
      speedMult: (b.speedMult || 0) * sm,
      loadMult: (b.loadMult || 0) * sm,
      lootMult: (b.lootMult || 0) * sm,
      defMult: (b.defMult || 0) * sm,
      bossDmgMult: (b.bossDmgMult || 0) * sm,
      rallyDmgMult: (b.rallyDmgMult || 0) * sm,
      woundReduce: Math.min(0.45, (b.woundReduce || 0) * sm)
    };
  }
  function getAllHeroes() {
    return HERO_CATALOG.map((h) => getHeroById(h.id));
  }
  function getUnlockedHeroes() {
    return getAllHeroes().filter((h) => h.unlocked);
  }
  function getHeroEffectiveBonus(id) {
    const h = getHeroById(id);
    if (!h) return { infMult: 0, arcMult: 0, cavMult: 0, speedMult: 0, loadMult: 0, lootMult: 0, defMult: 0, bossDmgMult: 0, rallyDmgMult: 0, woundReduce: 0, stars: 1, tier: 'A' };
    return {
      infMult: h.infMult, arcMult: h.arcMult, cavMult: h.cavMult,
      speedMult: h.speedMult, loadMult: h.loadMult, lootMult: h.lootMult,
      defMult: h.defMult, bossDmgMult: h.bossDmgMult, rallyDmgMult: h.rallyDmgMult,
      woundReduce: h.woundReduce, stars: h.stars, tier: h.tier
    };
  }
  // Maior bônus passivo de defesa de guarnição entre heróis desbloqueados com defMult > 0
  function getDefenseHeroBonus() {
    let best = 0;
    let name = '';
    getUnlockedHeroes().forEach((h) => {
      if (h.defMult > best) { best = h.defMult; name = h.name; }
    });
    return { mult: 1 + best, pct: Math.round(best * 100), heroName: name };
  }
  // Maior bônus de Rally entre heróis desbloqueados
  function getRallyHeroBonus() {
    let best = 0;
    let name = '';
    getUnlockedHeroes().forEach((h) => {
      if (h.rallyDmgMult > best) { best = h.rallyDmgMult; name = h.name; }
    });
    return { mult: 1 + best, pct: Math.round(best * 100), heroName: name };
  }

  function grantHeroOrShards(id, fallbackShards) {
    if (!state) loadState();
    const h = HERO_MAP[id];
    if (!h) return { isNew: false, shardsAdded: 0 };
    const t = TIERS[h.tier] || TIERS.A;
    if (!state.unlocked[id] && !h.starter) {
      state.unlocked[id] = true;
      state.stars[id] = 1;
      saveState();
      return { isNew: true, hero: getHeroById(id), shardsAdded: 0 };
    }
    const amt = safeInt(fallbackShards, t.dupShards, 1, 500);
    state.shards[id] = safeInt(state.shards[id], 0, 0, 999999) + amt;
    saveState();
    return { isNew: false, hero: getHeroById(id), shardsAdded: amt };
  }

  function upgradeHeroStar(id) {
    if (!state) loadState();
    const h = HERO_MAP[id];
    if (!h || !isUnlocked(id)) return { ok: false, msg: 'Herói ainda bloqueado.' };
    const cur = getStars(id);
    if (cur >= 5) return { ok: false, msg: h.name + ' já está em 5★ máximo!' };
    const t = TIERS[h.tier] || TIERS.A;
    const cost = t.starCosts[cur] || 20;
    const have = getShards(id);
    if (have < cost) return { ok: false, msg: 'Faltam ' + (cost - have) + ' fragmentos (' + have + '/' + cost + ').' };
    state.shards[id] = have - cost;
    state.stars[id] = cur + 1;
    saveState();
    playTierChime(h.tier);
    notify('⭐ ' + h.name + ' evoluiu para ' + (cur + 1) + '★! (+12% nas passivas)', 'win');
    refreshAllUi();
    return { ok: true, stars: cur + 1 };
  }

  // ===== Fichas de Recrutamento =====
  function getTokens() {
    if (!state) loadState();
    return safeInt(state.tokens, 0, 0, 999999);
  }
  function addTokens(qty) {
    if (!state) loadState();
    const n = safeInt(qty, 0, 0, 9999);
    if (n <= 0) return 0;
    state.tokens = safeInt(state.tokens, 0, 0, 999999) + n;
    saveState();
    refreshAllUi();
    return n;
  }

  // ===== Recrutamento (1× / 10×) com Pity Persistente =====
  function pickFromTier(tierId) {
    const pool = HERO_CATALOG.filter((h) => h.tier === tierId && !h.exclusive);
    if (!pool.length) return HERO_CATALOG[0];
    // Pequena preferência para não desbloqueados ao sortear dentro do mesmo tier
    const locked = pool.filter((h) => !isUnlocked(h.id));
    if (locked.length && Math.random() < 0.65) return locked[Math.floor(Math.random() * locked.length)];
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function rollSingle() {
    state.pity.s = safeInt(state.pity.s, 0, 0) + 1;
    state.pity.ss = safeInt(state.pity.ss, 0, 0) + 1;
    state.pity.sss = safeInt(state.pity.sss, 0, 0) + 1;
    state.totalPulls = safeInt(state.totalPulls, 0, 0) + 1;

    let tier = 'A';
    if (state.pity.sss >= PITY_TARGETS.sss) {
      tier = 'SSS';
    } else if (state.pity.ss >= PITY_TARGETS.ss) {
      tier = 'SS';
    } else if (state.pity.s >= PITY_TARGETS.s) {
      tier = 'S';
    } else {
      const r = Math.random() * 100;
      let acc = 0;
      for (let i = 0; i < GACHA_RATES.length; i++) {
        acc += GACHA_RATES[i].pct;
        if (r < acc) { tier = GACHA_RATES[i].tier; break; }
      }
    }

    if (tier === 'SSS') { state.pity.sss = 0; state.pity.ss = 0; state.pity.s = 0; }
    else if (tier === 'SS') { state.pity.ss = 0; state.pity.s = 0; }
    else if (tier === 'S') { state.pity.s = 0; }

    const picked = pickFromTier(tier);
    const res = grantHeroOrShards(picked.id);
    const entry = {
      ts: Date.now(),
      heroId: picked.id,
      name: picked.name,
      tier: picked.tier,
      isNew: res.isNew,
      shards: res.shardsAdded
    };
    state.history.unshift(entry);
    if (state.history.length > HISTORY_LIMIT) state.history = state.history.slice(0, HISTORY_LIMIT);
    return entry;
  }

  let lastReveal = [];
  let showChances = false;
  function performPull(count) {
    if (!state) loadState();
    const n = count === 10 ? 10 : 1;
    if (state.tokens < n) {
      notify('Fichas insuficientes (' + state.tokens + '/' + n + '). Ganhe em Baús, Chefes, Caravana ou Pacotes!', 'err');
      return null;
    }
    state.tokens -= n;
    const results = [];
    for (let i = 0; i < n; i++) results.push(rollSingle());
    saveState();
    lastReveal = results;

    let bestTier = 'A';
    results.forEach((r) => {
      if ((TIERS[r.tier]?.order || 0) > (TIERS[bestTier]?.order || 0)) bestTier = r.tier;
    });
    playTierChime(bestTier);
    renderRecruitModal();
    refreshAllUi();
    return results;
  }

  // ===== Entrega de Recompensas de Pacote =====
  function grantGold(amt) {
    const n = safeInt(amt, 0, 0);
    if (n <= 0) return false;
    try {
      if (window.TDS_GAME && typeof window.TDS_GAME.addGold === 'function') {
        const ok = !!window.TDS_GAME.addGold(n);
        if (ok) {
          if (window.TDS_SPEEDUPS && typeof window.TDS_SPEEDUPS.syncShopGold === 'function') window.TDS_SPEEDUPS.syncShopGold();
          if (window.TDS_LOJA_EXTRA && typeof window.TDS_LOJA_EXTRA.syncGold === 'function') window.TDS_LOJA_EXTRA.syncGold();
          return true;
        }
      }
    } catch (_) {}
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && p.resources) {
          p.resources.gold = safeInt(p.resources.gold, 0, 0) + n;
          localStorage.setItem(SAVE_KEY, JSON.stringify(p));
          if (window.TDS_SPEEDUPS && typeof window.TDS_SPEEDUPS.syncShopGold === 'function') window.TDS_SPEEDUPS.syncShopGold();
          if (window.TDS_LOJA_EXTRA && typeof window.TDS_LOJA_EXTRA.syncGold === 'function') window.TDS_LOJA_EXTRA.syncGold();
          return true;
        }
      }
    } catch (_) {}
    return false;
  }

  function deliverPackRewards(pack, txMeta) {
    if (!state) loadState();
    ensureCycleFresh();
    const bought = safeInt(state.packPurchases[pack.id], 0, 0);
    if (bought >= pack.limit) return { ok: false, msg: 'Limite atingido nesta rotação.' };

    state.packPurchases[pack.id] = bought + 1;
    const summary = [];

    // Herói prioritário (primeiro bloqueado do pacote, senão converte em fragmentos)
    const targetHeroId = pack.heroIds.find((hid) => !isUnlocked(hid)) || pack.heroIds[0];
    if (targetHeroId) {
      const fragBonus = pack.tier === 'SSS+' ? 75 : (pack.tier === 'SSS' ? 45 : (pack.tier === 'SS' ? 30 : 25));
      const res = grantHeroOrShards(targetHeroId, fragBonus);
      summary.push(res.isNew ? (res.hero.name + ' DESBLOQUEADO') : ('+' + res.shardsAdded + ' frag. ' + res.hero.short));
    }
    if (pack.bonusShards) {
      Object.keys(pack.bonusShards).forEach((hid) => {
        const q = safeInt(pack.bonusShards[hid], 0, 0);
        if (q > 0 && HERO_MAP[hid]) {
          state.shards[hid] = safeInt(state.shards[hid], 0, 0) + q;
          summary.push('+' + q + ' frag. ' + HERO_MAP[hid].short);
        }
      });
    }
    if (pack.tokens > 0) {
      state.tokens = safeInt(state.tokens, 0, 0) + pack.tokens;
      summary.push('+' + pack.tokens + ' Fichas');
    }
    if (pack.gold > 0) {
      grantGold(pack.gold);
      summary.push('+' + formatNum(pack.gold) + ' Ouro');
    }
    if (pack.chests > 0) {
      try {
        if (window.TDS_WORLD_RPG && typeof window.TDS_WORLD_RPG.addChests === 'function') {
          window.TDS_WORLD_RPG.addChests(pack.chests);
        }
      } catch (_) {}
      summary.push('+' + pack.chests + ' Baú(s)');
    }
    if (Array.isArray(pack.speedups)) {
      pack.speedups.forEach((sp) => {
        try {
          if (window.TDS_SPEEDUPS && typeof window.TDS_SPEEDUPS.addItem === 'function') {
            window.TDS_SPEEDUPS.addItem(sp.id, sp.qty, 'pack');
          }
        } catch (_) {}
      });
      summary.push(pack.speedups.map((x) => x.label).join(', '));
    }

    state.packReceipts.unshift({
      ts: Date.now(), packId: pack.id, title: pack.title,
      mode: (txMeta && txMeta.mode) || 'demo', txId: (txMeta && txMeta.txId) || ('demo_' + Date.now())
    });
    if (state.packReceipts.length > 20) state.packReceipts = state.packReceipts.slice(0, 20);
    saveState();
    playTierChime(pack.tier);
    notify('🎁 ' + pack.title + ' entregue' + (txMeta && txMeta.mode === 'demo' ? ' (DEMO)' : '') + ': ' + summary.slice(0, 3).join(' • ') + '!', 'win');
    refreshAllUi();
    return { ok: true, summary };
  }

  // ===== Adaptador de Checkout (window.TDS_CHECKOUT) =====
  let externalProvider = null;
  function openDemoConfirmModal(pack, onConfirm) {
    let ov = document.getElementById(DEMO_MODAL_ID);
    if (!ov) {
      ov = document.createElement('div');
      ov.id = DEMO_MODAL_ID;
      ov.setAttribute('role', 'dialog');
      ov.setAttribute('aria-modal', 'true');
      ov.addEventListener('click', (e) => { if (e.target === ov) ov.style.display = 'none'; });
      document.body.appendChild(ov);
    }
    const t = TIERS[pack.tier] || TIERS.S;
    ov.style.display = 'flex';
    ov.innerHTML =
      '<div class="ts-hg-demo-card" style="border-color:' + t.border + ';">' +
        '<div class="ts-hg-mhead"><h3>🧪 Confirmação — Modo Teste / Demo</h3><button type="button" class="ts-hg-x" id="ts-hg-demo-x">✕</button></div>' +
        '<div class="ts-hg-demo-warn">⚠️ Nenhum gateway de pagamento real (Pix / Google Play Billing) está ativo para pacotes nesta build. Nenhuma cobrança financeira será feita em ' + esc(pack.priceLabel) + '.</div>' +
        '<div class="ts-hg-demo-box">' +
          '<div><span class="ts-hg-tier ' + (t.prismatic ? 'prismatic' : '') + '" style="--tc:' + t.color + ';--tb:' + t.border + ';">' + esc(t.label) + '</span> <strong>' + esc(pack.title) + '</strong></div>' +
          '<div class="ts-hg-muted" style="margin-top:5px;">Você receberá (teste): ' + esc(pack.heroChoiceText) + ', <strong>' + pack.tokens + '× Fichas</strong>, <strong>+' + formatNum(pack.gold) + ' Ouro</strong>, <strong>' + pack.chests + '× Baú(s)</strong> e ' + esc(pack.speedups.map((x) => x.label).join(' + ')) + '.</div>' +
        '</div>' +
        '<div class="ts-hg-row">' +
          '<button type="button" class="ts-hg-btn alt" id="ts-hg-demo-cancel">Cancelar</button>' +
          '<button type="button" class="ts-hg-btn gold" id="ts-hg-demo-ok">Simular Entrega (Demo)</button>' +
        '</div>' +
      '</div>';
    ov.querySelector('#ts-hg-demo-x').onclick = () => { ov.style.display = 'none'; };
    ov.querySelector('#ts-hg-demo-cancel').onclick = () => { ov.style.display = 'none'; };
    ov.querySelector('#ts-hg-demo-ok').onclick = () => {
      ov.style.display = 'none';
      if (typeof onConfirm === 'function') onConfirm({ ok: true, mode: 'demo', txId: 'demo_' + Date.now() });
    };
  }

  const CHECKOUT_API = {
    mode: 'demo',
    isRealGatewayConfigured: () => typeof externalProvider === 'function',
    /**
     * Plugue aqui o provedor real (ex.: Pix PagBank / Play Billing / validação server-side).
     * Assinatura esperada: async function(pack) { return { ok: true, txId: '...' }; }
     */
    registerProvider(fn) {
      if (typeof fn === 'function') {
        externalProvider = fn;
        CHECKOUT_API.mode = 'live';
        refreshPacksPanel();
        return true;
      }
      return false;
    },
    clearProvider() {
      externalProvider = null;
      CHECKOUT_API.mode = 'demo';
      refreshPacksPanel();
    },
    startPurchase(packId) {
      ensureCycleFresh();
      const pack = PACKS.find((p) => p.id === packId);
      if (!pack) return { ok: false, msg: 'Pacote inválido.' };
      if (safeInt(state.packPurchases[pack.id], 0, 0) >= pack.limit) {
        notify('Você já atingiu o limite deste pacote nesta rotação.', 'err');
        return { ok: false, msg: 'Limite atingido.' };
      }
      if (typeof externalProvider === 'function') {
        return Promise.resolve(externalProvider(Object.assign({}, pack)))
          .then((res) => {
            if (res && res.ok) return deliverPackRewards(pack, { mode: 'live', txId: res.txId || ('tx_' + Date.now()) });
            notify((res && res.msg) || 'Pagamento não concluído.', 'err');
            return res || { ok: false };
          })
          .catch(() => { notify('Erro ao comunicar com o gateway.', 'err'); return { ok: false }; });
      }
      openDemoConfirmModal(pack, (tx) => deliverPackRewards(pack, tx));
      return { ok: true, mode: 'demo-prompt' };
    }
  };
  window.TDS_CHECKOUT = CHECKOUT_API;

  // ===== Estilos =====
  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const s = document.createElement('style');
    s.id = STYLE_ID;
    s.textContent = [
      '@keyframes tsHgPrism { 0% { background-position: 0% 50%; } 50% { background-position: 100% 50%; } 100% { background-position: 0% 50%; } }',
      '@keyframes tsHgPop { 0% { opacity: 0; transform: scale(0.76) translateY(8px); } 100% { opacity: 1; transform: scale(1) translateY(0); } }',
      '.ts-hg-tier { display: inline-flex; align-items: center; justify-content: center; padding: 1px 6px; border-radius: 6px; font: 900 9.5px/1.25 "Inter", system-ui, sans-serif; color: var(--tc, #f8fafc); border: 1px solid var(--tb, #64748b); background: rgba(15,23,42,0.92); letter-spacing: 0.3px; white-space: nowrap; flex-shrink: 0; }',
      '.ts-hg-tier.prismatic { background: linear-gradient(120deg,#991b1b,#9333ea,#0284c7,#d97706); background-size: 240% 240%; animation: tsHgPrism 3.2s ease infinite; color: #fffbeb; border-color: #fde047; box-shadow: 0 0 10px rgba(251,146,60,0.45); }',
      '.ts-hg-muted { color: #94a3b8; font-size: 10.6px; line-height: 1.3; }',
      '.ts-hg-row { display: flex; align-items: center; gap: 6px; }',
      '.ts-hg-btn { border: 1px solid rgba(250,204,21,0.55); border-radius: 9px; padding: 7px 10px; font: 800 11px/1.15 "Inter", system-ui, sans-serif; cursor: pointer; background: linear-gradient(180deg,#1f2c46,#131b2e); color: #fef3c7; white-space: nowrap; }',
      '.ts-hg-btn.gold { background: linear-gradient(180deg,#f59e0b,#b45309); color: #160c02; border-color: #fde68a; }',
      '.ts-hg-btn.crimson { background: linear-gradient(180deg,#dc2626,#7f1d1d); color: #fff1f2; border-color: #fca5a5; }',
      '.ts-hg-btn.violet { background: linear-gradient(180deg,#9333ea,#581c87); color: #faf5ff; border-color: #d8b4fe; }',
      '.ts-hg-btn.prism { background: linear-gradient(120deg,#b91c1c,#7e22ce,#0369a1); background-size: 220% 220%; animation: tsHgPrism 3.6s ease infinite; color: #fffbeb; border-color: #fde047; }',
      '.ts-hg-btn.alt { background: rgba(30,41,59,0.9); color: #cbd5e1; border-color: rgba(148,163,184,0.35); }',
      '.ts-hg-btn.sm { padding: 4px 8px; font-size: 10px; border-radius: 7px; }',
      '.ts-hg-btn:disabled { opacity: 0.48; cursor: not-allowed; animation: none; }',
      /* Painel Pacotes na Loja */
      '#' + PACKS_PANEL_ID + ' { display: none; flex-direction: column; gap: 9px; padding-bottom: 24px; font-family: "Inter", system-ui, sans-serif; }',
      '.ts-hg-phead { background: linear-gradient(135deg,rgba(24,33,56,0.96),rgba(13,18,32,0.96)); border: 1px solid rgba(217,178,74,0.42); border-radius: 12px; padding: 10px; display: flex; flex-direction: column; gap: 6px; }',
      '.ts-hg-phead-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; }',
      '.ts-hg-demo-pill { display: inline-flex; align-items: center; gap: 4px; padding: 2px 7px; border-radius: 999px; background: rgba(234,179,8,0.16); border: 1px solid rgba(250,204,21,0.55); color: #fde047; font: 800 9.4px/1.2 "Inter", system-ui, sans-serif; }',
      '.ts-hg-pack { position: relative; background: linear-gradient(180deg,rgba(19,27,44,0.96),rgba(11,16,28,0.98)); border: 1.5px solid var(--tb,#d9b24a); border-radius: 13px; padding: 10px; display: flex; flex-direction: column; gap: 7px; box-shadow: 0 6px 18px rgba(0,0,0,0.45); overflow: hidden; }',
      '.ts-hg-pack.prismatic { border-color: #fde047; background: linear-gradient(155deg,rgba(69,10,10,0.92),rgba(46,16,101,0.94),rgba(12,74,110,0.92)); }',
      '.ts-hg-pack-top { display: flex; align-items: center; gap: 9px; min-width: 0; }',
      '.ts-hg-pack-top svg, .ts-hg-hcard-top svg, .ts-hg-rcard svg { flex-shrink: 0; display: block; }',
      '.ts-hg-portrait { position: relative; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; border-radius: 9px; overflow: hidden; border: 1.5px solid #64748b; background: #0f172a; box-shadow: 0 2px 8px rgba(0,0,0,0.45); }',
      '.ts-hg-portrait.prismatic { border-color: #fde047; box-shadow: 0 0 10px rgba(251,146,60,0.5); }',
      '.ts-hg-portrait img { width: 100%; height: 100%; object-fit: cover; object-position: 50% 18%; display: block; }',
      '.ts-hg-portrait .ts-hg-svg-fb { align-items: center; justify-content: center; }',
      '.ts-hg-pack-meta { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 2px; }',
      '.ts-hg-pack-title { font: 800 12.6px/1.18 "Inter", system-ui, sans-serif; color: #fef3c7; }',
      '.ts-hg-pack-items { display: flex; flex-wrap: wrap; gap: 4px; }',
      '.ts-hg-chip { font: 700 9.6px/1.15 "Inter", system-ui, sans-serif; padding: 3px 6px; border-radius: 6px; background: rgba(255,255,255,0.06); border: 1px solid rgba(217,178,74,0.22); color: #e2e8f0; }',
      '.ts-hg-pack-foot { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; }',
      /* Modal de Recrutamento & Confirmação Demo */
      '#' + RECRUIT_MODAL_ID + ', #' + DEMO_MODAL_ID + ' { position: fixed; inset: 0; z-index: 1000030; background: rgba(3,7,18,0.82); backdrop-filter: blur(4px); display: none; align-items: center; justify-content: center; padding: 12px; font-family: "Inter", system-ui, sans-serif; }',
      '.ts-hg-modal, .ts-hg-demo-card { width: 100%; max-width: 410px; max-height: 90vh; display: flex; flex-direction: column; background: linear-gradient(180deg,#131b2e,#0b101d); border: 1.5px solid #d9b24a; border-radius: 14px; color: #f8fafc; overflow: hidden; box-shadow: 0 20px 50px rgba(0,0,0,0.75); }',
      '.ts-hg-demo-card { padding: 12px; gap: 10px; }',
      '.ts-hg-mhead { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 10px 12px; background: rgba(26,36,56,0.9); border-bottom: 1px solid rgba(217,178,74,0.3); }',
      '.ts-hg-demo-card .ts-hg-mhead { padding: 0 0 8px; background: none; }',
      '.ts-hg-mhead h3 { margin: 0; font: 800 13.5px/1.2 "Inter", system-ui, sans-serif; color: #fef3c7; }',
      '.ts-hg-x { width: 28px; height: 28px; border-radius: 8px; border: 1px solid rgba(217,178,74,0.4); background: rgba(15,23,42,0.85); color: #fef3c7; font-size: 13px; cursor: pointer; flex-shrink: 0; }',
      '.ts-hg-mbody { overflow-y: auto; -webkit-overflow-scrolling: touch; padding: 10px 12px; display: flex; flex-direction: column; gap: 9px; }',
      '.ts-hg-pity-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px; }',
      '.ts-hg-pity-box { background: rgba(2,6,23,0.52); border: 1px solid rgba(255,255,255,0.1); border-radius: 8px; padding: 5px 6px; display: flex; flex-direction: column; gap: 3px; font-size: 9.4px; }',
      '.ts-hg-bar { height: 5px; border-radius: 999px; background: rgba(255,255,255,0.1); overflow: hidden; }',
      '.ts-hg-bar i { display: block; height: 100%; border-radius: 999px; }',
      '.ts-hg-reveal { display: grid; grid-template-columns: repeat(5, 1fr); gap: 5px; }',
      '.ts-hg-reveal.single { grid-template-columns: 1fr; max-width: 170px; margin: 0 auto; width: 100%; }',
      '.ts-hg-rcard { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 2px; padding: 6px 3px; border-radius: 9px; background: rgba(15,23,42,0.94); border: 1.5px solid var(--tb,#64748b); box-shadow: 0 0 12px var(--tg,transparent); animation: tsHgPop 0.28s ease backwards; min-width: 0; }',
      '.ts-hg-rcard-name { font: 700 8.5px/1.15 "Inter", system-ui, sans-serif; color: #f8fafc; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 100%; }',
      '.ts-hg-rcard-sub { font: 700 8px/1.1 "Inter", system-ui, sans-serif; color: #fde047; }',
      '.ts-hg-chances { background: rgba(2,6,23,0.62); border: 1px solid rgba(217,178,74,0.3); border-radius: 10px; padding: 8px; display: flex; flex-direction: column; gap: 4px; font-size: 10.2px; }',
      '.ts-hg-ch-row { display: flex; justify-content: space-between; align-items: center; gap: 6px; padding: 3px 0; border-bottom: 1px solid rgba(255,255,255,0.06); }',
      '.ts-hg-ch-row:last-child { border-bottom: 0; }',
      '.ts-hg-hist-wrap { position: relative; }',
      '.ts-hg-hist-wrap::after { content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 22px; background: linear-gradient(to bottom, rgba(11,16,29,0), rgba(11,16,29,0.96)); pointer-events: none; border-radius: 0 0 8px 8px; opacity: 0; transition: opacity 0.15s ease; }',
      '.ts-hg-hist-wrap.has-scroll::after { opacity: 1; }',
      '.ts-hg-hist { display: flex; flex-direction: column; gap: 4px; max-height: 128px; overflow-y: auto; padding-bottom: 14px; -webkit-overflow-scrolling: touch; }',
      '.ts-hg-hist-row { display: flex; justify-content: space-between; align-items: center; gap: 6px; padding: 4px 7px; border-radius: 7px; background: rgba(255,255,255,0.045); font-size: 9.8px; }',
      '.ts-hg-hist-left { display: flex; align-items: center; gap: 6px; min-width: 0; flex: 1; }',
      '.ts-hg-hist-left .ts-hg-portrait { border-radius: 50%; }',
      '.ts-hg-hist-name { font-weight: 700; color: #f8fafc; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
      '.ts-hg-demo-warn { padding: 8px 10px; border-radius: 9px; background: rgba(120,53,15,0.45); border: 1px solid rgba(250,204,21,0.55); color: #fef08a; font-size: 11px; line-height: 1.35; }',
      '.ts-hg-demo-box { padding: 9px 10px; border-radius: 10px; background: rgba(15,23,42,0.8); border: 1px solid rgba(255,255,255,0.12); font-size: 11px; }',
      /* Crônicas > Heróis Card */
      '#' + CR_CARD_ID + ' { background: linear-gradient(180deg,#1a1f36,#111524); border: 1.5px solid #d9b24a; border-radius: 11px; padding: 9px; margin-bottom: 9px; color: #f8fafc; font-family: "Inter", system-ui, sans-serif; display: flex; flex-direction: column; gap: 7px; }',
      '.ts-hg-roster { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }',
      '.ts-hg-hcard { background: rgba(2,6,23,0.52); border: 1px solid var(--tb,#475569); border-radius: 9px; padding: 6px; display: flex; flex-direction: column; gap: 4px; min-width: 0; }',
      '.ts-hg-roster > .ts-hg-hcard:last-child:nth-child(odd), .ts-hg-hcard.wide { grid-column: 1 / -1; background: linear-gradient(155deg,rgba(69,10,10,0.44),rgba(46,16,101,0.48),rgba(15,23,42,0.86)); padding: 8px 10px; }',
      '.ts-hg-hcard.locked { opacity: 0.78; filter: saturate(0.68); }',
      '.ts-hg-hcard-top { display: flex; align-items: center; gap: 6px; min-width: 0; }',
      '.ts-hg-hcard-name { font: 800 10.2px/1.15 "Inter", system-ui, sans-serif; color: #f8fafc; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }',
      '.ts-hg-stars { color: #facc15; font-size: 9px; letter-spacing: 0.5px; }',
      '.ts-hg-lock-link { border: 1px solid rgba(192,132,252,0.62); background: linear-gradient(180deg,rgba(88,28,135,0.82),rgba(46,16,101,0.95)); color: #f3e8ff; border-radius: 999px; padding: 3px 9px; font: 800 9.1px/1.1 "Inter", system-ui, sans-serif; cursor: pointer; white-space: nowrap; }',
      '.ts-hg-lock-link.gold { border-color: rgba(250,204,21,0.65); background: linear-gradient(180deg,rgba(161,98,7,0.82),rgba(113,63,18,0.95)); color: #fef3c7; }',
      /* Eventos Callout */
      '#' + EV_CARD_ID + ' { background: linear-gradient(135deg,rgba(46,16,101,0.85),rgba(19,28,46,0.96)); border: 1.5px solid rgba(192,132,252,0.65); border-radius: 12px; padding: 9px 10px; margin-bottom: 10px; display: flex; flex-direction: column; gap: 6px; color: #f8fafc; font-family: "Inter", system-ui, sans-serif; }'
    ].join('\n');
    document.head.appendChild(s);
  }

  function buildAltarTitleIconSvg() {
    return '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" style="flex-shrink:0;">' +
      '<defs><linearGradient id="tsHgAltarCrown" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fde047"/><stop offset="100%" stop-color="#d97706"/></linearGradient></defs>' +
      '<path d="M3.5 18h17v2.3h-17V18Zm.8-2.1L2.6 7.4 8 11.4 12 4.3l4 7.1 5.4-4-1.7 8.5H4.3Z" fill="url(#tsHgAltarCrown)" stroke="#fef08a" stroke-width="1.1" stroke-linejoin="round"/>' +
      '<circle cx="12" cy="11.5" r="2.1" fill="#c084fc" stroke="#fffbeb" stroke-width="0.9"/>' +
      '</svg>';
  }

  function resolveHistoryHero(r) {
    if (r && r.heroId && HERO_MAP[r.heroId]) return HERO_MAP[r.heroId];
    const target = String((r && r.name) || '').trim().toLowerCase();
    return HERO_CATALOG.find((x) => x.name.toLowerCase() === target || x.short.toLowerCase() === target) || HERO_CATALOG[0];
  }

  // ===== UI: Modal de Recrutamento =====
  function renderRecruitModal() {
    let ov = document.getElementById(RECRUIT_MODAL_ID);
    if (!ov) return;
    if (ov.style.display !== 'flex') return;
    if (!state) loadState();
    const tokens = getTokens();
    const ps = state.pity.s, pss = state.pity.ss, psss = state.pity.sss;

    const revealHtml = lastReveal.length
      ? '<div class="ts-hg-reveal' + (lastReveal.length === 1 ? ' single' : '') + '">' +
        lastReveal.map((r, i) => {
          const h = HERO_MAP[r.heroId] || HERO_CATALOG[0];
          const t = TIERS[r.tier] || TIERS.A;
          return '<div class="ts-hg-rcard" style="--tb:' + t.border + ';--tg:' + t.glow + ';animation-delay:' + (i * 0.045) + 's;">' +
            buildHeroPortraitHtml(h, lastReveal.length === 1 ? 52 : 36) +
            '<span class="ts-hg-tier ' + (t.prismatic ? 'prismatic' : '') + '" style="--tc:' + t.color + ';--tb:' + t.border + ';">' + esc(t.label) + '</span>' +
            '<div class="ts-hg-rcard-name">' + esc(h.short) + '</div>' +
            '<div class="ts-hg-rcard-sub">' + (r.isNew ? 'NOVO!' : ('+' + r.shards + ' frag.')) + '</div>' +
            '</div>';
        }).join('') +
        '</div>'
      : '<div class="ts-hg-muted" style="text-align:center;padding:10px 6px;background:rgba(2,6,23,0.45);border-radius:9px;border:1px dashed rgba(217,178,74,0.35);">Use suas <strong>Fichas de Recrutamento</strong> para convocar heróis S, SS e SSS ou fragmentos de evolução!</div>';

    const chancesHtml = showChances
      ? '<div class="ts-hg-chances">' +
          '<div style="font-weight:800;color:#fef08a;font-size:10.6px;">📊 Tabela de Probabilidades (Total: 100,0%)</div>' +
          GACHA_RATES.map((r) => {
            const t = TIERS[r.tier];
            return '<div class="ts-hg-ch-row"><span><span class="ts-hg-tier" style="--tc:' + t.color + ';--tb:' + t.border + ';">' + esc(t.label) + '</span> ' + esc(r.label) + '<div class="ts-hg-muted" style="font-size:9.3px;">' + esc(r.desc) + '</div></span><strong>' + r.pct.toFixed(1).replace('.', ',') + '%</strong></div>';
          }).join('') +
          '<div class="ts-hg-muted" style="font-size:9.5px;margin-top:2px;">• <strong style="color:#fde047;">SSS+ (Imperador Aurelion)</strong>: exclusivo do <strong>Evento Supremo SSS+</strong> na aba <em>Loja → Pacotes</em>.<br>• Pity garantido: <strong>S</strong> (10) • <strong>SS</strong> (50) • <strong>SSS</strong> (100). Ao obter SSS, S/SS/SSS reiniciam; ao obter SS, S/SS reiniciam.<br>• Duplicatas convertem automaticamente em <strong>Fragmentos</strong> (1★ → 5★).</div>' +
        '</div>'
      : '';

    const histHtml = state.history.length
      ? state.history.slice(0, 12).map((r) => {
          const h = resolveHistoryHero(r);
          const t = TIERS[r.tier] || TIERS[h.tier] || TIERS.A;
          return '<div class="ts-hg-hist-row">' +
            '<span class="ts-hg-hist-left">' +
              buildHeroPortraitHtml(h, 22) +
              '<span class="ts-hg-tier ' + (t.prismatic ? 'prismatic' : '') + '" style="--tc:' + t.color + ';--tb:' + t.border + ';">' + esc(t.label) + '</span>' +
              '<span class="ts-hg-hist-name">' + esc(r.name || h.name) + '</span>' +
            '</span>' +
            '<span style="color:' + (r.isNew ? '#86efac' : '#fde047') + ';font-weight:700;flex-shrink:0;">' + (r.isNew ? 'NOVO' : ('+' + r.shards + ' frag.')) + '</span>' +
          '</div>';
        }).join('')
      : '<div class="ts-hg-muted" style="text-align:center;">Nenhum recrutamento registrado ainda.</div>';

    ov.innerHTML =
      '<div class="ts-hg-modal">' +
        '<div class="ts-hg-mhead"><h3 style="display:flex;align-items:center;gap:6px;">' + buildAltarTitleIconSvg() + '<span>Altar de Recrutamento</span></h3><button type="button" class="ts-hg-x" id="ts-hg-rec-x">✕</button></div>' +
        '<div class="ts-hg-mbody">' +
          '<div class="ts-hg-row" style="justify-content:space-between;flex-wrap:wrap;">' +
            '<span style="font-size:12px;font-weight:800;color:#fef08a;">🎟️ Fichas: <strong id="ts-hg-rec-tok">' + formatNum(tokens) + '</strong></span>' +
            '<button type="button" class="ts-hg-btn alt sm" id="ts-hg-chances-btn">' + (showChances ? 'Ocultar Chances' : '? Chances') + '</button>' +
          '</div>' +
          '<div class="ts-hg-pity-grid">' +
            '<div class="ts-hg-pity-box"><div style="color:#facc15;font-weight:800;">S: ' + ps + '/10</div><div class="ts-hg-bar"><i style="width:' + Math.min(100, (ps / 10) * 100) + '%;background:#facc15;"></i></div></div>' +
            '<div class="ts-hg-pity-box"><div style="color:#f87171;font-weight:800;">SS: ' + pss + '/50</div><div class="ts-hg-bar"><i style="width:' + Math.min(100, (pss / 50) * 100) + '%;background:#ef4444;"></i></div></div>' +
            '<div class="ts-hg-pity-box"><div style="color:#c084fc;font-weight:800;">SSS: ' + psss + '/100</div><div class="ts-hg-bar"><i style="width:' + Math.min(100, (psss / 100) * 100) + '%;background:#a855f7;"></i></div></div>' +
          '</div>' +
          chancesHtml +
          revealHtml +
          '<div class="ts-hg-row">' +
            '<button type="button" class="ts-hg-btn gold" style="flex:1;" id="ts-hg-pull-1"' + (tokens < 1 ? ' disabled' : '') + '>1× (1 Ficha)</button>' +
            '<button type="button" class="ts-hg-btn violet" style="flex:1;" id="ts-hg-pull-10"' + (tokens < 10 ? ' disabled' : '') + '>10× (10 Fichas)</button>' +
          '</div>' +
          '<div class="ts-hg-row" style="justify-content:space-between;">' +
            '<span class="ts-hg-muted">Ganhe fichas em Baús, Chefes, Caravana e 3/3 Diárias.</span>' +
            '<button type="button" class="ts-hg-btn alt sm" id="ts-hg-goto-packs">Pacotes</button>' +
          '</div>' +
          '<div style="font-size:10.4px;font-weight:800;color:#cbd5e1;margin-top:2px;">📜 Histórico Recente (' + state.history.length + ')</div>' +
          '<div class="ts-hg-hist-wrap" id="ts-hg-hist-wrap"><div class="ts-hg-hist" id="ts-hg-hist-list">' + histHtml + '</div></div>' +
        '</div>' +
      '</div>';

    const histWrap = ov.querySelector('#ts-hg-hist-wrap');
    const histList = ov.querySelector('#ts-hg-hist-list');
    if (histWrap && histList) {
      const syncFade = () => {
        const canScroll = histList.scrollHeight > histList.clientHeight + 3;
        const atBottom = histList.scrollTop + histList.clientHeight >= histList.scrollHeight - 4;
        histWrap.classList.toggle('has-scroll', canScroll && !atBottom);
      };
      histList.addEventListener('scroll', syncFade, { passive: true });
      requestAnimationFrame(syncFade);
    }

    ov.querySelector('#ts-hg-rec-x').onclick = () => { ov.style.display = 'none'; };
    ov.querySelector('#ts-hg-chances-btn').onclick = () => { showChances = !showChances; renderRecruitModal(); };
    ov.querySelector('#ts-hg-pull-1').onclick = () => performPull(1);
    ov.querySelector('#ts-hg-pull-10').onclick = () => performPull(10);
    ov.querySelector('#ts-hg-goto-packs').onclick = () => {
      ov.style.display = 'none';
      openPacksTab();
    };
  }

  function openRecruitModal() {
    injectStyles();
    let ov = document.getElementById(RECRUIT_MODAL_ID);
    if (!ov) {
      ov = document.createElement('div');
      ov.id = RECRUIT_MODAL_ID;
      ov.setAttribute('role', 'dialog');
      ov.setAttribute('aria-modal', 'true');
      ov.addEventListener('click', (e) => { if (e.target === ov) ov.style.display = 'none'; });
      document.body.appendChild(ov);
    }
    ov.style.display = 'flex';
    renderRecruitModal();
  }

  function openPacksTab() {
    try {
      const crOv = document.getElementById('ts-cr-overlay');
      if (crOv) crOv.style.display = 'none';
      const loOv = document.getElementById('ts-lo-overlay');
      if (loOv) loOv.style.display = 'none';
    } catch (_) {}
    const shopNav = document.querySelector('.nav-btn[data-tab="shop"]');
    if (shopNav) shopNav.click();
    setTimeout(() => {
      if (window.TDS_SPEEDUPS && typeof window.TDS_SPEEDUPS.openShopTab === 'function') {
        window.TDS_SPEEDUPS.openShopTab('packs');
      } else {
        const b = document.querySelector('[data-sp-stab="packs"]');
        if (b) b.click();
      }
      refreshPacksPanel();
    }, 60);
  }

  // ===== UI: Painel Pacotes na aba Loja =====
  function ensurePacksPanel() {
    let p = document.getElementById(PACKS_PANEL_ID);
    if (p) return p;
    const spPanel = document.getElementById('ts-sp-shop-panel');
    if (spPanel && spPanel.parentNode) {
      p = document.createElement('div');
      p.id = PACKS_PANEL_ID;
      spPanel.parentNode.insertBefore(p, spPanel.nextSibling);
    }
    return p;
  }

  function refreshPacksPanel() {
    const panel = ensurePacksPanel();
    if (!panel) return;
    if (!state) loadState();
    ensureCycleFresh();
    const rem = Math.max(0, state.packCycleEnd - Date.now());
    const isDemo = !CHECKOUT_API.isRealGatewayConfigured();

    const cardsHtml = PACKS.map((pk) => {
      const t = TIERS[pk.tier] || TIERS.S;
      const bought = safeInt(state.packPurchases[pk.id], 0, 0);
      const soldOut = bought >= pk.limit;
      const previewHero = HERO_MAP[pk.heroIds[0]];
      const btnCls = t.prismatic ? 'prism' : (pk.tier === 'SSS' ? 'violet' : (pk.tier === 'SS' ? 'crimson' : 'gold'));
      const chips = [
        '🎟️ ' + pk.tokens + '× Fichas',
        '🪙 ' + formatNum(pk.gold) + ' Ouro',
        '🎁 ' + pk.chests + '× Baú'
      ].concat(pk.speedups.map((x) => '⚡ ' + x.label));

      return '<div class="ts-hg-pack' + (t.prismatic ? ' prismatic' : '') + '" style="--tb:' + t.border + ';">' +
        '<div class="ts-hg-pack-top">' +
          buildHeroPortraitHtml(previewHero, 48) +
          '<div class="ts-hg-pack-meta">' +
            '<div class="ts-hg-row" style="gap:5px;flex-wrap:wrap;">' +
              '<span class="ts-hg-tier ' + (t.prismatic ? 'prismatic' : '') + '" style="--tc:' + t.color + ';--tb:' + t.border + ';">' + esc(t.label) + '</span>' +
              '<span class="ts-hg-chip" style="color:#fde68a;border-color:rgba(250,204,21,0.45);">' + esc(pk.badge) + '</span>' +
            '</div>' +
            '<div class="ts-hg-pack-title">' + esc(pk.title) + '</div>' +
            '<div class="ts-hg-muted">' + esc(pk.heroChoiceText) + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="ts-hg-pack-items">' + chips.map((c) => '<span class="ts-hg-chip">' + esc(c) + '</span>').join('') + '</div>' +
        '<div class="ts-hg-pack-foot">' +
          '<span class="ts-hg-muted" style="font-variant-numeric:tabular-nums;">Limite: <strong>' + bought + '/' + pk.limit + '</strong> • ⏱ ' + formatCountdown(rem) + '</span>' +
          '<button type="button" class="ts-hg-btn ' + btnCls + '" data-hg-buy="' + esc(pk.id) + '"' + (soldOut ? ' disabled' : '') + '>' +
            (soldOut ? 'Esgotado' : ((isDemo ? 'Demo • ' : '') + esc(pk.priceLabel))) +
          '</button>' +
        '</div>' +
      '</div>';
    }).join('');

    panel.innerHTML =
      '<div class="ts-hg-phead">' +
        '<div class="ts-hg-phead-top">' +
          '<strong style="color:#fef3c7;font-size:12.5px;">👑 Eventos de Pacote de Herói</strong>' +
          (isDemo ? '<span class="ts-hg-demo-pill">🧪 Modo Teste / Demo</span>' : '<span class="ts-hg-demo-pill" style="color:#86efac;border-color:#22c55e;">🔒 Pagamento Ativo</span>') +
        '</div>' +
        '<div class="ts-hg-muted">Rotação termina em <strong id="ts-hg-cycle-timer" style="color:#fde68a;font-variant-numeric:tabular-nums;">' + formatCountdown(rem) + '</strong> • Fichas: <strong style="color:#fef08a;">🎟️ ' + formatNum(getTokens()) + '</strong></div>' +
        '<div class="ts-hg-row" style="justify-content:space-between;flex-wrap:wrap;">' +
          '<span class="ts-hg-muted" style="font-size:9.6px;">' + (isDemo ? 'Sem cobrança real nesta build. Pronto p/ plugar Pix/Play Billing.' : 'Aceleradores e itens entregues automaticamente.') + '</span>' +
          '<button type="button" class="ts-hg-btn violet sm" id="ts-hg-open-rec-pack">🎟️ Recrutar (' + formatNum(getTokens()) + ')</button>' +
        '</div>' +
      '</div>' +
      cardsHtml;

    const rBtn = panel.querySelector('#ts-hg-open-rec-pack');
    if (rBtn) rBtn.onclick = openRecruitModal;
    panel.querySelectorAll('[data-hg-buy]').forEach((b) => {
      b.onclick = () => CHECKOUT_API.startPurchase(b.getAttribute('data-hg-buy'));
    });
  }

  // ===== UI: Injeção em Crônicas → ✨ Heróis (sem tocar em cronicas-pack.js) =====
  let lastCrSig = '';
  let crObserving = false;
  function enhanceCronicasOverlay() {
    if (crObserving) return;
    const ov = document.getElementById('ts-cr-overlay');
    if (!ov || ov.style.display === 'none') return;
    const activeTab = ov.querySelector('.ts-cr-tab.active');
    if (!activeTab || !/Her[oó]is/i.test(activeTab.textContent || '')) {
      const old = ov.querySelector('#' + CR_CARD_ID);
      if (old) old.remove();
      lastCrSig = '';
      return;
    }
    const tabsBar = ov.querySelector('.ts-cr-tabs');
    const host = tabsBar ? tabsBar.nextElementSibling : null;
    if (!host) return;

    if (!state) loadState();
    const heroes = getAllHeroes();
    const sig = state.tokens + '|' + heroes.map((h) => h.id + ':' + (h.unlocked ? 1 : 0) + ':' + h.stars + ':' + h.shards).join(',');
    let card = host.querySelector('#' + CR_CARD_ID);
    if (card && sig === lastCrSig) return;
    lastCrSig = sig;
    crObserving = true;
    try {
      if (!card) {
        card = document.createElement('div');
        card.id = CR_CARD_ID;
        host.insertBefore(card, host.firstChild);
      }
      const listHtml = heroes.map((h) => {
        const t = h.tierMeta;
        const nextCost = h.stars < 5 ? (t.starCosts[h.stars] || 20) : 0;
        const canUp = h.unlocked && h.stars < 5 && h.shards >= nextCost;
        const lockAction = h.exclusive
          ? '<button type="button" class="ts-hg-lock-link gold" data-hg-open-packs="1" title="Abrir Evento Supremo SSS+ nos Pacotes">Evento ▸</button>'
          : '<button type="button" class="ts-hg-lock-link" data-hg-open-rec="1" title="Abrir Altar de Recrutamento">Altar ▸</button>';
        return '<div class="ts-hg-hcard' + (h.unlocked ? '' : ' locked') + (h.exclusive ? ' wide' : '') + '" style="--tb:' + t.border + ';">' +
          '<div class="ts-hg-hcard-top">' +
            buildHeroPortraitHtml(h, 34) +
            '<div style="min-width:0;flex:1;">' +
              '<div class="ts-hg-hcard-name">' + esc(h.name) + '</div>' +
              '<div class="ts-hg-row" style="gap:4px;"><span class="ts-hg-tier ' + (t.prismatic ? 'prismatic' : '') + '" style="--tc:' + t.color + ';--tb:' + t.border + ';">' + esc(t.label) + '</span>' +
              (h.unlocked ? '<span class="ts-hg-stars">' + starStr(h.stars) + '</span>' : '<span class="ts-hg-muted" style="font-size:8.6px;">Bloq.</span>') + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="ts-hg-muted" style="font-size:9.1px;">' + esc(h.shortBonus) + '</div>' +
          '<div class="ts-hg-row" style="justify-content:space-between;">' +
            '<span class="ts-hg-muted" style="font-size:8.9px;" title="Fragmentos individuais deste herói (para evolução de estrelas)">⭐ Frag. ' + h.shards + (h.unlocked && h.stars < 5 ? ('/' + nextCost) : '') + '</span>' +
            (h.unlocked && h.stars < 5
              ? '<button type="button" class="ts-hg-btn ' + (canUp ? 'gold' : 'alt') + ' sm" data-hg-up="' + esc(h.id) + '"' + (canUp ? '' : ' disabled') + '>+★</button>'
              : (h.unlocked ? '<span style="color:#86efac;font-size:8.8px;font-weight:800;">MÁX</span>' : lockAction)) +
          '</div>' +
        '</div>';
      }).join('');

      card.innerHTML =
        '<div class="ts-hg-row" style="justify-content:space-between;flex-wrap:wrap;">' +
          '<div><strong style="color:#fef3c7;font-size:12px;">👑 Heróis & Tiers (A / S / SS / SSS / SSS+)</strong>' +
          '<div class="ts-hg-muted" style="font-size:9.6px;">Desbloqueados: ' + heroes.filter((x) => x.unlocked).length + '/' + heroes.length + ' • Estrelas +12%/★ nas passivas</div></div>' +
          '<button type="button" class="ts-hg-btn violet sm" id="ts-hg-open-rec-cr">🎟️ Recrutar (' + formatNum(getTokens()) + ')</button>' +
        '</div>' +
        '<div class="ts-hg-roster">' + listHtml + '</div>';

      const rb = card.querySelector('#ts-hg-open-rec-cr');
      if (rb) rb.onclick = openRecruitModal;
      card.querySelectorAll('[data-hg-open-rec]').forEach((b) => {
        b.onclick = openRecruitModal;
      });
      card.querySelectorAll('[data-hg-open-packs]').forEach((b) => {
        b.onclick = openPacksTab;
      });
      card.querySelectorAll('[data-hg-up]').forEach((b) => {
        b.onclick = () => upgradeHeroStar(b.getAttribute('data-hg-up'));
      });
    } finally {
      setTimeout(() => { crObserving = false; }, 0);
    }
  }

  // ===== UI: Chamada discreta em Eventos (liveops-events.js) =====
  function refreshEventsCard() {
    const ov = document.getElementById('ts-lo-overlay');
    if (!ov || ov.style.display !== 'flex') return;
    const body = ov.querySelector('.ts-lo-body');
    if (!body) return;
    ensureCycleFresh();
    const rem = Math.max(0, state.packCycleEnd - Date.now());
    let card = body.querySelector('#' + EV_CARD_ID);
    if (!card) {
      card = document.createElement('div');
      card.id = EV_CARD_ID;
      body.appendChild(card);
    }
    const isDemo = !CHECKOUT_API.isRealGatewayConfigured();
    card.innerHTML =
      '<div class="ts-hg-row" style="justify-content:space-between;flex-wrap:wrap;">' +
        '<strong style="font-size:12px;color:#f3e8ff;">👑 Eventos de Herói (S · SS · SSS · SSS+)</strong>' +
        '<span class="ts-hg-tier prismatic" style="--tc:#fef08a;--tb:#fb7185;">' + (isDemo ? 'DEMO' : 'ATIVO') + '</span>' +
      '</div>' +
      '<div class="ts-hg-muted" style="color:#ddd6fe;">Imperador Aurelion SSS+ e pacotes rotativos disponíveis • ⏱ <span style="font-variant-numeric:tabular-nums;">' + formatCountdown(rem) + '</span> • Suas Fichas: <strong>' + formatNum(getTokens()) + '</strong></div>' +
      '<div class="ts-hg-row">' +
        '<button type="button" class="ts-hg-btn prism sm" style="flex:1;" id="ts-hg-ev-packs">Ver Pacotes</button>' +
        '<button type="button" class="ts-hg-btn alt sm" style="flex:1;" id="ts-hg-ev-rec">🎟️ Altar de Recrutamento</button>' +
      '</div>';
    card.querySelector('#ts-hg-ev-packs').onclick = openPacksTab;
    card.querySelector('#ts-hg-ev-rec').onclick = openRecruitModal;
  }

  function refreshAllUi() {
    refreshPacksPanel();
    renderRecruitModal();
    enhanceCronicasOverlay();
    refreshEventsCard();
  }

  function init() {
    loadState();
    injectStyles();
    // Pré-carrega retratos reais de assets/heroes/ em memória para o Canvas e cards
    HERO_CATALOG.forEach((h) => { getHeroCanvasImage(h.id); });

    // Observa abertura/mudança de abas em Crônicas (injeção limpa na aba Heróis)
    const mo = new MutationObserver(() => { enhanceCronicasOverlay(); });
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });

    // Relógio leve de contagem regressiva para os pacotes
    setInterval(() => {
      const panel = document.getElementById(PACKS_PANEL_ID);
      if (panel && panel.style.display !== 'none') {
        const tm = panel.querySelector('#ts-hg-cycle-timer');
        if (tm) tm.textContent = formatCountdown(Math.max(0, state.packCycleEnd - Date.now()));
      }
    }, 1000);

    refreshAllUi();
  }

  window.TDS_HEROES = {
    __v1: true,
    STORAGE_KEY,
    TIERS,
    GACHA_RATES,
    PITY_TARGETS,
    HERO_CATALOG,
    PACKS,
    getState: () => state || loadState(),
    getTierMeta: (id) => TIERS[id] || TIERS.A,
    getAllHeroes,
    getUnlockedHeroes,
    getHeroById,
    getHeroEffectiveBonus,
    getDefenseHeroBonus,
    getRallyHeroBonus,
    isUnlocked,
    getStars,
    getShards,
    upgradeHeroStar,
    grantHeroOrShards,
    getTokens,
    addTokens,
    performPull,
    buildHeroSvg,
    getHeroPortraitUrl,
    buildHeroPortraitHtml,
    getHeroCanvasImage,
    openRecruitModal,
    openPacksTab,
    refreshPacksPanel,
    refreshEventsCard,
    enhanceCronicasOverlay
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
