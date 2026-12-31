/*
 * Trono de Sangue — Cidadela Viva (Treino no Quartel, Balões de Coleta e Vida Sutil)
 * Arquivo isolado: citadel-live.js
 *
 * Sem alterar a lógica interna de game.js, extras.js ou ui-hud-layout.js.
 *
 * Recursos:
 * 1. Treino cronometrado no Quartel (persistência em localStorage: trono_citadel_live_v1):
 *    - Modal compacto para escolher Infantaria I, Arqueiros II ou Cavalaria III e quantidade.
 *    - Placa escura flutuando diretamente sobre o Quartel com retrato SVG, tier,
 *      cronômetro ao vivo (HH:MM:SS) e barra de progresso fina.
 *    - Ao concluir, exibe balão pulsante "Pronto!" sobre o Quartel; ao tocar,
 *      credita as tropas no exército real (trono_de_sangue_v2) com partículas e "+N Tropas!".
 * 2. Balões flutuantes com bounce suave sobre Fazenda, Serraria, Pedreira, Mina
 *    e Casa da Moeda quando há recursos prontos para coleta.
 *    - Fazenda/Serraria/Pedreira/Mina acionam o fluxo nativo ([data-collect="..."]).
 *    - Casa da Moeda acumula tributo real de ouro e credita com segurança em trono_de_sangue_v2.
 *    - Ícones voando até a barra superior de recursos + número flutuante (+N).
 * 3. Camada sutil em <canvas> transparente (60 FPS, pointer-events: none,
 *    pausada fora da aba Cidadela ou com document.hidden):
 *    - Fumaça suave subindo da chaminé da Forja.
 *    - Brilho cintilando na água do rio perto da Muralha.
 *    - 2 nuvens translúcidas e pássaros ocasionais passando devagar no céu.
 */
(() => {
  'use strict';

  const SAVE_KEY = 'trono_de_sangue_v2';
  const LIVE_KEY = 'trono_citadel_live_v1';
  const EXTRAS_KEY = 'trono_extras_v1';

  const STYLE_ID = 'ts-cl-styles';
  const CANVAS_ID = 'ts-cl-fx-canvas';
  const BUBBLES_ID = 'ts-cl-bubbles';
  const FX_LAYER_ID = 'ts-cl-fx-layer';
  const OVERLAY_ID = 'ts-cl-overlay';
  const TOAST_ID = 'ts-cl-toast';

  const origSetItem = Storage.prototype.setItem;

  // Catálogo sincronizado com game.js (valores por unidade equivalem ao lote / 5 de game.js)
  const TROOPS = [
    {
      id: 'infantry',
      name: 'Infantaria',
      tier: 'I',
      power: 14,
      reqBarracks: 1,
      cost: { food: 5, wood: 2, iron: 2 },
      secPerUnit: 6,
      accent: '#93c5fd',
      bg: '#1e3a5f'
    },
    {
      id: 'archers',
      name: 'Arqueiros',
      tier: 'II',
      power: 22,
      reqBarracks: 1,
      cost: { food: 5, wood: 6, iron: 3 },
      secPerUnit: 8,
      accent: '#86efac',
      bg: '#173b2c'
    },
    {
      id: 'cavalry',
      name: 'Cavalaria',
      tier: 'III',
      power: 36,
      reqBarracks: 2,
      cost: { food: 9, wood: 5, iron: 7 },
      secPerUnit: 11,
      accent: '#fde047',
      bg: '#422c12'
    }
  ];

  const CASTLE_PROD_MULT = {
    'fortaleza-real': 1.05,
    'bastilha-glacial': 1.08,
    'santuario-elfico': 1.18,
    'cidadela-solar': 1.15,
    'bastiao-obsidiana': 1.12,
    'palacio-celestial': 1.25
  };

  const CLAN_PROD_MULT = {
    'guarda-dourada': 1.08,
    'lobos-sangue': 1.0,
    'coroa-ferro': 1.05
  };

  // Posições calibradas para os pinos de #citadel-map (index.html)
  const RES_NODES = [
    { building: 'fazenda',  res: 'food',  label: 'Comida',  left: 16, top: 27.5, delay: 0.0,  tone: 'food'  },
    { building: 'pedreira', res: 'stone', label: 'Pedra',   left: 82, top: 25.5, delay: 0.65, tone: 'stone' },
    { building: 'serraria', res: 'wood',  label: 'Madeira', left: 15, top: 58.5, delay: 1.25, tone: 'wood'  },
    { building: 'mina',     res: 'iron',  label: 'Ferro',   left: 85, top: 59.5, delay: 1.9,  tone: 'iron'  },
    { building: 'moeda',    res: 'gold',  label: 'Ouro',    left: 67, top: 68.5, delay: 0.95, tone: 'gold'  }
  ];

  const QUARTEL_POS = { left: 28, top: 47.0 };

  const COLLECT_COOLDOWN_MS = 10000;
  const GOLD_MIN_READY = 5;

  // ===== Estado em memória =====
  let state = loadLiveState();
  let mapEl = null;
  let canvasEl = null;
  let ctx = null;
  let bubblesEl = null;
  let fxLayerEl = null;
  let overlayEl = null;
  let cardEl = null;
  let toastEl = null;
  let toastTimer = 0;

  let quartelAnchor = null;
  let resAnchors = {};
  let lastQuartelMode = '';
  let lastResSig = {};

  let selectedTroopId = 'infantry';
  let selectedQty = 5;
  let modalOpen = false;
  let committing = false;

  // Loop de animação sutil
  let rafId = 0;
  let running = false;
  let lastTs = 0;
  let simTime = 0;
  let uiTickAcc = 0;
  let canvasW = 0;
  let canvasH = 0;
  let resizeObs = null;
  let tabObs = null;
  let audioCtx = null;

  const smokePuffs = [];
  const embers = [];
  const clouds = [
    { x: 0.14, y: 0.12, w: 0.28, h: 0.065, spd: 0.011, alpha: 0.11 },
    { x: 0.72, y: 0.20, w: 0.22, h: 0.052, spd: 0.008, alpha: 0.085 }
  ];
  const birds = [
    { x: -0.15, y: 0.15, vx: 0.032, wing: 0.0, sc: 0.9, wait: 1.5 },
    { x: 1.18,  y: 0.10, vx: -0.026, wing: 2.3, sc: 0.72, wait: 6.5 }
  ];

  // ===== Ícones SVG inline leves e nítidos =====
  const ICONS = {
    food: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21V6M12 8C9 8 7 6 7 4c2 0 4 1.5 5 4Zm0 0c3 0 5-2 5-4-2 0-4 1.5-5 4Zm0 4c-3.2 0-5.2-2-5.2-4 2.2 0 4.2 1.5 5.2 4Zm0 0c3.2 0 5.2-2 5.2-4-2.2 0-4.2 1.5-5.2 4Zm0 4c-3.2 0-5.2-2-5.2-4 2.2 0 4.2 1.5 5.2 4Zm0 0c3.2 0 5.2-2 5.2-4-2.2 0-4.2 1.5-5.2 4Z" fill="#facc15" stroke="#854d0e" stroke-width="1.2" stroke-linejoin="round"/></svg>',
    wood: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="13" width="16" height="5.5" rx="2.5" fill="#92400e" stroke="#451a03" stroke-width="1.2"/><ellipse cx="18.2" cy="15.75" rx="1.8" ry="2.4" fill="#fde68a"/><rect x="5.5" y="7" width="14" height="5.5" rx="2.5" fill="#b45309" stroke="#451a03" stroke-width="1.2"/><ellipse cx="17.8" cy="9.75" rx="1.6" ry="2.3" fill="#fef08a"/></svg>',
    stone: '<svg viewBox="0 0 24 24" aria-hidden="true"><polygon points="4,15 8,7 16,6 20,12 18,19 7,19" fill="#94a3b8" stroke="#1e293b" stroke-width="1.3" stroke-linejoin="round"/><polygon points="8,7 16,6 13,12 6,13" fill="#e2e8f0"/><polygon points="13,12 20,12 18,19 11,19" fill="#64748b"/></svg>',
    iron: '<svg viewBox="0 0 24 24" aria-hidden="true"><polygon points="4,17 7.5,9 16.5,9 20,17" fill="#64748b" stroke="#0f172a" stroke-width="1.2" stroke-linejoin="round"/><polygon points="7.5,9 12,11 16.5,9 14.5,7 9.5,7" fill="#e2e8f0"/><polygon points="12,11 16.5,9 20,17 12,17" fill="#334155"/></svg>',
    gold: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.2" fill="#facc15" stroke="#854d0e" stroke-width="1.5"/><circle cx="12" cy="12" r="5.5" fill="#fde047" stroke="#ca8a04" stroke-width="0.9"/><path d="M12 8.2L13.2 10.7L16 11L13.9 12.9L14.5 15.6L12 14.2L9.5 15.6L10.1 12.9L8 11L10.8 10.7Z" fill="#92400e"/></svg>',
    infantry: '<svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="16" fill="#1e3a5f" stroke="#93c5fd" stroke-width="2"/><path d="M18 7l8 4v7c0 5.5-3.4 9.5-8 11-4.6-1.5-8-5.5-8-11v-7l8-4z" fill="#60a5fa" stroke="#e0f2fe" stroke-width="1.4"/><path d="M18 11v13M13 16h10" stroke="#0f172a" stroke-width="2.2" stroke-linecap="round"/></svg>',
    archers: '<svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="16" fill="#173b2c" stroke="#86efac" stroke-width="2"/><path d="M13 9c7 2 10 6.5 10 9s-3 7-10 9" fill="none" stroke="#f59e0b" stroke-width="2.5" stroke-linecap="round"/><line x1="13" y1="9" x2="13" y2="27" stroke="#e2e8f0" stroke-width="1.2"/><line x1="8" y1="18" x2="27" y2="18" stroke="#fef08a" stroke-width="2.2" stroke-linecap="round"/><polygon points="28,18 23,15 23,21" fill="#e2e8f0"/></svg>',
    cavalry: '<svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="16" fill="#422c12" stroke="#fde047" stroke-width="2"/><path d="M12 27v-7l2-5-2-3 4-3 3 2 5 2-2 4 3 4v6H12z" fill="#fde047" stroke="#78350f" stroke-width="1.4" stroke-linejoin="round"/><circle cx="18.5" cy="13.5" r="1.2" fill="#451a03"/></svg>',
    helmet: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c-4.5 0-7.5 3.3-7.5 7.5V15l2 2v3h3v-4h5v4h3v-3l2-2v-4.5C19.5 6.3 16.5 3 12 3z" fill="#fde047" stroke="#78350f" stroke-width="1.3"/><rect x="8.5" y="11" width="7" height="2.2" rx="1" fill="#1e293b"/></svg>',
    swords: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l5-5m-3-1l2 2M19 5l-9.5 9.5M19 5l-3.2.4L10 11.2M20 20l-5-5m3-1l-2 2M5 5l9.5 9.5M5 5l3.2.4L14 11.2" fill="none" stroke="#fef08a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };

  function formatNum(n) {
    return Math.max(0, Math.floor(Number(n) || 0)).toLocaleString('pt-BR');
  }

  function formatClock(ms) {
    const total = Math.max(0, Math.ceil(ms / 1000));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function getDefaultLiveState() {
    return {
      training: null,
      collectCooldownUntil: { food: 0, wood: 0, stone: 0, iron: 0 },
      lastGoldHarvestAt: Date.now(),
      seededGoldReady: 16
    };
  }

  function loadLiveState() {
    try {
      const raw = localStorage.getItem(LIVE_KEY);
      if (!raw) return getDefaultLiveState();
      const parsed = JSON.parse(raw);
      return {
        training: parsed && parsed.training && parsed.training.id ? parsed.training : null,
        collectCooldownUntil: {
          food: 0, wood: 0, stone: 0, iron: 0,
          ...((parsed && parsed.collectCooldownUntil) || {})
        },
        lastGoldHarvestAt: Number(parsed && parsed.lastGoldHarvestAt) || Date.now(),
        seededGoldReady: Number.isFinite(Number(parsed && parsed.seededGoldReady)) ? Number(parsed.seededGoldReady) : 0
      };
    } catch (_) {
      return getDefaultLiveState();
    }
  }

  function saveLiveState() {
    try {
      origSetItem.call(localStorage, LIVE_KEY, JSON.stringify(state));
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

  function getGameSnapshot() {
    const save = readGameSave() || {};
    const levels = {
      fortaleza: 1, fazenda: 1, serraria: 1, pedreira: 1, mina: 1,
      moeda: 1, quartel: 1, academia: 1, forja: 1, muralha: 1,
      ...(save.levels || {})
    };
    const resources = {
      food: 0, wood: 0, stone: 0, iron: 0, gold: 0,
      ...(save.resources || {})
    };
    const sysTroops = (window.TDS_CITADEL_SYS && typeof window.TDS_CITADEL_SYS.getEffectiveTroops === 'function')
      ? window.TDS_CITADEL_SYS.getEffectiveTroops()
      : null;
    const troops = sysTroops || {
      infantry: 0, archers: 0, cavalry: 0,
      ...(save.troops || {})
    };
    const techs = { economy: 0, ...(save.techs || {}) };
    const castleMult = CASTLE_PROD_MULT[save.equippedCastle] || 1.05;
    const clanMult = CLAN_PROD_MULT[save.clanId] || 1.0;
    const prodMult = castleMult * (1 + (Number(techs.economy) || 0) * 0.1) * clanMult;
    const totalTroops = (Number(troops.infantry) || 0) + (Number(troops.archers) || 0) + (Number(troops.cavalry) || 0);
    const marchCap = (window.TDS_CITADEL_SYS && typeof window.TDS_CITADEL_SYS.getMarchCap === 'function')
      ? window.TDS_CITADEL_SYS.getMarchCap()
      : (Number(levels.fortaleza) || 1) * 20;
    return { save, levels, resources, troops, prodMult, totalTroops, marchCap };
  }

  function getPendingCollectAmount(resKey) {
    const snap = getGameSnapshot();
    if (resKey === 'gold') {
      const lv = Number(snap.levels.moeda) || 1;
      const elapsedSec = Math.max(0, (Date.now() - state.lastGoldHarvestAt) / 1000);
      const ratePerSec = (lv * 6) / 60;
      const cap = lv * 720;
      return Math.min(cap, Math.floor((Number(state.seededGoldReady) || 0) + elapsedSec * ratePerSec));
    }
    const mapToBuilding = { food: 'fazenda', wood: 'serraria', stone: 'pedreira', iron: 'mina' };
    const lv = Number(snap.levels[mapToBuilding[resKey]]) || 1;
    return Math.round((25 + lv * 15) * snap.prodMult);
  }

  function commitToMainSave(mutatorFn) {
    if (committing) return false;
    try {
      const save = readGameSave();
      if (!save) {
        showToast('Save do jogo indisponível no momento.', 'err');
        return false;
      }
      save.resources = { food: 0, wood: 0, stone: 0, iron: 0, gold: 0, ...(save.resources || {}) };
      save.troops = { infantry: 0, archers: 0, cavalry: 0, ...(save.troops || {}) };
      const ok = mutatorFn(save);
      if (ok === false) return false;
      committing = true;
      origSetItem.call(localStorage, SAVE_KEY, JSON.stringify(save));
      if (!window.TDS_GAME || typeof window.TDS_GAME.syncFromSave !== 'function') {
        throw new Error('Sincronização do save principal indisponível.');
      }
      window.TDS_GAME.syncFromSave();
      syncBubbles(true);
      window.dispatchEvent(new CustomEvent('tds-citadel-state-updated'));
      committing = false;
      return true;
    } catch (_) {
      committing = false;
      showToast('Não foi possível salvar no reino.', 'err');
      return false;
    }
  }

  function getTroopDef(id) {
    for (let i = 0; i < TROOPS.length; i++) {
      if (TROOPS[i].id === id) return TROOPS[i];
    }
    return TROOPS[0];
  }

  function getTrainDurationMs(def, qty, barracksLv) {
    const speedMult = Math.max(0.5, 1 - Math.max(0, (barracksLv || 1) - 1) * 0.05);
    return Math.max(15000, Math.round(def.secPerUnit * qty * speedMult * 1000));
  }

  // ===== Áudio procedural leve (respeita #btn-sound imediatamente) =====
  function isSoundAllowed() {
    try {
      const btn = document.getElementById('btn-sound');
      const op = btn && btn.style ? String(btn.style.opacity || '').trim() : '';
      if (op !== '') {
        const val = parseFloat(op);
        if (!Number.isNaN(val)) return val >= 0.7;
      }
      const save = readGameSave();
      if (save && save.soundOn === false) return false;
    } catch (_) {}
    try {
      const rawEx = localStorage.getItem(EXTRAS_KEY);
      if (rawEx) {
        const ex = JSON.parse(rawEx);
        if (ex && ex.sound === false) return false;
      }
    } catch (_) {}
    return true;
  }

  function ensureAudio() {
    if (!isSoundAllowed()) return null;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      return audioCtx;
    } catch (_) {
      return null;
    }
  }

  function playTone(freq, endFreq, dur, gainVal, type, delay = 0) {
    const ac = ensureAudio();
    if (!ac) return;
    try {
      const t0 = ac.currentTime + delay;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      if (endFreq && endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(endFreq, t0 + dur);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(gainVal, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.03);
    } catch (_) {}
  }

  const SFX = {
    collect: () => {
      playTone(760, 1080, 0.14, 0.06, 'triangle', 0);
      playTone(1120, 1480, 0.16, 0.045, 'sine', 0.06);
    },
    train: () => {
      playTone(290, 440, 0.16, 0.06, 'sawtooth', 0);
      playTone(440, 587, 0.18, 0.05, 'triangle', 0.09);
    },
    ready: () => {
      playTone(523, 523, 0.16, 0.065, 'triangle', 0);
      playTone(659, 659, 0.16, 0.065, 'triangle', 0.09);
      playTone(784, 1046, 0.28, 0.075, 'triangle', 0.18);
    }
  };

  // ===== Estilos Isolados =====
  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      #${CANVAS_ID} {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        z-index: 17;
        pointer-events: none;
      }

      #${BUBBLES_ID} {
        position: absolute;
        inset: 0;
        z-index: 23;
        pointer-events: none;
        overflow: hidden;
      }

      /* Wrapper posicionado separadamente para que scale(0.95) tátil nunca desloque o balão */
      .ts-cl-anchor {
        position: absolute;
        pointer-events: none;
        transform: translate(-50%, -100%);
      }

      /* Balões de coleta com bounce suave (estilo RoK / Narco Empire) */
      .ts-cl-res-btn {
        pointer-events: auto;
        display: inline-flex;
        align-items: center;
        gap: 3px;
        padding: 3px 6px 3px 4px;
        border-radius: 999px;
        border: 1.5px solid #fde047;
        background: linear-gradient(180deg, rgba(22, 33, 52, 0.94) 0%, rgba(10, 15, 26, 0.96) 100%);
        color: #fef3c7;
        font: 800 9.5px/1 'Inter', system-ui, -apple-system, sans-serif;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
        cursor: pointer;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.62), 0 0 10px rgba(250, 204, 21, 0.34);
        animation: tsClBounce 2.2s ease-in-out infinite;
        will-change: transform;
        touch-action: manipulation;
      }
      .ts-cl-res-btn::after {
        content: '';
        position: absolute;
        left: 50%;
        bottom: -5px;
        transform: translateX(-50%);
        border: 4px solid transparent;
        border-top-color: #fde047;
      }
      .ts-cl-res-btn svg {
        width: 14px;
        height: 14px;
        flex-shrink: 0;
        display: block;
      }
      .ts-cl-res-btn.tone-food  { border-color: #86efac; box-shadow: 0 4px 12px rgba(0,0,0,0.6), 0 0 10px rgba(74,222,128,0.34); }
      .ts-cl-res-btn.tone-food::after  { border-top-color: #86efac; }
      .ts-cl-res-btn.tone-wood  { border-color: #fbbf24; box-shadow: 0 4px 12px rgba(0,0,0,0.6), 0 0 10px rgba(245,158,11,0.34); }
      .ts-cl-res-btn.tone-wood::after  { border-top-color: #fbbf24; }
      .ts-cl-res-btn.tone-stone { border-color: #cbd5e1; box-shadow: 0 4px 12px rgba(0,0,0,0.6), 0 0 10px rgba(203,213,225,0.32); }
      .ts-cl-res-btn.tone-stone::after { border-top-color: #cbd5e1; }
      .ts-cl-res-btn.tone-iron  { border-color: #93c5fd; box-shadow: 0 4px 12px rgba(0,0,0,0.6), 0 0 10px rgba(147,197,253,0.34); }
      .ts-cl-res-btn.tone-iron::after  { border-top-color: #93c5fd; }
      .ts-cl-res-btn.tone-gold  {
        border-color: #fef08a;
        background: linear-gradient(180deg, rgba(96, 64, 12, 0.96) 0%, rgba(44, 28, 7, 0.98) 100%);
        color: #fef08a;
        box-shadow: 0 4px 12px rgba(0,0,0,0.64), 0 0 12px rgba(250,204,21,0.52);
      }

      @keyframes tsClBounce {
        0%, 100% { transform: translate3d(0, 0, 0); }
        50%      { transform: translate3d(0, -5px, 0); }
      }

      /* Placa do Quartel (Idle / Treinando / Pronto!) */
      .ts-cl-train-idle {
        pointer-events: auto;
        position: relative;
        display: inline-flex;
        align-items: center;
        gap: 3px;
        padding: 3px 7px 3px 5px;
        border-radius: 999px;
        border: 1.5px solid #93c5fd;
        background: linear-gradient(180deg, rgba(22, 42, 74, 0.95) 0%, rgba(12, 22, 40, 0.96) 100%);
        color: #e0f2fe;
        font: 800 9.5px/1 'Inter', system-ui, -apple-system, sans-serif;
        white-space: nowrap;
        cursor: pointer;
        box-shadow: 0 4px 12px rgba(0,0,0,0.62), 0 0 10px rgba(56,189,248,0.34);
        animation: tsClBounce 2.6s ease-in-out infinite;
        touch-action: manipulation;
      }
      .ts-cl-train-idle::after {
        content: '';
        position: absolute;
        left: 50%;
        bottom: -5px;
        transform: translateX(-50%);
        border: 4px solid transparent;
        border-top-color: #93c5fd;
      }
      .ts-cl-train-idle svg { width: 13px; height: 13px; flex-shrink: 0; }

      .ts-cl-plaque {
        pointer-events: auto;
        position: relative;
        display: flex;
        align-items: center;
        gap: 5px;
        min-width: 102px;
        padding: 4px 7px 5px 5px;
        border-radius: 10px;
        border: 1.5px solid rgba(234, 198, 92, 0.85);
        background: linear-gradient(180deg, rgba(16, 22, 36, 0.95) 0%, rgba(8, 12, 22, 0.98) 100%);
        color: #f8fafc;
        cursor: pointer;
        box-shadow: 0 6px 16px rgba(0,0,0,0.72), 0 0 10px rgba(250,204,21,0.22);
        touch-action: manipulation;
      }
      .ts-cl-plaque::after {
        content: '';
        position: absolute;
        left: 50%;
        bottom: -6px;
        transform: translateX(-50%);
        border: 5px solid transparent;
        border-top-color: rgba(234, 198, 92, 0.85);
      }
      .ts-cl-avatar {
        position: relative;
        width: 26px;
        height: 26px;
        flex-shrink: 0;
      }
      .ts-cl-avatar svg { width: 100%; height: 100%; display: block; }
      .ts-cl-tier {
        position: absolute;
        right: -3px;
        bottom: -2px;
        min-width: 13px;
        height: 12px;
        padding: 0 2px;
        border-radius: 4px;
        background: #0b101b;
        border: 1px solid #fde047;
        color: #fef08a;
        font: 800 7.5px/1 'Inter', system-ui, sans-serif;
        display: grid;
        place-items: center;
      }
      .ts-cl-pinfo {
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
        flex: 1;
        text-align: left;
      }
      .ts-cl-ptimer {
        font: 800 10px/1 'Inter', system-ui, sans-serif;
        font-variant-numeric: tabular-nums;
        color: #fef3c7;
        white-space: nowrap;
      }
      .ts-cl-pbar {
        width: 100%;
        height: 4px;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.14);
        overflow: hidden;
      }
      .ts-cl-pfill {
        height: 100%;
        width: 0%;
        border-radius: 999px;
        background: linear-gradient(90deg, #eab308 0%, #4ade80 100%);
        transition: width 0.4s linear;
      }

      .ts-cl-ready-btn {
        pointer-events: auto;
        position: relative;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 4px 8px 4px 6px;
        border-radius: 999px;
        border: 1.5px solid #bbf7d0;
        background: linear-gradient(180deg, #22c55e 0%, #15803d 100%);
        color: #ecfdf5;
        font: 800 10px/1 'Inter', system-ui, -apple-system, sans-serif;
        white-space: nowrap;
        cursor: pointer;
        box-shadow: 0 4px 14px rgba(0,0,0,0.68), 0 0 16px rgba(74,222,128,0.82);
        animation: tsClReadyPulse 0.9s ease-in-out infinite alternate;
        touch-action: manipulation;
      }
      .ts-cl-ready-btn::after {
        content: '';
        position: absolute;
        left: 50%;
        bottom: -6px;
        transform: translateX(-50%);
        border: 5px solid transparent;
        border-top-color: #15803d;
      }
      .ts-cl-ready-btn svg { width: 14px; height: 14px; flex-shrink: 0; }
      @keyframes tsClReadyPulse {
        from { filter: brightness(1); box-shadow: 0 4px 14px rgba(0,0,0,0.62), 0 0 10px rgba(74,222,128,0.55); }
        to   { filter: brightness(1.2); box-shadow: 0 6px 18px rgba(0,0,0,0.72), 0 0 22px rgba(134,239,172,0.95); }
      }

      /* Camada global de partículas voando e números flutuantes */
      #${FX_LAYER_ID} {
        position: fixed;
        inset: 0;
        z-index: 2147483200;
        pointer-events: none;
        overflow: hidden;
      }
      .ts-cl-fly {
        position: fixed;
        left: 0;
        top: 0;
        width: 18px;
        height: 18px;
        margin: -9px 0 0 -9px;
        pointer-events: none;
        will-change: transform, opacity;
      }
      .ts-cl-fly svg { width: 100%; height: 100%; display: block; filter: drop-shadow(0 2px 4px rgba(0,0,0,0.65)); }
      .ts-cl-float {
        position: fixed;
        left: 0;
        top: 0;
        pointer-events: none;
        will-change: transform, opacity;
        white-space: nowrap;
      }
      .ts-cl-float > span {
        display: inline-block;
        transform: translateX(-50%);
        padding: 3px 9px;
        border-radius: 999px;
        background: rgba(12, 18, 32, 0.9);
        border: 1.5px solid #86efac;
        color: #dcfce7;
        font: 800 12px/1.1 'Inter', system-ui, sans-serif;
        text-shadow: 0 2px 4px rgba(0, 0, 0, 0.9);
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.55);
      }
      .ts-cl-float.gold > span { border-color: #fde047; color: #fef08a; }
      .ts-cl-float.troop > span { border-color: #93c5fd; color: #e0f2fe; }

      /* Modal de Treino do Quartel */
      #${OVERLAY_ID} {
        position: fixed;
        inset: 0;
        z-index: 1000008;
        display: none;
        align-items: center;
        justify-content: center;
        padding: 12px;
        background: rgba(3, 7, 18, 0.8);
        backdrop-filter: blur(4px);
      }
      .ts-cl-card {
        width: 100%;
        max-width: 390px;
        max-height: calc(100dvh - 28px);
        overflow-y: auto;
        background: linear-gradient(180deg, #162033 0%, #0d1422 100%);
        border: 1.5px solid rgba(217, 178, 74, 0.72);
        border-radius: 16px;
        color: #f1f5f9;
        font-family: 'Inter', system-ui, -apple-system, sans-serif;
        box-shadow: 0 18px 46px rgba(0, 0, 0, 0.85);
      }
      .ts-cl-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 12px 14px;
        border-bottom: 1px solid rgba(217, 178, 74, 0.25);
      }
      .ts-cl-head h3 {
        margin: 0;
        font: 700 15px/1.2 'Cinzel', Georgia, serif;
        color: #fef3c7;
      }
      .ts-cl-close {
        width: 30px;
        height: 30px;
        border-radius: 50%;
        border: 1px solid rgba(255, 255, 255, 0.22);
        background: rgba(255, 255, 255, 0.08);
        color: #f8fafc;
        font-size: 14px;
        cursor: pointer;
      }
      .ts-cl-body {
        padding: 12px 14px 14px;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .ts-cl-meta {
        display: flex;
        justify-content: space-between;
        font-size: 11px;
        color: #cbd5e1;
        background: rgba(255, 255, 255, 0.04);
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 9px;
        padding: 6px 10px;
      }
      .ts-cl-meta strong { color: #fef08a; }
      .ts-cl-troops {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 6px;
      }
      .ts-cl-tcard {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 3px;
        padding: 8px 4px;
        border-radius: 11px;
        border: 1.5px solid rgba(255, 255, 255, 0.14);
        background: rgba(15, 23, 42, 0.72);
        color: #e2e8f0;
        cursor: pointer;
        text-align: center;
      }
      .ts-cl-tcard.active {
        border-color: #fde047;
        background: linear-gradient(180deg, rgba(161, 98, 7, 0.28) 0%, rgba(15, 23, 42, 0.9) 100%);
        box-shadow: 0 0 12px rgba(250, 204, 21, 0.3);
      }
      .ts-cl-tcard.locked { opacity: 0.5; }
      .ts-cl-tcard-ico { width: 38px; height: 38px; position: relative; }
      .ts-cl-tcard-ico svg { width: 100%; height: 100%; display: block; }
      .ts-cl-tcard-name { font-size: 10.5px; font-weight: 800; color: #f8fafc; }
      .ts-cl-tcard-sub { font-size: 9px; color: #94a3b8; }
      .ts-cl-box {
        background: rgba(255, 255, 255, 0.04);
        border: 1px solid rgba(217, 178, 74, 0.22);
        border-radius: 11px;
        padding: 9px 10px;
        display: flex;
        flex-direction: column;
        gap: 7px;
      }
      .ts-cl-slider-head {
        display: flex;
        justify-content: space-between;
        font-size: 11.5px;
        color: #e2e8f0;
      }
      .ts-cl-box input[type="range"] { width: 100%; accent-color: #eab308; }
      .ts-cl-qbtns { display: flex; gap: 5px; }
      .ts-cl-qbtn {
        flex: 1;
        padding: 5px 4px;
        border-radius: 7px;
        border: 1px solid rgba(217, 178, 74, 0.38);
        background: rgba(255, 255, 255, 0.06);
        color: #fde68a;
        font: 700 10.5px/1 system-ui, sans-serif;
        cursor: pointer;
      }
      .ts-cl-costs {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 5px;
      }
      .ts-cl-cost {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 2px;
        padding: 6px 4px;
        border-radius: 8px;
        background: rgba(10, 15, 26, 0.6);
        border: 1px solid rgba(255, 255, 255, 0.09);
        font-size: 10.5px;
        font-weight: 700;
      }
      .ts-cl-cost.ok { color: #86efac; border-color: rgba(74, 222, 128, 0.35); }
      .ts-cl-cost.bad { color: #fca5a5; border-color: rgba(248, 113, 113, 0.45); }
      .ts-cl-cost span { font-size: 9px; color: #94a3b8; font-weight: 600; }
      .ts-cl-btn {
        width: 100%;
        padding: 11px 14px;
        border-radius: 11px;
        border: 1px solid #fef08a;
        background: linear-gradient(180deg, #facc15 0%, #ca8a04 100%);
        color: #1f1404;
        font: 800 13px/1 'Inter', system-ui, sans-serif;
        cursor: pointer;
      }
      .ts-cl-btn.green {
        background: linear-gradient(180deg, #4ade80 0%, #16a34a 100%);
        border-color: #bbf7d0;
        color: #052e16;
      }
      .ts-cl-btn.red {
        background: linear-gradient(180deg, #ef4444 0%, #991b1b 100%);
        border-color: #fca5a5;
        color: #fff;
      }
      .ts-cl-btn:disabled { opacity: 0.45; cursor: not-allowed; }
      .ts-cl-note { margin: 0; font-size: 11px; color: #cbd5e1; line-height: 1.35; text-align: center; }

      #${TOAST_ID} {
        position: fixed;
        top: 14px;
        left: 50%;
        transform: translateX(-50%) translateY(-16px);
        z-index: 2147483300;
        opacity: 0;
        pointer-events: none;
        padding: 8px 14px;
        border-radius: 999px;
        max-width: calc(100vw - 24px);
        font: 700 11.5px/1.2 'Inter', system-ui, sans-serif;
        color: #fef3c7;
        background: rgba(15, 23, 42, 0.96);
        border: 1px solid rgba(217, 178, 74, 0.72);
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.65);
        transition: opacity 0.2s, transform 0.2s;
      }
      #${TOAST_ID}.show { opacity: 1; transform: translateX(-50%) translateY(0); }
      #${TOAST_ID}.ok { border-color: #86efac; color: #dcfce7; }
      #${TOAST_ID}.err { border-color: #f87171; color: #fee2e2; }

      @media (max-width: 375px) {
        .ts-cl-res-btn { font-size: 8.8px; padding: 2px 5px 2px 3px; }
        .ts-cl-res-btn svg { width: 12px; height: 12px; }
        .ts-cl-plaque { min-width: 92px; padding: 3px 6px 4px 4px; }
        .ts-cl-avatar { width: 23px; height: 23px; }
        .ts-cl-ptimer { font-size: 9px; }
      }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  function ensureFxLayer() {
    if (fxLayerEl && fxLayerEl.parentElement) return fxLayerEl;
    fxLayerEl = document.getElementById(FX_LAYER_ID);
    if (!fxLayerEl) {
      fxLayerEl = document.createElement('div');
      fxLayerEl.id = FX_LAYER_ID;
      fxLayerEl.setAttribute('aria-hidden', 'true');
      document.body.appendChild(fxLayerEl);
    }
    return fxLayerEl;
  }

  function showToast(msg, tone) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.id = TOAST_ID;
      toastEl.setAttribute('role', 'status');
      toastEl.setAttribute('aria-live', 'polite');
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = String(msg || '');
    toastEl.className = 'show' + (tone === 'err' ? ' err' : (tone === 'ok' ? ' ok' : ''));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { if (toastEl) toastEl.className = ''; }, 2600);
  }

  // ===== Partículas voando para a barra superior + número flutuante =====
  function spawnFloatingText(x, y, text, tone) {
    const layer = ensureFxLayer();
    const el = document.createElement('div');
    el.className = 'ts-cl-float' + (tone ? ' ' + tone : '');
    const inner = document.createElement('span');
    inner.textContent = text;
    el.appendChild(inner);
    layer.appendChild(el);

    const start = performance.now ? performance.now() : Date.now();
    const dur = 1050;
    const step = (ts) => {
      const t = Math.min(1, ((ts || Date.now()) - start) / dur);
      const ease = 1 - Math.pow(1 - t, 3);
      const curY = y - ease * 46;
      const op = t < 0.7 ? 1 : (1 - (t - 0.7) / 0.3);
      el.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + curY.toFixed(1) + 'px,0) scale(' + (0.85 + Math.sin(Math.min(1, t * 2.5) * Math.PI * 0.5) * 0.25).toFixed(2) + ')';
      el.style.opacity = op.toFixed(2);
      if (t < 1) {
        requestAnimationFrame(step);
      } else if (el.parentElement) {
        el.parentElement.removeChild(el);
      }
    };
    requestAnimationFrame(step);
  }

  function spawnFlyingIcons(fromEl, targetSel, iconKey, count = 6) {
    if (!fromEl || typeof fromEl.getBoundingClientRect !== 'function') return;
    const fr = fromEl.getBoundingClientRect();
    const sx = fr.left + fr.width / 2;
    const sy = fr.top + fr.height / 2;
    const targetEl = document.querySelector(targetSel);
    const tr = targetEl && targetEl.getBoundingClientRect ? targetEl.getBoundingClientRect() : null;
    const tx = tr ? (tr.left + tr.width / 2) : (window.innerWidth * 0.5);
    const ty = tr ? (tr.top + tr.height / 2) : 52;
    const svg = ICONS[iconKey] || ICONS.gold;
    const layer = ensureFxLayer();

    for (let i = 0; i < count; i++) {
      const p = document.createElement('div');
      p.className = 'ts-cl-fly';
      p.innerHTML = svg;
      layer.appendChild(p);

      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const burst = 24 + Math.random() * 28;
      const cx = sx + Math.cos(angle) * burst;
      const cy = sy + Math.sin(angle) * burst - 16;
      const delay = i * 45;
      const dur = 580 + Math.random() * 140;
      const t0 = (performance.now ? performance.now() : Date.now()) + delay;

      const anim = (now) => {
        const cur = (now || Date.now()) - t0;
        if (cur < 0) {
          p.style.opacity = '0';
          requestAnimationFrame(anim);
          return;
        }
        const t = Math.min(1, cur / dur);
        const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        const u = 1 - e;
        const x = u * u * sx + 2 * u * e * cx + e * e * tx;
        const y = u * u * sy + 2 * u * e * cy + e * e * ty;
        const sc = 0.72 + Math.sin(t * Math.PI) * 0.5;
        p.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) scale(' + sc.toFixed(2) + ')';
        p.style.opacity = t > 0.85 ? ((1 - t) / 0.15).toFixed(2) : '1';
        if (t < 1) {
          requestAnimationFrame(anim);
        } else if (p.parentElement) {
          p.parentElement.removeChild(p);
        }
      };
      requestAnimationFrame(anim);
    }
  }

  // ===== Ações de Coleta nos Balões =====
  function handleResourceCollect(node, btnEl) {
    const now = Date.now();
    const resKey = node.res;
    const amount = getPendingCollectAmount(resKey);

    if (resKey === 'gold') {
      if (amount < GOLD_MIN_READY) return;
      const rect = btnEl.getBoundingClientRect();
      SFX.collect();
      spawnFlyingIcons(btnEl, '.res-pill[data-res="gold"]', 'gold', 7);
      spawnFloatingText(rect.left + rect.width / 2, rect.top, '+' + formatNum(amount) + ' Ouro!', 'gold');

      const ok = commitToMainSave((save) => {
        save.resources.gold = (Number(save.resources.gold) || 0) + amount;
        save.stats = save.stats || {};
        save.stats.collects = (Number(save.stats.collects) || 0) + 1;
        state.lastGoldHarvestAt = now;
        state.seededGoldReady = 0;
        saveLiveState();
        return true;
      });
      if (ok) {
        showToast('+' + formatNum(amount) + ' Ouro recolhido da Casa da Moeda!', 'ok');
        syncBubbles(true);
      }
      return;
    }

    if (now < (state.collectCooldownUntil[resKey] || 0)) return;
    const rect = btnEl.getBoundingClientRect();
    SFX.collect();
    spawnFlyingIcons(btnEl, '.res-pill[data-res="' + resKey + '"]', resKey, 6);
    spawnFloatingText(rect.left + rect.width / 2, rect.top, '+' + formatNum(amount), '');

    state.collectCooldownUntil[resKey] = now + COLLECT_COOLDOWN_MS;
    saveLiveState();
    syncBubbles(true);

    // Aciona o fluxo nativo de coleta do jogo (marcha + soma real + HUD + stats)
    const nativeBtn = document.querySelector('[data-collect="' + resKey + '"]');
    if (nativeBtn && typeof nativeBtn.click === 'function') {
      nativeBtn.click();
    } else {
      showToast('Botão de coleta não encontrado.', 'err');
    }
  }

  // ===== Ações do Quartel (Treinar / Resgatar / Cancelar) =====
  function handleClaimTrained(btnEl) {
    const job = state.training;
    if (!job || Date.now() < job.endsAt) return;
    const def = getTroopDef(job.id);
    const rect = btnEl.getBoundingClientRect();

    SFX.ready();
    spawnFlyingIcons(btnEl, '#hud-march', job.id, 8);
    spawnFloatingText(rect.left + rect.width / 2, rect.top - 4, '+' + job.qty + ' Tropas!', 'troop');

    const ok = commitToMainSave((save) => {
      save.troops[job.id] = (Number(save.troops[job.id]) || 0) + Number(job.qty || 0);
      state.training = null;
      saveLiveState();
      return true;
    });
    if (ok) {
      showToast('+' + job.qty + ' ' + def.name + ' integrados ao exército!', 'ok');
      syncBubbles(true);
    }
  }

  function handleStartTraining() {
    if (state.training) {
      showToast('O Quartel já está treinando um lote!', 'err');
      return;
    }
    const snap = getGameSnapshot();
    const def = getTroopDef(selectedTroopId);
    const barracksLv = Number(snap.levels.quartel) || 1;
    if (barracksLv < def.reqBarracks) {
      showToast('Requer Quartel Nv.' + def.reqBarracks + '.', 'err');
      return;
    }
    const qty = Math.max(1, Math.min(50, Math.floor(Number(selectedQty) || 1)));
    const freeSpace = Math.max(0, snap.marchCap - snap.totalTroops);
    if (qty > freeSpace) {
      showToast('Capacidade de marcha cheia! Melhore a Fortaleza.', 'err');
      return;
    }
    const totalCost = {
      food: def.cost.food * qty,
      wood: def.cost.wood * qty,
      iron: def.cost.iron * qty
    };
    if (snap.resources.food < totalCost.food || snap.resources.wood < totalCost.wood || snap.resources.iron < totalCost.iron) {
      showToast('Recursos insuficientes para treinar ' + qty + ' ' + def.name + '.', 'err');
      return;
    }

    const durationMs = getTrainDurationMs(def, qty, barracksLv);
    const now = Date.now();
    SFX.train();
    const ok = commitToMainSave((save) => {
      save.resources.food -= totalCost.food;
      save.resources.wood -= totalCost.wood;
      save.resources.iron -= totalCost.iron;
      state.training = {
        id: def.id,
        qty,
        startedAt: now,
        endsAt: now + durationMs,
        durationMs,
        cost: totalCost
      };
      saveLiveState();
      return true;
    });
    if (ok) {
      closeModal();
      showToast('Treinando ' + qty + ' ' + def.name + ' (' + formatClock(durationMs) + ')!', 'ok');
      syncBubbles(true);
    }
  }

  function handleCancelTraining() {
    const job = state.training;
    if (!job) return;
    const refund = job.cost || { food: 0, wood: 0, iron: 0 };
    const ok = commitToMainSave((save) => {
      save.resources.food += Number(refund.food) || 0;
      save.resources.wood += Number(refund.wood) || 0;
      save.resources.iron += Number(refund.iron) || 0;
      state.training = null;
      saveLiveState();
      return true;
    });
    if (ok) {
      closeModal();
      showToast('Treino cancelado e recursos devolvidos.', 'ok');
      syncBubbles(true);
    }
  }

  // ===== Renderização dos Balões Flutuantes =====
  function buildBubbles() {
    if (!mapEl) return;
    const old = document.getElementById(BUBBLES_ID);
    if (old && old.parentElement) old.parentElement.removeChild(old);

    bubblesEl = document.createElement('div');
    bubblesEl.id = BUBBLES_ID;

    // Âncora do Quartel
    quartelAnchor = document.createElement('div');
    quartelAnchor.className = 'ts-cl-anchor';
    quartelAnchor.dataset.clBuilding = 'quartel';
    quartelAnchor.style.left = QUARTEL_POS.left + '%';
    quartelAnchor.style.top = QUARTEL_POS.top + '%';
    bubblesEl.appendChild(quartelAnchor);

    // Âncoras dos 5 prédios de recursos
    resAnchors = {};
    for (let i = 0; i < RES_NODES.length; i++) {
      const node = RES_NODES[i];
      const anchor = document.createElement('div');
      anchor.className = 'ts-cl-anchor';
      anchor.dataset.clBuilding = node.building;
      anchor.style.left = node.left + '%';
      anchor.style.top = node.top + '%';
      bubblesEl.appendChild(anchor);
      resAnchors[node.res] = anchor;
    }

    mapEl.appendChild(bubblesEl);
    syncBubbles(true);
  }

  function syncBubbles(force) {
    if (!bubblesEl) return;
    const now = Date.now();

    // 1. Quartel (delegado aos 3 Quartéis Especializados quando citadel-systems.js estiver ativo)
    if (quartelAnchor) {
      if (window.TDS_CITADEL_SYS && window.TDS_CITADEL_SYS.managedBarracks) {
        if (force || lastQuartelMode !== 'managed') {
          lastQuartelMode = 'managed';
          quartelAnchor.innerHTML = '';
          quartelAnchor.style.display = 'none';
        }
      } else {
        quartelAnchor.style.display = '';
        const job = state.training;
      if (!job) {
        if (force || lastQuartelMode !== 'idle') {
          lastQuartelMode = 'idle';
          quartelAnchor.innerHTML =
            '<button type="button" class="ts-cl-train-idle" id="ts-cl-q-idle" aria-label="Treinar tropas no Quartel">' +
              ICONS.helmet + '<span>Treinar</span>' +
            '</button>';
          const b = quartelAnchor.querySelector('#ts-cl-q-idle');
          if (b) b.addEventListener('click', (e) => { e.stopPropagation(); openModal(); });
        }
      } else if (now >= job.endsAt) {
        const sig = 'ready|' + job.id + '|' + job.qty;
        if (force || lastQuartelMode !== sig) {
          lastQuartelMode = sig;
          quartelAnchor.innerHTML =
            '<button type="button" class="ts-cl-ready-btn" id="ts-cl-q-ready" aria-label="Coletar tropas prontas">' +
              ICONS.swords + '<span>Pronto! +' + job.qty + '</span>' +
            '</button>';
          const b = quartelAnchor.querySelector('#ts-cl-q-ready');
          if (b) b.addEventListener('click', (e) => { e.stopPropagation(); handleClaimTrained(b); });
        }
      } else {
        const def = getTroopDef(job.id);
        const pct = Math.max(0, Math.min(100, ((now - job.startedAt) / Math.max(1, job.durationMs)) * 100));
        const mode = 'run|' + job.id + '|' + job.qty;
        if (force || lastQuartelMode !== mode) {
          lastQuartelMode = mode;
          quartelAnchor.innerHTML =
            '<button type="button" class="ts-cl-plaque" id="ts-cl-q-run" aria-label="Progresso do treino no Quartel">' +
              '<span class="ts-cl-avatar">' + ICONS[def.id] + '<span class="ts-cl-tier">' + def.tier + '</span></span>' +
              '<span class="ts-cl-pinfo">' +
                '<span class="ts-cl-ptimer" id="ts-cl-q-timer">' + formatClock(job.endsAt - now) + '</span>' +
                '<span class="ts-cl-pbar"><span class="ts-cl-pfill" id="ts-cl-q-fill" style="width:' + pct.toFixed(1) + '%;"></span></span>' +
              '</span>' +
            '</button>';
          const b = quartelAnchor.querySelector('#ts-cl-q-run');
          if (b) b.addEventListener('click', (e) => { e.stopPropagation(); openModal(); });
        } else {
          const tEl = quartelAnchor.querySelector('#ts-cl-q-timer');
          const fEl = quartelAnchor.querySelector('#ts-cl-q-fill');
          if (tEl) tEl.textContent = formatClock(job.endsAt - now);
          if (fEl) fEl.style.width = pct.toFixed(1) + '%';
        }
      }
      }
    }

    // 2. Recursos (Fazenda, Pedreira, Serraria, Mina e Casa da Moeda)
    for (let i = 0; i < RES_NODES.length; i++) {
      const node = RES_NODES[i];
      const anchor = resAnchors[node.res];
      if (!anchor) continue;
      const amt = getPendingCollectAmount(node.res);
      const ready = node.res === 'gold'
        ? (amt >= GOLD_MIN_READY)
        : (now >= (state.collectCooldownUntil[node.res] || 0));
      const sig = ready ? ('on|' + amt) : 'off';
      if (!force && lastResSig[node.res] === sig) continue;
      lastResSig[node.res] = sig;

      if (!ready) {
        anchor.innerHTML = '';
        continue;
      }
      anchor.innerHTML =
        '<button type="button" class="ts-cl-res-btn tone-' + node.tone + '" style="animation-delay:' + node.delay + 's" aria-label="Coletar ' + node.label + '">' +
          ICONS[node.res] + '<span>+' + formatNum(amt) + '</span>' +
        '</button>';
      const btn = anchor.querySelector('button');
      if (btn) btn.addEventListener('click', (e) => { e.stopPropagation(); handleResourceCollect(node, btn); });
    }
  }

  // ===== Modal do Quartel =====
  function ensureModal() {
    if (overlayEl) return;
    overlayEl = document.createElement('div');
    overlayEl.id = OVERLAY_ID;
    overlayEl.setAttribute('role', 'dialog');
    overlayEl.setAttribute('aria-modal', 'true');
    overlayEl.setAttribute('aria-label', 'Treino de Tropas no Quartel');
    cardEl = document.createElement('div');
    cardEl.className = 'ts-cl-card';
    overlayEl.appendChild(cardEl);
    overlayEl.addEventListener('click', (e) => {
      if (e.target === overlayEl) closeModal();
    });
    document.body.appendChild(overlayEl);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modalOpen) closeModal();
    });
  }

  function openModal() {
    if (window.TDS_CITADEL_SYS && typeof window.TDS_CITADEL_SYS.openBarracks === 'function') {
      window.TDS_CITADEL_SYS.openBarracks('infantry');
      return;
    }
    ensureModal();
    modalOpen = true;
    overlayEl.style.display = 'flex';
    renderModal();
  }

  function closeModal() {
    modalOpen = false;
    if (overlayEl) overlayEl.style.display = 'none';
  }

  function renderModal() {
    if (!modalOpen || !cardEl) return;
    const snap = getGameSnapshot();
    const barracksLv = Number(snap.levels.quartel) || 1;
    const freeSpace = Math.max(0, snap.marchCap - snap.totalTroops);
    const job = state.training;
    const now = Date.now();

    if (job) {
      const def = getTroopDef(job.id);
      const finished = now >= job.endsAt;
      const pct = Math.max(0, Math.min(100, ((now - job.startedAt) / Math.max(1, job.durationMs)) * 100));
      cardEl.innerHTML =
        '<div class="ts-cl-head"><h3>⚔️ Quartel — Fila de Treino</h3><button type="button" class="ts-cl-close" id="ts-cl-x">✕</button></div>' +
        '<div class="ts-cl-body">' +
          '<div class="ts-cl-meta"><span>Quartel <strong>Nv. ' + barracksLv + '</strong></span><span>Exército <strong>' + snap.totalTroops + ' / ' + snap.marchCap + '</strong></span></div>' +
          '<div class="ts-cl-box" style="align-items:center;text-align:center;">' +
            '<div style="width:52px;height:52px;position:relative;">' + ICONS[def.id] + '<span class="ts-cl-tier" style="font-size:9px;height:15px;min-width:17px;">' + def.tier + '</span></div>' +
            '<strong style="font-size:14px;color:#fef3c7;">' + job.qty + '× ' + def.name + ' ' + def.tier + '</strong>' +
            '<span id="ts-cl-m-clock" style="font-size:16px;font-weight:800;font-variant-numeric:tabular-nums;color:' + (finished ? '#86efac' : '#fde047') + ';">' + (finished ? 'PRONTO!' : formatClock(job.endsAt - now)) + '</span>' +
            '<div class="ts-cl-pbar" style="height:8px;"><div class="ts-cl-pfill" id="ts-cl-m-fill" style="width:' + pct.toFixed(1) + '%;"></div></div>' +
          '</div>' +
          (finished
            ? '<button type="button" class="ts-cl-btn green" id="ts-cl-m-claim">Resgatar +' + job.qty + ' Tropas!</button>'
            : '<button type="button" class="ts-cl-btn red" id="ts-cl-m-cancel">Cancelar Treino (100% reembolso)</button>') +
          '<p class="ts-cl-note">O cronômetro continua correndo mesmo se você trocar de aba ou fechar o jogo.</p>' +
        '</div>';
      cardEl.querySelector('#ts-cl-x').addEventListener('click', closeModal);
      const claimB = cardEl.querySelector('#ts-cl-m-claim');
      if (claimB) claimB.addEventListener('click', () => { closeModal(); handleClaimTrained(quartelAnchor || claimB); });
      const cancelB = cardEl.querySelector('#ts-cl-m-cancel');
      if (cancelB) cancelB.addEventListener('click', handleCancelTraining);
      return;
    }

    const def = getTroopDef(selectedTroopId);
    const maxAfford = Math.floor(Math.min(
      snap.resources.food / def.cost.food,
      snap.resources.wood / def.cost.wood,
      snap.resources.iron / def.cost.iron
    ));
    const maxTrainable = Math.max(1, Math.min(50, freeSpace > 0 ? freeSpace : 1, maxAfford > 0 ? maxAfford : 1));
    selectedQty = Math.max(1, Math.min(maxTrainable, selectedQty));

    const totalCost = {
      food: def.cost.food * selectedQty,
      wood: def.cost.wood * selectedQty,
      iron: def.cost.iron * selectedQty
    };
    const canFood = snap.resources.food >= totalCost.food;
    const canWood = snap.resources.wood >= totalCost.wood;
    const canIron = snap.resources.iron >= totalCost.iron;
    const unlocked = barracksLv >= def.reqBarracks;
    const canGo = unlocked && freeSpace >= selectedQty && canFood && canWood && canIron;
    const durMs = getTrainDurationMs(def, selectedQty, barracksLv);

    const cardsHtml = TROOPS.map((t) => {
      const locked = barracksLv < t.reqBarracks;
      const owned = Number(snap.troops[t.id]) || 0;
      return '<button type="button" class="ts-cl-tcard' + (t.id === selectedTroopId ? ' active' : '') + (locked ? ' locked' : '') + '" data-pick-troop="' + t.id + '">' +
        '<span class="ts-cl-tcard-ico">' + ICONS[t.id] + '<span class="ts-cl-tier">' + t.tier + '</span></span>' +
        '<span class="ts-cl-tcard-name">' + t.name + '</span>' +
        '<span class="ts-cl-tcard-sub">' + (locked ? ('Quartel Nv.' + t.reqBarracks) : ('+' + t.power + ' ATQ • ' + owned)) + '</span>' +
      '</button>';
    }).join('');

    cardEl.innerHTML =
      '<div class="ts-cl-head"><h3>⚔️ Quartel — Treinar Tropas</h3><button type="button" class="ts-cl-close" id="ts-cl-x">✕</button></div>' +
      '<div class="ts-cl-body">' +
        '<div class="ts-cl-meta"><span>Quartel <strong>Nv. ' + barracksLv + '</strong></span><span>Marcha <strong>' + snap.totalTroops + ' / ' + snap.marchCap + '</strong></span></div>' +
        '<div class="ts-cl-troops">' + cardsHtml + '</div>' +
        '<div class="ts-cl-box">' +
          '<div class="ts-cl-slider-head"><span>Quantidade: <strong id="ts-cl-qty-lbl">' + selectedQty + '</strong></span><span>Tempo: <strong id="ts-cl-time-lbl">' + formatClock(durMs) + '</strong></span></div>' +
          '<input type="range" id="ts-cl-slider" min="1" max="' + maxTrainable + '" value="' + selectedQty + '" />' +
          '<div class="ts-cl-qbtns">' +
            '<button type="button" class="ts-cl-qbtn" data-q="5">5</button>' +
            '<button type="button" class="ts-cl-qbtn" data-q="10">10</button>' +
            '<button type="button" class="ts-cl-qbtn" data-q="20">20</button>' +
            '<button type="button" class="ts-cl-qbtn" data-q="max">Máx</button>' +
          '</div>' +
        '</div>' +
        '<div class="ts-cl-costs">' +
          '<div class="ts-cl-cost ' + (canFood ? 'ok' : 'bad') + '"><span>Comida</span>' + formatNum(totalCost.food) + '</div>' +
          '<div class="ts-cl-cost ' + (canWood ? 'ok' : 'bad') + '"><span>Madeira</span>' + formatNum(totalCost.wood) + '</div>' +
          '<div class="ts-cl-cost ' + (canIron ? 'ok' : 'bad') + '"><span>Ferro</span>' + formatNum(totalCost.iron) + '</div>' +
        '</div>' +
        '<button type="button" class="ts-cl-btn" id="ts-cl-start"' + (canGo ? '' : ' disabled') + '>' +
          (!unlocked ? ('Requer Quartel Nv.' + def.reqBarracks) : (freeSpace < selectedQty ? 'Capacidade de Marcha Cheia' : ('Treinar ' + selectedQty + '× ' + def.name + ' ' + def.tier))) +
        '</button>' +
        '<p class="ts-cl-note">Dica: o rótulo <strong>Quartel [Nv]</strong> logo abaixo continua abrindo o upgrade normal.</p>' +
      '</div>';

    cardEl.querySelector('#ts-cl-x').addEventListener('click', closeModal);
    cardEl.querySelectorAll('[data-pick-troop]').forEach((b) => {
      b.addEventListener('click', () => {
        selectedTroopId = b.dataset.pickTroop;
        renderModal();
      });
    });
    const slider = cardEl.querySelector('#ts-cl-slider');
    if (slider) {
      slider.addEventListener('input', () => {
        selectedQty = Math.max(1, Math.min(maxTrainable, Math.floor(Number(slider.value) || 1)));
        renderModal();
      });
    }
    cardEl.querySelectorAll('[data-q]').forEach((b) => {
      b.addEventListener('click', () => {
        selectedQty = b.dataset.q === 'max' ? maxTrainable : Math.min(maxTrainable, Number(b.dataset.q) || 1);
        renderModal();
      });
    });
    const startB = cardEl.querySelector('#ts-cl-start');
    if (startB) startB.addEventListener('click', handleStartTraining);
  }

  function refreshModalTimer() {
    if (!modalOpen || !cardEl || !state.training) return;
    const job = state.training;
    const now = Date.now();
    const finished = now >= job.endsAt;
    const clockEl = cardEl.querySelector('#ts-cl-m-clock');
    const fillEl = cardEl.querySelector('#ts-cl-m-fill');
    if (finished && clockEl && clockEl.textContent !== 'PRONTO!') {
      renderModal();
      return;
    }
    if (clockEl) clockEl.textContent = formatClock(job.endsAt - now);
    if (fillEl) {
      const pct = Math.max(0, Math.min(100, ((now - job.startedAt) / Math.max(1, job.durationMs)) * 100));
      fillEl.style.width = pct.toFixed(1) + '%';
    }
  }

  // ===== Camada de Vida Sutil em <canvas> (60 FPS, pausada fora da aba) =====
  function syncCanvasSize() {
    if (!canvasEl || !mapEl) return false;
    const rect = mapEl.getBoundingClientRect();
    const w = Math.floor(rect.width);
    const h = Math.floor(rect.height);
    if (w < 10 || h < 10) return false;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (w !== canvasW || h !== canvasH || canvasEl.width !== Math.round(w * dpr)) {
      canvasW = w;
      canvasH = h;
      canvasEl.width = Math.round(w * dpr);
      canvasEl.height = Math.round(h * dpr);
    }
    ctx = canvasEl.getContext('2d');
    if (ctx && typeof ctx.setTransform === 'function') {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    return !!ctx;
  }

  function stepAndDrawFX(dt) {
    simTime += dt;
    if (!syncCanvasSize()) return;
    const w = canvasW;
    const h = canvasH;
    ctx.clearRect(0, 0, w, h);

    // 1. Nuvens translúcidas suaves cruzando o topo
    for (let i = 0; i < clouds.length; i++) {
      const c = clouds[i];
      c.x += c.spd * dt;
      if (c.x > 1.25) c.x = -0.3;
      const cx = c.x * w;
      const cy = c.y * h;
      const cw = c.w * w;
      const ch = c.h * h;
      ctx.save();
      ctx.fillStyle = 'rgba(241, 245, 249, ' + c.alpha + ')';
      ctx.beginPath();
      ctx.ellipse(cx, cy, cw * 0.5, ch * 0.45, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - cw * 0.25, cy + ch * 0.08, cw * 0.28, ch * 0.34, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + cw * 0.26, cy + ch * 0.06, cw * 0.3, ch * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 2. Pássaros passando devagar ocasionalmente
    for (let i = 0; i < birds.length; i++) {
      const b = birds[i];
      if (b.wait > 0) {
        b.wait -= dt;
        continue;
      }
      b.x += b.vx * dt;
      b.wing += dt * 7.2;
      if ((b.vx > 0 && b.x > 1.16) || (b.vx < 0 && b.x < -0.16)) {
        b.x = b.vx > 0 ? -0.12 : 1.12;
        b.wait = 4.5 + i * 3.0;
        continue;
      }
      const bx = b.x * w;
      const by = (b.y + Math.sin(simTime * 1.6 + i) * 0.008) * h;
      const span = 5.5 * b.sc;
      const flap = Math.sin(b.wing) * 3.2 * b.sc;
      ctx.save();
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.58)';
      ctx.lineWidth = 1.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bx - span, by - flap);
      ctx.quadraticCurveTo(bx - span * 0.35, by - 2.2 * b.sc, bx, by);
      ctx.quadraticCurveTo(bx + span * 0.35, by - 2.2 * b.sc, bx + span, by - flap);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Fumaça suave subindo da chaminé da Forja (coordenada calibrada em game.js)
    if (smokePuffs.length < 10 && Math.random() < dt * 2.6) {
      smokePuffs.push({
        x: w * 0.355 + (Math.random() - 0.5) * 4,
        y: h * 0.575,
        vx: 7 + Math.random() * 8,
        vy: -19 - Math.random() * 10,
        r: 4 + Math.random() * 3,
        life: 0,
        maxLife: 2.1 + Math.random() * 0.7
      });
    }
    for (let i = smokePuffs.length - 1; i >= 0; i--) {
      const p = smokePuffs[i];
      p.life += dt;
      if (p.life >= p.maxLife) { smokePuffs.splice(i, 1); continue; }
      const t = p.life / p.maxLife;
      p.x += (p.vx + Math.sin(simTime * 2 + i) * 3) * dt;
      p.y += p.vy * dt;
      const alpha = (1 - t) * (t < 0.2 ? t / 0.2 : 1) * 0.34;
      ctx.save();
      ctx.fillStyle = 'rgba(226, 232, 240, ' + alpha.toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r + t * 9.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Brasas leves ocasionais saindo da Forja
    if (embers.length < 5 && Math.random() < dt * 1.4) {
      embers.push({
        x: w * 0.355 + (Math.random() - 0.5) * 8,
        y: h * 0.585,
        vy: -24 - Math.random() * 14,
        life: 0,
        maxLife: 1.0 + Math.random() * 0.5
      });
    }
    for (let i = embers.length - 1; i >= 0; i--) {
      const em = embers[i];
      em.life += dt;
      if (em.life >= em.maxLife) { embers.splice(i, 1); continue; }
      const t = em.life / em.maxLife;
      em.x += Math.sin(simTime * 5 + i) * 6 * dt;
      em.y += em.vy * dt;
      ctx.save();
      ctx.fillStyle = 'rgba(251, 191, 36, ' + ((1 - t) * 0.72).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(em.x, em.y, 1.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 4. Flâmulas discretas no topo da Fortaleza: tecido ondulando com vento leve.
    const bannerWind = Math.sin(simTime * 1.65) * 0.16;
    for (const flag of [{ x: 0.455, y: 0.235, scale: 1 }, { x: 0.545, y: 0.245, scale: 0.82 }]) {
      const fx = w * flag.x;
      const fy = h * flag.y;
      const fw = 13 * flag.scale;
      const fh = 9 * flag.scale;
      ctx.save();
      ctx.globalAlpha = 0.76;
      ctx.strokeStyle = 'rgba(226, 210, 170, 0.72)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(fx, fy - 2);
      ctx.lineTo(fx, fy + fh + 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(153, 49, 43, 0.76)';
      ctx.beginPath();
      ctx.moveTo(fx + 1, fy - 1);
      ctx.quadraticCurveTo(fx + fw * 0.48, fy + bannerWind * flag.scale, fx + fw, fy + 1.5 * flag.scale);
      ctx.lineTo(fx + fw * 0.78, fy + fh * 0.56 + bannerWind * flag.scale);
      ctx.lineTo(fx + fw * 0.52, fy + fh + bannerWind * flag.scale);
      ctx.lineTo(fx + 1, fy + fh * 0.72);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 5. Reflexo dourado na Casa Moeda somente quando há ouro pronto para recolher.
    const readyGold = getPendingCollectAmount('gold');
    if (readyGold >= GOLD_MIN_READY) {
      const gx = w * 0.67;
      const gy = h * 0.685;
      const pulse = 0.5 + (Math.sin(simTime * 2.7) + 1) * 0.25;
      const radius = 13 + pulse * 4;
      const glow = ctx.createRadialGradient(gx, gy, 1, gx, gy, radius);
      glow.addColorStop(0, 'rgba(255, 226, 120, ' + (0.13 + pulse * 0.08).toFixed(3) + ')');
      glow.addColorStop(1, 'rgba(255, 190, 55, 0)');
      ctx.save();
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.ellipse(gx, gy, radius * 1.35, radius * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 224, 130, ' + (0.16 + pulse * 0.12).toFixed(3) + ')';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(gx, gy, radius * 0.82, radius * 0.34, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 4. Brilho cintilando na água do rio perto da Muralha (margens esquerda e direita)
    const zones = [[0.04, 0.38], [0.60, 0.94]];
    for (let z = 0; z < zones.length; z++) {
      const [x0, x1] = zones[z];
      const span = (x1 - x0) * w;
      for (let i = 0; i < 4; i++) {
        const y = h * (0.832 + i * 0.022 + z * 0.004);
        const phase = simTime * 2.2 + i * 1.7 + z * 2.4;
        const sparkle = Math.max(0, Math.sin(phase));
        const lx = x0 * w + ((simTime * (10 + i * 2.8) + i * 52 + z * 29) % Math.max(10, span));
        const len = 10 + (i % 2) * 8;
        if (lx + len <= x1 * w && sparkle > 0.15) {
          ctx.save();
          ctx.strokeStyle = 'rgba(224, 247, 250, ' + (sparkle * 0.42).toFixed(3) + ')';
          ctx.lineWidth = 1.6;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(lx, y);
          ctx.lineTo(lx + len, y);
          ctx.stroke();
          ctx.restore();
        }
      }
    }
  }

  function isCitadelActive() {
    const tab = document.getElementById('tab-citadel');
    return !!(tab && tab.classList.contains('active') && document.visibilityState !== 'hidden');
  }

  function frame(ts) {
    if (!running) return;
    rafId = requestAnimationFrame(frame);
    if (!isCitadelActive()) {
      stopLoop();
      return;
    }
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
    lastTs = ts;

    stepAndDrawFX(dt);

    uiTickAcc += dt;
    if (uiTickAcc >= 0.4) {
      uiTickAcc = 0;
      syncBubbles(false);
      refreshModalTimer();
    }
  }

  function startLoop() {
    if (running || !canvasEl || !isCitadelActive()) return;
    running = true;
    lastTs = 0;
    syncCanvasSize();
    rafId = requestAnimationFrame(frame);
  }

  function stopLoop() {
    running = false;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function syncVisibility() {
    if (isCitadelActive()) {
      syncBubbles(false);
      startLoop();
    } else {
      stopLoop();
    }
  }

  function mount() {
    mapEl = document.getElementById('citadel-map');
    if (!mapEl) return;

    injectStyles();

    // Remove instância antiga caso script seja recarregado
    const oldCanvas = document.getElementById(CANVAS_ID);
    if (oldCanvas && oldCanvas.parentElement) oldCanvas.parentElement.removeChild(oldCanvas);

    canvasEl = document.createElement('canvas');
    canvasEl.id = CANVAS_ID;
    canvasEl.setAttribute('aria-hidden', 'true');
    mapEl.appendChild(canvasEl);

    buildBubbles();

    if (typeof window.ResizeObserver === 'function') {
      try {
        resizeObs = new window.ResizeObserver(() => {
          if (isCitadelActive()) syncCanvasSize();
        });
        resizeObs.observe(mapEl);
      } catch (_) {}
    }

    if (typeof window.MutationObserver === 'function') {
      const tab = document.getElementById('tab-citadel');
      if (tab) {
        try {
          tabObs = new window.MutationObserver(syncVisibility);
          tabObs.observe(tab, { attributes: true, attributeFilter: ['class'] });
        } catch (_) {}
      }
    }

    window.addEventListener('resize', () => { if (isCitadelActive()) syncCanvasSize(); });
    window.addEventListener('tds-citadel-sys-ready', () => { syncBubbles(true); });
    document.addEventListener('visibilitychange', syncVisibility);
    document.addEventListener('click', (e) => {
      if (e.target && e.target.closest && e.target.closest('.nav-btn')) {
        setTimeout(syncVisibility, 35);
      }
    }, true);

    syncVisibility();
  }

  window.TDS_CITADEL_LIVE = {
    version: '3.0.0',
    __v2: true,
    __v3: true,
    openBarracks: openModal,
    closeBarracks: closeModal,
    syncBubbles: () => syncBubbles(true),
    isRunning: () => running,
    getFxState: () => ({ canvas: !!canvasEl, pointerEvents: canvasEl ? getComputedStyle(canvasEl).pointerEvents : null, paused: document.visibilityState === 'hidden', readyGold: getPendingCollectAmount('gold') }),
    getState: () => ({
      training: state.training ? { ...state.training } : null,
      readyGold: getPendingCollectAmount('gold')
    })
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount);
  } else {
    mount();
  }
})();
