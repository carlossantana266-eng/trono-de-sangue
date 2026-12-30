/* Trono de Sangue — Missões Diárias Rápidas v1 (daily-missions.js)
 * Módulo 100% isolado (chave própria localStorage: trono_missoes_diarias_v1).
 * Não apaga nem sobrescreve trono_aceleradores_v1, trono_de_sangue_v2 ou outras chaves.
 *
 * 3 Missões Diárias com reset automático por data local (YYYY-MM-DD):
 * 1) Colete recursos 3 vezes       -> +25 Energia (ou +50 Ouro se Energia cheia)
 * 2) Use 1 acelerador              -> 1× Acelerador Geral 5m (gen_5m)
 * 3) Derrote 1 fera ou acampamento -> 1× Acelerador Treino 5m (trn_5m)
 * + Bônus 3/3 no mesmo dia         -> +150 Ouro e +30 Energia
 */
(function () {
  'use strict';

  if (window.TDS_DAILY_MISSIONS && window.TDS_DAILY_MISSIONS.__v1) return;

  const STORE_KEY = 'trono_missoes_diarias_v1';
  const STYLE_ID = 'ts-dm-styles';
  const CARD_ID = 'ts-dm-ev-card';
  const TOAST_ID = 'ts-dm-toast';

  const MISSIONS = [
    {
      id: 'gather_3',
      event: 'gather',
      icon: '🌾',
      title: 'Colete recursos 3 vezes',
      target: 3,
      rewardText: '⚡ +25 Energia',
      reward: { energy: 25, fullEnergyGold: 50 }
    },
    {
      id: 'use_speedup_1',
      event: 'use_speedup',
      icon: '⚡',
      title: 'Use 1 acelerador',
      target: 1,
      rewardText: '1× Geral 5m',
      reward: { itemId: 'gen_5m', qty: 1 }
    },
    {
      id: 'defeat_1',
      event: 'defeat_enemy',
      icon: '⚔️',
      title: 'Derrote 1 fera ou acampamento',
      target: 1,
      rewardText: '1× Treino 5m',
      reward: { itemId: 'trn_5m', qty: 1 }
    }
  ];

  const DAILY_BONUS = {
    gold: 150,
    energy: 30,
    fullEnergyGold: 40,
    tokens: 1,
    label: '🪙 +150 Ouro • ⚡ +30 Energia • 🎟️ +1 Ficha'
  };

  let state = null;
  let toastTimer = null;
  let obsEvents = null;
  let tickTimer = null;
  let updatingEv = false;
  let lastEvSig = '';

  function getLocalDateKey(d) {
    const dt = d || new Date();
    return dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
  }

  function getSecondsUntilLocalMidnight() {
    const now = new Date();
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
    return Math.max(0, Math.floor((next.getTime() - now.getTime()) / 1000));
  }

  function formatHM(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    return String(h).padStart(2, '0') + 'h' + String(m).padStart(2, '0');
  }

  function safeInt(v, fb, mn, mx) {
    const n = Math.floor(Number(v));
    if (!Number.isFinite(n)) return fb;
    let out = n;
    if (mn !== undefined) out = Math.max(mn, out);
    if (mx !== undefined) out = Math.min(mx, out);
    return out;
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function makeFreshState(dateKey) {
    return {
      version: 1,
      date: dateKey || getLocalDateKey(),
      progress: { gather: 0, use_speedup: 0, defeat_enemy: 0 },
      claimed: { gather_3: false, use_speedup_1: false, defeat_1: false },
      bonusClaimed: false
    };
  }

  function saveState() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function ensureCurrentDay() {
    const today = getLocalDateKey();
    if (!state) {
      loadState();
      return state;
    }
    if (state.date !== today) {
      state = makeFreshState(today);
      saveState();
      updateEventsBadge();
      lastEvSig = '';
    }
    return state;
  }

  function loadState() {
    const today = getLocalDateKey();
    const fresh = makeFreshState(today);
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && typeof p === 'object' && p.date === today) {
          fresh.progress.gather = safeInt(p.progress && p.progress.gather, 0, 0, 999);
          fresh.progress.use_speedup = safeInt(p.progress && p.progress.use_speedup, 0, 0, 999);
          fresh.progress.defeat_enemy = safeInt(p.progress && p.progress.defeat_enemy, 0, 0, 999);
          fresh.claimed.gather_3 = !!(p.claimed && p.claimed.gather_3);
          fresh.claimed.use_speedup_1 = !!(p.claimed && p.claimed.use_speedup_1);
          fresh.claimed.defeat_1 = !!(p.claimed && p.claimed.defeat_1);
          fresh.bonusClaimed = !!p.bonusClaimed;
        }
      }
    } catch (_) {}
    state = fresh;
    saveState();
    return state;
  }

  function showToast(msg, tone) {
    let el = document.getElementById(TOAST_ID);
    if (!el) {
      el = document.createElement('div');
      el.id = TOAST_ID;
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    try {
      const lo = document.getElementById('ts-lo-overlay');
      const modalOpen = !!(lo && lo.style.display === 'flex');
      if (modalOpen) {
        el.style.top = '';
      } else {
        const topHud = document.getElementById('ts-hud-top-bar') || document.querySelector('.hud-top');
        if (topHud && typeof topHud.getBoundingClientRect === 'function') {
          const r = topHud.getBoundingClientRect();
          if (r && r.bottom > 20) el.style.top = Math.round(r.bottom + 6) + 'px';
        }
      }
    } catch (_) {}
    el.textContent = String(msg || '');
    el.className = 'show' + (tone === 'err' ? ' err' : (tone === 'win' ? ' win' : ''));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { if (el) el.className = ''; }, 3000);
  }

  function getMissionStatus(m) {
    ensureCurrentDay();
    const cur = Math.min(m.target, safeInt(state.progress[m.event], 0, 0));
    const done = cur >= m.target;
    const claimed = !!state.claimed[m.id];
    return {
      id: m.id,
      icon: m.icon,
      title: m.title,
      event: m.event,
      cur,
      target: m.target,
      pct: Math.round((cur / Math.max(1, m.target)) * 100),
      done,
      claimed,
      claimable: done && !claimed,
      rewardText: m.rewardText
    };
  }

  function getClaimedCount() {
    ensureCurrentDay();
    return MISSIONS.filter((m) => !!state.claimed[m.id]).length;
  }

  function getDoneCount() {
    ensureCurrentDay();
    return MISSIONS.filter((m) => safeInt(state.progress[m.event], 0, 0) >= m.target).length;
  }

  function isBonusClaimable() {
    ensureCurrentDay();
    return getClaimedCount() >= MISSIONS.length && !state.bonusClaimed;
  }

  function getClaimableCount() {
    ensureCurrentDay();
    let n = 0;
    MISSIONS.forEach((m) => {
      if (safeInt(state.progress[m.event], 0, 0) >= m.target && !state.claimed[m.id]) n++;
    });
    if (isBonusClaimable()) n++;
    return n;
  }

  function grantGold(amt) {
    const n = safeInt(amt, 0, 0);
    if (n <= 0) return false;
    try {
      if (window.TDS_GAME && typeof window.TDS_GAME.addGold === 'function') {
        return !!window.TDS_GAME.addGold(n);
      }
    } catch (_) {}
    try {
      const raw = localStorage.getItem('trono_de_sangue_v2');
      if (raw) {
        const p = JSON.parse(raw);
        if (p && p.resources) {
          p.resources.gold = safeInt(p.resources.gold, 0, 0) + n;
          localStorage.setItem('trono_de_sangue_v2', JSON.stringify(p));
          if (window.TDS_SPEEDUPS && typeof window.TDS_SPEEDUPS.syncShopGold === 'function') window.TDS_SPEEDUPS.syncShopGold();
          return true;
        }
      }
    } catch (_) {}
    return false;
  }

  function grantEnergy(amt, overflowGold) {
    const n = safeInt(amt, 0, 0);
    if (n <= 0) return { added: 0, goldFallback: 0 };
    try {
      if (window.TDS_WORLD_EXP && typeof window.TDS_WORLD_EXP.addEnergy === 'function') {
        const r = window.TDS_WORLD_EXP.addEnergy(n);
        if (r && r.added <= 0 && overflowGold > 0) {
          grantGold(overflowGold);
          return { added: 0, goldFallback: overflowGold };
        }
        return { added: r ? r.added : n, goldFallback: 0 };
      }
    } catch (_) {}
    try {
      const raw = localStorage.getItem('trono_mundo_exp_v2');
      if (raw) {
        const p = JSON.parse(raw);
        if (p && typeof p === 'object') {
          const cur = safeInt(p.energy, 100, 0, 100);
          const next = Math.min(100, cur + n);
          const added = Math.max(0, next - cur);
          if (added <= 0 && overflowGold > 0) {
            grantGold(overflowGold);
            return { added: 0, goldFallback: overflowGold };
          }
          p.energy = next;
          localStorage.setItem('trono_mundo_exp_v2', JSON.stringify(p));
          return { added, goldFallback: 0 };
        }
      }
    } catch (_) {}
    if (overflowGold > 0) {
      grantGold(overflowGold);
      return { added: 0, goldFallback: overflowGold };
    }
    return { added: 0, goldFallback: 0 };
  }

  function grantSpeedupItem(itemId, qty) {
    const n = safeInt(qty, 1, 1, 99);
    try {
      if (window.TDS_SPEEDUPS && typeof window.TDS_SPEEDUPS.addItem === 'function') {
        const ok = !!window.TDS_SPEEDUPS.addItem(itemId, n, 'daily');
        if (typeof window.TDS_SPEEDUPS.refreshShopPanel === 'function') window.TDS_SPEEDUPS.refreshShopPanel();
        if (typeof window.TDS_SPEEDUPS.syncShopGold === 'function') window.TDS_SPEEDUPS.syncShopGold();
        return ok;
      }
    } catch (_) {}
    // Fallback direto seguro em trono_aceleradores_v1 (sem apagar nada)
    try {
      const key = 'trono_aceleradores_v1';
      const raw = localStorage.getItem(key);
      const p = raw ? JSON.parse(raw) : { version: 1, welcomeGranted: false, inv: {}, stats: { used: 0, bought: 0, dropped: 0 }, history: [] };
      if (!p.inv || typeof p.inv !== 'object') p.inv = {};
      p.inv[itemId] = safeInt(p.inv[itemId], 0, 0, 999999) + n;
      localStorage.setItem(key, JSON.stringify(p));
      return true;
    } catch (_) {
      return false;
    }
  }

  function recordEvent(eventName, amount) {
    ensureCurrentDay();
    const inc = safeInt(amount, 1, 1, 99);
    if (!Object.prototype.hasOwnProperty.call(state.progress, eventName)) return false;

    const m = MISSIONS.find((x) => x.event === eventName);
    const before = safeInt(state.progress[eventName], 0, 0);
    const cap = m ? m.target : 99;
    const after = Math.min(cap, before + inc);
    if (after === before) return false;

    state.progress[eventName] = after;
    saveState();
    updateEventsBadge();
    refreshEventsCard();

    if (m && before < m.target && after >= m.target && !state.claimed[m.id]) {
      showToast('📋 Missão pronta: "' + m.title + '"! Resgate em Eventos.', 'win');
    }
    return true;
  }

  function claimMission(missionId) {
    ensureCurrentDay();
    const m = MISSIONS.find((x) => x.id === missionId);
    if (!m) return { ok: false, msg: 'Missão inválida.' };
    if (state.claimed[m.id]) return { ok: false, msg: 'Missão já resgatada hoje.' };
    if (safeInt(state.progress[m.event], 0, 0) < m.target) {
      return { ok: false, msg: 'Complete o objetivo antes de resgatar.' };
    }

    state.claimed[m.id] = true;
    saveState();

    let msg = '';
    if (m.reward.itemId) {
      grantSpeedupItem(m.reward.itemId, m.reward.qty || 1);
      msg = '🎁 Resgatou ' + m.rewardText + '! Adicionado à mochila.';
    } else if (m.reward.energy) {
      const r = grantEnergy(m.reward.energy, m.reward.fullEnergyGold || 0);
      if (r.goldFallback > 0) msg = '⚡ Energia cheia! Recebeu 🪙 +' + r.goldFallback + ' Ouro.';
      else msg = '⚡ Resgatou +' + r.added + ' Energia!';
    }

    if (isBonusClaimable()) {
      msg += ' • 🏆 Bônus 3/3 liberado!';
    }
    showToast(msg, 'win');
    updateEventsBadge();
    refreshEventsCard();
    return { ok: true, msg };
  }

  function claimDailyBonus() {
    ensureCurrentDay();
    if (state.bonusClaimed) return { ok: false, msg: 'Bônus diário já resgatado hoje.' };
    if (getClaimedCount() < MISSIONS.length) {
      return { ok: false, msg: 'Resgate as 3 missões diárias primeiro.' };
    }
    state.bonusClaimed = true;
    saveState();

    grantGold(DAILY_BONUS.gold);
    const eRes = grantEnergy(DAILY_BONUS.energy, DAILY_BONUS.fullEnergyGold);
    let tokAdded = 0;
    try {
      if (DAILY_BONUS.tokens > 0 && window.TDS_HEROES && typeof window.TDS_HEROES.addTokens === 'function') {
        tokAdded = window.TDS_HEROES.addTokens(DAILY_BONUS.tokens);
      }
    } catch (_) {}
    const eTxt = eRes.goldFallback > 0
      ? ('+' + eRes.goldFallback + ' Ouro (Energia cheia)')
      : ('+' + eRes.added + ' Energia');
    const msg = '🏆 Bônus Diário 3/3! 🪙 +' + DAILY_BONUS.gold + ' Ouro, ' + eTxt + (tokAdded > 0 ? (' e 🎟️ +' + tokAdded + ' Ficha') : '') + '!';
    showToast(msg, 'win');
    updateEventsBadge();
    refreshEventsCard();
    return { ok: true, msg };
  }

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const s = document.createElement('style');
    s.id = STYLE_ID;
    s.textContent = [
      '.ts-dm-ev-dot { position:absolute; top:-2px; left:-2px; width:9px; height:9px; border-radius:999px; background:#22c55e; border:1.5px solid #0b1020; box-shadow:0 0 8px rgba(74,222,128,0.9); pointer-events:none; animation:tsDmPulse 1.4s infinite; }',
      '@keyframes tsDmPulse { 0%,100% { transform:scale(1); } 50% { transform:scale(1.16); } }',
      '#' + CARD_ID + ' { background:linear-gradient(180deg,rgba(14,42,36,0.96),rgba(14,22,38,0.97)); border:1.5px solid rgba(74,222,128,0.58); border-radius:12px; padding:10px; margin-bottom:10px; color:#f8fafc; font-family:"Inter",system-ui,sans-serif; display:flex; flex-direction:column; gap:7px; }',
      '.ts-dm-head { display:flex; align-items:center; justify-content:space-between; gap:6px; }',
      '.ts-dm-title { font:800 12.2px/1.2 "Inter",system-ui,sans-serif; color:#86efac; }',
      '.ts-dm-reset { font:700 9.6px/1.1 system-ui,sans-serif; color:#cbd5e1; background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.16); border-radius:999px; padding:2px 7px; white-space:nowrap; }',
      '.ts-dm-item { display:flex; flex-direction:column; gap:4px; padding:7px 8px; border-radius:9px; background:rgba(2,6,23,0.48); border:1px solid rgba(217,178,74,0.25); }',
      '.ts-dm-item.ready { border-color:#4ade80; background:rgba(20,83,45,0.28); }',
      '.ts-dm-item.done { opacity:0.65; }',
      '.ts-dm-row { display:flex; align-items:center; justify-content:space-between; gap:6px; }',
      '.ts-dm-name { font:700 11px/1.2 system-ui,sans-serif; color:#f1f5f9; min-width:0; }',
      '.ts-dm-rew { font:700 9.5px/1.1 system-ui,sans-serif; color:#fde047; white-space:nowrap; flex-shrink:0; }',
      '.ts-dm-bar { width:100%; height:6px; border-radius:999px; background:rgba(255,255,255,0.12); overflow:hidden; }',
      '.ts-dm-fill { height:100%; background:linear-gradient(90deg,#facc15,#4ade80); transition:width 0.25s; }',
      '.ts-dm-btn { border:1px solid rgba(187,247,208,0.8); border-radius:7px; padding:4px 9px; font:800 10px/1.1 system-ui,sans-serif; background:linear-gradient(180deg,#4ade80,#16a34a); color:#052e16; cursor:pointer; white-space:nowrap; flex-shrink:0; }',
      '.ts-dm-btn.gold { background:linear-gradient(180deg,#facc15,#ca8a04); border-color:#fef08a; color:#1c1204; }',
      '.ts-dm-btn:disabled { background:#1e293b; border-color:rgba(255,255,255,0.16); color:#94a3b8; cursor:default; }',
      '.ts-dm-btn:active:not(:disabled) { transform:scale(0.95); }',
      '.ts-dm-bonus { display:flex; align-items:center; justify-content:space-between; gap:6px; padding:7px 8px; border-radius:9px; background:linear-gradient(90deg,rgba(120,53,15,0.45),rgba(15,23,42,0.75)); border:1px solid rgba(250,204,21,0.55); }',
      '.ts-dm-bonus-txt { display:flex; flex-direction:column; gap:1px; font-size:10.2px; color:#fef3c7; }',
      '.ts-dm-bonus-txt span { font-size:9.3px; color:#fde047; }',
      '#' + TOAST_ID + ' { position:fixed; top:calc(env(safe-area-inset-top, 0px) + 14px); left:50%; transform:translateX(-50%) translateY(-10px); z-index:1000028; opacity:0; pointer-events:none; padding:6px 12px; border-radius:999px; max-width:calc(100vw - 24px); text-align:center; font:700 10.6px/1.25 "Inter",system-ui,sans-serif; color:#fef3c7; background:rgba(15,23,42,0.96); border:1px solid #4ade80; box-shadow:0 8px 24px rgba(0,0,0,0.62); transition:opacity 0.2s,transform 0.2s; }',
      '#' + TOAST_ID + '.show { opacity:1; transform:translateX(-50%) translateY(0); }',
      '#' + TOAST_ID + '.err { border-color:#f87171; color:#fee2e2; }'
    ].join('\n');
    (document.head || document.documentElement).appendChild(s);
  }

  let lastNotifiedClaimable = -1;
  function updateEventsBadge() {
    const btn = document.getElementById('ts-lo-btn');
    const cnt = getClaimableCount();
    if (btn) {
      if (getComputedStyle(btn).position === 'static') btn.style.position = 'relative';
      let dot = btn.querySelector('.ts-dm-ev-dot');
      if (cnt > 0) {
        if (!dot) {
          dot = document.createElement('span');
          dot.className = 'ts-dm-ev-dot';
          btn.appendChild(dot);
        }
        dot.setAttribute('aria-label', cnt + ' missão(ões) pronta(s) para resgatar');
        dot.title = cnt + ' missão(ões) pronta(s) para resgatar';
      } else if (dot) {
        dot.remove();
      }
    }
    try {
      if (window.TDS_LIVEOPS) {
        if (cnt !== lastNotifiedClaimable) {
          lastNotifiedClaimable = cnt;
          if (typeof window.TDS_LIVEOPS.refreshUi === 'function') window.TDS_LIVEOPS.refreshUi();
        } else if (typeof window.TDS_LIVEOPS.refreshBadge === 'function') {
          window.TDS_LIVEOPS.refreshBadge();
        }
      }
    } catch (_) {}
  }

  function refreshEventsCard() {
    if (updatingEv) return;
    const overlay = document.getElementById('ts-lo-overlay');
    if (!overlay || overlay.style.display !== 'flex') { lastEvSig = ''; return; }
    const tEl = document.getElementById(TOAST_ID);
    if (tEl && tEl.classList.contains('show')) tEl.style.top = '';
    const body = overlay.querySelector('.ts-lo-body');
    if (!body) return;
    ensureCurrentDay();

    const statuses = MISSIONS.map(getMissionStatus);
    const claimedCnt = getClaimedCount();
    const bonusReady = isBonusClaimable();
    const resetMin = Math.floor(getSecondsUntilLocalMidnight() / 60);
    const sig = state.date + '|' + resetMin + '|' + statuses.map((s) => s.cur + ':' + (s.claimed ? 1 : 0)).join(',') + '|b:' + (state.bonusClaimed ? 1 : 0);

    let card = body.querySelector('#' + CARD_ID);
    if (card && sig === lastEvSig) return;
    lastEvSig = sig;
    updatingEv = true;
    try {
      if (!card) {
        card = document.createElement('div');
        card.id = CARD_ID;
        const rpgCard = body.querySelector('#ts-rpg-ev-card');
        if (rpgCard && rpgCard.nextSibling) body.insertBefore(card, rpgCard.nextSibling);
        else if (rpgCard) body.appendChild(card);
        else body.insertBefore(card, body.firstChild);
      }
      const rowsHtml = statuses.map((st) => {
        const cls = st.claimed ? ' done' : (st.claimable ? ' ready' : '');
        const btnLbl = st.claimed ? '✓ Resgatada' : (st.claimable ? 'Resgatar' : (st.cur + '/' + st.target));
        return (
          '<div class="ts-dm-item' + cls + '">' +
            '<div class="ts-dm-row">' +
              '<span class="ts-dm-name">' + st.icon + ' ' + esc(st.title) + '</span>' +
              '<span class="ts-dm-rew">' + esc(st.rewardText) + '</span>' +
            '</div>' +
            '<div class="ts-dm-row">' +
              '<div class="ts-dm-bar" style="flex:1;"><div class="ts-dm-fill" style="width:' + st.pct + '%"></div></div>' +
              '<button type="button" class="ts-dm-btn" data-dm-claim="' + st.id + '"' + (st.claimable ? '' : ' disabled') + '>' + esc(btnLbl) + '</button>' +
            '</div>' +
          '</div>'
        );
      }).join('');

      const dots = MISSIONS.map((m) => (state.claimed[m.id] ? '✅' : '○')).join('');
      const bonusBtnLbl = state.bonusClaimed ? '✓ Resgatado' : (bonusReady ? 'Resgatar 3/3' : (claimedCnt + '/3'));
      card.innerHTML =
        '<div class="ts-dm-head">' +
          '<span class="ts-dm-title">📋 Missões Diárias (' + claimedCnt + '/3)</span>' +
          '<span class="ts-dm-reset">Reset em ' + formatHM(getSecondsUntilLocalMidnight()) + '</span>' +
        '</div>' +
        rowsHtml +
        '<div class="ts-dm-bonus">' +
          '<div class="ts-dm-bonus-txt"><strong>🏆 Bônus do Dia ' + dots + '</strong><span>' + esc(DAILY_BONUS.label) + '</span></div>' +
          '<button type="button" class="ts-dm-btn gold" data-dm-bonus="1"' + (bonusReady ? '' : ' disabled') + '>' + esc(bonusBtnLbl) + '</button>' +
        '</div>';

      card.querySelectorAll('[data-dm-claim]').forEach((btn) => {
        btn.addEventListener('click', () => claimMission(btn.getAttribute('data-dm-claim')));
      });
      const bb = card.querySelector('[data-dm-bonus]');
      if (bb) bb.addEventListener('click', () => claimDailyBonus());
    } finally {
      updatingEv = false;
    }
  }

  function installObservers() {
    if (typeof MutationObserver !== 'function') return;
    const hook = () => {
      const lo = document.getElementById('ts-lo-overlay');
      if (lo && !obsEvents) {
        obsEvents = new MutationObserver(() => {
          if (updatingEv) return;
          if (lo.style.display === 'flex') refreshEventsCard();
        });
        obsEvents.observe(lo, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] });
      }
      updateEventsBadge();
    };
    hook();
    const bObs = new MutationObserver(hook);
    if (document.body) bObs.observe(document.body, { childList: true });
    if (!tickTimer) {
      tickTimer = setInterval(() => {
        ensureCurrentDay();
        updateEventsBadge();
        const lo = document.getElementById('ts-lo-overlay');
        if (lo && lo.style.display === 'flex') refreshEventsCard();
      }, 2500);
    }
  }

  function init() {
    loadState();
    injectStyles();
    installObservers();
  }

  window.TDS_DAILY_MISSIONS = {
    __v1: true,
    STORE_KEY,
    MISSIONS: MISSIONS.slice(),
    DAILY_BONUS,
    getLocalDateKey,
    getState: () => { ensureCurrentDay(); return state; },
    getStatuses: () => MISSIONS.map(getMissionStatus),
    getClaimableCount,
    recordEvent,
    claimMission,
    claimDailyBonus,
    updateEventsBadge,
    refreshEventsCard,
    open: () => {
      if (window.TDS_LIVEOPS && typeof window.TDS_LIVEOPS.open === 'function') window.TDS_LIVEOPS.open();
      setTimeout(() => {
        refreshEventsCard();
        const card = document.getElementById(CARD_ID);
        if (card && typeof card.scrollIntoView === 'function') card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 80);
    }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
