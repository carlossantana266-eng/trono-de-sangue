(function () {
  const SAVE_KEY = 'trono_de_sangue_v2';
  const EXTRAS_KEY = 'trono_extras_v1';
  const OFFLINE_MIN_MS = 5 * 60 * 1000;       // 5 min fora para ativar o relatório
  const OFFLINE_MAX_MS = 12 * 60 * 60 * 1000; // limite de 12 h acumuladas
  const EVENT_COOLDOWN_MS = 10 * 60 * 1000;   // Caravana Real a cada 10 min

  const DAILY_REWARDS = [
    { day: 1, gold: 300, res: 500 },
    { day: 2, gold: 600, res: 1000 },
    { day: 3, gold: 1000, res: 1500 },
    { day: 4, gold: 1500, res: 2500 },
    { day: 5, gold: 2200, res: 3500 },
    { day: 6, gold: 3500, res: 5000 },
    { day: 7, gold: 7500, res: 10000 }
  ];

  const ACHIEVEMENTS = [
    { id: 'first', name: 'Primeiro Passo', desc: 'Faça 1 ação no reino', check: (e) => e.stats.clicks >= 1 },
    { id: 'builder', name: 'Construtor Real', desc: '10 toques em obras/melhorias', check: (e) => e.stats.builds >= 10 },
    { id: 'merchant', name: 'Mercador do Reino', desc: '5 compras na loja', check: (e) => e.stats.buys >= 5 },
    { id: 'warlord', name: 'Comandante de Guerra', desc: '10 expedições/batalhas', check: (e) => e.stats.battles >= 10 },
    { id: 'loyal3', name: 'Fiel à Coroa', desc: '3 dias de bônus diário', check: (e) => e.daily.streak >= 3 },
    { id: 'loyal7', name: 'Lorde Lendário', desc: '7 dias de bônus diário', check: (e) => e.daily.streak >= 7 },
    { id: 'vault', name: 'Cofre Cheio', desc: '10.000 ouro recebidos em Extras', check: (e) => e.stats.totalGoldEarned >= 10000 }
  ];

  // Travas de segurança para nunca alterar nível de prédio (ex.: Casa Moeda)
  const EXCLUDE_BRANCH_RE = /^(buildings?|edificios?|construcoes?|constructs?|upgrades?|levels?|niveis?|heroes?|herois?|heróis|army|exercito|tropas?|troops?|inventory|inventario|items?|itens|shop|loja|stats?|estatisticas?|achievements?|conquistas?|missions?|missoes?|timers?|filas?|queues?|cooldowns?|settings?|config|meta|world|mundo|castles?|castelos?|alliance|alianca|ranking)$/i;
  const RES_BRANCH_RE = /^(resources?|recursos?|res|wallet|carteira|currencies)$/i;
  const BUILDING_OBJ_KEYS_RE = /^(level|lvl|nivel|nível|cost|custo|price|preco|prod|rate)$/i;
  const GOLD_ORDER = ['gold', 'ouro', 'coins', 'moedas', 'coin', 'moeda', 'coroas', 'crowns'];
  const GOLD_RE = /^(gold|ouro|coins?|moedas?|coroas?|crowns?)$/i;
  const RES_RE = /^(madeira|wood|lumber|pedra|stone|comida|food|grain|trigo|wheat|ferro|iron|ore|minerio|prata|silver)$/i;

  // Descoberta de heróis no save
  const HERO_KEY_RE = /^(heroes|herois|heróis|hero|heroi|herói|hero_?levels?|heroi_?niveis|champions?|campeoes|campeões|commanders?|comandantes?|generals?|generais|roster|owned_?heroes|unlocked_?heroes)$/i;
  const HERO_EXCLUDE_RE = /^(buildings?|edificios?|construcoes?|constructs?|resources?|recursos?|res|wallet|carteira|shop|loja|timers?|filas?|queues?|settings?|config|meta|stats?|estatisticas?|achievements?|conquistas?|missions?|missoes?|world|mundo|castles?|castelos?|alliance|alianca|ranking|army|exercito|troops?|tropas?|inventory|inventario|items?|itens)$/i;
  const HERO_LVL_KEYS = ['level', 'nivel', 'nível', 'lvl', 'rank', 'tier'];
  const HERO_STAR_KEYS = ['stars', 'estrelas', 'star', 'estrela'];
  const HERO_NAME_KEYS = ['name', 'nome', 'title', 'titulo', 'título', 'label', 'id', 'key', 'code', 'tipo'];
  const HERO_RARITY_KEYS = ['rarity', 'raridade', 'quality', 'qualidade', 'grade', 'classe', 'class'];
  const HERO_UNLOCK_KEYS = ['unlocked', 'desbloqueado', 'owned', 'possui', 'recruited', 'recrutado', 'hired', 'contratado'];
  const HERO_XP_KEYS = ['xp', 'exp', 'experiencia', 'experiência'];

  const origSetItem = Storage.prototype.setItem;
  let isCommittingReload = false;

  function todayStr(offsetDays) {
    const d = new Date();
    if (offsetDays) d.setDate(d.getDate() + offsetDays);
    return (
      d.getFullYear() +
      '-' +
      String(d.getMonth() + 1).padStart(2, '0') +
      '-' +
      String(d.getDate()).padStart(2, '0')
    );
  }

  function defaultExtras() {
    return {
      sound: true,
      theme: 'auto',
      lastSeenAt: Date.now(),
      daily: { streak: 0, lastClaimDate: '' },
      lastEventClaimAt: 0,
      stats: { clicks: 0, builds: 0, buys: 0, battles: 0, claims: 0, totalGoldEarned: 0 },
      unlocked: []
    };
  }

  let isFirstBoot = false;
  function loadExtras() {
    const def = defaultExtras();
    try {
      const raw = localStorage.getItem(EXTRAS_KEY);
      if (!raw) {
        isFirstBoot = true;
        return def;
      }
      const parsed = JSON.parse(raw);
      return {
        sound: typeof parsed.sound === 'boolean' ? parsed.sound : def.sound,
        theme: ['auto', 'day', 'sunset', 'night'].includes(parsed.theme) ? parsed.theme : 'auto',
        lastSeenAt: Number(parsed.lastSeenAt) || def.lastSeenAt,
        daily: Object.assign(def.daily, parsed.daily || {}),
        lastEventClaimAt: Number(parsed.lastEventClaimAt) || 0,
        stats: Object.assign(def.stats, parsed.stats || {}),
        unlocked: Array.isArray(parsed.unlocked) ? parsed.unlocked : []
      };
    } catch (_) {
      isFirstBoot = true;
      return def;
    }
  }

  const extras = loadExtras();
  const initialLastSeen = extras.lastSeenAt;

  function saveExtras() {
    try {
      origSetItem.call(localStorage, EXTRAS_KEY, JSON.stringify(extras));
    } catch (_) {}
  }

  function readGameSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (_) {
      return null;
    }
  }

  function getByPath(obj, path) {
    let cur = obj;
    for (let i = 0; i < path.length; i++) {
      if (!cur || typeof cur !== 'object') return undefined;
      cur = cur[path[i]];
    }
    return cur;
  }

  function setByPath(obj, path, value) {
    let cur = obj;
    for (let i = 0; i < path.length - 1; i++) {
      if (!cur[path[i]] || typeof cur[path[i]] !== 'object') return false;
      cur = cur[path[i]];
    }
    cur[path[path.length - 1]] = value;
    return true;
  }

  function looksLikeBuildingObj(obj) {
    const keys = Object.keys(obj || {});
    for (let i = 0; i < keys.length; i++) {
      if (BUILDING_OBJ_KEYS_RE.test(keys[i])) return true;
    }
    return false;
  }

  function walkCurrencyNumbers(obj, prefix, depth, inRes, out) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj) || depth > 3) return out;
    if (depth > 0 && looksLikeBuildingObj(obj)) return out;
    const keys = Object.keys(obj);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (EXCLUDE_BRANCH_RE.test(k)) continue;
      const v = obj[k];
      const p = prefix.concat(k);
      if (typeof v === 'number' && Number.isFinite(v)) {
        out.push({ path: p, leaf: k.toLowerCase(), dot: p.join('.'), inRes: inRes });
      } else if (v && typeof v === 'object' && !Array.isArray(v)) {
        walkCurrencyNumbers(v, p, depth + 1, inRes || RES_BRANCH_RE.test(k), out);
      }
    }
    return out;
  }

  function findCurrencyAndResources(save) {
    if (!save) return { goldPath: null, resPaths: [] };
    const paths = walkCurrencyNumbers(save, [], 0, false, []);
    const goldCandidates = paths.filter((p) => GOLD_RE.test(p.leaf));
    goldCandidates.sort((a, b) => {
      if (a.inRes !== b.inRes) return a.inRes ? -1 : 1;
      const ai = GOLD_ORDER.indexOf(a.leaf);
      const bi = GOLD_ORDER.indexOf(b.leaf);
      if (ai !== bi) return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
      return a.path.length - b.path.length;
    });
    const goldPath = goldCandidates.length ? goldCandidates[0].path : null;
    const goldDot = goldPath ? goldPath.join('.') : '';
    const resPaths = paths.filter((p) => p.dot !== goldDot && RES_RE.test(p.leaf)).map((p) => p.path);
    return { goldPath, resPaths };
  }

  // ===== Descoberta e edição manual de Heróis =====
  function findFirstKey(obj, candidates, expectedType) {
    if (!obj || typeof obj !== 'object') return null;
    const realKeys = Object.keys(obj);
    const map = {};
    for (let i = 0; i < realKeys.length; i++) {
      map[realKeys[i].toLowerCase()] = realKeys[i];
    }
    for (let j = 0; j < candidates.length; j++) {
      const k = map[candidates[j]];
      if (!k) continue;
      const val = obj[k];
      if (!expectedType) return k;
      if (expectedType === 'number' && typeof val === 'number' && Number.isFinite(val)) return k;
      if (expectedType === 'string' && (typeof val === 'string' || typeof val === 'number') && String(val).trim() !== '') return k;
      if (expectedType === 'boolean' && typeof val === 'boolean') return k;
    }
    return null;
  }

  function formatHeroLabel(raw) {
    const s = String(raw || '').replace(/[_-]+/g, ' ').trim();
    if (!s) return 'Herói';
    return s.replace(/\b\w/g, (ch) => ch.toUpperCase());
  }

  function isPlainObj(v) {
    return !!v && typeof v === 'object' && !Array.isArray(v);
  }

  function discoverHeroCollections(save) {
    const found = [];
    function walk(node, path, depth) {
      if (!isPlainObj(node) || depth > 3) return;
      const keys = Object.keys(node);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        if (HERO_EXCLUDE_RE.test(k)) continue;
        const val = node[k];
        const p = path.concat(k);
        const keyMatches = HERO_KEY_RE.test(k);
        const isHeroWord = /hero|heroi|herói/i.test(k);

        if (Array.isArray(val) && val.length > 0) {
          let lvlCount = 0;
          let metaCount = 0;
          for (let j = 0; j < val.length; j++) {
            if (!isPlainObj(val[j])) continue;
            if (findFirstKey(val[j], HERO_LVL_KEYS, 'number') || findFirstKey(val[j], HERO_STAR_KEYS, 'number')) {
              lvlCount++;
              if (findFirstKey(val[j], HERO_NAME_KEYS, 'string') || findFirstKey(val[j], HERO_RARITY_KEYS, 'string') || findFirstKey(val[j], HERO_UNLOCK_KEYS, 'boolean')) {
                metaCount++;
              }
            }
          }
          if (lvlCount > 0 && (keyMatches || metaCount === lvlCount)) {
            found.push({
              id: p.join('.'),
              path: p,
              kind: 'array',
              count: lvlCount,
              priority: keyMatches ? (isHeroWord ? 0 : 1) : 2
            });
          }
        } else if (isPlainObj(val)) {
          const subKeys = Object.keys(val);
          if (subKeys.length > 0) {
            let objLvlCount = 0;
            let numCount = 0;
            for (let j = 0; j < subKeys.length; j++) {
              const sv = val[subKeys[j]];
              if (isPlainObj(sv) && (findFirstKey(sv, HERO_LVL_KEYS, 'number') || findFirstKey(sv, HERO_STAR_KEYS, 'number'))) {
                objLvlCount++;
              } else if (typeof sv === 'number' && Number.isFinite(sv)) {
                numCount++;
              }
            }
            if (objLvlCount > 0 && keyMatches) {
              found.push({
                id: p.join('.'),
                path: p,
                kind: 'objmap',
                count: objLvlCount,
                priority: isHeroWord ? 0 : 1
              });
            } else if (numCount > 0 && keyMatches) {
              found.push({
                id: p.join('.'),
                path: p,
                kind: 'nummap',
                count: numCount,
                priority: isHeroWord ? 1 : 2
              });
            } else if (keyMatches && (findFirstKey(val, HERO_LVL_KEYS, 'number') || findFirstKey(val, HERO_STAR_KEYS, 'number'))) {
              found.push({
                id: p.join('.'),
                path: p,
                kind: 'single',
                count: 1,
                priority: isHeroWord ? 1 : 2
              });
            }
          }
          walk(val, p, depth + 1);
        }
      }
    }
    if (save) walk(save, [], 0);
    found.sort((a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority;
      if (a.kind !== b.kind && a.kind === 'nummap') return 1;
      if (a.kind !== b.kind && b.kind === 'nummap') return -1;
      return a.path.length - b.path.length;
    });
    return found;
  }

  function extractHeroItems(save, col) {
    if (!save || !col) return [];
    const target = getByPath(save, col.path);
    const items = [];

    function pushHeroObj(obj, objPath, fallbackName) {
      const lvlKey = findFirstKey(obj, HERO_LVL_KEYS, 'number');
      const starKey = findFirstKey(obj, HERO_STAR_KEYS, 'number');
      if (!lvlKey && !starKey) return;
      const nameKey = findFirstKey(obj, HERO_NAME_KEYS, 'string');
      const rarityKey = findFirstKey(obj, HERO_RARITY_KEYS, 'string');
      const unlockKey = findFirstKey(obj, HERO_UNLOCK_KEYS, 'boolean');
      const xpKey = findFirstKey(obj, HERO_XP_KEYS, 'number');
      items.push({
        name: nameKey ? formatHeroLabel(obj[nameKey]) : formatHeroLabel(fallbackName),
        rarity: rarityKey ? String(obj[rarityKey]) : '',
        levelPath: lvlKey ? objPath.concat(lvlKey) : null,
        level: lvlKey ? Number(obj[lvlKey]) : null,
        starPath: starKey ? objPath.concat(starKey) : null,
        stars: starKey ? Number(obj[starKey]) : null,
        unlockPath: unlockKey ? objPath.concat(unlockKey) : null,
        unlocked: unlockKey ? Boolean(obj[unlockKey]) : null,
        xp: xpKey ? Number(obj[xpKey]) : null
      });
    }

    if (col.kind === 'array' && Array.isArray(target)) {
      for (let i = 0; i < target.length; i++) {
        if (isPlainObj(target[i])) pushHeroObj(target[i], col.path.concat(i), 'Herói ' + (i + 1));
      }
    } else if (col.kind === 'objmap' && isPlainObj(target)) {
      Object.keys(target).forEach((k) => {
        if (isPlainObj(target[k])) pushHeroObj(target[k], col.path.concat(k), k);
      });
    } else if (col.kind === 'nummap' && isPlainObj(target)) {
      Object.keys(target).forEach((k) => {
        if (typeof target[k] === 'number' && Number.isFinite(target[k])) {
          items.push({
            name: formatHeroLabel(k),
            rarity: '',
            levelPath: col.path.concat(k),
            level: Number(target[k]),
            starPath: null,
            stars: null,
            unlockPath: null,
            unlocked: null,
            xp: null
          });
        }
      });
    } else if (col.kind === 'single' && isPlainObj(target)) {
      pushHeroObj(target, col.path, col.path[col.path.length - 1]);
    }
    return items;
  }

  function rarityClass(r) {
    const t = String(r || '').toLowerCase();
    if (/lend|legend/.test(t)) return 'r-legend';
    if (/mit|myth/.test(t)) return 'r-myth';
    if (/epic|épic/.test(t)) return 'r-epic';
    if (/rar|rare/.test(t)) return 'r-rare';
    return '';
  }

  function calcUpgradeCost(fromLvl, toLvl) {
    if (toLvl <= fromLvl) return 0;
    let total = 0;
    let a = fromLvl;
    if (a < 1) {
      total += (1 - a) * 100;
      a = 1;
    }
    if (toLvl > a) {
      const count = toLvl - a;
      total += (count * (a * 100 + (toLvl - 1) * 100)) / 2;
    }
    return Math.floor(total);
  }

  function formatPathHint(path) {
    return path
      .map((p, idx) => (typeof p === 'number' ? '[' + p + ']' : (idx > 0 ? '.' : '') + p))
      .join('');
  }

  // ===== Áudio Procedural (Web Audio API — offline) =====
  let audioCtx = null;
  function ensureAudio() {
    if (!extras.sound) return null;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(function () {});
      return audioCtx;
    } catch (_) {
      return null;
    }
  }

  function tone(ctx, type, f1, f2, dur, vol, delay) {
    const t0 = ctx.currentTime + (delay || 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f1, t0);
    if (f2 && f2 !== f1) osc.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function vibrate(ms) {
    try {
      if (extras.sound && navigator.vibrate) navigator.vibrate(ms);
    } catch (_) {}
  }

  function playSfx(kind) {
    const ctx = ensureAudio();
    if (!ctx) return;
    try {
      if (kind === 'tap') {
        tone(ctx, 'triangle', 540, 280, 0.05, 0.06, 0);
      } else if (kind === 'coin') {
        tone(ctx, 'sine', 880, 880, 0.11, 0.09, 0);
        tone(ctx, 'sine', 1320, 1320, 0.18, 0.09, 0.08);
      } else if (kind === 'hammer') {
        tone(ctx, 'square', 170, 75, 0.1, 0.07, 0);
        tone(ctx, 'triangle', 460, 390, 0.12, 0.06, 0.05);
      } else if (kind === 'horn') {
        tone(ctx, 'sawtooth', 196, 261, 0.34, 0.045, 0);
        tone(ctx, 'triangle', 294, 392, 0.3, 0.05, 0.08);
      } else if (kind === 'fanfare') {
        tone(ctx, 'triangle', 523, 523, 0.12, 0.08, 0);
        tone(ctx, 'triangle', 659, 659, 0.12, 0.08, 0.09);
        tone(ctx, 'triangle', 784, 784, 0.14, 0.08, 0.18);
        tone(ctx, 'sine', 1046, 1046, 0.28, 0.09, 0.28);
      }
    } catch (_) {}
  }

  // ===== UI Helpers =====
  function spawnFloatingReward(text) {
    const el = document.createElement('div');
    el.className = 'ts-float-reward';
    el.textContent = text;
    document.body.appendChild(el);
    setTimeout(() => {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 1500);
  }

  let toastTimer = null;
  function showToast(msg) {
    let el = document.getElementById('ts-ex-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'ts-ex-toast';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  function checkAchievements() {
    let newly = 0;
    for (let i = 0; i < ACHIEVEMENTS.length; i++) {
      const a = ACHIEVEMENTS[i];
      if (extras.unlocked.indexOf(a.id) === -1 && a.check(extras)) {
        extras.unlocked.push(a.id);
        newly++;
        showToast('🏆 Conquista: ' + a.name);
        playSfx('fanfare');
      }
    }
    if (newly > 0) saveExtras();
  }

  function commitSaveAndReload(updatedSave, delayMs) {
    isCommittingReload = true;
    origSetItem.call(localStorage, SAVE_KEY, JSON.stringify(updatedSave));
    Storage.prototype.setItem = function (k, v) {
      if (this === localStorage && k === SAVE_KEY) return;
      return origSetItem.call(this, k, v);
    };
    setTimeout(() => location.reload(), delayMs || 700);
  }

  function grantBonus(goldAmt, resAmt, label, onBeforeReload) {
    const save = readGameSave();
    if (!save) {
      showToast('Faça 1 ação no jogo primeiro para criar o save.');
      return false;
    }
    const found = findCurrencyAndResources(save);
    if (!found.goldPath && found.resPaths.length === 0) {
      showToast('Campo de ouro não detectado. Confira no painel ADM.');
      return false;
    }
    if (found.goldPath && goldAmt > 0) {
      const cur = Number(getByPath(save, found.goldPath)) || 0;
      setByPath(save, found.goldPath, cur + goldAmt);
    }
    if (resAmt > 0) {
      for (let i = 0; i < found.resPaths.length; i++) {
        const curR = Number(getByPath(save, found.resPaths[i])) || 0;
        setByPath(save, found.resPaths[i], curR + resAmt);
      }
    }
    extras.stats.claims += 1;
    extras.stats.totalGoldEarned += goldAmt;
    extras.lastSeenAt = Date.now();
    if (onBeforeReload) onBeforeReload();
    checkAchievements();
    saveExtras();
    playSfx('fanfare');
    vibrate(45);
    spawnFloatingReward('🪙 +' + goldAmt.toLocaleString('pt-BR') + ' ' + label);
    commitSaveAndReload(save, 780);
    return true;
  }

  function isDailyReady() {
    return extras.daily.lastClaimDate !== todayStr(0);
  }

  function nextDailyDay() {
    if (extras.daily.lastClaimDate === todayStr(0)) return extras.daily.streak || 1;
    if (extras.daily.lastClaimDate === todayStr(-1)) return ((extras.daily.streak || 0) % 7) + 1;
    return 1;
  }

  function eventRemainingMs() {
    return Math.max(0, extras.lastEventClaimAt + EVENT_COOLDOWN_MS - Date.now());
  }

  function isEventReady() {
    return eventRemainingMs() <= 0;
  }

  function formatMMSS(ms) {
    const totalSec = Math.ceil(ms / 1000);
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function formatDuration(ms) {
    const min = Math.floor(ms / 60000);
    if (min < 60) return min + ' min';
    const h = Math.floor(min / 60);
    const rem = min % 60;
    return rem > 0 ? h + 'h ' + rem + 'min' : h + 'h';
  }

  function encodeSavePayload() {
    const payload = JSON.stringify({ game: readGameSave(), extras: extras });
    return btoa(unescape(encodeURIComponent(payload)));
  }

  function decodeSavePayload(raw) {
    const txt = (raw || '').trim();
    if (!txt) throw new Error('Cole o código antes de importar.');
    if (txt.charAt(0) === '{') {
      const obj = JSON.parse(txt);
      return obj.game ? obj : { game: obj, extras: null };
    }
    const decoded = decodeURIComponent(escape(atob(txt)));
    const obj = JSON.parse(decoded);
    return obj.game ? obj : { game: obj, extras: null };
  }

  // ===== Ciclo Dia / Pôr do Sol / Noite =====
  function resolveTheme(mode) {
    if (mode !== 'auto') return mode;
    const h = new Date().getHours();
    if (h >= 19 || h <= 5) return 'night';
    if (h >= 17 && h <= 18) return 'sunset';
    return 'day';
  }

  function applyTheme(layer) {
    const active = resolveTheme(extras.theme);
    if (active === 'night') {
      layer.style.background = 'linear-gradient(180deg, rgba(12,20,52,.28) 0%, rgba(18,28,60,.18) 100%)';
    } else if (active === 'sunset') {
      layer.style.background = 'linear-gradient(180deg, rgba(235,105,40,.18) 0%, rgba(120,45,70,.12) 100%)';
    } else {
      layer.style.background = 'linear-gradient(180deg, rgba(255,242,190,.06) 0%, rgba(255,242,190,0) 100%)';
    }
  }

  // ===== Alinhamento do botão flutuante e folga abaixo da Fila de Construção =====
  function applyDockClearance() {
    const nav = document.querySelector('.hud-bottom');
    let navH = 68;
    if (nav) {
      const r = nav.getBoundingClientRect();
      const dist = Math.ceil(window.innerHeight - r.top);
      if (dist > 30 && dist < 140) navH = dist;
      else if (r.height > 20) navH = Math.ceil(r.height);
    }
    const dockBottom = navH + 6;
    document.documentElement.style.setProperty('--ts-dock-bottom', dockBottom + 'px');

    const needPad = dockBottom + 44;
    let scroller = document.querySelector('main, .app, #app, .game-container');
    if (!scroller && nav && nav.previousElementSibling) {
      const prev = nav.previousElementSibling;
      const ov = getComputedStyle(prev).overflowY;
      if (ov === 'auto' || ov === 'scroll') scroller = prev;
    }
    if (scroller) {
      const cur = parseFloat(getComputedStyle(scroller).paddingBottom) || 0;
      if (cur < needPad) scroller.style.paddingBottom = needPad + 'px';
    } else {
      const bodyPad = parseFloat(getComputedStyle(document.body).paddingBottom) || 0;
      let spacer = document.getElementById('ts-dock-spacer');
      if (!spacer) {
        spacer = document.createElement('div');
        spacer.id = 'ts-dock-spacer';
        spacer.style.cssText = 'width:100%;pointer-events:none;flex-shrink:0;';
        if (nav && nav.parentNode) nav.parentNode.insertBefore(spacer, nav);
        else document.body.appendChild(spacer);
      }
      spacer.style.height = Math.max(0, needPad - bodyPad) + 'px';
    }
  }

  function injectStyles() {
    const css = document.createElement('style');
    css.textContent = `
      #ts-daynight-layer {
        position: fixed; inset: 0; pointer-events: none; z-index: 400;
        transition: background 1s ease;
      }
      #ts-extras-dock {
        position: fixed; bottom: var(--ts-dock-bottom, 74px); right: 10px; z-index: 999990;
        display: flex; align-items: center; gap: 6px;
      }
      .ts-dock-btn {
        position: relative; background: rgba(36,28,19,.94); color: #f5d073;
        border: 1px solid #c9a24b; border-radius: 9px; padding: 6px 11px;
        font: 700 11px/1 system-ui, sans-serif; cursor: pointer;
        box-shadow: 0 3px 10px rgba(0,0,0,.55); min-height: 28px;
      }
      /* Mantém o botão ADM (quando ativo) alinhado com o Extras */
      #ts-admin-btn {
        bottom: var(--ts-dock-bottom, 74px) !important;
        left: 10px !important;
        padding: 6px 10px !important;
        font-size: 11px !important;
        min-height: 28px !important;
        border-radius: 9px !important;
        background: rgba(36,28,19,.94) !important;
      }
      #ts-extras-badge {
        position: absolute; top: -4px; right: -4px; width: 10px; height: 10px;
        border-radius: 50%; background: #e53935; border: 1.5px solid #171310; display: none;
      }
      #ts-extras-overlay, #ts-offline-overlay {
        position: fixed; inset: 0; z-index: 999997; background: rgba(0,0,0,.74);
        display: none; align-items: center; justify-content: center;
        padding: 12px; box-sizing: border-box;
      }
      .ts-ex-card {
        width: 100%; max-width: 380px; max-height: 86vh; overflow-y: auto;
        background: #1a140f; color: #f0e6d2; border: 1px solid #c9a24b;
        border-radius: 14px; padding: 14px; box-sizing: border-box;
        font: 14px/1.4 system-ui, sans-serif; box-shadow: 0 12px 32px rgba(0,0,0,.78);
      }
      .ts-ex-head {
        display: flex; justify-content: space-between; align-items: center;
        margin-bottom: 10px; border-bottom: 1px solid #3f3222; padding-bottom: 8px;
      }
      .ts-ex-head h3 { margin: 0; font-size: 16px; color: #f5d073; }
      .ts-ex-close {
        background: transparent; border: none; color: #cbbba0; font-size: 18px;
        cursor: pointer; padding: 2px 6px;
      }
      .ts-ex-tabs { display: grid; grid-template-columns: repeat(5, 1fr); gap: 4px; margin-bottom: 12px; }
      .ts-ex-tab {
        background: #261e16; color: #cbbba0; border: 1px solid #4a3b28;
        border-radius: 8px; padding: 8px 2px; font: 700 11px/1 system-ui, sans-serif;
        cursor: pointer; white-space: nowrap; text-align: center;
      }
      .ts-ex-tab.active { background: #c9a24b; color: #171310; border-color: #f5d073; }
      .ts-ex-pane { display: none; }
      .ts-ex-pane.active { display: block; }
      .ts-daily-grid {
        display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-bottom: 10px;
      }
      .ts-day-box {
        background: #282018; border: 1px solid #4f3f2b; border-radius: 8px;
        padding: 7px 4px; text-align: center; font-size: 11px; color: #d8c8ae;
      }
      .ts-day-box.day7 { grid-column: span 2; background: #312516; border-color: #c9a24b; }
      .ts-day-box.done { opacity: .55; border-color: #4f7942; }
      .ts-day-box.today { border: 1.5px solid #f5d073; background: #3a2c19; color: #fff2c6; }
      .ts-ex-btn {
        width: 100%; min-height: 40px; border-radius: 9px; border: 1px solid #f5d073;
        background: #c9a24b; color: #171310; font: 700 13px/1 system-ui, sans-serif;
        cursor: pointer; padding: 8px; margin-top: 6px; box-sizing: border-box;
      }
      .ts-ex-btn.alt { background: #2c2218; color: #f5d073; border-color: #7b602d; }
      .ts-ex-btn:disabled { opacity: .48; cursor: default; }
      .ts-ach-item {
        display: flex; justify-content: space-between; align-items: center; gap: 8px;
        padding: 7px 8px; margin-top: 6px; background: #241c15; border-radius: 8px;
        border: 1px solid #3f3222; font-size: 12px;
      }
      .ts-ach-item.ok { border-color: #6b9e56; background: #1e271b; }
      .ts-theme-row { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-top: 8px; }
      .ts-ex-textarea {
        width: 100%; height: 105px; box-sizing: border-box; margin-top: 8px;
        background: #261f18; color: #f0e6d2; border: 1px solid #594932;
        border-radius: 8px; padding: 8px; font: 11px/1.3 monospace;
      }
      /* Heróis */
      .ts-hero-select {
        width: 100%; box-sizing: border-box; background: #261f18; color: #f0e6d2;
        border: 1px solid #594932; border-radius: 8px; padding: 7px 8px; font-size: 12px;
        margin-top: 4px;
      }
      .ts-hero-bulk { display: flex; gap: 5px; margin: 8px 0; }
      .ts-hero-mini {
        flex: 1; min-height: 32px; background: #2e2418; color: #f5d073;
        border: 1px solid #7b602d; border-radius: 7px; padding: 5px 4px;
        font: 700 11px/1 system-ui, sans-serif; cursor: pointer;
      }
      .ts-hero-mini.gold { background: #c9a24b; color: #171310; border-color: #f5d073; }
      .ts-hero-chk {
        display: flex; align-items: center; gap: 6px; font-size: 11px; color: #cbbba0;
        margin: 6px 0 8px; user-select: none;
      }
      .ts-hero-card {
        background: #241c15; border: 1px solid #453624; border-radius: 10px;
        padding: 9px; margin-bottom: 8px;
      }
      .ts-hero-top {
        display: flex; justify-content: space-between; align-items: center; gap: 6px;
      }
      .ts-hero-name { font-weight: 700; font-size: 13px; color: #f5e6c8; }
      .ts-hero-rarity {
        font-size: 10px; padding: 2px 6px; border-radius: 999px; margin-left: 4px;
        background: #33291f; color: #d8c8ae; border: 1px solid #5e4b35; vertical-align: middle;
      }
      .ts-hero-rarity.r-rare { color: #8ec5ff; border-color: #3f84d6; }
      .ts-hero-rarity.r-epic { color: #ddb3ff; border-color: #9e57df; }
      .ts-hero-rarity.r-legend { color: #ffe27a; border-color: #c9a24b; background: #3b2a0f; }
      .ts-hero-rarity.r-myth { color: #ff9a9a; border-color: #d64545; background: #3b1717; }
      .ts-hero-lvl {
        font-weight: 800; font-size: 12px; color: #ffe27a; white-space: nowrap;
        background: #332614; border: 1px solid #8a6d33; border-radius: 7px; padding: 3px 7px;
      }
      .ts-hero-path {
        font: 10px/1.2 monospace; color: #9c8c73; margin: 3px 0 6px; word-break: break-all;
      }
      .ts-hero-row { display: flex; gap: 4px; margin-top: 5px; align-items: center; }
      .ts-hero-input {
        flex: 1; min-width: 0; background: #19130e; color: #f0e6d2;
        border: 1px solid #594932; border-radius: 7px; padding: 6px 8px;
        font-size: 12px; box-sizing: border-box;
      }
      .ts-hero-extra-row {
        display: flex; justify-content: space-between; align-items: center; gap: 6px;
        margin-top: 6px; padding-top: 6px; border-top: 1px dashed #3e3121;
        font-size: 11px; color: #e2cfa8;
      }
      #ts-hero-msg { font-size: 11px; color: #9be39b; min-height: 15px; margin: 6px 0 2px; }
      .ts-float-reward {
        position: fixed; left: 50%; top: 52%; transform: translateX(-50%);
        z-index: 1000000; pointer-events: none; color: #ffe27a;
        font: 800 18px/1 system-ui, sans-serif; text-shadow: 0 2px 8px #000;
        animation: tsFloatUp 1.45s ease forwards;
      }
      @keyframes tsFloatUp {
        0% { opacity: 0; transform: translate(-50%, 10px) scale(.85); }
        18% { opacity: 1; transform: translate(-50%, -18px) scale(1.06); }
        100% { opacity: 0; transform: translate(-50%, -115px) scale(1); }
      }
      #ts-ex-toast {
        position: fixed; top: 18px; left: 50%; transform: translateX(-50%);
        z-index: 1000001; background: #231a12; color: #f5d073;
        border: 1px solid #c9a24b; border-radius: 10px; padding: 9px 14px;
        font: 700 12px/1.3 system-ui, sans-serif; opacity: 0; pointer-events: none;
        transition: opacity .25s ease; box-shadow: 0 6px 18px rgba(0,0,0,.6);
        max-width: 88vw; text-align: center;
      }
      #ts-ex-toast.show { opacity: 1; }
    `;
    document.head.appendChild(css);
  }

  function mount() {
    injectStyles();

    const dayNightLayer = document.createElement('div');
    dayNightLayer.id = 'ts-daynight-layer';
    document.body.appendChild(dayNightLayer);
    applyTheme(dayNightLayer);

    // Dock compacto sem botão de som duplicado
    const dock = document.createElement('div');
    dock.id = 'ts-extras-dock';
    dock.innerHTML = `
      <button type="button" class="ts-dock-btn" id="ts-extras-btn">
        🎁 Extras
        <span id="ts-extras-badge"></span>
      </button>
    `;
    document.body.appendChild(dock);

    const openBtn = dock.querySelector('#ts-extras-btn');
    const badgeEl = dock.querySelector('#ts-extras-badge');

    function refreshDock() {
      badgeEl.style.display = isDailyReady() || isEventReady() ? 'block' : 'none';
    }

    const overlay = document.createElement('div');
    overlay.id = 'ts-extras-overlay';
    overlay.innerHTML = `
      <div class="ts-ex-card">
        <div class="ts-ex-head">
          <h3>👑 Extras do Reino</h3>
          <button type="button" class="ts-ex-close" id="ts-ex-close" aria-label="Fechar">✕</button>
        </div>
        <div class="ts-ex-tabs">
          <button type="button" class="ts-ex-tab active" data-pane="daily">Bônus</button>
          <button type="button" class="ts-ex-tab" data-pane="heroes">Heróis</button>
          <button type="button" class="ts-ex-tab" data-pane="event">Evento</button>
          <button type="button" class="ts-ex-tab" data-pane="theme">Clima</button>
          <button type="button" class="ts-ex-tab" data-pane="save">Save</button>
        </div>

        <div class="ts-ex-pane active" id="ts-pane-daily">
          <div style="font-size:12px;color:#cbbba0;margin-bottom:8px;">Recompensa diária (sequência de 7 dias):</div>
          <div class="ts-daily-grid" id="ts-daily-grid"></div>
          <button type="button" class="ts-ex-btn" id="ts-daily-claim"></button>
          <div style="font-size:12px;color:#f5d073;margin-top:14px;font-weight:700;">🏆 Conquistas</div>
          <div id="ts-ach-list"></div>
        </div>

        <div class="ts-ex-pane" id="ts-pane-heroes">
          <div id="ts-hero-col-wrap" style="display:none;margin-bottom:6px;">
            <label for="ts-hero-col-select" style="font-size:11px;color:#cbbba0;">Pasta de heróis no save:</label>
            <select id="ts-hero-col-select" class="ts-hero-select"></select>
          </div>
          <div class="ts-hero-bulk">
            <button type="button" class="ts-hero-mini" id="ts-hero-all-1">+1 todos</button>
            <button type="button" class="ts-hero-mini" id="ts-hero-all-5">+5 todos</button>
            <button type="button" class="ts-hero-mini" id="ts-hero-undo">Desfazer</button>
          </div>
          <label class="ts-hero-chk">
            <input type="checkbox" id="ts-hero-charge" />
            <span>Cobrar ouro ao subir (100 × nível atual)</span>
          </label>
          <div id="ts-hero-list"></div>
          <div id="ts-hero-msg"></div>
          <button type="button" class="ts-ex-btn" id="ts-hero-save" disabled>Salvar Níveis e Aplicar (Recarregar)</button>
          <details style="margin-top:10px;font-size:11px;color:#cbbba0;">
            <summary>Ver JSON dos heróis / save</summary>
            <textarea class="ts-ex-textarea" id="ts-hero-json" readonly></textarea>
          </details>
        </div>

        <div class="ts-ex-pane" id="ts-pane-event">
          <div style="font-size:13px;color:#f0e6d2;margin-bottom:6px;">🚚 <b>Caravana Real / Baú da Muralha</b></div>
          <div style="font-size:12px;color:#cbbba0;margin-bottom:12px;">
            A cada 10 minutos uma caravana cruza a cidadela trazendo ouro e suprimentos extras.
          </div>
          <div id="ts-event-timer" style="text-align:center;font-size:20px;font-weight:800;color:#f5d073;margin:10px 0;"></div>
          <button type="button" class="ts-ex-btn" id="ts-event-claim">Coletar Caravana</button>
        </div>

        <div class="ts-ex-pane" id="ts-pane-theme">
          <div style="font-size:12px;color:#cbbba0;">Escolha a iluminação da cidadela:</div>
          <div class="ts-theme-row" id="ts-theme-row">
            <button type="button" class="ts-ex-btn alt" data-theme="auto">🕒 Automático</button>
            <button type="button" class="ts-ex-btn alt" data-theme="day">☀️ Dia</button>
            <button type="button" class="ts-ex-btn alt" data-theme="sunset">🌅 Pôr do Sol</button>
            <button type="button" class="ts-ex-btn alt" data-theme="night">🌙 Noite</button>
          </div>
          <div style="font-size:12px;color:#cbbba0;margin-top:14px;">Sons extras e vibração (o som principal fica no topo do jogo):</div>
          <button type="button" class="ts-ex-btn alt" id="ts-snd-toggle-pane"></button>
        </div>

        <div class="ts-ex-pane" id="ts-pane-save">
          <div style="font-size:12px;color:#cbbba0;">
            Exporte para backup ou para transferir seu progresso entre o navegador e o APK.
          </div>
          <button type="button" class="ts-ex-btn alt" id="ts-save-export">Gerar e Copiar Código</button>
          <textarea class="ts-ex-textarea" id="ts-save-box" placeholder="Toque em Gerar ou cole aqui o código de backup..."></textarea>
          <button type="button" class="ts-ex-btn" id="ts-save-import">Importar Código e Recarregar</button>
          <div id="ts-save-msg" style="font-size:12px;color:#9be39b;margin-top:8px;min-height:16px;"></div>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    // Modal "Enquanto você esteve fora"
    const offlineOverlay = document.createElement('div');
    offlineOverlay.id = 'ts-offline-overlay';
    offlineOverlay.innerHTML = `
      <div class="ts-ex-card" style="text-align:center;">
        <div class="ts-ex-head" style="justify-content:center;">
          <h3>📜 Enquanto você esteve fora</h3>
        </div>
        <div id="ts-off-time" style="font-size:13px;color:#cbbba0;margin-bottom:10px;"></div>
        <div id="ts-off-loot" style="font-size:18px;font-weight:800;color:#ffe27a;margin-bottom:14px;"></div>
        <button type="button" class="ts-ex-btn" id="ts-off-claim">Coletar Tudo</button>
        <button type="button" class="ts-ex-btn alt" id="ts-off-later">Fechar</button>
      </div>
    `;
    document.body.appendChild(offlineOverlay);

    // ===== Estado e lógica da aba Heróis =====
    let heroDraft = null;
    let heroCollections = [];
    let selectedHeroColId = '';
    let heroDirtyCount = 0;

    const heroColWrap = overlay.querySelector('#ts-hero-col-wrap');
    const heroColSelect = overlay.querySelector('#ts-hero-col-select');
    const heroChargeChk = overlay.querySelector('#ts-hero-charge');
    const heroListEl = overlay.querySelector('#ts-hero-list');
    const heroMsgEl = overlay.querySelector('#ts-hero-msg');
    const heroSaveBtn = overlay.querySelector('#ts-hero-save');
    const heroJsonEl = overlay.querySelector('#ts-hero-json');

    function setHeroMsg(txt, isError) {
      heroMsgEl.style.color = isError ? '#f59f9f' : '#9be39b';
      heroMsgEl.textContent = txt || '';
    }

    function updateHeroSaveBtn() {
      if (heroDirtyCount > 0) {
        heroSaveBtn.disabled = false;
        heroSaveBtn.textContent = 'Salvar ' + heroDirtyCount + ' alteração(ões) e Recarregar';
      } else {
        heroSaveBtn.disabled = true;
        heroSaveBtn.textContent = 'Salvar Níveis e Aplicar (Recarregar)';
      }
    }

    function loadHeroDraftIfClean() {
      if (heroDirtyCount > 0 && heroDraft) return;
      heroDraft = readGameSave();
      heroCollections = discoverHeroCollections(heroDraft);
      if (heroCollections.length > 0) {
        const exists = heroCollections.some((c) => c.id === selectedHeroColId);
        if (!exists) selectedHeroColId = heroCollections[0].id;
      } else {
        selectedHeroColId = '';
      }
    }

    function getActiveHeroCol() {
      return heroCollections.find((c) => c.id === selectedHeroColId) || heroCollections[0] || null;
    }

    function trySetHeroLevel(item, rawNext) {
      if (!heroDraft || !item.levelPath) return false;
      const cur = Number(getByPath(heroDraft, item.levelPath)) || 0;
      const next = Math.min(9999, Math.max(0, Math.floor(rawNext)));
      if (next === cur) return false;

      if (heroChargeChk.checked && next > cur) {
        const curInfo = findCurrencyAndResources(heroDraft);
        if (!curInfo.goldPath) {
          setHeroMsg('Ouro não encontrado no save para cobrar.', true);
          return false;
        }
        const cost = calcUpgradeCost(cur, next);
        const curGold = Number(getByPath(heroDraft, curInfo.goldPath)) || 0;
        if (curGold < cost) {
          setHeroMsg('Ouro insuficiente! Precisa de ' + cost.toLocaleString('pt-BR') + ' ouro.', true);
          playSfx('tap');
          return false;
        }
        setByPath(heroDraft, curInfo.goldPath, curGold - cost);
      }

      setByPath(heroDraft, item.levelPath, next);
      heroDirtyCount++;
      playSfx('hammer');
      vibrate(15);
      setHeroMsg(item.name + ' → Nível ' + next + ' (toque em Salvar para aplicar).', false);
      return true;
    }

    function renderHeroesPane() {
      loadHeroDraftIfClean();
      heroColSelect.textContent = '';
      heroListEl.textContent = '';
      updateHeroSaveBtn();

      if (!heroDraft) {
        heroColWrap.style.display = 'none';
        heroJsonEl.value = '';
        setHeroMsg('Save "' + SAVE_KEY + '" não encontrado. Faça 1 ação no jogo primeiro.', true);
        return;
      }

      if (heroCollections.length === 0) {
        heroColWrap.style.display = 'none';
        heroJsonEl.value = JSON.stringify(heroDraft, null, 2);
        const empty = document.createElement('div');
        empty.style.cssText = 'font-size:12px;color:#cbbba0;background:#241c15;border:1px solid #453624;border-radius:9px;padding:10px;';
        empty.textContent = 'Nenhuma pasta de heróis foi reconhecida automaticamente. Abra "Ver JSON dos heróis / save" abaixo, copie e mande no chat para eu mapear o campo exato.';
        heroListEl.appendChild(empty);
        return;
      }

      heroColWrap.style.display = 'block';
      heroCollections.forEach((c) => {
        const opt = document.createElement('option');
        opt.value = c.id;
        opt.textContent = c.id + ' (' + c.count + ')';
        if (c.id === selectedHeroColId) opt.selected = true;
        heroColSelect.appendChild(opt);
      });

      const col = getActiveHeroCol();
      const items = extractHeroItems(heroDraft, col);
      const rawTarget = getByPath(heroDraft, col.path);
      heroJsonEl.value = JSON.stringify(rawTarget, null, 2);

      items.forEach((item) => {
        const card = document.createElement('div');
        card.className = 'ts-hero-card';

        const top = document.createElement('div');
        top.className = 'ts-hero-top';

        const left = document.createElement('div');
        left.style.minWidth = '0';
        const nm = document.createElement('span');
        nm.className = 'ts-hero-name';
        nm.textContent = item.name;
        left.appendChild(nm);

        if (item.rarity) {
          const rb = document.createElement('span');
          rb.className = 'ts-hero-rarity ' + rarityClass(item.rarity);
          rb.textContent = item.rarity;
          left.appendChild(rb);
        }
        top.appendChild(left);

        const lvlBadge = document.createElement('span');
        lvlBadge.className = 'ts-hero-lvl';
        lvlBadge.textContent = item.level !== null
          ? 'Nv. ' + Math.floor(item.level).toLocaleString('pt-BR')
          : '★ ' + Math.floor(item.stars || 0);
        top.appendChild(lvlBadge);
        card.appendChild(top);

        const pathHint = document.createElement('div');
        pathHint.className = 'ts-hero-path';
        pathHint.textContent =
          (item.levelPath ? formatPathHint(item.levelPath) : formatPathHint(item.starPath)) +
          (item.xp !== null ? ' · XP: ' + Math.floor(item.xp).toLocaleString('pt-BR') : '');
        card.appendChild(pathHint);

        if (item.levelPath) {
          const row1 = document.createElement('div');
          row1.className = 'ts-hero-row';
          [
            ['-1', -1],
            ['+1', 1],
            ['+5', 5],
            ['+10', 10]
          ].forEach(([lbl, delta]) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'ts-hero-mini' + (delta === 1 ? ' gold' : '');
            b.textContent = lbl;
            b.addEventListener('click', () => {
              const cur = Number(getByPath(heroDraft, item.levelPath)) || 0;
              if (trySetHeroLevel(item, cur + delta)) renderHeroesPane();
            });
            row1.appendChild(b);
          });
          card.appendChild(row1);

          const row2 = document.createElement('div');
          row2.className = 'ts-hero-row';
          const inp = document.createElement('input');
          inp.type = 'number';
          inp.inputMode = 'numeric';
          inp.className = 'ts-hero-input';
          inp.placeholder = 'Nível exato';
          inp.value = String(Math.floor(item.level));
          const setBtn = document.createElement('button');
          setBtn.type = 'button';
          setBtn.className = 'ts-hero-mini';
          setBtn.style.flex = '0 0 72px';
          setBtn.textContent = 'Definir';
          setBtn.addEventListener('click', () => {
            const v = Number(inp.value);
            if (!Number.isFinite(v)) return;
            if (trySetHeroLevel(item, v)) renderHeroesPane();
          });
          row2.appendChild(inp);
          row2.appendChild(setBtn);
          card.appendChild(row2);
        }

        if (item.starPath || item.unlockPath) {
          const ex = document.createElement('div');
          ex.className = 'ts-hero-extra-row';
          if (item.starPath) {
            const sLbl = document.createElement('span');
            sLbl.textContent = '★ Estrelas: ' + Math.floor(item.stars || 0);
            ex.appendChild(sLbl);
            const sBtns = document.createElement('div');
            sBtns.style.cssText = 'display:flex;gap:4px;';
            [
              ['-', -1],
              ['+', 1]
            ].forEach(([lbl, delta]) => {
              const sb = document.createElement('button');
              sb.type = 'button';
              sb.className = 'ts-hero-mini';
              sb.style.cssText = 'flex:0 0 32px;min-height:26px;';
              sb.textContent = lbl;
              sb.addEventListener('click', () => {
                const cur = Number(getByPath(heroDraft, item.starPath)) || 0;
                const next = Math.max(0, Math.min(99, cur + delta));
                if (next === cur) return;
                setByPath(heroDraft, item.starPath, next);
                heroDirtyCount++;
                playSfx('coin');
                setHeroMsg(item.name + ' → ' + next + '★ (toque em Salvar para aplicar).', false);
                renderHeroesPane();
              });
              sBtns.appendChild(sb);
            });
            ex.appendChild(sBtns);
          }
          if (item.unlockPath && item.unlocked === false) {
            const uBtn = document.createElement('button');
            uBtn.type = 'button';
            uBtn.className = 'ts-hero-mini gold';
            uBtn.style.cssText = 'flex:0 0 auto;padding:5px 8px;min-height:26px;';
            uBtn.textContent = '🔓 Desbloquear';
            uBtn.addEventListener('click', () => {
              setByPath(heroDraft, item.unlockPath, true);
              heroDirtyCount++;
              playSfx('fanfare');
              setHeroMsg(item.name + ' desbloqueado! (toque em Salvar para aplicar).', false);
              renderHeroesPane();
            });
            ex.appendChild(uBtn);
          }
          card.appendChild(ex);
        }

        heroListEl.appendChild(card);
      });
    }

    heroColSelect.addEventListener('change', () => {
      selectedHeroColId = heroColSelect.value;
      renderHeroesPane();
    });

    function boostAllHeroes(delta) {
      loadHeroDraftIfClean();
      const col = getActiveHeroCol();
      if (!col || !heroDraft) return;
      const items = extractHeroItems(heroDraft, col);
      let okCount = 0;
      for (let i = 0; i < items.length; i++) {
        if (!items[i].levelPath) continue;
        const cur = Number(getByPath(heroDraft, items[i].levelPath)) || 0;
        if (trySetHeroLevel(items[i], cur + delta)) okCount++;
        else if (heroChargeChk.checked) break;
      }
      if (okCount > 0) {
        setHeroMsg('+' + delta + ' aplicado em ' + okCount + ' herói(s). Toque em Salvar!', false);
      }
      renderHeroesPane();
    }

    overlay.querySelector('#ts-hero-all-1').addEventListener('click', () => boostAllHeroes(1));
    overlay.querySelector('#ts-hero-all-5').addEventListener('click', () => boostAllHeroes(5));

    overlay.querySelector('#ts-hero-undo').addEventListener('click', () => {
      heroDirtyCount = 0;
      heroDraft = null;
      setHeroMsg('Alterações descartadas.', false);
      renderHeroesPane();
    });

    heroSaveBtn.addEventListener('click', () => {
      if (!heroDraft || heroDirtyCount <= 0) return;
      playSfx('fanfare');
      vibrate(45);
      spawnFloatingReward('⚔️ Heróis atualizados!');
      extras.lastSeenAt = Date.now();
      saveExtras();
      commitSaveAndReload(heroDraft, 700);
    });

    // ===== Render das outras abas =====
    function renderDailyAndAch() {
      const grid = overlay.querySelector('#ts-daily-grid');
      const claimBtn = overlay.querySelector('#ts-daily-claim');
      const ready = isDailyReady();
      const targetDay = nextDailyDay();
      grid.textContent = '';

      for (let i = 0; i < DAILY_REWARDS.length; i++) {
        const r = DAILY_REWARDS[i];
        const box = document.createElement('div');
        box.className = 'ts-day-box' + (r.day === 7 ? ' day7' : '');
        const done = (!ready && r.day <= targetDay) || (ready && r.day < targetDay);
        if (done) box.classList.add('done');
        else if (ready && r.day === targetDay) box.classList.add('today');
        box.innerHTML = '<b>Dia ' + r.day + '</b><br>🪙 ' + r.gold.toLocaleString('pt-BR') + (done ? '<br>✅' : '');
        grid.appendChild(box);
      }

      if (ready) {
        const rew = DAILY_REWARDS[targetDay - 1];
        claimBtn.disabled = false;
        claimBtn.textContent = 'Coletar Dia ' + targetDay + ' (+' + rew.gold.toLocaleString('pt-BR') + ' ouro)';
      } else {
        claimBtn.disabled = true;
        claimBtn.textContent = 'Bônus de hoje já coletado ✅';
      }

      const achList = overlay.querySelector('#ts-ach-list');
      achList.textContent = '';
      for (let j = 0; j < ACHIEVEMENTS.length; j++) {
        const a = ACHIEVEMENTS[j];
        const ok = extras.unlocked.indexOf(a.id) !== -1;
        const row = document.createElement('div');
        row.className = 'ts-ach-item' + (ok ? ' ok' : '');
        row.innerHTML =
          '<div><b>' + (ok ? '🏆 ' : '🔒 ') + a.name + '</b><br><span style="color:#cbbba0;">' + a.desc + '</span></div>' +
          '<span>' + (ok ? 'OK' : '...') + '</span>';
        achList.appendChild(row);
      }
    }

    function renderEvent() {
      const rem = eventRemainingMs();
      const timerEl = overlay.querySelector('#ts-event-timer');
      const btn = overlay.querySelector('#ts-event-claim');
      if (rem <= 0) {
        timerEl.textContent = 'PRONTO!';
        btn.disabled = false;
      } else {
        timerEl.textContent = formatMMSS(rem);
        btn.disabled = true;
      }
    }

    function renderThemePane() {
      overlay.querySelectorAll('#ts-theme-row button').forEach((b) => {
        const active = b.getAttribute('data-theme') === extras.theme;
        b.style.borderColor = active ? '#f5d073' : '#7b602d';
        b.style.background = active ? '#c9a24b' : '#2c2218';
        b.style.color = active ? '#171310' : '#f5d073';
      });
      overlay.querySelector('#ts-snd-toggle-pane').textContent = extras.sound
        ? '🔊 Sons extras e vibração: LIGADO'
        : '🔇 Sons extras e vibração: DESLIGADO';
    }

    function renderAll() {
      refreshDock();
      renderDailyAndAch();
      renderHeroesPane();
      renderEvent();
      renderThemePane();
    }

    openBtn.addEventListener('click', () => {
      playSfx('tap');
      vibrate(12);
      renderAll();
      overlay.style.display = 'flex';
    });

    overlay.querySelector('#ts-ex-close').addEventListener('click', () => {
      overlay.style.display = 'none';
    });

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) overlay.style.display = 'none';
    });

    overlay.querySelectorAll('.ts-ex-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        playSfx('tap');
        const id = tab.getAttribute('data-pane');
        overlay.querySelectorAll('.ts-ex-tab').forEach((t) => t.classList.toggle('active', t === tab));
        overlay.querySelectorAll('.ts-ex-pane').forEach((p) => p.classList.toggle('active', p.id === 'ts-pane-' + id));
        if (id === 'heroes') renderHeroesPane();
      });
    });

    overlay.querySelector('#ts-daily-claim').addEventListener('click', () => {
      if (!isDailyReady()) return;
      const day = nextDailyDay();
      const rew = DAILY_REWARDS[day - 1];
      grantBonus(rew.gold, rew.res, '(Dia ' + day + ')', () => {
        extras.daily.streak = day;
        extras.daily.lastClaimDate = todayStr(0);
      });
    });

    overlay.querySelector('#ts-event-claim').addEventListener('click', () => {
      if (!isEventReady()) return;
      const gold = 250 + Math.floor(Math.random() * 651);
      const res = 500 + Math.floor(Math.random() * 1001);
      grantBonus(gold, res, '(Caravana)', () => {
        extras.lastEventClaimAt = Date.now();
      });
    });

    overlay.querySelectorAll('#ts-theme-row button').forEach((btn) => {
      btn.addEventListener('click', () => {
        extras.theme = btn.getAttribute('data-theme');
        saveExtras();
        applyTheme(dayNightLayer);
        renderThemePane();
        playSfx('tap');
      });
    });

    overlay.querySelector('#ts-snd-toggle-pane').addEventListener('click', () => {
      extras.sound = !extras.sound;
      saveExtras();
      renderThemePane();
      if (extras.sound) playSfx('coin');
    });

    const saveBox = overlay.querySelector('#ts-save-box');
    const saveMsg = overlay.querySelector('#ts-save-msg');

    overlay.querySelector('#ts-save-export').addEventListener('click', () => {
      try {
        const code = encodeSavePayload();
        saveBox.value = code;
        saveBox.select();
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(code).catch(() => {});
        } else {
          try { document.execCommand('copy'); } catch (_) {}
        }
        saveMsg.style.color = '#9be39b';
        saveMsg.textContent = 'Código gerado! Guarde em local seguro.';
        playSfx('coin');
      } catch (err) {
        saveMsg.style.color = '#f59f9f';
        saveMsg.textContent = 'Erro ao exportar: ' + err.message;
      }
    });

    overlay.querySelector('#ts-save-import').addEventListener('click', () => {
      try {
        const parsed = decodeSavePayload(saveBox.value);
        if (!parsed.game || typeof parsed.game !== 'object') {
          throw new Error('Código de save inválido.');
        }
        if (parsed.extras && typeof parsed.extras === 'object') {
          origSetItem.call(localStorage, EXTRAS_KEY, JSON.stringify(parsed.extras));
        }
        saveMsg.style.color = '#9be39b';
        saveMsg.textContent = 'Save restaurado! Recarregando...';
        playSfx('fanfare');
        commitSaveAndReload(parsed.game, 550);
      } catch (err) {
        saveMsg.style.color = '#f59f9f';
        saveMsg.textContent = 'Erro ao importar: ' + err.message;
      }
    });

    // Sons + estatísticas em cliques reais do jogo
    let statsSaveTimer = null;
    function scheduleStatsSave() {
      clearTimeout(statsSaveTimer);
      statsSaveTimer = setTimeout(() => {
        checkAchievements();
        saveExtras();
      }, 600);
    }

    document.addEventListener(
      'pointerdown',
      () => { ensureAudio(); },
      { once: true, passive: true }
    );

    document.addEventListener(
      'click',
      (e) => {
        const t = e.target;
        if (!t || !t.closest) return;
        if (t.closest('#ts-extras-overlay, #ts-extras-dock, #ts-offline-overlay, #ts-admin-overlay, #ts-admin-btn, #ts-le-modal, #ts-le-fab, #ts-le-embedded')) {
          return;
        }
        const btn = t.closest('button, .nav-btn, [role="button"]');
        if (!btn) return;
        const txt = (btn.textContent || '') + ' ' + (btn.className || '');
        extras.stats.clicks += 1;
        if (btn.classList && btn.classList.contains('nav-btn')) {
          playSfx('tap');
          vibrate(10);
        } else if (/comprar|buy|loja|adquirir|ba[uú]|pacote|invocar/i.test(txt)) {
          playSfx('coin');
          vibrate(25);
          extras.stats.buys += 1;
        } else if (/melhorar|evoluir|construir|subir|forjar|upgrade|build/i.test(txt)) {
          playSfx('hammer');
          vibrate(30);
          extras.stats.builds += 1;
        } else if (/atacar|marchar|explorar|coletar|batalha|expedi/i.test(txt)) {
          playSfx('horn');
          vibrate(35);
          extras.stats.battles += 1;
        } else {
          playSfx('tap');
          vibrate(8);
        }
        scheduleStatsSave();
      },
      true
    );

    // Verifica ganho offline
    let offlineOpen = false;
    const elapsed = Date.now() - initialLastSeen;
    if (!isFirstBoot && elapsed >= OFFLINE_MIN_MS && readGameSave()) {
      const capped = Math.min(elapsed, OFFLINE_MAX_MS);
      const mins = Math.max(5, Math.floor(capped / 60000));
      const goldOff = Math.floor(mins * 12);
      const resOff = Math.floor(mins * 25);
      offlineOpen = true;
      offlineOverlay.querySelector('#ts-off-time').textContent =
        'Você ficou ' + formatDuration(capped) + ' ausente. Sua cidadela produziu:';
      offlineOverlay.querySelector('#ts-off-loot').textContent =
        '🪙 +' + goldOff.toLocaleString('pt-BR') + ' ouro · 📦 +' + resOff.toLocaleString('pt-BR') + ' recursos';
      offlineOverlay.style.display = 'flex';

      offlineOverlay.querySelector('#ts-off-claim').addEventListener('click', () => {
        grantBonus(goldOff, resOff, '(Offline)', () => {
          offlineOpen = false;
          extras.lastSeenAt = Date.now();
        });
      });

      offlineOverlay.querySelector('#ts-off-later').addEventListener('click', () => {
        offlineOpen = false;
        offlineOverlay.style.display = 'none';
        extras.lastSeenAt = Date.now();
        saveExtras();
      });
    } else {
      extras.lastSeenAt = Date.now();
      saveExtras();
    }

    setInterval(() => {
      if (isCommittingReload) return;
      refreshDock();
      if (overlay.style.display === 'flex') renderEvent();
      applyTheme(dayNightLayer);
    }, 1000);

    setInterval(() => {
      if (isCommittingReload || offlineOpen) return;
      extras.lastSeenAt = Date.now();
      saveExtras();
    }, 15000);

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden' && !isCommittingReload && !offlineOpen) {
        extras.lastSeenAt = Date.now();
        saveExtras();
      }
    });

    applyDockClearance();
    setTimeout(applyDockClearance, 350);
    window.addEventListener('resize', applyDockClearance);
    renderAll();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount);
  } else {
    mount();
  }
})();
