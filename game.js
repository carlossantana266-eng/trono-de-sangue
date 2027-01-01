(() => {
  const SAVE_KEY = 'trono_de_sangue_v2';
  const MAX_BUILDING_LV = 50;

  const BUILDINGS = {
    fortaleza: {
      name: 'Fortaleza Real',
      desc: 'O coração do seu império. Define o nível máximo dos outros edifícios e amplia a capacidade de marcha.',
      pos: { x: 50, y: 34 },
      baseCost: { food: 120, wood: 140, stone: 130, iron: 60 },
      baseTime: 8,
      stat: (lv) => `Limite de construções: Nv.${lv} • +${lv * 20} cap. marcha`
    },
    fazenda: {
      name: 'Fazenda Real',
      desc: 'Cultiva grãos para sustentar o reino e acelerar o recrutamento de tropas.',
      pos: { x: 15, y: 31 },
      baseCost: { food: 40, wood: 70, stone: 50, iron: 15 },
      baseTime: 5,
      stat: (lv) => `Produção: +${lv * 18} Comida/min`
    },
    serraria: {
      name: 'Serraria',
      desc: 'Corta e prepara madeira nobre para expansões e cercos.',
      pos: { x: 14, y: 62 },
      baseCost: { food: 55, wood: 45, stone: 55, iron: 20 },
      baseTime: 5,
      stat: (lv) => `Produção: +${lv * 18} Madeira/min`
    },
    pedreira: {
      name: 'Pedreira',
      desc: 'Extrai blocos maciços de granito para fortalezas e muralhas.',
      pos: { x: 83, y: 29 },
      baseCost: { food: 60, wood: 80, stone: 40, iron: 25 },
      baseTime: 6,
      stat: (lv) => `Produção: +${lv * 16} Pedra/min`
    },
    mina: {
      name: 'Mina de Ferro',
      desc: 'Funde minério bruto para espadas, pontas de flecha e armaduras pesadas.',
      pos: { x: 87, y: 63 },
      baseCost: { food: 70, wood: 90, stone: 75, iron: 20 },
      baseTime: 6,
      stat: (lv) => `Produção: +${lv * 14} Ferro/min`
    },
    moeda: {
      name: 'Casa da Moeda',
      desc: 'Cunha moedas reais e recolhe impostos das caravanas do vale.',
      pos: { x: 67, y: 72 },
      baseCost: { food: 80, wood: 85, stone: 80, iron: 45 },
      baseTime: 7,
      stat: (lv) => `Tributos: +${lv * 6} Ouro/min`
    },
    quartel: {
      name: 'Quartel',
      desc: 'Treina infantaria, arqueiros e cavalaria para defender a Cidadela e vencer batalhas no Mundo.',
      pos: { x: 28, y: 51 },
      baseCost: { food: 90, wood: 80, stone: 70, iron: 50 },
      baseTime: 7,
      stat: (lv) => `Força do Exército: +${lv * 120} Poder`
    },
    academia: {
      name: 'Academia',
      desc: 'Pesquisa tecnologias permanentes de guerra, engenharia e eficiência de coleta.',
      pos: { x: 72, y: 49 },
      baseCost: { food: 75, wood: 95, stone: 90, iron: 55 },
      baseTime: 7,
      stat: (lv) => `Nível máx. de Pesquisas: Nv.${Math.min(5, lv + 1)}`
    },
    forja: {
      name: 'Forja Real',
      desc: 'Tempera aço de alta qualidade para equipamentos de heróis e tropas.',
      pos: { x: 33, y: 71 },
      baseCost: { food: 65, wood: 85, stone: 75, iron: 65 },
      baseTime: 6,
      stat: (lv) => `Ataque das Tropas: +${lv * 5}%`
    },
    muralha: {
      name: 'Muralha & Ponte Sul',
      desc: 'Protege o vale contra invasões e controla a travessia sobre o rio.',
      pos: { x: 50, y: 86 },
      baseCost: { food: 60, wood: 90, stone: 120, iron: 55 },
      baseTime: 7,
      stat: (lv) => `Defesa da Cidadela: +${lv * 150}`
    }
  };

  const TECHS = [
    { id: 'engineering', name: 'Engenharia Real', desc: '-10% tempo de construção por nível.', maxLv: 5, baseCost: { wood: 90, stone: 90, gold: 20 } },
    { id: 'economy', name: 'Produção Avançada', desc: '+10% produção e coleta por nível.', maxLv: 5, baseCost: { food: 90, wood: 90, gold: 20 } },
    { id: 'tactics', name: 'Táticas de Guerra', desc: '+10% ataque do exército por nível.', maxLv: 5, baseCost: { food: 80, iron: 90, gold: 25 } }
  ];

  const TROOPS = [
    { id: 'infantry', name: 'Infantaria Real', power: 14, reqBarracks: 1, cost: { food: 25, wood: 10, iron: 10 }, batch: 5 },
    { id: 'archers', name: 'Arqueiros de Elite', power: 22, reqBarracks: 1, cost: { food: 25, wood: 30, iron: 15 }, batch: 5 },
    { id: 'cavalry', name: 'Cavalaria Pesada', power: 36, reqBarracks: 2, cost: { food: 45, wood: 25, iron: 35 }, batch: 5 }
  ];

  const HEROES = [
    {
      id: 'aldric',
      name: 'Sir Alaric, o Baluarte',
      short: 'Sir Alaric',
      role: 'Guardião',
      rarity: 'gold',
      lv: 12,
      bonus: '+15% Ataque em Batalha',
      atkMult: 1.15,
      lootMult: 1.0,
      cost: 0,
      slashColor: '#ffe38a'
    },
    {
      id: 'lyra',
      name: 'Lady Lyra, Caçadora',
      short: 'Lady Lyra',
      role: 'Batedora',
      rarity: 'rare',
      lv: 15,
      bonus: '+10% Ataque • +35% Saque',
      atkMult: 1.1,
      lootMult: 1.35,
      cost: 90,
      slashColor: '#5ef29b'
    },
    {
      id: 'kaelen',
      name: 'Lorde Kaelen, Sangue Frio',
      short: 'Lorde Kaelen',
      role: 'Assalto',
      rarity: 'epic',
      lv: 18,
      bonus: '+35% Ataque • +20% Saque',
      atkMult: 1.35,
      lootMult: 1.2,
      cost: 180,
      slashColor: '#ff6347'
    }
  ];

  const BATTLES = [
    {
      id: 'bandits',
      name: 'Acampamento Bandido',
      desc: 'Saqueadores acampados na estrada sul. Ótimo para testar sua guarda.',
      reqPower: 220,
      pos: { x: 41, y: 47 },
      reward: { food: 140, wood: 120, stone: 90, iron: 70, gold: 28 }
    },
    {
      id: 'outpost',
      name: 'Posto Avançado Rebelde',
      desc: 'Guarnição armada controlando a ponte do vale.',
      reqPower: 520,
      pos: { x: 82, y: 54 },
      reward: { food: 260, wood: 240, stone: 200, iron: 160, gold: 55 }
    },
    {
      id: 'bloodfort',
      name: 'Forte de Sangue (Chefe)',
      desc: 'Fortaleza inimiga com tesouro real guardado por cavaleiros negros.',
      reqPower: 1100,
      pos: { x: 78, y: 26 },
      reward: { food: 500, wood: 480, stone: 420, iron: 340, gold: 120 }
    }
  ];

  const TERRITORIES = [
    {
      id: 'bridge',
      name: 'Ponte Sul',
      desc: 'Travessia estratégica sobre o rio. Garante madeira e pedra extras por minuto.',
      pos: { x: 59, y: 63 },
      reqPower: 180,
      garrisonCost: { food: 40, wood: 30, gold: 15 },
      bonus: { wood: 8, stone: 6 }
    },
    {
      id: 'bandits',
      name: 'Vale dos Bandidos',
      desc: 'Terras férteis disputadas por saqueadores. Garante comida e ouro por minuto.',
      pos: { x: 41, y: 47 },
      reqPower: 260,
      garrisonCost: { food: 60, iron: 25, gold: 20 },
      bonus: { food: 10, gold: 4 }
    },
    {
      id: 'outpost',
      name: 'Posto Rebelde',
      desc: 'Atalaia fortificada na fronteira leste. Garante ferro e ouro por minuto.',
      pos: { x: 82, y: 54 },
      reqPower: 520,
      garrisonCost: { wood: 70, stone: 60, gold: 35 },
      bonus: { iron: 9, gold: 7 }
    },
    {
      id: 'bloodfort',
      name: 'Forte de Sangue',
      desc: 'Bastião supremo do reino. Garante ouro real e ferro por minuto.',
      pos: { x: 78, y: 26 },
      reqPower: 1100,
      garrisonCost: { food: 120, iron: 100, gold: 70 },
      bonus: { gold: 18, iron: 12 }
    }
  ];

  const SHOP_ITEMS = [
    { id: 'speedup15', name: 'Acelerador de Obra (-15s)', desc: 'Reduz 15 segundos da construção em andamento.', cost: 25, type: 'inv' },
    { id: 'finishNow', name: 'Ordem Real (Concluir Obra)', desc: 'Finaliza imediatamente qualquer construção ativa.', cost: 65, type: 'inv' },
    { id: 'chest', name: 'Baú de Suprimentos Reais', desc: 'Receba +300 Comida, +300 Madeira, +250 Pedra e +180 Ferro agora.', cost: 45, type: 'instant' },
    { id: 'warBanner', name: 'Estandarte de Guerra (+25% ATQ)', desc: 'Aumenta em 25% o poder de ataque nas batalhas por 5 minutos.', cost: 40, type: 'buff' }
  ];

  const CASTLES = [
    { id: 'fortaleza-real', name: 'Fortaleza Real', bonus: '+5% Produção global', desc: 'Arquitetura medieval clássica em pedra clara, gramado verde e telhados reais.', cost: 0, prodMult: 1.05, img: 'assets/castle-classic.png' },
    { id: 'bastilha-glacial', name: 'Bastilha Glacial', bonus: '+12% DEF • +6% Cura', desc: 'Torres nórdicas de basalto azulado, pinheiros nevados e fosso congelado.', cost: 110, prodMult: 1.08, img: 'assets/castle-glacial.png' },
    { id: 'santuario-elfico', name: 'Santuário Élfico', bonus: '+18% Produção • +12% Coleta', desc: 'Pináculos esbeltos de mármore branco, vale esmeralda e águas cristalinas.', cost: 140, prodMult: 1.18, img: 'assets/castle-elf.png' },
    { id: 'cidadela-solar', name: 'Cidadela Solar', bonus: '+20% Ouro • +15% Marcha', desc: 'Cúpulas de ouro solar, palmeiras reais e oásis turquesa.', cost: 180, prodMult: 1.15, img: 'assets/castle-desert.png' },
    { id: 'bastiao-obsidiana', name: 'Bastião Obsidiana', bonus: '+18% ATQ • +25% Dano Boss', desc: 'Torres vulcânicas negras cercadas por um fosso de lava incandescente.', cost: 220, prodMult: 1.12, img: 'assets/castle-obsidian.png' },
    { id: 'palacio-celestial', name: 'Palácio Celestial', bonus: '+15% Geral • +20% Obras', desc: 'Santuário estelar dos antigos soberanos em alabastro, safira e ouro.', cost: 300, prodMult: 1.25, img: 'assets/castle-celestial.png' }
  ];

  const CLANS = [
    { id: 'guarda-dourada', name: 'Ordem da Guarda Dourada', bonus: '+8% Produção & Coleta', prodMult: 1.08, atkMult: 1.0 },
    { id: 'lobos-sangue', name: 'Clã Lobos de Sangue', bonus: '+10% Ataque em Batalha', prodMult: 1.0, atkMult: 1.1 },
    { id: 'coroa-ferro', name: 'Legião Coroa de Ferro', bonus: '+5% Produção • +5% Ataque', prodMult: 1.05, atkMult: 1.05 }
  ];

  const MISSIONS = [
    { id: 'm_collect', title: 'Colheita Real', desc: 'Colete recursos manualmente 5 vezes.', goal: 5, getVal: (s) => s.stats.collects, reward: { gold: 45, speedup15: 1 } },
    { id: 'm_castle', title: 'Soberano em Ascensão', desc: 'Evolua a Fortaleza para o Nível 4.', goal: 4, getVal: (s) => s.levels.fortaleza, reward: { gold: 70, speedup15: 2 } },
    { id: 'm_troops', title: 'Marcha de Guerra', desc: 'Mantenha 25 tropas ativas no exército.', goal: 25, getVal: () => getTotalTroops(), reward: { gold: 60, speedup15: 1 } },
    { id: 'm_battle', title: 'Conquistador da Fronteira', desc: 'Vença 2 batalhas no Mapa do Mundo.', goal: 2, getVal: (s) => s.stats.battlesWon, reward: { gold: 80, finishNow: 1 } },
    { id: 'm_tech', title: 'Mente Estratégica', desc: 'Pesquise 1 tecnologia na Academia.', goal: 1, getVal: (s) => (s.techs.engineering || 0) + (s.techs.economy || 0) + (s.techs.tactics || 0), reward: { gold: 65, speedup15: 2 } }
  ];

  const RIVAL_LORDS = [
    { name: 'Rei Valerius', clan: 'Ordem da Guarda Dourada', power: 8400 },
    { name: 'Duquesa Morgana', clan: 'Clã Lobos de Sangue', power: 5600 },
    { name: 'Lorde Draven', clan: 'Legião Coroa de Ferro', power: 3850 },
    { name: 'Barão Aldric', clan: 'Ordem da Guarda Dourada', power: 2400 },
    { name: 'Sir Cedric', clan: 'Clã Lobos de Sangue', power: 1650 }
  ];

  const DEFAULT_STATE = {
    resources: { food: 450, wood: 420, stone: 360, iron: 210, gold: 150 },
    levels: {
      fortaleza: 1, fazenda: 1, serraria: 1, pedreira: 1, mina: 1,
      moeda: 1, quartel: 1, academia: 1, forja: 1, muralha: 1
    },
    techs: { engineering: 0, economy: 0, tactics: 0 },
    troops: { infantry: 10, archers: 5, cavalry: 0 },
    unlockedHeroes: ['aldric'],
    activeHero: 'aldric',
    inventory: { speedup15: 2, finishNow: 0 },
    attackBuffUntil: 0,
    unlockedCastles: ['fortaleza-real'],
    equippedCastle: 'fortaleza-real',
    clanId: null,
    claimedMissions: [],
    stats: { collects: 0, battlesWon: 0, bossKills: 0, territoriesCaptured: 0 },
    territories: {
      bridge: { owner: 'neutral', control: 0, garrison: 0, cooldownUntil: 0 },
      bandits: { owner: 'enemy', control: 0, garrison: 0, cooldownUntil: 0 },
      outpost: { owner: 'enemy', control: 0, garrison: 0, cooldownUntil: 0 },
      bloodfort: { owner: 'enemy', control: 0, garrison: 0, cooldownUntil: 0 }
    },
    boss: { level: 1, hp: 1500, maxHp: 1500, cooldownUntil: 0 },
    buildQueue: null,
    soundOn: true,
    scoutCooldown: 0
  };

  let state = loadState();
  let selectedBuilding = null;
  let audioCtx = null;

  // Compatibilidade com WebViews/Chromium mobile antigos que ainda não expõem structuredClone.
  function cloneDefaultState() {
    if (typeof structuredClone === 'function') return structuredClone(DEFAULT_STATE);
    return JSON.parse(JSON.stringify(DEFAULT_STATE));
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return cloneDefaultState();
      const parsed = JSON.parse(raw);
      const mergedTerritories = {};
      TERRITORIES.forEach((t) => {
        mergedTerritories[t.id] = {
          owner: t.id === 'bridge' ? 'neutral' : 'enemy',
          control: 0,
          garrison: 0,
          cooldownUntil: 0,
          ...((parsed.territories && parsed.territories[t.id]) || {})
        };
      });
      return {
        ...cloneDefaultState(),
        ...parsed,
        resources: { ...DEFAULT_STATE.resources, ...(parsed.resources || {}) },
        levels: { ...DEFAULT_STATE.levels, ...(parsed.levels || {}) },
        techs: { ...DEFAULT_STATE.techs, ...(parsed.techs || {}) },
        troops: { ...DEFAULT_STATE.troops, ...(parsed.troops || {}) },
        inventory: { ...DEFAULT_STATE.inventory, ...(parsed.inventory || {}) },
        stats: { ...DEFAULT_STATE.stats, ...(parsed.stats || {}) },
        territories: mergedTerritories,
        boss: { ...DEFAULT_STATE.boss, ...(parsed.boss || {}) }
      };
    } catch {
      return structuredClone(DEFAULT_STATE);
    }
  }

  function saveState() {
    try {
      // Preserve fields owned by independent systems (skins, chat backgrounds, marches, etc.)
      // that are not part of this module's in-memory state object.
      const persisted = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
      localStorage.setItem(SAVE_KEY, JSON.stringify({ ...persisted, ...state }));
    } catch {}
  }

  // =========================================================================
  // MOTOR DE ANIMAÇÕES 3D ISOMÉTRICO SEMI-REALISTA (SpritSheets + Auto-Slicer + FX)
  // =========================================================================
  const SPRITE_FILES = {
    aldric: { base: 'assets/hero_sheet',   cols: 4, rows: 4, anchorMode: 'feet',   facing: 1 },
    lyra:   { base: 'assets/lyra_sheet',   cols: 4, rows: 4, anchorMode: 'feet',   facing: 1 },
    kaelen: { base: 'assets/kaelen_sheet', cols: 4, rows: 4, anchorMode: 'feet',   facing: 1 },
    goblin: { base: 'assets/goblin_sheet', cols: 4, rows: 4, anchorMode: 'feet',   facing: -1 },
    dragon: { base: 'assets/dragon_sheet', cols: 2, rows: 2, anchorMode: 'center', facing: -1 }
  };
  const TRY_EXTS = ['.webp', '.png', '.jpg'];

  document.querySelectorAll('img[data-fallback-base]').forEach((imgEl) => {
    const base = imgEl.dataset.fallbackBase;
    const exts = ['.webp', '.jpg', '.png'];
    let idx = 0;
    imgEl.onerror = () => {
      idx += 1;
      if (idx < exts.length) {
        imgEl.src = `${base}${exts[idx]}?v=48`;
      } else {
        imgEl.style.opacity = '0';
      }
    };
  });

  const HERO_ANIM = {
    idle:   { row: 0, frames: 4, fps: 5 },
    walk:   { row: 1, frames: 4, fps: 9 },
    attack: { row: 2, frames: 4, fps: 11 },
    gather: { row: 3, frames: 4, fps: 8 },
    hurt:   { row: 3, frames: 4, fps: 9 }
  };

  const sheets = {};
  let portraitAccum = 0.25;

  function analyzeSpriteFrames(img, cols, rows, anchorMode) {
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    const uniform = [];
    for (let r = 0; r < rows; r++) {
      const rowArr = [];
      for (let c = 0; c < cols; c++) {
        const fw = w / cols;
        const fh = h / rows;
        rowArr.push({ sx: c * fw, sy: r * fh, sw: fw, sh: fh, anchorX: fw / 2, anchorY: anchorMode === 'center' ? fh * 0.55 : fh });
      }
      uniform.push(rowArr);
    }

    try {
      const off = document.createElement('canvas');
      off.width = w;
      off.height = h;
      const octx = off.getContext('2d', { willReadFrequently: true });
      octx.drawImage(img, 0, 0);
      const data = octx.getImageData(0, 0, w, h).data;

      const rowCounts = new Int32Array(h);
      for (let y = 0; y < h; y++) {
        let cnt = 0;
        const base = y * w * 4 + 3;
        for (let x = 0; x < w; x++) {
          if (data[base + x * 4] > 28) cnt++;
        }
        rowCounts[y] = cnt;
      }

      const rowCuts = [0];
      for (let r = 1; r < rows; r++) {
        const est = Math.round((r * h) / rows);
        const win = Math.round(h / (rows * 5));
        let bestY = est;
        let bestVal = Infinity;
        for (let y = Math.max(1, est - win); y <= Math.min(h - 2, est + win); y++) {
          if (rowCounts[y] < bestVal) { bestVal = rowCounts[y]; bestY = y; }
        }
        rowCuts.push(bestY);
      }
      rowCuts.push(h);

      const grid = [];
      for (let r = 0; r < rows; r++) {
        const y0 = rowCuts[r];
        const y1 = rowCuts[r + 1];

        const colCounts = new Int32Array(w);
        for (let x = 0; x < w; x++) {
          let cnt = 0;
          for (let y = y0; y < y1; y++) {
            if (data[(y * w + x) * 4 + 3] > 28) cnt++;
          }
          colCounts[x] = cnt;
        }

        const colCuts = [0];
        for (let c = 1; c < cols; c++) {
          const est = Math.round((c * w) / cols);
          const win = Math.round(w / (cols * 5));
          let bestX = est;
          let bestVal = Infinity;
          for (let x = Math.max(1, est - win); x <= Math.min(w - 2, est + win); x++) {
            if (colCounts[x] < bestVal) { bestVal = colCounts[x]; bestX = x; }
          }
          colCuts.push(bestX);
        }
        colCuts.push(w);

        const rowFrames = [];
        for (let c = 0; c < cols; c++) {
          const x0 = colCuts[c];
          const x1 = colCuts[c + 1];
          let minX = x1, maxX = x0, minY = y1, maxY = y0;
          for (let y = y0; y < y1; y++) {
            for (let x = x0; x < x1; x++) {
              if (data[(y * w + x) * 4 + 3] > 28) {
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
              }
            }
          }
          if (maxX <= minX || maxY <= minY) {
            rowFrames.push(uniform[r][c]);
            continue;
          }
          const sw = maxX - minX + 1;
          const sh = maxY - minY + 1;
          let anchorX = sw / 2;
          let anchorY = anchorMode === 'center' ? sh * 0.54 : sh;

          if (anchorMode === 'feet') {
            const bandY = minY + Math.floor(sh * 0.72);
            let fMin = maxX, fMax = minX, found = false;
            for (let y = bandY; y <= maxY; y++) {
              for (let x = minX; x <= maxX; x++) {
                if (data[(y * w + x) * 4 + 3] > 28) {
                  found = true;
                  if (x < fMin) fMin = x;
                  if (x > fMax) fMax = x;
                }
              }
            }
            if (found) anchorX = (fMin + fMax) / 2 - minX;
          }
          rowFrames.push({ sx: minX, sy: minY, sw, sh, anchorX, anchorY });
        }
        grid.push(rowFrames);
      }

      const baseHeights = grid[0].map((f) => f.sh).filter((v) => v > 20);
      const refH = baseHeights.length ? baseHeights.sort((a, b) => a - b)[Math.floor(baseHeights.length / 2)] : h / rows;
      return { grid, refH };
    } catch {
      return { grid: uniform, refH: (h / rows) * 0.78 };
    }
  }

  Object.entries(SPRITE_FILES).forEach(([key, cfg]) => {
    const entry = { img: null, loaded: false, failed: false, grid: null, refH: 180, cfg };
    sheets[key] = entry;
    let extIdx = 0;
    function tryLoad() {
      const img = new Image();
      img.onload = () => {
        entry.img = img;
        entry.loaded = true;
        entry.failed = false;
        const parsed = analyzeSpriteFrames(img, cfg.cols, cfg.rows, cfg.anchorMode);
        entry.grid = parsed.grid;
        entry.refH = parsed.refH;
        portraitAccum = 1;
      };
      img.onerror = () => {
        extIdx += 1;
        if (extIdx < TRY_EXTS.length) tryLoad();
        else entry.failed = true;
      };
      img.src = `${cfg.base}${TRY_EXTS[extIdx]}?v=48`;
    }
    tryLoad();
  });

  function drawSheetFrame(ctx, key, row, frameIdx, x, y, targetH, dir, flash = false, alpha = 1) {
    const s = sheets[key];
    if (!s || !s.loaded || !s.grid) return false;
    const r = Math.max(0, Math.min(s.grid.length - 1, row));
    const fRow = s.grid[r];
    const f = fRow[Math.max(0, frameIdx % fRow.length)];
    const scale = targetH / Math.max(1, s.refH);
    const dw = Math.round(f.sw * scale);
    const dh = Math.round(f.sh * scale);
    const ax = f.anchorX * scale;
    const ay = f.anchorY * scale;

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.globalAlpha = alpha;
    if (flash) ctx.filter = 'brightness(2.8) saturate(0.2)';
    ctx.translate(Math.round(x), Math.round(y));
    const flip = (dir < 0 ? -1 : 1) * s.cfg.facing;
    if (flip < 0) ctx.scale(-1, 1);
    ctx.drawImage(s.img, f.sx, f.sy, f.sw, f.sh, Math.round(-ax), Math.round(-ay), dw, dh);
    ctx.restore();
    return true;
  }

  function drawProceduralSprite(ctx, key, animState, x, y, targetH, dir, timeSec, flash = false) {
    const bob = animState === 'walk' ? Math.abs(Math.sin(timeSec * 10)) * 3.5 : Math.sin(timeSec * 3.5) * 1.6;
    const r = Math.max(11, Math.min(20, Math.round(targetH * 0.27)));
    const cy = Math.round(y - r - 3 - bob);
    const cx = Math.round(x);
    const palettes = {
      aldric: ['#2563eb', '#fde047', 'A'],
      lyra:   ['#15803d', '#86efac', 'L'],
      kaelen: ['#991b1b', '#fca5a5', 'K'],
      goblin: ['#78350f', '#fdba74', 'B'],
      dragon: ['#7f1d1d', '#fb923c', 'D']
    };
    const [fillCol, rimCol, letter] = palettes[key] || ['#334155', '#fde047', '?'];

    ctx.save();
    if (flash) ctx.filter = 'brightness(2.2)';
    const grad = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
    grad.addColorStop(0, rimCol);
    grad.addColorStop(0.28, fillCol);
    grad.addColorStop(1, '#0f172a');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = rimCol;
    ctx.stroke();

    const sh = sheets[key];
    if (sh && !sh.loaded && !sh.failed) {
      ctx.beginPath();
      ctx.arc(cx, cy, r + 3, timeSec * 4, timeSec * 4 + Math.PI * 1.15);
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.78)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.fillStyle = '#fefce8';
    ctx.font = `800 ${Math.round(r * 0.92)}px "Cinzel", Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(letter, cx, cy + 1);
    ctx.restore();
  }

  window.TDS_CITADEL_PATROL_DEBUG = () => {
    const fx = mapFx.citadel;
    return { map: { width: fx.w, height: fx.h }, spriteHeightCssPx: citadelPatrolSpriteHeight(fx), hero: { x: fx.patrol.x, y: fx.patrol.y, targetX: fx.patrol.targetX, targetY: fx.patrol.targetY },
      guards: fx.guards.map(({x,y,dir,heroId,surface}) => ({x,y,dir,heroId,surface,spriteHeightCssPx:citadelPatrolSpriteHeight(fx)})), wagonSlot: { ...fx.wagonSlot, route: fx.wagonSlot.route.map(point => ({...point})), x: fx.wagonSlot.x, y: fx.wagonSlot.y, pointerEvents: getComputedStyle(document.getElementById(fx.canvasId)).pointerEvents }, heroSpriteSrc: sheets.aldric && sheets.aldric.img ? sheets.aldric.img.src : null, heroSpriteLoaded: !!(sheets.aldric && sheets.aldric.loaded), reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches };
  };
  const mapFx = {
    citadel: {
      canvasId: 'citadel-fx-canvas',
      selector: '#citadel-map',
      w: 0, h: 0,
      particles: [], coins: [], slashes: [], texts: [], smoke: [],
      birds: [
        { x: 0.14, y: 0.14, vx: 0.030, wing: 0, sc: 0.9 },
        { x: 0.65, y: 0.19, vx: -0.025, wing: 2.1, sc: 0.8 },
        { x: 0.42, y: 0.11, vx: 0.022, wing: 4.0, sc: 0.7 }
      ],
      patrol: { x: 46, y: 58, targetX: 48, targetY: 55, dir: 1, state: 'idle', wait: 0.7, speed: 9.4, frame: 0, animTime: 0 },
      wagonSlot: { enabled: true, sprite: 'assets/world/caravana_dourada.png', x: 32, y: 22, segment: 0, dir: 1, layer: 'behind-castle', phase: 'travel', phaseTime: 0, visible: true, travelDurationSec: 12, waitDurationSec: 22, route: [{x:32,y:22},{x:50,y:19},{x:68,y:22}] },
      guards: [
        { x: 50, y: 76, dir: -1, speed: 31, phase: 0.2, heroId: 'aldric', surface: 'dirt-road', segment: 0, route: [{x:50,y:76},{x:50,y:72},{x:50,y:68},{x:50,y:64},{x:48,y:61},{x:46,y:59},{x:48,y:61},{x:50,y:64},{x:50,y:68},{x:50,y:72}] },
        { x: 50, y: 68, dir: 1, speed: 28, phase: 1.4, heroId: 'kaelen', surface: 'dirt-road', segment: 0, route: [{x:50,y:68},{x:53,y:65},{x:56,y:62},{x:59,y:59},{x:61,y:57},{x:59,y:59},{x:56,y:62},{x:53,y:65}] }
      ]
    },
    world: {
      canvasId: 'world-fx-canvas',
      selector: '.world-frame',
      w: 0, h: 0,
      particles: [], coins: [], slashes: [], texts: [], smoke: [],
      birds: [
        { x: 0.25, y: 0.13, vx: 0.028, wing: 1.0, sc: 0.85 },
        { x: 0.78, y: 0.17, vx: -0.032, wing: 3.3, sc: 0.75 }
      ],
      dragon: { flash: 0, breathTimer: 0, phase: 0, x: 78, y: 26 },
      goblins: [
        { id: 'bandits',   x: 41, y: 47, flash: 0, phase: 0.4 },
        { id: 'outpost',   x: 82, y: 54, flash: 0, phase: 2.1 },
        { id: 'bloodfort', x: 78, y: 26, flash: 0, phase: 3.7 }
      ],
      idleHero: { x: 35, y: 76, dir: 1, frame: 0, animTime: 0 }
    }
  };

  const activeMarches = [];
  let marchSeq = 1;

  function fxKeyFromSelector(sel) {
    return sel === '.world-frame' || sel === '#world-frame' ? 'world' : 'citadel';
  }

  function spawnParticlesPx(fx, x, y, color, count = 8, speed = 65) {
    if (fx.particles.length > 90) fx.particles.splice(0, fx.particles.length - 70);
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.65) * speed;
      fx.particles.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 28,
        life: 0.32 + Math.random() * 0.36,
        maxLife: 0.68,
        size: 2 + Math.floor(Math.random() * 3),
        color
      });
    }
  }

  function spawnSlashPx(fx, x, y, dir, color = '#7ff3ff') {
    fx.slashes.push({ x, y, dir, life: 0.24, maxLife: 0.24, color });
  }

  function spawnCoinsPx(fx, x, y, count = 4) {
    for (let i = 0; i < count; i++) {
      fx.coins.push({
        x, y,
        vx: (Math.random() - 0.5) * 95,
        vy: -105 - Math.random() * 55,
        groundY: y + 10 + Math.random() * 14,
        life: 1.35,
        maxLife: 1.35,
        spin: Math.random() * 6
      });
    }
  }

  function spawnCanvasText(fx, text, x, y, color = '#ffe066', scale = 1.0) {
    fx.texts.push({ text, x, y, vy: -38, life: 1.05, maxLife: 1.05, color, scale });
  }

  function triggerShake(selector) {
    const el = document.querySelector(selector);
    if (!el) return;
    el.classList.remove('fx-shake');
    void el.offsetWidth;
    el.classList.add('fx-shake');
    setTimeout(() => el.classList.remove('fx-shake'), 260);
  }

  function drawAura(ctx, x, y, colorRgb, timeSec, rx = 24, ry = 8) {
    const pulse = 0.78 + 0.22 * Math.sin(timeSec * 10);
    ctx.save();
    ctx.shadowColor = `rgba(${colorRgb}, 0.8)`;
    ctx.shadowBlur = 10;
    ctx.strokeStyle = `rgba(${colorRgb}, ${0.85 * pulse})`;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.ellipse(Math.round(x), Math.round(y + 2), rx * pulse, ry * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(255, 255, 230, ${0.55 * pulse})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(Math.round(x), Math.round(y + 2), rx * 0.65 * pulse, ry * 0.65 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawShadow(ctx, x, y, rx = 18, ry = 6, alpha = 0.38) {
    ctx.save();
    ctx.fillStyle = `rgba(0, 0, 0, ${alpha})`;
    ctx.beginPath();
    ctx.ellipse(Math.round(x), Math.round(y + 2), rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function syncCanvasSize(fx) {
    const canvas = document.getElementById(fx.canvasId);
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return null;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(rect.width);
    const h = Math.round(rect.height);
    if (fx.w !== w || fx.h !== h || canvas.width !== Math.round(w * dpr)) {
      fx.w = w;
      fx.h = h;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  }

  function updateFxLists(fx, dt, w, h, smokePoints) {
    for (const b of fx.birds) {
      b.x += b.vx * dt;
      b.wing += dt * 9;
      if (b.x > 1.1) b.x = -0.08;
      if (b.x < -0.1) b.x = 1.08;
    }
    if (smokePoints) {
      for (const sp of smokePoints) {
        if (Math.random() < dt * sp.rate) {
          fx.smoke.push({
            x: w * sp.x + (Math.random() - 0.5) * 4,
            y: h * sp.y,
            vx: 6 + Math.random() * 8,
            vy: -16 - Math.random() * 10,
            r: sp.r || 3.5,
            color: sp.color || '#f1f5f9',
            life: sp.life || 1.9,
            maxLife: sp.life || 1.9
          });
        }
      }
    }
    for (let i = fx.smoke.length - 1; i >= 0; i--) {
      const s = fx.smoke[i];
      s.life -= dt;
      if (s.life <= 0) { fx.smoke.splice(i, 1); continue; }
      s.x += s.vx * dt; s.y += s.vy * dt; s.r += dt * 2.2;
    }
    for (let i = fx.particles.length - 1; i >= 0; i--) {
      const p = fx.particles[i];
      p.life -= dt;
      if (p.life <= 0) { fx.particles.splice(i, 1); continue; }
      p.vy += 170 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    for (let i = fx.slashes.length - 1; i >= 0; i--) {
      fx.slashes[i].life -= dt;
      if (fx.slashes[i].life <= 0) fx.slashes.splice(i, 1);
    }
    for (let i = fx.coins.length - 1; i >= 0; i--) {
      const c = fx.coins[i];
      c.life -= dt;
      if (c.life <= 0) { fx.coins.splice(i, 1); continue; }
      c.spin += dt * 14;
      c.vy += 310 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      if (c.y >= c.groundY && c.vy > 0) {
        c.y = c.groundY;
        c.vy = -c.vy * 0.45;
        c.vx *= 0.68;
      }
    }
    for (let i = fx.texts.length - 1; i >= 0; i--) {
      const t = fx.texts[i];
      t.life -= dt;
      if (t.life <= 0) { fx.texts.splice(i, 1); continue; }
      t.y += t.vy * dt;
      t.vy *= 0.94;
    }
  }

  function drawFxCommon(ctx, fx, w, h) {
    for (const s of fx.smoke) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, (s.life / s.maxLife) * 0.48);
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    for (const b of fx.birds) {
      const bx = b.x * w;
      const by = b.y * h;
      const flap = Math.sin(b.wing) * 3.2 * b.sc;
      ctx.save();
      ctx.strokeStyle = 'rgba(20, 18, 16, 0.72)';
      ctx.lineWidth = 2.0;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bx - 5.5 * b.sc, by + flap);
      ctx.quadraticCurveTo(bx - 2, by - 2.2, bx, by);
      ctx.quadraticCurveTo(bx + 2, by - 2.2, bx + 5.5 * b.sc, by + flap);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 0.9;
      ctx.stroke();
      ctx.restore();
    }
    for (const s of fx.slashes) {
      const a = Math.max(0, s.life / s.maxLife);
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.scale(s.dir, 1);
      ctx.globalAlpha = a;
      ctx.lineCap = 'round';
      ctx.shadowColor = s.color;
      ctx.shadowBlur = 12;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 8.5 * a + 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, 27, -Math.PI * 0.62, Math.PI * 0.52);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.lineWidth = 2.8 * a + 0.8;
      ctx.beginPath();
      ctx.arc(0, 0, 27, -Math.PI * 0.52, Math.PI * 0.42);
      ctx.stroke();
      ctx.restore();
    }
    for (const p of fx.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(1.2, p.size * 0.6), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    for (const c of fx.coins) {
      const rx = Math.max(1.8, Math.abs(Math.cos(c.spin)) * 5.2);
      ctx.save();
      ctx.globalAlpha = Math.min(1, c.life * 2);
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, rx, 5.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    for (const ft of fx.texts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      const sz = Math.round(12 * (ft.scale || 1));
      ctx.font = `800 ${sz}px "Inter", system-ui, sans-serif`;
      const tw = ctx.measureText(ft.text).width;
      const pw = tw + 16;
      const ph = sz + 10;
      const rx = Math.max(4, Math.min(w - pw - 4, ft.x - pw / 2));
      const ry = Math.max(4, ft.y - ph / 2);
      ctx.fillStyle = ft.color === '#ff6b6b' ? 'rgba(153, 27, 27, 0.92)' : (ft.color === '#a3e635' ? 'rgba(20, 83, 45, 0.92)' : 'rgba(20, 24, 38, 0.9)');
      ctx.strokeStyle = ft.color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(rx, ry, pw, ph, ph / 2);
      else ctx.rect(rx, ry, pw, ph);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = ft.color === '#a3e635' ? '#ecfdf5' : ft.color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ft.text, rx + pw / 2, ry + ph / 2 + 0.5);
      ctx.restore();
    }
  }

  function drawCitadelWaterShimmer(ctx, w, h, timeSec) {
    ctx.save();
    ctx.strokeStyle = 'rgba(224, 247, 250, 0.30)';
    ctx.lineWidth = 1.4;
    ctx.lineCap = 'round';
    const zones = [[0.03, 0.39], [0.59, 0.95]];
    zones.forEach(([x0, x1], zIdx) => {
      const span = (x1 - x0) * w;
      for (let i = 0; i < 3; i++) {
        const y = h * (0.835 + i * 0.025 + (zIdx * 0.004));
        const off = ((timeSec * (14 + i * 3) + i * 44 + zIdx * 23) % span);
        const lx = x0 * w + off;
        const len = Math.min(20 + (i % 2) * 8, x1 * w - lx);
        if (len > 4) {
          ctx.beginPath();
          ctx.moveTo(lx, y);
          ctx.lineTo(lx + len, y);
          ctx.stroke();
        }
      }
    });
    ctx.restore();
  }

  function drawWorldWaterShimmer(ctx, w, h, timeSec) {
    ctx.save();
    ctx.strokeStyle = 'rgba(224, 247, 250, 0.25)';
    ctx.lineWidth = 1.3;
    ctx.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const t = ((timeSec * 0.09 + i * 0.21) % 1);
      const sx = w * (0.04 + t * 0.42 + (i % 2) * 0.05);
      const sy = h * (0.50 + t * 0.34);
      if (sy > h * 0.87) continue;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 13, sy + 7);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawTerritoryMarkers(ctx, w, h, timeSec) {
    TERRITORIES.forEach((t) => {
      const rec = state.territories[t.id] || { owner: 'enemy', control: 0, garrison: 0 };
      const tx = (t.pos.x / 100) * w;
      const ty = (t.pos.y / 100) * h;
      const pulse = 0.72 + 0.28 * Math.sin(timeSec * 4.2);
      const isPlayer = rec.owner === 'player';
      const strokeCol = isPlayer ? `rgba(74, 222, 128, ${0.88 * pulse})` : `rgba(248, 113, 113, ${0.78 * pulse})`;

      ctx.save();
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = isPlayer ? 2.5 : 1.8;
      ctx.beginPath();
      ctx.ellipse(tx, ty + 3, isPlayer ? 28 : 22, isPlayer ? 11 : 8.5, 0, 0, Math.PI * 2);
      ctx.stroke();

      const tag = isPlayer ? `GUARDA ${rec.garrison || 0}` : `${rec.control || 0}%`;
      ctx.font = '700 8.5px "Inter", sans-serif';
      const tw = ctx.measureText(tag).width;
      const pw = tw + 10;
      const ph = 14;
      const rx = Math.max(4, Math.min(w - pw - 4, tx - pw / 2));
      const ry = Math.max(4, ty - 42);
      ctx.fillStyle = isPlayer ? 'rgba(20, 83, 45, 0.92)' : 'rgba(15, 23, 42, 0.88)';
      ctx.strokeStyle = isPlayer ? '#86efac' : '#fca5a5';
      ctx.lineWidth = 1;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(rx, ry, pw, ph, 7);
      else ctx.rect(rx, ry, pw, ph);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = isPlayer ? '#ecfdf5' : '#fecaca';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tag, rx + pw / 2, ry + ph / 2 + 0.5);
      ctx.restore();
    });
  }

  function advanceAnim(entity, animKey, dt) {
    const cfg = HERO_ANIM[animKey] || HERO_ANIM.idle;
    entity.animTime = (entity.animTime || 0) + dt;
    const step = 1 / cfg.fps;
    while (entity.animTime >= step) {
      entity.animTime -= step;
      entity.frame = ((entity.frame || 0) + 1) % cfg.frames;
    }
    return { row: cfg.row, frame: entity.frame || 0 };
  }

  const citadelWagonImage = new Image(); citadelWagonImage.src = 'assets/world/caravana_dourada.png?v=48';
  function advanceRoadActor(actor, dt, fx) { if (!actor || !Array.isArray(actor.route) || actor.route.length < 2) return; const target=actor.route[(actor.segment+1)%actor.route.length]; const dx=(target.x-actor.x)*fx.w/100,dy=(target.y-actor.y)*fx.h/100,distance=Math.hypot(dx,dy),step=Math.max(0,(Number(actor.speed)||24)*dt); if(distance<=step+0.05){actor.x=target.x;actor.y=target.y;actor.segment=(actor.segment+1)%actor.route.length;}else if(distance>0.01){actor.x+=(dx/distance)*step*100/fx.w;actor.y+=(dy/distance)*step*100/fx.h;} actor.dir=dx>=0?1:-1; }
  function advanceCitadelWagon(wagon,dt){
    if(!wagon||!wagon.enabled)return;
    const start=wagon.route[0],end=wagon.route[wagon.route.length-1];
    wagon.phaseTime+=dt;
    if(wagon.phase==='travel'){
      const progress=Math.min(1,wagon.phaseTime/wagon.travelDurationSec);
      const curve=wagon.route[1];
      const inv=1-progress;
      wagon.x=inv*inv*start.x+2*inv*progress*curve.x+progress*progress*end.x;
      wagon.y=inv*inv*start.y+2*inv*progress*curve.y+progress*progress*end.y;
      wagon.dir=end.x>=start.x?1:-1;
      wagon.visible=true;
      if(progress>=1){wagon.x=end.x;wagon.y=end.y;wagon.phase='wait';wagon.phaseTime=0;wagon.visible=false;}
    }else{
      wagon.visible=false;
      if(wagon.phaseTime>=wagon.waitDurationSec){wagon.phase='travel';wagon.phaseTime=0;wagon.x=start.x;wagon.y=start.y;wagon.visible=true;}
    }
  }
  function drawCitadelWagon(ctx,fx,timeSec){const wagon=fx.wagonSlot;if(!wagon||!wagon.enabled||!wagon.visible||fx.w<1||fx.h<1)return;const x=wagon.x*fx.w/100,y=wagon.y*fx.h/100,w=Math.min(34,Math.max(27,fx.w*0.085)),h=w*0.68,bob=Math.sin(timeSec*7.5)*1.1;drawShadow(ctx,x,y+1,w*0.48,h*0.17,0.34);ctx.save();ctx.translate(x,y+bob);ctx.scale(wagon.dir<0?-1:1,1);if(citadelWagonImage.complete&&citadelWagonImage.naturalWidth>0)ctx.drawImage(citadelWagonImage,-w*0.5,-h,w,h);else{ctx.fillStyle='#8b5a2b';ctx.strokeStyle='#3b2413';ctx.lineWidth=1.5;ctx.fillRect(-w*0.42,-h*0.78,w*0.72,h*0.42);ctx.strokeRect(-w*0.42,-h*0.78,w*0.72,h*0.42);ctx.fillStyle='#d6a45f';ctx.fillRect(-w*0.34,-h*0.92,w*0.52,h*0.16);ctx.fillStyle='#30251b';for(const wx of [-w*0.28,w*0.22]){ctx.beginPath();ctx.arc(wx,-h*0.12,h*0.16,0,Math.PI*2);ctx.fill();}}ctx.restore();}
  function citadelPatrolSpriteHeight(fx) {
    // Altura em CSS px; DPR escala o contexto separadamente, sem inflar o sprite.
    return Math.max(18, Math.min(25, Math.round(fx.h * 0.047)));
  }

  function drawHeroEntity(ctx, heroId, animKey, frameIdx, x, y, targetH, dir, timeSec, showAura, auraRgb, labelText, isAttack) {
    drawShadow(ctx, x, y, Math.round(targetH * 0.32), Math.round(targetH * 0.1), 0.42);
    if (showAura) drawAura(ctx, x, y, auraRgb || '255, 200, 60', timeSec, Math.round(targetH * 0.44), Math.round(targetH * 0.14));

    const cfg = HERO_ANIM[animKey] || HERO_ANIM.idle;
    const ok = drawSheetFrame(ctx, heroId, cfg.row, frameIdx, x, y + 4, targetH, dir, false, 1);
    if (!ok) drawProceduralSprite(ctx, heroId, animKey, x, y + 4, targetH, dir, timeSec, false);

    if (labelText) {
      ctx.save();
      ctx.font = 'bold 9.5px "Inter", sans-serif';
      const pad = 6;
      const tw = ctx.measureText(labelText).width;
      const bw = tw + pad * 2;
      const viewW = (ctx.canvas && ctx.canvas.getBoundingClientRect().width) || 320;
      const bx = Math.max(4, Math.min(Math.round(viewW - bw - 4), Math.round(x - bw / 2)));
      const by = Math.max(4, Math.round(y - targetH - 14));
      ctx.fillStyle = 'rgba(10, 13, 20, 0.88)';
      ctx.strokeStyle = isAttack ? 'rgba(248, 113, 113, 0.85)' : 'rgba(74, 222, 128, 0.8)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(bx, by, bw, 15, 8);
      else ctx.rect(bx, by, bw, 15);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = isAttack ? '#fecaca' : '#fde68a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(labelText, bx + bw / 2, by + 7.5);
      ctx.restore();
    }
  }

  let lastRafTs = performance.now();
  function tickAnimations(ts) {
    if (document.visibilityState === 'hidden') {
      lastRafTs = ts;
      requestAnimationFrame(tickAnimations);
      return;
    }
    const dt = Math.min(0.05, Math.max(0.001, (ts - lastRafTs) / 1000));
    lastRafTs = ts;
    const timeSec = ts / 1000;

    for (let i = activeMarches.length - 1; i >= 0; i--) {
      const m = activeMarches[i];
      m.phaseTime += dt;

      if (m.phase === 'go') {
        const p = Math.min(1, m.phaseTime / (m.goMs / 1000));
        m.x = m.fromPos.x + (m.toPos.x - m.fromPos.x) * p;
        m.y = m.fromPos.y + (m.toPos.y - m.fromPos.y) * p;
        m.dir = m.toPos.x >= m.fromPos.x ? 1 : -1;
        m.animState = 'walk';
        if (Math.random() < dt * 8 && m.fx.w > 0) {
          spawnParticlesPx(m.fx, (m.x / 100) * m.fx.w, (m.y / 100) * m.fx.h + 4, '#e7d2a8', 1, 24);
        }
        if (p >= 1) {
          m.phase = 'act';
          m.phaseTime = 0;
          m.strikeCount = 0;
          m.nextStrikeAt = 0.25;
        }
      } else if (m.phase === 'act') {
        m.animState = m.isAttack ? 'attack' : (m.isScout ? 'idle' : 'gather');
        m.dir = m.isAttack ? 1 : (m.toPos.x >= m.fromPos.x ? 1 : -1);
        const px = (m.toPos.x / 100) * m.fx.w;
        const py = (m.toPos.y / 100) * m.fx.h;

        if (m.phaseTime >= m.nextStrikeAt) {
          m.strikeCount += 1;
          m.nextStrikeAt += 0.42;

          if (m.isAttack) {
            const hero = HEROES.find((h) => h.id === m.heroId) || HEROES[0];
            spawnSlashPx(m.fx, px - 6, py - 18, m.dir, hero.slashColor || '#ffe38a');
            spawnParticlesPx(m.fx, px, py - 16, m.strikeCount === 2 ? '#ffe066' : (hero.slashColor || '#ffe38a'), 9, 85);
            if (m.strikeCount === 1) sfx.slash();
            if (m.fxKey === 'world') {
              if (m.isBoss) {
                mapFx.world.dragon.flash = 0.16;
                mapFx.world.dragon.breathTimer = 0.55;
              } else {
                const gob = mapFx.world.goblins.find((g) => g.id === m.battleId);
                if (gob) gob.flash = 0.16;
              }
            }
            if (m.strikeCount === 2) {
              triggerShake(m.containerSelector);
              sfx.crit();
              spawnCoinsPx(m.fx, px, py - 12, 5);
            }
          } else if (m.isScout) {
            spawnParticlesPx(m.fx, px, py - 8, '#ffe066', 6, 48);
          } else {
            sfx.pickaxe();
            spawnParticlesPx(m.fx, px, py - 4, '#f5deb3', 5, 55);
            spawnParticlesPx(m.fx, px, py - 6, '#ffe066', 3, 45);
          }

          if (!m.arrived && m.strikeCount >= 2) {
            m.arrived = true;
            if (m.onArrive) {
              const info = m.onArrive();
              if (info && info.text) {
                spawnCanvasText(m.fx, info.text, px, py - 48, info.color || '#ffe066', info.scale || 1.05);
              }
              if (info && info.coins) {
                spawnCoinsPx(m.fx, px, py - 14, info.coins);
              }
            }
            if (m.bannerEl) m.bannerEl.textContent = `${m.heroShort} • Retornando`;
            if (m.titleEl) m.titleEl.textContent = `${m.heroShort} • Retornando`;
            if (m.lineEl) {
              m.lineEl.setAttribute('x1', m.toPos.x);
              m.lineEl.setAttribute('y1', m.toPos.y);
              m.lineEl.setAttribute('x2', m.fromPos.x);
              m.lineEl.setAttribute('y2', m.fromPos.y);
            }
          }
        }

        if (m.phaseTime >= m.actMs / 1000) {
          m.phase = 'return';
          m.phaseTime = 0;
        }
      } else if (m.phase === 'return') {
        const p = Math.min(1, m.phaseTime / (m.retMs / 1000));
        m.x = m.toPos.x + (m.fromPos.x - m.toPos.x) * p;
        m.y = m.toPos.y + (m.fromPos.y - m.toPos.y) * p;
        m.dir = m.fromPos.x >= m.toPos.x ? 1 : -1;
        m.animState = 'walk';
        if (Math.random() < dt * 6 && m.fx.w > 0) {
          spawnParticlesPx(m.fx, (m.x / 100) * m.fx.w, (m.y / 100) * m.fx.h + 4, '#e7d2a8', 1, 20);
        }
        if (p >= 1) {
          clearInterval(m.hudTick);
          m.svgEl.style.opacity = '0';
          m.cardEl.remove();
          setTimeout(() => { m.svgEl.remove(); }, 300);
          activeMarches.splice(i, 1);
          continue;
        }
      }
      advanceAnim(m, m.animState, dt);
    }

    const citPanel = document.getElementById('tab-citadel');
    if (citPanel && citPanel.classList.contains('active')) {
      const fx = mapFx.citadel;
      const ctx = syncCanvasSize(fx);
      if (ctx) {
        ctx.clearRect(0, 0, fx.w, fx.h);
        drawCitadelWaterShimmer(ctx, fx.w, fx.h, timeSec);
        const smokePts = [
          { x: 0.355, y: 0.575, rate: 2.8, color: '#e2e8f0', r: 4.0, life: 1.9 },
          { x: 0.455, y: 0.405, rate: 0.9, color: '#fde047', r: 1.6, life: 0.85 },
          { x: 0.550, y: 0.405, rate: 0.9, color: '#fde047', r: 1.6, life: 0.85 },
          { x: 0.870, y: 0.540, rate: 0.8, color: '#fbbf24', r: 1.6, life: 0.8 }
        ];
        if (state.buildQueue && BUILDINGS[state.buildQueue.id]) {
          const bp = BUILDINGS[state.buildQueue.id].pos;
          smokePts.push({ x: bp.x / 100, y: bp.y / 100 - 0.03, rate: 4.5, color: '#fde047', r: 2.4, life: 0.9 });
        }
        updateFxLists(fx, dt, fx.w, fx.h, smokePts);

        const citMarches = activeMarches.filter((m) => m.fxKey === 'citadel');
        if (citMarches.length === 0) {
          const p = fx.patrol;
          const dx = p.targetX - p.x;
          const dy = p.targetY - p.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 1.2) {
            p.state = 'walk';
            p.dir = dx >= 0 ? 1 : -1;
            const pace = Number(p.speed) || 9.4;
            p.x = Math.max(46, Math.min(48, p.x + (dx / dist) * pace * dt));
            p.y = Math.max(51, Math.min(63, p.y + (dy / dist) * pace * dt));
            if (Math.hypot(p.targetX - p.x, p.targetY - p.y) <= 1.2) {
              p.x = p.targetX;
              p.y = p.targetY;
              p.state = 'idle';
              p.wait = 0.75 + Math.random() * 1.65;
            }
          } else {
            p.state = 'idle';
            p.wait -= dt;
            if (p.wait <= 0) {
              // Rota curta pelo corredor livre à esquerda do Hospital.
              const spots = [
                { x: 46, y: 51 }, { x: 48, y: 54 }, { x: 48, y: 59 },
                { x: 46, y: 63 }
              ];
              let pick = spots[Math.floor(Math.random() * spots.length)];
              for (let tries = 0; tries < 4 && Math.hypot(pick.x - p.x, pick.y - p.y) < 2.5; tries++) {
                pick = spots[Math.floor(Math.random() * spots.length)];
              }
              p.targetX = pick.x;
              p.targetY = pick.y;
              p.speed = 8.4 + Math.random() * 3.2;
              p.wait = 0;
            }
          }
          const a = advanceAnim(p, p.state, dt);
          const hero = getActiveHero();
          // Todos os heróis ativos usam a mesma altura-alvo, normalizada pelo refH individual do sprite sheet.
          drawHeroEntity(ctx, hero.id, p.state, a.frame, (p.x / 100) * fx.w, (p.y / 100) * fx.h, citadelPatrolSpriteHeight(fx), p.dir, timeSec, false, null, null, false);
        } else {
          for (const m of citMarches) {
            const mx = (m.x / 100) * fx.w;
            const my = (m.y / 100) * fx.h;
            const showAura = m.phase === 'act';
            const auraRgb = m.isAttack ? '255, 200, 60' : '163, 230, 53';
            const lbl = `${m.heroShort} • ${m.phase === 'return' ? 'Retornando' : m.marchLabel}`;
            drawHeroEntity(ctx, m.heroId, m.animState, m.frame || 0, mx, my, citadelPatrolSpriteHeight(fx), m.dir, timeSec, showAura, auraRgb, lbl, m.isAttack);
          }
        }
        // Patrulhas percorrem waypoints no centro dos corredores do pátio, em distância de tela.
        fx.guards.forEach((guard) => advanceRoadActor(guard, dt, fx));
        advanceCitadelWagon(fx.wagonSlot, dt);
        drawCitadelWagon(ctx, fx, timeSec);
        fx.guards.forEach((guard) => {
          const gx = (guard.x / 100) * fx.w;
          const gy = (guard.y / 100) * fx.h;
          const gFrame = Math.floor((timeSec + (guard.phase || 0)) * 9) % HERO_ANIM.walk.frames;
          drawHeroEntity(ctx, guard.heroId || 'aldric', 'walk', gFrame, gx, gy, citadelPatrolSpriteHeight(fx), guard.dir, timeSec, false, null, null, false);
        });
        drawFxCommon(ctx, fx, fx.w, fx.h);
      }
    }

    const worldPanel = document.getElementById('tab-world');
    if (worldPanel && worldPanel.classList.contains('active')) {
      const fx = mapFx.world;
      const ctx = syncCanvasSize(fx);
      if (ctx) {
        ctx.clearRect(0, 0, fx.w, fx.h);
        drawWorldWaterShimmer(ctx, fx.w, fx.h, timeSec);
        const smokePts = [
          { x: 0.83, y: 0.14, rate: 3.0, color: '#fb923c', r: 2.8, life: 1.2 },
          { x: 0.77, y: 0.18, rate: 2.0, color: '#fdba74', r: 2.2, life: 1.0 },
          { x: 0.415, y: 0.415, rate: 1.9, color: '#e2e8f0', r: 3.6, life: 1.8 },
          { x: 0.84, y: 0.55, rate: 1.5, color: '#e2e8f0', r: 3.2, life: 1.6 }
        ];
        updateFxLists(fx, dt, fx.w, fx.h, smokePts);
        drawTerritoryMarkers(ctx, fx.w, fx.h, timeSec);

        const dr = fx.dragon;
        dr.flash = Math.max(0, dr.flash - dt);
        dr.breathTimer = Math.max(0, dr.breathTimer - dt);
        const drX = (dr.x / 100) * fx.w;
        const drY = (dr.y / 100) * fx.h + Math.sin(timeSec * 2.5) * 4;
        const drRow = dr.breathTimer > 0 ? 1 : 0;
        const drFrame = dr.breathTimer > 0 ? (dr.breathTimer > 0.28 ? 0 : 1) : (Math.floor(timeSec * 3.2) % 2);
        const drH = Math.max(66, Math.round(fx.h * 0.22));
        drawShadow(ctx, drX, (dr.y / 100) * fx.h + drH * 0.42, drH * 0.34, 8, 0.38);
        if (!drawSheetFrame(ctx, 'dragon', drRow, drFrame, drX, drY, drH, -1, dr.flash > 0, 1)) {
          drawProceduralSprite(ctx, 'dragon', 'idle', drX, drY + 18, drH * 0.8, -1, timeSec, dr.flash > 0);
        }
        ctx.save();
        ctx.font = 'bold 9px "Inter", sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#120806';
        ctx.strokeText(`Dragão Nv.${state.boss.level}`, drX, drY - drH * 0.48);
        ctx.fillStyle = '#fca5a5';
        ctx.fillText(`Dragão Nv.${state.boss.level}`, drX, drY - drH * 0.48);
        ctx.restore();

        const gobH = Math.max(36, Math.round(fx.h * 0.108));
        for (const g of fx.goblins) {
          g.flash = Math.max(0, g.flash - dt);
          const gx = (g.x / 100) * fx.w;
          const gy = (g.y / 100) * fx.h;
          if (g.id === 'bloodfort') continue;
          const terr = state.territories[g.id];
          if (terr && terr.owner === 'player') continue;
          const gRow = g.flash > 0 ? 3 : 0;
          const gFrame = Math.floor(timeSec * 4.5 + g.phase) % 4;
          drawShadow(ctx, gx, gy + 2, 13, 5, 0.36);
          if (!drawSheetFrame(ctx, 'goblin', gRow, gFrame, gx, gy + 3, gobH, -1, g.flash > 0, 1)) {
            drawProceduralSprite(ctx, 'goblin', 'idle', gx, gy + 3, gobH, -1, timeSec, g.flash > 0);
          }
        }

        const worldMarches = activeMarches.filter((m) => m.fxKey === 'world');
        if (worldMarches.length === 0) {
          const hero = getActiveHero();
          const a = advanceAnim(fx.idleHero, 'idle', dt);
          drawHeroEntity(ctx, hero.id, 'idle', a.frame, (fx.idleHero.x / 100) * fx.w, (fx.idleHero.y / 100) * fx.h, Math.max(42, Math.round(fx.h * 0.125)), 1, timeSec, false, null, null, false);
        } else {
          for (const m of worldMarches) {
            const mx = (m.x / 100) * fx.w - (m.phase === 'act' && m.isAttack ? 28 : 0);
            const my = (m.y / 100) * fx.h;
            const showAura = m.phase === 'act';
            const auraRgb = m.isAttack ? '255, 200, 60' : '163, 230, 53';
            const lbl = `${m.heroShort} • ${m.phase === 'return' ? 'Retornando' : m.marchLabel}`;
            drawHeroEntity(ctx, m.heroId, m.animState, m.frame || 0, mx, my, Math.max(46, Math.round(fx.h * 0.140)), m.dir, timeSec, showAura, auraRgb, lbl, m.isAttack);
          }
        }
        drawFxCommon(ctx, fx, fx.w, fx.h);
      }
    }

    portraitAccum += dt;
    if (portraitAccum >= 0.2) {
      portraitAccum = 0;
      const pFrame = Math.floor(timeSec * 4.5) % 4;
      document.querySelectorAll('canvas.portrait-sprite-canvas').forEach((pc) => {
        const hId = pc.dataset.heroPortrait;
        const s = sheets[hId];
        if (!s || !s.loaded || !s.grid) return;
        const pctx = pc.getContext('2d');
        const pw = pc.width;
        const ph = pc.height;
        pctx.clearRect(0, 0, pw, ph);
        pctx.imageSmoothingEnabled = true;
        pctx.imageSmoothingQuality = 'high';
        const f = s.grid[0][pFrame % s.grid[0].length];
        const cropH = f.sh * 0.54;
        const cropW = cropH;
        const cx = f.sx + f.sw / 2;
        const sx = Math.max(0, cx - cropW / 2);
        pctx.drawImage(s.img, sx, f.sy, cropW, cropH, 0, 0, pw, ph);
        const prevSvg = pc.previousElementSibling;
        if (prevSvg && prevSvg.tagName && prevSvg.tagName.toLowerCase() === 'svg') {
          prevSvg.style.display = 'none';
        }
      });
    }

    requestAnimationFrame(tickAnimations);
  }
  requestAnimationFrame(tickAnimations);

  function renderHeroPortrait(hero, sizeClass = '') {
    const lv = hero.lv + Math.max(0, state.levels.fortaleza - 1);
    const rarityClass = `rarity-${hero.rarity || 'gold'}`;
    let art = '';

    if (hero.id === 'aldric') {
      art = `
        <svg viewBox="0 0 48 48">
          <path d="M7 46 C9 34 15 30 24 30 C33 30 39 34 41 46 Z" fill="#b45309"/>
          <path d="M13 46 C14 35 18 31 24 31 C30 31 34 35 35 46 Z" fill="#cbd5e1"/>
          <path d="M24 32 V46" stroke="#fde047" stroke-width="2.2"/>
          <path d="M14 17 C14 10 34 10 34 17 V27 L24 32 L14 27 Z" fill="#e2e8f0" stroke="#475569" stroke-width="1.4"/>
          <path d="M24 5 L28 12 H20 Z" fill="#facc15"/>
          <path d="M17 20 H31 M24 17 V29" stroke="#0f172a" stroke-width="2.2" stroke-linecap="round"/>
        </svg>`;
    } else if (hero.id === 'lyra') {
      art = `
        <svg viewBox="0 0 48 48">
          <path d="M8 46 C10 34 16 31 24 31 C32 31 38 34 40 46 Z" fill="#15803d"/>
          <path d="M12 24 C12 11 20 7 24 7 C28 7 36 11 36 24 L32 29 H16 Z" fill="#166534" stroke="#86efac" stroke-width="1.3"/>
          <circle cx="24" cy="21" r="6.5" fill="#fde68a"/>
          <circle cx="21.5" cy="20.5" r="1.2" fill="#0f172a"/>
          <circle cx="26.5" cy="20.5" r="1.2" fill="#0f172a"/>
          <path d="M36 13 C42 20 42 29 36 36" fill="none" stroke="#fde047" stroke-width="2.2" stroke-linecap="round"/>
        </svg>`;
    } else {
      art = `
        <svg viewBox="0 0 48 48">
          <path d="M6 46 C9 32 15 29 24 29 C33 29 39 32 42 46 Z" fill="#7f1d1d"/>
          <path d="M13 46 L17 32 H31 L35 46 Z" fill="#1e293b" stroke="#f87171" stroke-width="1.2"/>
          <path d="M14 15 L24 6 L34 15 L31 28 L24 32 L17 28 Z" fill="#334155" stroke="#fca5a5" stroke-width="1.4"/>
          <path d="M18 20 L22 21.5 M30 20 L26 21.5" stroke="#fde047" stroke-width="2.2" stroke-linecap="round"/>
          <path d="M24 9 V27" stroke="#ef4444" stroke-width="1.8"/>
        </svg>`;
    }

    const useSpriteBg = sheets[hero.id] && sheets[hero.id].loaded;
    return `
      <div class="hero-portrait ${rarityClass} ${sizeClass}">
        ${useSpriteBg ? '' : art}
        <canvas class="portrait-sprite-canvas" data-hero-portrait="${hero.id}" width="96" height="96"></canvas>
        <span class="hero-lv-badge">Nv.${lv}</span>
      </div>
    `;
  }

  function playTone(freq, duration = 0.08, type = 'triangle', gainVal = 0.06, slideTo = 0) {
    if (!state.soundOn) return;
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!audioCtx) audioCtx = new AudioContextClass();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo > 0) osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
      gain.gain.setValueAtTime(gainVal, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + duration);
    } catch {}
  }

  const sfx = {
    click: () => playTone(520, 0.05, 'triangle', 0.04),
    collect: () => { playTone(660, 0.07, 'sine', 0.05); setTimeout(() => playTone(880, 0.09, 'sine', 0.05), 60); },
    build: () => { playTone(220, 0.09, 'square', 0.04); setTimeout(() => playTone(330, 0.12, 'triangle', 0.05), 80); },
    done: () => { playTone(523, 0.09, 'triangle', 0.06); setTimeout(() => playTone(659, 0.09, 'triangle', 0.06), 90); setTimeout(() => playTone(784, 0.16, 'triangle', 0.06), 180); },
    error: () => playTone(160, 0.14, 'sawtooth', 0.04),
    slash: () => playTone(380, 0.09, 'sawtooth', 0.045, 110),
    crit: () => playTone(720, 0.14, 'square', 0.055, 980),
    pickaxe: () => playTone(210, 0.065, 'square', 0.035, 90)
  };

  function getEquippedCastle() {
    return CASTLES.find((c) => c.id === state.equippedCastle) || CASTLES[0];
  }

  function getActiveHero() {
    return HEROES.find((h) => h.id === state.activeHero) || HEROES[0];
  }

  function getActiveClan() {
    return CLANS.find((c) => c.id === state.clanId) || null;
  }

  function getTerritoryBonusPerMin() {
    const totals = { food: 0, wood: 0, stone: 0, iron: 0, gold: 0 };
    TERRITORIES.forEach((t) => {
      const rec = state.territories[t.id];
      if (rec && rec.owner === 'player') {
        Object.entries(t.bonus).forEach(([k, v]) => {
          totals[k] = (totals[k] || 0) + v;
        });
      }
    });
    return totals;
  }

  function getProductionMult() {
    const castleMult = getEquippedCastle().prodMult;
    const techMult = 1 + (state.techs.economy || 0) * 0.1;
    const clanMult = getActiveClan() ? getActiveClan().prodMult : 1;
    return castleMult * techMult * clanMult;
  }

  function getTotalTroops() {
    return (state.troops.infantry || 0) + (state.troops.archers || 0) + (state.troops.cavalry || 0);
  }

  function getMarchCap() {
    return state.levels.fortaleza * 20;
  }

  function getEffectiveArmyCounts() {
    if (window.TDS_CITADEL_SYS && typeof window.TDS_CITADEL_SYS.getEffectiveTroops === 'function') {
      try {
        const eff = window.TDS_CITADEL_SYS.getEffectiveTroops();
        if (eff && typeof eff === 'object') {
          return {
            infantry: Math.max(0, Math.floor(Number(eff.infantry) || 0)),
            archers: Math.max(0, Math.floor(Number(eff.archers) || 0)),
            cavalry: Math.max(0, Math.floor(Number(eff.cavalry) || 0))
          };
        }
      } catch (_) {}
    }
    return {
      infantry: state.troops.infantry || 0,
      archers: state.troops.archers || 0,
      cavalry: state.troops.cavalry || 0
    };
  }

  function getArmyAttackPower(includeBuff = true) {
    const counts = getEffectiveArmyCounts();
    let bonusTier = 0;
    if (window.TDS_CITADEL_SYS && typeof window.TDS_CITADEL_SYS.getTierPowerBonus === 'function') {
      try { bonusTier = Math.max(0, Number(window.TDS_CITADEL_SYS.getTierPowerBonus()) || 0); } catch (_) {}
    }
    const base =
      counts.infantry * 14 +
      counts.archers * 22 +
      counts.cavalry * 36 +
      bonusTier;
    const forgeMult = 1 + state.levels.forja * 0.05;
    const techMult = 1 + (state.techs.tactics || 0) * 0.1;
    const clanMult = getActiveClan() ? getActiveClan().atkMult : 1;
    const heroMult = getActiveHero().atkMult;
    const buffMult = (includeBuff && Date.now() < state.attackBuffUntil) ? 1.25 : 1;
    return Math.round(base * forgeMult * techMult * clanMult * heroMult * buffMult);
  }

  function getKingdomPowerBreakdown() {
    const totalLevels = Object.values(state.levels).reduce((acc, lv) => acc + lv, 0);
    const totalTechs = (state.techs.engineering || 0) + (state.techs.economy || 0) + (state.techs.tactics || 0);
    const ownedTerritories = Object.values(state.territories).filter((t) => t.owner === 'player').length;
    const totalGarrison = Object.values(state.territories).reduce((acc, t) => acc + (t.garrison || 0), 0);

    const counts = getEffectiveArmyCounts();
    const troopsCount = counts.infantry + counts.archers + counts.cavalry;
    const buildings = Math.round(totalLevels * 120 + state.levels.quartel * 150 + state.levels.muralha * 130);
    const techs = Math.round(totalTechs * 180);
    const territories = Math.round(ownedTerritories * 260);
    const garrison = Math.round(totalGarrison * 18);
    const army = Math.round(getArmyAttackPower(false));
    const total = buildings + techs + territories + garrison + army;

    return {
      total,
      buildings,
      techs,
      territories,
      garrison,
      army,
      counts: {
        totalLevels,
        fortalezaLv: Math.max(1, Math.floor((state.levels && state.levels.fortaleza) || 1)),
        quartelLv: state.levels.quartel || 1,
        muralhaLv: state.levels.muralha || 1,
        totalTechs,
        ownedTerritories,
        totalGarrison,
        troops: troopsCount
      }
    };
  }

  function getKingdomPower() {
    return getKingdomPowerBreakdown().total;
  }

  function formatDuration(secs) {
    const s = Math.max(0, Math.floor(secs));
    if (s < 60) return `${s}s`;
    const m = Math.floor(s / 60);
    const remS = s % 60;
    if (m < 60) return remS > 0 ? `${m}m ${remS}s` : `${m}m`;
    const h = Math.floor(m / 60);
    const remM = m % 60;
    return remM > 0 ? `${h}h ${remM}m` : `${h}h`;
  }

  function getUpgradeCost(id) {
    const lv = state.levels[id];
    let mult;
    if (lv <= 15) {
      mult = Math.pow(1.45, lv - 1);
    } else if (lv <= 30) {
      mult = Math.pow(1.45, 14) * Math.pow(1.18, lv - 15);
    } else {
      mult = Math.pow(1.45, 14) * Math.pow(1.18, 15) * Math.pow(1.10, lv - 30);
    }
    const base = BUILDINGS[id].baseCost;
    return {
      food: Math.round(base.food * mult),
      wood: Math.round(base.wood * mult),
      stone: Math.round(base.stone * mult),
      iron: Math.round(base.iron * mult)
    };
  }

  function getUpgradeTime(id) {
    const lv = state.levels[id];
    let timeMult;
    if (lv <= 15) {
      timeMult = Math.pow(1.3, lv - 1);
    } else if (lv <= 30) {
      timeMult = Math.pow(1.3, 14) * Math.pow(1.1, lv - 15);
    } else {
      timeMult = Math.pow(1.3, 14) * Math.pow(1.1, 15) * Math.pow(1.05, lv - 30);
    }
    const raw = BUILDINGS[id].baseTime * timeMult;
    const techRed = Math.max(0.5, 1 - (state.techs.engineering || 0) * 0.1);
    return Math.max(2, Math.round(raw * techRed));
  }

  function canAfford(cost) {
    return (
      state.resources.food >= (cost.food || 0) &&
      state.resources.wood >= (cost.wood || 0) &&
      state.resources.stone >= (cost.stone || 0) &&
      state.resources.iron >= (cost.iron || 0) &&
      state.resources.gold >= (cost.gold || 0)
    );
  }

  function spawnFloatText(text, xPct, yPct, color = '#86efac') {
    const layer = document.getElementById('floating-layer');
    if (!layer) return;
    const el = document.createElement('span');
    el.className = 'float-pill';
    el.textContent = text;
    el.style.left = `${xPct}%`;
    el.style.top = `${yPct}%`;
    if (color && color !== '#86efac' && color !== '#a3e635') {
      el.style.background = 'linear-gradient(180deg, rgba(30, 41, 59, 0.95) 0%, rgba(15, 23, 42, 0.95) 100%)';
      el.style.borderColor = color;
      el.style.color = color;
    }
    layer.appendChild(el);
    setTimeout(() => el.remove(), 1250);
  }

  let toastTimer = null;
  function showToast(message, type = 'info') {
    let el = document.getElementById('game-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'game-toast';
      el.className = 'game-toast';
      document.body.appendChild(el);
    }
    try {
      const topBar = document.getElementById('ts-hud-top-bar') || document.querySelector('.hud-top');
      if (topBar && typeof topBar.getBoundingClientRect === 'function') {
        const r = topBar.getBoundingClientRect();
        if (r && r.bottom > 24) el.style.top = Math.round(r.bottom + 6) + 'px';
      }
    } catch (_) {}
    el.textContent = message;
    el.className = `game-toast ${type}`;
    requestAnimationFrame(() => el.classList.add('show'));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
  }

  function renderHUD() {
    document.getElementById('res-food').textContent = Math.floor(state.resources.food).toLocaleString('pt-BR');
    document.getElementById('res-wood').textContent = Math.floor(state.resources.wood).toLocaleString('pt-BR');
    document.getElementById('res-stone').textContent = Math.floor(state.resources.stone).toLocaleString('pt-BR');
    document.getElementById('res-iron').textContent = Math.floor(state.resources.iron).toLocaleString('pt-BR');
    document.getElementById('res-gold').textContent = Math.floor(state.resources.gold).toLocaleString('pt-BR');

    const castle = getEquippedCastle();
    document.getElementById('hud-castle-lv').textContent = `Nv. ${state.levels.fortaleza}`;
    document.getElementById('hud-castle-name').textContent = castle.name;

    const queueEl = document.getElementById('hud-queue');
    if (state.buildQueue) {
      const secs = Math.max(0, Math.ceil((state.buildQueue.endsAt - Date.now()) / 1000));
      const bName = BUILDINGS[state.buildQueue.id].name.split(' ')[0];
      queueEl.textContent = `Obra: ${bName} (${formatDuration(secs)})`;
    } else {
      queueEl.textContent = 'Obras: 0/1';
    }

    document.querySelectorAll('.map-pin').forEach((pin) => {
      const id = pin.dataset.building;
      const lvSpan = pin.querySelector('.pin-lv');
      if (lvSpan && state.levels[id]) lvSpan.textContent = state.levels[id];
      pin.classList.toggle('is-upgrading', !!(state.buildQueue && state.buildQueue.id === id));
    });

    document.getElementById('btn-sound').style.opacity = state.soundOn ? '1' : '0.45';

    const counts = getEffectiveArmyCounts();
    const effTroopsTotal = counts.infantry + counts.archers + counts.cavalry;
    const armyAtk = getArmyAttackPower(true);
    const powerBd = getKingdomPowerBreakdown();
    const kingdomPower = powerBd.total;
    document.getElementById('hud-power').textContent = kingdomPower.toLocaleString('pt-BR');
    document.getElementById('hud-march').textContent = `${effTroopsTotal} / ${getMarchCap()}`;
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof window.CustomEvent === 'function') {
      const powerSig = `${kingdomPower}|${state.levels.fortaleza}|${powerBd.buildings}|${powerBd.techs}|${powerBd.territories}|${powerBd.garrison}|${powerBd.army}`;
      if (window.__TDS_LAST_POWER_SIG__ !== powerSig) {
        window.__TDS_LAST_POWER__ = kingdomPower;
        window.__TDS_LAST_FORT_LV__ = state.levels.fortaleza;
        window.__TDS_LAST_POWER_SIG__ = powerSig;
        try {
          window.dispatchEvent(new window.CustomEvent('tds-power-updated', {
            detail: { power: kingdomPower, breakdown: powerBd, armyAtk, fortressLv: state.levels.fortaleza || 1 }
          }));
        } catch (_) {}
      }
    }

    const worldAtk = document.getElementById('world-atk');
    const worldTroops = document.getElementById('world-troops');
    if (worldAtk) worldAtk.textContent = armyAtk.toLocaleString('pt-BR') + (Date.now() < state.attackBuffUntil ? ' (+25%)' : '');
    if (worldTroops) worldTroops.textContent = `${effTroopsTotal} tropas`;

    const progTitle = document.getElementById('progress-title');
    const progTime = document.getElementById('progress-time');
    const progFill = document.getElementById('progress-fill');
    const speedupBar = document.getElementById('speedup-bar');
    document.getElementById('inv-speedup15').textContent = state.inventory.speedup15 || 0;
    document.getElementById('inv-finish').textContent = state.inventory.finishNow || 0;

    if (state.buildQueue) {
      const now = Date.now();
      const total = Math.max(1000, state.buildQueue.endsAt - (state.buildQueue.startedAt || now - 1000));
      const elapsed = Math.min(total, Math.max(0, now - (state.buildQueue.startedAt || now)));
      const pct = Math.round((elapsed / total) * 100);
      const secs = Math.max(0, Math.ceil((state.buildQueue.endsAt - now) / 1000));
      const targetLv = state.levels[state.buildQueue.id] + 1;
      progTitle.textContent = `Construindo: ${BUILDINGS[state.buildQueue.id].name} (Nv.${targetLv})`;
      progTime.textContent = formatDuration(secs);
      progFill.style.width = `${pct}%`;
      speedupBar.hidden = false;
    } else {
      progTitle.textContent = 'Fila de Construção Livre';
      progTime.textContent = 'Pronto';
      progFill.style.width = '0%';
      speedupBar.hidden = true;
    }
  }

  function useSpeedup(type) {
    if (!state.buildQueue) return;
    if ((state.inventory[type] || 0) <= 0) {
      sfx.error();
      showToast('Você não tem esse acelerador. Compre na aba Loja!', 'error');
      return;
    }
    state.inventory[type] -= 1;
    state.buildQueue.endsAt = type === 'speedup15' ? state.buildQueue.endsAt - 15000 : Date.now();
    sfx.done();
    checkBuildCompletion();
    saveState();
    renderHUD();
    renderShop();
  }

  function checkBuildCompletion() {
    if (state.buildQueue && Date.now() >= state.buildQueue.endsAt) {
      const doneId = state.buildQueue.id;
      state.levels[doneId] = Math.min(MAX_BUILDING_LV, state.levels[doneId] + 1);
      state.buildQueue = null;
      sfx.done();
      spawnFloatText(`Nv.${state.levels[doneId]}!`, BUILDINGS[doneId].pos.x, BUILDINGS[doneId].pos.y, '#fde047');
      if (mapFx.citadel.w > 0) {
        const bp = BUILDINGS[doneId].pos;
        spawnCoinsPx(mapFx.citadel, (bp.x / 100) * mapFx.citadel.w, (bp.y / 100) * mapFx.citadel.h, 5);
        spawnParticlesPx(mapFx.citadel, (bp.x / 100) * mapFx.citadel.w, (bp.y / 100) * mapFx.citadel.h, '#ffe066', 14, 90);
      }
      if (selectedBuilding === doneId) renderSheet();
    }
  }

  function openBuildingSheet(id) {
    selectedBuilding = id;
    sfx.click();
    renderSheet();
    document.getElementById('sheet-backdrop').hidden = false;
  }

  function closeBuildingSheet() {
    selectedBuilding = null;
    document.getElementById('sheet-backdrop').hidden = true;
  }

  function renderSheet() {
    if (!selectedBuilding) return;
    const id = selectedBuilding;
    const def = BUILDINGS[id];
    const lv = state.levels[id];
    const cost = getUpgradeCost(id);
    const time = getUpgradeTime(id);
    const isMax = lv >= MAX_BUILDING_LV;
    const blockedByCastle = id !== 'fortaleza' && lv >= state.levels.fortaleza;

    document.getElementById('sheet-title').textContent = def.name;
    document.getElementById('sheet-level').textContent = `Nv. ${lv} / ${MAX_BUILDING_LV}`;
    document.getElementById('sheet-desc').textContent = def.desc;

    document.getElementById('sheet-stats').innerHTML = `
      <div><strong>Atual (Nv.${lv}):</strong> ${def.stat(lv)}</div>
      ${!isMax ? `<div style="color:#86efac;margin-top:4px;"><strong>Próximo (Nv.${lv + 1}):</strong> ${def.stat(lv + 1)}</div>` : ''}
    `;

    document.getElementById('sheet-costs').innerHTML = isMax
      ? '<strong>Nível máximo atingido!</strong>'
      : `<div style="margin-bottom:4px;"><strong>Custo Nv.${lv + 1}</strong> • Tempo: ${formatDuration(time)}</div>
         <div>Comida: ${cost.food.toLocaleString('pt-BR')} • Madeira: ${cost.wood.toLocaleString('pt-BR')} • Pedra: ${cost.stone.toLocaleString('pt-BR')} • Ferro: ${cost.iron.toLocaleString('pt-BR')}</div>`;

    const btn = document.getElementById('sheet-upgrade');
    if (isMax) { btn.textContent = 'Nível Máximo'; btn.disabled = true; }
    else if (state.buildQueue) { btn.textContent = 'Fila de Construção Ocupada'; btn.disabled = true; }
    else if (blockedByCastle) { btn.textContent = `Requer Fortaleza Nv.${lv + 1}`; btn.disabled = true; }
    else if (!canAfford(cost)) { btn.textContent = 'Recursos Insuficientes'; btn.disabled = true; }
    else { btn.textContent = `Melhorar para Nv.${lv + 1}`; btn.disabled = false; }
    btn.style.opacity = btn.disabled ? '0.5' : '1';

    document.getElementById('barracks-panel').hidden = id !== 'quartel';
    if (id === 'quartel') renderTroopList();

    document.getElementById('academy-panel').hidden = id !== 'academia';
    if (id === 'academia') renderTechList();
  }

  function renderTechList() {
    const list = document.getElementById('tech-list');
    list.innerHTML = '';
    const maxAllowed = Math.min(5, state.levels.academia + 1);

    TECHS.forEach((tech) => {
      const lv = state.techs[tech.id] || 0;
      const mult = Math.pow(1.5, lv);
      const cost = {
        food: Math.round((tech.baseCost.food || 0) * mult),
        wood: Math.round((tech.baseCost.wood || 0) * mult),
        stone: Math.round((tech.baseCost.stone || 0) * mult),
        iron: Math.round((tech.baseCost.iron || 0) * mult),
        gold: Math.round((tech.baseCost.gold || 0) * mult)
      };
      const isMax = lv >= tech.maxLv;
      const blocked = lv >= maxAllowed;
      const costParts = [];
      if (cost.food) costParts.push(`${cost.food} Com`);
      if (cost.wood) costParts.push(`${cost.wood} Mad`);
      if (cost.stone) costParts.push(`${cost.stone} Ped`);
      if (cost.iron) costParts.push(`${cost.iron} Fer`);
      if (cost.gold) costParts.push(`${cost.gold} Ouro`);

      const item = document.createElement('div');
      item.className = 'troop-item';
      item.innerHTML = `
        <div>
          <div style="font-weight:700;font-size:0.84rem;color:#f6e2a1;">${tech.name} (Nv.${lv}/${tech.maxLv})</div>
          <div style="font-size:0.72rem;color:#9aa4b8;">${tech.desc}</div>
          ${!isMax ? `<div style="font-size:0.7rem;color:#fde68a;margin-top:2px;">${costParts.join(' • ')}</div>` : ''}
        </div>
        <button class="mini-gold-btn" data-tech="${tech.id}" ${isMax || blocked || !canAfford(cost) ? 'disabled style="opacity:0.45;"' : ''}>
          ${isMax ? 'Máx' : blocked ? `Acad. Nv.${lv}` : 'Pesquisar'}
        </button>
      `;
      list.appendChild(item);
    });

    list.querySelectorAll('[data-tech]').forEach((btn) => {
      btn.addEventListener('click', () => researchTech(btn.dataset.tech));
    });
  }

  function researchTech(techId) {
    const tech = TECHS.find((t) => t.id === techId);
    if (!tech) return;
    const lv = state.techs[tech.id] || 0;
    const maxAllowed = Math.min(5, state.levels.academia + 1);
    if (lv >= tech.maxLv || lv >= maxAllowed) { sfx.error(); return; }

    const mult = Math.pow(1.5, lv);
    const cost = {
      food: Math.round((tech.baseCost.food || 0) * mult),
      wood: Math.round((tech.baseCost.wood || 0) * mult),
      stone: Math.round((tech.baseCost.stone || 0) * mult),
      iron: Math.round((tech.baseCost.iron || 0) * mult),
      gold: Math.round((tech.baseCost.gold || 0) * mult)
    };
    if (!canAfford(cost)) {
      sfx.error();
      showToast('Recursos insuficientes para esta pesquisa.', 'error');
      return;
    }

    state.resources.food -= cost.food;
    state.resources.wood -= cost.wood;
    state.resources.stone -= cost.stone;
    state.resources.iron -= cost.iron;
    state.resources.gold -= cost.gold;
    state.techs[tech.id] = lv + 1;

    sfx.done();
    saveState();
    renderHUD();
    renderTechList();
    showToast(`${tech.name} evoluída para Nv.${lv + 1}!`, 'success');
  }

  function renderTroopList() {
    const list = document.getElementById('troop-list');
    list.innerHTML = '';
    const spaceLeft = Math.max(0, getMarchCap() - getTotalTroops());

    TROOPS.forEach((t) => {
      const locked = state.levels.quartel < t.reqBarracks;
      const affordable = canAfford(t.cost);
      const count = state.troops[t.id] || 0;
      const item = document.createElement('div');
      item.className = 'troop-item';
      item.innerHTML = `
        <div>
          <div style="font-weight:700;font-size:0.84rem;color:#f6e2a1;">${t.name} (${count})</div>
          <div style="font-size:0.72rem;color:#9aa4b8;">+${t.power} ATQ cada • ${t.cost.food} Com, ${t.cost.wood} Mad, ${t.cost.iron} Fer</div>
        </div>
        <button class="mini-gold-btn" data-train="${t.id}" ${locked || !affordable || spaceLeft < t.batch ? 'disabled style="opacity:0.45;"' : ''}>
          ${locked ? `Quartel Nv.${t.reqBarracks}` : `+${t.batch}`}
        </button>
      `;
      list.appendChild(item);
    });

    list.querySelectorAll('[data-train]').forEach((btn) => {
      btn.addEventListener('click', () => trainTroop(btn.dataset.train));
    });
  }

  function trainTroop(troopId) {
    const t = TROOPS.find((item) => item.id === troopId);
    if (!t) return;
    if (state.levels.quartel < t.reqBarracks || !canAfford(t.cost)) { sfx.error(); return; }
    if (getTotalTroops() + t.batch > getMarchCap()) {
      sfx.error();
      showToast('Capacidade de marcha cheia! Melhore a Fortaleza para recrutar mais tropas.', 'error');
      return;
    }
    state.resources.food -= t.cost.food;
    state.resources.wood -= t.cost.wood;
    state.resources.iron -= t.cost.iron;
    state.troops[t.id] = (state.troops[t.id] || 0) + t.batch;
    sfx.build();
    saveState();
    renderHUD();
    renderTroopList();
    spawnFloatText(`+${t.batch} ${t.name.split(' ')[0]}`, BUILDINGS.quartel.pos.x, BUILDINGS.quartel.pos.y, '#93c5fd');
  }

  function startUpgrade() {
    if (!selectedBuilding || state.buildQueue) return;
    const id = selectedBuilding;
    const lv = state.levels[id];
    const cost = getUpgradeCost(id);
    if (lv >= MAX_BUILDING_LV || !canAfford(cost)) { sfx.error(); return; }

    state.resources.food -= cost.food;
    state.resources.wood -= cost.wood;
    state.resources.stone -= cost.stone;
    state.resources.iron -= cost.iron;
    const now = Date.now();
    state.buildQueue = { id, startedAt: now, endsAt: now + getUpgradeTime(id) * 1000 };

    sfx.build();
    saveState();
    renderHUD();
    closeBuildingSheet();
    spawnFloatText('Em obra!', BUILDINGS[id].pos.x, BUILDINGS[id].pos.y, '#fde047');
  }

  function renderSquadPreview() {
    const el = document.getElementById('squad-preview');
    if (!el) return;
    const active = getActiveHero();
    el.innerHTML = `
      <div class="squad-preview-header">
        <span>Esquadrão de Marcha</span>
        <span>ATQ ${getArmyAttackPower().toLocaleString('pt-BR')}</span>
      </div>
      <div class="squad-slots">
        ${HEROES.map((h) => {
          const unlocked = state.unlockedHeroes.includes(h.id);
          const isActive = active.id === h.id;
          return `
            <button class="squad-slot${isActive ? ' active' : ''}" data-squad-hero="${h.id}">
              ${renderHeroPortrait(h, 'sm')}
              <span class="squad-slot-name">${h.short}</span>
              <span class="squad-slot-tag">${isActive ? 'Ativo' : unlocked ? h.role : `${h.cost} Ouro`}</span>
            </button>
          `;
        }).join('')}
      </div>
    `;

    el.querySelectorAll('[data-squad-hero]').forEach((btn) => {
      btn.addEventListener('click', () => handleHero(btn.dataset.squadHero));
    });
  }

  function formatTerritoryBonus(bonus) {
    const labels = { food: 'Com', wood: 'Mad', stone: 'Ped', iron: 'Fer', gold: 'Ouro' };
    return Object.entries(bonus).map(([k, v]) => `+${v} ${labels[k] || k}/min`).join(' • ');
  }

  function formatTerritoryCost(cost) {
    const labels = { food: 'Com', wood: 'Mad', stone: 'Ped', iron: 'Fer', gold: 'Ouro' };
    return Object.entries(cost).map(([k, v]) => `${v} ${labels[k] || k}`).join(' • ');
  }

  function renderTerritories() {
    const worldPanel = document.getElementById('tab-world');
    if (!worldPanel) return;
    let sec = document.getElementById('territories-section');
    if (!sec) {
      const bossCard = document.getElementById('boss-card');
      sec = document.createElement('div');
      sec.id = 'territories-section';
      if (bossCard && bossCard.parentNode) {
        bossCard.parentNode.insertBefore(sec, bossCard);
      } else {
        worldPanel.appendChild(sec);
      }
    }

    const totals = getTerritoryBonusPerMin();
    const totalTxt = formatTerritoryBonus(totals) || 'Nenhum bônus ativo ainda';

    sec.innerHTML = `
      <h3 class="sub-title">Guerra de Territórios</h3>
      <p class="card-desc" style="margin-bottom:8px;">Tributos ativos: <strong style="color:#86efac;">${totalTxt}</strong></p>
      <div id="territories-grid" class="battles-grid"></div>
    `;

    const grid = document.getElementById('territories-grid');
    TERRITORIES.forEach((t) => {
      const rec = state.territories[t.id] || { owner: 'enemy', control: 0, garrison: 0, cooldownUntil: 0 };
      const isPlayer = rec.owner === 'player';
      const cd = Math.max(0, Math.ceil((rec.cooldownUntil - Date.now()) / 1000));
      const statusTag = isPlayer
        ? `<span class="tag-green">Dominado • Guarda ${rec.garrison || 0}</span>`
        : `<span class="tag-red">Domínio ${rec.control || 0}%</span>`;

      const card = document.createElement('div');
      card.className = `feature-card${isPlayer ? ' active-card' : ''}`;
      card.innerHTML = `
        <div class="card-row">
          <span class="card-title">${t.name}</span>
          ${statusTag}
        </div>
        <p class="card-desc" style="margin-top:4px;">${t.desc}</p>
        <div class="progress-track" style="margin-bottom:8px;">
          <div class="progress-fill" style="width:${isPlayer ? 100 : (rec.control || 0)}%;${isPlayer ? 'background:linear-gradient(90deg,#16a34a,#4ade80);' : ''}"></div>
        </div>
        <div class="card-sub">Bônus: ${formatTerritoryBonus(t.bonus)} • Poder: ${t.reqPower}</div>
        <div class="card-row" style="margin-top:6px;">
          <button class="primary-btn" style="flex:1;padding:8px;font-size:0.78rem;" data-war-attack="${t.id}" ${cd > 0 ? 'disabled style="flex:1;padding:8px;font-size:0.78rem;opacity:0.55;"' : ''}>
            ${cd > 0 ? `Marchando (${cd}s)` : isPlayer ? 'Consolidar Guerra' : 'Declarar Guerra'}
          </button>
          <button class="action-btn" style="padding:8px 10px;font-size:0.74rem;" data-war-garrison="${t.id}">
            Reforçar (${formatTerritoryCost(t.garrisonCost)})
          </button>
        </div>
      `;
      grid.appendChild(card);
    });

    grid.querySelectorAll('[data-war-attack]').forEach((btn) => {
      btn.addEventListener('click', () => launchTerritoryWar(btn.dataset.warAttack));
    });
    grid.querySelectorAll('[data-war-garrison]').forEach((btn) => {
      btn.addEventListener('click', () => reinforceTerritory(btn.dataset.warGarrison));
    });
  }

  function reinforceTerritory(territoryId) {
    const t = TERRITORIES.find((x) => x.id === territoryId);
    if (!t) return;
    const rec = state.territories[t.id];
    if (!canAfford(t.garrisonCost)) {
      sfx.error();
      showToast('Recursos insuficientes para reforçar a guarnição.', 'error');
      return;
    }
    state.resources.food -= t.garrisonCost.food || 0;
    state.resources.wood -= t.garrisonCost.wood || 0;
    state.resources.stone -= t.garrisonCost.stone || 0;
    state.resources.iron -= t.garrisonCost.iron || 0;
    state.resources.gold -= t.garrisonCost.gold || 0;
    rec.garrison = (rec.garrison || 0) + 5;
    if (rec.owner !== 'player') {
      rec.control = Math.min(100, (rec.control || 0) + 15);
      if (rec.control >= 100) {
        rec.owner = 'player';
        state.stats.territoriesCaptured = (state.stats.territoriesCaptured || 0) + 1;
      }
    }
    sfx.build();
    saveState();
    renderHUD();
    renderTerritories();
    showToast(`Guarnição de ${t.name} reforçada (+5)!`, 'success');
  }

  function launchTerritoryWar(territoryId) {
    const t = TERRITORIES.find((x) => x.id === territoryId);
    if (!t) return;
    const rec = state.territories[t.id];
    const now = Date.now();
    if (now < (rec.cooldownUntil || 0)) {
      sfx.error();
      showToast(`Aguarde ${Math.ceil((rec.cooldownUntil - now) / 1000)}s para nova marcha em ${t.name}.`, 'error');
      return;
    }
    if (getTotalTroops() <= 0) {
      sfx.error();
      showToast('Recrute tropas no Quartel antes de declarar guerra.', 'error');
      return;
    }

    rec.cooldownUntil = now + 7000;
    sfx.click();
    renderTerritories();

    const frame = document.querySelector('.world-frame');
    if (frame) frame.scrollIntoView({ behavior: 'smooth', block: 'center' });

    dispatchHeroMarch(
      '.world-frame',
      { x: 35, y: 76 },
      t.pos,
      `Guerra: ${t.name}`,
      () => {
        const atk = getArmyAttackPower() + (rec.garrison || 0) * 14;
        const delta = atk >= t.reqPower ? 45 : 20;
        const prevOwner = rec.owner;
        rec.control = Math.min(100, (rec.control || 0) + delta);

        let resultFx;
        if (rec.control >= 100) {
          rec.owner = 'player';
          rec.garrison = Math.max(rec.garrison || 0, 5);
          if (prevOwner !== 'player') {
            state.stats.territoriesCaptured = (state.stats.territoriesCaptured || 0) + 1;
            const loss = Math.max(1, Math.min(3, Math.floor((t.reqPower / Math.max(1, atk)) * 2)));
            applyCasualties(loss);
          }
          sfx.done();
          showToast(`${t.name} dominado! Tributo passivo ativo.`, 'success');
          resultFx = { text: 'DOMINADO!', color: '#a3e635', scale: 1.15, coins: 7 };
        } else {
          const loss = Math.min(getTotalTroops(), 2);
          applyCasualties(loss);
          sfx.build();
          showToast(`Avanço em ${t.name}: ${rec.control}% de domínio.`, 'info');
          resultFx = { text: `${rec.control}%`, color: '#ffe066', scale: 1.05, coins: 3 };
        }

        saveState();
        renderHUD();
        renderTerritories();
        return resultFx;
      },
      true,
      { battleId: t.id }
    );
  }

  function renderBoss() {
    const el = document.getElementById('boss-card');
    if (!el) return;
    const b = state.boss;
    const pct = Math.max(0, Math.round((b.hp / b.maxHp) * 100));
    const cd = Math.max(0, Math.ceil((b.cooldownUntil - Date.now()) / 1000));

    el.innerHTML = `
      <div class="card-row">
        <span class="card-title">Dragão de Cinzas (Nv.${b.level})</span>
        <span class="tag-red">HP: ${b.hp.toLocaleString('pt-BR')} / ${b.maxHp.toLocaleString('pt-BR')}</span>
      </div>
      <p class="card-desc" style="margin-top:4px;">Ataque em ondas para causar dano. Ao abater: +${90 + b.level * 40} Ouro e +2 Aceleradores (-15s)!</p>
      <div class="progress-track" style="margin-bottom:10px;">
        <div class="progress-fill boss-hp-fill" style="width:${pct}%;"></div>
      </div>
      <button class="primary-btn" id="btn-attack-boss" style="width:100%;padding:9px;" ${cd > 0 ? 'disabled style="width:100%;padding:9px;opacity:0.55;"' : ''}>
        ${cd > 0 ? `Reagrupando tropas (${cd}s)...` : 'Atacar Chefe Mundial'}
      </button>
    `;

    const btn = document.getElementById('btn-attack-boss');
    if (btn) btn.addEventListener('click', attackWorldBoss);
  }

  function attackWorldBoss() {
    const now = Date.now();
    if (now < state.boss.cooldownUntil) return;
    if (getTotalTroops() <= 0) {
      sfx.error();
      showToast('Você precisa de tropas! Recrute no Quartel primeiro.', 'error');
      return;
    }

    state.boss.cooldownUntil = now + 8000;
    sfx.click();
    renderBoss();

    const frame = document.querySelector('.world-frame');
    if (frame) frame.scrollIntoView({ behavior: 'smooth', block: 'center' });

    dispatchHeroMarch(
      '.world-frame',
      { x: 35, y: 76 },
      { x: 78, y: 26 },
      'Dragão',
      () => {
        const castleBonus = state.equippedCastle === 'bastiao-obsidiana' ? 1.25 : 1;
        const dmg = Math.max(50, Math.round(getArmyAttackPower() * castleBonus));
        state.boss.hp = Math.max(0, state.boss.hp - dmg);

        let resultFx;
        if (state.boss.hp <= 0) {
          const killGold = 90 + state.boss.level * 40;
          state.resources.gold += killGold;
          state.inventory.speedup15 = (state.inventory.speedup15 || 0) + 2;
          state.stats.bossKills = (state.stats.bossKills || 0) + 1;
          const nextLv = state.boss.level + 1;
          const nextHp = 1500 + (nextLv - 1) * 900;
          state.boss = { level: nextLv, hp: nextHp, maxHp: nextHp, cooldownUntil: state.boss.cooldownUntil };
          sfx.done();
          showToast(`Chefe derrotado! +${killGold} Ouro e +2 Aceleradores!`, 'success');
          resultFx = { text: `ABATIDO! +${killGold}`, color: '#ffe066', scale: 1.15, coins: 8 };
        } else {
          const hitGold = 12 + Math.floor(dmg / 60);
          state.resources.gold += hitGold;
          sfx.build();
          showToast(`Dano no Dragão: -${dmg} HP! (+${hitGold} Ouro)`, 'info');
          resultFx = { text: `CRÍTICO! -${dmg}`, color: '#ffe066', scale: 1.1, coins: 4 };
        }

        saveState();
        renderHUD();
        renderBoss();
        return resultFx;
      },
      true,
      { isBoss: true }
    );
  }

  function renderWorld() {
    renderSquadPreview();
    renderTerritories();
    renderBoss();

    const hGrid = document.getElementById('heroes-grid');
    hGrid.innerHTML = '';
    HEROES.forEach((h) => {
      const unlocked = state.unlockedHeroes.includes(h.id);
      const active = state.activeHero === h.id;
      const card = document.createElement('div');
      card.className = `feature-card${active ? ' active-card' : ''}`;
      card.innerHTML = `
        <div class="hero-card-top">
          ${renderHeroPortrait(h, "lg")}
          <div style="flex:1;">
            <div class="card-row">
              <span class="card-title">${h.name}</span>
              ${active ? '<span class="tag-green">Em Comando</span>' : `<span class="tag-gold">${h.role}</span>`}
            </div>
            <div class="card-sub">${h.bonus}</div>
          </div>
        </div>
        <button class="${active ? 'action-btn' : 'primary-btn'}" style="width:100%;padding:8px;" data-hero="${h.id}">
          ${active ? '✓ Herói Ativo' : unlocked ? 'Selecionar Herói' : `Recrutar (${h.cost} Ouro)`}
        </button>
      `;
      hGrid.appendChild(card);
    });

    hGrid.querySelectorAll('[data-hero]').forEach((btn) => {
      btn.addEventListener('click', () => handleHero(btn.dataset.hero));
    });

    const bGrid = document.getElementById('battles-grid');
    bGrid.innerHTML = '';
    BATTLES.forEach((b) => {
      const card = document.createElement('div');
      card.className = 'feature-card';
      card.innerHTML = `
        <div class="card-row">
          <span class="card-title">${b.name}</span>
          <span class="tag-gold">Poder: ${b.reqPower}</span>
        </div>
        <p class="card-desc">${b.desc}</p>
        <div class="card-sub">Saque: +${b.reward.gold} Ouro • +${b.reward.food} Com • +${b.reward.iron} Fer</div>
        <button class="primary-btn" style="width:100%;padding:9px;" data-battle="${b.id}">Atacar Alvo</button>
      `;
      bGrid.appendChild(card);
    });

    bGrid.querySelectorAll('[data-battle]').forEach((btn) => {
      btn.addEventListener('click', () => runBattle(btn.dataset.battle));
    });
  }

  function handleHero(heroId) {
    const h = HEROES.find((item) => item.id === heroId);
    if (!h) return;
    if (state.unlockedHeroes.includes(h.id)) {
      state.activeHero = h.id;
      sfx.done();
      showToast(`${h.short} assumiu o comando!`, 'info');
    } else if (state.resources.gold >= h.cost) {
      state.resources.gold -= h.cost;
      state.unlockedHeroes.push(h.id);
      state.activeHero = h.id;
      sfx.done();
      showToast(`${h.name} recrutado!`, 'success');
    } else {
      sfx.error();
      showToast(`Você precisa de ${h.cost} Ouro para recrutar ${h.name}.`, 'error');
      return;
    }
    saveState();
    renderHUD();
    renderWorld();
  }

  function runBattle(battleId) {
    const b = BATTLES.find((item) => item.id === battleId);
    const log = document.getElementById('battle-log');
    if (!b) return;
    if (getTotalTroops() <= 0) {
      sfx.error();
      showToast('Você não tem tropas! Toque no Quartel na Cidadela para recrutar.', 'error');
      return;
    }

    sfx.click();
    log.hidden = false;
    log.innerHTML = `<strong style="color:#fde68a;">Marcha enviada para ${b.name}...</strong>`;

    const frame = document.querySelector('.world-frame');
    if (frame) frame.scrollIntoView({ behavior: 'smooth', block: 'center' });

    dispatchHeroMarch(
      '.world-frame',
      { x: 35, y: 76 },
      b.pos || { x: 70, y: 40 },
      b.name.split(' ')[0],
      () => {
        const myAtk = getArmyAttackPower();
        const hero = getActiveHero();
        let resultFx;

        if (myAtk >= b.reqPower) {
          const lootMult = hero.lootMult;
          const g = Math.round(b.reward.gold * lootMult);
          const f = Math.round(b.reward.food * lootMult);
          const w = Math.round(b.reward.wood * lootMult);
          const s = Math.round(b.reward.stone * lootMult);
          const i = Math.round(b.reward.iron * lootMult);

          state.resources.gold += g;
          state.resources.food += f;
          state.resources.wood += w;
          state.resources.stone += s;
          state.resources.iron += i;
          state.stats.battlesWon = (state.stats.battlesWon || 0) + 1;

          const loss = Math.max(1, Math.min(3, Math.floor((b.reqPower / Math.max(1, myAtk)) * 2)));
          applyCasualties(loss);
          sfx.done();
          showToast(`Vitória em ${b.name}! +${g} Ouro saqueado.`, 'success');
          log.innerHTML = `<strong style="color:#86efac;">Vitória em ${b.name}!</strong><br>Comandante: ${hero.name} (ATQ ${myAtk}).<br>Saque: +${g} Ouro, +${f} Comida, +${w} Madeira, +${s} Pedra, +${i} Ferro. Baixas: ${loss} tropa(s).`;
          resultFx = { text: `CRÍTICO! +${g}g`, color: '#ffe066', scale: 1.12, coins: 6 };
        } else {
          const loss = Math.min(getTotalTroops(), 4);
          applyCasualties(loss);
          sfx.error();
          showToast(`Derrota em ${b.name}! Reforce seu exército.`, 'error');
          log.innerHTML = `<strong style="color:#f87171;">Derrota em ${b.name}!</strong><br>Seu ataque (${myAtk}) ficou abaixo do inimigo (${b.reqPower}). Baixas: ${loss} tropa(s). Recrute mais no Quartel ou pesquise Táticas na Academia!`;
          resultFx = { text: 'DERROTA!', color: '#ff6b6b', scale: 1.05, coins: 0 };
        }

        saveState();
        renderHUD();
        return resultFx;
      },
      true,
      { battleId }
    );
  }

  function applyCasualties(count) {
    let rem = count;
    ['infantry', 'archers', 'cavalry'].forEach((k) => {
      if (rem > 0 && state.troops[k] > 0) {
        const take = Math.min(state.troops[k], rem);
        state.troops[k] -= take;
        rem -= take;
      }
    });
  }

  function renderKingdom() {
    const mGrid = document.getElementById('missions-grid');
    mGrid.innerHTML = '';
    MISSIONS.forEach((m) => {
      const claimed = state.claimedMissions.includes(m.id);
      const current = Math.min(m.goal, m.getVal(state));
      const ready = !claimed && current >= m.goal;
      const rewardTxt = `+${m.reward.gold} Ouro` + (m.reward.speedup15 ? ` • +${m.reward.speedup15} Acel.` : '') + (m.reward.finishNow ? ` • +${m.reward.finishNow} Ordem Real` : '');

      const card = document.createElement('div');
      card.className = `feature-card${ready ? ' active-card' : ''}`;
      card.innerHTML = `
        <div class="card-row">
          <span class="card-title">${m.title}</span>
          <span class="${claimed ? 'tag-green' : 'tag-gold'}">${claimed ? 'Concluída' : `${current}/${m.goal}`}</span>
        </div>
        <p class="card-desc" style="margin-top:4px;">${m.desc}</p>
        <div class="card-row">
          <span class="card-sub" style="margin:0;">Prêmio: ${rewardTxt}</span>
          <button class="${ready ? 'primary-btn' : 'action-btn'}" style="padding:7px 12px;font-size:0.75rem;" data-mission="${m.id}" ${!ready ? 'disabled style="padding:7px 12px;font-size:0.75rem;opacity:0.45;"' : ''}>
            ${claimed ? '✓ Resgatado' : ready ? 'Resgatar' : 'Em progresso'}
          </button>
        </div>
      `;
      mGrid.appendChild(card);
    });

    mGrid.querySelectorAll('[data-mission]').forEach((btn) => {
      btn.addEventListener('click', () => claimMission(btn.dataset.mission));
    });

    const cBox = document.getElementById('clan-box');
    cBox.innerHTML = '';
    CLANS.forEach((c) => {
      const joined = state.clanId === c.id;
      const card = document.createElement('div');
      card.className = `feature-card${joined ? ' active-card' : ''}`;
      card.innerHTML = `
        <div class="card-row">
          <span class="card-title">${c.name}</span>
          ${joined ? '<span class="tag-green">Membro</span>' : ''}
        </div>
        <div class="card-sub">${c.bonus}</div>
        <button class="${joined ? 'action-btn' : 'primary-btn'}" style="width:100%;padding:8px;font-size:0.78rem;" data-clan="${c.id}">
          ${joined ? '✓ Clã Ativo' : 'Entrar neste Clã'}
        </button>
      `;
      cBox.appendChild(card);
    });

    cBox.querySelectorAll('[data-clan]').forEach((btn) => {
      btn.addEventListener('click', () => joinClan(btn.dataset.clan));
    });

    const rList = document.getElementById('ranking-list');
    rList.innerHTML = '';
    const myClan = getActiveClan() ? getActiveClan().name : 'Sem Clã';
    const entries = [
      ...RIVAL_LORDS.map((r) => ({ ...r, isMe: false })),
      { name: 'Você (Soberano)', clan: myClan, power: getKingdomPower(), isMe: true }
    ].sort((a, b) => b.power - a.power);

    entries.forEach((entry, idx) => {
      const row = document.createElement('div');
      row.className = `rank-row${entry.isMe ? ' me' : ''}`;
      row.innerHTML = `
        <div>
          <span class="rank-pos">#${idx + 1}</span>
          <strong>${entry.name}</strong>
          <div style="font-size:0.7rem;color:#9aa4b8;margin-left:28px;">${entry.clan}</div>
        </div>
        <strong style="color:#f6e2a1;">${entry.power.toLocaleString('pt-BR')}</strong>
      `;
      rList.appendChild(row);
    });
  }

  function claimMission(missionId) {
    const m = MISSIONS.find((item) => item.id === missionId);
    if (!m || state.claimedMissions.includes(m.id)) return;
    if (m.getVal(state) < m.goal) return;

    state.claimedMissions.push(m.id);
    state.resources.gold += m.reward.gold || 0;
    if (m.reward.speedup15) state.inventory.speedup15 = (state.inventory.speedup15 || 0) + m.reward.speedup15;
    if (m.reward.finishNow) state.inventory.finishNow = (state.inventory.finishNow || 0) + m.reward.finishNow;

    sfx.done();
    saveState();
    renderHUD();
    renderKingdom();
    showToast(`Missão "${m.title}" resgatada!`, 'success');
  }

  function joinClan(clanId) {
    state.clanId = clanId;
    const c = getActiveClan();
    sfx.done();
    saveState();
    renderHUD();
    renderKingdom();
    showToast(`Você entrou para: ${c.name}!`, 'success');
  }

  function renderShop() {
    const invEl = document.getElementById('shop-inventory');
    const buffSecs = Math.max(0, Math.ceil((state.attackBuffUntil - Date.now()) / 1000));
    invEl.innerHTML = `
      <span class="inv-pill">Acelerador -15s: ${state.inventory.speedup15 || 0}</span>
      <span class="inv-pill">Concluir Obra: ${state.inventory.finishNow || 0}</span>
      ${buffSecs > 0 ? `<span class="inv-pill" style="color:#86efac;">Bônus +25% ATQ: ${buffSecs}s</span>` : ''}
    `;

    const grid = document.getElementById('shop-grid');
    grid.innerHTML = '';
    SHOP_ITEMS.forEach((item) => {
      const card = document.createElement('div');
      card.className = 'feature-card';
      card.innerHTML = `
        <div class="card-row">
          <span class="card-title">${item.name}</span>
          <span class="tag-gold">${item.cost} Ouro</span>
        </div>
        <p class="card-desc" style="margin-top:4px;">${item.desc}</p>
        <button class="primary-btn" style="width:100%;padding:9px;" data-buy="${item.id}">Comprar (${item.cost} Ouro)</button>
      `;
      grid.appendChild(card);
    });

    grid.querySelectorAll('[data-buy]').forEach((btn) => {
      btn.addEventListener('click', () => buyShopItem(btn.dataset.buy));
    });
  }

  function buyShopItem(itemId) {
    const item = SHOP_ITEMS.find((i) => i.id === itemId);
    if (!item) return;
    if (state.resources.gold < item.cost) {
      sfx.error();
      showToast(`Ouro insuficiente! Você precisa de ${item.cost} Ouro.`, 'error');
      return;
    }

    state.resources.gold -= item.cost;
    if (item.type === 'inv') {
      state.inventory[item.id] = (state.inventory[item.id] || 0) + 1;
    } else if (item.id === 'chest') {
      state.resources.food += 300;
      state.resources.wood += 300;
      state.resources.stone += 250;
      state.resources.iron += 180;
    } else if (item.id === 'warBanner') {
      state.attackBuffUntil = Math.max(Date.now(), state.attackBuffUntil) + 5 * 60 * 1000;
    }

    sfx.done();
    saveState();
    renderHUD();
    renderShop();
    showToast(`${item.name} adquirido!`, 'success');
  }

  function renderCastles() {
    const grid = document.getElementById('castles-grid');
    if (!grid) return;
    grid.innerHTML = '';

    CASTLES.forEach((c) => {
      const unlocked = state.unlockedCastles.includes(c.id);
      const equipped = state.equippedCastle === c.id;
      const card = document.createElement('div');
      card.className = `castle-card${equipped ? ' equipped' : ''}`;
      card.innerHTML = `
        <div class="castle-thumb" style="background-image: url('${c.img}?v=48');"></div>
        <div>
          <div class="card-row">
            <strong class="card-title">${c.name}</strong>
            ${equipped ? '<span class="tag-green">Ativo</span>' : ''}
          </div>
          <div class="card-sub">${c.bonus}</div>
          <p class="card-desc">${c.desc}</p>
          <button class="${equipped ? 'action-btn' : 'primary-btn'}" style="width:100%;padding:8px 10px;font-size:0.78rem;" data-castle-btn="${c.id}">
            ${equipped ? '✓ Castelo Equipado' : unlocked ? 'Equipar Castelo' : `Desbloquear (${c.cost} Ouro)`}
          </button>
        </div>
      `;
      grid.appendChild(card);
    });

    grid.querySelectorAll('[data-castle-btn]').forEach((btn) => {
      btn.addEventListener('click', () => handleCastleAction(btn.dataset.castleBtn));
    });
  }

  function handleCastleAction(castleId) {
    const c = CASTLES.find((item) => item.id === castleId);
    if (!c) return;
    if (state.unlockedCastles.includes(c.id)) {
      state.equippedCastle = c.id;
      sfx.done();
    } else if (state.resources.gold >= c.cost) {
      state.resources.gold -= c.cost;
      state.unlockedCastles.push(c.id);
      state.equippedCastle = c.id;
      sfx.done();
      showToast(`${c.name} desbloqueado!`, 'success');
    } else {
      sfx.error();
      showToast(`Você precisa de ${c.cost} de Ouro para desbloquear ${c.name}.`, 'error');
      return;
    }
    saveState();
    renderHUD();
    renderCastles();
    window.dispatchEvent(new CustomEvent('tds-castle-skin-changed', { detail: { skinId: state.equippedCastle } }));
  }

  function dispatchHeroMarch(containerSelector, fromPos, toPos, actionLabel, onArrive, isAttack = false, extraOpts = {}) {
    const container = document.querySelector(containerSelector);
    if (!container) {
      if (onArrive) onArrive();
      return;
    }

    const hero = getActiveHero();
    const troopCount = getTotalTroops();
    const marchLabel = isAttack ? `${actionLabel} • ${troopCount} tropas` : actionLabel;
    const goMs = 1750;
    const actMs = 1150;
    const retMs = 1650;
    const totalDuration = goMs + actMs + retMs;
    const fxKey = fxKeyFromSelector(containerSelector);
    const fx = mapFx[fxKey];

    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('class', 'march-svg');
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.setAttribute('preserveAspectRatio', 'none');

    const line = document.createElementNS(svgNS, 'line');
    line.setAttribute('class', `march-line${isAttack ? ' attack' : ''}`);
    line.setAttribute('x1', fromPos.x);
    line.setAttribute('y1', fromPos.y);
    line.setAttribute('x2', toPos.x);
    line.setAttribute('y2', toPos.y);
    svg.appendChild(line);
    container.appendChild(svg);

    let hud = container.querySelector('.march-hud');
    if (!hud) {
      hud = document.createElement('div');
      hud.className = 'march-hud';
      container.appendChild(hud);
    }

    const card = document.createElement('div');
    card.className = `march-card${isAttack ? ' attack' : ''}`;
    card.innerHTML = `
      ${renderHeroPortrait(hero, 'sm')}
      <div class="march-card-info">
        <span class="march-card-title">${hero.short} • ${marchLabel}</span>
        <span class="march-card-timer">00:05</span>
        <div class="march-mini-track"><div class="march-mini-fill"></div></div>
      </div>
    `;
    hud.appendChild(card);

    const timerEl = card.querySelector('.march-card-timer');
    const titleEl = card.querySelector('.march-card-title');
    const miniFill = card.querySelector('.march-mini-fill');
    const startedAt = Date.now();
    const hudTick = setInterval(() => {
      const elapsed = Date.now() - startedAt;
      const rem = Math.max(0, Math.ceil((totalDuration - elapsed) / 1000));
      const pct = Math.min(100, Math.round((elapsed / totalDuration) * 100));
      if (timerEl) timerEl.textContent = `00:0${rem}`;
      if (miniFill) miniFill.style.width = `${pct}%`;
    }, 150);

    activeMarches.push({
      id: marchSeq++,
      fxKey,
      fx,
      containerSelector,
      heroId: hero.id,
      heroShort: hero.short,
      marchLabel,
      fromPos: { ...fromPos },
      toPos: { ...toPos },
      x: fromPos.x,
      y: fromPos.y,
      dir: toPos.x >= fromPos.x ? 1 : -1,
      phase: 'go',
      phaseTime: 0,
      goMs, actMs, retMs,
      animState: 'walk',
      frame: 0,
      animTime: 0,
      strikeCount: 0,
      nextStrikeAt: 0.25,
      arrived: false,
      isAttack,
      isBoss: !!extraOpts.isBoss,
      isScout: !!extraOpts.isScout,
      battleId: extraOpts.battleId || null,
      onArrive,
      svgEl: svg,
      lineEl: line,
      cardEl: card,
      titleEl,
      bannerEl: null,
      hudTick
    });
  }

  function collectResource(type) {
    const mapToBuilding = { food: 'fazenda', wood: 'serraria', stone: 'pedreira', iron: 'mina' };
    const bId = mapToBuilding[type];
    const lv = state.levels[bId] || 1;
    const amount = Math.round((25 + lv * 15) * getProductionMult());

    sfx.click();
    dispatchHeroMarch(
      '#citadel-map',
      BUILDINGS.fortaleza.pos,
      BUILDINGS[bId].pos,
      'Colhendo',
      () => {
        state.resources[type] += amount;
        state.stats.collects = (state.stats.collects || 0) + 1;
        sfx.collect();
        saveState();
        renderHUD();
        spawnFloatText(`+${amount}`, BUILDINGS[bId].pos.x, BUILDINGS[bId].pos.y, '#a3e635');
        return { text: `+${amount}`, color: '#a3e635', scale: 1.0, coins: 3 };
      },
      false
    );
  }

  function sendScout() {
    const now = Date.now();
    const log = document.getElementById('scout-log');
    if (now < state.scoutCooldown) {
      log.textContent = `Batedor retornando... aguarde ${Math.ceil((state.scoutCooldown - now) / 1000)}s.`;
      sfx.error();
      return;
    }
    state.scoutCooldown = now + 10000;
    log.textContent = 'Partindo: Reconhecimento na Ponte Sul...';
    sfx.click();

    dispatchHeroMarch(
      '.world-frame',
      { x: 35, y: 76 },
      { x: 59, y: 63 },
      'Reconhecimento',
      () => {
        const goldFound = 18 + Math.floor(Math.random() * 20);
        state.resources.gold += goldFound;
        sfx.collect();
        saveState();
        renderHUD();
        log.textContent = `Inteligência ativa: Patrulha concluída! +${goldFound} Ouro saqueado.`;
        return { text: `+${goldFound} Ouro`, color: '#ffd43b', scale: 1.05, coins: 4 };
      },
      false,
      { isScout: true }
    );
  }

  setInterval(() => {
    const mult = getProductionMult();
    const terrBonus = getTerritoryBonusPerMin();

    state.resources.food += (((state.levels.fazenda * 18) * mult) + (terrBonus.food || 0)) / 60;
    state.resources.wood += (((state.levels.serraria * 18) * mult) + (terrBonus.wood || 0)) / 60;
    state.resources.stone += (((state.levels.pedreira * 16) * mult) + (terrBonus.stone || 0)) / 60;
    state.resources.iron += (((state.levels.mina * 14) * mult) + (terrBonus.iron || 0)) / 60;
    state.resources.gold += (((state.levels.moeda * 6) * mult) + (terrBonus.gold || 0)) / 60;

    // A drenagem silenciosa automática de guarnição/domínio a cada 45s foi desativada
    // para impedir perda passiva de Poder (-18 por guarda / -260 por território) enquanto ocioso.

    checkBuildCompletion();
    saveState();
    renderHUD();
    if (document.getElementById('tab-shop').classList.contains('active')) {
      renderShop();
      if (window.TDS_SPEEDUPS && typeof window.TDS_SPEEDUPS.syncShopGold === 'function') window.TDS_SPEEDUPS.syncShopGold();
      if (window.TDS_LOJA_EXTRA && typeof window.TDS_LOJA_EXTRA.syncGold === 'function') window.TDS_LOJA_EXTRA.syncGold();
    }
    if (document.getElementById('tab-world').classList.contains('active')) {
      renderBoss();
      renderTerritories();
    }
  }, 1000);

  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.click();
      document.querySelectorAll('.nav-btn').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
      if (btn.dataset.tab === 'world') { renderWorld(); portraitAccum = 1; }
      if (btn.dataset.tab === 'kingdom') renderKingdom();
      if (btn.dataset.tab === 'shop') renderShop();
    });
  });

  document.querySelectorAll('.map-pin').forEach((pin) => {
    pin.addEventListener('click', () => openBuildingSheet(pin.dataset.building));
  });

  document.querySelectorAll('[data-collect]').forEach((btn) => {
    btn.addEventListener('click', () => collectResource(btn.dataset.collect));
  });

  document.getElementById('sheet-close').addEventListener('click', closeBuildingSheet);
  document.getElementById('sheet-backdrop').addEventListener('click', (e) => {
    if (e.target.id === 'sheet-backdrop') closeBuildingSheet();
  });
  document.getElementById('sheet-upgrade').addEventListener('click', startUpgrade);
  document.getElementById('btn-scout').addEventListener('click', sendScout);
  document.getElementById('btn-use-speedup15').addEventListener('click', () => useSpeedup('speedup15'));
  document.getElementById('btn-use-finish').addEventListener('click', () => useSpeedup('finishNow'));
  const openSpBtn = document.getElementById('btn-open-speedups');
  if (openSpBtn) {
    openSpBtn.addEventListener('click', () => {
      if (window.TDS_SPEEDUPS && typeof window.TDS_SPEEDUPS.open === 'function') {
        window.TDS_SPEEDUPS.open({ type: 'build' });
      }
    });
  }

  document.getElementById('btn-sound').addEventListener('click', () => {
    state.soundOn = !state.soundOn;
    saveState();
    renderHUD();
    if (state.soundOn) sfx.click();
  });

  window.TDS_GAME = {
    getGold: () => Math.max(0, Math.floor((state.resources && state.resources.gold) || 0)),
    spendGold: (amt) => {
      const n = Math.max(0, Math.floor(Number(amt) || 0));
      if (n <= 0) return true;
      if ((state.resources.gold || 0) < n) return false;
      state.resources.gold -= n;
      saveState();
      renderHUD();
      renderShop();
      if (window.TDS_SPEEDUPS && typeof window.TDS_SPEEDUPS.syncShopGold === 'function') window.TDS_SPEEDUPS.syncShopGold();
      if (window.TDS_LOJA_EXTRA && typeof window.TDS_LOJA_EXTRA.syncGold === 'function') window.TDS_LOJA_EXTRA.syncGold();
      return true;
    },
    addGold: (amt) => {
      const n = Math.max(0, Math.floor(Number(amt) || 0));
      if (n <= 0) return true;
      state.resources.gold = (state.resources.gold || 0) + n;
      saveState();
      renderHUD();
      renderShop();
      if (window.TDS_SPEEDUPS && typeof window.TDS_SPEEDUPS.syncShopGold === 'function') window.TDS_SPEEDUPS.syncShopGold();
      if (window.TDS_LOJA_EXTRA && typeof window.TDS_LOJA_EXTRA.syncGold === 'function') window.TDS_LOJA_EXTRA.syncGold();
      return true;
    },
    getBuildTask: () => {
      if (!state.buildQueue || !BUILDINGS[state.buildQueue.id]) return null;
      const bq = state.buildQueue;
      const targetLv = (state.levels[bq.id] || 1) + 1;
      const startedAt = bq.startedAt || (Date.now() - 1000);
      return {
        id: bq.id,
        name: `${BUILDINGS[bq.id].name} (Nv.${targetLv})`,
        startedAt,
        endsAt: bq.endsAt,
        durationMs: Math.max(1000, bq.endsAt - startedAt)
      };
    },
    applyBuildSpeedup: (ms) => {
      if (!state.buildQueue) return false;
      const dec = Math.max(0, Math.round(Number(ms) || 0));
      state.buildQueue.endsAt -= dec;
      sfx.done();
      checkBuildCompletion();
      saveState();
      renderHUD();
      renderShop();
      if (selectedBuilding) renderSheet();
      return true;
    },
    completeBuildNow: () => {
      if (!state.buildQueue) return false;
      state.buildQueue.endsAt = Date.now();
      sfx.done();
      checkBuildCompletion();
      saveState();
      renderHUD();
      renderShop();
      if (selectedBuilding) renderSheet();
      return true;
    },
    getKingdomPower: () => getKingdomPower(),
    getKingdomPowerBreakdown: () => getKingdomPowerBreakdown(),
    getArmyAttackPower: () => getArmyAttackPower(),
    getFortressLevel: () => Math.max(1, Math.floor((state.levels && state.levels.fortaleza) || 1)),
    syncFromSave: () => {
      state = loadState();
      renderHUD();
      renderShop();
      if (selectedBuilding) renderSheet();
      if (window.TDS_SPEEDUPS && typeof window.TDS_SPEEDUPS.syncShopGold === 'function') window.TDS_SPEEDUPS.syncShopGold();
      if (window.TDS_LOJA_EXTRA && typeof window.TDS_LOJA_EXTRA.syncGold === 'function') window.TDS_LOJA_EXTRA.syncGold();
      return true;
    },
    refreshUI: () => {
      renderHUD();
      renderShop();
      if (window.TDS_SPEEDUPS && typeof window.TDS_SPEEDUPS.syncShopGold === 'function') window.TDS_SPEEDUPS.syncShopGold();
      if (window.TDS_LOJA_EXTRA && typeof window.TDS_LOJA_EXTRA.syncGold === 'function') window.TDS_LOJA_EXTRA.syncGold();
    }
  };

  renderHUD();
  renderCastles();
  renderWorld();
  renderKingdom();
  renderShop();
})();
