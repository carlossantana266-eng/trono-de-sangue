(function () {
  const SAVE_KEY = 'trono_de_sangue_v2';
  const SHOP_KEY = 'trono_loja_extra_v1';
  const VIP_CARAVAN_CD_MS = 5 * 60 * 1000;

  const PACKS = [
    { id: 'pack_farm', cat: 'packs', icon: '🌾', name: 'Pacote Agrícola Real', desc: '+3.000 em cada recurso base', price: 250, res: 3000 },
    { id: 'pack_war', cat: 'packs', icon: '⚔️', name: 'Suprimento de Guerra', desc: '+8.000 em cada recurso base', price: 600, res: 8000 },
    { id: 'pack_mystery', cat: 'packs', icon: '🎁', name: 'Baú Misterioso do Rei', desc: '+6.000 a +20.000 recursos (20% chance de +1.500 ouro)', price: 1000, type: 'mystery' },
    { id: 'pack_imperial', cat: 'packs', icon: '💎', name: 'Tesouro Imperial', desc: '+25.000 em cada recurso (25% chance de +3.000 ouro)', price: 2500, res: 25000, bonusChance: 0.25, bonusGold: 3000 },
    { id: 'pack_mega', cat: 'packs', icon: '👑', name: 'Mega Combo do Império', desc: '+70.000 em cada recurso base', price: 6000, res: 70000 }
  ];

  const SPECIALS = [
    { id: 'spin_fortune', cat: 'vip', icon: '🎲', name: 'Giro da Fortuna Real', desc: 'Sorteio Comum, Raro, Épico ou Lendário (até +8.000 ouro!)', price: 500, type: 'spin' },
    { id: 'pass_caravan', cat: 'vip', icon: '🚚', name: 'Contrato Caravana VIP', desc: 'Libera coleta grátis de +600 ouro e +1.500 recursos a cada 5 min', price: 4000, once: true, type: 'pass' },
    { id: 'pass_king', cat: 'vip', icon: '🏅', name: 'Passe VIP do Rei', desc: 'Renda diária (+5.000 ouro / +12.000 recursos) + selo VIP no topo', price: 12000, once: true, type: 'pass' }
  ];

  const COSMETICS = [
    { id: 'theme_blood', cat: 'style', slot: 'theme', val: 'blood', icon: '🩸', name: 'Moldura Sangue', desc: 'Aura carmesim e dourada nas bordas', price: 2000 },
    { id: 'theme_emerald', cat: 'style', slot: 'theme', val: 'emerald', icon: '💚', name: 'Moldura Esmeralda', desc: 'Brilho esmeralda imperial na tela', price: 3000 },
    { id: 'theme_frost', cat: 'style', slot: 'theme', val: 'frost', icon: '❄️', name: 'Moldura Gelo', desc: 'Aura glacial prateada do norte', price: 4000 },
    { id: 'fx_embers', cat: 'style', slot: 'fx', val: 'embers', icon: '🔥', name: 'Efeito Brasas Reais', desc: 'Fagulhas flutuando suavemente na cidadela', price: 3500 },
    { id: 'fx_snow', cat: 'style', slot: 'fx', val: 'snow', icon: '🌨️', name: 'Efeito Neve do Norte', desc: 'Flocos leves caindo pela tela', price: 3500 },
    { id: 'title_blood', cat: 'style', slot: 'title', val: 'Lorde de Sangue', icon: '🗡️', name: 'Título: Lorde de Sangue', desc: 'Exibe seu título no cabeçalho', price: 2500 },
    { id: 'title_conq', cat: 'style', slot: 'title', val: 'Conquistador', icon: '🛡️', name: 'Título: Conquistador', desc: 'Exibe seu título no cabeçalho', price: 7500 },
    { id: 'title_king', cat: 'style', slot: 'title', val: 'Rei Imortal', icon: '👑', name: 'Título: Rei Imortal', desc: 'Selo dourado animado no cabeçalho', price: 15000 }
  ];

  const EXCLUDE_BRANCH_RE = /^(buildings?|edificios?|construcoes?|constructs?|upgrades?|levels?|niveis?|heroes?|herois?|army|exercito|tropas?|troops?|inventory|inventario|items?|itens|shop|loja|stats?|estatisticas?|achievements?|conquistas?|missions?|missoes?|timers?|filas?|queues?|cooldowns?|settings?|config|meta|world|mundo|castles?|castelos?|alliance|alianca|ranking)$/i;
  const RES_BRANCH_RE = /^(resources?|recursos?|res|wallet|carteira|currencies)$/i;
  const GOLD_EXACT_RE = /^(gold|ouro|coins?|moedas?|coroas?|crowns?)$/i;
  const GOLD_PRIORITY = ['gold', 'ouro', 'coins', 'moedas', 'coin', 'moeda', 'coroas', 'crowns'];
  const RES_EXACT_RE = /^(wood|madeira|lumber|stone|pedra|food|comida|grain|trigo|wheat|iron|ferro|ore|minerio|silver|prata)$/i;
  const BUILDING_OBJ_KEYS_RE = /^(level|lvl|nivel|cost|custo|price|preco|prod|rate)$/i;

  const origSetItem = Storage.prototype.setItem;
  let buyLock = false;
  let activeCat = 'packs';
  let modalOpen = false;
  let settingsOpen = false;

  function todayStr() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function loadData() {
    const def = {
      owned: [],
      theme: '',
      fx: '',
      title: '',
      goldPathOverride: null,
      lastVipDaily: '',
      lastVipCaravan: 0,
      rolls: 0
    };
    try {
      const raw = localStorage.getItem(SHOP_KEY);
      if (!raw) return def;
      const p = JSON.parse(raw);
      return {
        owned: Array.isArray(p.owned) ? p.owned : [],
        theme: typeof p.theme === 'string' ? p.theme : '',
        fx: typeof p.fx === 'string' ? p.fx : '',
        title: typeof p.title === 'string' ? p.title : '',
        goldPathOverride: Array.isArray(p.goldPathOverride) ? p.goldPathOverride : null,
        lastVipDaily: typeof p.lastVipDaily === 'string' ? p.lastVipDaily : '',
        lastVipCaravan: Number(p.lastVipCaravan) || 0,
        rolls: Number(p.rolls) || 0
      };
    } catch (_) {
      return def;
    }
  }

  const data = loadData();
  function saveData() {
    try {
      origSetItem.call(localStorage, SHOP_KEY, JSON.stringify(data));
    } catch (_) {}
  }

  function readSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function looksLikeBuildingObj(obj) {
    const keys = Object.keys(obj || {});
    for (let i = 0; i < keys.length; i++) {
      if (BUILDING_OBJ_KEYS_RE.test(keys[i])) return true;
    }
    return false;
  }

  function walkNumbers(obj, prefix, depth, inRes, out) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj) || depth > 3) return out;
    if (depth > 0 && looksLikeBuildingObj(obj)) return out;
    const keys = Object.keys(obj);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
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

  function detectFields(save) {
    if (!save) return { goldPath: null, resPaths: [], candidates: [] };
    const candidates = walkNumbers(save, [], 0, false, []);
    let goldPath = null;
    if (data.goldPathOverride && typeof getByPath(save, data.goldPathOverride) === 'number') {
      goldPath = data.goldPathOverride;
    } else {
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

  function sfx(ok) {
    try {
      const ex = JSON.parse(localStorage.getItem('trono_extras_v1') || '{}');
      if (ex.sound === false) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      const t = ctx.currentTime;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = ok ? 'sine' : 'triangle';
      o.frequency.setValueAtTime(ok ? 880 : 220, t);
      o.frequency.exponentialRampToValueAtTime(ok ? 1320 : 140, t + 0.16);
      g.gain.setValueAtTime(0.08, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.24);
      setTimeout(() => { try { ctx.close(); } catch (_) {} }, 350);
    } catch (_) {}
  }

  function commitReload(updatedSave, delayMs) {
    saveData();
    origSetItem.call(localStorage, SAVE_KEY, JSON.stringify(updatedSave));
    Storage.prototype.setItem = function (k, v) {
      if (this === localStorage && k === SAVE_KEY) return;
      return origSetItem.call(this, k, v);
    };
    setTimeout(() => location.reload(), delayMs || 950);
  }

  let toastTimer = null;
  function showToast(msg, rarity) {
    let el = document.getElementById('ts-le-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'ts-le-toast';
      document.body.appendChild(el);
    }
    el.className = 'show' + (rarity ? ' r-' + rarity : '');
    el.textContent = msg;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.className = ''; }, 3200);
  }

  function hasOwned(id) {
    return data.owned.indexOf(id) !== -1;
  }

  function applyCosmetics() {
    let frame = document.getElementById('ts-le-frame');
    if (!frame) {
      frame = document.createElement('div');
      frame.id = 'ts-le-frame';
      document.body.appendChild(frame);
    }
    frame.className = data.theme ? 'theme-' + data.theme : '';

    let fxWrap = document.getElementById('ts-le-fx');
    if (!fxWrap) {
      fxWrap = document.createElement('div');
      fxWrap.id = 'ts-le-fx';
      document.body.appendChild(fxWrap);
    }
    if (fxWrap.getAttribute('data-fx') !== (data.fx || '')) {
      fxWrap.setAttribute('data-fx', data.fx || '');
      fxWrap.textContent = '';
      if (data.fx === 'embers' || data.fx === 'snow') {
        const count = 18;
        for (let i = 0; i < count; i++) {
          const p = document.createElement('span');
          p.className = 'ts-le-p ' + data.fx;
          p.style.left = Math.floor(Math.random() * 100) + '%';
          p.style.animationDuration = (5 + Math.random() * 6).toFixed(2) + 's';
          p.style.animationDelay = (-Math.random() * 9).toFixed(2) + 's';
          const sz = data.fx === 'snow' ? 4 + Math.random() * 4 : 3 + Math.random() * 3;
          p.style.width = sz + 'px';
          p.style.height = sz + 'px';
          fxWrap.appendChild(p);
        }
      }
    }

    let badge = document.getElementById('ts-le-header-badge');
    if (data.title || hasOwned('pass_king')) {
      if (!badge) {
        badge = document.createElement('div');
        badge.id = 'ts-le-header-badge';
        document.body.appendChild(badge);
      }
      const txt = (hasOwned('pass_king') ? 'VIP · ' : '') + (data.title || 'Rei');
      badge.textContent = '👑 ' + txt;
      badge.className = data.title === 'Rei Imortal' ? 'legend' : '';
    } else if (badge && badge.parentNode) {
      badge.parentNode.removeChild(badge);
    }
  }

  function formatMMSS(ms) {
    const s = Math.max(0, Math.ceil(ms / 1000));
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  }

  function buyItem(item) {
    if (buyLock) return;
    if (item.slot && hasOwned(item.id)) {
      if (data[item.slot] === item.val) data[item.slot] = '';
      else data[item.slot] = item.val;
      saveData();
      applyCosmetics();
      refreshAllViews();
      showToast(data[item.slot] ? 'Equipado: ' + item.name : 'Desequipado: ' + item.name);
      return;
    }

    const save = readSave();
    if (!save) {
      showToast('Faça 1 ação no jogo primeiro para gerar o save.');
      sfx(false);
      return;
    }
    const fields = detectFields(save);
    if (!fields.goldPath) {
      showToast('Campo de ouro não encontrado. Use ⚙ Ajustar campo.');
      sfx(false);
      return;
    }
    const curGold = Number(getByPath(save, fields.goldPath)) || 0;
    if (curGold < item.price) {
      showToast('Ouro insuficiente! Falta ' + (item.price - curGold).toLocaleString('pt-BR') + '.');
      sfx(false);
      return;
    }
    if ((item.cat === 'packs' || item.type === 'spin') && fields.resPaths.length === 0) {
      showToast('Recursos base não detectados no save.');
      sfx(false);
      return;
    }

    buyLock = true;
    let newGold = curGold - item.price;
    let addRes = 0;
    let msg = '';
    let rarity = 'common';

    if (item.type === 'mystery') {
      addRes = 6000 + Math.floor(Math.random() * 14001);
      if (Math.random() < 0.2) {
        newGold += 1500;
        msg = 'Baú ÉPICO! +' + addRes.toLocaleString('pt-BR') + ' recursos e +1.500 ouro!';
        rarity = 'epic';
      } else {
        msg = 'Baú aberto! +' + addRes.toLocaleString('pt-BR') + ' em cada recurso!';
        rarity = 'rare';
      }
    } else if (item.type === 'spin') {
      data.rolls += 1;
      const r = Math.random();
      if (r < 0.45) {
        addRes = 4000;
        msg = '[COMUM] +' + addRes.toLocaleString('pt-BR') + ' em cada recurso!';
        rarity = 'common';
      } else if (r < 0.78) {
        addRes = 12000;
        newGold += 800;
        msg = '[RARO] +12.000 recursos e +800 ouro!';
        rarity = 'rare';
      } else if (r < 0.94) {
        addRes = 25000;
        newGold += 2500;
        msg = '[ÉPICO] +25.000 recursos e +2.500 ouro!';
        rarity = 'epic';
      } else {
        addRes = 60000;
        newGold += 8000;
        msg = '[LENDÁRIO!] JACKPOT +60.000 recursos e +8.000 ouro!';
        rarity = 'legend';
      }
    } else if (item.cat === 'packs') {
      addRes = item.res;
      if (item.bonusChance && Math.random() < item.bonusChance) {
        newGold += item.bonusGold;
        msg = item.name + '! +' + addRes.toLocaleString('pt-BR') + ' recursos + BÔNUS +' + item.bonusGold.toLocaleString('pt-BR') + ' ouro!';
        rarity = 'epic';
      } else {
        msg = item.name + ' comprado! +' + addRes.toLocaleString('pt-BR') + ' em cada recurso!';
        rarity = 'rare';
      }
    } else if (item.once) {
      if (hasOwned(item.id)) {
        buyLock = false;
        return;
      }
      data.owned.push(item.id);
      if (item.slot) data[item.slot] = item.val;
      msg = 'Desbloqueado: ' + item.name + '!';
      rarity = 'legend';
    }

    setByPath(save, fields.goldPath, newGold);
    if (addRes > 0) {
      for (let i = 0; i < fields.resPaths.length; i++) {
        const curR = Number(getByPath(save, fields.resPaths[i])) || 0;
        setByPath(save, fields.resPaths[i], curR + addRes);
      }
    }

    sfx(true);
    showToast(msg, rarity);
    commitReload(save, 1300);
  }

  function claimVip(kind) {
    if (buyLock) return;
    const save = readSave();
    if (!save) return;
    const fields = detectFields(save);
    if (!fields.goldPath) {
      showToast('Campo de ouro não encontrado.');
      return;
    }
    const now = Date.now();
    let addGold = 0;
    let addRes = 0;
    let msg = '';
    if (kind === 'daily') {
      if (!hasOwned('pass_king') || data.lastVipDaily === todayStr()) return;
      data.lastVipDaily = todayStr();
      addGold = 5000;
      addRes = 12000;
      msg = 'Renda VIP: +5.000 ouro e +12.000 recursos!';
    } else {
      if (!hasOwned('pass_caravan') || now < data.lastVipCaravan + VIP_CARAVAN_CD_MS) return;
      data.lastVipCaravan = now;
      addGold = 600;
      addRes = 1500;
      msg = 'Caravana VIP: +600 ouro e +1.500 recursos!';
    }
    buyLock = true;
    setByPath(save, fields.goldPath, (Number(getByPath(save, fields.goldPath)) || 0) + addGold);
    for (let i = 0; i < fields.resPaths.length; i++) {
      setByPath(save, fields.resPaths[i], (Number(getByPath(save, fields.resPaths[i])) || 0) + addRes);
    }
    sfx(true);
    showToast(msg, 'legend');
    commitReload(save, 1000);
  }

  function isSpeedupsSubTabActive() {
    const shopTab = document.getElementById('tab-shop');
    const sub = shopTab ? shopTab.getAttribute('data-sp-subtab') : '';
    if (sub && sub !== 'classic') return true;
    const spPanel = document.getElementById('ts-sp-shop-panel');
    const pkPanel = document.getElementById('ts-hg-packs-panel');
    return !!((spPanel && spPanel.style && spPanel.style.display && spPanel.style.display !== 'none') ||
      (pkPanel && pkPanel.style && pkPanel.style.display && pkPanel.style.display !== 'none'));
  }

  function getLiveGold(save, fields) {
    try {
      if (window.TDS_GAME && typeof window.TDS_GAME.getGold === 'function') {
        const g = Math.floor(Number(window.TDS_GAME.getGold()));
        if (Number.isFinite(g) && g >= 0) return g;
      }
    } catch (_) {}
    if (fields && fields.goldPath && save) {
      const g = Math.floor(Number(getByPath(save, fields.goldPath)) || 0);
      if (Number.isFinite(g) && g >= 0) return g;
    }
    return null;
  }

  function buildPanelContent() {
    const save = readSave();
    const fields = detectFields(save);
    const curGold = getLiveGold(save, fields);

    const wrap = document.createElement('div');
    wrap.className = 'ts-le-box';

    const head = document.createElement('div');
    head.className = 'ts-le-head';
    head.innerHTML = '<div><b>👑 Empório Real</b><div class="ts-le-sub" data-le-res-count="' + fields.resPaths.length + '">' +
      (curGold !== null
        ? 'Ouro: ' + curGold.toLocaleString('pt-BR') + ' · Recursos ligados: ' + fields.resPaths.length
        : '⚠️ Ouro não detectado — toque em ⚙') +
      '</div></div>';

    const cfgBtn = document.createElement('button');
    cfgBtn.type = 'button';
    cfgBtn.className = 'ts-le-ico-btn';
    cfgBtn.textContent = '⚙';
    cfgBtn.title = 'Ajustar campo de ouro';
    cfgBtn.addEventListener('click', () => {
      settingsOpen = !settingsOpen;
      refreshAllViews();
    });
    head.appendChild(cfgBtn);
    wrap.appendChild(head);

    if (settingsOpen && save) {
      const cfg = document.createElement('div');
      cfg.className = 'ts-le-cfg';
      const lbl = document.createElement('div');
      lbl.textContent = 'Confirmar campo de ouro (não inclui prédios):';
      cfg.appendChild(lbl);
      const sel = document.createElement('select');
      fields.candidates.forEach((c) => {
        const opt = document.createElement('option');
        opt.value = JSON.stringify(c.path);
        opt.textContent = c.dot + ' (' + Math.floor(c.value).toLocaleString('pt-BR') + ')';
        if (fields.goldPath && c.dot === fields.goldPath.join('.')) opt.selected = true;
        sel.appendChild(opt);
      });
      sel.addEventListener('change', () => {
        try {
          data.goldPathOverride = JSON.parse(sel.value);
          saveData();
          refreshAllViews();
          showToast('Campo de ouro atualizado!');
        } catch (_) {}
      });
      cfg.appendChild(sel);
      wrap.appendChild(cfg);
    }

    const tabs = document.createElement('div');
    tabs.className = 'ts-le-tabs';
    [
      ['packs', '📦 Baús'],
      ['vip', '🎲 VIP/Sorte'],
      ['style', '✨ Visual']
    ].forEach(([id, label]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ts-le-tab' + (activeCat === id ? ' active' : '');
      b.textContent = label;
      b.addEventListener('click', () => {
        activeCat = id;
        refreshAllViews();
      });
      tabs.appendChild(b);
    });
    wrap.appendChild(tabs);

    const list = document.createElement('div');
    list.className = 'ts-le-grid';
    const items = activeCat === 'packs' ? PACKS : activeCat === 'vip' ? SPECIALS : COSMETICS;

    items.forEach((item) => {
      const card = document.createElement('div');
      const owned = hasOwned(item.id);
      const equipped = item.slot && data[item.slot] === item.val;
      card.className = 'ts-le-item' + (owned ? ' owned' : '');

      const info = document.createElement('div');
      info.className = 'ts-le-info';
      const title = document.createElement('div');
      title.className = 'ts-le-title';
      title.textContent = item.icon + ' ' + item.name;
      const desc = document.createElement('div');
      desc.className = 'ts-le-desc';
      desc.textContent = item.desc;
      info.appendChild(title);
      info.appendChild(desc);
      card.appendChild(info);

      const actionWrap = document.createElement('div');
      actionWrap.className = 'ts-le-actions';

      if (item.id === 'pass_caravan' && owned) {
        const rem = Math.max(0, data.lastVipCaravan + VIP_CARAVAN_CD_MS - Date.now());
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'ts-le-btn gold';
        b.disabled = rem > 0;
        b.textContent = rem > 0 ? formatMMSS(rem) : 'Coletar';
        b.addEventListener('click', () => claimVip('caravan'));
        actionWrap.appendChild(b);
      } else if (item.id === 'pass_king' && owned) {
        const ready = data.lastVipDaily !== todayStr();
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'ts-le-btn gold';
        b.disabled = !ready;
        b.textContent = ready ? 'Coletar VIP' : 'Coletado ✅';
        b.addEventListener('click', () => claimVip('daily'));
        actionWrap.appendChild(b);
      } else {
        const b = document.createElement('button');
        b.type = 'button';
        if (owned && item.slot) {
          b.className = 'ts-le-btn ' + (equipped ? 'eq' : 'alt');
          b.textContent = equipped ? 'Em uso' : 'Usar';
        } else {
          b.className = 'ts-le-btn gold';
          b.textContent = '🪙 ' + item.price.toLocaleString('pt-BR');
        }
        b.addEventListener('click', () => buyItem(item));
        actionWrap.appendChild(b);
      }

      card.appendChild(actionWrap);
      list.appendChild(card);
    });

    wrap.appendChild(list);
    return wrap;
  }

  function injectStyles() {
    const css = document.createElement('style');
    css.textContent = `
      #ts-le-frame {
        position: fixed; inset: 0; pointer-events: none; z-index: 390;
        transition: box-shadow .4s ease;
      }
      #ts-le-frame.theme-blood { box-shadow: inset 0 0 28px rgba(190,25,35,.65), inset 0 0 4px rgba(245,208,115,.6); }
      #ts-le-frame.theme-emerald { box-shadow: inset 0 0 28px rgba(25,165,105,.55), inset 0 0 4px rgba(155,245,195,.55); }
      #ts-le-frame.theme-frost { box-shadow: inset 0 0 30px rgba(70,175,240,.6), inset 0 0 4px rgba(215,240,255,.7); }
      #ts-le-fx { position: fixed; inset: 0; pointer-events: none; z-index: 395; overflow: hidden; }
      .ts-le-p { position: absolute; border-radius: 50%; opacity: .8; }
      .ts-le-p.embers {
        bottom: -10px; background: radial-gradient(circle, #ffe27a 0%, #f05a28 70%, transparent 100%);
        animation: tsEmberUp linear infinite;
      }
      .ts-le-p.snow {
        top: -10px; background: rgba(240,248,255,.9);
        animation: tsSnowDown linear infinite;
      }
      @keyframes tsEmberUp {
        0% { transform: translateY(0) translateX(0); opacity: 0; }
        15% { opacity: .9; }
        100% { transform: translateY(-105vh) translateX(24px); opacity: 0; }
      }
      @keyframes tsSnowDown {
        0% { transform: translateY(0) translateX(0); opacity: .85; }
        100% { transform: translateY(105vh) translateX(-18px); opacity: .2; }
      }
      #ts-le-header-badge {
        position: fixed; top: 14px; right: 62px; z-index: 999985;
        background: #2b1f12; color: #f5d073; border: 1px solid #c9a24b;
        border-radius: 999px; padding: 4px 9px; font: 700 10px/1.1 system-ui, sans-serif;
        max-width: 150px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        pointer-events: none; box-shadow: 0 2px 8px rgba(0,0,0,.5);
      }
      #ts-le-header-badge.legend {
        background: linear-gradient(90deg, #54370f, #8e611c, #54370f);
        color: #fff3c2; border-color: #ffe27a;
      }
      #ts-le-embedded { margin: 12px 0 98px; padding: 0 2px; }
      .ts-le-box {
        background: #1a140f; border: 1px solid #c9a24b; border-radius: 14px;
        padding: 12px; color: #f0e6d2; font: 13px/1.35 system-ui, sans-serif;
        box-shadow: 0 6px 18px rgba(0,0,0,.45);
      }
      .ts-le-head {
        display: flex; justify-content: space-between; align-items: center;
        margin-bottom: 10px; border-bottom: 1px solid #3c2f20; padding-bottom: 8px;
      }
      .ts-le-head b { font-size: 15px; color: #f5d073; }
      .ts-le-sub { font-size: 11px; color: #cbbba0; margin-top: 2px; }
      .ts-le-ico-btn {
        background: #2a2118; color: #f5d073; border: 1px solid #6e5629;
        border-radius: 8px; width: 32px; height: 32px; cursor: pointer; font-size: 15px;
      }
      .ts-le-cfg {
        background: #251c14; border: 1px solid #594426; border-radius: 8px;
        padding: 8px; margin-bottom: 10px; font-size: 11px; color: #d8c8ae;
      }
      .ts-le-cfg select {
        width: 100%; margin-top: 5px; padding: 6px; border-radius: 6px;
        background: #17120d; color: #f0e6d2; border: 1px solid #6e5629; font-size: 12px;
      }
      .ts-le-tabs { display: flex; gap: 5px; margin-bottom: 10px; }
      .ts-le-tab {
        flex: 1; background: #261e16; color: #cbbba0; border: 1px solid #4a3b28;
        border-radius: 8px; padding: 8px 4px; font: 700 12px/1 system-ui, sans-serif; cursor: pointer;
      }
      .ts-le-tab.active { background: #c9a24b; color: #171310; border-color: #f5d073; }
      .ts-le-grid { display: flex; flex-direction: column; gap: 7px; }
      .ts-le-item {
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
        background: #241c15; border: 1px solid #3f3222; border-radius: 10px; padding: 9px;
      }
      .ts-le-item.owned { border-color: #6f9e59; background: #1c2419; }
      .ts-le-info { flex: 1; min-width: 0; }
      .ts-le-title { font-weight: 700; color: #f5e6c8; font-size: 13px; }
      .ts-le-desc { font-size: 11px; color: #b9a78c; margin-top: 2px; }
      .ts-le-btn {
        border-radius: 8px; padding: 8px 10px; min-width: 84px; min-height: 36px;
        font: 700 12px/1 system-ui, sans-serif; cursor: pointer; white-space: nowrap;
      }
      .ts-le-btn.gold { background: #c9a24b; color: #171310; border: 1px solid #f5d073; }
      .ts-le-btn.alt { background: #2e2418; color: #f5d073; border: 1px solid #8a6d33; }
      .ts-le-btn.eq { background: #3b6b33; color: #ecffea; border: 1px solid #7fc274; }
      .ts-le-btn:disabled { opacity: .5; cursor: default; }
      #ts-le-fab {
        position: fixed; bottom: 122px; right: 12px; z-index: 999991;
        background: #c9a24b; color: #171310; border: 1px solid #ffe27a;
        border-radius: 10px; padding: 8px 12px; font: 800 12px/1 system-ui, sans-serif;
        box-shadow: 0 4px 12px rgba(0,0,0,.55); cursor: pointer; display: none;
      }
      #ts-le-modal {
        position: fixed; inset: 0; z-index: 999998; background: rgba(0,0,0,.76);
        display: none; align-items: center; justify-content: center; padding: 12px; box-sizing: border-box;
      }
      #ts-le-modal-inner { width: 100%; max-width: 390px; max-height: 86vh; overflow-y: auto; }
      #ts-le-close-row { text-align: right; margin-bottom: 6px; }
      #ts-le-close-btn {
        background: #2b2117; color: #f5d073; border: 1px solid #c9a24b;
        border-radius: 8px; padding: 6px 12px; font: 700 12px/1 system-ui, sans-serif; cursor: pointer;
      }
      #ts-le-toast {
        position: fixed; top: 54px; left: 50%; transform: translateX(-50%);
        z-index: 1000002; background: #231a12; color: #f5d073; border: 1px solid #c9a24b;
        border-radius: 10px; padding: 10px 14px; font: 700 12px/1.3 system-ui, sans-serif;
        opacity: 0; pointer-events: none; transition: opacity .25s ease;
        max-width: 90vw; text-align: center; box-shadow: 0 8px 22px rgba(0,0,0,.68);
      }
      #ts-le-toast.show { opacity: 1; }
      #ts-le-toast.r-rare { border-color: #4aa3ff; color: #cde6ff; }
      #ts-le-toast.r-epic { border-color: #b86bff; color: #ebd4ff; }
      #ts-le-toast.r-legend { border-color: #ffe27a; color: #fff4c2; background: #3b2a0f; }
    `;
    document.head.appendChild(css);
  }

  function isShopTabActive() {
    const btn = document.querySelector('.nav-btn[data-tab="shop"]');
    return !!(btn && btn.classList.contains('active'));
  }

  function findShopContainer() {
    const direct = document.querySelector(
      '#tab-shop, #shop, #panel-shop, #view-shop, #section-shop, [data-tab-panel="shop"], [data-panel="shop"], [data-view="shop"], .tab-shop'
    );
    if (direct && direct.offsetParent !== null && getComputedStyle(direct).display !== 'none') {
      return direct;
    }
    const candidates = document.querySelectorAll('main > *, .tab-pane.active, .tab-content.active, .view.active, .panel.active, section.active');
    for (let i = 0; i < candidates.length; i++) {
      const el = candidates[i];
      if (!el || el.id.indexOf('ts-') === 0 || el.offsetParent === null) continue;
      if (/loja|acelerador|ba[uú]|estandarte/i.test(el.textContent || '')) return el;
    }
    return null;
  }

  let embeddedEl = null;
  let fabEl = null;
  let modalEl = null;
  let modalInner = null;

  function syncGold() {
    const save = readSave();
    const fields = detectFields(save);
    const curGold = getLiveGold(save, fields);
    if (curGold === null) return;
    const text = 'Ouro: ' + curGold.toLocaleString('pt-BR') + ' · Recursos ligados: ' + fields.resPaths.length;
    [embeddedEl, modalOpen ? modalInner : null].forEach((root) => {
      if (!root) return;
      const sub = root.querySelector('.ts-le-sub');
      if (sub && sub.textContent !== text) sub.textContent = text;
    });
  }

  function syncVisibility() {
    if (!embeddedEl) return;
    const onShop = isShopTabActive();
    const hideForSpeedups = onShop && isSpeedupsSubTabActive();
    embeddedEl.style.display = hideForSpeedups ? 'none' : '';
  }

  function refreshAllViews() {
    const onShop = isShopTabActive();
    const hideForSpeedups = onShop && isSpeedupsSubTabActive();
    if (onShop) {
      const container = findShopContainer();
      if (container) {
        if (!embeddedEl) {
          embeddedEl = document.createElement('div');
          embeddedEl.id = 'ts-le-embedded';
        }
        embeddedEl.textContent = '';
        embeddedEl.appendChild(buildPanelContent());
        embeddedEl.style.display = hideForSpeedups ? 'none' : '';
        if (embeddedEl.parentNode !== container) container.appendChild(embeddedEl);
        if (fabEl) fabEl.style.display = 'none';
      } else if (fabEl) {
        fabEl.style.display = hideForSpeedups ? 'none' : 'block';
      }
    } else {
      if (embeddedEl && embeddedEl.parentNode) embeddedEl.parentNode.removeChild(embeddedEl);
      if (fabEl) fabEl.style.display = 'none';
    }

    if (modalOpen && modalInner) {
      modalInner.textContent = '';
      const closeRow = document.createElement('div');
      closeRow.id = 'ts-le-close-row';
      const cBtn = document.createElement('button');
      cBtn.type = 'button';
      cBtn.id = 'ts-le-close-btn';
      cBtn.textContent = 'Fechar ✕';
      cBtn.addEventListener('click', () => {
        modalOpen = false;
        modalEl.style.display = 'none';
      });
      closeRow.appendChild(cBtn);
      modalInner.appendChild(closeRow);
      modalInner.appendChild(buildPanelContent());
    }
  }

  function mount() {
    injectStyles();
    applyCosmetics();

    fabEl = document.createElement('button');
    fabEl.id = 'ts-le-fab';
    fabEl.type = 'button';
    fabEl.textContent = '🛒 Empório';
    fabEl.addEventListener('click', () => {
      modalOpen = true;
      modalEl.style.display = 'flex';
      refreshAllViews();
    });
    document.body.appendChild(fabEl);

    modalEl = document.createElement('div');
    modalEl.id = 'ts-le-modal';
    modalInner = document.createElement('div');
    modalInner.id = 'ts-le-modal-inner';
    modalEl.appendChild(modalInner);
    modalEl.addEventListener('click', (e) => {
      if (e.target === modalEl) {
        modalOpen = false;
        modalEl.style.display = 'none';
      }
    });
    document.body.appendChild(modalEl);

    document.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('.nav-btn') : null;
      if (btn) setTimeout(refreshAllViews, 120);
    });

    setInterval(() => {
      if (isShopTabActive()) {
        if (!embeddedEl || !embeddedEl.isConnected || (activeCat === 'vip' && hasOwned('pass_caravan'))) {
          refreshAllViews();
        } else {
          syncVisibility();
          syncGold();
        }
      } else if (fabEl && fabEl.style.display !== 'none') {
        refreshAllViews();
      } else if (modalOpen) {
        syncGold();
      }
    }, 1000);

    refreshAllViews();
  }

  window.TDS_LOJA_EXTRA = {
    __v2: true,
    refresh: refreshAllViews,
    syncGold,
    syncVisibility
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount);
  } else {
    mount();
  }
})();
