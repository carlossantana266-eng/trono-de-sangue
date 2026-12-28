(function () {
  const SAVE_KEY = 'trono_de_sangue_v2';
  const EXP_KEY = 'trono_expansao_v1';
  const SHOP_KEY = 'trono_loja_extra_v1';

  const EXCLUDE_BRANCH_RE = /^(buildings?|edificios?|construcoes?|constructs?|upgrades?|levels?|niveis?|heroes?|herois?|heróis|army|exercito|tropas?|troops?|inventory|inventario|items?|itens|shop|loja|stats?|estatisticas?|achievements?|conquistas?|missions?|missoes?|timers?|filas?|queues?|cooldowns?|settings?|config|meta|world|mundo|castles?|castelos?|alliance|alianca|ranking)$/i;
  const RES_BRANCH_RE = /^(resources?|recursos?|res|wallet|carteira|currencies)$/i;
  const BUILDING_OBJ_KEYS_RE = /^(level|lvl|nivel|nível|cost|custo|price|preco|prod|rate)$/i;
  const GOLD_EXACT_RE = /^(gold|ouro|coins?|moedas?|coroas?|crowns?)$/i;
  const GOLD_PRIORITY = ['gold', 'ouro', 'coins', 'moedas', 'coin', 'moeda', 'coroas', 'crowns'];
  const RES_EXACT_RE = /^(madeira|wood|lumber|pedra|stone|comida|food|grain|trigo|wheat|ferro|iron|ore|minerio|prata|silver)$/i;

  const BOSSES = [
    { name: 'Colosso de Obsidiana', icon: '🗿', hp: 2200, atk: 95 },
    { name: 'Dragão de Cinzas', icon: '🐉', hp: 2400, atk: 105 },
    { name: 'Rei Bárbaro', icon: '🪓', hp: 2000, atk: 112 },
    { name: 'Hidra do Pântano', icon: '🐍', hp: 2600, atk: 98 },
    { name: 'Cavaleiro Negro', icon: '🏇', hp: 2100, atk: 118 },
    { name: 'Golem de Ferro', icon: '🤖', hp: 2900, atk: 90 },
    { name: 'Lorde Vampiro', icon: '🦇', hp: 2500, atk: 115 }
  ];

  const SLOTS = [
    { id: 'weapon', label: 'Arma', icon: '⚔️' },
    { id: 'armor', label: 'Armadura', icon: '🛡️' },
    { id: 'helm', label: 'Elmo', icon: '⛑️' },
    { id: 'amulet', label: 'Amuleto', icon: '📿' }
  ];

  const ITEM_NAMES = {
    weapon: ['Espada', 'Machado', 'Lança', 'Lâmina', 'Alabarda'],
    armor: ['Cota', 'Peitoral', 'Couraça', 'Brigantina', 'Manto'],
    helm: ['Elmo', 'Coroa', 'Visor', 'Capuz', 'Barbuta'],
    amulet: ['Anel', 'Selo', 'Talismã', 'Relíquia', 'Medalho']
  };

  const ITEM_SUFFIX = {
    comum: ['de Ferro', 'Simples', 'do Soldado'],
    raro: ['de Aço Real', 'da Guarda', 'Templário'],
    epico: ['de Sangue', 'do Dragão', 'Sombrio'],
    lendario: ['Imperial', 'do Rei Imortal', 'de Valíria']
  };

  const RARITY_META = {
    comum: { label: 'Comum', mult: 1.0, color: '#cbbba0', shards: 2 },
    raro: { label: 'Raro', mult: 1.55, color: '#6cb6ff', shards: 5 },
    epico: { label: 'Épico', mult: 2.3, color: '#cf8bff', shards: 12 },
    lendario: { label: 'Lendário', mult: 3.4, color: '#ffe27a', shards: 28 }
  };

  const TECH_DEFS = [
    { id: 'eco', name: 'Economia Real', icon: '💰', max: 10, desc: '+15% ouro e recursos em toda a Central por nível', baseGold: 800, baseRes: 1200 },
    { id: 'war', name: 'Doutrina de Guerra', icon: '⚔️', max: 10, desc: '+18% ATK e +12% HP na Torre, Arena e Muralha por nível', baseGold: 900, baseRes: 1400 },
    { id: 'forge', name: 'Mestria da Forja', icon: '🔨', max: 10, desc: '+5% chance de item superior e +10% fragmentos ao reciclar', baseGold: 750, baseRes: 1000 }
  ];

  const RIVAL_NAMES = ['Lorde Valmir', 'Condessa Mara', 'Duque Garin', 'Barão Kaio', 'Lady Soraya', 'Marechal Dário', 'Príncipe Enzo', 'Cavaleira Lyra'];

  const origSetItem = Storage.prototype.setItem;

  function todayStr() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function defaultState() {
    return {
      pendingGold: 0,
      pendingRes: 0,
      shards: 15,
      goldPathOverride: null,
      towerFloor: 1,
      boss: { date: todayStr(), tries: 0, dmgDone: 0, defeated: false },
      items: [],
      equipped: { weapon: null, armor: null, helm: null, amulet: null },
      nextItemId: 1,
      tech: { eco: 0, war: 0, forge: 0 },
      arenaPts: 0,
      arenaChestDate: '',
      wallBest: 0,
      daily: { date: todayStr(), towerWins: 0, forgeCount: 0, wallPlayed: 0, arenaDuels: 0, claimed: [] }
    };
  }

  function loadState() {
    const def = defaultState();
    try {
      const raw = localStorage.getItem(EXP_KEY);
      if (!raw) return def;
      const p = JSON.parse(raw);
      return {
        pendingGold: Number(p.pendingGold) || 0,
        pendingRes: Number(p.pendingRes) || 0,
        shards: Math.max(0, Number(p.shards) || 0),
        goldPathOverride: Array.isArray(p.goldPathOverride) ? p.goldPathOverride : null,
        towerFloor: Math.max(1, Number(p.towerFloor) || 1),
        boss: Object.assign(def.boss, p.boss || {}),
        items: Array.isArray(p.items) ? p.items : [],
        equipped: Object.assign(def.equipped, p.equipped || {}),
        nextItemId: Math.max(1, Number(p.nextItemId) || 1),
        tech: Object.assign(def.tech, p.tech || {}),
        arenaPts: Math.max(0, Number(p.arenaPts) || 0),
        arenaChestDate: typeof p.arenaChestDate === 'string' ? p.arenaChestDate : '',
        wallBest: Math.max(0, Number(p.wallBest) || 0),
        daily: Object.assign(def.daily, p.daily || {})
      };
    } catch (_) {
      return def;
    }
  }

  const state = loadState();
  function saveState() {
    try { origSetItem.call(localStorage, EXP_KEY, JSON.stringify(state)); } catch (_) {}
  }

  function ensureDailyReset() {
    const t = todayStr();
    if (state.daily.date !== t) {
      state.daily = { date: t, towerWins: 0, forgeCount: 0, wallPlayed: 0, arenaDuels: 0, claimed: [] };
      saveState();
    }
    if (state.boss.date !== t) {
      state.boss = { date: t, tries: 0, dmgDone: 0, defeated: false };
      saveState();
    }
  }

  function readSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) { return null; }
  }

  function getByPath(obj, path) {
    let cur = obj;
    for (let i = 0; i < path.length; i++) {
      if (!cur || typeof cur !== 'object') return undefined;
      cur = cur[path[i]];
    }
    return cur;
  }

  function setByPath(obj, path, val) {
    let cur = obj;
    for (let i = 0; i < path.length - 1; i++) {
      if (!cur[path[i]] || typeof cur[path[i]] !== 'object') return false;
      cur = cur[path[i]];
    }
    cur[path[path.length - 1]] = Math.max(0, Math.floor(val));
    return true;
  }

  function looksLikeBuildingObj(obj) {
    const ks = Object.keys(obj || {});
    for (let i = 0; i < ks.length; i++) {
      if (BUILDING_OBJ_KEYS_RE.test(ks[i])) return true;
    }
    return false;
  }

  function walkNumbers(obj, prefix, depth, inRes, out) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj) || depth > 3) return out;
    if (depth > 0 && looksLikeBuildingObj(obj)) return out;
    const ks = Object.keys(obj);
    for (let i = 0; i < ks.length; i++) {
      const k = ks[i];
      if (EXCLUDE_BRANCH_RE.test(k)) continue;
      const v = obj[k];
      const p = prefix.concat(k);
      if (typeof v === 'number' && Number.isFinite(v)) {
        out.push({ path: p, leaf: k.toLowerCase(), dot: p.join('.'), value: v, inRes: inRes });
      } else if (v && typeof v === 'object' && !Array.isArray(v)) {
        walkNumbers(v, p, depth + 1, inRes || RES_BRANCH_RE.test(k), out);
      }
    }
    return out;
  }

  function detectFields(save) {
    if (!save) return { goldPath: null, resPaths: [], candidates: [] };
    const candidates = walkNumbers(save, [], 0, false, []);
    let goldPath = null;
    if (state.goldPathOverride && typeof getByPath(save, state.goldPathOverride) === 'number') {
      goldPath = state.goldPathOverride;
    } else {
      try {
        const shop = JSON.parse(localStorage.getItem(SHOP_KEY) || '{}');
        if (Array.isArray(shop.goldPathOverride) && typeof getByPath(save, shop.goldPathOverride) === 'number') {
          goldPath = shop.goldPathOverride;
        }
      } catch (_) {}
    }
    if (!goldPath) {
      const exact = candidates.filter((c) => GOLD_EXACT_RE.test(c.leaf));
      exact.sort((a, b) => {
        if (a.inRes !== b.inRes) return a.inRes ? -1 : 1;
        const ai = GOLD_PRIORITY.indexOf(a.leaf);
        const bi = GOLD_PRIORITY.indexOf(b.leaf);
        if (ai !== bi) return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
        return a.path.length - b.path.length;
      });
      if (exact.length) goldPath = exact[0].path;
    }
    const gDot = goldPath ? goldPath.join('.') : '';
    const resPaths = candidates.filter((c) => c.dot !== gDot && RES_EXACT_RE.test(c.leaf)).map((c) => c.path);
    return { goldPath, resPaths, candidates };
  }

  function getBalances() {
    const save = readSave();
    const f = detectFields(save);
    const saveGold = f.goldPath ? Math.floor(Number(getByPath(save, f.goldPath)) || 0) : 0;
    const resVals = f.resPaths.map((p) => Math.floor(Number(getByPath(save, p)) || 0));
    const minSaveRes = resVals.length ? Math.min.apply(null, resVals) : 0;
    return {
      hasGold: !!f.goldPath,
      hasRes: f.resPaths.length > 0,
      gold: Math.max(0, saveGold + state.pendingGold),
      res: Math.max(0, minSaveRes + state.pendingRes),
      fields: f,
      save: save
    };
  }

  function ecoMult() {
    return 1 + state.tech.eco * 0.15;
  }

  function addReward(goldAmt, resAmt, shardsAmt) {
    const mult = ecoMult();
    const g = Math.floor((goldAmt || 0) * mult);
    const r = Math.floor((resAmt || 0) * mult);
    const s = Math.floor((shardsAmt || 0) * (1 + state.tech.forge * 0.05));
    state.pendingGold += g;
    state.pendingRes += r;
    state.shards += s;
    saveState();
    return { g, r, s };
  }

  function spend(goldCost, resCost) {
    const b = getBalances();
    if (!b.hasGold && goldCost > 0) {
      toast('Campo de ouro não encontrado. Use ⚙ para ajustar.', true);
      return false;
    }
    if (b.gold < (goldCost || 0)) {
      toast('Ouro insuficiente (precisa ' + goldCost.toLocaleString('pt-BR') + ').', true);
      sfx('bad');
      return false;
    }
    if (resCost > 0 && b.hasRes && b.res < resCost) {
      toast('Recursos insuficientes (precisa ' + resCost.toLocaleString('pt-BR') + ' em cada).', true);
      sfx('bad');
      return false;
    }
    state.pendingGold -= Math.floor(goldCost || 0);
    if (b.hasRes && resCost > 0) state.pendingRes -= Math.floor(resCost);
    saveState();
    return true;
  }

  function applyPendingToKingdom() {
    const save = readSave();
    if (!save) {
      toast('Faça 1 ação no jogo primeiro.', true);
      return;
    }
    const f = detectFields(save);
    if (!f.goldPath && state.pendingGold !== 0) {
      toast('Configure o campo de ouro em ⚙ antes de aplicar.', true);
      return;
    }
    if (f.goldPath && state.pendingGold !== 0) {
      const curG = Number(getByPath(save, f.goldPath)) || 0;
      setByPath(save, f.goldPath, Math.max(0, curG + state.pendingGold));
    }
    if (f.resPaths.length && state.pendingRes !== 0) {
      for (let i = 0; i < f.resPaths.length; i++) {
        const curR = Number(getByPath(save, f.resPaths[i])) || 0;
        setByPath(save, f.resPaths[i], Math.max(0, curR + state.pendingRes));
      }
    }
    state.pendingGold = 0;
    state.pendingRes = 0;
    saveState();
    sfx('win');
    toast('Reino atualizado! Recarregando...');
    origSetItem.call(localStorage, SAVE_KEY, JSON.stringify(save));
    Storage.prototype.setItem = function (k, v) {
      if (this === localStorage && k === SAVE_KEY) return;
      return origSetItem.call(this, k, v);
    };
    setTimeout(() => location.reload(), 650);
  }

  // ===== Estatísticas combinadas (Forja + Academia + Torre + Heróis) =====
  function getHeroBonusPower(save) {
    if (!save) return 0;
    let sum = 0;
    const pool = save.heroes || save.herois || save.heróis || null;
    const addObj = (h) => {
      if (!h || typeof h !== 'object') return;
      const lvl = Number(h.level ?? h.nivel ?? h.nível ?? h.lvl ?? 0);
      if (Number.isFinite(lvl) && lvl > 0) sum += Math.min(lvl, 200) * 6;
    };
    if (Array.isArray(pool)) pool.forEach(addObj);
    else if (pool && typeof pool === 'object') {
      Object.keys(pool).forEach((k) => {
        if (typeof pool[k] === 'number') sum += Math.min(pool[k], 200) * 6;
        else addObj(pool[k]);
      });
    }
    return Math.min(sum, 2400);
  }

  function itemEffectiveStats(it) {
    const scale = 1 + ((it.lvl || 1) - 1) * 0.2;
    return {
      atk: Math.floor((it.atk || 0) * scale),
      def: Math.floor((it.def || 0) * scale),
      hp: Math.floor((it.hp || 0) * scale)
    };
  }

  function getPlayerStats() {
    let atk = 110 + (state.towerFloor - 1) * 4;
    let def = 25;
    let hp = 950 + (state.towerFloor - 1) * 18;
    const save = readSave();
    const hPow = getHeroBonusPower(save);
    atk += Math.floor(hPow * 0.14);
    hp += Math.floor(hPow * 0.9);
    SLOTS.forEach((sl) => {
      const id = state.equipped[sl.id];
      if (!id) return;
      const it = state.items.find((x) => x.id === id);
      if (!it) return;
      const st = itemEffectiveStats(it);
      atk += st.atk;
      def += st.def;
      hp += st.hp;
    });
    atk = Math.floor(atk * (1 + state.tech.war * 0.18));
    hp = Math.floor(hp * (1 + state.tech.war * 0.12));
    return { atk, def, hp, power: atk * 4 + def * 3 + Math.floor(hp * 0.4) };
  }

  function getDivision(pts) {
    if (pts >= 1500) return { name: 'Lenda', color: '#ffe27a', chestGold: 4500, chestRes: 9000, chestShards: 22 };
    if (pts >= 900) return { name: 'Platina IV', color: '#9cf5f0', chestGold: 2800, chestRes: 5500, chestShards: 15 };
    if (pts >= 500) return { name: 'Ouro III', color: '#f5d073', chestGold: 1800, chestRes: 3500, chestShards: 10 };
    if (pts >= 200) return { name: 'Prata II', color: '#d0d9e8', chestGold: 1100, chestRes: 2200, chestShards: 7 };
    return { name: 'Bronze I', color: '#d6a076', chestGold: 600, chestRes: 1200, chestShards: 4 };
  }

  // ===== Áudio leve offline =====
  function sfx(kind) {
    try {
      const ex = JSON.parse(localStorage.getItem('trono_extras_v1') || '{}');
      if (ex.sound === false) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      const t = ctx.currentTime;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      if (kind === 'hit') { o.type = 'triangle'; o.frequency.setValueAtTime(320, t); o.frequency.exponentialRampToValueAtTime(110, t + 0.08); }
      else if (kind === 'win') { o.type = 'sine'; o.frequency.setValueAtTime(660, t); o.frequency.exponentialRampToValueAtTime(1174, t + 0.22); }
      else if (kind === 'bad') { o.type = 'sawtooth'; o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(90, t + 0.16); }
      else { o.type = 'sine'; o.frequency.setValueAtTime(520, t); o.frequency.exponentialRampToValueAtTime(780, t + 0.09); }
      g.gain.setValueAtTime(0.06, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      o.connect(g); g.connect(ctx.destination);
      o.start(t); o.stop(t + 0.24);
      setTimeout(() => { try { ctx.close(); } catch (_) {} }, 320);
    } catch (_) {}
  }

  let toastTimer = null;
  function toast(msg, err) {
    let el = document.getElementById('ts-rx-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'ts-rx-toast';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.className = 'show' + (err ? ' err' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.className = ''; }, 2800);
  }

  // ===== Correção automática do rótulo "Pedreira 2" cortado no topo =====
  function fixClippedPedreira() {
    const all = document.querySelectorAll('div, span, button, label');
    for (let i = 0; i < all.length; i++) {
      const el = all[i];
      if (el.getAttribute('data-ts-pfix') === '1' || el.children.length > 2) continue;
      if (!/^Pedreira\s*\d+$/i.test((el.textContent || '').trim())) continue;
      let anc = el.parentElement;
      for (let d = 0; d < 4 && anc; d++) {
        const ov = getComputedStyle(anc).overflowY;
        if (ov === 'hidden' || ov === 'clip') {
          const er = el.getBoundingClientRect();
          const ar = anc.getBoundingClientRect();
          if (er.height > 0 && ar.height > 0 && er.top < ar.top + 8) {
            const shift = Math.ceil(ar.top + 12 - er.top);
            const cs = getComputedStyle(el);
            if (cs.position === 'absolute' && /px$/.test(cs.top)) {
              el.style.top = (parseFloat(cs.top) + shift) + 'px';
            } else {
              el.style.marginTop = shift + 'px';
            }
            el.setAttribute('data-ts-pfix', '1');
          }
          break;
        }
        anc = anc.parentElement;
      }
    }
  }

  // ===== Estado de UI =====
  let activeTab = 'torre';
  let towerMode = 'floor'; // 'floor' | 'boss'
  let settingsOpen = false;
  let battleTimer = null;
  let battleBusy = false;
  let battleLog = [];
  let battleState = null;

  // Mini-game Muralha
  let mgRunning = false;
  let mgRaf = 0;
  let mgState = null;

  function stopMinigame() {
    mgRunning = false;
    if (mgRaf) { cancelAnimationFrame(mgRaf); mgRaf = 0; }
  }

  function stopBattle() {
    if (battleTimer) { clearInterval(battleTimer); battleTimer = null; }
    battleBusy = false;
  }

  // ===== Lógica: Forja =====
  function rollRarity(epicPlus) {
    const r = Math.random();
    const boost = state.tech.forge * 0.025;
    if (epicPlus) {
      if (r < 0.15 + boost * 0.6) return 'lendario';
      if (r < 0.55 + boost * 0.5) return 'epico';
      return 'raro';
    }
    if (r < 0.04 + boost * 0.4) return 'lendario';
    if (r < 0.18 + boost * 0.7) return 'epico';
    if (r < 0.48 + boost) return 'raro';
    return 'comum';
  }

  function forgeItem(epicPlus) {
    if (epicPlus) {
      if (state.shards < 20) { toast('Precisa de 20 fragmentos.', true); sfx('bad'); return; }
      state.shards -= 20;
    } else if (!spend(500, 0)) {
      return;
    }
    const slotObj = SLOTS[Math.floor(Math.random() * SLOTS.length)];
    const rarity = rollRarity(epicPlus);
    const meta = RARITY_META[rarity];
    const baseName = ITEM_NAMES[slotObj.id][Math.floor(Math.random() * ITEM_NAMES[slotObj.id].length)];
    const suf = ITEM_SUFFIX[rarity][Math.floor(Math.random() * ITEM_SUFFIX[rarity].length)];
    const pMult = 1 + (state.towerFloor - 1) * 0.06;
    const it = {
      id: state.nextItemId++,
      slot: slotObj.id,
      rarity: rarity,
      lvl: 1,
      name: baseName + ' ' + suf,
      atk: slotObj.id === 'weapon' ? Math.round((32 + Math.random() * 14) * meta.mult * pMult) : (slotObj.id === 'amulet' ? Math.round((14 + Math.random() * 8) * meta.mult * pMult) : 0),
      def: (slotObj.id === 'armor' || slotObj.id === 'helm') ? Math.round((10 + Math.random() * 6) * meta.mult * pMult) : Math.round((4 + Math.random() * 3) * meta.mult),
      hp: (slotObj.id === 'armor' || slotObj.id === 'helm' || slotObj.id === 'amulet') ? Math.round((140 + Math.random() * 60) * meta.mult * pMult) : 0
    };
    state.items.unshift(it);
    state.daily.forgeCount += 1;
    saveState();
    sfx('win');
    toast('Forjou [' + meta.label + '] ' + it.name + '!');
    render();
  }

  function recycleItem(id) {
    const idx = state.items.findIndex((x) => x.id === id);
    if (idx === -1) return;
    const it = state.items[idx];
    if (state.equipped[it.slot] === it.id) {
      toast('Desequipe o item antes de reciclar.', true);
      return;
    }
    const base = RARITY_META[it.rarity].shards + Math.max(0, (it.lvl || 1) - 1) * 2;
    const gained = Math.max(1, Math.floor(base * (1 + state.tech.forge * 0.1)));
    state.items.splice(idx, 1);
    state.shards += gained;
    saveState();
    sfx('tap');
    toast('Reciclado: +' + gained + ' fragmentos.');
    render();
  }

  // ===== Lógica: Torre / Chefe Diário =====
  function getEnemySpec() {
    if (towerMode === 'boss') {
      const b = BOSSES[new Date().getDay()];
      const maxHp = Math.floor(b.hp * (1 + state.tech.war * 0.08 + state.towerFloor * 0.04));
      return {
        name: b.name,
        icon: b.icon,
        maxHp: maxHp,
        hp: Math.max(0, maxHp - state.boss.dmgDone),
        atk: b.atk + state.towerFloor * 3,
        isBoss: true
      };
    }
    const fl = state.towerFloor;
    const maxHp = Math.floor(520 * Math.pow(1.22, fl - 1));
    return {
      name: 'Guardião · Andar ' + fl,
      icon: fl % 5 === 0 ? '👹' : '🛡️',
      maxHp: maxHp,
      hp: maxHp,
      atk: Math.floor(55 * Math.pow(1.17, fl - 1)),
      isBoss: false
    };
  }

  function startBattle() {
    if (battleBusy) return;
    ensureDailyReset();
    if (towerMode === 'boss') {
      if (state.boss.defeated) { toast('Chefe de hoje já foi derrotado!', true); return; }
      if (state.boss.tries >= 3) { toast('Limite de 3 ataques diários atingido.', true); return; }
    }
    const ps = getPlayerStats();
    const en = getEnemySpec();
    battleBusy = true;
    battleLog = ['Batalha iniciada contra ' + en.name + '!'];
    battleState = { pHp: ps.hp, pMax: ps.hp, eHp: en.hp, eMax: en.maxHp, enName: en.name, enIcon: en.icon, round: 0, dmgDealt: 0, isBoss: en.isBoss };
    if (en.isBoss) state.boss.tries += 1;
    saveState();
    render();

    battleTimer = setInterval(() => {
      if (!battleState) { stopBattle(); return; }
      battleState.round += 1;
      const crit = Math.random() < 0.22;
      const pDmg = Math.max(15, Math.floor(ps.atk * (crit ? 1.75 : 0.9 + Math.random() * 0.25)));
      battleState.eHp = Math.max(0, battleState.eHp - pDmg);
      battleState.dmgDealt += pDmg;
      battleLog.unshift('R' + battleState.round + ': Você causou ' + pDmg + (crit ? ' CRÍTICO!' : ' dano.'));

      if (battleState.eHp <= 0) {
        stopBattle();
        if (battleState.isBoss) {
          state.boss.dmgDone += battleState.dmgDealt;
          state.boss.defeated = true;
          const rw = addReward(2400, 4800, 16);
          state.daily.towerWins += 1;
          battleLog.unshift('VITÓRIA! +' + rw.g + ' ouro, +' + rw.r + ' rec, +' + rw.s + ' frag.');
        } else {
          const rw = addReward(260 + state.towerFloor * 95, 500 + state.towerFloor * 140, 3 + Math.floor(state.towerFloor / 3));
          state.towerFloor += 1;
          state.daily.towerWins += 1;
          battleLog.unshift('VITÓRIA! Andar liberado! +' + rw.g + ' ouro, +' + rw.r + ' rec, +' + rw.s + ' frag.');
        }
        sfx('win');
        saveState();
        render();
        return;
      }

      const eDmg = Math.max(12, Math.floor(en.atk * (0.85 + Math.random() * 0.3) - ps.def * 0.45));
      battleState.pHp = Math.max(0, battleState.pHp - eDmg);
      battleLog.unshift('R' + battleState.round + ': ' + en.name + ' causou ' + eDmg + ' dano.');
      sfx('hit');

      if (battleState.pHp <= 0 || battleState.round >= 10) {
        stopBattle();
        if (battleState.isBoss) {
          state.boss.dmgDone += battleState.dmgDealt;
          const rw = addReward(280 + Math.floor(battleState.dmgDealt * 0.25), 400, 4);
          battleLog.unshift('Fim do turno! Dano salvo. +' + rw.g + ' ouro, +' + rw.s + ' frag.');
        } else {
          battleLog.unshift('Derrota! Melhore equipamentos na Forja ou Academia.');
          sfx('bad');
        }
        saveState();
      }
      render();
    }, 340);
  }

  // ===== Lógica: Arena =====
  function getRivals() {
    const ps = getPlayerStats();
    const out = [];
    for (let i = 0; i < 3; i++) {
      const seed = (new Date().getDate() + i * 3 + Math.floor(state.arenaPts / 100)) % RIVAL_NAMES.length;
      const mult = i === 0 ? 0.85 : i === 1 ? 1.05 : 1.25;
      out.push({
        name: RIVAL_NAMES[seed],
        power: Math.floor(ps.power * mult),
        pts: i === 0 ? 18 : i === 1 ? 30 : 48,
        gold: i === 0 ? 300 : i === 1 ? 550 : 950,
        shards: i === 0 ? 2 : i === 1 ? 4 : 7
      });
    }
    return out;
  }

  function fightRival(r) {
    ensureDailyReset();
    const ps = getPlayerStats();
    const myRoll = ps.power * (0.85 + Math.random() * 0.35);
    const rvRoll = r.power * (0.85 + Math.random() * 0.35);
    state.daily.arenaDuels += 1;
    if (myRoll >= rvRoll) {
      state.arenaPts += r.pts;
      const rw = addReward(r.gold, r.gold * 2, r.shards);
      sfx('win');
      toast('Vitória vs ' + r.name + '! +' + r.pts + ' pts, +' + rw.g + ' ouro, +' + rw.s + ' frag.');
    } else {
      state.arenaPts = Math.max(0, state.arenaPts - 10);
      saveState();
      sfx('bad');
      toast('Derrota vs ' + r.name + ' (-10 pts). Evolua na Forja!', true);
    }
    render();
  }

  // ===== Estilos =====
  function injectStyles() {
    const css = document.createElement('style');
    css.textContent = `
      #ts-rx-btn {
        position: fixed; bottom: var(--ts-dock-bottom, 74px); right: 98px; z-index: 999990;
        background: rgba(58,28,18,.95); color: #ffe27a; border: 1px solid #d49642;
        border-radius: 9px; padding: 6px 10px; font: 700 11px/1 system-ui, sans-serif;
        min-height: 28px; cursor: pointer; box-shadow: 0 3px 10px rgba(0,0,0,.55);
      }
      #ts-rx-overlay {
        position: fixed; inset: 0; z-index: 999998; background: rgba(0,0,0,.78);
        display: none; align-items: center; justify-content: center; padding: 10px; box-sizing: border-box;
      }
      .ts-rx-card {
        width: 100%; max-width: 400px; max-height: 88vh; overflow-y: auto;
        background: #17120e; color: #f0e6d2; border: 1px solid #c9a24b;
        border-radius: 14px; padding: 12px; box-sizing: border-box;
        font: 13px/1.35 system-ui, sans-serif; box-shadow: 0 12px 32px rgba(0,0,0,.8);
      }
      .ts-rx-head {
        display: flex; justify-content: space-between; align-items: center;
        border-bottom: 1px solid #3c2f20; padding-bottom: 7px; margin-bottom: 8px;
      }
      .ts-rx-head h3 { margin: 0; color: #f5d073; font-size: 15px; }
      .ts-rx-resbar {
        display: flex; flex-wrap: wrap; gap: 6px; font-size: 11px; margin-bottom: 8px;
        background: #231b14; border: 1px solid #453522; border-radius: 8px; padding: 6px 8px;
        justify-content: space-between; align-items: center;
      }
      .ts-rx-syncbar {
        display: flex; justify-content: space-between; align-items: center; gap: 8px;
        background: #29361f; border: 1px solid #76b859; border-radius: 8px; padding: 7px 9px;
        margin-bottom: 8px; font-size: 11px; color: #dcffcb;
      }
      .ts-rx-tabs { display: grid; grid-template-columns: repeat(5, 1fr); gap: 4px; margin-bottom: 10px; }
      .ts-rx-tab {
        background: #261d15; color: #cbbba0; border: 1px solid #4b3a27;
        border-radius: 7px; padding: 7px 2px; font: 700 10px/1 system-ui, sans-serif; cursor: pointer;
      }
      .ts-rx-tab.active { background: #c9a24b; color: #17120e; border-color: #ffe27a; }
      .ts-rx-btn {
        background: #c9a24b; color: #17120e; border: 1px solid #ffe27a; border-radius: 8px;
        padding: 8px 10px; font: 700 12px/1 system-ui, sans-serif; cursor: pointer;
        min-height: 34px; box-sizing: border-box;
      }
      .ts-rx-btn.alt { background: #2c2218; color: #f5d073; border-color: #7b602d; }
      .ts-rx-btn.full { width: 100%; }
      .ts-rx-btn.sm { padding: 5px 8px; min-height: 28px; font-size: 11px; }
      .ts-rx-btn:disabled { opacity: .45; cursor: default; }
      .ts-rx-box {
        background: #221a13; border: 1px solid #413221; border-radius: 10px; padding: 9px; margin-bottom: 8px;
      }
      .ts-rx-row { display: flex; gap: 6px; align-items: center; }
      .ts-rx-hpbar { width: 100%; height: 10px; background: #140f0b; border-radius: 6px; overflow: hidden; margin: 4px 0; border: 1px solid #4a3a28; }
      .ts-rx-hpfill { height: 100%; transition: width .25s ease; }
      .ts-rx-log {
        max-height: 115px; overflow-y: auto; background: #140f0b; border: 1px solid #3c2f20;
        border-radius: 7px; padding: 6px 8px; font-size: 11px; color: #d8c8ae; margin-top: 8px;
      }
      .ts-rx-slots { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-bottom: 8px; }
      .ts-rx-slot { background: #1b140e; border: 1px solid #483724; border-radius: 8px; padding: 6px; font-size: 11px; }
      .ts-rx-item {
        display: flex; justify-content: space-between; align-items: center; gap: 6px;
        background: #1b140e; border: 1px solid #3e3121; border-radius: 8px; padding: 7px; margin-top: 6px; font-size: 11px;
      }
      #ts-mg-field {
        position: relative; width: 100%; height: 250px; overflow: hidden;
        background: linear-gradient(180deg, #1b2233 0%, #271e17 82%, #4a3624 83%, #332518 100%);
        border: 1px solid #c9a24b; border-radius: 10px; touch-action: none; user-select: none;
      }
      .ts-mg-enemy {
        position: absolute; width: 42px; height: 42px; display: flex; flex-direction: column;
        align-items: center; justify-content: center; font-size: 22px; cursor: pointer;
        border-radius: 50%; background: rgba(0,0,0,.35); border: 1px solid rgba(255,215,120,.45);
        transform: translate(-50%, -50%);
      }
      .ts-mg-hp { font-size: 9px; color: #ffe27a; line-height: 1; font-weight: 800; }
      #ts-rx-toast {
        position: fixed; top: 18px; left: 50%; transform: translateX(-50%);
        z-index: 1000005; background: #231a12; color: #f5d073; border: 1px solid #c9a24b;
        border-radius: 10px; padding: 9px 14px; font: 700 12px/1.3 system-ui, sans-serif;
        opacity: 0; pointer-events: none; transition: opacity .25s; max-width: 90vw; text-align: center;
      }
      #ts-rx-toast.show { opacity: 1; }
      #ts-rx-toast.err { border-color: #e05a5a; color: #ffd4d4; background: #331919; }
    `;
    document.head.appendChild(css);
  }

  let hubBtn = null;
  let overlay = null;
  let card = null;

  function positionHubBtn() {
    if (!hubBtn) return;
    const exBtn = document.getElementById('ts-extras-btn');
    if (exBtn) {
      const r = exBtn.getBoundingClientRect();
      if (r.width > 10) {
        hubBtn.style.right = Math.ceil(window.innerWidth - r.left + 6) + 'px';
        hubBtn.style.bottom = Math.ceil(window.innerHeight - r.bottom) + 'px';
        return;
      }
    }
    hubBtn.style.right = '98px';
  }

  function render() {
    if (!card || overlay.style.display !== 'flex') return;
    ensureDailyReset();
    const bal = getBalances();
    const ps = getPlayerStats();

    card.textContent = '';

    // Cabeçalho
    const head = document.createElement('div');
    head.className = 'ts-rx-head';
    head.innerHTML = '<h3>⚔️ Central do Reino</h3>';
    const hRight = document.createElement('div');
    hRight.style.cssText = 'display:flex;gap:5px;align-items:center;';
    const cfgB = document.createElement('button');
    cfgB.type = 'button'; cfgB.className = 'ts-rx-btn alt sm'; cfgB.textContent = '⚙';
    cfgB.onclick = () => { settingsOpen = !settingsOpen; render(); };
    const clsB = document.createElement('button');
    clsB.type = 'button'; clsB.className = 'ts-rx-btn alt sm'; clsB.textContent = '✕';
    clsB.onclick = () => { stopMinigame(); overlay.style.display = 'none'; };
    hRight.appendChild(cfgB); hRight.appendChild(clsB);
    head.appendChild(hRight);
    card.appendChild(head);

    // Barra de saldo
    const rb = document.createElement('div');
    rb.className = 'ts-rx-resbar';
    rb.innerHTML =
      '<span>🪙 <b>' + bal.gold.toLocaleString('pt-BR') + '</b></span>' +
      '<span>🧩 <b>' + state.shards + '</b> frag.</span>' +
      '<span>⚡ <b>' + ps.power.toLocaleString('pt-BR') + '</b></span>';
    card.appendChild(rb);

    if (settingsOpen && bal.save) {
      const box = document.createElement('div');
      box.className = 'ts-rx-box';
      box.innerHTML = '<div style="font-size:11px;color:#cbbba0;margin-bottom:4px;">Confirmar campo de ouro real (sem prédios):</div>';
      const sel = document.createElement('select');
      sel.style.cssText = 'width:100%;background:#140f0b;color:#f0e6d2;border:1px solid #6e5629;border-radius:6px;padding:6px;font-size:12px;';
      bal.fields.candidates.forEach((c) => {
        const opt = document.createElement('option');
        opt.value = JSON.stringify(c.path);
        opt.textContent = c.dot + ' (' + Math.floor(c.value).toLocaleString('pt-BR') + ')';
        if (bal.fields.goldPath && c.dot === bal.fields.goldPath.join('.')) opt.selected = true;
        sel.appendChild(opt);
      });
      sel.onchange = () => {
        state.goldPathOverride = JSON.parse(sel.value);
        saveState(); toast('Campo de ouro atualizado!'); render();
      };
      box.appendChild(sel);
      card.appendChild(box);
    }

    // Barra de sincronização com o save do jogo
    if (state.pendingGold !== 0 || state.pendingRes !== 0) {
      const sb = document.createElement('div');
      sb.className = 'ts-rx-syncbar';
      const gTxt = (state.pendingGold >= 0 ? '+' : '') + state.pendingGold.toLocaleString('pt-BR');
      const rTxt = (state.pendingRes >= 0 ? '+' : '') + state.pendingRes.toLocaleString('pt-BR');
      const sp = document.createElement('span');
      sp.textContent = 'Pendente: ' + gTxt + ' ouro · ' + rTxt + ' rec.';
      const ab = document.createElement('button');
      ab.type = 'button'; ab.className = 'ts-rx-btn sm'; ab.textContent = '💾 Aplicar';
      ab.onclick = applyPendingToKingdom;
      sb.appendChild(sp); sb.appendChild(ab);
      card.appendChild(sb);
    }

    // Abas
    const tabs = document.createElement('div');
    tabs.className = 'ts-rx-tabs';
    [['torre', '🗼 Torre'], ['forja', '🔨 Forja'], ['muralha', '🧱 Muralha'], ['arena', '⚔️ Arena'], ['academia', '📚 Acad.']].forEach(([id, lbl]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ts-rx-tab' + (activeTab === id ? ' active' : '');
      b.textContent = lbl;
      b.onclick = () => { stopMinigame(); activeTab = id; render(); };
      tabs.appendChild(b);
    });
    card.appendChild(tabs);

    const body = document.createElement('div');
    if (activeTab === 'torre') renderTorre(body, ps);
    else if (activeTab === 'forja') renderForja(body);
    else if (activeTab === 'muralha') renderMuralha(body, ps);
    else if (activeTab === 'arena') renderArena(body, ps);
    else renderAcademia(body, bal);
    card.appendChild(body);
  }

  function renderTorre(body, ps) {
    const modeRow = document.createElement('div');
    modeRow.className = 'ts-rx-row';
    modeRow.style.marginBottom = '8px';
    [['floor', '🗼 Torre (Andar ' + state.towerFloor + ')'], ['boss', '🐉 Chefe (' + state.boss.tries + '/3)']].forEach(([m, lbl]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ts-rx-btn sm ' + (towerMode === m ? '' : 'alt');
      b.style.flex = '1';
      b.textContent = lbl;
      b.disabled = battleBusy;
      b.onclick = () => { towerMode = m; battleState = null; render(); };
      modeRow.appendChild(b);
    });
    body.appendChild(modeRow);

    const en = getEnemySpec();
    const pHp = battleState ? battleState.pHp : ps.hp;
    const pMax = battleState ? battleState.pMax : ps.hp;
    const eHp = battleState ? battleState.eHp : en.hp;
    const eMax = battleState ? battleState.eMax : en.maxHp;

    const box = document.createElement('div');
    box.className = 'ts-rx-box';
    box.innerHTML =
      '<div style="display:flex;justify-content:space-between;font-size:12px;"><b>' + en.icon + ' ' + en.name + '</b><span>' + eHp + ' / ' + eMax + '</span></div>' +
      '<div class="ts-rx-hpbar"><div class="ts-rx-hpfill" style="width:' + Math.max(0, (eHp / Math.max(1, eMax)) * 100) + '%;background:#d64545;"></div></div>' +
      '<div style="display:flex;justify-content:space-between;font-size:12px;margin-top:8px;"><b>🛡️ Seu Herói (ATK ' + ps.atk + ' · DEF ' + ps.def + ')</b><span>' + pHp + ' / ' + pMax + '</span></div>' +
      '<div class="ts-rx-hpbar"><div class="ts-rx-hpfill" style="width:' + Math.max(0, (pHp / Math.max(1, pMax)) * 100) + '%;background:#5ca84f;"></div></div>';

    const fBtn = document.createElement('button');
    fBtn.type = 'button'; fBtn.className = 'ts-rx-btn full'; fBtn.style.marginTop = '8px';
    fBtn.disabled = battleBusy || (en.isBoss && (state.boss.defeated || state.boss.tries >= 3));
    fBtn.textContent = battleBusy ? 'Combate em andamento...' : (en.isBoss && state.boss.defeated ? 'Chefe derrotado hoje ✅' : '⚔️ Atacar');
    fBtn.onclick = startBattle;
    box.appendChild(fBtn);

    if (battleLog.length) {
      const log = document.createElement('div');
      log.className = 'ts-rx-log';
      battleLog.slice(0, 14).forEach((ln) => {
        const d = document.createElement('div');
        d.textContent = ln;
        log.appendChild(d);
      });
      box.appendChild(log);
    }
    body.appendChild(box);
  }

  function renderForja(body) {
    const slots = document.createElement('div');
    slots.className = 'ts-rx-slots';
    SLOTS.forEach((sl) => {
      const d = document.createElement('div');
      d.className = 'ts-rx-slot';
      const it = state.items.find((x) => x.id === state.equipped[sl.id]);
      if (it) {
        const st = itemEffectiveStats(it);
        d.innerHTML = '<b>' + sl.icon + ' ' + sl.label + '</b><br><span style="color:' + RARITY_META[it.rarity].color + ';">' + it.name + ' (+' + (it.lvl || 1) + ')</span><br>ATK ' + st.atk + ' · DEF ' + st.def + ' · HP ' + st.hp;
      } else {
        d.innerHTML = '<b>' + sl.icon + ' ' + sl.label + '</b><br><span style="color:#8f7d64;">Vazio</span>';
      }
      slots.appendChild(d);
    });
    body.appendChild(slots);

    const acts = document.createElement('div');
    acts.className = 'ts-rx-row';
    acts.style.marginBottom = '8px';
    const b1 = document.createElement('button');
    b1.type = 'button'; b1.className = 'ts-rx-btn'; b1.style.flex = '1';
    b1.textContent = '🔨 Forjar (500 ouro)';
    b1.onclick = () => forgeItem(false);
    const b2 = document.createElement('button');
    b2.type = 'button'; b2.className = 'ts-rx-btn alt'; b2.style.flex = '1';
    b2.textContent = '✨ Raro+ (20 frag.)';
    b2.onclick = () => forgeItem(true);
    acts.appendChild(b1); acts.appendChild(b2);
    body.appendChild(acts);

    const bulkB = document.createElement('button');
    bulkB.type = 'button'; bulkB.className = 'ts-rx-btn alt full sm';
    bulkB.textContent = '♻️ Reciclar todos Comuns não equipados';
    bulkB.onclick = () => {
      const keep = [];
      let gained = 0; let cnt = 0;
      state.items.forEach((it) => {
        if (it.rarity === 'comum' && state.equipped[it.slot] !== it.id) {
          gained += Math.max(1, Math.floor((RARITY_META.comum.shards + ((it.lvl || 1) - 1) * 2) * (1 + state.tech.forge * 0.1)));
          cnt++;
        } else keep.push(it);
      });
      if (!cnt) { toast('Nenhum item comum sobrando.'); return; }
      state.items = keep; state.shards += gained; saveState();
      toast('Reciclados ' + cnt + ' itens (+' + gained + ' frag.)'); render();
    };
    body.appendChild(bulkB);

    const inv = document.createElement('div');
    inv.style.marginTop = '8px';
    if (!state.items.length) {
      inv.innerHTML = '<div style="font-size:12px;color:#b9a78c;text-align:center;padding:12px;">Nenhum equipamento forjado ainda.</div>';
    }
    state.items.slice(0, 30).forEach((it) => {
      const eq = state.equipped[it.slot] === it.id;
      const st = itemEffectiveStats(it);
      const upCost = 6 + (it.lvl || 1) * 4;
      const row = document.createElement('div');
      row.className = 'ts-rx-item';
      row.style.borderColor = eq ? '#76b859' : '#3e3121';
      const info = document.createElement('div');
      info.style.flex = '1';
      info.innerHTML = '<b style="color:' + RARITY_META[it.rarity].color + ';">' + it.name + ' Nv.' + (it.lvl || 1) + '</b><br>' +
        '<span>ATK ' + st.atk + ' · DEF ' + st.def + ' · HP ' + st.hp + '</span>';
      const btns = document.createElement('div');
      btns.style.cssText = 'display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end;';
      const eqB = document.createElement('button');
      eqB.type = 'button'; eqB.className = 'ts-rx-btn sm ' + (eq ? 'alt' : '');
      eqB.textContent = eq ? 'Tirar' : 'Usar';
      eqB.onclick = () => { state.equipped[it.slot] = eq ? null : it.id; saveState(); render(); };
      const upB = document.createElement('button');
      upB.type = 'button'; upB.className = 'ts-rx-btn alt sm';
      upB.disabled = (it.lvl || 1) >= 10;
      upB.textContent = (it.lvl || 1) >= 10 ? 'MAX' : '+1 (' + upCost + 'f)';
      upB.onclick = () => {
        if (state.shards < upCost) { toast('Precisa de ' + upCost + ' fragmentos.', true); return; }
        state.shards -= upCost; it.lvl = (it.lvl || 1) + 1; saveState(); sfx('win'); render();
      };
      btns.appendChild(eqB); btns.appendChild(upB);
      if (!eq) {
        const recB = document.createElement('button');
        recB.type = 'button'; recB.className = 'ts-rx-btn alt sm'; recB.textContent = '♻️';
        recB.onclick = () => recycleItem(it.id);
        btns.appendChild(recB);
      }
      row.appendChild(info); row.appendChild(btns);
      inv.appendChild(row);
    });
    body.appendChild(inv);
  }

  function renderMuralha(body, ps) {
    const hud = document.createElement('div');
    hud.id = 'ts-mg-hud';
    hud.style.cssText = 'display:flex;justify-content:space-between;font-size:12px;margin-bottom:6px;color:#ffe27a;';
    hud.innerHTML = '<span>⏱ 30s</span><span>❤️ 100</span><span>🔥 x1</span><span>🎯 0 (Rec: ' + state.wallBest + ')</span>';
    body.appendChild(hud);

    const field = document.createElement('div');
    field.id = 'ts-mg-field';
    body.appendChild(field);

    const ctrl = document.createElement('button');
    ctrl.type = 'button'; ctrl.className = 'ts-rx-btn full'; ctrl.style.marginTop = '8px';
    ctrl.textContent = mgRunning ? 'Defenda a Muralha!' : '▶️ Iniciar Defesa (30s)';
    ctrl.disabled = mgRunning;
    ctrl.onclick = () => beginMinigame(field, hud, ctrl, ps);
    body.appendChild(ctrl);

    const tip = document.createElement('div');
    tip.style.cssText = 'font-size:11px;color:#cbbba0;margin-top:6px;';
    tip.textContent = 'Toque nos invasores antes que alcancem a muralha. Quanto mais alto seu ATK na Forja/Academia, mais fácil derrubar Trolls (👹)!';
    body.appendChild(tip);
  }

  function beginMinigame(field, hud, ctrl, ps) {
    stopMinigame();
    field.textContent = '';
    mgRunning = true;
    ctrl.disabled = true;
    ctrl.textContent = 'Defenda a Muralha!';
    mgState = {
      timeLeft: 30,
      wallHp: 100,
      score: 0,
      combo: 1,
      enemies: [],
      spawnAcc: 0,
      lastTs: performance.now(),
      oneShotTroll: ps.atk >= 280
    };

    function spawnEnemy() {
      const w = field.clientWidth || 300;
      const r = Math.random();
      const icon = r < 0.18 ? '👹' : r < 0.4 ? '☄️' : r < 0.65 ? '🐎' : '🗡️';
      const hp = (icon === '👹' && !mgState.oneShotTroll) ? 2 : 1;
      const speed = icon === '☄️' ? 88 : icon === '🐎' ? 76 : icon === '👹' ? 48 : 62;
      const el = document.createElement('div');
      el.className = 'ts-mg-enemy';
      const eObj = { x: 26 + Math.random() * (w - 52), y: -12, speed: speed + Math.random() * 18, hp: hp, pts: icon === '👹' ? 25 : icon === '☄️' ? 20 : 12, el: el };
      el.style.left = eObj.x + 'px';
      el.style.top = eObj.y + 'px';
      el.innerHTML = icon + (hp > 1 ? '<span class="ts-mg-hp">HP ' + hp + '</span>' : '');
      el.addEventListener('pointerdown', (ev) => {
        ev.stopPropagation();
        if (!mgRunning) return;
        eObj.hp -= 1;
        if (eObj.hp <= 0) {
          mgState.score += eObj.pts * mgState.combo;
          mgState.combo = Math.min(5, mgState.combo + 1);
          if (el.parentNode) el.parentNode.removeChild(el);
          mgState.enemies = mgState.enemies.filter((x) => x !== eObj);
          sfx('hit');
        } else {
          el.innerHTML = icon + '<span class="ts-mg-hp">HP ' + eObj.hp + '</span>';
          sfx('tap');
        }
      });
      field.appendChild(el);
      mgState.enemies.push(eObj);
    }

    function tick(now) {
      if (!mgRunning || !field.isConnected) { stopMinigame(); return; }
      const dt = Math.min(0.08, (now - mgState.lastTs) / 1000);
      mgState.lastTs = now;
      mgState.timeLeft = Math.max(0, mgState.timeLeft - dt);
      mgState.spawnAcc += dt;
      const spawnEvery = mgState.timeLeft < 10 ? 0.55 : 0.78;
      if (mgState.spawnAcc >= spawnEvery) {
        mgState.spawnAcc = 0;
        spawnEnemy();
      }

      const wallY = (field.clientHeight || 250) - 42;
      for (let i = mgState.enemies.length - 1; i >= 0; i--) {
        const e = mgState.enemies[i];
        e.y += e.speed * dt;
        e.el.style.top = e.y + 'px';
        if (e.y >= wallY) {
          mgState.wallHp = Math.max(0, mgState.wallHp - 15);
          mgState.combo = 1;
          if (e.el.parentNode) e.el.parentNode.removeChild(e.el);
          mgState.enemies.splice(i, 1);
          sfx('bad');
        }
      }

      hud.innerHTML = '<span>⏱ ' + Math.ceil(mgState.timeLeft) + 's</span><span>❤️ ' + mgState.wallHp + '</span><span>🔥 x' + mgState.combo + '</span><span>🎯 ' + mgState.score + ' (Rec: ' + state.wallBest + ')</span>';

      if (mgState.timeLeft <= 0 || mgState.wallHp <= 0) {
        stopMinigame();
        if (mgState.score > state.wallBest) state.wallBest = mgState.score;
        state.daily.wallPlayed += 1;
        const rw = addReward(150 + Math.floor(mgState.score * 1.4), 300 + mgState.score * 2, mgState.score >= 200 ? 6 : 2);
        sfx('win');
        toast('Fim! ' + mgState.score + ' pts → +' + rw.g + ' ouro, +' + rw.s + ' frag.');
        render();
        return;
      }
      mgRaf = requestAnimationFrame(tick);
    }

    mgRaf = requestAnimationFrame(tick);
  }

  function renderArena(body, ps) {
    const div = getDivision(state.arenaPts);
    const chestReady = state.arenaChestDate !== todayStr();
    const top = document.createElement('div');
    top.className = 'ts-rx-box';
    top.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;">' +
      '<div><b style="color:' + div.color + ';font-size:15px;">' + div.name + '</b><div style="font-size:11px;color:#cbbba0;">' + state.arenaPts + ' pontos · Poder ' + ps.power.toLocaleString('pt-BR') + '</div></div>' +
      '</div>';
    const cBtn = document.createElement('button');
    cBtn.type = 'button'; cBtn.className = 'ts-rx-btn full sm'; cBtn.style.marginTop = '8px';
    cBtn.disabled = !chestReady;
    cBtn.textContent = chestReady ? '🎁 Coletar Baú da Divisão (+' + div.chestGold + ' ouro)' : 'Baú da Divisão coletado ✅';
    cBtn.onclick = () => {
      state.arenaChestDate = todayStr();
      const rw = addReward(div.chestGold, div.chestRes, div.chestShards);
      sfx('win'); toast('Baú da Divisão: +' + rw.g + ' ouro, +' + rw.s + ' frag.!'); render();
    };
    top.appendChild(cBtn);
    body.appendChild(top);

    const rivals = getRivals();
    rivals.forEach((r) => {
      const box = document.createElement('div');
      box.className = 'ts-rx-item';
      box.innerHTML = '<div><b>' + r.name + '</b><br><span style="color:#cbbba0;">Poder: ' + r.power.toLocaleString('pt-BR') + ' · +' + r.pts + ' pts · +' + r.gold + ' ouro</span></div>';
      const fb = document.createElement('button');
      fb.type = 'button'; fb.className = 'ts-rx-btn sm'; fb.textContent = 'Duelar';
      fb.onclick = () => fightRival(r);
      box.appendChild(fb);
      body.appendChild(box);
    });

    const dTitle = document.createElement('div');
    dTitle.style.cssText = 'font-size:12px;color:#f5d073;font-weight:700;margin:12px 0 4px;';
    dTitle.textContent = '📜 Contratos Diários';
    body.appendChild(dTitle);

    const contracts = [
      { id: 'c_tower', label: 'Vencer 2 lutas na Torre/Chefe', cur: state.daily.towerWins, goal: 2, g: 1000, r: 2000, s: 8 },
      { id: 'c_forge', label: 'Forjar 2 itens na Forja', cur: state.daily.forgeCount, goal: 2, g: 800, r: 1500, s: 10 },
      { id: 'c_def', label: '1 Defesa da Muralha ou 2 Duelos', cur: state.daily.wallPlayed >= 1 ? 1 : (state.daily.arenaDuels >= 2 ? 1 : 0), goal: 1, g: 900, r: 2500, s: 6 }
    ];
    contracts.forEach((c) => {
      const done = state.daily.claimed.indexOf(c.id) !== -1;
      const ready = c.cur >= c.goal && !done;
      const row = document.createElement('div');
      row.className = 'ts-rx-item';
      row.innerHTML = '<div><b>' + c.label + '</b><br><span style="color:#cbbba0;">Progresso: ' + Math.min(c.cur, c.goal) + '/' + c.goal + ' · +' + c.g + ' ouro, +' + c.s + ' frag.</span></div>';
      const cb = document.createElement('button');
      cb.type = 'button'; cb.className = 'ts-rx-btn sm ' + (ready ? '' : 'alt');
      cb.disabled = !ready;
      cb.textContent = done ? 'OK' : ready ? 'Coletar' : '...';
      cb.onclick = () => {
        state.daily.claimed.push(c.id);
        const rw = addReward(c.g, c.r, c.s);
        sfx('win'); toast('Contrato concluído! +' + rw.g + ' ouro, +' + rw.s + ' frag.'); render();
      };
      row.appendChild(cb);
      body.appendChild(row);
    });
  }

  function renderAcademia(body, bal) {
    TECH_DEFS.forEach((t) => {
      const lvl = state.tech[t.id] || 0;
      const maxed = lvl >= t.max;
      const gCost = Math.floor(t.baseGold * Math.pow(1.6, lvl));
      const rCost = Math.floor(t.baseRes * Math.pow(1.5, lvl));
      const box = document.createElement('div');
      box.className = 'ts-rx-box';
      box.innerHTML =
        '<div style="display:flex;justify-content:space-between;"><b>' + t.icon + ' ' + t.name + '</b><span style="color:#ffe27a;font-weight:700;">Nv. ' + lvl + '/' + t.max + '</span></div>' +
        '<div style="font-size:11px;color:#cbbba0;margin:4px 0 8px;">' + t.desc + '</div>';
      const ub = document.createElement('button');
      ub.type = 'button'; ub.className = 'ts-rx-btn full sm';
      ub.disabled = maxed;
      ub.textContent = maxed
        ? 'Nível Máximo ✅'
        : 'Pesquisar (' + gCost.toLocaleString('pt-BR') + ' ouro' + (bal.hasRes ? ' + ' + rCost.toLocaleString('pt-BR') + ' rec.' : '') + ')';
      ub.onclick = () => {
        if (!spend(gCost, rCost)) return;
        state.tech[t.id] = lvl + 1;
        saveState(); sfx('win'); toast(t.name + ' subiu para Nv. ' + (lvl + 1) + '!'); render();
      };
      box.appendChild(ub);
      body.appendChild(box);
    });
  }

  function mount() {
    injectStyles();
    hubBtn = document.createElement('button');
    hubBtn.id = 'ts-rx-btn';
    hubBtn.type = 'button';
    hubBtn.textContent = '⚔️ Central';
    document.body.appendChild(hubBtn);

    overlay = document.createElement('div');
    overlay.id = 'ts-rx-overlay';
    card = document.createElement('div');
    card.className = 'ts-rx-card';
    overlay.appendChild(card);
    document.body.appendChild(overlay);

    hubBtn.addEventListener('click', () => {
      overlay.style.display = 'flex';
      sfx('tap');
      render();
    });

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) { stopMinigame(); overlay.style.display = 'none'; }
    });

    positionHubBtn();
    fixClippedPedreira();
    setTimeout(() => { positionHubBtn(); fixClippedPedreira(); }, 450);
    window.addEventListener('resize', positionHubBtn);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
