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

  const CASTLES = [
    {
      id: 'fortaleza-real',
      name: 'Fortaleza Real',
      bonus: '+5% Produção global',
      desc: 'Arquitetura medieval clássica em pedra clara, gramado verde e telhados reais.',
      cost: 0,
      prodMult: 1.05,
      bgPos: '10% 18%'
    },
    {
      id: 'bastilha-glacial',
      name: 'Bastilha Glacial',
      bonus: '+12% DEF • +6% Cura',
      desc: 'Torres nórdicas de basalto azulado, pinheiros nevados e fosso congelado.',
      cost: 110,
      prodMult: 1.08,
      bgPos: '90% 18%'
    },
    {
      id: 'santuario-elfico',
      name: 'Santuário Élfico',
      bonus: '+18% Produção • +12% Coleta',
      desc: 'Pináculos esbeltos de mármore branco, vale esmeralda e águas cristalinas.',
      cost: 140,
      prodMult: 1.18,
      bgPos: '10% 53%'
    },
    {
      id: 'cidadela-solar',
      name: 'Cidadela Solar',
      bonus: '+20% Ouro • +15% Marcha',
      desc: 'Cúpulas de ouro solar, palmeiras reais e oásis turquesa.',
      cost: 180,
      prodMult: 1.15,
      bgPos: '90% 53%'
    },
    {
      id: 'bastiao-obsidiana',
      name: 'Bastião Obsidiana',
      bonus: '+18% ATQ • +25% Dano Boss',
      desc: 'Torres vulcânicas negras cercadas por um fosso de lava incandescente.',
      cost: 220,
      prodMult: 1.12,
      bgPos: '10% 88%'
    },
    {
      id: 'palacio-celestial',
      name: 'Palácio Celestial',
      bonus: '+15% Geral • +20% Obras',
      desc: 'Santuário estelar dos antigos soberanos em alabastro, safira e ouro.',
      cost: 300,
      prodMult: 1.25,
      bgPos: '90% 88%'
    }
  ];

  const DEFAULT_STATE = {
    resources: { food: 450, wood: 420, stone: 360, iron: 210, gold: 150 },
    levels: {
      fortaleza: 1, fazenda: 1, serraria: 1, pedreira: 1, mina: 1,
      moeda: 1, quartel: 1, academia: 1, forja: 1, muralha: 1
    },
    unlockedCastles: ['fortaleza-real'],
    equippedCastle: 'fortaleza-real',
    buildQueue: null, // { id, endsAt }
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
        levels: { ...DEFAULT_STATE.levels, ...(parsed.levels || {}) }
      };
    } catch {
      return structuredClone(DEFAULT_STATE);
    }
  }

  function saveState() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch {}
  }

  // --- Áudio sintético leve (Web Audio API) ---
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
    const lv = state.levels[id];
    return Math.round(BUILDINGS[id].baseTime * Math.pow(1.3, lv - 1));
  }

  function canAfford(cost) {
    return (
      state.resources.food >= cost.food &&
      state.resources.wood >= cost.wood &&
      state.resources.stone >= cost.stone &&
      state.resources.iron >= cost.iron
    );
  }

  // --- Efeitos Visuais ---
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

  // --- Renderização da HUD ---
  function renderHUD() {
    document.getElementById('res-food').textContent = Math.floor(state.resources.food);
    document.getElementById('res-wood').textContent = Math.floor(state.resources.wood);
    document.getElementById('res-stone').textContent = Math.floor(state.resources.stone);
    document.getElementById('res-iron').textContent = Math.floor(state.resources.iron);
    document.getElementById('res-gold').textContent = Math.floor(state.resources.gold);

    const castle = getEquippedCastle();
    document.getElementById('hud-castle-lv').textContent = `Nv. ${state.levels.fortaleza}`;
    document.getElementById('hud-castle-name').textContent = castle.name;

    const totalLevels = Object.values(state.levels).reduce((total, level) => total + level, 0);
    const power = Math.round(totalLevels * 120 + state.levels.quartel * 150 + state.levels.muralha * 130);
    const powerEl = document.getElementById('hud-power');
    const marchEl = document.getElementById('hud-march');
    if (powerEl) powerEl.textContent = power.toLocaleString('pt-BR');
    if (marchEl) marchEl.textContent = `${state.levels.fortaleza * 20} tropas`;

    const progressTitle = document.getElementById('progress-title');
    const progressTime = document.getElementById('progress-time');
    const progressFill = document.getElementById('progress-fill');
    if (progressTitle && progressTime && progressFill) {
      if (state.buildQueue) {
        const now = Date.now();
        const startedAt = state.buildQueue.startedAt || now - 1000;
        const duration = Math.max(1000, state.buildQueue.endsAt - startedAt);
        const elapsed = Math.min(duration, Math.max(0, now - startedAt));
        const percent = Math.round((elapsed / duration) * 100);
        const secondsLeft = Math.max(0, Math.ceil((state.buildQueue.endsAt - now) / 1000));
        const targetLevel = state.levels[state.buildQueue.id] + 1;
        progressTitle.textContent = `Construindo: ${BUILDINGS[state.buildQueue.id].name} (Nv.${targetLevel})`;
        progressTime.textContent = `${secondsLeft}s`;
        progressFill.style.width = `${percent}%`;
      } else {
        progressTitle.textContent = 'Fila de Construção Livre';
        progressTime.textContent = 'Pronto';
        progressFill.style.width = '0%';
      }
    }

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

    const soundBtn = document.getElementById('btn-sound');
    soundBtn.style.opacity = state.soundOn ? '1' : '0.45';
  }

  // --- Gaveta Inferior (Edifícios) ---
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
      : `
        <div style="margin-bottom:4px;"><strong>Custo Nv.${lv + 1}</strong> • Tempo: ${time}s</div>
        <div>Comida: ${cost.food} • Madeira: ${cost.wood} • Pedra: ${cost.stone} • Ferro: ${cost.iron}</div>
      `;

    const btn = document.getElementById('sheet-upgrade');
    if (isMax) {
      btn.textContent = 'Nível Máximo';
      btn.disabled = true;
    } else if (state.buildQueue) {
      btn.textContent = 'Fila de Construção Ocupada';
      btn.disabled = true;
    } else if (blockedByCastle) {
      btn.textContent = `Requer Fortaleza Nv.${lv + 1}`;
      btn.disabled = true;
    } else if (!canAfford(cost)) {
      btn.textContent = 'Recursos Insuficientes';
      btn.disabled = true;
    } else {
      btn.textContent = `Melhorar para Nv.${lv + 1}`;
      btn.disabled = false;
    }
    btn.style.opacity = btn.disabled ? '0.5' : '1';
  }

  function startUpgrade() {
    if (!selectedBuilding || state.buildQueue) return;
    const id = selectedBuilding;
    const lv = state.levels[id];
    const cost = getUpgradeCost(id);
    if (lv >= 15 || !canAfford(cost)) {
      sfx.error();
      return;
    }

    state.resources.food -= cost.food;
    state.resources.wood -= cost.wood;
    state.resources.stone -= cost.stone;
    state.resources.iron -= cost.iron;
    state.buildQueue = { id, endsAt: Date.now() + getUpgradeTime(id) * 1000 };

    sfx.build();
    saveState();
    renderHUD();
    closeBuildingSheet();
    spawnFloatText('Em obra!', BUILDINGS[id].pos.x, BUILDINGS[id].pos.y, '#fde047');
  }

  // --- Castelos & Biomas ---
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
        <div class="castle-thumb" style="background-position: ${c.bgPos};"></div>
        <div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
            <strong style="color:#f6e2a1;font-family:'Cinzel',serif;font-size:0.9rem;">${c.name}</strong>
            ${equipped ? '<span style="color:#86efac;font-size:0.72rem;font-weight:700;">Ativo</span>' : ''}
          </div>
          <div style="color:#fde68a;font-size:0.75rem;margin:2px 0 4px;">${c.bonus}</div>
          <p style="color:#9aa4b8;font-size:0.75rem;line-height:1.35;margin-bottom:8px;">${c.desc}</p>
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
      alert(`Você precisa de ${c.cost} de Ouro para desbloquear ${c.name}.`);
      return;
    }

    saveState();
    renderHUD();
    renderCastles();
  }

  // --- Coleta Manual ---
  function collectResource(type) {
    const mapToBuilding = { food: 'fazenda', wood: 'serraria', stone: 'pedreira', iron: 'mina' };
    const bId = mapToBuilding[type];
    const lv = state.levels[bId] || 1;
    const bonus = getEquippedCastle().prodMult;
    const amount = Math.round((25 + lv * 15) * bonus);

    state.resources[type] += amount;
    sfx.collect();
    saveState();
    renderHUD();

    const pos = BUILDINGS[bId].pos;
    spawnFloatText(`+${amount}`, pos.x, pos.y);
  }

  // --- Reconhecimento (Mapa Mundo) ---
  function sendScout() {
    const now = Date.now();
    const log = document.getElementById('scout-log');
    if (now < state.scoutCooldown) {
      const wait = Math.ceil((state.scoutCooldown - now) / 1000);
      log.textContent = `Batedor retornando... aguarde ${wait}s.`;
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

  // --- Loop de 1 segundo (Produção passiva + Fila de obras) ---
  setInterval(() => {
    const mult = getEquippedCastle().prodMult;
    state.resources.food += ((state.levels.fazenda * 18) / 60) * mult;
    state.resources.wood += ((state.levels.serraria * 18) / 60) * mult;
    state.resources.stone += ((state.levels.pedreira * 16) / 60) * mult;
    state.resources.iron += ((state.levels.mina * 14) / 60) * mult;
    state.resources.gold += ((state.levels.moeda * 6) / 60) * mult;

    if (state.buildQueue && Date.now() >= state.buildQueue.endsAt) {
      const doneId = state.buildQueue.id;
      state.levels[doneId] = Math.min(15, state.levels[doneId] + 1);
      state.buildQueue = null;
      sfx.done();
      spawnFloatText(`Nv.${state.levels[doneId]}!`, BUILDINGS[doneId].pos.x, BUILDINGS[doneId].pos.y, '#fde047');
      if (selectedBuilding === doneId) renderSheet();
    }

    saveState();
    renderHUD();
  }, 1000);

  // --- Eventos de Interface ---
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.click();
      document.querySelectorAll('.nav-btn').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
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

  document.getElementById('btn-sound').addEventListener('click', () => {
    state.soundOn = !state.soundOn;
    saveState();
    renderHUD();
    if (state.soundOn) sfx.click();
  });

  // Inicialização
  renderHUD();
  renderCastles();
})();
