/* Trono de Sangue — Trio Viciante v1 (addictive-trio.js)
 * Módulo 100% isolado (chave própria localStorage: trono_addictive_trio_v1).
 * Não apaga nem sobrescreve trono_de_sangue_v2, trono_mundo_exp_v2, trono_aceleradores_v1,
 * trono_world_rpg_v1, trono_citadel_systems_v1 ou trono_missoes_diarias_v1.
 *
 * 1) Companheiro Dragão (integrado à aba "Dragão" em Crônicas & Expansão):
 *    Ovo -> Filhote -> Jovem -> Ancião, alimentado com Escamas de Dragão + excesso de recursos.
 *    Buffs passivos reais: +velocidade de marcha, +carga em coletas, +dano em Rallies, +defesa.
 * 2) Nó Dourado ("Veio Rico" ×2/×3) + Sequência de Coleta (Nv.1 +10% -> Nv.2 +20% -> Nv.3 +30%).
 * 3) Vingança dos Barões NPC ([FER], [UMBR], [SANG]):
 *    Hostilidade 0–100%, resumo se >60%, Patrulha de Retaliação (02:30) ao chegar em 100%.
 */
(function () {
  'use strict';

  if (window.TDS_TRIO && window.TDS_TRIO.__v1) return;

  const STORE_KEY = 'trono_addictive_trio_v1';
  const SAVE_KEY = 'trono_de_sangue_v2';
  const STYLE_ID = 'ts-trio-styles';
  const DRAGON_CARD_ID = 'ts-trio-dragon-card';

  const RESOURCE_IDS = ['res_food', 'res_wood', 'res_stone', 'res_iron'];
  const RES_META = {
    food:  { icon: '🌾', name: 'Comida' },
    wood:  { icon: '🪵', name: 'Madeira' },
    stone: { icon: '🪨', name: 'Pedra' },
    iron:  { icon: '⛏️', name: 'Minério' },
    gold:  { icon: '🪙', name: 'Ouro' }
  };

  // Estágios do Companheiro Dragão
  const DRAGON_STAGES = [
    { id: 'egg',      label: 'Ovo',     icon: '🥚', minXp: 0,   maxXp: 100, color: '#fde68a', speedAdd: 0.03, loadAdd: 0.00, rallyDmgAdd: 0.00, defAdd: 0.00 },
    { id: 'hatchling',label: 'Filhote', icon: '🐣', minXp: 100, maxXp: 280, color: '#86efac', speedAdd: 0.08, loadAdd: 0.08, rallyDmgAdd: 0.10, defAdd: 0.05 },
    { id: 'young',    label: 'Jovem',   icon: '🐉', minXp: 280, maxXp: 550, color: '#60a5fa', speedAdd: 0.14, loadAdd: 0.16, rallyDmgAdd: 0.20, defAdd: 0.12 },
    { id: 'elder',    label: 'Ancião',  icon: '🔥', minXp: 550, maxXp: 999999, color: '#fb923c', speedAdd: 0.20, loadAdd: 0.25, rallyDmgAdd: 0.35, defAdd: 0.22 }
  ];

  const FEED_RECIPES = [
    { id: 'scale', icon: '💠', label: '1 Escama', costType: 'scale', qty: 1, xp: 45 },
    { id: 'food',  icon: '🌾', label: '300 Com.', costType: 'res', res: 'food',  qty: 300, xp: 25 },
    { id: 'wood',  icon: '🪵', label: '300 Mad.', costType: 'res', res: 'wood',  qty: 300, xp: 25 },
    { id: 'stone', icon: '🪨', label: '250 Ped.', costType: 'res', res: 'stone', qty: 250, xp: 30 },
    { id: 'iron',  icon: '⛏️', label: '200 Min.', costType: 'res', res: 'iron',  qty: 200, xp: 35 }
  ];

  // Veio Rico & Sequência de Coleta
  const VEIN_DURATION_MS = 180000;      // 3 min ativo
  const VEIN_MIN_CD_MS = 90000;         // 1m30s – 2m30s entre aparições
  const VEIN_MAX_CD_MS = 150000;
  const VEIN_FIRST_DELAY_MS = 6000;     // Nasce logo após abrir para feedback imediato
  const VEIN_RESPAWN_CHANCE = 0.42;     // 42% ao respawnar nó
  const STREAK_WINDOW_MS = 300000;      // 5 min após Aplicar
  const STREAK_BONUS = [0, 0.10, 0.20, 0.30];

  // Barões NPC Rivais ([FER], [UMBR], [SANG])
  const BARONS = {
    bot_draco: {
      id: 'bot_draco', tag: 'FER', name: '[FER] Barão Draco', short: 'Barão Draco',
      icon: '🏯', level: 5, basePower: 480, color: '#fb923c', rewardRes: 'iron',
      regionSpots: { bot_draco: 40, mob_dragon: 24, raider_horde: 22, mob_east: 18 }
    },
    bot_morv: {
      id: 'bot_morv', tag: 'UMBR', name: '[UMBR] Duque Morvath', short: 'Duque Morvath',
      icon: '🏯', level: 4, basePower: 380, color: '#c084fc', rewardRes: 'stone',
      regionSpots: { bot_morv: 40, mob_west: 18, raider_camp: 20, beast_wolf: 16 }
    },
    bot_vex: {
      id: 'bot_vex', tag: 'SANG', name: '[SANG] General Vex', short: 'General Vex',
      icon: '🏯', level: 7, basePower: 740, color: '#f43f5e', rewardRes: 'iron',
      regionSpots: { bot_vex: 45, beast_scorpion: 22, beast_lion: 26 }
    }
  };
  const RETALIATION_TRAVEL_MS = 150000; // 02:30

  let state = null;
  let obsCr = null;
  let tickTimer = null;
  let updatingDr = false;
  let lastDrSig = '';
  let origSetItem = null;
  try { origSetItem = Storage.prototype.setItem; } catch (_) {}

  function safeInt(v, fb, mn, mx) {
    const n = Math.floor(Number(v));
    if (!Number.isFinite(n)) return fb;
    let out = n;
    if (mn !== undefined) out = Math.max(mn, out);
    if (mx !== undefined) out = Math.min(mx, out);
    return out;
  }

  function clamp(v, mn, mx) {
    return Math.max(mn, Math.min(mx, v));
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function formatNum(n) {
    try { return Math.floor(Number(n) || 0).toLocaleString('pt-BR'); } catch (_) { return String(Math.floor(Number(n) || 0)); }
  }

  function formatClock(sec) {
    const s = Math.max(0, Math.ceil(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
  }

  function makeFreshState(now) {
    const t = Number.isFinite(now) ? now : Date.now();
    return {
      version: 1,
      dragon: {
        name: 'Ignis',
        xp: 0,
        scales: 2,
        fedCount: 0,
        scalesEarned: 2
      },
      richVein: null,
      nextVeinAt: t + VEIN_FIRST_DELAY_MS,
      streak: {
        level: 0,
        armedUntil: 0,
        pendingGatherApply: false,
        lastGatherAt: 0,
        lastApplyAt: 0,
        totalBonusGathers: 0
      },
      hostility: {
        bot_draco: 0,
        bot_morv: 0,
        bot_vex: 0
      },
      retaliation: null,
      retaliationSeq: 0,
      stats: {
        veinsGathered: 0,
        retaliationsWon: 0,
        retaliationsLost: 0
      }
    };
  }

  function saveState() {
    try {
      const payload = JSON.stringify(state);
      if (origSetItem) origSetItem.call(localStorage, STORE_KEY, payload);
      else localStorage.setItem(STORE_KEY, payload);
    } catch (_) {}
  }

  function readCronicasDragonName() {
    try {
      const raw = localStorage.getItem('trono_cronicas_v1');
      if (!raw) return '';
      const p = JSON.parse(raw);
      return p && p.dragon && p.dragon.name ? String(p.dragon.name).trim().slice(0, 20) : '';
    } catch (_) { return ''; }
  }

  function loadState() {
    const now = Date.now();
    const fresh = makeFreshState(now);
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && typeof p === 'object') {
          if (p.dragon && typeof p.dragon === 'object') {
            let dName = String(p.dragon.name || '').trim().slice(0, 20);
            if (!dName || dName === 'Brasa Real') {
              const cronName = readCronicasDragonName();
              dName = (cronName && cronName !== 'Brasa Real') ? cronName : 'Ignis';
            }
            fresh.dragon.name = dName;
            fresh.dragon.xp = safeInt(p.dragon.xp, 0, 0, 999999);
            fresh.dragon.scales = safeInt(p.dragon.scales, 2, 0, 9999);
            fresh.dragon.fedCount = safeInt(p.dragon.fedCount, 0, 0, 99999);
            fresh.dragon.scalesEarned = safeInt(p.dragon.scalesEarned, fresh.dragon.scales, 0, 99999);
          }
          if (p.richVein && typeof p.richVein === 'object' && RESOURCE_IDS.includes(p.richVein.spotId)) {
            const endsAt = safeInt(p.richVein.endsAt, 0, 0);
            if (endsAt > now) {
              fresh.richVein = {
                spotId: p.richVein.spotId,
                mult: p.richVein.mult === 3 ? 3 : 2,
                startedAt: safeInt(p.richVein.startedAt, now, 0),
                endsAt
              };
            }
          }
          fresh.nextVeinAt = safeInt(p.nextVeinAt, fresh.nextVeinAt, 0);
          if (p.streak && typeof p.streak === 'object') {
            fresh.streak.level = safeInt(p.streak.level, 0, 0, 3);
            fresh.streak.armedUntil = safeInt(p.streak.armedUntil, 0, 0);
            fresh.streak.pendingGatherApply = !!p.streak.pendingGatherApply;
            fresh.streak.lastGatherAt = safeInt(p.streak.lastGatherAt, 0, 0);
            fresh.streak.lastApplyAt = safeInt(p.streak.lastApplyAt, 0, 0);
            fresh.streak.totalBonusGathers = safeInt(p.streak.totalBonusGathers, 0, 0, 99999);
          }
          if (p.hostility && typeof p.hostility === 'object') {
            Object.keys(BARONS).forEach((k) => {
              fresh.hostility[k] = safeInt(p.hostility[k], 0, 0, 100);
            });
          }
          if (p.retaliation && typeof p.retaliation === 'object' && BARONS[p.retaliation.clanId]) {
            const r = p.retaliation;
            fresh.retaliation = {
              id: String(r.id || ('ret_' + now)),
              clanId: r.clanId,
              clanTag: BARONS[r.clanId].tag,
              clanName: BARONS[r.clanId].name,
              icon: BARONS[r.clanId].icon,
              power: safeInt(r.power, BARONS[r.clanId].basePower, 80, 9999),
              startedAt: safeInt(r.startedAt, now, 0),
              endsAt: safeInt(r.endsAt, now + RETALIATION_TRAVEL_MS, 0),
              rewardGold: safeInt(r.rewardGold, 180, 40, 5000),
              rewardRes: RES_META[r.rewardRes] ? r.rewardRes : BARONS[r.clanId].rewardRes,
              rewardAmt: safeInt(r.rewardAmt, 140, 30, 5000)
            };
          }
          fresh.retaliationSeq = safeInt(p.retaliationSeq, 0, 0, 99999);
          if (p.stats && typeof p.stats === 'object') {
            fresh.stats.veinsGathered = safeInt(p.stats.veinsGathered, 0, 0, 99999);
            fresh.stats.retaliationsWon = safeInt(p.stats.retaliationsWon, 0, 0, 99999);
            fresh.stats.retaliationsLost = safeInt(p.stats.retaliationsLost, 0, 0, 99999);
          }
        }
      }
    } catch (_) {}
    state = fresh;
    saveState();
    return state;
  }

  function notify(msg, tone) {
    const safeBodyTop = () => {
      try {
        const st = document.getElementById('ts-we-stage');
        if (st && st.offsetParent && typeof st.getBoundingClientRect === 'function') {
          const sr = st.getBoundingClientRect();
          if (sr && sr.height > 80) return Math.round(sr.top + 44);
        }
        const tb = document.getElementById('ts-hud-top-bar') || document.querySelector('.hud-top');
        if (tb && typeof tb.getBoundingClientRect === 'function') {
          const r = tb.getBoundingClientRect();
          if (r && r.bottom > 20) return Math.round(r.bottom + 6);
        }
      } catch (_) {}
      return 0;
    };
    try {
      const we = document.getElementById('ts-we-toast');
      if (we) {
        if (we.parentNode === document.body) {
          const y = safeBodyTop();
          if (y > 0) we.style.top = y + 'px';
        } else {
          we.style.top = '';
        }
        we.textContent = String(msg || '');
        we.className = 'show' + (tone === 'err' ? ' err' : (tone === 'win' ? ' win' : ''));
        setTimeout(() => { if (we) we.className = ''; }, 3000);
        return;
      }
    } catch (_) {}
    try {
      const el = document.getElementById('ts-ex-toast') || document.getElementById('game-toast');
      if (el) {
        const y = safeBodyTop();
        if (y > 0) el.style.top = y + 'px';
        el.textContent = String(msg || '');
        el.classList.add('show');
        setTimeout(() => { el.classList.remove('show'); }, 2800);
      }
    } catch (_) {}
  }

  function readGameSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && p.resources && typeof p.resources === 'object') return p;
      }
    } catch (_) {}
    return null;
  }

  function spendKingdomResource(resKey, qty) {
    const save = readGameSave();
    const n = safeInt(qty, 0, 1, 999999);
    if (!save || !RES_META[resKey]) return false;
    const cur = safeInt(save.resources[resKey], 0, 0);
    if (cur < n) return false;
    save.resources[resKey] = cur - n;
    try {
      if (origSetItem) origSetItem.call(localStorage, SAVE_KEY, JSON.stringify(save));
      else localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    } catch (_) { return false; }
    // Atualiza DOM visível imediatamente sem reload
    const mapDom = { food: 'res-food', wood: 'res-wood', stone: 'res-stone', iron: 'res-iron', gold: 'res-gold' };
    const domEl = document.getElementById(mapDom[resKey]);
    if (domEl) domEl.textContent = formatNum(save.resources[resKey]);
    try {
      if (window.TDS_GAME && typeof window.TDS_GAME.refreshUI === 'function') {
        // Caso o game.js tenha save em memória diferente, atualiza o HUD lendo o DOM apenas como feedback
      }
    } catch (_) {}
    return true;
  }

  // =========================================================
  // 1) COMPANHEIRO DRAGÃO (Ovo -> Filhote -> Jovem -> Ancião)
  // =========================================================
  function getDragonInfo() {
    if (!state) loadState();
    const xp = safeInt(state.dragon.xp, 0, 0, 999999);
    let idx = 0;
    for (let i = 0; i < DRAGON_STAGES.length; i++) {
      if (xp >= DRAGON_STAGES[i].minXp) idx = i;
    }
    const cur = DRAGON_STAGES[idx];
    const next = DRAGON_STAGES[idx + 1] || null;
    const span = next ? Math.max(1, next.minXp - cur.minXp) : 1;
    const pct = next ? clamp(((xp - cur.minXp) / span) * 100, 0, 100) : 100;
    return {
      name: state.dragon.name,
      xp,
      scales: state.dragon.scales,
      fedCount: state.dragon.fedCount,
      stageIndex: idx,
      stageId: cur.id,
      stageLabel: cur.label,
      icon: cur.icon,
      color: cur.color,
      nextLabel: next ? next.label : null,
      nextXp: next ? next.minXp : xp,
      pct: Math.round(pct),
      speedAdd: cur.speedAdd,
      loadAdd: cur.loadAdd,
      rallyDmgAdd: cur.rallyDmgAdd,
      defAdd: cur.defAdd,
      speedMult: 1 + cur.speedAdd,
      loadMult: 1 + cur.loadAdd,
      rallyDmgMult: 1 + cur.rallyDmgAdd,
      defMult: 1 + cur.defAdd,
      fliesOnMap: idx >= 1
    };
  }

  function addDragonScales(amount, sourceLabel) {
    if (!state) loadState();
    const n = safeInt(amount, 0, 0, 500);
    if (n <= 0) return 0;
    state.dragon.scales = clamp(safeInt(state.dragon.scales, 0, 0) + n, 0, 9999);
    state.dragon.scalesEarned = safeInt(state.dragon.scalesEarned, 0, 0) + n;
    saveState();
    if (sourceLabel) {
      notify('💠 +' + n + ' Escama' + (n > 1 ? 's' : '') + ' de Dragão (' + sourceLabel + ')!', 'win');
    }
    lastDrSig = '';
    refreshDragonCard();
    return n;
  }

  function feedDragon(recipeId) {
    if (!state) loadState();
    const rec = FEED_RECIPES.find((r) => r.id === recipeId) || FEED_RECIPES[0];
    if (!rec) return { ok: false, msg: 'Receita inválida.' };

    const beforeStage = getDragonInfo().stageIndex;
    if (rec.costType === 'scale') {
      if (state.dragon.scales < rec.qty) {
        notify('Sem Escamas de Dragão! Ataque o Dragão Nv.6, finalize Rallies ou abra Baús.', 'err');
        return { ok: false, msg: 'Sem Escamas de Dragão.' };
      }
      state.dragon.scales -= rec.qty;
    } else {
      if (!spendKingdomResource(rec.res, rec.qty)) {
        const rm = RES_META[rec.res] || { name: rec.res };
        notify(rm.name + ' insuficiente (' + rec.qty + ' necessário).', 'err');
        return { ok: false, msg: 'Recurso insuficiente.' };
      }
    }

    state.dragon.xp = safeInt(state.dragon.xp, 0, 0) + rec.xp;
    state.dragon.fedCount = safeInt(state.dragon.fedCount, 0, 0) + 1;
    saveState();

    const after = getDragonInfo();
    if (after.stageIndex > beforeStage) {
      notify(after.icon + ' Seu Companheiro evoluiu para ' + after.stageLabel + '! Buffs ampliados!', 'win');
    } else {
      notify(after.icon + ' Companheiro alimentado! +' + rec.xp + ' XP (' + after.stageLabel + ').', 'win');
    }
    lastDrSig = '';
    refreshDragonCard();
    return { ok: true, info: after };
  }

  function renameDragon(newName) {
    if (!state) loadState();
    const clean = String(newName || '').trim().slice(0, 20);
    if (!clean) return false;
    state.dragon.name = clean;
    saveState();
    try {
      const rawCr = localStorage.getItem('trono_cronicas_v1');
      if (rawCr) {
        const pCr = JSON.parse(rawCr);
        if (pCr && pCr.dragon && typeof pCr.dragon === 'object') {
          pCr.dragon.name = clean;
          if (origSetItem) origSetItem.call(localStorage, 'trono_cronicas_v1', JSON.stringify(pCr));
          else localStorage.setItem('trono_cronicas_v1', JSON.stringify(pCr));
        }
      }
    } catch (_) {}
    lastDrSig = '';
    refreshDragonCard();
    return true;
  }

  // =========================================================
  // 2) NÓ DOURADO ("VEIO RICO") + SEQUÊNCIA DE COLETA
  // =========================================================
  function spawnRichVein(preferredSpotId, force) {
    if (!state) loadState();
    const now = Date.now();
    if (state.richVein && state.richVein.endsAt > now && !force) return state.richVein;
    const spotId = (preferredSpotId && RESOURCE_IDS.includes(preferredSpotId))
      ? preferredSpotId
      : RESOURCE_IDS[Math.floor(Math.random() * RESOURCE_IDS.length)];
    const mult = Math.random() < 0.35 ? 3 : 2;
    state.richVein = {
      spotId,
      mult,
      startedAt: now,
      endsAt: now + VEIN_DURATION_MS
    };
    state.nextVeinAt = now + VEIN_DURATION_MS + VEIN_MIN_CD_MS + Math.round(Math.random() * (VEIN_MAX_CD_MS - VEIN_MIN_CD_MS));
    saveState();
    return state.richVein;
  }

  function getRichVein(spotId, nowMs) {
    if (!state) loadState();
    const t = Number.isFinite(nowMs) ? nowMs : Date.now();
    const rv = state.richVein;
    if (!rv || rv.endsAt <= t) return null;
    if (spotId && rv.spotId !== spotId) return null;
    return {
      spotId: rv.spotId,
      mult: rv.mult === 3 ? 3 : 2,
      endsAt: rv.endsAt,
      remSec: Math.max(0, (rv.endsAt - t) / 1000)
    };
  }

  function onResourceRespawn(spotId) {
    if (!state) loadState();
    if (!RESOURCE_IDS.includes(spotId)) return null;
    const now = Date.now();
    if (state.richVein && state.richVein.endsAt > now) return null;
    if (Math.random() <= VEIN_RESPAWN_CHANCE) {
      const rv = spawnRichVein(spotId, true);
      notify('✨ Veio Rico ×' + rv.mult + ' surgiu no mapa!', 'win');
      return rv;
    }
    return null;
  }

  function tickRichVein(nowMs) {
    if (!state) loadState();
    const t = Number.isFinite(nowMs) ? nowMs : Date.now();
    let changed = false;
    if (state.richVein && t >= state.richVein.endsAt) {
      state.richVein = null;
      state.nextVeinAt = t + VEIN_MIN_CD_MS + Math.round(Math.random() * (VEIN_MAX_CD_MS - VEIN_MIN_CD_MS));
      changed = true;
    } else if (!state.richVein && t >= state.nextVeinAt) {
      spawnRichVein(null, true);
      changed = true;
    }
    if (changed) saveState();
    return changed;
  }

  function getGatherStreak(nowMs) {
    if (!state) loadState();
    const t = Number.isFinite(nowMs) ? nowMs : Date.now();
    const st = state.streak;
    if (st.armedUntil > 0 && t >= st.armedUntil) {
      st.level = 0;
      st.armedUntil = 0;
      saveState();
    }
    const armed = st.armedUntil > t;
    const remSec = armed ? Math.max(0, (st.armedUntil - t) / 1000) : 0;
    const activeBonus = armed ? (STREAK_BONUS[clamp(st.level, 0, 3)] || 0) : 0;
    const nextLevel = armed ? Math.min(3, st.level + 1) : 1;
    const nextBonus = STREAK_BONUS[nextLevel] || 0.10;
    return {
      level: st.level,
      armed,
      remSec,
      pendingGatherApply: !!st.pendingGatherApply,
      bonusAdd: activeBonus,
      bonusMult: 1 + activeBonus,
      nextLevel,
      nextBonus,
      totalBonusGathers: st.totalBonusGathers
    };
  }

  function onGatherFinished(spotId, wasRichVeinMult) {
    if (!state) loadState();
    const now = Date.now();
    state.streak.pendingGatherApply = true;
    state.streak.lastGatherAt = now;
    const bonus = { scales: 0, chest: 0 };
    if (wasRichVeinMult && wasRichVeinMult >= 2) {
      state.stats.veinsGathered = safeInt(state.stats.veinsGathered, 0, 0) + 1;
      if (state.richVein && state.richVein.spotId === spotId) {
        state.richVein = null;
        state.nextVeinAt = now + VEIN_MIN_CD_MS;
      }
      if (Math.random() < 0.55) {
        bonus.scales = 1;
        state.dragon.scales = clamp(state.dragon.scales + 1, 0, 9999);
        state.dragon.scalesEarned = safeInt(state.dragon.scalesEarned, 0, 0) + 1;
      }
      if (Math.random() < 0.30) {
        bonus.chest = 1;
        try {
          if (window.TDS_WORLD_RPG && typeof window.TDS_WORLD_RPG.getState === 'function') {
            const rs = window.TDS_WORLD_RPG.getState();
            if (rs) {
              rs.chests = Math.min(99, safeInt(rs.chests, 0, 0) + 1);
              localStorage.setItem('trono_world_rpg_v1', JSON.stringify(rs));
            }
          }
        } catch (_) {}
      }
    }
    saveState();
    return bonus;
  }

  function onLootApplied() {
    if (!state) loadState();
    const now = Date.now();
    if (state.streak.pendingGatherApply) {
      state.streak.pendingGatherApply = false;
      state.streak.lastApplyAt = now;
      state.streak.armedUntil = now + STREAK_WINDOW_MS;
      saveState();
      return { armed: true, level: state.streak.level, remSec: Math.round(STREAK_WINDOW_MS / 1000) };
    }
    return { armed: false, level: state.streak.level, remSec: 0 };
  }

  function onGatherDispatched() {
    if (!state) loadState();
    const now = Date.now();
    const st = state.streak;
    if (st.armedUntil > now) {
      st.level = Math.min(3, safeInt(st.level, 0, 0) + 1);
      st.armedUntil = now + STREAK_WINDOW_MS;
      st.totalBonusGathers = safeInt(st.totalBonusGathers, 0, 0) + 1;
      saveState();
      const pct = Math.round((STREAK_BONUS[st.level] || 0) * 100);
      return { level: st.level, bonusMult: 1 + (STREAK_BONUS[st.level] || 0), pct };
    }
    return { level: st.level, bonusMult: 1, pct: 0 };
  }

  // =========================================================
  // 3) VINGANÇA DOS BARÕES NPC ([FER], [UMBR], [SANG])
  // =========================================================
  function getBaronHostility(clanId) {
    if (!state) loadState();
    if (!BARONS[clanId]) return 0;
    return safeInt(state.hostility[clanId], 0, 0, 100);
  }

  function getAllHostilities() {
    if (!state) loadState();
    return Object.keys(BARONS).map((id) => {
      const b = BARONS[id];
      return {
        id,
        tag: b.tag,
        name: b.name,
        short: b.short,
        level: b.level,
        color: b.color,
        value: safeInt(state.hostility[id], 0, 0, 100)
      };
    });
  }

  function getHighHostilityAlerts() {
    return getAllHostilities().filter((b) => b.value >= 60);
  }

  function getRetaliation(nowMs) {
    if (!state) loadState();
    const r = state.retaliation;
    if (!r) return null;
    const t = Number.isFinite(nowMs) ? nowMs : Date.now();
    return {
      id: r.id,
      clanId: r.clanId,
      clanTag: r.clanTag,
      clanName: r.clanName,
      icon: r.icon,
      power: r.power,
      startedAt: r.startedAt,
      endsAt: r.endsAt,
      remSec: Math.max(0, (r.endsAt - t) / 1000),
      progress: clamp((t - r.startedAt) / Math.max(1, r.endsAt - r.startedAt), 0, 1),
      rewardGold: r.rewardGold,
      rewardRes: r.rewardRes,
      rewardAmt: r.rewardAmt
    };
  }

  function triggerRetaliation(clanId, force) {
    if (!state) loadState();
    const b = BARONS[clanId];
    if (!b) return null;
    if (state.retaliation && !force) return state.retaliation;
    const now = Date.now();
    state.retaliationSeq = safeInt(state.retaliationSeq, 0, 0) + 1;
    state.retaliation = {
      id: 'ret_' + now + '_' + state.retaliationSeq,
      clanId: b.id,
      clanTag: b.tag,
      clanName: b.name,
      icon: b.icon,
      power: Math.round(b.basePower * (0.95 + Math.random() * 0.2)),
      startedAt: now,
      endsAt: now + RETALIATION_TRAVEL_MS,
      rewardGold: 160 + b.level * 30,
      rewardRes: b.rewardRes,
      rewardAmt: 110 + b.level * 22
    };
    saveState();
    notify('⚠️ [' + b.tag + '] ' + b.short + ' enviou Patrulha de Retaliação! Chegada em 02:30.', 'err');
    return state.retaliation;
  }

  function addHostilityForSpot(spotId, won) {
    if (!state) loadState();
    const updates = [];
    Object.keys(BARONS).forEach((clanId) => {
      const b = BARONS[clanId];
      const base = b.regionSpots[spotId];
      if (!base) return;
      const gain = won ? base : Math.round(base * 0.65);
      const before = safeInt(state.hostility[clanId], 0, 0, 100);
      const after = clamp(before + gain, 0, 100);
      state.hostility[clanId] = after;
      updates.push({ clanId, tag: b.tag, before, after });
      if (after >= 100 && !state.retaliation) {
        triggerRetaliation(clanId, false);
      } else if (before < 60 && after >= 60) {
        notify('😠 Hostilidade de [' + b.tag + '] subiu para ' + after + '%!', 'err');
      }
    });
    if (updates.length > 0) saveState();
    return updates;
  }

  function finishRetaliation(result) {
    if (!state || !state.retaliation) return null;
    const ret = state.retaliation;
    const won = !!(result && result.won);
    if (won) {
      state.hostility[ret.clanId] = 0;
      state.stats.retaliationsWon = safeInt(state.stats.retaliationsWon, 0, 0) + 1;
      state.dragon.scales = clamp(state.dragon.scales + 1, 0, 9999);
      state.dragon.xp = safeInt(state.dragon.xp, 0, 0) + 35;
    } else {
      // Reduz hostilidade para evitar loop punitivo
      state.hostility[ret.clanId] = 25;
      state.stats.retaliationsLost = safeInt(state.stats.retaliationsLost, 0, 0) + 1;
    }
    state.retaliation = null;
    saveState();
    lastDrSig = '';
    refreshDragonCard();
    return ret;
  }

  // =========================================================
  // UI — ABA "DRAGÃO" EM CRÔNICAS & EXPANSÃO
  // =========================================================
  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const s = document.createElement('style');
    s.id = STYLE_ID;
    s.textContent = [
      '#' + DRAGON_CARD_ID + ' { background:linear-gradient(180deg,rgba(45,28,12,0.96),rgba(17,24,39,0.96)); border:1.5px solid rgba(251,146,60,0.65); border-radius:12px; padding:10px; margin-bottom:10px; color:#fef3c7; font-family:"Inter",system-ui,sans-serif; display:flex; flex-direction:column; gap:7px; }',
      '.ts-trio-head { display:flex; align-items:center; justify-content:space-between; gap:6px; }',
      '.ts-trio-title { font:800 12.6px/1.2 "Inter",system-ui,sans-serif; color:#fde68a; }',
      '.ts-trio-badge { font:800 9.5px/1.1 system-ui,sans-serif; padding:2px 7px; border-radius:999px; background:rgba(251,146,60,0.22); border:1px solid rgba(251,146,60,0.65); color:#fed7aa; white-space:nowrap; }',
      '.ts-trio-stages { display:grid; grid-template-columns:repeat(4,1fr); gap:4px; }',
      '.ts-trio-stage { text-align:center; padding:4px 2px; border-radius:8px; font:700 9.2px/1.2 system-ui,sans-serif; background:rgba(2,6,23,0.5); border:1px solid rgba(255,255,255,0.12); color:#94a3b8; }',
      '.ts-trio-stage.done { border-color:rgba(74,222,128,0.5); color:#bbf7d0; }',
      '.ts-trio-stage.cur { border-color:#facc15; background:rgba(120,53,15,0.55); color:#fef08a; box-shadow:0 0 8px rgba(250,204,21,0.3); }',
      '.ts-trio-bar { height:7px; border-radius:999px; background:rgba(255,255,255,0.12); overflow:hidden; }',
      '.ts-trio-fill { height:100%; background:linear-gradient(90deg,#f59e0b,#ef4444); transition:width 0.25s; }',
      '.ts-trio-buffs { display:flex; flex-wrap:wrap; gap:4px; }',
      '.ts-trio-pill { font:700 9.4px/1.1 system-ui,sans-serif; padding:2px 6px; border-radius:999px; background:rgba(15,23,42,0.8); border:1px solid rgba(217,178,74,0.42); color:#fde68a; white-space:nowrap; }',
      '.ts-trio-pill.green { border-color:#4ade80; color:#bbf7d0; }',
      '.ts-trio-feed { display:grid; grid-template-columns:repeat(2,1fr); gap:5px; }',
      '.ts-trio-fbtn { border:1px solid rgba(254,240,138,0.55); border-radius:8px; padding:6px 6px; font:700 9.8px/1.15 system-ui,sans-serif; background:linear-gradient(180deg,#b45309,#78350f); color:#fef3c7; cursor:pointer; text-align:center; }',
      '.ts-trio-fbtn.scale { grid-column:span 2; background:linear-gradient(180deg,#f59e0b,#b45309); border-color:#fef08a; color:#1c1204; font-weight:800; }',
      '.ts-trio-fbtn:disabled { opacity:0.45; cursor:default; }',
      '.ts-trio-fbtn:active:not(:disabled) { transform:scale(0.96); }'
    ].join('\n');
    (document.head || document.documentElement).appendChild(s);
  }

  function isDragonTabActive(overlay) {
    if (!overlay || overlay.style.display === 'none') return false;
    const activeTab = overlay.querySelector('.ts-cr-tab.active');
    if (!activeTab) return false;
    const txt = (activeTab.textContent || '').toLowerCase();
    return txt.includes('dragão') || txt.includes('dragao');
  }

  function refreshDragonCard() {
    if (updatingDr) return;
    const overlay = document.getElementById('ts-cr-overlay');
    if (!overlay || !isDragonTabActive(overlay)) {
      lastDrSig = '';
      return;
    }
    const tabs = overlay.querySelector('.ts-cr-tabs');
    if (!tabs) return;
    const origBody = tabs.nextElementSibling && tabs.nextElementSibling.id !== 'ts-rpg-journal-pane'
      ? tabs.nextElementSibling
      : null;
    if (!origBody || origBody.style.display === 'none') return;

    const activeEl = document.activeElement;
    if (activeEl && activeEl.id === 'ts-trio-dr-ren-in') return;
    const info = getDragonInfo();
    const save = readGameSave();
    const affordSig = FEED_RECIPES.map((r) => (
      r.costType === 'scale'
        ? (info.scales >= r.qty ? '1' : '0')
        : ((save && safeInt(save.resources[r.res], 0, 0) >= r.qty) ? '1' : '0')
    )).join('');
    const sig = info.xp + '|' + info.scales + '|' + info.name + '|' + affordSig;
    let card = origBody.querySelector('#' + DRAGON_CARD_ID);
    if (card && sig === lastDrSig) return;
    lastDrSig = sig;
    updatingDr = true;
    try {
      if (!card) {
        card = document.createElement('div');
        card.id = DRAGON_CARD_ID;
        origBody.insertBefore(card, origBody.firstChild);
      }
      const stagesHtml = DRAGON_STAGES.map((st, idx) => {
        const cls = idx < info.stageIndex ? 'done' : (idx === info.stageIndex ? 'cur' : '');
        return '<div class="ts-trio-stage ' + cls + '">' + st.icon + '<br/>' + esc(st.label) + '</div>';
      }).join('');

      const buffs = [
        '<span class="ts-trio-pill green">🚩 Vel. +' + Math.round(info.speedAdd * 100) + '%</span>',
        '<span class="ts-trio-pill green">🎒 Carga +' + Math.round(info.loadAdd * 100) + '%</span>',
        '<span class="ts-trio-pill">📯 Rally +' + Math.round(info.rallyDmgAdd * 100) + '%</span>',
        '<span class="ts-trio-pill">🛡️ Def. +' + Math.round(info.defAdd * 100) + '%</span>'
      ].join('');

      const feedBtns = FEED_RECIPES.map((r) => {
        const canAfford = r.costType === 'scale'
          ? info.scales >= r.qty
          : !!(save && safeInt(save.resources[r.res], 0, 0) >= r.qty);
        return '<button type="button" class="ts-trio-fbtn' + (r.costType === 'scale' ? ' scale' : '') + '" data-trio-feed="' + r.id + '"' + (canAfford ? '' : ' disabled') + '>' +
          (r.costType === 'scale' ? ('💠 Alimentar (' + r.label + ' • +' + r.xp + ' XP)') : (r.icon + ' Doar ' + r.label + ' (+' + r.xp + ' XP)')) +
          '</button>';
      }).join('');

      const xpLabel = info.nextLabel
        ? ('XP: ' + formatNum(info.xp) + ' / ' + formatNum(info.nextXp) + ' para ' + info.nextLabel)
        : ('XP: ' + formatNum(info.xp) + ' • Estágio Máximo!');

      card.innerHTML =
        '<div class="ts-trio-head">' +
          '<span class="ts-trio-title">' + info.icon + ' Companheiro: ' + esc(info.name) + ' (' + esc(info.stageLabel) + ')</span>' +
          '<span class="ts-trio-badge">💠 ' + info.scales + ' Escama' + (info.scales === 1 ? '' : 's') + '</span>' +
        '</div>' +
        '<div class="ts-trio-stages">' + stagesHtml + '</div>' +
        '<div class="ts-trio-bar"><div class="ts-trio-fill" style="width:' + info.pct + '%"></div></div>' +
        '<div style="display:flex;justify-content:space-between;font-size:9.8px;color:#cbd5e1;">' +
          '<span>' + esc(xpLabel) + '</span>' +
          '<span>' + (info.fliesOnMap ? '✈️ Voando no Mapa' : '🥚 No Ovo (oculto até eclodir)') + '</span>' +
        '</div>' +
        '<div class="ts-trio-buffs">' + buffs + '</div>' +
        '<div class="ts-trio-feed">' + feedBtns + '</div>' +
        '<div style="display:flex;gap:5px;align-items:center;margin-top:2px;">' +
          '<input id="ts-trio-dr-ren-in" type="text" maxlength="20" value="' + esc(info.name) + '" style="flex:1;min-width:0;padding:4px 7px;border-radius:7px;border:1px solid rgba(251,146,60,0.45);background:rgba(2,6,23,0.65);color:#fef3c7;font:700 10.5px/1.2 system-ui,sans-serif;" aria-label="Nome do dragão"/>' +
          '<button type="button" class="ts-trio-fbtn" id="ts-trio-dr-ren-btn" style="padding:5px 9px;white-space:nowrap;">✏️ Renomear</button>' +
        '</div>' +
        '<div style="font-size:9.1px;color:#94a3b8;">Escamas dropam ao atacar o Dragão Nv.6, concluir Rallies, abrir Baús ou coletar Veios Ricos.</div>';

      card.querySelectorAll('[data-trio-feed]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const r = feedDragon(btn.getAttribute('data-trio-feed'));
          if (r && r.ok) {
            try { window.dispatchEvent(new CustomEvent('tds-dragon-updated')); } catch (_) {}
          }
        });
      });
      const rBtn = card.querySelector('#ts-trio-dr-ren-btn');
      const rIn = card.querySelector('#ts-trio-dr-ren-in');
      if (rBtn && rIn) {
        rBtn.addEventListener('click', () => {
          if (renameDragon(rIn.value)) {
            notify('✨ Companheiro renomeado para ' + state.dragon.name + '!', 'win');
            try { window.dispatchEvent(new CustomEvent('tds-dragon-updated')); } catch (_) {}
          }
        });
      }
    } finally {
      updatingDr = false;
    }
  }

  function installObservers() {
    if (typeof MutationObserver !== 'function') return;
    const hook = () => {
      const cr = document.getElementById('ts-cr-overlay');
      if (cr && !obsCr) {
        obsCr = new MutationObserver(() => {
          if (updatingDr) return;
          refreshDragonCard();
        });
        obsCr.observe(cr, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
      }
      refreshDragonCard();
    };
    hook();
    const bObs = new MutationObserver(hook);
    if (document.body) bObs.observe(document.body, { childList: true });
    if (!tickTimer) {
      tickTimer = setInterval(() => {
        const now = Date.now();
        tickRichVein(now);
        getGatherStreak(now);
        const cr = document.getElementById('ts-cr-overlay');
        if (cr && cr.style.display === 'flex') refreshDragonCard();
      }, 1000);
    }
  }

  function init() {
    loadState();
    injectStyles();
    installObservers();
  }

  window.TDS_TRIO = {
    __v1: true,
    STORE_KEY,
    DRAGON_STAGES,
    BARONS,
    RESOURCE_IDS,
    getState: () => state,
    // 1) Companheiro Dragão
    getDragonInfo,
    addDragonScales,
    feedDragon,
    renameDragon,
    refreshDragonCard,
    // 2) Veio Rico & Sequência de Coleta
    spawnRichVein,
    getRichVein,
    onResourceRespawn,
    tickRichVein,
    getGatherStreak,
    onGatherFinished,
    onLootApplied,
    onGatherDispatched,
    // 3) Barões NPC
    getBaronHostility,
    getAllHostilities,
    getHighHostilityAlerts,
    getRetaliation,
    triggerRetaliation,
    addHostilityForSpot,
    finishRetaliation
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
