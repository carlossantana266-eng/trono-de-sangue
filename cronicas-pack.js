(function () {
  const SAVE_KEY = 'trono_de_sangue_v2';
  const CRON_KEY = 'trono_cronicas_v1';
  const EXTRAS_KEY = 'trono_extras_v1';
  const EXP_KEY = 'trono_expansao_v1';
  const SHOP_KEY = 'trono_loja_extra_v1';

  const origSetItem = Storage.prototype.setItem;

  const NATIVE_SKILLS = {
    aldric: { name: 'Sir Alaric', icon: '⚔️', skill: 'Golpe Brutal', desc: '2.2× dano direto', type: 'burst', mult: 2.2 },
    lyra: { name: 'Lyra', icon: '🏹', skill: 'Disparo Duplo', desc: '2 flechas de 1.25× dano', type: 'double', mult: 1.25 },
    kaelen: { name: 'Kaelen', icon: '🛡️', skill: 'Bastião Real', desc: 'Cura 24% HP + contra-ataque 1.1×', type: 'shield', mult: 1.1 }
  };

  const SUMMON_POOL = [
    { id: 'garok', name: 'Garok Bárbaro', icon: '🪓', rarity: 'comum', baseAtk: 28, skill: 'Fúria Bárbara', desc: 'Dano cresce conforme perde HP', type: 'berserk', mult: 2.1 },
    { id: 'aurelia', name: 'Aurelia Solar', icon: '✨', rarity: 'raro', baseAtk: 42, skill: 'Julgamento Solar', desc: 'Cura 20% HP + dano sagrado', type: 'shield', mult: 1.5 },
    { id: 'torin', name: 'Torin Ferreiro', icon: '🔨', rarity: 'raro', baseAtk: 40, skill: 'Martelo da Bigorna', desc: 'Atordoa o alvo + 1.6× dano', type: 'stun', mult: 1.6 },
    { id: 'elara', name: 'Elara Druida', icon: '🌿', rarity: 'raro', baseAtk: 38, skill: 'Raízes Vivas', desc: 'Cura 26% HP + veneno', type: 'heal_dot', mult: 1.2 },
    { id: 'ignis', name: 'Ignis Cinzento', icon: '🔥', rarity: 'epico', baseAtk: 60, skill: 'Chuva de Cinzas', desc: 'Dano de fogo contínuo', type: 'dot', mult: 1.7 },
    { id: 'nyx', name: 'Nyx Sombria', icon: '🗡️', rarity: 'epico', baseAtk: 64, skill: 'Passo das Sombras', desc: 'Crítico sombrio 2.6×', type: 'burst', mult: 2.6 },
    { id: 'morvath', name: 'Morvath Necro', icon: '💀', rarity: 'lendario', baseAtk: 92, skill: 'Exército de Ossos', desc: 'Drena 2.1× dano para seu HP', type: 'drain', mult: 2.1 },
    { id: 'seraphina', name: 'Seraphina Celeste', icon: '🌟', rarity: 'lendario', baseAtk: 98, skill: 'Cometa Celestial', desc: 'Explosão mágica 3.0×', type: 'burst', mult: 3.0 }
  ];

  const RARITY_COLORS = {
    comum: '#cbbba0',
    raro: '#6cb6ff',
    epico: '#cf8bff',
    lendario: '#ffe27a'
  };

  const EXPEDITIONS = [
    { id: 'patrol', name: 'Patrulha da Fronteira', durMs: 15 * 60 * 1000, label: '15 min', gold: 450, res: 900, shards: 5, xp: 25 },
    { id: 'ruins', name: 'Ruínas Esquecidas', durMs: 60 * 60 * 1000, label: '1 hora', gold: 1600, res: 3200, shards: 14, xp: 60 },
    { id: 'sanctuary', name: 'Santuário do Dragão', durMs: 4 * 60 * 60 * 1000, label: '4 horas', gold: 5200, res: 10500, shards: 36, xp: 140 }
  ];

  const CASTLE_META = {
    'fortaleza-real': { name: 'Fortaleza Real', icon: '🏰', perk: '+6% ATK tático / nv.' },
    'bastilha-glacial': { name: 'Bastilha Glacial', icon: '🧊', perk: '+8% HP tático / nv.' },
    'santuario-elfico': { name: 'Santuário Élfico', icon: '🌳', perk: '+5% rendimento de territórios / nv.' },
    'palacio-celestial': { name: 'Palácio Celestial', icon: '✨', perk: '+7% ouro em expedições & mercado / nv.' }
  };

  const TERR_META = {
    bridge: { name: 'Ponte do Reino', icon: '🌉', gHr: 280, sHr: 3 },
    bandits: { name: 'Covil dos Bandidos', icon: '🏕️', gHr: 340, sHr: 4 },
    outpost: { name: 'Posto Avançado', icon: '🗼', gHr: 400, sHr: 5 },
    bloodfort: { name: 'Forte de Sangue', icon: '🩸', gHr: 520, sHr: 7 }
  };

  const CLAN_PRESETS = [
    { id: 'ordem-ferro', name: 'Ordem de Ferro', tag: '[FER]' },
    { id: 'lobo-norte', name: 'Lobo do Norte', tag: '[LOB]' },
    { id: 'coroa-dourada', name: 'Coroa Dourada', tag: '[COR]' }
  ];

  const CLAN_ALLIES = ['Sir Henrique', 'Dama Beatriz', 'Comandante Lucas', 'Irmão Mateus'];

  const HONOR_SHOP = [
    { id: 'h_shards', label: '+15 Fragmentos da Forja', cost: 120, shards: 15 },
    { id: 'h_gold', label: '+3.500 Ouro', cost: 150, gold: 3500 },
    { id: 'h_dragon', label: '+180 XP pro Dragão', cost: 100, dragonXp: 180 },
    { id: 'h_res', label: '+6.000 de cada recurso', cost: 180, res: 6000 }
  ];

  const CHAPTERS = [
    {
      title: 'Cap. 1 — A Ponte em Chamas',
      text: 'Batedores avistam saqueadores exigindo pedágio na Ponte do Reino. O povo aguarda sua ordem.',
      a: { label: 'Pagar e resgatar reféns (+Honra, +Frag)', honor: 25, gold: 800, shards: 8, res: 1000 },
      b: { label: 'Contra-atacar e tomar o espólio (+Ouro)', honor: -10, gold: 2200, shards: 4, res: 600 }
    },
    {
      title: 'Cap. 2 — O Emissário da Bastilha',
      text: 'Um enviado da Bastilha Glacial oferece madeira rara se você abrigar refugiados do inverno.',
      a: { label: 'Abrir os portões (+Honra, +Recursos)', honor: 30, gold: 900, shards: 6, res: 4500 },
      b: { label: 'Cobrar imposto pela passagem (+Ouro)', honor: -15, gold: 3000, shards: 5, res: 1200 }
    },
    {
      title: 'Cap. 3 — A Forja Subterrânea',
      text: 'Mineiros encontram um filão de minério antigo nas profundezas da Serra de Sangue.',
      a: { label: 'Dividir com a guilda dos ferreiros (+Frag)', honor: 20, gold: 1200, shards: 18, res: 2000 },
      b: { label: 'Confiscar tudo para o tesouro real (+Ouro)', honor: -20, gold: 3800, shards: 6, res: 2500 }
    },
    {
      title: 'Cap. 4 — Sussurros na Academia',
      text: 'Um estudioso afirma ter decifrado o segredo de um ovo de dragão petrificado.',
      a: { label: 'Financiar a pesquisa (+XP Dragão, +Honra)', honor: 25, gold: 1000, shards: 10, dragonXp: 250 },
      b: { label: 'Vender o pergaminho a mercadores (+Ouro)', honor: -15, gold: 4500, shards: 8, dragonXp: 80 }
    },
    {
      title: 'Cap. 5 — Conselho dos Traidores',
      text: 'Uma carta interceptada revela um barão planejando trair o reino na véspera da guerra.',
      a: { label: 'Confrontá-lo em julgamento público (+Honra)', honor: 40, gold: 2000, shards: 15, res: 3000 },
      b: { label: 'Apreender suas terras em silêncio (+Ouro/Rec)', honor: -25, gold: 5600, shards: 10, res: 6000 }
    },
    {
      title: 'Cap. 6 — O Juramento do Trono',
      text: 'Os estandartes se erguem diante do Forte de Sangue. Seu legado decide o futuro da coroa.',
      a: { label: 'Unificar os reinos sob a lei justa (+Honra)', honor: 60, gold: 5000, shards: 25, res: 8000, dragonXp: 300 },
      b: { label: 'Reinar pelo medo e tributo imperial (+Ouro)', honor: -40, gold: 9500, shards: 20, res: 5000, dragonXp: 200 }
    }
  ];

  const PASS_REWARDS = [];
  for (let i = 1; i <= 20; i++) {
    PASS_REWARDS.push({
      lvl: i,
      fGold: 300 + i * 160,
      fRes: 600 + i * 250,
      fShards: i % 2 === 0 ? 4 + Math.floor(i / 2) : 2,
      vGold: 700 + i * 380,
      vRes: 1500 + i * 500,
      vShards: 6 + Math.floor(i * 0.9)
    });
  }

  function todayStr() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function weekKey() {
    const d = new Date();
    const jan = new Date(d.getFullYear(), 0, 1);
    const wk = Math.ceil(((d - jan) / 86400000 + jan.getDay() + 1) / 7);
    return d.getFullYear() + '-W' + wk;
  }

  function defaultState() {
    return {
      pending: { gold: 0, food: 0, wood: 0, stone: 0, iron: 0 },
      pendingCastle: null,
      pendingClanId: undefined,
      summoned: {}, // id -> { lvl, stars, count }
      pity: 0,
      expeditions: [], // { expId, heroId, endsAt }
      dragon: { name: 'Ignis', lvl: 1, xp: 0 },
      castleLvls: { 'fortaleza-real': 1, 'bastilha-glacial': 1, 'santuario-elfico': 1, 'palacio-celestial': 1 },
      governors: {}, // terrKey -> { heroId, lastCollectAt }
      rebellion: null, // { terrKey, power, nextAt }
      clan: { id: '', name: '', tag: '', honor: 0, donatedToday: 0, helpDate: '', warWeek: '', warPts: 0, rivalPts: 650, warClaimed: '' },
      pass: { seasonStart: Date.now(), xp: 0, vipUnlocked: false, claimedFree: [], claimedVip: [] },
      campaign: { chapter: 0, honor: 0, choices: [] },
      music: { playing: false, vol: 0.25 }
    };
  }

  function readJson(key, fallback) {
    try {
      const r = localStorage.getItem(key);
      return r ? JSON.parse(r) : fallback;
    } catch (_) { return fallback; }
  }

  function loadState() {
    const def = defaultState();
    const p = readJson(CRON_KEY, null);
    if (!p || typeof p !== 'object') return def;
    const out = Object.assign(def, p);
    out.pending = Object.assign({ gold: 0, food: 0, wood: 0, stone: 0, iron: 0 }, p.pending || {});
    out.dragon = Object.assign({ name: 'Ignis', lvl: 1, xp: 0 }, p.dragon || {});
    out.castleLvls = Object.assign(def.castleLvls, p.castleLvls || {});
    out.clan = Object.assign(def.clan, p.clan || {});
    out.pass = Object.assign(def.pass, p.pass || {});
    out.campaign = Object.assign(def.campaign, p.campaign || {});
    out.music = Object.assign(def.music, p.music || {});
    out.summoned = p.summoned && typeof p.summoned === 'object' ? p.summoned : {};
    out.governors = p.governors && typeof p.governors === 'object' ? p.governors : {};
    out.expeditions = Array.isArray(p.expeditions) ? p.expeditions : [];
    return out;
  }

  const state = loadState();
  function saveState() {
    try { origSetItem.call(localStorage, CRON_KEY, JSON.stringify(state)); } catch (_) {}
  }

  // Checa reset de temporada (30 dias) e semana do Clã
  function checkResets() {
    let changed = false;
    if (Date.now() - state.pass.seasonStart >= 30 * 86400000) {
      state.pass = { seasonStart: Date.now(), xp: 0, vipUnlocked: false, claimedFree: [], claimedVip: [] };
      changed = true;
    }
    const wk = weekKey();
    if (state.clan.warWeek !== wk) {
      state.clan.warWeek = wk;
      state.clan.warPts = 0;
      state.clan.rivalPts = 600 + Math.floor(Math.random() * 550);
      changed = true;
    }
    if (!state.rebellion) {
      state.rebellion = { terrKey: 'bridge', power: 0, nextAt: Date.now() + 8 * 60000 };
      changed = true;
    }
    if (changed) saveState();
  }

  function readSave() { return readJson(SAVE_KEY, null); }
  function readExp() { return readJson(EXP_KEY, null); }
  function readExtras() { return readJson(EXTRAS_KEY, {}); }

  function getShards() {
    const e = readExp();
    return e && Number.isFinite(Number(e.shards)) ? Math.max(0, Math.floor(Number(e.shards))) : 0;
  }
  function modShards(delta) {
    const e = readExp() || { pendingGold: 0, pendingRes: 0, shards: 0, items: [], equipped: { weapon: null, armor: null, helm: null, amulet: null }, nextItemId: 1 };
    e.shards = Math.max(0, Math.floor((Number(e.shards) || 0) + delta));
    try { origSetItem.call(localStorage, EXP_KEY, JSON.stringify(e)); } catch (_) {}
    return e.shards;
  }
  function pushForgeItem(item) {
    const e = readExp() || { pendingGold: 0, pendingRes: 0, shards: 0, items: [], equipped: { weapon: null, armor: null, helm: null, amulet: null }, nextItemId: 1 };
    if (!Array.isArray(e.items)) e.items = [];
    item.id = (Number(e.nextItemId) || 1);
    e.nextItemId = item.id + 1;
    e.items.unshift(item);
    try { origSetItem.call(localStorage, EXP_KEY, JSON.stringify(e)); } catch (_) {}
  }

  function isVipPass() {
    if (state.pass.vipUnlocked) return true;
    const sh = readJson(SHOP_KEY, {});
    return Array.isArray(sh.owned) && sh.owned.indexOf('pass_king') !== -1;
  }

  function getBalances() {
    const s = readSave();
    const res = s && s.resources ? s.resources : { gold: 0, food: 0, wood: 0, stone: 0, iron: 0 };
    return {
      gold: Math.max(0, Math.floor((Number(res.gold) || 0) + state.pending.gold)),
      food: Math.max(0, Math.floor((Number(res.food) || 0) + state.pending.food)),
      wood: Math.max(0, Math.floor((Number(res.wood) || 0) + state.pending.wood)),
      stone: Math.max(0, Math.floor((Number(res.stone) || 0) + state.pending.stone)),
      iron: Math.max(0, Math.floor((Number(res.iron) || 0) + state.pending.iron)),
      shards: getShards()
    };
  }

  function hasPendingChanges() {
    const p = state.pending;
    return p.gold !== 0 || p.food !== 0 || p.wood !== 0 || p.stone !== 0 || p.iron !== 0 ||
      state.pendingCastle !== null || state.pendingClanId !== undefined;
  }

  function addPending(d) {
    ['gold', 'food', 'wood', 'stone', 'iron'].forEach((k) => {
      if (d[k]) state.pending[k] = Math.floor(state.pending[k] + d[k]);
    });
    if (d.shards) modShards(d.shards);
    if (d.dragonXp) grantDragonXp(d.dragonXp);
    saveState();
  }

  const RES_LABELS_PT = {
    gold: 'Ouro',
    food: 'Comida',
    wood: 'Madeira',
    stone: 'Pedra',
    iron: 'Ferro',
    ore: 'Ferro',
    shards: 'Frag. Crônicas'
  };

  function formatResName(k) {
    return RES_LABELS_PT[String(k || '').toLowerCase()] || String(k || '');
  }

  function spendPending(cost) {
    const b = getBalances();
    const keys = ['gold', 'food', 'wood', 'stone', 'iron', 'shards'];
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if ((cost[k] || 0) > b[k]) {
        toast('Falta ' + formatResName(k) + ' (precisa ' + Math.floor(cost[k]).toLocaleString('pt-BR') + ').', true);
        return false;
      }
    }
    ['gold', 'food', 'wood', 'stone', 'iron'].forEach((k) => {
      if (cost[k]) state.pending[k] = Math.floor(state.pending[k] - cost[k]);
    });
    if (cost.shards) modShards(-cost.shards);
    saveState();
    return true;
  }

  function applyPendingToKingdom() {
    const save = readSave();
    if (!save || !save.resources) { toast('Save principal não encontrado.', true); return; }
    ['gold', 'food', 'wood', 'stone', 'iron'].forEach((k) => {
      if (state.pending[k]) {
        save.resources[k] = Math.max(0, Math.floor((Number(save.resources[k]) || 0) + state.pending[k]));
      }
    });
    if (state.pendingCastle) save.equippedCastle = state.pendingCastle;
    if (state.pendingClanId !== undefined) save.clanId = state.pendingClanId;
    state.pending = { gold: 0, food: 0, wood: 0, stone: 0, iron: 0 };
    state.pendingCastle = null;
    state.pendingClanId = undefined;
    saveState();
    origSetItem.call(localStorage, SAVE_KEY, JSON.stringify(save));
    Storage.prototype.setItem = function (k, v) {
      if (this === localStorage && k === SAVE_KEY) return;
      return origSetItem.call(this, k, v);
    };
    toast('Crônicas aplicadas ao Reino! Recarregando...');
    setTimeout(() => location.reload(), 650);
  }

  function addPassXp(amt) {
    state.pass.xp = Math.min(2000, Math.floor(state.pass.xp + amt));
    saveState();
  }

  function dragonStage(lvl) {
    if (lvl >= 30) return { label: 'Ancestral', icon: '🐉', mult: 3.1 };
    if (lvl >= 15) return { label: 'Adulto', icon: '🐲', mult: 2.0 };
    if (lvl >= 5) return { label: 'Filhote', icon: '🦎', mult: 1.35 };
    return { label: 'Ovo', icon: '🥚', mult: 0.7 };
  }

  function dragonXpNeed(lvl) { return 80 + lvl * 45; }

  function grantDragonXp(amt) {
    state.dragon.xp += Math.floor(amt);
    while (state.dragon.xp >= dragonXpNeed(state.dragon.lvl) && state.dragon.lvl < 60) {
      state.dragon.xp -= dragonXpNeed(state.dragon.lvl);
      state.dragon.lvl += 1;
      toast('🐉 ' + state.dragon.name + ' subiu para Nv. ' + state.dragon.lvl + '!');
    }
  }

  function getEquippedCastleId() {
    if (state.pendingCastle) return state.pendingCastle;
    const s = readSave();
    return (s && s.equippedCastle) || 'fortaleza-real';
  }

  function castleBonus() {
    const cid = getEquippedCastleId();
    const lv = Number(state.castleLvls[cid]) || 1;
    return {
      atkMult: cid === 'fortaleza-real' ? 1 + lv * 0.06 : 1,
      hpMult: cid === 'bastilha-glacial' ? 1 + lv * 0.08 : 1,
      terrMult: cid === 'santuario-elfico' ? 1 + lv * 0.05 : 1,
      goldMult: cid === 'palacio-celestial' ? 1 + lv * 0.07 : 1
    };
  }

  function getAllHeroes() {
    const save = readSave();
    const ex = readExtras();
    const list = [];
    const unlocked = save && Array.isArray(save.unlockedHeroes) ? save.unlockedHeroes : [];
    unlocked.forEach((id) => {
      const m = NATIVE_SKILLS[id] || { name: id, icon: '⚔️', skill: 'Golpe Real', desc: '2× dano', type: 'burst', mult: 2.0 };
      const lvl = Math.max(1, Math.floor(Number((ex.heroLevels || {})[id]) || 1));
      const stars = Math.max(0, Math.floor(Number((ex.heroStars || {})[id]) || 0));
      list.push({
        id, name: m.name, icon: m.icon, rarity: 'nativo', lvl, stars,
        atk: 45 + lvl * 11 + stars * 24,
        hp: 380 + lvl * 75 + stars * 140,
        skill: m.skill, desc: m.desc, type: m.type, mult: m.mult,
        isActiveNative: save.activeHero === id,
        isNative: true
      });
    });
    Object.keys(state.summoned).forEach((id) => {
      const meta = SUMMON_POOL.find((x) => x.id === id);
      const sd = state.summoned[id];
      if (!meta || !sd) return;
      const lvl = Math.max(1, Number(sd.lvl) || 1);
      const stars = Math.max(0, Number(sd.stars) || 0);
      list.push({
        id, name: meta.name, icon: meta.icon, rarity: meta.rarity, lvl, stars,
        atk: meta.baseAtk + lvl * 10 + stars * 22,
        hp: 340 + lvl * 65 + stars * 130,
        skill: meta.skill, desc: meta.desc, type: meta.type, mult: meta.mult,
        isActiveNative: false,
        isNative: false
      });
    });
    return list;
  }

  function formatMMSS(ms) {
    const s = Math.max(0, Math.ceil(ms / 1000));
    if (s >= 3600) {
      return Math.floor(s / 3600) + 'h ' + String(Math.floor((s % 3600) / 60)).padStart(2, '0') + 'm';
    }
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  }

  function getMarketRates() {
    // Ciclo dinâmico de 15 min baseado no relógio
    const bucket = Math.floor(Date.now() / (15 * 60000));
    const wave = (seed) => Math.sin(bucket * 1.37 + seed) * 0.25 + 1.0;
    return {
      food: { label: '🌾 Comida', rate: Number((0.18 * wave(1)).toFixed(2)), up: Math.cos(bucket * 1.37 + 1) >= 0 },
      wood: { label: '🪵 Madeira', rate: Number((0.24 * wave(2.2)).toFixed(2)), up: Math.cos(bucket * 1.37 + 2.2) >= 0 },
      stone: { label: '🪨 Pedra', rate: Number((0.28 * wave(3.5)).toFixed(2)), up: Math.cos(bucket * 1.37 + 3.5) >= 0 },
      iron: { label: '⛏️ Ferro', rate: Number((0.35 * wave(4.8)).toFixed(2)), up: Math.cos(bucket * 1.37 + 4.8) >= 0 }
    };
  }

  // ===== Trilha Sonora Medieval Procedural (Web Audio API, offline) =====
  let musicCtx = null;
  let musicMaster = null;
  let musicTimer = null;
  let noteIdx = 0;
  const MELODY = [293.66, 329.63, 349.23, 440.00, 392.00, 349.23, 329.63, 293.66, 261.63, 293.66, 349.23, 392.00, 440.00, 523.25, 440.00, 349.23];

  function playNote(freq, dur, vol, type) {
    if (!musicCtx || !musicMaster) return;
    const t = musicCtx.currentTime;
    const o = musicCtx.createOscillator();
    const g = musicCtx.createGain();
    o.type = type || 'triangle';
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g); g.connect(musicMaster);
    o.start(t); o.stop(t + dur + 0.03);
  }

  function playDrum() {
    if (!musicCtx || !musicMaster) return;
    const t = musicCtx.currentTime;
    const o = musicCtx.createOscillator();
    const g = musicCtx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(98, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.16);
    g.gain.setValueAtTime(0.28, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    o.connect(g); g.connect(musicMaster);
    o.start(t); o.stop(t + 0.24);
  }

  function startMusic() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) { toast('Áudio indisponível neste aparelho.', true); return; }
      if (!musicCtx) {
        musicCtx = new AC();
        musicMaster = musicCtx.createGain();
        musicMaster.gain.value = state.music.vol;
        musicMaster.connect(musicCtx.destination);
      }
      if (musicCtx.state === 'suspended') musicCtx.resume().catch(() => {});
      if (musicTimer) clearInterval(musicTimer);
      musicTimer = setInterval(() => {
        if (!state.music.playing || document.visibilityState === 'hidden') return;
        const f = MELODY[noteIdx % MELODY.length];
        playNote(f, 0.72, 0.18, 'triangle');
        if (noteIdx % 2 === 0) playNote(f / 2, 1.15, 0.1, 'sine');
        if (noteIdx % 4 === 0) playDrum();
        noteIdx++;
      }, 480);
      state.music.playing = true;
      saveState();
    } catch (_) {}
  }

  function stopMusic() {
    state.music.playing = false;
    if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
    saveState();
  }

  function sfxAnvil(tier) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      const t = ctx.currentTime;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = tier === 'lendario' ? 'sine' : 'triangle';
      o.frequency.setValueAtTime(tier === 'lendario' ? 1240 : 880, t);
      o.frequency.exponentialRampToValueAtTime(tier === 'lendario' ? 1680 : 420, t + 0.24);
      g.gain.setValueAtTime(0.09, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      o.connect(g); g.connect(ctx.destination);
      o.start(t); o.stop(t + 0.3);
      setTimeout(() => { try { ctx.close(); } catch (_) {} }, 380);
    } catch (_) {}
  }

  // ===== Toast =====
  let toastTimer = null;
  function toast(msg, isErr) {
    let el = document.getElementById('ts-cr-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'ts-cr-toast';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.className = 'show' + (isErr ? ' err' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.className = ''; }, 3000);
  }

  // ===== Combate Tático com Barra de Fúria, Habilidade Ativa e Dragão =====
  let tac = null;
  let selectedHeroId = '';

  function startTactical(mode, enemyName, enemyPower, onWin) {
    const heroes = getAllHeroes();
    if (!heroes.length) { toast('Nenhum herói disponível.', true); return; }
    const hero = heroes.find((h) => h.id === selectedHeroId) || heroes[0];
    const cb = castleBonus();
    const pAtk = Math.floor(hero.atk * cb.atkMult);
    const pMax = Math.floor(hero.hp * cb.hpMult);
    const eMax = Math.floor(enemyPower * 1.45);
    const eAtk = Math.floor(enemyPower * 0.14);
    tac = {
      mode, hero, pHp: pMax, pMax, pAtk, fury: 40,
      eName: enemyName, eHp: eMax, eMax, eAtk,
      dotTurns: 0, stunned: false, round: 0, done: false,
      log: ['⚔️ ' + hero.name + ' desafiou ' + enemyName + '!'],
      onWin
    };
    render();
  }

  function stepTactical(useSkill, useDragon) {
    if (!tac || tac.done) return;
    tac.round++;
    let dmg = Math.floor(tac.pAtk * (0.9 + Math.random() * 0.25));
    let note = '';

    if (useDragon) {
      const trioDr = (window.TDS_TRIO && typeof window.TDS_TRIO.getDragonInfo === 'function') ? window.TDS_TRIO.getDragonInfo() : null;
      const ds = dragonStage(state.dragon.lvl);
      const isEggStage = trioDr ? (trioDr.stageIndex === 0) : (ds.label === 'Ovo');
      if (isEggStage) {
        toast('🥚 O dragão ainda está no Ovo! Eclode em Filhote.', true);
        tac.round--;
        return;
      }
      const dName = (trioDr && trioDr.name) || state.dragon.name || 'Ignis';
      const stageMult = trioDr ? (1 + trioDr.stageIndex * 0.55) : ds.mult;
      dmg = Math.floor((90 + state.dragon.lvl * 22) * stageMult);
      tac.eHp = Math.max(0, tac.eHp - dmg);
      tac.log.unshift('🐉 Sopro de ' + dName + ' causou ' + dmg + ' dano!');
      tac.fury = Math.max(0, tac.fury - 30);
    } else if (useSkill && tac.fury >= 100) {
      tac.fury = 0;
      const sk = tac.hero;
      if (sk.type === 'double') {
        const d1 = Math.floor(tac.pAtk * sk.mult);
        const d2 = Math.floor(tac.pAtk * sk.mult);
        dmg = d1 + d2;
        note = ' (' + sk.skill + ': ' + d1 + '+' + d2 + ')';
      } else if (sk.type === 'shield') {
        const heal = Math.floor(tac.pMax * 0.24);
        tac.pHp = Math.min(tac.pMax, tac.pHp + heal);
        dmg = Math.floor(tac.pAtk * sk.mult);
        note = ' (' + sk.skill + ': +' + heal + ' HP)';
      } else if (sk.type === 'heal_dot') {
        const heal = Math.floor(tac.pMax * 0.26);
        tac.pHp = Math.min(tac.pMax, tac.pHp + heal);
        tac.dotTurns = 3;
        dmg = Math.floor(tac.pAtk * sk.mult);
        note = ' (' + sk.skill + ': cura + veneno)';
      } else if (sk.type === 'dot') {
        tac.dotTurns = 3;
        dmg = Math.floor(tac.pAtk * sk.mult);
        note = ' (' + sk.skill + ': queimadura)';
      } else if (sk.type === 'stun') {
        tac.stunned = true;
        dmg = Math.floor(tac.pAtk * sk.mult);
        note = ' (' + sk.skill + ': atordoado!)';
      } else if (sk.type === 'drain') {
        dmg = Math.floor(tac.pAtk * sk.mult);
        const heal = Math.floor(dmg * 0.45);
        tac.pHp = Math.min(tac.pMax, tac.pHp + heal);
        note = ' (' + sk.skill + ': drenou +' + heal + ' HP)';
      } else if (sk.type === 'berserk') {
        const missing = 1 - (tac.pHp / tac.pMax);
        dmg = Math.floor(tac.pAtk * (sk.mult + missing * 1.1));
        note = ' (' + sk.skill + '!)';
      } else {
        dmg = Math.floor(tac.pAtk * sk.mult);
        note = ' (' + sk.skill + '!)';
      }
      tac.eHp = Math.max(0, tac.eHp - dmg);
      tac.log.unshift('✨ R' + tac.round + ': ' + dmg + note);
    } else {
      tac.fury = Math.min(100, tac.fury + 34);
      tac.eHp = Math.max(0, tac.eHp - dmg);
      tac.log.unshift('⚔️ R' + tac.round + ': ataque básico ' + dmg + ' dano.');
    }

    if (tac.dotTurns > 0 && tac.eHp > 0) {
      const dd = Math.floor(tac.pAtk * 0.45);
      tac.eHp = Math.max(0, tac.eHp - dd);
      tac.dotTurns--;
      tac.log.unshift('🔥 Efeito contínuo: -' + dd + ' HP.');
    }

    if (tac.eHp <= 0) {
      tac.done = true;
      tac.log.unshift('🏆 VITÓRIA!');
      addPassXp(35);
      if (tac.onWin) tac.onWin();
      render();
      return;
    }

    if (tac.stunned) {
      tac.stunned = false;
      tac.log.unshift('💫 ' + tac.eName + ' está atordoado e perdeu o turno!');
    } else {
      const ed = Math.max(10, Math.floor(tac.eAtk * (0.85 + Math.random() * 0.3)));
      tac.pHp = Math.max(0, tac.pHp - ed);
      tac.fury = Math.min(100, tac.fury + 18);
      tac.log.unshift('💢 ' + tac.eName + ' causou ' + ed + ' dano.');
    }

    if (tac.pHp <= 0) {
      tac.done = true;
      tac.log.unshift('☠️ Derrota! Evolua seu Dragão, Castelo ou Heróis.');
    }
    render();
  }

  // ===== Bigorna de Precisão =====
  let anvilRunning = false;
  let anvilRaf = 0;
  let anvilPos = 0;
  let anvilDir = 1;
  let anvilEl = null;

  function stopAnvil() {
    anvilRunning = false;
    if (anvilRaf) { cancelAnimationFrame(anvilRaf); anvilRaf = 0; }
  }

  function startAnvil() {
    if (!spendPending({ gold: 600 })) return;
    anvilRunning = true;
    anvilPos = 0;
    anvilDir = 1;
    render();
    let last = performance.now();
    function tick(now) {
      if (!anvilRunning || !anvilEl || !anvilEl.isConnected) { stopAnvil(); return; }
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      anvilPos += anvilDir * dt * 1.45;
      if (anvilPos >= 1) { anvilPos = 1; anvilDir = -1; }
      if (anvilPos <= 0) { anvilPos = 0; anvilDir = 1; }
      anvilEl.style.left = (anvilPos * 100).toFixed(1) + '%';
      anvilRaf = requestAnimationFrame(tick);
    }
    anvilRaf = requestAnimationFrame(tick);
  }

  function hitAnvil() {
    if (!anvilRunning) return;
    stopAnvil();
    const dist = Math.abs(anvilPos - 0.5);
    let rarity = 'comum';
    let mult = 1.0;
    if (dist <= 0.045) { rarity = 'lendario'; mult = 3.5; }
    else if (dist <= 0.12) { rarity = 'epico'; mult = 2.4; }
    else if (dist <= 0.24) { rarity = 'raro'; mult = 1.6; }

    const slots = ['weapon', 'armor', 'helm', 'amulet'];
    const slot = slots[Math.floor(Math.random() * slots.length)];
    const names = { weapon: 'Lâmina da Bigorna', armor: 'Couraça Forjada', helm: 'Elmo Temperado', amulet: 'Selo de Brasas' };
    const item = {
      slot, rarity, lvl: 1, name: names[slot],
      atk: slot === 'weapon' || slot === 'amulet' ? Math.round(45 * mult) : 0,
      def: Math.round(12 * mult),
      hp: Math.round(160 * mult)
    };
    pushForgeItem(item);
    addPassXp(25);
    sfxAnvil(rarity);
    toast('⚒️ Bigorna [' + rarity.toUpperCase() + ']! ' + item.name + ' enviado à Forja da Central.');
    render();
  }

  // ===== Estilos =====
  function injectStyles() {
    const css = document.createElement('style');
    css.textContent = `
      #ts-cr-btn {
        position: fixed; bottom: var(--ts-dock-bottom, 73px); right: 175px; z-index: 999990;
        background: rgba(34,26,56,.95); color: #f5d073; border: 1px solid #b58cff;
        border-radius: 8px; padding: 5px 9px; font: 700 10px/1 system-ui, sans-serif;
        min-height: 25px; cursor: pointer; box-shadow: 0 2px 8px rgba(0,0,0,.55); white-space: nowrap;
      }
      #ts-cr-overlay {
        position: fixed; inset: 0; z-index: 999999; background: rgba(0,0,0,.8);
        display: none; align-items: center; justify-content: center; padding: 10px; box-sizing: border-box;
      }
      .ts-cr-card {
        width: 100%; max-width: 410px; max-height: 89vh; overflow-y: auto;
        background: #14111b; color: #f0e6d2; border: 1px solid #c9a24b;
        border-radius: 14px; padding: 12px 12px 16px; box-sizing: border-box;
        font: 12.5px/1.35 system-ui, sans-serif; box-shadow: 0 12px 32px rgba(0,0,0,.85);
      }
      .ts-cr-head { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #352b47; padding-bottom: 7px; margin-bottom: 8px; }
      .ts-cr-head h3 { margin: 0; color: #f5d073; font-size: 15px; }
      .ts-cr-bal { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: 10.5px; background: #1f192b; border: 1px solid #3e3157; border-radius: 8px; padding: 6px 8px; margin-bottom: 8px; justify-content: space-between; }
      .ts-cr-shard-pill { display: inline-flex; align-items: center; gap: 3px; padding: 2px 7px; border-radius: 999px; background: rgba(16, 185, 129, 0.14); border: 1px solid rgba(52, 211, 153, 0.48); color: #a7f3d0; font-weight: 700; font-size: 10px; }
      .ts-cr-sync { display: flex; justify-content: space-between; align-items: center; gap: 6px; background: #21341b; border: 1px solid #6cb556; border-radius: 8px; padding: 6px 8px; margin-bottom: 8px; font-size: 10.5px; color: #d8ffca; }
      .ts-cr-tabs { display: grid; grid-template-columns: repeat(6, 1fr); gap: 3px; margin-bottom: 10px; }
      .ts-cr-tab { background: #221c2e; color: #cbbba0; border: 1px solid #403457; border-radius: 7px; padding: 7px 2px; font: 700 9.5px/1 system-ui, sans-serif; cursor: pointer; text-align: center; }
      .ts-cr-tab.active { background: #c9a24b; color: #14111b; border-color: #ffe27a; }
      .ts-cr-box { background: #1c1726; border: 1px solid #362c48; border-radius: 10px; padding: 9px; margin-bottom: 8px; }
      .ts-cr-row { display: flex; gap: 5px; align-items: center; flex-wrap: wrap; margin-top: 6px; }
      .ts-cr-btn { background: #c9a24b; color: #14111b; border: 1px solid #ffe27a; border-radius: 7px; padding: 7px 9px; font: 700 11px/1 system-ui, sans-serif; cursor: pointer; min-height: 30px; box-sizing: border-box; }
      .ts-cr-btn.alt { background: #292236; color: #f5d073; border-color: #6b5687; }
      .ts-cr-btn.sm { padding: 5px 7px; min-height: 26px; font-size: 10.5px; }
      .ts-cr-btn.full { width: 100%; }
      .ts-cr-btn:disabled { opacity: .45; cursor: default; }
      .ts-cr-in { background: #120f17; color: #f0e6d2; border: 1px solid #57486e; border-radius: 7px; padding: 6px 8px; font-size: 12px; flex: 1; min-width: 90px; }
      .ts-cr-bar { width: 100%; height: 9px; background: #100d14; border-radius: 5px; overflow: hidden; border: 1px solid #3e3154; margin: 4px 0; }
      .ts-cr-fill { height: 100%; transition: width .2s; }
      .ts-anvil-track { position: relative; height: 26px; border-radius: 8px; overflow: hidden; border: 1px solid #c9a24b; margin: 8px 0; background: linear-gradient(90deg, #4b4b4b 0% 26%, #2a6db3 26% 38%, #8540c9 38% 45.5%, #ffd95e 45.5% 54.5%, #8540c9 54.5% 62%, #2a6db3 62% 74%, #4b4b4b 74% 100%); }
      .ts-anvil-needle { position: absolute; top: 0; bottom: 0; width: 4px; background: #fff; box-shadow: 0 0 8px #000; transform: translateX(-50%); }
      .ts-cr-log { max-height: 92px; overflow-y: auto; background: #100d14; border: 1px solid #322845; border-radius: 7px; padding: 5px 7px; font-size: 10.5px; color: #d8c8ae; margin-top: 6px; }
      #ts-cr-toast { position: fixed; top: 18px; left: 50%; transform: translateX(-50%); z-index: 1000010; background: #231a12; color: #f5d073; border: 1px solid #c9a24b; border-radius: 10px; padding: 9px 14px; font: 700 12px/1.3 system-ui, sans-serif; opacity: 0; pointer-events: none; transition: opacity .25s; max-width: 90vw; text-align: center; }
      #ts-cr-toast.show { opacity: 1; }
      #ts-cr-toast.err { border-color: #e05a5a; color: #ffd4d4; background: #331919; }
    `;
    document.head.appendChild(css);
  }

  let tab = 'herois';
  let overlay = null;
  let card = null;
  let openBtn = null;

  function positionBtn() {
    if (!openBtn) return;
    const dock = document.getElementById('ts-bottom-dock');
    if (dock && openBtn.parentElement === dock) {
      openBtn.style.right = '';
      openBtn.style.bottom = '';
      openBtn.style.left = '';
      return;
    }
    openBtn.style.bottom = '';
    const rx = document.getElementById('ts-rx-btn');
    const ex = document.getElementById('ts-extras-btn');
    if (rx) {
      const rr = rx.getBoundingClientRect();
      if (rr.width > 10) {
        openBtn.style.right = Math.ceil(window.innerWidth - rr.left + 6) + 'px';
        return;
      }
    }
    if (ex) {
      const er = ex.getBoundingClientRect();
      openBtn.style.right = Math.ceil(window.innerWidth - er.left + 84) + 'px';
    }
  }

  function summonOne(free) {
    if (!free && !spendPending({ gold: 800 })) return;
    state.pity += 1;
    let pool;
    const r = Math.random();
    if (state.pity >= 15 || r < 0.05) { pool = SUMMON_POOL.filter((x) => x.rarity === 'lendario'); state.pity = 0; }
    else if (r < 0.23) pool = SUMMON_POOL.filter((x) => x.rarity === 'epico');
    else if (r < 0.58) pool = SUMMON_POOL.filter((x) => x.rarity === 'raro');
    else pool = SUMMON_POOL.filter((x) => x.rarity === 'comum');

    const pick = pool[Math.floor(Math.random() * pool.length)];
    addPassXp(15);
    if (!state.summoned[pick.id]) {
      state.summoned[pick.id] = { lvl: 1, stars: 0 };
      saveState();
      return { pick, isNew: true };
    } else {
      state.summoned[pick.id].stars = Math.min(10, (state.summoned[pick.id].stars || 0) + 1);
      modShards(12);
      saveState();
      return { pick, isNew: false };
    }
  }

  function render() {
    if (!card || overlay.style.display !== 'flex') return;
    checkResets();
    const b = getBalances();
    card.textContent = '';

    const head = document.createElement('div');
    head.className = 'ts-cr-head';
    head.innerHTML = '<h3>📜 Crônicas & Expansão</h3>';
    const cls = document.createElement('button');
    cls.type = 'button'; cls.className = 'ts-cr-btn alt sm'; cls.textContent = '✕';
    cls.onclick = () => { stopAnvil(); overlay.style.display = 'none'; };
    head.appendChild(cls);
    card.appendChild(head);

    const bal = document.createElement('div');
    bal.className = 'ts-cr-bal';
    bal.innerHTML =
      '<span>🪙 ' + b.gold.toLocaleString('pt-BR') + '</span>' +
      '<span>🌾 ' + b.food.toLocaleString('pt-BR') + '</span>' +
      '<span>🪵 ' + b.wood.toLocaleString('pt-BR') + '</span>' +
      '<span>🪨 ' + b.stone.toLocaleString('pt-BR') + '</span>' +
      '<span>⛏️ ' + b.iron.toLocaleString('pt-BR') + '</span>' +
      '<span class="ts-cr-shard-pill" title="Fragmentos de Crônicas (usados no Mercado e Expedições de Crônicas; distintos dos fragmentos de evolução dos heróis)">🧩 Crôn.: <strong>' + b.shards.toLocaleString('pt-BR') + '</strong></span>';
    card.appendChild(bal);

    if (hasPendingChanges()) {
      const sb = document.createElement('div');
      sb.className = 'ts-cr-sync';
      const txt = document.createElement('span');
      const parts = [];
      ['gold', 'food', 'wood', 'stone', 'iron'].forEach((k) => {
        const val = state.pending[k];
        if (val) {
          const sign = val > 0 ? '+' : '-';
          parts.push(sign + Math.abs(val).toLocaleString('pt-BR') + ' ' + formatResName(k));
        }
      });
      if (state.pendingCastle) {
        const cm = CASTLE_META[state.pendingCastle];
        parts.push('Castelo: ' + (cm ? cm.name : state.pendingCastle));
      }
      if (state.pendingClanId !== undefined) {
        const cp = CLAN_PRESETS.find((x) => x.id === state.pendingClanId);
        const cname = cp ? cp.name : (state.clan && state.clan.id === state.pendingClanId ? state.clan.name : state.pendingClanId);
        parts.push('Clã: ' + (cname || 'Nenhum'));
      }
      txt.textContent = 'Pendente: ' + parts.join(' • ');
      const ab = document.createElement('button');
      ab.type = 'button'; ab.className = 'ts-cr-btn sm'; ab.textContent = '💾 Aplicar';
      ab.onclick = applyPendingToKingdom;
      sb.appendChild(txt); sb.appendChild(ab);
      card.appendChild(sb);
    }

    const tabs = document.createElement('div');
    tabs.className = 'ts-cr-tabs';
    [['herois', '✨ Heróis'], ['dragao', '🐉 Dragão'], ['reino', '🏰 Reino'], ['cla', '🛡️ Clã'], ['merc', '⚖️ Merc.'], ['passe', '🏆 Passe']].forEach(([id, lbl]) => {
      const t = document.createElement('button');
      t.type = 'button'; t.className = 'ts-cr-tab' + (tab === id ? ' active' : '');
      t.textContent = lbl;
      t.onclick = () => { stopAnvil(); tab = id; render(); };
      tabs.appendChild(t);
    });
    card.appendChild(tabs);

    const body = document.createElement('div');
    if (tab === 'herois') renderHerois(body, b);
    else if (tab === 'dragao') renderDragao(body);
    else if (tab === 'reino') renderReino(body);
    else if (tab === 'cla') renderCla(body);
    else if (tab === 'merc') renderMercado(body, b);
    else renderPasse(body);
    card.appendChild(body);
  }

  function renderHerois(body) {
    // Altar de Invocação
    const alt = document.createElement('div');
    alt.className = 'ts-cr-box';
    alt.innerHTML = '<b>✨ Altar de Invocação</b> <span style="color:#cbbba0;font-size:10.5px;">(Lendário garantido: ' + state.pity + '/15)</span>';
    const r = document.createElement('div');
    r.className = 'ts-cr-row';
    const b1 = document.createElement('button');
    b1.type = 'button'; b1.className = 'ts-cr-btn'; b1.style.flex = '1'; b1.textContent = '1× (800 ouro)';
    b1.onclick = () => {
      const res = summonOne(false);
      if (res) { toast(res.pick.icon + ' ' + res.pick.name + ' [' + res.pick.rarity.toUpperCase() + '] ' + (res.isNew ? 'NOVO!' : '+1★ +12 frag.')); render(); }
    };
    const bS = document.createElement('button');
    bS.type = 'button'; bS.className = 'ts-cr-btn alt'; bS.style.flex = '1'; bS.textContent = '1× (15 frag.)';
    bS.onclick = () => {
      if (!spendPending({ shards: 15 })) return;
      const res = summonOne(true);
      toast(res.pick.icon + ' ' + res.pick.name + ' [' + res.pick.rarity.toUpperCase() + '] ' + (res.isNew ? 'NOVO!' : '+1★ +12 frag.')); render();
    };
    const b5 = document.createElement('button');
    b5.type = 'button'; b5.className = 'ts-cr-btn'; b5.style.flex = '1'; b5.textContent = '5× (3.500 ouro)';
    b5.onclick = () => {
      if (!spendPending({ gold: 3500 })) return;
      const got = [];
      for (let i = 0; i < 5; i++) got.push(summonOne(true).pick.name);
      toast('Invocou: ' + got.join(', ')); render();
    };
    r.appendChild(b1); r.appendChild(bS); r.appendChild(b5);
    alt.appendChild(r);
    body.appendChild(alt);

    // Expedições AFK
    const exp = document.createElement('div');
    exp.className = 'ts-cr-box';
    exp.innerHTML = '<b>🧭 Expedições AFK de Heróis</b>';
    const busyIds = state.expeditions.map((e) => e.heroId);
    const heroes = getAllHeroes();
    const idleHeroes = heroes.filter((h) => busyIds.indexOf(h.id) === -1 && !h.isActiveNative);

    state.expeditions.forEach((ex, idx) => {
      const meta = EXPEDITIONS.find((x) => x.id === ex.expId) || EXPEDITIONS[0];
      const h = heroes.find((x) => x.id === ex.heroId);
      const rem = ex.endsAt - Date.now();
      const row = document.createElement('div');
      row.className = 'ts-cr-row';
      row.style.cssText = 'justify-content:space-between;background:#120f17;padding:6px;border-radius:7px;';
      const lbl = document.createElement('span');
      lbl.textContent = (h ? h.icon + ' ' + h.name : ex.heroId) + ' · ' + meta.name + ' (' + (rem <= 0 ? 'PRONTO!' : formatMMSS(rem)) + ')';
      row.appendChild(lbl);
      if (rem <= 0) {
        const cb = document.createElement('button');
        cb.type = 'button'; cb.className = 'ts-cr-btn sm'; cb.textContent = 'Coletar';
        cb.onclick = () => {
          const gm = castleBonus().goldMult;
          const g = Math.floor(meta.gold * gm);
          state.expeditions.splice(idx, 1);
          addPending({ gold: g, food: meta.res, wood: meta.res, stone: meta.res, iron: meta.res, shards: meta.shards });
          addPassXp(meta.xp);
          toast('Expedição concluída: +' + g + ' ouro, +' + meta.shards + ' frag.!');
          render();
        };
        row.appendChild(cb);
      }
      exp.appendChild(row);
    });

    if (idleHeroes.length && state.expeditions.length < 3) {
      const sel = document.createElement('select');
      sel.className = 'ts-cr-in'; sel.style.width = '100%'; sel.style.marginTop = '6px';
      idleHeroes.forEach((h) => {
        const o = document.createElement('option');
        o.value = h.id; o.textContent = h.icon + ' ' + h.name + ' (Nv.' + h.lvl + ')';
        sel.appendChild(o);
      });
      exp.appendChild(sel);
      const er = document.createElement('div');
      er.className = 'ts-cr-row';
      EXPEDITIONS.forEach((m) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'ts-cr-btn alt sm'; b.style.flex = '1'; b.textContent = 'Enviar ' + m.label;
        b.onclick = () => {
          state.expeditions.push({ expId: m.id, heroId: sel.value, endsAt: Date.now() + m.durMs });
          saveState(); toast('Expedição iniciada (' + m.label + ')!'); render();
        };
        er.appendChild(b);
      });
      exp.appendChild(er);
    } else if (!idleHeroes.length) {
      const msg = document.createElement('div');
      msg.style.cssText = 'font-size:10.5px;color:#cbbba0;margin-top:5px;';
      msg.textContent = 'Invoque novos heróis ou deixe algum inativo para enviar.';
      exp.appendChild(msg);
    }
    body.appendChild(exp);

    // Heróis invocados + evolução
    const list = document.createElement('div');
    list.className = 'ts-cr-box';
    list.innerHTML = '<b>📖 Campeões Invocados (' + Object.keys(state.summoned).length + '/' + SUMMON_POOL.length + ')</b>';
    Object.keys(state.summoned).forEach((id) => {
      const meta = SUMMON_POOL.find((x) => x.id === id);
      const sd = state.summoned[id];
      if (!meta) return;
      const row = document.createElement('div');
      row.className = 'ts-cr-row';
      row.style.cssText = 'justify-content:space-between;background:#120f17;padding:6px;border-radius:7px;';
      const inf = document.createElement('div');
      const nm = document.createElement('b');
      nm.style.color = RARITY_COLORS[meta.rarity] || '#f0e6d2';
      nm.textContent = meta.icon + ' ' + meta.name + ' Nv.' + sd.lvl + ' · ' + (sd.stars || 0) + '★';
      const sk = document.createElement('div');
      sk.style.cssText = 'font-size:10px;color:#cbbba0;';
      sk.textContent = 'Skill: ' + meta.skill + ' (' + meta.desc + ')';
      inf.appendChild(nm); inf.appendChild(sk);
      const up = document.createElement('button');
      up.type = 'button'; up.className = 'ts-cr-btn sm';
      const cost = 150 + sd.lvl * 100;
      up.textContent = '+1 Nv (' + cost + 'g)';
      up.onclick = () => {
        if (!spendPending({ gold: cost })) return;
        sd.lvl += 1; saveState(); render();
      };
      row.appendChild(inf); row.appendChild(up);
      list.appendChild(row);
    });
    if (!Object.keys(state.summoned).length) {
      const p = document.createElement('div');
      p.style.cssText = 'font-size:11px;color:#cbbba0;margin-top:4px;';
      p.textContent = 'Use o Altar acima para invocar novos heróis!';
      list.appendChild(p);
    }
    body.appendChild(list);
  }

  function renderDragao(body) {
    const trioDr = (window.TDS_TRIO && typeof window.TDS_TRIO.getDragonInfo === 'function') ? window.TDS_TRIO.getDragonInfo() : null;
    const drName = (trioDr && trioDr.name) || state.dragon.name || 'Ignis';
    if (state.dragon.name !== drName) state.dragon.name = drName;
    const st = dragonStage(state.dragon.lvl);
    const isEggStage = trioDr ? (trioDr.stageIndex === 0) : (st.label === 'Ovo');
    const need = dragonXpNeed(state.dragon.lvl);
    if (!trioDr) {
      const db = document.createElement('div');
      db.className = 'ts-cr-box';
      const hdr = document.createElement('div');
      hdr.innerHTML = '<b>' + st.icon + ' ' + escapeHtml(drName) + ' · ' + st.label + ' (Nv. ' + state.dragon.lvl + ')</b>';
      db.appendChild(hdr);

      const bar = document.createElement('div');
      bar.className = 'ts-cr-bar';
      bar.innerHTML = '<div class="ts-cr-fill" style="width:' + Math.min(100, (state.dragon.xp / need) * 100) + '%;background:#ff8c3a;"></div>';
      db.appendChild(bar);
      const xpTxt = document.createElement('div');
      xpTxt.style.cssText = 'font-size:10.5px;color:#cbbba0;';
      xpTxt.textContent = isEggStage
        ? ('XP: ' + state.dragon.xp + '/' + need + ' · 🥚 Ainda no Ovo (eclode em Filhote)')
        : ('XP: ' + state.dragon.xp + '/' + need + ' · Dano do Sopro: ~' + Math.floor((90 + state.dragon.lvl * 22) * st.mult));
      db.appendChild(xpTxt);

      const nr = document.createElement('div');
      nr.className = 'ts-cr-row';
      const ni = document.createElement('input');
      ni.className = 'ts-cr-in'; ni.value = drName; ni.maxLength = 18;
      const nb = document.createElement('button');
      nb.type = 'button'; nb.className = 'ts-cr-btn alt sm'; nb.textContent = 'Renomear';
      nb.onclick = () => {
        const clean = (ni.value || '').trim().slice(0, 18);
        if (!clean) return;
        state.dragon.name = clean; saveState(); toast('Dragão renomeado!'); render();
      };
      nr.appendChild(ni); nr.appendChild(nb);
      db.appendChild(nr);

      const fr = document.createElement('div');
      fr.className = 'ts-cr-row';
      [['Comida (2k)', { food: 2000 }, 45], ['Ferro (1.5k)', { iron: 1500 }, 55], ['Ouro (800)', { gold: 800 }, 85]].forEach(([lbl, cost, xp]) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'ts-cr-btn sm'; b.style.flex = '1'; b.textContent = lbl + ' +' + xp + 'XP';
        b.onclick = () => {
          if (!spendPending(cost)) return;
          grantDragonXp(xp); addPassXp(12); saveState(); render();
        };
        fr.appendChild(b);
      });
      db.appendChild(fr);
      body.appendChild(db);
    }

    // Duelo Tático com Barra de Fúria
    const tb = document.createElement('div');
    tb.className = 'ts-cr-box';
    tb.innerHTML = isEggStage
      ? '<b>⚡ Duelo Tático (Habilidades Ativas)</b>'
      : '<b>⚡ Duelo Tático (Habilidades Ativas + Sopro)</b>';
    const heroes = getAllHeroes();
    if (!selectedHeroId && heroes.length) selectedHeroId = heroes[0].id;
    const hs = document.createElement('select');
    hs.className = 'ts-cr-in'; hs.style.width = '100%'; hs.style.marginTop = '6px';
    heroes.forEach((h) => {
      const o = document.createElement('option');
      o.value = h.id; o.textContent = h.icon + ' ' + h.name + ' (Nv.' + h.lvl + ' · ' + h.skill + ')';
      if (h.id === selectedHeroId) o.selected = true;
      hs.appendChild(o);
    });
    hs.onchange = () => { selectedHeroId = hs.value; };
    tb.appendChild(hs);
    if (isEggStage) {
      const eggNote = document.createElement('div');
      eggNote.style.cssText = 'font-size:10px;color:#cbd5e1;margin-top:4px;';
      eggNote.textContent = '🥚 Dragão ainda na fase Ovo — oculto no mapa e em combate até eclodir em Filhote.';
      tb.appendChild(eggNote);
    }

    if (!tac || tac.done) {
      const startB = document.createElement('button');
      startB.type = 'button'; startB.className = 'ts-cr-btn full'; startB.style.marginTop = '7px';
      startB.textContent = '⚔️ Enfrentar Campeão Sombrio (+Ouro & Frag.)';
      startB.onclick = () => {
        const ref = heroes.find((x) => x.id === selectedHeroId) || heroes[0];
        const pwr = Math.max(260, ref.hp + ref.atk * 3);
        startTactical('duel', 'Campeão Sombrio', pwr, () => {
          const g = Math.floor(700 * castleBonus().goldMult);
          addPending({ gold: g, shards: 7, dragonXp: 40 });
          toast('Vitória tática! +' + g + ' ouro, +7 frag., +40 XP ' + drName + '!');
        });
      };
      tb.appendChild(startB);
    }

    if (tac) {
      const stDiv = document.createElement('div');
      stDiv.style.marginTop = '8px';
      stDiv.innerHTML =
        '<div style="display:flex;justify-content:space-between;font-size:11px;"><b>' + tac.eName + '</b><span>' + tac.eHp + '/' + tac.eMax + '</span></div>' +
        '<div class="ts-cr-bar"><div class="ts-cr-fill" style="width:' + (tac.eHp / Math.max(1, tac.eMax)) * 100 + '%;background:#d64545;"></div></div>' +
        '<div style="display:flex;justify-content:space-between;font-size:11px;margin-top:4px;"><b>' + tac.hero.icon + ' ' + tac.hero.name + '</b><span>HP ' + tac.pHp + '/' + tac.pMax + ' · Fúria ' + tac.fury + '%</span></div>' +
        '<div class="ts-cr-bar"><div class="ts-cr-fill" style="width:' + (tac.pHp / Math.max(1, tac.pMax)) * 100 + '%;background:#5ca84f;"></div></div>' +
        '<div class="ts-cr-bar"><div class="ts-cr-fill" style="width:' + tac.fury + '%;background:#ffd95e;"></div></div>';
      tb.appendChild(stDiv);

      if (!tac.done) {
        const ar = document.createElement('div');
        ar.className = 'ts-cr-row';
        const atkB = document.createElement('button');
        atkB.type = 'button'; atkB.className = 'ts-cr-btn alt sm'; atkB.style.flex = '1'; atkB.textContent = '⚔️ Atacar';
        atkB.onclick = () => stepTactical(false, false);
        const skB = document.createElement('button');
        skB.type = 'button'; skB.className = 'ts-cr-btn sm'; skB.style.flex = '1';
        skB.disabled = tac.fury < 100; skB.textContent = '✨ ' + tac.hero.skill;
        skB.onclick = () => stepTactical(true, false);
        ar.appendChild(atkB); ar.appendChild(skB);
        if (!isEggStage) {
          const drB = document.createElement('button');
          drB.type = 'button'; drB.className = 'ts-cr-btn alt sm'; drB.style.flex = '1';
          drB.disabled = tac.fury < 30; drB.textContent = '🐉 Sopro';
          drB.onclick = () => stepTactical(false, true);
          ar.appendChild(drB);
        }
        tb.appendChild(ar);
      }

      const log = document.createElement('div');
      log.className = 'ts-cr-log';
      tac.log.slice(0, 10).forEach((ln) => { const d = document.createElement('div'); d.textContent = ln; log.appendChild(d); });
      tb.appendChild(log);
    }
    body.appendChild(tb);
  }

  function renderReino(body) {
    const save = readSave();
    const unlockedCastles = save && Array.isArray(save.unlockedCastles) ? save.unlockedCastles : ['fortaleza-real'];
    const eqId = getEquippedCastleId();

    const cb = document.createElement('div');
    cb.className = 'ts-cr-box';
    cb.innerHTML = '<b>🏰 Evolução & Bônus de Castelos</b>';
    unlockedCastles.forEach((cid) => {
      const m = CASTLE_META[cid] || { name: cid, icon: '🏰', perk: '+bônus geral' };
      const lv = Number(state.castleLvls[cid]) || 1;
      const gCost = lv * 1500;
      const row = document.createElement('div');
      row.className = 'ts-cr-row';
      row.style.cssText = 'justify-content:space-between;background:#120f17;padding:6px;border-radius:7px;border:1px solid ' + (cid === eqId ? '#f5d073' : 'transparent') + ';';
      const inf = document.createElement('div');
      inf.innerHTML = '<b>' + m.icon + ' ' + m.name + ' Nv.' + lv + '</b><div style="font-size:10px;color:#cbbba0;">' + m.perk + '</div>';
      const btns = document.createElement('div');
      btns.style.cssText = 'display:flex;gap:4px;';
      const eqB = document.createElement('button');
      eqB.type = 'button'; eqB.className = 'ts-cr-btn sm ' + (cid === eqId ? '' : 'alt');
      eqB.textContent = cid === eqId ? 'Em uso' : 'Equipar';
      eqB.disabled = cid === eqId;
      eqB.onclick = () => { state.pendingCastle = cid; saveState(); toast('Castelo selecionado! Toque em 💾 Aplicar.'); render(); };
      const upB = document.createElement('button');
      upB.type = 'button'; upB.className = 'ts-cr-btn alt sm';
      upB.disabled = lv >= 10; upB.textContent = lv >= 10 ? 'MAX' : '+1 (' + gCost + 'g)';
      upB.onclick = () => {
        if (!spendPending({ gold: gCost })) return;
        state.castleLvls[cid] = lv + 1; addPassXp(20); saveState(); render();
      };
      btns.appendChild(eqB); btns.appendChild(upB);
      row.appendChild(inf); row.appendChild(btns);
      cb.appendChild(row);
    });
    body.appendChild(cb);

    // Governadores & Territórios
    const tb = document.createElement('div');
    tb.className = 'ts-cr-box';
    tb.innerHTML = '<b>🗺️ Governadores nos Territórios</b>';
    const heroes = getAllHeroes();
    const terrs = save && save.territories ? Object.keys(save.territories) : Object.keys(TERR_META);

    terrs.forEach((tk) => {
      const m = TERR_META[tk] || { name: tk, icon: '📍', gHr: 250, sHr: 3 };
      const gov = state.governors[tk] || null;
      const box = document.createElement('div');
      box.style.cssText = 'background:#120f17;padding:7px;border-radius:7px;margin-top:6px;';
      const top = document.createElement('div');
      top.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:4px;';
      const ttl = document.createElement('span');
      const mins = gov ? Math.floor((Date.now() - gov.lastCollectAt) / 60000) : 0;
      ttl.innerHTML = '<b>' + m.icon + ' ' + m.name + '</b>' + (gov ? ' · ' + mins + 'm acum.' : ' · sem gov.');
      top.appendChild(ttl);

      if (gov && mins >= 5) {
        const col = document.createElement('button');
        col.type = 'button'; col.className = 'ts-cr-btn sm'; col.textContent = 'Coletar';
        col.onclick = () => {
          const capH = Math.min(24, mins / 60);
          const mult = castleBonus().terrMult * castleBonus().goldMult;
          const g = Math.max(25, Math.floor(capH * m.gHr * mult));
          const sh = Math.max(1, Math.floor(capH * m.sHr));
          gov.lastCollectAt = Date.now();
          addPending({ gold: g, shards: sh }); addPassXp(15);
          toast(m.name + ': +' + g + ' ouro, +' + sh + ' frag.!'); render();
        };
        top.appendChild(col);
      }
      box.appendChild(top);

      const selRow = document.createElement('div');
      selRow.className = 'ts-cr-row';
      const sel = document.createElement('select');
      sel.className = 'ts-cr-in';
      const opt0 = document.createElement('option'); opt0.value = ''; opt0.textContent = '-- Escolher Governador --';
      sel.appendChild(opt0);
      heroes.forEach((h) => {
        const o = document.createElement('option');
        o.value = h.id; o.textContent = h.icon + ' ' + h.name + ' (Nv.' + h.lvl + ')';
        if (gov && gov.heroId === h.id) o.selected = true;
        sel.appendChild(o);
      });
      sel.onchange = () => {
        if (!sel.value) delete state.governors[tk];
        else state.governors[tk] = { heroId: sel.value, lastCollectAt: Date.now() };
        saveState(); render();
      };
      selRow.appendChild(sel);
      box.appendChild(selRow);
      tb.appendChild(box);
    });

    // Rebelião periódica
    if (state.rebellion) {
      const rem = state.rebellion.nextAt - Date.now();
      const rb = document.createElement('div');
      rb.className = 'ts-cr-row';
      rb.style.cssText = 'justify-content:space-between;background:#2e1a1a;padding:7px;border-radius:7px;margin-top:8px;border:1px solid #c94e4e;';
      const tMeta = TERR_META[state.rebellion.terrKey] || TERR_META.bridge;
      rb.innerHTML = '<span>🔥 Rebelião em ' + tMeta.name + (rem > 0 ? ' (' + formatMMSS(rem) + ')' : ' — ATIVA!') + '</span>';
      if (rem <= 0) {
        const df = document.createElement('button');
        df.type = 'button'; df.className = 'ts-cr-btn sm'; df.textContent = 'Defender!';
        df.onclick = () => {
          state.rebellion = { terrKey: Object.keys(TERR_META)[Math.floor(Math.random() * 4)], nextAt: Date.now() + 20 * 60000 };
          addPending({ gold: 1200, shards: 10 }); addPassXp(30);
          toast('Rebelião contida! +1.200 ouro, +10 frag.!'); render();
        };
        rb.appendChild(df);
      }
      tb.appendChild(rb);
    }
    body.appendChild(tb);
  }

  function renderCla(body) {
    const c = state.clan;
    if (!c.id) {
      const bx = document.createElement('div');
      bx.className = 'ts-cr-box';
      bx.innerHTML = '<b>🛡️ Entre ou Funde um Clã</b><div style="font-size:10.5px;color:#cbbba0;margin:4px 0;">Libera ajuda nas expedições, Loja de Honra e Guerra Semanal (atualiza <code>clanId</code> ao aplicar).</div>';
      CLAN_PRESETS.forEach((p) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'ts-cr-btn alt full'; b.style.marginTop = '5px';
        b.textContent = p.tag + ' ' + p.name;
        b.onclick = () => {
          c.id = p.id; c.name = p.name; c.tag = p.tag;
          state.pendingClanId = p.id; saveState();
          toast('Você entrou em ' + p.name + '! Toque em 💾 Aplicar.'); render();
        };
        bx.appendChild(b);
      });
      const r = document.createElement('div');
      r.className = 'ts-cr-row';
      const ni = document.createElement('input'); ni.className = 'ts-cr-in'; ni.placeholder = 'Nome do seu Clã'; ni.maxLength = 22;
      const nb = document.createElement('button'); nb.type = 'button'; nb.className = 'ts-cr-btn sm'; nb.textContent = 'Fundar';
      nb.onclick = () => {
        const nm = (ni.value || '').trim();
        if (nm.length < 3) return;
        const id = nm.toLowerCase().replace(/[^a-z0-9]+/g, '-');
        c.id = id; c.name = nm; c.tag = '[' + nm.slice(0, 3).toUpperCase() + ']';
        state.pendingClanId = id; saveState(); toast('Clã fundado!'); render();
      };
      r.appendChild(ni); r.appendChild(nb); bx.appendChild(r);
      body.appendChild(bx);
      return;
    }

    const head = document.createElement('div');
    head.className = 'ts-cr-box';
    head.innerHTML = '<b>' + escapeHtml(c.tag + ' ' + c.name) + '</b> · 🏅 Honra: <b>' + c.honor + '</b>' +
      '<div style="font-size:10.5px;color:#cbbba0;margin-top:3px;">Aliados online: ' + CLAN_ALLIES.join(', ') + '</div>';
    const hr = document.createElement('div');
    hr.className = 'ts-cr-row';
    const helpB = document.createElement('button');
    helpB.type = 'button'; helpB.className = 'ts-cr-btn sm'; helpB.style.flex = '1';
    helpB.disabled = c.helpDate === todayStr();
    helpB.textContent = c.helpDate === todayStr() ? 'Ajuda usada hoje ✅' : '🤝 Pedir Ajuda (-15% exp.)';
    helpB.onclick = () => {
      c.helpDate = todayStr();
      state.expeditions.forEach((ex) => {
        const rem = Math.max(0, ex.endsAt - Date.now());
        ex.endsAt -= Math.floor(rem * 0.15);
      });
      saveState(); toast('Aliados aceleraram suas expedições em 15%!'); render();
    };
    const donB = document.createElement('button');
    donB.type = 'button'; donB.className = 'ts-cr-btn alt sm'; donB.style.flex = '1';
    donB.textContent = 'Doar 2k Comida (+30 Honra)';
    donB.onclick = () => {
      if (!spendPending({ food: 2000 })) return;
      c.honor += 30; c.warPts += 40; addPassXp(15); saveState();
      toast('Doação feita! +30 Honra e +40 pts Guerra!'); render();
    };
    hr.appendChild(helpB); hr.appendChild(donB); head.appendChild(hr);
    body.appendChild(head);

    // Guerra de Clãs Semanal
    const wb = document.createElement('div');
    wb.className = 'ts-cr-box';
    wb.innerHTML = '<b>⚔️ Guerra de Clãs (' + c.warWeek + ')</b><div style="font-size:11px;margin:4px 0;">Seu Clã: <b>' + c.warPts + ' pts</b> vs Rival: <b>' + c.rivalPts + ' pts</b></div>';
    const wr = document.createElement('div');
    wr.className = 'ts-cr-row';
    const fB = document.createElement('button');
    fB.type = 'button'; fB.className = 'ts-cr-btn sm'; fB.style.flex = '1'; fB.textContent = 'Batalhar (-500g → +80 pts)';
    fB.onclick = () => {
      if (!spendPending({ gold: 500 })) return;
      c.warPts += 80; c.honor += 25; addPassXp(25); saveState(); toast('+80 pontos na Guerra de Clãs!'); render();
    };
    const clB = document.createElement('button');
    clB.type = 'button'; clB.className = 'ts-cr-btn alt sm'; clB.style.flex = '1';
    clB.disabled = c.warPts < c.rivalPts || c.warClaimed === c.warWeek;
    clB.textContent = c.warClaimed === c.warWeek ? 'Baú Resgatado ✅' : 'Baú Vitória (ultrapasse rival)';
    clB.onclick = () => {
      c.warClaimed = c.warWeek;
      addPending({ gold: 6000, shards: 30, food: 8000, wood: 8000, stone: 8000, iron: 8000 });
      toast('Vitória semanal do Clã! +6.000 ouro e +30 frag.!'); render();
    };
    wr.appendChild(fB); wr.appendChild(clB); wb.appendChild(wr);
    body.appendChild(wb);

    // Loja de Honra
    const hb = document.createElement('div');
    hb.className = 'ts-cr-box';
    hb.innerHTML = '<b>🏅 Loja de Honra</b>';
    HONOR_SHOP.forEach((it) => {
      const row = document.createElement('div');
      row.className = 'ts-cr-row';
      row.style.justifyContent = 'space-between';
      row.innerHTML = '<span>' + it.label + '</span>';
      const bb = document.createElement('button');
      bb.type = 'button'; bb.className = 'ts-cr-btn alt sm';
      bb.textContent = it.cost + ' Honra';
      bb.onclick = () => {
        if (c.honor < it.cost) { toast('Honra insuficiente.', true); return; }
        c.honor -= it.cost;
        addPending({
          gold: it.gold || 0, shards: it.shards || 0, dragonXp: it.dragonXp || 0,
          food: it.res || 0, wood: it.res || 0, stone: it.res || 0, iron: it.res || 0
        });
        toast('Resgatado: ' + it.label + '!'); render();
      };
      row.appendChild(bb); hb.appendChild(row);
    });
    body.appendChild(hb);
  }

  function renderMercado(body) {
    const rates = getMarketRates();
    const gm = castleBonus().goldMult;
    const mb = document.createElement('div');
    mb.className = 'ts-cr-box';
    mb.innerHTML = '<b>⚖️ Bolsa Real (cotações mudam a cada 15 min)</b>';
    Object.keys(rates).forEach((k) => {
      const rt = rates[k];
      const arrow = rt.up ? '▲' : '▼';
      const color = rt.up ? '#7de073' : '#f28b82';
      const gold10k = Math.floor(10000 * rt.rate * gm);
      const row = document.createElement('div');
      row.className = 'ts-cr-row';
      row.style.cssText = 'justify-content:space-between;background:#120f17;padding:6px;border-radius:7px;';
      row.innerHTML = '<span>' + rt.label + ' <b style="color:' + color + ';">' + arrow + ' ' + rt.rate + 'g</b></span>';
      const btns = document.createElement('div');
      btns.style.cssText = 'display:flex;gap:4px;';
      const sg = document.createElement('button');
      sg.type = 'button'; sg.className = 'ts-cr-btn sm'; sg.textContent = '-10k → +' + gold10k + 'g';
      sg.onclick = () => {
        const c = {}; c[k] = 10000;
        if (!spendPending(c)) return;
        addPending({ gold: gold10k }); addPassXp(10); toast('Vendeu 10k ' + k + ' por ' + gold10k + ' ouro!'); render();
      };
      const sf = document.createElement('button');
      sf.type = 'button'; sf.className = 'ts-cr-btn alt sm'; sf.textContent = '-10k → +6f';
      sf.onclick = () => {
        const c = {}; c[k] = 10000;
        if (!spendPending(c)) return;
        addPending({ shards: 6 }); addPassXp(10); toast('Trocou 10k ' + k + ' por +6 fragmentos!'); render();
      };
      btns.appendChild(sg); btns.appendChild(sf); row.appendChild(btns);
      mb.appendChild(row);
    });
    body.appendChild(mb);

    // Bigorna de Precisão
    const ab = document.createElement('div');
    ab.className = 'ts-cr-box';
    ab.innerHTML = '<b>⚒️ Bigorna de Precisão (Mini-game da Forja)</b><div style="font-size:10.5px;color:#cbbba0;">Acerte a agulha na faixa dourada para forjar um item <b>Lendário</b> direto na Forja da Central!</div>';
    const track = document.createElement('div');
    track.className = 'ts-anvil-track';
    const needle = document.createElement('div');
    needle.className = 'ts-anvil-needle';
    needle.style.left = (anvilPos * 100) + '%';
    track.appendChild(needle);
    anvilEl = needle;
    ab.appendChild(track);

    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'ts-cr-btn full';
    if (!anvilRunning) {
      btn.textContent = '🔥 Aquecer Bigorna (600 ouro)';
      btn.onclick = startAnvil;
    } else {
      btn.textContent = '⚒️ BATER AGORA!';
      btn.style.background = '#ff9800';
      btn.onclick = hitAnvil;
    }
    ab.appendChild(btn);
    body.appendChild(ab);
  }

  function renderPasse(body) {
    // Trilha Sonora Medieval Procedural
    const mus = document.createElement('div');
    mus.className = 'ts-cr-box';
    mus.innerHTML = '<b>🎵 Trilha Sonora Medieval (Offline)</b>';
    const mr = document.createElement('div');
    mr.className = 'ts-cr-row';
    const mb = document.createElement('button');
    mb.type = 'button'; mb.className = 'ts-cr-btn sm';
    mb.textContent = state.music.playing ? '⏸ Pausar Música' : '▶️ Tocar Alaúde';
    mb.onclick = () => {
      if (state.music.playing) stopMusic();
      else startMusic();
      render();
    };
    const vol = document.createElement('input');
    vol.type = 'range'; vol.min = '0'; vol.max = '0.6'; vol.step = '0.02'; vol.value = String(state.music.vol);
    vol.style.flex = '1';
    vol.oninput = () => {
      state.music.vol = Number(vol.value);
      if (musicMaster) musicMaster.gain.value = state.music.vol;
      saveState();
    };
    mr.appendChild(mb); mr.appendChild(vol); mus.appendChild(mr);
    body.appendChild(mus);

    // Campanha "Crônicas do Rei"
    const cp = document.createElement('div');
    cp.className = 'ts-cr-box';
    const chIdx = state.campaign.chapter;
    cp.innerHTML = '<b>📜 Crônicas do Rei · Honra: ' + state.campaign.honor + '</b>';
    if (chIdx < CHAPTERS.length) {
      const ch = CHAPTERS[chIdx];
      const tx = document.createElement('div');
      tx.style.cssText = 'font-size:11px;margin:5px 0;color:#e4d6bb;';
      tx.innerHTML = '<b>' + ch.title + '</b><br>' + ch.text;
      cp.appendChild(tx);
      [ch.a, ch.b].forEach((opt) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'ts-cr-btn alt full sm'; b.style.marginTop = '4px';
        b.textContent = opt.label;
        b.onclick = () => {
          state.campaign.honor += opt.honor;
          state.campaign.chapter += 1;
          state.campaign.choices.push(opt.label);
          addPending({
            gold: opt.gold || 0, shards: opt.shards || 0, dragonXp: opt.dragonXp || 0,
            food: opt.res || 0, wood: opt.res || 0, stone: opt.res || 0, iron: opt.res || 0
          });
          addPassXp(50);
          toast('Capítulo concluído! +' + (opt.gold || 0) + ' ouro, +50 XP do Passe!');
          render();
        };
        cp.appendChild(b);
      });
    } else {
      const done = document.createElement('div');
      done.style.cssText = 'font-size:11px;color:#9be39b;margin-top:4px;';
      done.textContent = 'Todos os 6 capítulos concluídos! Alinhamento: ' + (state.campaign.honor >= 0 ? 'Rei Justo' : 'Tirano de Sangue') + '.';
      cp.appendChild(done);
    }
    body.appendChild(cp);

    // Passe de Temporada (30 dias, 20 níveis)
    const pb = document.createElement('div');
    pb.className = 'ts-cr-box';
    const curLvl = Math.min(20, Math.floor(state.pass.xp / 100));
    const vip = isVipPass();
    const daysLeft = Math.max(0, 30 - Math.floor((Date.now() - state.pass.seasonStart) / 86400000));
    pb.innerHTML = '<b>🏆 Passe de Temporada · Nv. ' + curLvl + '/20</b> <span style="font-size:10px;color:#cbbba0;">(' + daysLeft + ' dias · ' + state.pass.xp + ' XP)</span>' +
      '<div class="ts-cr-bar"><div class="ts-cr-fill" style="width:' + (state.pass.xp % 100) + '%;background:#c9a24b;"></div></div>';

    if (!vip) {
      const ub = document.createElement('button');
      ub.type = 'button'; ub.className = 'ts-cr-btn full sm'; ub.style.margin = '6px 0';
      ub.textContent = '👑 Ativar Trilha VIP (12.000 ouro ou Passe VIP da Loja)';
      ub.onclick = () => {
        if (!spendPending({ gold: 12000 })) return;
        state.pass.vipUnlocked = true; saveState(); toast('Trilha VIP desbloqueada!'); render();
      };
      pb.appendChild(ub);
    }

    PASS_REWARDS.forEach((pr) => {
      if (pr.lvl > curLvl + 2) return; // mostra próximos níveis sem poluir
      const freeDone = state.pass.claimedFree.indexOf(pr.lvl) !== -1;
      const vipDone = state.pass.claimedVip.indexOf(pr.lvl) !== -1;
      const reached = curLvl >= pr.lvl;
      const row = document.createElement('div');
      row.className = 'ts-cr-row';
      row.style.cssText = 'justify-content:space-between;background:#120f17;padding:5px 6px;border-radius:6px;';
      row.innerHTML = '<span style="font-size:10.5px;"><b>Nv.' + pr.lvl + '</b></span>';
      const fBtn = document.createElement('button');
      fBtn.type = 'button'; fBtn.className = 'ts-cr-btn alt sm';
      fBtn.disabled = !reached || freeDone;
      fBtn.textContent = freeDone ? 'Grátis ✅' : 'Grátis +' + pr.fGold + 'g';
      fBtn.onclick = () => {
        state.pass.claimedFree.push(pr.lvl);
        addPending({ gold: pr.fGold, food: pr.fRes, wood: pr.fRes, stone: pr.fRes, iron: pr.fRes, shards: pr.fShards });
        render();
      };
      const vBtn = document.createElement('button');
      vBtn.type = 'button'; vBtn.className = 'ts-cr-btn sm';
      vBtn.disabled = !reached || !vip || vipDone;
      vBtn.textContent = vipDone ? 'VIP ✅' : (vip ? 'VIP +' + pr.vGold + 'g' : 'VIP 🔒');
      vBtn.onclick = () => {
        state.pass.claimedVip.push(pr.lvl);
        addPending({ gold: pr.vGold, food: pr.vRes, wood: pr.vRes, stone: pr.vRes, iron: pr.vRes, shards: pr.vShards });
        render();
      };
      row.appendChild(fBtn); row.appendChild(vBtn);
      pb.appendChild(row);
    });
    body.appendChild(pb);
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function mount() {
    injectStyles();
    checkResets();

    openBtn = document.createElement('button');
    openBtn.id = 'ts-cr-btn';
    openBtn.type = 'button';
    openBtn.textContent = '📜 Crônicas';
    document.body.appendChild(openBtn);

    overlay = document.createElement('div');
    overlay.id = 'ts-cr-overlay';
    card = document.createElement('div');
    card.className = 'ts-cr-card';
    overlay.appendChild(card);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) { stopAnvil(); overlay.style.display = 'none'; } });
    document.body.appendChild(overlay);

    openBtn.addEventListener('click', () => {
      overlay.style.display = 'flex';
      render();
    });

    positionBtn();
    setTimeout(positionBtn, 450);
    window.addEventListener('resize', positionBtn);
    window.addEventListener('tds-dragon-updated', () => {
      if (overlay && overlay.style.display === 'flex' && tab === 'dragao') render();
    });
    setInterval(() => {
      if (overlay.style.display === 'flex' && (tab === 'herois' || tab === 'reino')) {
        // atualiza timers de expedições/rebelião sem fechar inputs
        if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
        render();
      }
    }, 5000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
