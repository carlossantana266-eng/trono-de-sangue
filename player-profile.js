/* Trono de Sangue — Perfil do Comandante no Cabeçalho (player-profile.js)
 * Módulo isolado com persistência em localStorage (chave própria: trono_perfil_v1),
 * sincronizado com trono_alianca_v1 (nome do jogador) e pronto para futura sincronização online.
 */
(() => {
  'use strict';

  if (window.TDS_PROFILE && window.TDS_PROFILE.__v1) return;

  const PROFILE_KEY = 'trono_perfil_v1';
  const SAVE_KEY = 'trono_de_sangue_v2';
  const ALLIANCE_KEY = 'trono_alianca_v1';
  const CRON_KEY = 'trono_cronicas_v1';
  const TRIO_KEY = 'trono_addictive_trio_v1';
  const HERO_KEY = 'trono_heroes_gacha_v1';

  const STYLE_ID = 'ts-prof-styles';
  const TRIGGER_ID = 'ts-prof-btn';
  const MODAL_ID = 'ts-prof-overlay';

  const MAX_NAME_LEN = 18;
  const MAX_AVATAR_PX = 128;
  const MAX_DATAURL_CHARS = 52000;

  const FALLBACK_HEROES = [
    { id: 'alaric', name: 'Sir Alaric', mono: 'SA', color: '#60a5fa', accent: '#1e3a8a', unlocked: true },
    { id: 'lyra', name: 'Lyra', mono: 'LY', color: '#4ade80', accent: '#14532d', unlocked: true },
    { id: 'kael', name: 'Kael', mono: 'KA', color: '#facc15', accent: '#713f12', unlocked: true },
    { id: 'bram', name: 'Bram', mono: 'BR', color: '#fb923c', accent: '#7c2d12', unlocked: true }
  ];

  const GAME_CLAN_META = {
    'guarda-dourada': { name: 'Ordem da Guarda Dourada', tag: '[OGD]' },
    'lobos-sangue': { name: 'Clã Lobos de Sangue', tag: '[LDS]' },
    'coroa-ferro': { name: 'Legião Coroa de Ferro', tag: '[FER]' }
  };

  let origSetItem = Storage.prototype.setItem;
  try {
    if (window.__TDS_ORIG_SETITEM__) origSetItem = window.__TDS_ORIG_SETITEM__;
  } catch (_) {}

  let state = null;
  let lastHudSig = '';
  let modalOpen = false;
  let formNotice = null; // { text, isErr }

  function safeInt(v, fb, min, max) {
    const n = Math.floor(Number(v));
    if (!Number.isFinite(n)) return fb;
    let out = n;
    if (Number.isFinite(min) && out < min) out = min;
    if (Number.isFinite(max) && out > max) out = max;
    return out;
  }

  function sanitizeName(raw) {
    return String(raw == null ? '' : raw)
      .replace(/[\u0000-\u001F\u007F<>]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, MAX_NAME_LEN);
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function readJson(key) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function writeJson(key, val) {
    try {
      origSetItem.call(localStorage, key, JSON.stringify(val));
      return true;
    } catch (_) {
      try {
        localStorage.setItem(key, JSON.stringify(val));
        return true;
      } catch (__) {
        return false;
      }
    }
  }

  function isNoAlliance(name) {
    const norm = String(name || '').trim().toLowerCase();
    return !norm || norm === 'sem aliança' || norm === 'sem alianca' || norm === 'nenhuma' || norm === '-';
  }

  function deriveAllianceTag(name, explicitTag) {
    if (explicitTag && /^\[[A-Za-z0-9]{2,5}\]$/.test(String(explicitTag).trim())) {
      return String(explicitTag).trim().toUpperCase();
    }
    const clean = String(name || '').trim();
    const m = clean.match(/^\[([A-Za-z0-9]{2,5})\]/);
    if (m) return '[' + m[1].toUpperCase() + ']';
    const alnum = clean.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    if (!alnum) return '';
    return '[' + alnum.slice(0, 3) + ']';
  }

  function readAllianceSummary() {
    const al = readJson(ALLIANCE_KEY);
    if (al && typeof al === 'object') {
      const prof = al.profile || al;
      const aName = sanitizeName(prof.alianca || '');
      if (aName && !isNoAlliance(aName)) {
        const cron = readJson(CRON_KEY);
        const cTag = cron && cron.clan && cron.clan.name === aName ? cron.clan.tag : '';
        return { name: aName, tag: deriveAllianceTag(aName, cTag) };
      }
    }

    const cron = readJson(CRON_KEY);
    if (cron && cron.clan && cron.clan.id && cron.clan.name) {
      return { name: sanitizeName(cron.clan.name), tag: deriveAllianceTag(cron.clan.name, cron.clan.tag) };
    }

    const save = readJson(SAVE_KEY);
    if (save && save.clanId && GAME_CLAN_META[save.clanId]) {
      return GAME_CLAN_META[save.clanId];
    }

    return { name: 'Sem Aliança', tag: '' };
  }

  function migrateInitialName() {
    const al = readJson(ALLIANCE_KEY);
    const alName = al && (al.profile ? al.profile.jogador : al.jogador);
    const clean = sanitizeName(alName);
    if (clean) return clean;
    return 'Cavaleiro';
  }

  function loadState() {
    const def = {
      version: 1,
      name: migrateInitialName(),
      avatarType: 'hero', // 'hero' | 'custom'
      heroId: 'alaric',
      customDataUrl: '',
      updatedAt: Date.now()
    };
    const parsed = readJson(PROFILE_KEY);
    if (!parsed || typeof parsed !== 'object') {
      state = def;
      writeJson(PROFILE_KEY, state);
      return state;
    }
    def.name = sanitizeName(parsed.name) || def.name;
    def.heroId = sanitizeName(parsed.heroId || 'alaric').toLowerCase() || 'alaric';
    if (parsed.avatarType === 'custom' && typeof parsed.customDataUrl === 'string' && parsed.customDataUrl.startsWith('data:image/')) {
      def.avatarType = 'custom';
      def.customDataUrl = parsed.customDataUrl;
    } else if (typeof parsed.customDataUrl === 'string' && parsed.customDataUrl.startsWith('data:image/')) {
      def.customDataUrl = parsed.customDataUrl;
    }
    def.updatedAt = safeInt(parsed.updatedAt, Date.now(), 0);
    state = def;
    return state;
  }

  function saveState() {
    if (!state) loadState();
    state.updatedAt = Date.now();
    writeJson(PROFILE_KEY, state);
    syncNameToAllianceStorage(state.name);
    try {
      window.dispatchEvent(new CustomEvent('tds-profile-updated', { detail: getProfile() }));
    } catch (_) {}
  }

  function syncNameToAllianceStorage(name) {
    const clean = sanitizeName(name);
    if (!clean) return;
    try {
      const existing = readJson(ALLIANCE_KEY);
      if (existing && typeof existing === 'object') {
        const next = Object.assign({}, existing);
        next.profile = Object.assign({ jogador: clean, alianca: 'Guarda Real' }, existing.profile || {}, { jogador: clean });
        writeJson(ALLIANCE_KEY, next);
      } else {
        writeJson(ALLIANCE_KEY, {
          version: 1,
          profile: { jogador: clean, alianca: 'Sem Aliança' },
          messages: [],
          rallies: [],
          updatedAt: 0
        });
      }
      if (window.TDS_RANKING && typeof window.TDS_RANKING.refresh === 'function') {
        try { window.TDS_RANKING.refresh(); } catch (_) {}
      }
    } catch (_) {}
  }

  function getCatalogHeroes() {
    if (window.TDS_HEROES && typeof window.TDS_HEROES.getAllHeroes === 'function') {
      try {
        const list = window.TDS_HEROES.getAllHeroes();
        if (Array.isArray(list) && list.length) return list;
      } catch (_) {}
    }
    return FALLBACK_HEROES.map((h) => Object.assign({}, h));
  }

  function getHeroAvatarInfo(heroId) {
    const all = getCatalogHeroes();
    const h = all.find((x) => x.id === heroId) || all[0] || FALLBACK_HEROES[0];
    const url = (window.TDS_HEROES && typeof window.TDS_HEROES.getHeroPortraitUrl === 'function')
      ? window.TDS_HEROES.getHeroPortraitUrl(h.id)
      : ('assets/heroes/' + h.id + '.png');
    const svg = (window.TDS_HEROES && typeof window.TDS_HEROES.buildHeroSvg === 'function')
      ? window.TDS_HEROES.buildHeroSvg(h.id, 38)
      : ('<span>' + esc(h.mono || 'SA') + '</span>');
    return { hero: h, url, svg };
  }

  function getProgressSummary() {
    const save = readJson(SAVE_KEY);
    const levels = save && save.levels ? save.levels : {};
    let fortLv = safeInt(levels.fortaleza, 1, 1, 999);
    if (window.TDS_GAME && typeof window.TDS_GAME.getFortressLevel === 'function') {
      try { fortLv = Math.max(fortLv, safeInt(window.TDS_GAME.getFortressLevel(), fortLv, 1, 999)); } catch (_) {}
    } else {
      const hudLvEl = document.getElementById('hud-castle-lv');
      if (hudLvEl && hudLvEl.textContent) {
        const m = hudLvEl.textContent.match(/\d+/);
        if (m) fortLv = Math.max(fortLv, safeInt(m[0], fortLv, 1, 999));
      }
    }

    let power = 0;
    let powerBreakdown = null;
    if (window.TDS_GAME && typeof window.TDS_GAME.getKingdomPowerBreakdown === 'function') {
      try {
        const bd = window.TDS_GAME.getKingdomPowerBreakdown();
        if (bd && Number.isFinite(Number(bd.total))) {
          powerBreakdown = bd;
          power = safeInt(bd.total, 0, 0);
        }
      } catch (_) {}
    }
    if (!power && window.TDS_GAME && typeof window.TDS_GAME.getKingdomPower === 'function') {
      try { power = safeInt(window.TDS_GAME.getKingdomPower(), 0, 0); } catch (_) {}
    }
    if (!power) {
      const hudPowEl = document.getElementById('hud-power');
      if (hudPowEl && hudPowEl.textContent) {
        const digits = hudPowEl.textContent.replace(/\D+/g, '');
        if (digits) power = safeInt(Number(digits), 0, 0);
      }
    }
    if (!powerBreakdown) {
      let totalLevels = 0;
      Object.keys(levels).forEach((k) => { totalLevels += safeInt(levels[k], 0, 0); });
      const techs = save && save.techs ? save.techs : {};
      const totalTechs = safeInt(techs.engineering, 0, 0) + safeInt(techs.economy, 0, 0) + safeInt(techs.tactics, 0, 0);
      const terrObj = save && save.territories ? save.territories : {};
      let ownedTerritories = 0;
      let totalGarrison = 0;
      Object.keys(terrObj).forEach((tid) => {
        const t = terrObj[tid];
        if (t && t.owner === 'player') ownedTerritories += 1;
        totalGarrison += safeInt(t && t.garrison, 0, 0);
      });
      const troops = save && save.troops ? save.troops : {};
      const troopsCount = safeInt(troops.infantry, 0, 0) + safeInt(troops.archers, 0, 0) + safeInt(troops.cavalry, 0, 0);
      const troopBase = safeInt(troops.infantry, 0, 0) * 14 + safeInt(troops.archers, 0, 0) * 22 + safeInt(troops.cavalry, 0, 0) * 36;
      const forgeMult = 1 + safeInt(levels.forja, 1, 0) * 0.05;
      const techMult = 1 + safeInt(techs.tactics, 0, 0) * 0.1;
      const bPow = Math.round(totalLevels * 120 + safeInt(levels.quartel, 1, 0) * 150 + safeInt(levels.muralha, 1, 0) * 130);
      const tPow = Math.round(totalTechs * 180);
      const trPow = Math.round(ownedTerritories * 260);
      const gPow = Math.round(totalGarrison * 18);
      const aPow = Math.round(troopBase * forgeMult * techMult);
      const fbTotal = bPow + tPow + trPow + gPow + aPow;
      if (!power) power = fbTotal;
      powerBreakdown = {
        total: power,
        buildings: bPow,
        techs: tPow,
        territories: trPow,
        garrison: gPow,
        army: aPow,
        counts: {
          totalLevels,
          fortalezaLv: fortLv,
          quartelLv: safeInt(levels.quartel, 1, 0),
          muralhaLv: safeInt(levels.muralha, 1, 0),
          totalTechs,
          ownedTerritories,
          totalGarrison,
          troops: troopsCount
        }
      };
    }

    const heroes = getCatalogHeroes();
    const unlockedCount = heroes.filter((h) => h.unlocked).length;
    const totalHeroes = heroes.length || 11;

    let tokens = 0;
    if (window.TDS_HEROES && typeof window.TDS_HEROES.getTokens === 'function') {
      tokens = safeInt(window.TDS_HEROES.getTokens(), 0, 0);
    } else {
      const hg = readJson(HERO_KEY);
      if (hg) tokens = safeInt(hg.tokens, 0, 0);
    }

    let dragon = { icon: '🥚', name: 'Brasa Real', stageLabel: 'Ovo' };
    if (window.TDS_TRIO && typeof window.TDS_TRIO.getDragonInfo === 'function') {
      try {
        const d = window.TDS_TRIO.getDragonInfo();
        if (d) dragon = { icon: d.icon || '🐉', name: d.name || 'Brasa Real', stageLabel: d.stageLabel || 'Ovo' };
      } catch (_) {}
    } else {
      const trio = readJson(TRIO_KEY);
      const cron = readJson(CRON_KEY);
      if (trio && trio.dragon) {
        const xp = safeInt(trio.dragon.xp, 0, 0);
        const st = xp >= 550 ? { i: '🔥', l: 'Ancião' } : xp >= 280 ? { i: '🐉', l: 'Jovem' } : xp >= 100 ? { i: '🐣', l: 'Filhote' } : { i: '🥚', l: 'Ovo' };
        dragon = { icon: st.i, name: trio.dragon.name || (cron && cron.dragon && cron.dragon.name) || 'Brasa Real', stageLabel: st.l };
      } else if (cron && cron.dragon) {
        dragon = { icon: '🥚', name: cron.dragon.name || 'Ignis', stageLabel: 'Ovo' };
      }
    }

    const alliance = readAllianceSummary();
    return { fortLv, power, powerBreakdown, unlockedCount, totalHeroes, tokens, dragon, alliance };
  }

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const s = document.createElement('style');
    s.id = STYLE_ID;
    s.textContent = `
      .ts-prof-trigger {
        flex: 1 1 auto;
        min-width: 0;
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 0 4px 0 0;
        margin: 0;
        background: transparent;
        border: 0;
        color: inherit;
        text-align: left;
        cursor: pointer;
        border-radius: 10px;
        -webkit-tap-highlight-color: transparent;
      }
      .ts-prof-trigger:active { transform: scale(0.985); }
      .ts-prof-av-wrap {
        position: relative;
        width: 38px;
        height: 38px;
        flex-shrink: 0;
        border-radius: 10px;
        border: 1.5px solid #d9b24a;
        background: radial-gradient(circle at 30% 25%, #263452, #0d1424);
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.14);
      }
      .ts-prof-av-clip {
        width: 100%;
        height: 100%;
        border-radius: 8.5px;
        overflow: hidden;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .ts-prof-av-img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        object-position: 50% 18%;
        display: block;
      }
      .ts-prof-av-fb {
        display: none;
        width: 100%;
        height: 100%;
        align-items: center;
        justify-content: center;
        font: 800 12px/1 'Cinzel', Georgia, serif;
        color: #f8e5a8;
      }
      .ts-prof-lv {
        position: absolute;
        bottom: -3px;
        right: -4px;
        padding: 1px 4px;
        border-radius: 6px;
        background: linear-gradient(180deg, #624616, #2b1d07);
        border: 1px solid #f5d073;
        color: #fef3c7;
        font: 800 8.5px/1.1 'Inter', system-ui, sans-serif;
        letter-spacing: 0.01em;
        white-space: nowrap;
        box-shadow: 0 1px 4px rgba(0, 0, 0, 0.72);
      }
      .ts-prof-meta {
        flex: 1 1 auto;
        min-width: 0;
        display: flex;
        flex-direction: column;
        justify-content: center;
        gap: 1px;
      }
      .ts-prof-name {
        font: 700 12.6px/1.15 'Cinzel', Georgia, serif;
        color: #f8e5a8;
        text-shadow: 0 1px 3px rgba(0, 0, 0, 0.65);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .ts-prof-sub {
        font: 600 9.8px/1.15 'Inter', system-ui, sans-serif;
        color: #cbd5e1;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      /* Modal Perfil do Comandante */
      #${MODAL_ID} {
        position: fixed;
        inset: 0;
        z-index: 1000035;
        background: rgba(3, 7, 18, 0.84);
        backdrop-filter: blur(5px);
        -webkit-backdrop-filter: blur(5px);
        display: none;
        align-items: center;
        justify-content: center;
        padding: 12px;
        box-sizing: border-box;
        font-family: 'Inter', system-ui, -apple-system, sans-serif;
      }
      .ts-prof-card {
        width: 100%;
        max-width: 410px;
        max-height: 90dvh;
        display: flex;
        flex-direction: column;
        background: linear-gradient(180deg, #161f34 0%, #0b101d 100%);
        border: 1.5px solid #d9b24a;
        border-radius: 15px;
        color: #f8fafc;
        overflow: hidden;
        box-shadow: 0 22px 54px rgba(0, 0, 0, 0.82);
      }
      .ts-prof-mhead {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 11px 13px;
        background: rgba(24, 34, 56, 0.94);
        border-bottom: 1px solid rgba(217, 178, 74, 0.32);
      }
      .ts-prof-mhead h3 {
        margin: 0;
        font: 700 14.5px/1.2 'Cinzel', Georgia, serif;
        color: #fef3c7;
        letter-spacing: 0.03em;
      }
      .ts-prof-x {
        width: 28px;
        height: 28px;
        border-radius: 8px;
        border: 1px solid rgba(217, 178, 74, 0.42);
        background: rgba(15, 23, 42, 0.88);
        color: #fef3c7;
        font-size: 13px;
        cursor: pointer;
        flex-shrink: 0;
      }
      .ts-prof-mbody {
        overflow-y: auto;
        -webkit-overflow-scrolling: touch;
        padding: 12px;
        display: flex;
        flex-direction: column;
        gap: 11px;
      }
      .ts-prof-hero-banner {
        display: flex;
        align-items: center;
        gap: 11px;
        padding: 10px;
        border-radius: 12px;
        background: linear-gradient(135deg, rgba(30, 41, 68, 0.85), rgba(15, 23, 42, 0.92));
        border: 1px solid rgba(217, 178, 74, 0.36);
      }
      .ts-prof-big-av {
        position: relative;
        width: 58px;
        height: 58px;
        flex-shrink: 0;
        border-radius: 13px;
        border: 2px solid #eab308;
        background: #0f172a;
        overflow: hidden;
        box-shadow: 0 4px 14px rgba(0, 0, 0, 0.55);
      }
      .ts-prof-big-av img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        object-position: 50% 18%;
        display: block;
      }
      .ts-prof-sec {
        background: rgba(2, 6, 23, 0.48);
        border: 1px solid rgba(148, 163, 184, 0.2);
        border-radius: 11px;
        padding: 9px 10px;
        display: flex;
        flex-direction: column;
        gap: 7px;
      }
      .ts-prof-sec-title {
        font: 800 11px/1.2 'Inter', system-ui, sans-serif;
        color: #f5d073;
        text-transform: uppercase;
        letter-spacing: 0.04em;
      }
      .ts-prof-name-form {
        display: flex;
        gap: 6px;
        align-items: center;
      }
      .ts-prof-input {
        flex: 1;
        min-width: 0;
        background: #0b1120;
        color: #f8fafc;
        border: 1px solid rgba(217, 178, 74, 0.45);
        border-radius: 8px;
        padding: 7px 9px;
        font: 600 12.5px/1.2 'Inter', system-ui, sans-serif;
        outline: none;
      }
      .ts-prof-input:focus { border-color: #fde047; }
      .ts-prof-btn {
        border: 1px solid rgba(250, 204, 21, 0.55);
        border-radius: 8px;
        padding: 7px 10px;
        font: 800 11px/1.15 'Inter', system-ui, sans-serif;
        cursor: pointer;
        background: linear-gradient(180deg, #f59e0b, #b45309);
        color: #160c02;
        white-space: nowrap;
      }
      .ts-prof-btn.alt {
        background: rgba(30, 41, 59, 0.92);
        color: #e2e8f0;
        border-color: rgba(148, 163, 184, 0.4);
      }
      .ts-prof-notice {
        font-size: 10.6px;
        font-weight: 700;
        padding: 5px 8px;
        border-radius: 7px;
      }
      .ts-prof-notice.ok { background: rgba(20, 83, 45, 0.55); color: #86efac; border: 1px solid rgba(74, 222, 128, 0.4); }
      .ts-prof-notice.err { background: rgba(127, 29, 29, 0.55); color: #fecaca; border: 1px solid rgba(248, 113, 113, 0.45); }
      .ts-prof-gallery {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 6px;
      }
      .ts-prof-hopt {
        background: rgba(15, 23, 42, 0.9);
        border: 1.5px solid rgba(148, 163, 184, 0.28);
        border-radius: 9px;
        padding: 5px 4px;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 3px;
        color: #cbd5e1;
        font: 700 9.4px/1.15 'Inter', system-ui, sans-serif;
        cursor: pointer;
        min-width: 0;
      }
      .ts-prof-hopt.active {
        border-color: #fde047;
        background: rgba(120, 53, 15, 0.42);
        color: #fef3c7;
        box-shadow: 0 0 10px rgba(250, 204, 21, 0.28);
      }
      .ts-prof-hopt-img {
        width: 38px;
        height: 38px;
        border-radius: 50%;
        overflow: hidden;
        border: 1.5px solid var(--tb, #64748b);
        display: flex;
        align-items: center;
        justify-content: center;
        background: #0b1120;
      }
      .ts-prof-hopt-img img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        object-position: 50% 18%;
        display: block;
      }
      .ts-prof-hopt span:last-child {
        width: 100%;
        text-align: center;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .ts-prof-stats {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 6px;
      }
      .ts-prof-stat {
        background: rgba(15, 23, 42, 0.78);
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 8px;
        padding: 6px 8px;
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
      }
      .ts-prof-stat-k { font-size: 9.5px; color: #94a3b8; }
      .ts-prof-stat-v { font: 800 11.4px/1.2 'Inter', system-ui, sans-serif; color: #f8fafc; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .ts-prof-audit {
        display: flex;
        flex-direction: column;
        gap: 4px;
        background: rgba(15, 23, 42, 0.78);
        border: 1px solid rgba(217, 178, 74, 0.24);
        border-radius: 9px;
        padding: 7px 9px;
      }
      .ts-prof-arow {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        font-size: 10.6px;
        color: #cbd5e1;
      }
      .ts-prof-ak small { color: #94a3b8; font-size: 9.6px; }
      .ts-prof-av { color: #fde68a; font-weight: 800; white-space: nowrap; }
      .ts-prof-arow.total {
        border-top: 1px solid rgba(217, 178, 74, 0.28);
        margin-top: 2px;
        padding-top: 5px;
        color: #fef3c7;
        font-weight: 800;
      }
      .ts-prof-arow.total strong { color: #86efac; }
      .ts-prof-brand-foot {
        text-align: center;
        font: 700 9.5px/1.2 'Cinzel', Georgia, serif;
        letter-spacing: 0.09em;
        color: rgba(248, 229, 168, 0.56);
        padding-top: 2px;
      }
    `;
    (document.head || document.documentElement).appendChild(s);
  }

  function ensureHeaderTrigger() {
    const brand = document.querySelector('header.hud-top .hud-brand');
    if (!brand) return null;
    let btn = document.getElementById(TRIGGER_ID);
    if (!btn) {
      const legacyTitle = brand.querySelector('.kingdom-title');
      btn = document.createElement('button');
      btn.type = 'button';
      btn.id = TRIGGER_ID;
      btn.className = 'ts-prof-trigger';
      btn.setAttribute('aria-label', 'Abrir Perfil do Comandante');
      btn.title = 'Perfil do Comandante';
      btn.innerHTML =
        '<span class="ts-prof-av-wrap">' +
          '<span class="ts-prof-av-clip">' +
            '<img id="ts-prof-av-img" class="ts-prof-av-img" src="assets/heroes/alaric.png" alt="Avatar" />' +
            '<span id="ts-prof-av-fb" class="ts-prof-av-fb"></span>' +
          '</span>' +
          '<span id="ts-prof-lv" class="ts-prof-lv">Nv. 1</span>' +
        '</span>' +
        '<span class="ts-prof-meta">' +
          '<span id="ts-prof-name" class="ts-prof-name">Cavaleiro</span>' +
          '<span id="ts-prof-sub" class="ts-prof-sub">Fortaleza Nv. 1 • Poder 1.200</span>' +
        '</span>';
      if (legacyTitle && legacyTitle.parentNode === brand) {
        brand.replaceChild(btn, legacyTitle);
      } else {
        brand.insertBefore(btn, brand.firstChild);
      }
    }
    if (!btn.__tsBound) {
      btn.__tsBound = true;
      btn.addEventListener('click', openModal);
    }
    return btn;
  }

  function applyAvatarToImg(imgEl, fbEl) {
    if (!state) loadState();
    const heroInfo = getHeroAvatarInfo(state.heroId);
    const src = (state.avatarType === 'custom' && state.customDataUrl) ? state.customDataUrl : heroInfo.url;
    if (fbEl) {
      fbEl.innerHTML = heroInfo.svg;
      fbEl.style.display = 'none';
    }
    if (imgEl) {
      imgEl.style.display = 'block';
      imgEl.onerror = () => {
        if (state.avatarType === 'custom' && src === state.customDataUrl) {
          imgEl.src = heroInfo.url;
          return;
        }
        imgEl.style.display = 'none';
        if (fbEl) fbEl.style.display = 'flex';
      };
      if (imgEl.getAttribute('src') !== src) {
        imgEl.setAttribute('src', src);
      }
    }
  }

  function refreshHeader() {
    if (!state) loadState();
    const btn = ensureHeaderTrigger();
    if (!btn) return;
    const sum = getProgressSummary();
    const displayName = (sum.alliance.tag ? (sum.alliance.tag + ' ') : '') + state.name;
    const subText = 'Fortaleza Nv. ' + sum.fortLv + ' • Poder ' + sum.power.toLocaleString('pt-BR');
    const avKey = state.avatarType === 'custom' ? ('custom:' + (state.customDataUrl || '').slice(0, 48)) : ('hero:' + state.heroId);
    const sig = displayName + '|' + sum.fortLv + '|' + subText + '|' + avKey;

    if (sig !== lastHudSig) {
      lastHudSig = sig;
      const nameEl = btn.querySelector('#ts-prof-name');
      const subEl = btn.querySelector('#ts-prof-sub');
      const lvEl = btn.querySelector('#ts-prof-lv');
      const imgEl = btn.querySelector('#ts-prof-av-img');
      const fbEl = btn.querySelector('#ts-prof-av-fb');

      if (nameEl) nameEl.textContent = displayName;
      if (subEl) subEl.textContent = subText;
      if (lvEl) lvEl.textContent = 'Nv. ' + sum.fortLv;
      applyAvatarToImg(imgEl, fbEl);
    }

    // Se houver selo cosmético de Título da Loja, mantém dentro de .hud-brand sem sobrepor nome nem som
    const titleBadge = document.getElementById('ts-le-header-badge');
    const brand = document.querySelector('header.hud-top .hud-brand');
    const soundBtn = document.getElementById('btn-sound');
    if (titleBadge && brand && soundBtn && titleBadge.parentElement !== brand) {
      brand.insertBefore(titleBadge, soundBtn);
    }
  }

  function compressImageToDataUrl(file) {
    return new Promise((resolve, reject) => {
      if (!file || !/^image\//i.test(file.type || 'image/')) {
        reject(new Error('Selecione um arquivo de imagem válido.'));
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Não foi possível ler a imagem.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Formato de imagem não suportado.'));
        img.onload = () => {
          try {
            const w = img.naturalWidth || img.width || 0;
            const h = img.naturalHeight || img.height || 0;
            if (!w || !h) { reject(new Error('Imagem vazia.')); return; }
            const side = Math.min(w, h);
            const sx = Math.floor((w - side) / 2);
            const sy = Math.floor((h - side) / 2);
            const canvas = document.createElement('canvas');
            canvas.width = MAX_AVATAR_PX;
            canvas.height = MAX_AVATAR_PX;
            const ctx = canvas.getContext('2d');
            if (!ctx) { reject(new Error('Canvas indisponível.')); return; }
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(img, sx, sy, side, side, 0, 0, MAX_AVATAR_PX, MAX_AVATAR_PX);

            let out = '';
            try {
              const wUrl = canvas.toDataURL('image/webp', 0.82);
              if (wUrl && wUrl.startsWith('data:image/webp')) out = wUrl;
            } catch (_) {}
            if (!out) out = canvas.toDataURL('image/jpeg', 0.84);
            if (out.length > MAX_DATAURL_CHARS) {
              out = out.startsWith('data:image/webp')
                ? canvas.toDataURL('image/webp', 0.64)
                : canvas.toDataURL('image/jpeg', 0.68);
            }
            if (out.length > MAX_DATAURL_CHARS) {
              reject(new Error('Foto muito grande mesmo após compressão. Escolha outra imagem.'));
              return;
            }
            resolve(out);
          } catch (err) {
            reject(err);
          }
        };
        img.src = String(reader.result || '');
      };
      reader.readAsDataURL(file);
    });
  }

  function renderModal() {
    const ov = document.getElementById(MODAL_ID);
    if (!ov || !modalOpen) return;
    if (!state) loadState();
    const sum = getProgressSummary();
    const heroes = getCatalogHeroes();
    const unlockedHeroes = heroes.filter((h) => h.unlocked);
    const activeHero = getHeroAvatarInfo(state.heroId).hero;

    const galleryHtml = unlockedHeroes.map((h) => {
      const isSelected = state.avatarType === 'hero' && state.heroId === h.id;
      const borderCol = (h.tierMeta && h.tierMeta.border) || h.color || '#64748b';
      const url = (window.TDS_HEROES && typeof window.TDS_HEROES.getHeroPortraitUrl === 'function')
        ? window.TDS_HEROES.getHeroPortraitUrl(h.id)
        : ('assets/heroes/' + h.id + '.png');
      const svg = (window.TDS_HEROES && typeof window.TDS_HEROES.buildHeroSvg === 'function')
        ? window.TDS_HEROES.buildHeroSvg(h.id, 34)
        : esc(h.mono || 'HP');
      return '<button type="button" class="ts-prof-hopt' + (isSelected ? ' active' : '') + '" data-prof-hero="' + esc(h.id) + '" style="--tb:' + borderCol + ';">' +
        '<span class="ts-prof-hopt-img" style="border-color:' + borderCol + ';">' +
          '<img src="' + esc(url) + '" alt="' + esc(h.name) + '" onerror="var p=this.parentNode;if(p){this.style.display=\'none\';var s=p.querySelector(\'span\');if(s)s.style.display=\'flex\';}" />' +
          '<span style="display:none;width:100%;height:100%;align-items:center;justify-content:center;">' + svg + '</span>' +
        '</span>' +
        '<span>' + esc(h.short || h.name) + '</span>' +
      '</button>';
    }).join('');

    const noticeHtml = formNotice
      ? '<div class="ts-prof-notice ' + (formNotice.isErr ? 'err' : 'ok') + '">' + esc(formNotice.text) + '</div>'
      : '';

    const fullDisplayName = (sum.alliance.tag ? (sum.alliance.tag + ' ') : '') + state.name;

    ov.innerHTML =
      '<div class="ts-prof-card">' +
        '<div class="ts-prof-mhead">' +
          '<h3>👑 Perfil do Comandante</h3>' +
          '<button type="button" class="ts-prof-x" id="ts-prof-close" aria-label="Fechar">✕</button>' +
        '</div>' +
        '<div class="ts-prof-mbody">' +
          '<div class="ts-prof-hero-banner">' +
            '<div class="ts-prof-big-av">' +
              '<img id="ts-prof-prev-img" src="assets/heroes/alaric.png" alt="Avatar" />' +
              '<span id="ts-prof-prev-fb" class="ts-prof-av-fb"></span>' +
            '</div>' +
            '<div style="min-width:0;flex:1;">' +
              '<div style="font:700 15px/1.2 \'Cinzel\',Georgia,serif;color:#f8e5a8;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + esc(fullDisplayName) + '</div>' +
              '<div style="font-size:11px;color:#cbd5e1;margin-top:2px;">Fortaleza Nv. ' + sum.fortLv + ' • Poder ' + sum.power.toLocaleString('pt-BR') + '</div>' +
              '<div style="font-size:10px;color:#94a3b8;margin-top:2px;">' + (state.avatarType === 'custom' ? '📷 Foto personalizada ativa' : ('Retrato: ' + esc(activeHero.name))) + '</div>' +
            '</div>' +
          '</div>' +

          noticeHtml +

          '<div class="ts-prof-sec">' +
            '<div class="ts-prof-sec-title">✍️ Nome do Jogador (máx. ' + MAX_NAME_LEN + ' carac.)</div>' +
            '<form id="ts-prof-form" class="ts-prof-name-form">' +
              '<input type="text" id="ts-prof-in" class="ts-prof-input" maxlength="' + MAX_NAME_LEN + '" value="' + esc(state.name) + '" placeholder="Seu nome no reino" />' +
              '<button type="submit" class="ts-prof-btn">Salvar</button>' +
            '</form>' +
          '</div>' +

          '<div class="ts-prof-sec">' +
            '<div class="ts-prof-sec-title">🖼️ Trocar Foto de Perfil</div>' +
            '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">' +
              '<button type="button" id="ts-prof-up-btn" class="ts-prof-btn alt" style="flex:1;">📷 Enviar Foto do Celular</button>' +
              (state.avatarType === 'custom' ? '<button type="button" id="ts-prof-rm-custom" class="ts-prof-btn alt">Usar Herói</button>' : '') +
              '<input type="file" id="ts-prof-file" accept="image/*" style="display:none;" />' +
            '</div>' +
            '<div style="font-size:10.2px;color:#94a3b8;">Retratos de Heróis Desbloqueados (' + unlockedHeroes.length + '/' + sum.totalHeroes + '):</div>' +
            '<div class="ts-prof-gallery">' + galleryHtml + '</div>' +
          '</div>' +

          '<div class="ts-prof-sec">' +
            '<div class="ts-prof-sec-title">📜 Resumo do Reino</div>' +
            '<div class="ts-prof-stats">' +
              '<div class="ts-prof-stat"><span class="ts-prof-stat-k">🏰 Fortaleza</span><span class="ts-prof-stat-v">Nível ' + sum.fortLv + '</span></div>' +
              '<div class="ts-prof-stat"><span class="ts-prof-stat-k">⚔️ Poder Total</span><span class="ts-prof-stat-v" id="ts-prof-modal-total-pwr">' + sum.power.toLocaleString('pt-BR') + '</span></div>' +
              '<div class="ts-prof-stat"><span class="ts-prof-stat-k">🛡️ Aliança / Clã</span><span class="ts-prof-stat-v">' + esc(sum.alliance.name) + '</span></div>' +
              '<div class="ts-prof-stat"><span class="ts-prof-stat-k">👑 Heróis</span><span class="ts-prof-stat-v">' + sum.unlockedCount + ' / ' + sum.totalHeroes + '</span></div>' +
              '<div class="ts-prof-stat"><span class="ts-prof-stat-k">🐉 Companheiro Dragão</span><span class="ts-prof-stat-v">' + esc(sum.dragon.icon + ' ' + sum.dragon.name + ' (' + sum.dragon.stageLabel + ')') + '</span></div>' +
              '<div class="ts-prof-stat"><span class="ts-prof-stat-k">🎟️ Fichas de Altar</span><span class="ts-prof-stat-v">' + sum.tokens.toLocaleString('pt-BR') + '</span></div>' +
            '</div>' +
          '</div>' +

          '<div class="ts-prof-sec">' +
            '<div class="ts-prof-sec-title">📊 Auditoria de Poder (Fonte Única)</div>' +
            '<div class="ts-prof-audit" id="ts-prof-audit-box">' +
              '<div class="ts-prof-arow"><span class="ts-prof-ak">🏗️ Edifícios <small>(' + sum.powerBreakdown.counts.totalLevels + ' nvs • Qtl ' + sum.powerBreakdown.counts.quartelLv + ' • Mur ' + sum.powerBreakdown.counts.muralhaLv + ')</small></span><strong class="ts-prof-av">+' + sum.powerBreakdown.buildings.toLocaleString('pt-BR') + '</strong></div>' +
              '<div class="ts-prof-arow"><span class="ts-prof-ak">🔬 Academia <small>(' + sum.powerBreakdown.counts.totalTechs + ' pesquisas × 180)</small></span><strong class="ts-prof-av">+' + sum.powerBreakdown.techs.toLocaleString('pt-BR') + '</strong></div>' +
              '<div class="ts-prof-arow"><span class="ts-prof-ak">🗺️ Territórios <small>(' + sum.powerBreakdown.counts.ownedTerritories + ' dominados × 260)</small></span><strong class="ts-prof-av">+' + sum.powerBreakdown.territories.toLocaleString('pt-BR') + '</strong></div>' +
              '<div class="ts-prof-arow"><span class="ts-prof-ak">🛡️ Guarnições <small>(' + sum.powerBreakdown.counts.totalGarrison + ' guardas × 18)</small></span><strong class="ts-prof-av">+' + sum.powerBreakdown.garrison.toLocaleString('pt-BR') + '</strong></div>' +
              '<div class="ts-prof-arow"><span class="ts-prof-ak">⚔️ Exército <small>(' + sum.powerBreakdown.counts.troops + ' tropas + bônus)</small></span><strong class="ts-prof-av">+' + sum.powerBreakdown.army.toLocaleString('pt-BR') + '</strong></div>' +
              '<div class="ts-prof-arow total"><span>⚖️ Soma Verificada (HUD / Perfil / Mapa)</span><strong>' + sum.powerBreakdown.total.toLocaleString('pt-BR') + '</strong></div>' +
            '</div>' +
          '</div>' +

          '<div class="ts-prof-brand-foot">TRONO DE SANGUE • CRÔNICAS DO REI</div>' +
        '</div>' +
      '</div>';

    applyAvatarToImg(ov.querySelector('#ts-prof-prev-img'), ov.querySelector('#ts-prof-prev-fb'));

    ov.querySelector('#ts-prof-close').onclick = closeModal;
    ov.querySelector('#ts-prof-form').onsubmit = (e) => {
      e.preventDefault();
      const input = ov.querySelector('#ts-prof-in');
      const clean = sanitizeName(input ? input.value : '');
      if (!clean) {
        formNotice = { text: 'Digite um nome válido (1 a ' + MAX_NAME_LEN + ' caracteres).', isErr: true };
        renderModal();
        return;
      }
      state.name = clean;
      saveState();
      formNotice = { text: 'Nome atualizado para "' + clean + '"!', isErr: false };
      refreshHeader();
      renderModal();
    };

    const upBtn = ov.querySelector('#ts-prof-up-btn');
    const fileIn = ov.querySelector('#ts-prof-file');
    if (upBtn && fileIn) {
      upBtn.onclick = () => fileIn.click();
      fileIn.onchange = () => {
        const f = fileIn.files && fileIn.files[0];
        if (!f) return;
        compressImageToDataUrl(f)
          .then((dataUrl) => {
            state.avatarType = 'custom';
            state.customDataUrl = dataUrl;
            saveState();
            formNotice = { text: 'Foto de perfil atualizada!', isErr: false };
            refreshHeader();
            renderModal();
          })
          .catch((err) => {
            formNotice = { text: (err && err.message) || 'Erro ao processar foto.', isErr: true };
            renderModal();
          });
      };
    }

    const rmCustom = ov.querySelector('#ts-prof-rm-custom');
    if (rmCustom) {
      rmCustom.onclick = () => {
        state.avatarType = 'hero';
        saveState();
        formNotice = { text: 'Retrato de herói restaurado.', isErr: false };
        refreshHeader();
        renderModal();
      };
    }

    ov.querySelectorAll('[data-prof-hero]').forEach((b) => {
      b.onclick = () => {
        const hid = b.getAttribute('data-prof-hero');
        if (!hid) return;
        state.avatarType = 'hero';
        state.heroId = hid;
        saveState();
        formNotice = { text: 'Avatar alterado com sucesso!', isErr: false };
        refreshHeader();
        renderModal();
      };
    });
  }

  function openModal() {
    injectStyles();
    if (!state) loadState();
    refreshHeader();
    formNotice = null;
    let ov = document.getElementById(MODAL_ID);
    if (!ov) {
      ov = document.createElement('div');
      ov.id = MODAL_ID;
      ov.setAttribute('role', 'dialog');
      ov.setAttribute('aria-modal', 'true');
      ov.setAttribute('aria-label', 'Perfil do Comandante');
      ov.addEventListener('click', (e) => { if (e.target === ov) closeModal(); });
      document.body.appendChild(ov);
    }
    modalOpen = true;
    ov.style.display = 'flex';
    renderModal();
  }

  function closeModal() {
    modalOpen = false;
    const ov = document.getElementById(MODAL_ID);
    if (ov) ov.style.display = 'none';
  }

  function getProfile() {
    if (!state) loadState();
    const sum = getProgressSummary();
    return {
      version: 1,
      name: state.name,
      alliance: sum.alliance.name,
      allianceTag: sum.alliance.tag,
      avatarType: state.avatarType,
      heroId: state.heroId,
      hasCustomAvatar: !!(state.avatarType === 'custom' && state.customDataUrl),
      fortressLv: sum.fortLv,
      power: sum.power,
      powerBreakdown: sum.powerBreakdown,
      updatedAt: state.updatedAt
    };
  }

  function syncNow() {
    refreshHeader();
    if (!modalOpen) return;
    const act = document.activeElement;
    if (act && act.id === 'ts-prof-in') return;
    renderModal();
  }

  function init() {
    injectStyles();
    loadState();
    ensureHeaderTrigger();
    refreshHeader();

    window.addEventListener('tds-dragon-updated', syncNow);
    window.addEventListener('tds-power-updated', syncNow);
    window.addEventListener('tds-citadel-sys-ready', syncNow);
    window.addEventListener('tds-profile-updated', syncNow);
    document.addEventListener('click', (e) => {
      const btn = e && e.target && e.target.closest ? e.target.closest('.hud-bottom .nav-btn') : null;
      if (btn) setTimeout(syncNow, 0);
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) syncNow();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modalOpen) closeModal();
    });

    setInterval(refreshHeader, 1200);
  }

  window.TDS_PROFILE = {
    __v1: true,
    STORAGE_KEY: PROFILE_KEY,
    open: openModal,
    close: closeModal,
    refresh: refreshHeader,
    getProfile,
    setName(n) {
      const clean = sanitizeName(n);
      if (!clean) return false;
      state.name = clean;
      saveState();
      refreshHeader();
      if (modalOpen) renderModal();
      return true;
    },
    setHeroAvatar(heroId) {
      if (!heroId) return false;
      state.avatarType = 'hero';
      state.heroId = heroId;
      saveState();
      refreshHeader();
      if (modalOpen) renderModal();
      return true;
    },
    exportSyncPayload: getProfile
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
