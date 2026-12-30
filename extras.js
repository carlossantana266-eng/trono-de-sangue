(function () {
  const SAVE_KEY = 'trono_de_sangue_v2';
  const EXTRAS_KEY = 'trono_extras_v1';
  const OFFLINE_MIN_MS = 5 * 60 * 1000;
  const OFFLINE_MAX_MS = 12 * 60 * 60 * 1000;
  const EVENT_COOLDOWN_MS = 10 * 60 * 1000;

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

  const HERO_META = {
    aldric: { name: 'Alaric', icon: '⚔️' },
    lyra: { name: 'Lyra', icon: '🏹' },
    kaelen: { name: 'Kaelen', icon: '🛡️' }
  };

  const origSetItem = Storage.prototype.setItem;
  let isCommittingReload = false;

  function todayStr(offsetDays) {
    const d = new Date();
    if (offsetDays) d.setDate(d.getDate() + offsetDays);
    return (
      d.getFullYear() + '-' +
      String(d.getMonth() + 1).padStart(2, '0') + '-' +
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
      unlocked: [],
      heroLevels: {},
      heroStars: {}
    };
  }

  let isFirstBoot = false;
  function loadExtras() {
    const def = defaultExtras();
    try {
      const raw = localStorage.getItem(EXTRAS_KEY);
      if (!raw) { isFirstBoot = true; return def; }
      const p = JSON.parse(raw);
      return {
        sound: typeof p.sound === 'boolean' ? p.sound : def.sound,
        theme: ['auto', 'day', 'sunset', 'night'].includes(p.theme) ? p.theme : 'auto',
        lastSeenAt: Number(p.lastSeenAt) || def.lastSeenAt,
        daily: Object.assign(def.daily, p.daily || {}),
        lastEventClaimAt: Number(p.lastEventClaimAt) || 0,
        stats: Object.assign(def.stats, p.stats || {}),
        unlocked: Array.isArray(p.unlocked) ? p.unlocked : [],
        heroLevels: p.heroLevels && typeof p.heroLevels === 'object' ? p.heroLevels : {},
        heroStars: p.heroStars && typeof p.heroStars === 'object' ? p.heroStars : {}
      };
    } catch (_) {
      isFirstBoot = true;
      return def;
    }
  }

  const extras = loadExtras();
  const initialLastSeen = extras.lastSeenAt;

  function saveExtras() {
    try { origSetItem.call(localStorage, EXTRAS_KEY, JSON.stringify(extras)); } catch (_) {}
  }

  function readGameSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) { return null; }
  }

  function formatHeroName(id) {
    if (HERO_META[id]) return HERO_META[id].icon + ' ' + HERO_META[id].name;
    return '⚔️ ' + String(id || 'Herói').replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }

  function calcUpgradeCost(fromLvl, toLvl) {
    if (toLvl <= fromLvl) return 0;
    const count = toLvl - fromLvl;
    return Math.floor((count * (fromLvl * 100 + (toLvl - 1) * 100)) / 2);
  }

  // ===== Injeção automática de Nv. / ★ nos cartões nativos dos heróis =====
  let isPatchingBadges = false;
  let badgeTimer = null;

  function getDirectText(el) {
    let out = '';
    for (let i = 0; i < el.childNodes.length; i++) {
      const n = el.childNodes[i];
      if (n.nodeType === 3) out += n.nodeValue;
    }
    return out.trim();
  }

  function syncNativeHeroBadges() {
    if (isPatchingBadges || document.visibilityState === 'hidden') return;
    const save = readGameSave();
    const unlocked = save && Array.isArray(save.unlockedHeroes) ? save.unlockedHeroes : [];
    if (!unlocked.length) return;

    const idLookup = {};
    const escaped = [];
    unlocked.forEach((id) => {
      const cleanId = String(id).toLowerCase();
      idLookup[cleanId] = id;
      escaped.push(cleanId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    });

    const heroRe = new RegExp(
      '^(?:(?:lorde|lord|rei|rainha|dama|lady|sir|cavaleiro|arqueira|guerreiro|her[oó]i)\\s+)?(' +
        escaped.join('|') +
      ')(?:\\s*[—–\\-·|:]\\s*[A-Za-zÀ-ÿ\\s]{1,22})?$',
      'i'
    );

    isPatchingBadges = true;
    try {
      const nodes = document.querySelectorAll('h2, h3, h4, strong, b, span, div');
      for (let i = 0; i < nodes.length; i++) {
        const el = nodes[i];
        if (el.closest('#ts-extras-overlay, #ts-extras-dock, #ts-offline-overlay, #ts-admin-overlay, #ts-admin-btn, #ts-le-modal, #ts-le-fab, #ts-le-embedded, #ts-rx-overlay, #ts-rx-btn, .hud-bottom, select, option, textarea, input, script, style')) {
          continue;
        }
        if (el.classList && el.classList.contains('ts-native-hero-badge')) continue;
        if (el.children.length > 1) continue;
        if (el.children.length === 1 && !el.children[0].classList.contains('ts-native-hero-badge')) continue;

        const txt = getDirectText(el);
        if (!txt || txt.length > 36) continue;
        const m = txt.match(heroRe);
        if (!m) continue;

        const heroId = idLookup[m[1].toLowerCase()];
        if (!heroId) continue;

        const lvl = Math.max(1, Math.floor(Number(extras.heroLevels[heroId]) || 1));
        const stars = Math.max(0, Math.floor(Number(extras.heroStars[heroId]) || 0));
        const label = 'Nv. ' + lvl + (stars > 0 ? ' · ' + stars + '★' : '');

        let badge = el.querySelector('.ts-native-hero-badge');
        if (!badge) {
          badge = document.createElement('span');
          badge.className = 'ts-native-hero-badge';
          el.appendChild(badge);
        }
        if (badge.textContent !== label) badge.textContent = label;
      }
    } finally {
      isPatchingBadges = false;
    }
  }

  function scheduleBadgeSync() {
    if (isPatchingBadges) return;
    clearTimeout(badgeTimer);
    badgeTimer = setTimeout(syncNativeHeroBadges, 220);
  }

  // ===== Áudio Procedural Offline =====
  let audioCtx = null;
  function ensureAudio() {
    if (!extras.sound) return null;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(function () {});
      return audioCtx;
    } catch (_) { return null; }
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
    osc.connect(gain); gain.connect(ctx.destination);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  function vibrate(ms) {
    try { if (extras.sound && navigator.vibrate) navigator.vibrate(ms); } catch (_) {}
  }

  function playSfx(kind) {
    const ctx = ensureAudio();
    if (!ctx) return;
    try {
      if (kind === 'tap') tone(ctx, 'triangle', 540, 280, 0.05, 0.06, 0);
      else if (kind === 'coin') { tone(ctx, 'sine', 880, 880, 0.11, 0.09, 0); tone(ctx, 'sine', 1320, 1320, 0.18, 0.09, 0.08); }
      else if (kind === 'hammer') { tone(ctx, 'square', 170, 75, 0.1, 0.07, 0); tone(ctx, 'triangle', 460, 390, 0.12, 0.06, 0.05); }
      else if (kind === 'horn') { tone(ctx, 'sawtooth', 196, 261, 0.34, 0.045, 0); tone(ctx, 'triangle', 294, 392, 0.3, 0.05, 0.08); }
      else if (kind === 'fanfare') {
        tone(ctx, 'triangle', 523, 523, 0.12, 0.08, 0);
        tone(ctx, 'triangle', 659, 659, 0.12, 0.08, 0.09);
        tone(ctx, 'triangle', 784, 784, 0.14, 0.08, 0.18);
        tone(ctx, 'sine', 1046, 1046, 0.28, 0.09, 0.28);
      }
    } catch (_) {}
  }

  function spawnFloatingReward(text) {
    const el = document.createElement('div');
    el.className = 'ts-float-reward';
    el.textContent = text;
    document.body.appendChild(el);
    setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 1500);
  }

  let toastTimer = null;
  function showToast(msg) {
    let el = document.getElementById('ts-ex-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'ts-ex-toast';
      document.body.appendChild(el);
    }
    try {
      const ov = document.getElementById('ts-ex-overlay');
      const modalOpen = !!(ov && ov.style.display === 'flex');
      if (modalOpen) {
        el.style.top = '14px';
      } else {
        const tb = document.getElementById('ts-hud-top-bar') || document.querySelector('.hud-top');
        if (tb && typeof tb.getBoundingClientRect === 'function') {
          const r = tb.getBoundingClientRect();
          if (r && r.bottom > 20) el.style.top = Math.round(r.bottom + 6) + 'px';
        }
      }
    } catch (_) {}
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  function checkAchievements() {
    let newly = 0;
    ACHIEVEMENTS.forEach((a) => {
      if (extras.unlocked.indexOf(a.id) === -1 && a.check(extras)) {
        extras.unlocked.push(a.id);
        newly++;
        showToast('🏆 Conquista: ' + a.name);
        playSfx('fanfare');
      }
    });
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
    if (!save || !save.resources) {
      showToast('Faça 1 ação no jogo primeiro para criar o save.');
      return false;
    }
    save.resources.gold = Math.floor((Number(save.resources.gold) || 0) + goldAmt);
    ['food', 'wood', 'stone', 'iron'].forEach((k) => {
      save.resources[k] = Math.floor((Number(save.resources[k]) || 0) + resAmt);
    });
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

  function isDailyReady() { return extras.daily.lastClaimDate !== todayStr(0); }
  function nextDailyDay() {
    if (extras.daily.lastClaimDate === todayStr(0)) return extras.daily.streak || 1;
    if (extras.daily.lastClaimDate === todayStr(-1)) return ((extras.daily.streak || 0) % 7) + 1;
    return 1;
  }
  function eventRemainingMs() { return Math.max(0, extras.lastEventClaimAt + EVENT_COOLDOWN_MS - Date.now()); }
  function isEventReady() { return eventRemainingMs() <= 0; }
  function formatMMSS(ms) {
    const s = Math.ceil(ms / 1000);
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  }
  function formatDuration(ms) {
    const min = Math.floor(ms / 60000);
    if (min < 60) return min + ' min';
    const h = Math.floor(min / 60);
    const rem = min % 60;
    return rem > 0 ? h + 'h ' + rem + 'min' : h + 'h';
  }

  function encodeSavePayload() {
    return btoa(unescape(encodeURIComponent(JSON.stringify({ game: readGameSave(), extras: extras }))));
  }
  function decodeSavePayload(raw) {
    const txt = (raw || '').trim();
    if (!txt) throw new Error('Cole o código antes de importar.');
    if (txt.charAt(0) === '{') {
      const obj = JSON.parse(txt);
      return obj.game ? obj : { game: obj, extras: null };
    }
    const obj = JSON.parse(decodeURIComponent(escape(atob(txt))));
    return obj.game ? obj : { game: obj, extras: null };
  }

  function resolveTheme(mode) {
    if (mode !== 'auto') return mode;
    const h = new Date().getHours();
    if (h >= 19 || h <= 5) return 'night';
    if (h >= 17 && h <= 18) return 'sunset';
    return 'day';
  }

  function applyTheme(layer) {
    const active = resolveTheme(extras.theme);
    if (active === 'night') layer.style.background = 'linear-gradient(180deg, rgba(12,20,52,.28) 0%, rgba(18,28,60,.18) 100%)';
    else if (active === 'sunset') layer.style.background = 'linear-gradient(180deg, rgba(235,105,40,.18) 0%, rgba(120,45,70,.12) 100%)';
    else layer.style.background = 'linear-gradient(180deg, rgba(255,242,190,.06) 0%, rgba(255,242,190,0) 100%)';
  }

  function syncActiveTabClass() {
    const worldTab = document.getElementById('tab-world');
    document.body.classList.toggle('ts-tab-world', !!(worldTab && worldTab.classList.contains('active')));
  }

  function adoptDockButtons() {
    // Na Cidadela, os atalhos estão hospedados no quick dock; não os puxe de volta.
    // Sem esse guard, o MutationObserver do Extras e citadel-quick-dock alternavam
    // os mesmos nós entre as duas barras em um ciclo infinito.
    if (document.body && document.body.classList.contains('ts-citadel-quickdock-active')) return;
    const dockBar = document.getElementById('ts-bottom-dock');
    if (!dockBar) return;
    const ordered = [
      document.getElementById('ts-cr-btn'),
      document.getElementById('ts-rx-btn'),
      document.getElementById('ts-extras-dock')
    ].filter(Boolean);
    let changed = false;
    for (let i = 0; i < ordered.length; i++) {
      if (ordered[i].parentElement !== dockBar || dockBar.children[i] !== ordered[i]) {
        changed = true;
        break;
      }
    }
    if (changed) {
      ordered.forEach((el) => dockBar.appendChild(el));
    }
  }

  function applyDockClearance() {
    syncActiveTabClass();
    adoptDockButtons();

    const nav = document.querySelector('.hud-bottom');
    let navH = 64;
    if (nav) {
      const r = nav.getBoundingClientRect();
      const dist = Math.ceil(window.innerHeight - r.top);
      if (dist > 30 && dist < 160) navH = dist;
      else if (r.height > 20) navH = Math.ceil(r.height);
    }
    const dockBottom = navH + 6;
    document.documentElement.style.setProperty('--ts-nav-h', navH + 'px');
    document.documentElement.style.setProperty('--ts-dock-bottom', dockBottom + 'px');

    const dockBar = document.getElementById('ts-bottom-dock');
    const dockH = dockBar ? Math.max(36, Math.ceil(dockBar.getBoundingClientRect().height)) : 40;
    const needPad = navH + dockH + 24;
    document.documentElement.style.setProperty('--ts-main-pad-bottom', needPad + 'px');

    let scroller = document.querySelector('main, .app, #app, .game-container');
    if (!scroller && nav && nav.previousElementSibling) {
      const ov = getComputedStyle(nav.previousElementSibling).overflowY;
      if (ov === 'auto' || ov === 'scroll') scroller = nav.previousElementSibling;
    }
    if (scroller) {
      if (scroller.style.paddingBottom) scroller.style.paddingBottom = '';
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
      #ts-daynight-layer { position: fixed; inset: 0; pointer-events: none; z-index: 400; transition: background 1s ease; }
      #ts-extras-dock { position: fixed; bottom: var(--ts-dock-bottom, 73px); right: 8px; z-index: 999990; display: flex; align-items: center; gap: 5px; }
      .ts-dock-btn {
        position: relative; background: rgba(36,28,19,.92); color: #f5d073;
        border: 1px solid #c9a24b; border-radius: 8px; padding: 5px 9px;
        font: 700 10px/1 system-ui, sans-serif; cursor: pointer;
        box-shadow: 0 2px 8px rgba(0,0,0,.55); min-height: 25px;
      }
      #ts-admin-btn, #ts-rx-btn {
        bottom: var(--ts-dock-bottom, 73px) !important;
        padding: 5px 9px !important; font-size: 10px !important; min-height: 25px !important;
        border-radius: 8px !important;
      }
      #ts-admin-btn { left: 8px !important; background: rgba(36,28,19,.92) !important; }
      .ts-native-hero-badge {
        display: inline-block; margin-left: 6px; padding: 2px 6px; border-radius: 999px;
        background: #332614; color: #ffe27a; border: 1px solid #c9a24b;
        font: 700 10px/1.1 system-ui, sans-serif; vertical-align: middle; white-space: nowrap;
      }
      #ts-extras-badge {
        position: absolute; top: -4px; right: -4px; width: 9px; height: 9px;
        border-radius: 50%; background: #e53935; border: 1.5px solid #171310; display: none;
      }
      #ts-extras-overlay, #ts-offline-overlay {
        position: fixed; inset: 0; z-index: 999997; background: rgba(0,0,0,.74);
        display: none; align-items: center; justify-content: center; padding: 12px; box-sizing: border-box;
      }
      .ts-ex-card {
        width: 100%; max-width: 380px; max-height: 86vh; overflow-y: auto;
        background: #1a140f; color: #f0e6d2; border: 1px solid #c9a24b;
        border-radius: 14px; padding: 14px; box-sizing: border-box;
        font: 14px/1.4 system-ui, sans-serif; box-shadow: 0 12px 32px rgba(0,0,0,.78);
      }
      .ts-ex-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; border-bottom: 1px solid #3f3222; padding-bottom: 8px; }
      .ts-ex-head h3 { margin: 0; font-size: 16px; color: #f5d073; }
      .ts-ex-close { background: transparent; border: none; color: #cbbba0; font-size: 18px; cursor: pointer; padding: 2px 6px; }
      .ts-ex-tabs { display: grid; grid-template-columns: repeat(5, 1fr); gap: 4px; margin-bottom: 12px; }
      .ts-ex-tab { background: #261e16; color: #cbbba0; border: 1px solid #4a3b28; border-radius: 8px; padding: 8px 2px; font: 700 11px/1 system-ui, sans-serif; cursor: pointer; white-space: nowrap; text-align: center; }
      .ts-ex-tab.active { background: #c9a24b; color: #171310; border-color: #f5d073; }
      .ts-ex-pane { display: none; }
      .ts-ex-pane.active { display: block; }
      .ts-daily-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-bottom: 10px; }
      .ts-day-box { background: #282018; border: 1px solid #4f3f2b; border-radius: 8px; padding: 7px 4px; text-align: center; font-size: 11px; color: #d8c8ae; }
      .ts-day-box.day7 { grid-column: span 2; background: #312516; border-color: #c9a24b; }
      .ts-day-box.done { opacity: .55; border-color: #4f7942; }
      .ts-day-box.today { border: 1.5px solid #f5d073; background: #3a2c19; color: #fff2c6; }
      .ts-ex-btn { width: 100%; min-height: 40px; border-radius: 9px; border: 1px solid #f5d073; background: #c9a24b; color: #171310; font: 700 13px/1 system-ui, sans-serif; cursor: pointer; padding: 8px; margin-top: 6px; box-sizing: border-box; }
      .ts-ex-btn.alt { background: #2c2218; color: #f5d073; border-color: #7b602d; }
      .ts-ex-btn:disabled { opacity: .48; cursor: default; }
      .ts-ach-item { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 7px 8px; margin-top: 6px; background: #241c15; border-radius: 8px; border: 1px solid #3f3222; font-size: 12px; }
      .ts-ach-item.ok { border-color: #6b9e56; background: #1e271b; }
      .ts-theme-row { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-top: 8px; }
      .ts-ex-textarea { width: 100%; height: 105px; box-sizing: border-box; margin-top: 8px; background: #261f18; color: #f0e6d2; border: 1px solid #594932; border-radius: 8px; padding: 8px; font: 11px/1.3 monospace; }
      .ts-hero-warn { background: #4a2118; color: #ffd9c7; border: 1px solid #e06d53; border-radius: 8px; padding: 7px 9px; font-size: 11px; margin-bottom: 8px; }
      .ts-hero-bulk { display: flex; gap: 5px; margin: 6px 0; }
      .ts-hero-mini { flex: 1; min-height: 32px; background: #2e2418; color: #f5d073; border: 1px solid #7b602d; border-radius: 7px; padding: 5px 4px; font: 700 11px/1 system-ui, sans-serif; cursor: pointer; }
      .ts-hero-mini.gold { background: #c9a24b; color: #171310; border-color: #f5d073; }
      .ts-hero-chk { display: flex; align-items: center; gap: 6px; font-size: 11px; color: #cbbba0; margin: 6px 0 8px; user-select: none; }
      .ts-hero-card { background: #241c15; border: 1px solid #453624; border-radius: 10px; padding: 9px; margin-bottom: 8px; }
      .ts-hero-card.active { border-color: #f5d073; background: #2d2316; }
      .ts-hero-top { display: flex; justify-content: space-between; align-items: center; gap: 6px; }
      .ts-hero-name { font-weight: 700; font-size: 13px; color: #f5e6c8; }
      .ts-hero-lvl { font-weight: 800; font-size: 12px; color: #ffe27a; white-space: nowrap; background: #332614; border: 1px solid #8a6d33; border-radius: 7px; padding: 3px 7px; }
      .ts-hero-row { display: flex; gap: 4px; margin-top: 6px; align-items: center; }
      .ts-hero-input { flex: 1; min-width: 0; background: #19130e; color: #f0e6d2; border: 1px solid #594932; border-radius: 7px; padding: 6px 8px; font-size: 12px; box-sizing: border-box; }
      .ts-hero-extra-row { display: flex; justify-content: space-between; align-items: center; gap: 6px; margin-top: 6px; padding-top: 6px; border-top: 1px dashed #3e3121; font-size: 11px; color: #e2cfa8; }
      #ts-hero-msg { font-size: 11px; color: #9be39b; min-height: 15px; margin: 6px 0 2px; }
      .ts-float-reward { position: fixed; left: 50%; top: 52%; transform: translateX(-50%); z-index: 1000000; pointer-events: none; color: #ffe27a; font: 800 18px/1 system-ui, sans-serif; text-shadow: 0 2px 8px #000; animation: tsFloatUp 1.45s ease forwards; }
      @keyframes tsFloatUp { 0% { opacity: 0; transform: translate(-50%, 10px) scale(.85); } 18% { opacity: 1; transform: translate(-50%, -18px) scale(1.06); } 100% { opacity: 0; transform: translate(-50%, -115px) scale(1); } }
      #ts-ex-toast { position: fixed; top: calc(env(safe-area-inset-top, 0px) + 120px); left: 50%; transform: translateX(-50%); z-index: 1000001; background: #231a12; color: #f5d073; border: 1px solid #c9a24b; border-radius: 999px; padding: 7px 14px; font: 700 11px/1.25 system-ui, sans-serif; opacity: 0; pointer-events: none; transition: opacity .25s ease; box-shadow: 0 6px 18px rgba(0,0,0,.6); width: max-content; max-width: min(92vw, 380px); text-align: center; }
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

    const bottomDock = document.createElement('div');
    bottomDock.id = 'ts-bottom-dock';
    bottomDock.setAttribute('role', 'toolbar');
    bottomDock.setAttribute('aria-label', 'Atalhos do reino');

    const dock = document.createElement('div');
    dock.id = 'ts-extras-dock';
    dock.innerHTML = `<button type="button" class="ts-dock-btn" id="ts-extras-btn">🎁 Extras <span id="ts-extras-badge"></span></button>`;
    bottomDock.appendChild(dock);
    document.body.appendChild(bottomDock);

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
          <div id="ts-hero-warn" class="ts-hero-warn" style="display:none;"></div>
          <div style="font-size:11px;color:#cbbba0;margin-bottom:6px;">
            Níveis e estrelas aparecem também na tela nativa do jogo e aumentam seu poder na <b>Central</b>. O herói <b>Ativo</b> recebe bônus 1.5x.
          </div>
          <div class="ts-hero-bulk">
            <button type="button" class="ts-hero-mini" id="ts-hero-all-1">+1 todos</button>
            <button type="button" class="ts-hero-mini" id="ts-hero-all-5">+5 todos</button>
            <button type="button" class="ts-hero-mini" id="ts-hero-undo">Desfazer</button>
          </div>
          <label class="ts-hero-chk">
            <input type="checkbox" id="ts-hero-charge" />
            <span>Cobrar ouro de <code>resources.gold</code> (100 × nível)</span>
          </label>
          <div id="ts-hero-list"></div>
          <div id="ts-hero-msg"></div>
          <button type="button" class="ts-ex-btn" id="ts-hero-save" disabled>Salvar Heróis e Aplicar</button>
        </div>

        <div class="ts-ex-pane" id="ts-pane-event">
          <div style="font-size:13px;color:#f0e6d2;margin-bottom:6px;">🚚 <b>Caravana Real / Baú da Muralha</b></div>
          <div style="font-size:12px;color:#cbbba0;margin-bottom:12px;">A cada 10 minutos uma caravana cruza a cidadela trazendo ouro e suprimentos extras.</div>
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
          <div style="font-size:12px;color:#cbbba0;">Exporte para backup ou para transferir seu progresso entre o navegador e o APK.</div>
          <button type="button" class="ts-ex-btn alt" id="ts-save-export">Gerar e Copiar Código</button>
          <textarea class="ts-ex-textarea" id="ts-save-box" placeholder="Toque em Gerar ou cole aqui o código de backup..."></textarea>
          <button type="button" class="ts-ex-btn" id="ts-save-import">Importar Código e Recarregar</button>
          <div id="ts-save-msg" style="font-size:12px;color:#9be39b;margin-top:8px;min-height:16px;"></div>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    const offlineOverlay = document.createElement('div');
    offlineOverlay.id = 'ts-offline-overlay';
    offlineOverlay.innerHTML = `
      <div class="ts-ex-card" style="text-align:center;">
        <div class="ts-ex-head" style="justify-content:center;"><h3>📜 Enquanto você esteve fora</h3></div>
        <div id="ts-off-time" style="font-size:13px;color:#cbbba0;margin-bottom:10px;"></div>
        <div id="ts-off-loot" style="font-size:18px;font-weight:800;color:#ffe27a;margin-bottom:14px;"></div>
        <button type="button" class="ts-ex-btn" id="ts-off-claim">Coletar Tudo</button>
        <button type="button" class="ts-ex-btn alt" id="ts-off-later">Fechar</button>
      </div>
    `;
    document.body.appendChild(offlineOverlay);

    // ===== Aba Heróis =====
    let heroSaveDraft = null;
    let heroLvlDraft = {};
    let heroStarDraft = {};
    let heroDirtyCount = 0;

    const heroWarnEl = overlay.querySelector('#ts-hero-warn');
    const heroChargeChk = overlay.querySelector('#ts-hero-charge');
    const heroListEl = overlay.querySelector('#ts-hero-list');
    const heroMsgEl = overlay.querySelector('#ts-hero-msg');
    const heroSaveBtn = overlay.querySelector('#ts-hero-save');

    function setHeroMsg(txt, isErr) {
      heroMsgEl.style.color = isErr ? '#f59f9f' : '#9be39b';
      heroMsgEl.textContent = txt || '';
    }

    function updateHeroSaveBtn() {
      heroSaveBtn.disabled = heroDirtyCount <= 0;
      heroSaveBtn.textContent = heroDirtyCount > 0
        ? 'Salvar ' + heroDirtyCount + ' alteração(ões) e Aplicar'
        : 'Salvar Heróis e Aplicar';
    }

    function loadHeroDraftIfClean() {
      if (heroDirtyCount > 0 && heroSaveDraft) return;
      heroSaveDraft = readGameSave();
      heroLvlDraft = Object.assign({}, extras.heroLevels);
      heroStarDraft = Object.assign({}, extras.heroStars);
    }

    function getHeroLvl(id) {
      const v = Number(heroLvlDraft[id]);
      return Number.isFinite(v) && v >= 1 ? Math.floor(v) : 1;
    }

    function getHeroStars(id) {
      const v = Number(heroStarDraft[id]);
      return Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0;
    }

    function tryChangeLevel(id, rawNext) {
      if (!heroSaveDraft) return false;
      const cur = getHeroLvl(id);
      const next = Math.min(999, Math.max(1, Math.floor(rawNext)));
      if (next === cur) return false;

      if (heroChargeChk.checked && next > cur) {
        if (!heroSaveDraft.resources) { setHeroMsg('Campo resources.gold não encontrado.', true); return false; }
        const cost = calcUpgradeCost(cur, next);
        const curGold = Number(heroSaveDraft.resources.gold) || 0;
        if (curGold < cost) {
          setHeroMsg('Ouro insuficiente! Precisa de ' + cost.toLocaleString('pt-BR') + ' ouro.', true);
          playSfx('tap');
          return false;
        }
        heroSaveDraft.resources.gold = Math.floor(curGold - cost);
      }

      heroLvlDraft[id] = next;
      heroDirtyCount++;
      playSfx('hammer');
      vibrate(15);
      setHeroMsg(formatHeroName(id) + ' → Nível ' + next + ' (toque em Salvar para aplicar).', false);
      return true;
    }

    function renderHeroesPane() {
      loadHeroDraftIfClean();
      heroListEl.textContent = '';
      updateHeroSaveBtn();

      if (heroSaveDraft && heroSaveDraft.levels && (Number(heroSaveDraft.levels.fortaleza) > 50 || Number(heroSaveDraft.levels.moeda) > 50)) {
        heroWarnEl.style.display = 'block';
        heroWarnEl.textContent = '⚠️ Fortaleza (' + heroSaveDraft.levels.fortaleza + ') ou Casa Moeda (' + heroSaveDraft.levels.moeda + ') está com nível inflado. Abra ADM → "Reparar Fortaleza (13) e Casa Moeda (2)".';
      } else {
        heroWarnEl.style.display = 'none';
      }

      const unlocked = heroSaveDraft && Array.isArray(heroSaveDraft.unlockedHeroes) ? heroSaveDraft.unlockedHeroes : [];
      if (!unlocked.length) {
        const keys = heroSaveDraft ? Object.keys(heroSaveDraft).slice(0, 12).join(', ') : 'sem save';
        heroListEl.innerHTML = '<div style="font-size:12px;color:#cbbba0;padding:10px;background:#241c15;border-radius:9px;">Lista <code>unlockedHeroes</code> vazia ou ausente. Chaves encontradas: <code>' + keys + '</code></div>';
        return;
      }

      const activeId = heroSaveDraft.activeHero || '';
      unlocked.forEach((id) => {
        const isActive = id === activeId;
        const lvl = getHeroLvl(id);
        const stars = getHeroStars(id);

        const card = document.createElement('div');
        card.className = 'ts-hero-card' + (isActive ? ' active' : '');

        const top = document.createElement('div');
        top.className = 'ts-hero-top';
        const nm = document.createElement('span');
        nm.className = 'ts-hero-name';
        nm.textContent = formatHeroName(id) + (isActive ? ' · ATIVO' : '');
        const badge = document.createElement('span');
        badge.className = 'ts-hero-lvl';
        badge.textContent = 'Nv. ' + lvl + (stars > 0 ? ' · ' + stars + '★' : '');
        top.appendChild(nm); top.appendChild(badge);
        card.appendChild(top);

        const r1 = document.createElement('div');
        r1.className = 'ts-hero-row';
        [['-1', -1], ['+1', 1], ['+5', 5], ['+10', 10]].forEach(([lbl, delta]) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'ts-hero-mini' + (delta === 1 ? ' gold' : '');
          b.textContent = lbl;
          b.addEventListener('click', () => {
            if (tryChangeLevel(id, getHeroLvl(id) + delta)) renderHeroesPane();
          });
          r1.appendChild(b);
        });
        card.appendChild(r1);

        const r2 = document.createElement('div');
        r2.className = 'ts-hero-row';
        const inp = document.createElement('input');
        inp.type = 'number'; inp.inputMode = 'numeric'; inp.className = 'ts-hero-input';
        inp.value = String(lvl); inp.placeholder = 'Nível exato';
        const setBtn = document.createElement('button');
        setBtn.type = 'button'; setBtn.className = 'ts-hero-mini'; setBtn.style.flex = '0 0 70px';
        setBtn.textContent = 'Definir';
        setBtn.addEventListener('click', () => {
          const v = Number(inp.value);
          if (Number.isFinite(v) && tryChangeLevel(id, v)) renderHeroesPane();
        });
        r2.appendChild(inp); r2.appendChild(setBtn);
        card.appendChild(r2);

        const ex = document.createElement('div');
        ex.className = 'ts-hero-extra-row';
        const sWrap = document.createElement('div');
        sWrap.style.cssText = 'display:flex;align-items:center;gap:4px;';
        const sLbl = document.createElement('span');
        sLbl.textContent = '★ ' + stars;
        const sm = document.createElement('button');
        sm.type = 'button'; sm.className = 'ts-hero-mini'; sm.style.cssText = 'flex:0 0 28px;min-height:26px;'; sm.textContent = '-';
        sm.onclick = () => {
          const next = Math.max(0, stars - 1);
          if (next === stars) return;
          heroStarDraft[id] = next; heroDirtyCount++; renderHeroesPane();
        };
        const sp = document.createElement('button');
        sp.type = 'button'; sp.className = 'ts-hero-mini'; sp.style.cssText = 'flex:0 0 28px;min-height:26px;'; sp.textContent = '+';
        sp.onclick = () => {
          const next = Math.min(10, stars + 1);
          if (next === stars) return;
          heroStarDraft[id] = next; heroDirtyCount++; playSfx('coin'); renderHeroesPane();
        };
        sWrap.appendChild(sLbl); sWrap.appendChild(sm); sWrap.appendChild(sp);
        ex.appendChild(sWrap);

        if (!isActive) {
          const aBtn = document.createElement('button');
          aBtn.type = 'button'; aBtn.className = 'ts-hero-mini gold';
          aBtn.style.cssText = 'flex:0 0 auto;padding:5px 10px;min-height:26px;';
          aBtn.textContent = 'Tornar Ativo';
          aBtn.onclick = () => {
            heroSaveDraft.activeHero = id;
            heroDirtyCount++;
            playSfx('fanfare');
            setHeroMsg(formatHeroName(id) + ' definido como Ativo! (toque em Salvar).', false);
            renderHeroesPane();
          };
          ex.appendChild(aBtn);
        } else {
          const tag = document.createElement('span');
          tag.style.color = '#ffe27a';
          tag.textContent = '✓ Em uso (bônus 1.5x)';
          ex.appendChild(tag);
        }
        card.appendChild(ex);
        heroListEl.appendChild(card);
      });
    }

    function boostAll(delta) {
      loadHeroDraftIfClean();
      const unlocked = heroSaveDraft && Array.isArray(heroSaveDraft.unlockedHeroes) ? heroSaveDraft.unlockedHeroes : [];
      let ok = 0;
      for (let i = 0; i < unlocked.length; i++) {
        if (tryChangeLevel(unlocked[i], getHeroLvl(unlocked[i]) + delta)) ok++;
        else if (heroChargeChk.checked) break;
      }
      if (ok > 0) setHeroMsg('+' + delta + ' em ' + ok + ' herói(s). Toque em Salvar!', false);
      renderHeroesPane();
    }

    overlay.querySelector('#ts-hero-all-1').addEventListener('click', () => boostAll(1));
    overlay.querySelector('#ts-hero-all-5').addEventListener('click', () => boostAll(5));
    overlay.querySelector('#ts-hero-undo').addEventListener('click', () => {
      heroDirtyCount = 0; heroSaveDraft = null;
      setHeroMsg('Alterações descartadas.', false);
      renderHeroesPane();
    });

    heroSaveBtn.addEventListener('click', () => {
      if (!heroSaveDraft || heroDirtyCount <= 0) return;
      extras.heroLevels = Object.assign({}, heroLvlDraft);
      extras.heroStars = Object.assign({}, heroStarDraft);
      extras.lastSeenAt = Date.now();
      saveExtras();
      syncNativeHeroBadges();
      playSfx('fanfare');
      vibrate(45);
      spawnFloatingReward('⚔️ Heróis salvos!');
      commitSaveAndReload(heroSaveDraft, 700);
    });

    // ===== Outras abas =====
    function renderDailyAndAch() {
      const grid = overlay.querySelector('#ts-daily-grid');
      const claimBtn = overlay.querySelector('#ts-daily-claim');
      const ready = isDailyReady();
      const targetDay = nextDailyDay();
      grid.textContent = '';

      DAILY_REWARDS.forEach((r) => {
        const box = document.createElement('div');
        box.className = 'ts-day-box' + (r.day === 7 ? ' day7' : '');
        const done = (!ready && r.day <= targetDay) || (ready && r.day < targetDay);
        if (done) box.classList.add('done');
        else if (ready && r.day === targetDay) box.classList.add('today');
        box.innerHTML = '<b>Dia ' + r.day + '</b><br>🪙 ' + r.gold.toLocaleString('pt-BR') + (done ? '<br>✅' : '');
        grid.appendChild(box);
      });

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
      ACHIEVEMENTS.forEach((a) => {
        const ok = extras.unlocked.indexOf(a.id) !== -1;
        const row = document.createElement('div');
        row.className = 'ts-ach-item' + (ok ? ' ok' : '');
        row.innerHTML = '<div><b>' + (ok ? '🏆 ' : '🔒 ') + a.name + '</b><br><span style="color:#cbbba0;">' + a.desc + '</span></div><span>' + (ok ? 'OK' : '...') + '</span>';
        achList.appendChild(row);
      });
    }

    function renderEvent() {
      const rem = eventRemainingMs();
      const timerEl = overlay.querySelector('#ts-event-timer');
      const btn = overlay.querySelector('#ts-event-claim');
      if (rem <= 0) { timerEl.textContent = 'PRONTO!'; btn.disabled = false; }
      else { timerEl.textContent = formatMMSS(rem); btn.disabled = true; }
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

    function renderAll() { refreshDock(); renderDailyAndAch(); renderHeroesPane(); renderEvent(); renderThemePane(); }

    openBtn.addEventListener('click', () => { playSfx('tap'); vibrate(12); renderAll(); overlay.style.display = 'flex'; });
    overlay.querySelector('#ts-ex-close').addEventListener('click', () => { overlay.style.display = 'none'; });
    overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.style.display = 'none'; });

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
      grantBonus(250 + Math.floor(Math.random() * 651), 500 + Math.floor(Math.random() * 1001), '(Caravana)', () => {
        extras.lastEventClaimAt = Date.now();
      });
    });

    overlay.querySelectorAll('#ts-theme-row button').forEach((btn) => {
      btn.addEventListener('click', () => {
        extras.theme = btn.getAttribute('data-theme');
        saveExtras(); applyTheme(dayNightLayer); renderThemePane(); playSfx('tap');
      });
    });

    overlay.querySelector('#ts-snd-toggle-pane').addEventListener('click', () => {
      extras.sound = !extras.sound; saveExtras(); renderThemePane();
      if (extras.sound) playSfx('coin');
    });

    const saveBox = overlay.querySelector('#ts-save-box');
    const saveMsg = overlay.querySelector('#ts-save-msg');
    overlay.querySelector('#ts-save-export').addEventListener('click', () => {
      try {
        const code = encodeSavePayload();
        saveBox.value = code; saveBox.select();
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).catch(() => {});
        else { try { document.execCommand('copy'); } catch (_) {} }
        saveMsg.style.color = '#9be39b';
        saveMsg.textContent = 'Código gerado! Guarde em local seguro.';
        playSfx('coin');
      } catch (err) { saveMsg.style.color = '#f59f9f'; saveMsg.textContent = 'Erro ao exportar: ' + err.message; }
    });

    overlay.querySelector('#ts-save-import').addEventListener('click', () => {
      try {
        const parsed = decodeSavePayload(saveBox.value);
        if (!parsed.game || typeof parsed.game !== 'object') throw new Error('Código de save inválido.');
        if (parsed.extras && typeof parsed.extras === 'object') origSetItem.call(localStorage, EXTRAS_KEY, JSON.stringify(parsed.extras));
        saveMsg.style.color = '#9be39b'; saveMsg.textContent = 'Save restaurado! Recarregando...';
        playSfx('fanfare'); commitSaveAndReload(parsed.game, 550);
      } catch (err) { saveMsg.style.color = '#f59f9f'; saveMsg.textContent = 'Erro ao importar: ' + err.message; }
    });

    let statsSaveTimer = null;
    function scheduleStatsSave() {
      clearTimeout(statsSaveTimer);
      statsSaveTimer = setTimeout(() => { checkAchievements(); saveExtras(); }, 600);
    }

    document.addEventListener('pointerdown', () => { ensureAudio(); }, { once: true, passive: true });
    document.addEventListener('click', (e) => {
      const t = e.target;
      if (!t || !t.closest || t.closest('#ts-extras-overlay, #ts-extras-dock, #ts-bottom-dock, #ts-offline-overlay, #ts-admin-overlay, #ts-admin-btn, #ts-le-modal, #ts-le-fab, #ts-le-embedded, #ts-rx-overlay, #ts-rx-btn, #ts-cr-overlay, #ts-cr-btn')) return;
      const btn = t.closest('button, .nav-btn, [role="button"]');
      if (!btn) return;
      const txt = (btn.textContent || '') + ' ' + (btn.className || '');
      extras.stats.clicks += 1;
      if (btn.classList && btn.classList.contains('nav-btn')) { playSfx('tap'); vibrate(10); scheduleBadgeSync(); setTimeout(applyDockClearance, 0); }
      else if (/comprar|buy|loja|adquirir|ba[uú]|pacote|invocar/i.test(txt)) { playSfx('coin'); vibrate(25); extras.stats.buys += 1; }
      else if (/melhorar|evoluir|construir|subir|forjar|upgrade|build/i.test(txt)) { playSfx('hammer'); vibrate(30); extras.stats.builds += 1; }
      else if (/atacar|marchar|explorar|coletar|batalha|expedi/i.test(txt)) { playSfx('horn'); vibrate(35); extras.stats.battles += 1; }
      else { playSfx('tap'); vibrate(8); }
      scheduleStatsSave();
    }, true);

    let offlineOpen = false;
    const elapsed = Date.now() - initialLastSeen;
    if (!isFirstBoot && elapsed >= OFFLINE_MIN_MS && readGameSave()) {
      const capped = Math.min(elapsed, OFFLINE_MAX_MS);
      const mins = Math.max(5, Math.floor(capped / 60000));
      const goldOff = Math.floor(mins * 12);
      const resOff = Math.floor(mins * 25);
      offlineOpen = true;
      offlineOverlay.querySelector('#ts-off-time').textContent = 'Você ficou ' + formatDuration(capped) + ' ausente. Sua cidadela produziu:';
      offlineOverlay.querySelector('#ts-off-loot').textContent = '🪙 +' + goldOff.toLocaleString('pt-BR') + ' ouro · 📦 +' + resOff.toLocaleString('pt-BR') + ' recursos';
      offlineOverlay.style.display = 'flex';
      offlineOverlay.querySelector('#ts-off-claim').addEventListener('click', () => {
        grantBonus(goldOff, resOff, '(Offline)', () => { offlineOpen = false; extras.lastSeenAt = Date.now(); });
      });
      offlineOverlay.querySelector('#ts-off-later').addEventListener('click', () => {
        offlineOpen = false; offlineOverlay.style.display = 'none'; extras.lastSeenAt = Date.now(); saveExtras();
      });
    } else {
      extras.lastSeenAt = Date.now(); saveExtras();
    }

    setInterval(() => {
      if (isCommittingReload) return;
      refreshDock();
      if (overlay.style.display === 'flex') renderEvent();
      applyTheme(dayNightLayer);
    }, 1000);

    setInterval(() => {
      if (isCommittingReload) return;
      syncNativeHeroBadges();
    }, 2200);

    setInterval(() => {
      if (isCommittingReload || offlineOpen) return;
      extras.lastSeenAt = Date.now(); saveExtras();
    }, 15000);

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden' && !isCommittingReload && !offlineOpen) {
        extras.lastSeenAt = Date.now(); saveExtras();
      }
    });

    if (typeof MutationObserver !== 'undefined') {
      const mo = new MutationObserver(() => {
        scheduleBadgeSync();
        const cr = document.getElementById('ts-cr-btn');
        const rx = document.getElementById('ts-rx-btn');
        if ((cr && cr.parentElement !== bottomDock) || (rx && rx.parentElement !== bottomDock)) {
          applyDockClearance();
        }
      });
      mo.observe(document.body, { childList: true, subtree: true });
      const worldTab = document.getElementById('tab-world');
      if (worldTab) {
        const tabMo = new MutationObserver(() => applyDockClearance());
        tabMo.observe(worldTab, { attributes: true, attributeFilter: ['class'] });
      }
    }

    applyDockClearance();
    setTimeout(() => { applyDockClearance(); syncNativeHeroBadges(); }, 150);
    setTimeout(() => { applyDockClearance(); syncNativeHeroBadges(); }, 450);
    window.addEventListener('resize', applyDockClearance);
    renderAll();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
