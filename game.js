(() => {
  const SAVE_KEY = 'trono_de_sangue_v2';

  const BUILDINGS = {
    fortaleza: {
      name: 'Fortaleza Real',
      desc: 'O coração do seu império. Define o nível máximo dos outros edifícios e amplia a capacidade de marcha.',
      pos: { x: 50, y: 27 },
      baseCost: { food: 120, wood: 140, stone: 130, iron: 60 },
      baseTime: 8,
      stat: (lv) => `Limite de construções: Nv.${lv} • +${lv * 20} cap. marcha`
    },
    fazenda: {
      name: 'Fazenda Real',
      desc: 'Cultiva grãos para sustentar o reino e acelerar o recrutamento de tropas.',
      pos: { x: 16, y: 34 },
      baseCost: { food: 40, wood: 70, stone: 50, iron: 15 },
      baseTime: 5,
      stat: (lv) => `Produção: +${lv * 18} Comida/min`
    },
    serraria: {
      name: 'Serraria',
      desc: 'Corta e prepara madeira nobre para expansões e cercos.',
      pos: { x: 14, y: 67 },
      baseCost: { food: 55, wood: 45, stone: 55, iron: 20 },
      baseTime: 5,
      stat: (lv) => `Produção: +${lv * 18} Madeira/min`
    },
    pedreira: {
      name: 'Pedreira',
      desc: 'Extrai blocos maciços de granito para fortalezas e muralhas.',
      pos: { x: 83, y: 30 },
      baseCost: { food: 60, wood: 80, stone: 40, iron: 25 },
      baseTime: 6,
      stat: (lv) => `Produção: +${lv * 16} Pedra/min`
    },
    mina: {
      name: 'Mina de Ferro',
      desc: 'Funde minério bruto para espadas, pontas de flecha e armaduras pesadas.',
      pos: { x: 87, y: 65 },
      baseCost: { food: 70, wood: 90, stone: 75, iron: 20 },
      baseTime: 6,
      stat: (lv) => `Produção: +${lv * 14} Ferro/min`
    },
    moeda: {
      name: 'Casa da Moeda',
      desc: 'Cunha moedas reais e recolhe impostos das caravanas do vale.',
      pos: { x: 68, y: 63 },
      baseCost: { food: 80, wood: 85, stone: 80, iron: 45 },
      baseTime: 7,
      stat: (lv) => `Tributos: +${lv * 6} Ouro/min`
    },
    quartel: {
      name: 'Quartel',
      desc: 'Treina infantaria, arqueiros e cavalaria para defender a Cidadela e vencer batalhas no Mundo.',
      pos: { x: 30, y: 56 },
      baseCost: { food: 90, wood: 80, stone: 70, iron: 50 },
      baseTime: 7,
      stat: (lv) => `Força do Exército: +${lv * 120} Poder`
    },
    academia: {
      name: 'Academia',
      desc: 'Pesquisa táticas de guerra, engenharia e eficiência de coleta.',
      pos: { x: 73, y: 49 },
      baseCost: { food: 75, wood: 95, stone: 90, iron: 55 },
      baseTime: 7,
      stat: (lv) => `Eficiência Global: +${lv * 4}%`
    },
    forja: {
      name: 'Forja Real',
      desc: 'Tempera aço de alta qualidade para equipamentos de heróis e tropas.',
      pos: { x: 32, y: 66 },
      baseCost: { food: 65, wood: 85, stone: 75, iron: 65 },
      baseTime: 6,
      stat: (lv) => `Ataque das Tropas: +${lv * 5}%`
    },
    muralha: {
      name: 'Muralha & Ponte Sul',
      desc: 'Protege o vale contra invasões e controla a travessia sobre o rio.',
      pos: { x: 48, y: 88 },
      baseCost: { food: 60, wood: 90, stone: 120, iron: 55 },
      baseTime: 7,
      stat: (lv) => `Defesa da Cidadela: +${lv * 150}`
    }
  };

  const TROOPS = [
    { id: 'infantry', name: 'Infantaria Real', power: 14, reqBarracks: 1, cost: { food: 25, wood: 10, iron: 10 }, batch: 5 },
    { id: 'archers', name: 'Arqueiros de Elite', power: 22, reqBarracks: 1, cost: { food: 25, wood: 30, iron: 15 }, batch: 5 },
    { id: 'cavalry', name: 'Cavalaria Pesada', power: 36, reqBarracks: 2, cost: { food: 45, wood: 25, iron: 35 }, batch: 5 }
  ];

  const HEROES = [
    { id: 'aldric', name: 'Sir Aldric, o Baluarte', bonus: '+15% Ataque em Batalha', atkMult: 1.15, lootMult: 1.0, cost: 0 },
    { id: 'lyra', name: 'Lady Lyra, Caçadora', bonus: '+10% Ataque • +35% Saque', atkMult: 1.1, lootMult: 1.35, cost: 90 },
    { id: 'kaelen', name: 'Lorde Kaelen, Sangue Frio', bonus: '+35% Ataque • +20% Saque', atkMult: 1.35, lootMult: 1.2, cost: 180 }
  ];

  const BATTLES = [
    {
      id: 'bandits',
      name: 'Acampamento Bandido',
      desc: 'Saqueadores acampados na estrada sul. Ótimo para testar sua guarda.',
      reqPower: 220,
      reward: { food: 140, wood: 120, stone: 90, iron: 70, gold: 28 }
    },
    {
      id: 'outpost',
      name: 'Posto Avançado Rebelde',
      desc: 'Guarnição armada controlando a ponte do vale.',
      reqPower: 520,
      reward: { food: 260, wood: 240, stone: 200, iron: 160, gold: 55 }
    },
    {
      id: 'bloodfort',
      name: 'Forte de Sangue (Chefe)',
      desc: 'Fortaleza inimiga com tesouro real guardado por cavaleiros negros.',
      reqPower: 1100,
      reward: { food: 500, wood: 480, stone: 420, iron: 340, gold: 120 }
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

  const DEFAULT_STATE = {
    resources: { food: 450, wood: 420, stone: 360, iron: 210, gold: 150 },
    levels: {
      fortaleza: 1, fazenda: 1, serraria: 1, pedreira: 1, mina: 1,
      moeda: 1, quartel: 1, academia: 1, forja: 1, muralha: 1
    },
    troops: { infantry: 10, archers: 5, cavalry: 0 },
    unlockedHeroes: ['aldric'],
    activeHero: 'aldric',
    inventory: { speedup15: 2, finishNow: 0 },
    attackBuffUntil: 0,
    unlockedCastles: ['fortaleza-real'],
    equippedCastle: 'fortaleza-real',
    buildQueue: null,
    soundOn: true,
    scoutCooldown: 0
  };

  let state = loadState();
  let selectedBuilding = null;
  let audioCtx = null;

  function loadState() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return structuredClone(DEFAULT_STATE);
      const parsed = JSON.parse(raw);
      return {
        ...structuredClone(DEFAULT_STATE),
        ...parsed,
        resources: { ...DEFAULT_STATE.resources, ...(parsed.resources || {}) },
        levels: { ...DEFAULT_STATE.levels, ...(parsed.levels || {}) },
        troops: { ...DEFAULT_STATE.troops, ...(parsed.troops || {}) },
        inventory: { ...DEFAULT_STATE.inventory, ...(parsed.inventory || {}) }
      };
    } catch {
      return structuredClone(DEFAULT_STATE);
    }
  }

  function saveState() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch {}
  }

  // --- Áudio ---
  function playTone(freq, duration = 0.08, type = 'triangle', gainVal = 0.06) {
    if (!state.soundOn) return;
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!audioCtx) audioCtx = new AudioContextClass();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      gain.gain.setValueAtTime(gainVal, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch {}
  }

  const sfx = {
    click: () => playTone(520, 0.05, 'triangle', 0.04),
    collect: () => { playTone(660, 0.07, 'sine', 0.05); setTimeout(() => playTone(880, 0.09, 'sine', 0.05), 60); },
    build: () => { playTone(220, 0.09, 'square', 0.04); setTimeout(() => playTone(330, 0.12, 'triangle', 0.05), 80); },
    done: () => { playTone(523, 0.09, 'triangle', 0.06); setTimeout(() => playTone(659, 0.09, 'triangle', 0.06), 90); setTimeout(() => playTone(784, 0.16, 'triangle', 0.06), 180); },
    error: () => playTone(160, 0.14, 'sawtooth', 0.04)
  };

  // --- Cálculos ---
  function getEquippedCastle() {
    return CASTLES.find((c) => c.id === state.equippedCastle) || CASTLES[0];
  }

  function getActiveHero() {
    return HEROES.find((h) => h.id === state.activeHero) || HEROES[0];
  }

  function getTotalTroops() {
    return (state.troops.infantry || 0) + (state.troops.archers || 0) + (state.troops.cavalry || 0);
  }

  function getMarchCap() {
    return state.levels.fortaleza * 20;
  }

  function getArmyAttackPower() {
    const base =
      (state.troops.infantry || 0) * 14 +
      (state.troops.archers || 0) * 22 +
      (state.troops.cavalry || 0) * 36;
    const forgeMult = 1 + state.levels.forja * 0.05;
    const heroMult = getActiveHero().atkMult;
    const buffMult = Date.now() < state.attackBuffUntil ? 1.25 : 1;
    return Math.round(base * forgeMult * heroMult * buffMult);
  }

  function getUpgradeCost(id) {
    const lv = state.levels[id];
    const mult = Math.pow(1.45, lv - 1);
    const base = BUILDINGS[id].baseCost;
    return {
      food: Math.round(base.food * mult),
      wood: Math.round(base.wood * mult),
      stone: Math.round(base.stone * mult),
      iron: Math.round(base.iron * mult)
    };
  }

  function getUpgradeTime(id) {
    return Math.round(BUILDINGS[id].baseTime * Math.pow(1.3, state.levels[id] - 1));
  }

  function canAfford(cost) {
    return (
      state.resources.food >= (cost.food || 0) &&
      state.resources.wood >= (cost.wood || 0) &&
      state.resources.stone >= (cost.stone || 0) &&
      state.resources.iron >= (cost.iron || 0)
    );
  }

  function spawnFloatText(text, xPct, yPct, color = '#86efac') {
    const layer = document.getElementById('floating-layer');
    if (!layer) return;
    const el = document.createElement('span');
    el.className = 'float-text';
    el.textContent = text;
    el.style.left = `${xPct}%`;
    el.style.top = `${yPct}%`;
    el.style.color = color;
    layer.appendChild(el);
    setTimeout(() => el.remove(), 1000);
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
    el.textContent = message;
    el.className = `game-toast ${type}`;
    requestAnimationFrame(() => el.classList.add('show'));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
  }

  // --- HUD ---
  function renderHUD() {
    document.getElementById('res-food').textContent = Math.floor(state.resources.food);
    document.getElementById('res-wood').textContent = Math.floor(state.resources.wood);
    document.getElementById('res-stone').textContent = Math.floor(state.resources.stone);
    document.getElementById('res-iron').textContent = Math.floor(state.resources.iron);
    document.getElementById('res-gold').textContent = Math.floor(state.resources.gold);

    const castle = getEquippedCastle();
    document.getElementById('hud-castle-lv').textContent = `Nv. ${state.levels.fortaleza}`;
    document.getElementById('hud-castle-name').textContent = castle.name;

    const queueEl = document.getElementById('hud-queue');
    if (state.buildQueue) {
      const secs = Math.max(0, Math.ceil((state.buildQueue.endsAt - Date.now()) / 1000));
      const bName = BUILDINGS[state.buildQueue.id].name.split(' ')[0];
      queueEl.textContent = `Obra: ${bName} (${secs}s)`;
    } else {
      queueEl.textContent = 'Obras: 0/1';
    }

    document.querySelectorAll('.map-pin').forEach((pin) => {
      const id = pin.dataset.building;
      const lvSpan = pin.querySelector('.pin-lv');
      if (lvSpan && state.levels[id]) lvSpan.textContent = state.levels[id];
    });

    document.getElementById('btn-sound').style.opacity = state.soundOn ? '1' : '0.45';

    // Poder e Exército
    const totalLevels = Object.values(state.levels).reduce((acc, lv) => acc + lv, 0);
    const armyAtk = getArmyAttackPower();
    const power = Math.round(totalLevels * 120 + state.levels.quartel * 150 + state.levels.muralha * 130 + armyAtk);
    document.getElementById('hud-power').textContent = power.toLocaleString('pt-BR');
    document.getElementById('hud-march').textContent = `${getTotalTroops()} / ${getMarchCap()}`;

    const worldAtk = document.getElementById('world-atk');
    const worldTroops = document.getElementById('world-troops');
    if (worldAtk) worldAtk.textContent = armyAtk.toLocaleString('pt-BR') + (Date.now() < state.attackBuffUntil ? ' (+25%)' : '');
    if (worldTroops) worldTroops.textContent = `${getTotalTroops()} tropas`;

    // Barra de Progresso + Aceleradores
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
      progTime.textContent = `${secs}s`;
      progFill.style.width = `${pct}%`;
      speedupBar.hidden = false;
    } else {
      progTitle.textContent = 'Fila de Construção Livre';
      progTime.textContent = 'Pronto';
      progFill.style.width = '0%';
      speedupBar.hidden = true;
    }
  }

  // --- Aceleradores ---
  function useSpeedup(type) {
    if (!state.buildQueue) return;
    if ((state.inventory[type] || 0) <= 0) {
      sfx.error();
      showToast('Você não tem esse acelerador. Compre na aba Loja!', 'error');
      return;
    }
    state.inventory[type] -= 1;
    if (type === 'speedup15') {
      state.buildQueue.endsAt -= 15000;
    } else {
      state.buildQueue.endsAt = Date.now();
    }
    sfx.done();
    checkBuildCompletion();
    saveState();
    renderHUD();
    renderShop();
  }

  function checkBuildCompletion() {
    if (state.buildQueue && Date.now() >= state.buildQueue.endsAt) {
      const doneId = state.buildQueue.id;
      state.levels[doneId] = Math.min(15, state.levels[doneId] + 1);
      state.buildQueue = null;
      sfx.done();
      spawnFloatText(`Nv.${state.levels[doneId]}!`, BUILDINGS[doneId].pos.x, BUILDINGS[doneId].pos.y, '#fde047');
      if (selectedBuilding === doneId) renderSheet();
    }
  }

  // --- Gaveta Inferior (Edifícios + Quartel) ---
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
    const isMax = lv >= 15;
    const blockedByCastle = id !== 'fortaleza' && lv >= state.levels.fortaleza;

    document.getElementById('sheet-title').textContent = def.name;
    document.getElementById('sheet-level').textContent = `Nv. ${lv} / 15`;
    document.getElementById('sheet-desc').textContent = def.desc;

    document.getElementById('sheet-stats').innerHTML = `
      <div><strong>Atual (Nv.${lv}):</strong> ${def.stat(lv)}</div>
      ${!isMax ? `<div style="color:#86efac;margin-top:4px;"><strong>Próximo (Nv.${lv + 1}):</strong> ${def.stat(lv + 1)}</div>` : ''}
    `;

    document.getElementById('sheet-costs').innerHTML = isMax
      ? '<strong>Nível máximo atingido!</strong>'
      : `<div style="margin-bottom:4px;"><strong>Custo Nv.${lv + 1}</strong> • Tempo: ${time}s</div>
         <div>Comida: ${cost.food} • Madeira: ${cost.wood} • Pedra: ${cost.stone} • Ferro: ${cost.iron}</div>`;

    const btn = document.getElementById('sheet-upgrade');
    if (isMax) { btn.textContent = 'Nível Máximo'; btn.disabled = true; }
    else if (state.buildQueue) { btn.textContent = 'Fila de Construção Ocupada'; btn.disabled = true; }
    else if (blockedByCastle) { btn.textContent = `Requer Fortaleza Nv.${lv + 1}`; btn.disabled = true; }
    else if (!canAfford(cost)) { btn.textContent = 'Recursos Insuficientes'; btn.disabled = true; }
    else { btn.textContent = `Melhorar para Nv.${lv + 1}`; btn.disabled = false; }
    btn.style.opacity = btn.disabled ? '0.5' : '1';

    // Painel de Recrutamento (Quartel)
    const barracksPanel = document.getElementById('barracks-panel');
    if (id === 'quartel') {
      barracksPanel.hidden = false;
      renderTroopList();
    } else {
      barracksPanel.hidden = true;
    }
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
    if (lv >= 15 || !canAfford(cost)) { sfx.error(); return; }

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

  // --- Heróis & Batalhas ---
  function renderWorld() {
    const hGrid = document.getElementById('heroes-grid');
    hGrid.innerHTML = '';
    HEROES.forEach((h) => {
      const unlocked = state.unlockedHeroes.includes(h.id);
      const active = state.activeHero === h.id;
      const card = document.createElement('div');
      card.className = `feature-card${active ? ' active-card' : ''}`;
      card.innerHTML = `
        <div class="card-row">
          <span class="card-title">${h.name}</span>
          ${active ? '<span class="tag-green">Em Comando</span>' : ''}
        </div>
        <div class="card-sub">${h.bonus}</div>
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
    } else if (state.resources.gold >= h.cost) {
      state.resources.gold -= h.cost;
      state.unlockedHeroes.push(h.id);
      state.activeHero = h.id;
      sfx.done();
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

    const myAtk = getArmyAttackPower();
    const hero = getActiveHero();
    log.hidden = false;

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

      // Baixas leves proporcionais
      const loss = Math.max(1, Math.min(3, Math.floor(b.reqPower / Math.max(1, myAtk) * 2)));
      applyCasualties(loss);
      sfx.done();
      log.innerHTML = `<strong style="color:#86efac;">Vitória em ${b.name}!</strong><br>Comandante: ${hero.name} (ATQ ${myAtk}).<br>Saque: +${g} Ouro, +${f} Comida, +${w} Madeira, +${s} Pedra, +${i} Ferro. Baixas: ${loss} tropa(s).`;
    } else {
      const loss = Math.min(getTotalTroops(), 4);
      applyCasualties(loss);
      sfx.error();
      log.innerHTML = `<strong style="color:#f87171;">Derrota em ${b.name}!</strong><br>Seu ataque (${myAtk}) ficou abaixo do inimigo (${b.reqPower}). Baixas: ${loss} tropa(s). Recrute mais no Quartel ou melhore a Forja!`;
    }

    saveState();
    renderHUD();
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

  // --- Loja ---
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
  }

  // --- Castelos ---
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
        <div class="castle-thumb" style="background-image: url('${c.img}');"></div>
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
    } else {
      sfx.error();
      showToast(`Você precisa de ${c.cost} de Ouro para desbloquear ${c.name}.`, 'error');
      return;
    }
    saveState();
    renderHUD();
    renderCastles();
  }

  // --- Coleta & Reconhecimento ---
  function collectResource(type) {
    const mapToBuilding = { food: 'fazenda', wood: 'serraria', stone: 'pedreira', iron: 'mina' };
    const bId = mapToBuilding[type];
    const lv = state.levels[bId] || 1;
    const amount = Math.round((25 + lv * 15) * getEquippedCastle().prodMult);
    state.resources[type] += amount;
    sfx.collect();
    saveState();
    renderHUD();
    spawnFloatText(`+${amount}`, BUILDINGS[bId].pos.x, BUILDINGS[bId].pos.y);
  }

  function sendScout() {
    const now = Date.now();
    const log = document.getElementById('scout-log');
    if (now < state.scoutCooldown) {
      log.textContent = `Batedor retornando... aguarde ${Math.ceil((state.scoutCooldown - now) / 1000)}s.`;
      sfx.error();
      return;
    }
    const goldFound = 18 + Math.floor(Math.random() * 20);
    state.resources.gold += goldFound;
    state.scoutCooldown = now + 10000;
    sfx.collect();
    saveState();
    renderHUD();
    log.textContent = `Inteligência ativa: Patrulha na Ponte Sul concluída! +${goldFound} Ouro saqueado.`;
  }

  // --- Loop de 1 segundo ---
  setInterval(() => {
    const mult = getEquippedCastle().prodMult;
    state.resources.food += ((state.levels.fazenda * 18) / 60) * mult;
    state.resources.wood += ((state.levels.serraria * 18) / 60) * mult;
    state.resources.stone += ((state.levels.pedreira * 16) / 60) * mult;
    state.resources.iron += ((state.levels.mina * 14) / 60) * mult;
    state.resources.gold += ((state.levels.moeda * 6) / 60) * mult;

    checkBuildCompletion();
    saveState();
    renderHUD();
    if (document.getElementById('tab-shop').classList.contains('active')) renderShop();
  }, 1000);

  // --- Eventos ---
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.click();
      document.querySelectorAll('.nav-btn').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
      if (btn.dataset.tab === 'world') renderWorld();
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

  document.getElementById('btn-sound').addEventListener('click', () => {
    state.soundOn = !state.soundOn;
    saveState();
    renderHUD();
    if (state.soundOn) sfx.click();
  });

  // Inicialização
  renderHUD();
  renderCastles();
  renderWorld();
  renderShop();
})();
