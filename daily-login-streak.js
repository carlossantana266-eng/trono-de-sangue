/* Trono de Sangue — Recompensa de Login Diário (streak 7 dias)
 * Persistência isolada; calendário UTC evita saltos por DST/fuso do dispositivo.
 */
(function () {
  'use strict';
  if (window.TDS_LOGIN_STREAK && window.TDS_LOGIN_STREAK.__v1) return;

  const STORE_KEY = 'trono_login_streak_v1';
  const BADGE_ID = 'ts-login-streak';
  const REWARDS = [
    { gold: 100, label: '100 ouro' },
    { gold: 150, item: 'gen_5m', qty: 1, label: '150 ouro + Geral 5m' },
    { gold: 200, label: '200 ouro' },
    { gold: 250, item: 'trn_5m', qty: 1, label: '250 ouro + Treino 5m' },
    { gold: 300, item: 'gen_15m', qty: 1, label: '300 ouro + Geral 15m' },
    { gold: 400, item: 'bld_15m', qty: 1, label: '400 ouro + Construção 15m' },
    { gold: 600, item: 'gen_1h', qty: 1, label: '600 ouro + Geral 1h' }
  ];

  const utcDay = (date) => new Date(date || Date.now()).toISOString().slice(0, 10);
  const dayNumber = (key) => Math.floor(Date.parse(key + 'T00:00:00Z') / 86400000);
  const fresh = () => ({ version: 1, lastLoginDay: '', streak: 0, claimedDay: '' });
  let state = fresh();

  function persist() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); return true; }
    catch (_) { return false; }
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed && typeof parsed === 'object') {
        state.lastLoginDay = /^\\d{4}-\\d{2}-\\d{2}$/.test(parsed.lastLoginDay || '') ? parsed.lastLoginDay : '';
        state.streak = Math.max(0, Math.min(7, Math.floor(Number(parsed.streak) || 0)));
        state.claimedDay = typeof parsed.claimedDay === 'string' ? parsed.claimedDay : '';
      }
    } catch (_) {}
    const today = utcDay();
    if (state.lastLoginDay !== today) {
      const yesterday = dayNumber(today) - 1;
      state.streak = state.lastLoginDay && dayNumber(state.lastLoginDay) === yesterday
        ? Math.min(7, state.streak + 1) : 1;
      state.lastLoginDay = today;
      persist();
    }
    return state;
  }

  function grantReward(day) {
    const reward = REWARDS[day - 1];
    if (!reward) return false;
    if (reward.item) {
      if (!window.TDS_SPEEDUPS || typeof window.TDS_SPEEDUPS.addItem !== 'function') return false;
      if (!window.TDS_SPEEDUPS.addItem(reward.item, reward.qty, 'daily-login')) return false;
    }
    if (!window.TDS_GAME || typeof window.TDS_GAME.addGold !== 'function') return false;
    if (!window.TDS_GAME.addGold(reward.gold)) return false;
    return true;
  }

  function toast(message) {
    let el = document.getElementById(BADGE_ID + '-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = BADGE_ID + '-toast';
      el.setAttribute('role', 'status');
      document.body.appendChild(el);
    }
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(el._hideTimer);
    el._hideTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  function positionBadge() {
    const el = document.getElementById(BADGE_ID);
    if (!el) return;
    const hud = document.getElementById('ts-hud-top-bar') || document.querySelector('.hud-top');
    const bottom = hud && hud.getBoundingClientRect ? hud.getBoundingClientRect().bottom : 48;
    el.style.top = Math.max(48, Math.round(bottom + 5)) + 'px';
  }

  function render() {
    const reward = REWARDS[state.streak - 1] || REWARDS[0];
    let el = document.getElementById(BADGE_ID);
    if (!el) {
      el = document.createElement('button');
      el.id = BADGE_ID;
      el.type = 'button';
      el.setAttribute('aria-live', 'polite');
      el.addEventListener('click', claim);
      document.body.appendChild(el);
    }
    const claimed = state.claimedDay === utcDay();
    el.disabled = claimed;
    el.classList.toggle('claimed', claimed);
    el.innerHTML = '<span class="ts-ls-fire">🔥</span><span class="ts-ls-copy"><strong>' +
      (claimed ? 'Dia ' + state.streak + '/7 · Resgatado' : 'Dia ' + state.streak + '/7 · Resgatar') +
      '</strong><small>' + reward.label + '</small></span>' +
      (claimed ? '<span class="ts-ls-check">✓</span>' : '<span class="ts-ls-cta">PEGAR</span>');
    positionBadge();
  }

  function claim() {
    load();
    const today = utcDay();
    if (state.claimedDay === today) return false;
    const day = Math.max(1, Math.min(7, state.streak));
    if (!grantReward(day)) {
      toast('Recompensa indisponível. Tente novamente.');
      return false;
    }
    state.claimedDay = today;
    persist();
    render();
    toast('🔥 Login dia ' + day + ': ' + REWARDS[day - 1].label + ' recebido!');
    return true;
  }

  function init() {
    load();
    const style = document.createElement('style');
    style.id = BADGE_ID + '-styles';
    style.textContent = [
      '#' + BADGE_ID + '{position:fixed;z-index:42;right:8px;top:52px;display:flex;align-items:center;gap:6px;max-width:calc(100vw - 20px);min-width:0;padding:6px 8px;border:1px solid rgba(250,204,21,.62);border-radius:999px;background:linear-gradient(110deg,rgba(30,41,59,.97),rgba(76,50,12,.96));color:#fff7d6;box-shadow:0 3px 12px rgba(0,0,0,.35);font:800 10px/1.1 system-ui,sans-serif;text-align:left;cursor:pointer} ',
      '#' + BADGE_ID + ' .ts-ls-fire{font-size:17px;flex:none}',
      '#' + BADGE_ID + ' .ts-ls-copy{display:flex;flex-direction:column;gap:2px;min-width:0}',
      '#' + BADGE_ID + ' .ts-ls-copy strong{white-space:nowrap;font-size:10px}',
      '#' + BADGE_ID + ' .ts-ls-copy small{max-width:190px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#fcd979;font-size:9px}',
      '#' + BADGE_ID + ' .ts-ls-cta{flex:none;padding:4px 6px;border-radius:999px;background:#facc15;color:#241805;font-size:8px}',
      '#' + BADGE_ID + '.claimed{opacity:.82;cursor:default;border-color:rgba(74,222,128,.45)}',
      '#' + BADGE_ID + ' .ts-ls-check{color:#86efac;font-size:13px}',
      '#' + BADGE_ID + '-toast{position:fixed;z-index:1000030;left:50%;top:calc(env(safe-area-inset-top,0px) + 100px);transform:translate(-50%,-6px);opacity:0;pointer-events:none;max-width:calc(100vw - 24px);padding:7px 12px;border:1px solid #facc15;border-radius:999px;background:rgba(15,23,42,.97);color:#fef3c7;font:700 10px/1.25 system-ui,sans-serif;text-align:center;transition:opacity .18s,transform .18s}',
      '#' + BADGE_ID + '-toast.show{opacity:1;transform:translate(-50%,0)}',
      '@media(max-width:360px){#' + BADGE_ID + '{right:5px;padding:5px 7px}#' + BADGE_ID + ' .ts-ls-copy small{max-width:150px}}'
    ].join('');
    document.head.appendChild(style);
    render();
    window.addEventListener('resize', positionBadge, { passive: true });
    window.addEventListener('orientationchange', positionBadge, { passive: true });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) { load(); render(); }
    });
  }

  window.TDS_LOGIN_STREAK = {
    __v1: true, STORE_KEY, REWARDS,
    getState: () => ({ ...state }),
    claim,
    refresh: () => { load(); render(); }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
